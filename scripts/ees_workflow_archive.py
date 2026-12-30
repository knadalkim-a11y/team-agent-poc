"""Build and check a self-contained 71 application for the registered CPython.

The GitHub digest authenticates the outer archive. The inner inventory pins the
commit, runtime and exact regular files, including the built React entry point.
No installations, shared data or Git checkout are used as the extraction target.
"""
import argparse
import hashlib
import importlib.metadata
import json
import os
import re
import stat
import sys
import sysconfig
import zipfile
from pathlib import Path, PureWindowsPath

HERE = Path(__file__).resolve().parent
SHA = re.compile(r"[0-9a-f]{40}")
MAX_BYTES = 96 * 1024 * 1024
MAX_FILES = 6000
MANIFEST = "workflow.json"
REQUIRED = {"app/ees/__main__.py", "app/web/dist/index.html", "app/SHA256SUMS",
            "app/requirements.txt", "lib/fastapi/__init__.py", "lib/uvicorn/__init__.py",
            "launch.py"}


class InvalidRelease(ValueError):
    code = "workflow_artifact_invalid"


def require(condition):
    if not condition:
        raise InvalidRelease("Workflow package identity or contents did not match.")


def runtime():
    require(sys.implementation.name == "cpython" and sys.version_info[:2] == (3, 11)
            and sys.maxsize > 2**32)
    return "cp311-" + sysconfig.get_platform().lower()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def archive_name(sha):
    require(isinstance(sha, str) and SHA.fullmatch(sha))
    return "EES-Workflow-" + sha[:12] + ".zip"


def regular(entry):
    return (entry.filename == entry.orig_filename and not entry.is_dir()
            and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFREG)
            and not (entry.flag_bits & 1 or entry.external_attr & 0x10))


def filename(name):
    return (isinstance(name, str) and len(name) < 151
            and re.fullmatch(r"(?:app|lib)/[a-zA-Z0-9._+/-]+|launch\.py", name)
            and all(part and not part.endswith(".") and not PureWindowsPath(part).is_reserved()
                    for part in name.split("/")))


def inventory(raw, sha):
    require(isinstance(sha, str) and SHA.fullmatch(sha) and len(raw) <= 2 * 1024 * 1024)
    meta = json.loads(raw)
    require(isinstance(meta, dict) and meta.get("commit") == sha and meta.get("edition") == 71
            and meta.get("runtime") == runtime() and isinstance(meta.get("files"), dict))
    files = meta["files"]
    require(REQUIRED <= files.keys() and len(files) <= MAX_FILES
            and len({key.casefold() for key in files}) == len(files)
            and all(filename(name) and isinstance(h, str) and re.fullmatch("[a-f0-9]{64}", h)
                    for name, h in files.items()))
    return files


def unpack(outer, root, sha):
    """Only one inner ZIP may be present. Destination must be a fresh stage."""
    import io
    require(root.is_dir() and not root.is_symlink() and not any(root.iterdir()))
    with zipfile.ZipFile(outer) as actions:
        entries = actions.infolist()
        require(len(entries) == 1 and regular(entries[0])
                and entries[0].filename == archive_name(sha)
                and 0 < entries[0].file_size <= MAX_BYTES)
        payload = actions.read(entries[0])
    with zipfile.ZipFile(io.BytesIO(payload)) as package:
        entries = package.infolist()
        require(len(entries) <= MAX_FILES + 1 and len(set(package.namelist())) == len(entries)
                and all(regular(e) for e in entries)
                and sum(e.file_size for e in entries) <= MAX_BYTES and MANIFEST in package.namelist()
                and package.getinfo(MANIFEST).file_size <= 2 * 1024 * 1024)
        raw = package.read(MANIFEST)
        files = inventory(raw, sha)
        require(set(package.namelist()) == set(files) | {MANIFEST})
        for name, expected in files.items():
            data = package.read(name)
            require(digest(data) == expected)
            target = root / name
            target.parent.mkdir(exist_ok=True, parents=True)
            with target.open("xb") as f:
                f.write(data)
        (root / MANIFEST).write_bytes(raw)
    return digest(raw)


def normal(path):
    info = path.lstat()
    require(not stat.S_ISLNK(info.st_mode) and not getattr(info, "st_file_attributes", 0) & 0x400)
    if not stat.S_ISDIR(info.st_mode):
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= MAX_BYTES)
        return True
    return False


def verify(root, sha, expected):
    require(not normal(root) and normal(root / MANIFEST))
    raw = (root / MANIFEST).read_bytes()
    require(digest(raw) == expected)
    files = inventory(raw, sha)
    seen = set()
    for path in root.rglob("*"):
        if normal(path) and path != root / MANIFEST:
            name = path.relative_to(root).as_posix()
            require(name in files and digest(path.read_bytes()) == files[name])
            seen.add(name)
    require(seen == set(files))


def build(program, vendor, sha, output):
    """CI only. Include an exact target installation, without pip, entrypoints or user data."""
    sys.path.insert(0, str(HERE.parent / "standalone" / "scripts"))
    import package
    package.verify(program)
    with zipfile.ZipFile(program) as source:
        files = {"app/" + name: source.read(name) for name in source.namelist()}
    # New builds must advertise this release even when the React bundle was reused.
    # Keep verification of earlier installed releases unchanged for rollback.
    require(package.version_matches(files["app/web/dist/index.html"], sha))

    def canonical(name):
        return re.sub(r"[-_.]+", "-", name).lower()

    expected = {canonical(k): v for k, v in re.findall(
        r"^([\w.-]+)==([^\s;]+)", files["app/requirements.txt"].decode(), re.MULTILINE)}
    packages = list(importlib.metadata.distributions(path=[str(vendor)]))
    require(len(packages) == len(expected) and
            {canonical(d.metadata["Name"]): d.version for d in packages} == expected)
    for path in vendor.rglob("*"):
        if not normal(path):
            continue
        rel = path.relative_to(vendor).as_posix()
        if rel.startswith(("Scripts/", "bin/")) or "__pycache__" in path.parts:
            continue
        require(not rel.endswith((".pyc", ".exe", ".pth", "direct_url.json")))
        files["lib/" + rel] = path.read_bytes()
    files["launch.py"] = (HERE / "ees_workflow_launch.py").read_bytes()
    # New launchers carry their own hash-checked copy. Existing 71 archives
    # must still verify and start during rollback without a checkout import.
    files["lib/ees_deploy_accept.py"] = (HERE / "ees_deploy_accept.py").read_bytes()
    raw = json.dumps({"edition": 71, "commit": sha, "runtime": runtime(),
                      "files": {key: digest(value) for key, value in files.items()}},
                     sort_keys=True, separators=(",", ":")).encode()
    inventory(raw, sha)
    output.mkdir(parents=True, exist_ok=True)
    destination = output / archive_name(sha)
    with zipfile.ZipFile(destination, "x", compression=zipfile.ZIP_DEFLATED) as out:
        for path, content in sorted({**files, MANIFEST: raw}.items()):
            out.writestr(path, content)
    print(destination.name, "packages", len(packages), "SHA256", digest(destination.read_bytes()))
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--program", type=Path, required=True)
    parser.add_argument("--vendor", type=Path, required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    require(os.name == "nt" and runtime() == "cp311-win-amd64")
    build(args.program, args.vendor, args.commit, args.output)
