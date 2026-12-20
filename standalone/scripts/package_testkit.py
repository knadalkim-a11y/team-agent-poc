"""Bundle a verified application ZIP and a pinned, platform-specific offline kit."""

import argparse
import hashlib
import io
import re
import sys
import zipfile
from pathlib import Path

if __package__:
    from . import package
else:
    import package

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "scripts" / "testkit"
INPUTS = ("start_test.py", "practice71.py", "practice.json", "START-71.txt")


def wheel_files(folder: Path, requirements: bytes) -> dict[str, bytes]:
    """Select only exact runtime pins. Do not copy development tools or unrelated files."""
    expected = {
        re.sub(r"[-_.]+", "_", name.lower()): version
        for name, version in re.findall(r"^([\w.-]+)==([^\s;]+)", requirements.decode(), re.M)
    }
    found = {}
    for path in sorted(folder.glob("*.whl")):
        name, version, *_ = path.name.split("-")
        if name.lower() not in expected or expected[name.lower()] != version:
            raise package.PackageError("고정 버전 외의 파일이 있습니다. " + path.name)
        if not re.fullmatch(r"[\w.-]+\.whl", path.name):
            raise package.PackageError("패키지 이름을 확인하세요.")
        data = package.checked_bytes(folder, path)
        with zipfile.ZipFile(io.BytesIO(data)) as whl:
            if whl.testzip() or not any(item.endswith(".dist-info/METADATA") for item in whl.namelist()):
                raise package.PackageError("패키지 내용이 올바르지 않습니다. " + path.name)
        found["wheels/" + path.name] = data
        del expected[name.lower()]
    if expected or not found:
        raise package.PackageError("필요한 패키지가 없습니다. " + ", ".join(expected))
    return found


def bundle(program, wheels):
    package.verify(program)
    with zipfile.ZipFile(program) as source:
        files = {"app/" + name: source.read(name) for name in source.namelist()}
    files.update(wheel_files(wheels, files["app/requirements.txt"]))
    files.update({name: package.checked_bytes(KIT, KIT / name) for name in INPUTS})
    files["SHA256SUMS"] = package.manifest(files)
    result = io.BytesIO()
    with zipfile.ZipFile(result, "w") as out:
        for name, data in sorted(files.items()):
            entry = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            out.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(result) as check:
        if check.testzip():
            raise package.PackageError("압축 파일 검사가 실패했습니다.")
    return result.getvalue()


def main():
    parser = argparse.ArgumentParser(description="EES Workflow 71 · 독립 실습판 ZIP 만들기")
    parser.add_argument("--program", type=Path, required=True)
    parser.add_argument("--wheels", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    target = args.out.resolve()
    if (
        target.suffix.lower() != ".zip"
        or target.exists()
        or target.is_relative_to(ROOT / "web")
        or args.out.is_symlink()
    ):
        raise package.PackageError("웹 폴더 외부에 새 ZIP 경로를 지정하세요.")
    contents = bundle(args.program, args.wheels)
    target.parent.mkdir(exist_ok=True, parents=True)
    with target.open("xb") as out:
        out.write(contents)
    print(target.name, "SHA256", hashlib.sha256(contents).hexdigest())


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, zipfile.BadZipFile, package.PackageError) as exc:
        sys.exit(str(exc))
