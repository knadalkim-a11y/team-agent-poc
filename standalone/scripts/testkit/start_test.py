"""Start the opt-in, disconnected 71 test profile with packaged dependencies only."""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import socket
import subprocess
import sys
import tempfile
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
ENV = ROOT / "runtime-71"
DATA = ROOT / "practice-71"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
OWNER = ".practice-71"


def integrity():
    manifest = (ROOT / "SHA256SUMS").read_text(encoding="utf-8")
    known = set()
    for line in manifest.splitlines():
        expected, name = line.split("  ", 1)
        path = ROOT / name
        if (
            not path.resolve().is_relative_to(ROOT)
            or path.is_symlink()
            or not path.is_file()
            or hashlib.sha256(path.read_bytes()).hexdigest() != expected
        ):
            raise ValueError("압축을 새 폴더에 다시 풀어 주세요. 파일 검사 실패 " + name)
        known.add(name)
    for folder in (APP, ROOT / "wheels"):
        if any(p.relative_to(ROOT).as_posix() not in known for p in folder.rglob("*") if not p.is_dir()):
            raise ValueError("프로그램 또는 패키지 목록이 달라졌습니다. 새 폴더에 압축을 풀어 주세요.")
    if (
        not {"practice71.py", "practice.json", "app/ees/__main__.py", "app/requirements.txt", "start_test.py"}
        <= known
    ):
        raise ValueError("시험 파일 목록을 확인해 주세요.")
    return hashlib.sha256(manifest.encode("utf-8")).hexdigest()


def start_runtime(checksum):
    stamp = ENV / OWNER
    if ENV.is_symlink() or (ENV.exists() and not stamp.is_file()):
        raise ValueError("같은 이름의 환경이 이미 있습니다. 새 폴더에 압축을 풀어 주세요.")
    if not ENV.exists():
        ENV.mkdir(mode=0o700)
        stamp.write_text("pending", encoding="ascii")
    if stamp.read_text(encoding="ascii") != checksum or not PYTHON.is_file():
        print("처음 실행할 환경을 만들고 있습니다. 동봉한 패키지만 사용합니다.", flush=True)
        venv.EnvBuilder(with_pip=True, symlinks=False).create(ENV)
        subprocess.run(
            [
                str(PYTHON),
                "-I",
                "-m",
                "pip",
                "--isolated",
                "install",
                "--no-index",
                "--no-cache-dir",
                "--disable-pip-version-check",
                "--find-links",
                str(ROOT / "wheels"),
                "--only-binary=:all:",
                "-q",
                "-r",
                str(APP / "requirements.txt"),
            ],
            check=True,
        )
        subprocess.run(
            [str(PYTHON), "-I", "-m", "pip", "--isolated", "check", "--disable-pip-version-check"], check=True
        )
        stamp.write_text(checksum, encoding="ascii")


def run_profile(port, *, password_stdin=False):
    import practice71

    from ees.__main__ import _password, main
    from ees.accounts import AccountError
    from ees.engine.authoring import WorkflowError
    from ees.install import install, verify_store
    from ees.service import Work
    from ees.storage import SetupError, transaction

    with socket.socket() as test:
        # Match the server's Unix bind behavior after a clean shutdown.
        if os.name != "nt":
            test.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        test.bind((practice71.HOST, port))
    with practice71.examples() as base:
        try:
            if DATA.is_symlink() or (DATA.exists() and not (DATA / OWNER).is_file()):
                raise ValueError("실습용 폴더를 확인할 수 없습니다. 기존 파일은 교체하지 않았습니다.")
            if not DATA.exists():
                print("연습용 계정", practice71.EMAIL, flush=True)
                print("이 PC에서만 쓸 비밀번호를 정하세요. 회사 비밀번호를 사용하지 마세요.", flush=True)
                with tempfile.TemporaryDirectory(prefix="init71-", dir=ROOT) as temp:
                    fresh = Path(temp) / "new"
                    install(fresh, practice71.EMAIL, _password(password_stdin), name="보전 담당자")
                    work = Work(fresh)
                    with transaction(work.accounts.path) as db:
                        actor_id = db.execute("SELECT id FROM account").fetchone()["id"]
                    services = asyncio.run(practice71.seed(work, work.accounts.lookup(actor_id), base))
                    (fresh / OWNER).write_text(json.dumps(services), encoding="utf-8")
                    if os.path.lexists(DATA):
                        raise ValueError("실습 폴더를 이미 사용하고 있습니다.")
                    fresh.rename(DATA)
            verify_store(DATA)
            services = json.loads((DATA / OWNER).read_text(encoding="utf-8"))
            if (
                not isinstance(services, list)
                or len(services) != 2
                or any(not isinstance(k, str) for k in services)
            ):
                raise ValueError("연습용 서비스 목록을 확인해 주세요.")
            os.environ["EES_WORK_API_SERVICES"] = json.dumps({k: {"base_url": base} for k in services})
            print("EES Workflow 71 · 연습용 / 이 PC에서만 접속", flush=True)
            print(f"로그인  {practice71.EMAIL}  |  업무 절차 → 검사 지그 예방 점검  |  종료 Ctrl+C", flush=True)
            sys.argv = ["ees", "serve", "--data", str(DATA), "--host", practice71.HOST, "--port", str(port)]
            main()
        except (AccountError, SetupError, WorkflowError) as exc:
            raise ValueError(str(exc)) from None


def launch():
    parser = argparse.ArgumentParser(description="EES Workflow 71 · 로컬 실습")
    parser.add_argument("--demo", required=True, action="store_true", help="별도 실습 폴더와 연습용 API 사용")
    parser.add_argument("--port", type=int, default=8071)
    parser.add_argument("--password-stdin", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 11) or sys.maxsize <= 2**32 or sys.implementation.name != "cpython":
        raise ValueError("64비트 Python 3.11이 필요합니다.")
    if args.port not in range(1024, 65536) or args.port == 18771:
        raise ValueError("8071 등 앱 전용 포트를 지정하세요. 18771은 연습 API용입니다.")
    for key in list(os.environ):
        if key.upper().startswith(("EES_", "PIP_", "UVICORN_", "PYTHON")):
            os.environ.pop(key, None)
    os.environ["PIP_CONFIG_FILE"] = os.devnull
    checksum = integrity()
    if Path(sys.prefix).resolve() != ENV.resolve():
        start_runtime(checksum)
        proc = subprocess.Popen([str(PYTHON), "-I", "-B", str(ROOT / "start_test.py"), *sys.argv[1:]], cwd=ROOT)
        try:
            return proc.wait()
        except KeyboardInterrupt:
            return proc.wait(timeout=115)
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(APP), str(ROOT)]
    run_profile(args.port, password_stdin=args.password_stdin)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(launch())
    except KeyboardInterrupt:
        sys.exit(130)
    except ValueError as error:
        sys.exit(str(error))
    except (OSError, subprocess.SubprocessError) as error:
        sys.exit(
            f"실습판을 시작하지 못했습니다. Python 3.11 x64, 폴더 권한과 8071·18771 포트를 확인하세요. ({type(error).__name__})"
        )
