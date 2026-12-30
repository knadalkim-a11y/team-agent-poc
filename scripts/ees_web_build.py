"""Reuse only a verified local web build. Packaging always runs its own build."""
import hashlib
import json
import os
import shutil
import stat
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def web_session(output):
    """Prevent another local check from replacing dist while the browser reads it."""
    lock = output / "web-check.lock"
    if lock.is_symlink():
        raise OSError("리디렉션된 웹 검사 잠금 파일입니다.")
    with lock.open("a+b") as handle:
        try:
            if os.name == "nt":
                import msvcrt
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise OSError("같은 작업 폴더에서 웹 검사를 이미 실행 중인지 확인하세요.") from exc
        yield


def _tree(path, *, inputs=False):
    """Hash names, types and contents, including installed packages and their links."""
    digest = hashlib.sha256()
    active = set()

    def visit(item, relative):
        info = item.lstat()
        digest.update(os.fsencode(relative) + b"\0" + str(info.st_mode).encode() + b"\0")
        if stat.S_ISLNK(info.st_mode):
            if not inputs or relative.split("/")[0] != "node_modules":
                raise ValueError("redirected file")
            item = item.resolve(strict=True)
            digest.update(os.fsencode(item) + b"\0")
            info = item.stat()
            digest.update(str(info.st_mode).encode() + b"\0")
        if stat.S_ISREG(info.st_mode):
            with item.open("rb") as stream:
                digest.update(hashlib.file_digest(stream, "sha256").digest())
        elif stat.S_ISDIR(info.st_mode) and item not in active:
            active.add(item)
            for child in sorted(item.iterdir()):
                name = (relative + "/" if relative else "") + child.name
                if inputs and name in ("dist", "node_modules/.vite-temp"):
                    continue
                visit(child, name)
            active.remove(item)
        else:
            raise ValueError("unsupported file or recursive link")

    visit(path, "")
    return digest.hexdigest()


def inputs(web):
    """Unknown inputs disable reuse. No environment values are written to the receipt."""
    try:
        if not (web / "node_modules").is_dir() or not all((web / f).is_file() for f in (
                "package.json", "package-lock.json", "vite.config.ts", "tsconfig.json", "index.html")):
            return None
        tools = []
        for name in ("node", "npm"):
            program = shutil.which(name)
            if not program:
                return None
            version = subprocess.check_output([program, "--version"], cwd=web, stderr=subprocess.DEVNULL, timeout=15)
            tools.append([program, version.decode().strip()])
        env = {k: v for k, v in os.environ.items() if k not in {"CODEX_TOOL_CALL_ID", "_", "OLDPWD", "SHLVL"}}
        state = [1, str(web), tools, env, _tree(web, inputs=True)]
        return hashlib.sha256(json.dumps(state, sort_keys=True).encode()).hexdigest()
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        return None


def outputs(web):
    folder = web / "dist"
    try:
        if (folder / "index.html").is_file() and (folder / "assets").is_dir():
            return _tree(folder)
    except (OSError, ValueError, RuntimeError):
        pass
    return None


def build(web, stamp, command, log, *, force=False):
    """Return exit code and whether this local check reused the existing output."""
    if stamp.is_symlink() or (web / "dist").resolve() != web / "dist":
        raise OSError("빌드 경로가 다른 위치로 연결돼 있습니다.")
    before = inputs(web)
    if before and not force and stamp.is_file():
        try:
            receipt = json.loads(stamp.read_bytes())
        except (OSError, ValueError, RecursionError):
            receipt = None
        if isinstance(receipt, dict) and receipt.get("inputs") == before:
            actual = outputs(web)
            if actual and actual == receipt.get("outputs"):
                log.write(b"Reused local build after verifying inputs and outputs.\n")
                return 0, True

    stamp.unlink(missing_ok=True)
    status = subprocess.run(command, cwd=web, stdout=log, stderr=subprocess.STDOUT, check=False).returncode
    if status:
        return status, False
    actual = outputs(web)
    if not actual or (before and inputs(web) != before):
        log.write(b"Web inputs changed during build or build output is incomplete. Run check again.\n")
        return 1, False
    if not before:
        return 0, False
    with tempfile.NamedTemporaryFile(dir=stamp.parent, delete=False) as temp:
        temp.write(json.dumps({"inputs": before, "outputs": actual}).encode())
    Path(temp.name).replace(stamp)
    return 0, False
