"""Assemble an independent EES runtime without reading or writing a data directory."""

import argparse
import hashlib
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULES = (
    "__init__",
    "__main__",
    "accounts",
    "app",
    "criteria",
    "credentials",
    "install",
    "lan",
    "models",
    "route_grants",
    "service",
    "signup",
    "storage",
    "training",
    "workbooks",
    "starters",
    "engine/__init__",
    "engine/api_binding",
    "engine/api_catalog",
    "engine/api_constraints",
    "engine/api_http",
    "engine/api_openapi",
    "engine/attachments",
    "engine/authoring",
    "engine/contract",
    "engine/connections",
    "engine/definition",
    "engine/graph",
    "engine/operations",
    "engine/response_files",
    "engine/reviews",
    "engine/routing",
    "engine/run_commands",
    "engine/tables",
    "engine/validation",
    "engine/views",
    "engine/workflow_commands",
    "engine/workspace",
)
LICENSES = (
    "tweetnacl",
    "pdfjs-dist",
    "yaml",
    "react",
    "react-dom",
    "scheduler",
    "@xyflow/react",
    "@xyflow/system",
    "d3-color",
    "d3-dispatch",
    "d3-drag",
    "d3-ease",
    "d3-interpolate",
    "d3-selection",
    "d3-timer",
    "d3-transition",
    "d3-zoom",
    "use-sync-external-store",
    "zustand",
    "classcat",
    "lucide-react",
    "@fontsource-variable/inter",
    "@fontsource-variable/noto-sans-kr",
)
BASE = {"README.md", "requirements.txt", "THIRD-PARTY.txt", "web/dist/index.html"}
BASE.update(f"ees/{name}.py" for name in MODULES)
ASSET = re.compile(r"web/dist/assets/(?:[A-Za-z0-9_-]+)-[A-Za-z0-9_-]{8}\.(?:js|css|svg|woff2)")
LIMIT = 32 * 1024 * 1024


class PackageError(Exception):
    pass


def build_web(project: Path, dist: Path, *, build_only: bool = False) -> None:
    npm = shutil.which("npm")
    if not npm:
        raise PackageError("빌드 PC에 Node.js와 npm이 필요합니다.")
    commands = [["ci", "--no-audit", "--no-fund"]]
    if not build_only:
        commands.extend([["run", "format:check"], ["test"]])
    commands.append(["run", "build", "--", "--outDir", str(dist)])
    for args in commands:
        subprocess.run([npm, *args], cwd=project / "web", check=True)


def checked_bytes(root: Path, path: Path) -> bytes:
    if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(root.resolve()):
        raise PackageError("정상적인 프로젝트 파일만 묶을 수 있습니다.")
    return path.read_bytes()


def prepare_web(project: Path, dist: Path, *, build_only: bool) -> None:
    build_web(project, dist, build_only=build_only)
    licenses = []
    for package in LICENSES:
        license_path = (
            project / "web" / "node_modules" / package / ("LICENSE.md" if package == "classcat" else "LICENSE")
        )
        licenses.append(package + "\n\n" + checked_bytes(project, license_path).decode("utf-8").strip())
    (dist / "THIRD-PARTY.txt").write_bytes(("\n\n".join(licenses) + "\n").encode())


class _VersionFields(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_head = False
        self.fields = []

    def handle_starttag(self, tag, attrs):
        if tag == "head":
            self.in_head = True
        if tag == "meta" and ("name", "ees-workflow-sha") in attrs:
            self.fields.append((self.in_head, [value for name, value in attrs if name == "content"]))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


def version_matches(page: bytes, expected: str) -> bool:
    parser = _VersionFields()
    parser.feed(page.decode("utf-8"))
    parser.close()
    return parser.fields == [(True, [expected])]


def entry_page(template: bytes, commit: str) -> bytes:
    # Only this explicit HTML template field varies across releases. Vite assets stay immutable.
    if commit and not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise PackageError("배포 커밋을 확인해 주세요.")
    if template.count(b"$EES_WORKFLOW_SHA") != 1 or not version_matches(template, "$EES_WORKFLOW_SHA"):
        raise PackageError("화면의 배포 버전 필드를 확인해 주세요.")
    return template.replace(b"$EES_WORKFLOW_SHA", commit.encode("ascii"))


def collect(project: Path, dist: Path, commit: str) -> dict[str, bytes]:
    files = {}
    for name in BASE - {"THIRD-PARTY.txt", "web/dist/index.html"}:
        files[name] = checked_bytes(project, project / name)
    files["THIRD-PARTY.txt"] = checked_bytes(dist, dist / "THIRD-PARTY.txt")
    files["web/dist/index.html"] = entry_page(checked_bytes(dist, dist / "index.html"), commit)
    for asset in (dist / "assets").iterdir():
        name = "web/dist/assets/" + asset.name
        if not ASSET.fullmatch(name):
            raise PackageError("웹 산출물에 예상하지 못한 파일이 있습니다.")
        files[name] = checked_bytes(dist, asset)
    return files


def validate(files: dict[str, bytes]) -> None:
    if not BASE.issubset(files) or any(not ASSET.fullmatch(name) for name in files.keys() - BASE):
        raise PackageError("프로그램 구성 파일이 누락되었거나 허용되지 않은 파일이 있습니다.")
    if not all(any(n.endswith(ext) for n in files) for ext in (".js", ".css", ".svg", ".woff2")):
        raise PackageError("웹 화면, 글꼴 또는 아이콘이 누락되었습니다.")
    if any(not value for value in files.values()) or sum(map(len, files.values())) > LIMIT:
        raise PackageError("비어 있거나 크기 제한을 넘는 프로그램 파일이 있습니다.")
    entry = files["web/dist/index.html"].decode("utf-8")
    urls = re.findall(r'(?:src|href)="([^"]+)"', entry)
    if not urls or any(not url.startswith("/assets/") or "web/dist" + url not in files for url in urls):
        raise PackageError("첫 화면이 포함되지 않은 웹 자산을 요청합니다.")


def manifest(files: dict[str, bytes]) -> bytes:
    return "".join(f"{hashlib.sha256(files[name]).hexdigest()}  {name}\n" for name in sorted(files)).encode()


def archive(files: dict[str, bytes]) -> bytes:
    validate(files)
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as output:
        for name, data in sorted({**files, "SHA256SUMS": manifest(files)}.items()):
            entry = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    value = stream.getvalue()
    verify(io.BytesIO(value))
    return value


def verify(stream) -> int:
    with zipfile.ZipFile(stream) as z:
        entries = z.infolist()
        if (
            len(set(z.namelist())) != len(entries)
            or sum(n.file_size for n in entries) > LIMIT + 1024 * 1024
            or "SHA256SUMS" not in z.namelist()
        ):
            raise PackageError("프로그램 목록을 확인해 주세요.")
        files = {name: z.read(name) for name in z.namelist() if name != "SHA256SUMS"}
        validate(files)
        if z.read("SHA256SUMS") != manifest(files):
            raise PackageError("프로그램 내용이 파일 목록과 일치하지 않습니다.")
        return len(files)


def main():
    parser = argparse.ArgumentParser(description="EES Work 프로그램 ZIP 만들기 또는 확인")
    args = parser.add_mutually_exclusive_group(required=True)
    args.add_argument("--out", type=Path, help="새 ZIP 파일 경로")
    args.add_argument("--verify", type=Path, help="묶음의 파일 목록과 각 파일의 SHA-256 검사")
    parser.add_argument("--build-only", action="store_true", help="웹 포맷 검사와 단위 시험을 생략하고 빌드")
    parser.add_argument("--web-cache", type=Path, help="ZIP 전용 작업에서 검증한 웹 빌드 경로")
    opts = parser.parse_args()
    if opts.build_only and not opts.out:
        parser.error("--build-only requires --out")
    if opts.web_cache and not opts.build_only:
        parser.error("--web-cache requires --build-only")
    if opts.verify:
        print("프로그램 파일 확인 완료", verify(opts.verify))
        return
    target = opts.out.absolute()
    if (
        target.suffix.lower() != ".zip"
        or target.exists()
        or target.is_symlink()
        or target.resolve().is_relative_to((ROOT / "web").resolve())
    ):
        raise PackageError("웹 폴더 외부에 새 ZIP 파일 이름을 지정해 주세요.")
    # Full CI and ordinary local builds never read a previous dist tree.
    with tempfile.TemporaryDirectory(prefix="ees-build-") as temp:
        dist = opts.web_cache.absolute() if opts.web_cache else Path(temp) / "web"
        if not dist.exists():
            prepare_web(ROOT, dist, build_only=opts.build_only)
        contents = archive(collect(ROOT, dist, os.environ.get("GITHUB_SHA", "")))
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("xb") as out:
        out.write(contents)
    print(target.name, "SHA256", hashlib.sha256(contents).hexdigest(), flush=True)


if __name__ == "__main__":
    try:
        main()
    except (PackageError, subprocess.CalledProcessError, OSError, zipfile.BadZipFile) as error:
        sys.exit(f"프로그램을 확인할 수 없습니다. {error}")
