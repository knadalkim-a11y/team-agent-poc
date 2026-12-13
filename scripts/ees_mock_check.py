"""Check a dashboard mock in an isolated output directory. Requires Node Playwright and Chromium."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
MOCKS = Path("docs/mockups/ees-work")
SCREENS = ("progress", "incident")


def unique(folder, pattern):
    matches = sorted(folder.glob(pattern))
    if len(matches) != 1:
        raise ValueError(f"Expected one {pattern}, found {len(matches)} under {folder}")
    return matches[0]


def normalized(path):
    return path.read_bytes().replace(b"\r\n", b"\n")


def check(screen, build_args=()):
    mocks = ROOT / MOCKS
    page = unique(mocks, f"design-mock-[0-9]*-{screen}.html")
    checker = unique(mocks, f"{screen}-????????/check.cjs")
    source = mocks / "design-mock-src" / page.name.removeprefix("design-mock-")
    metadata = json.loads(checker.with_name("metadata.json").read_text(encoding="utf-8"))
    recorded = metadata.get("checks") or metadata["browser_check"]
    baseline_path = Path("evals/artifacts") / checker.parent.name / "validation-report.json"
    if (recorded["report"] != baseline_path.as_posix()
            or recorded["script"] != checker.relative_to(ROOT).as_posix()):
        raise ValueError("Unexpected mock checker or report path")
    baseline = json.loads((ROOT / baseline_path).read_text(encoding="utf-8"))
    record = metadata["mock"]
    for path, field, digest in ((source, "source", "source_sha256"), (page, "file", "sha256")):
        if path.relative_to(ROOT).as_posix() != record[field] or sha256(normalized(path)).hexdigest() != record[digest]:
            raise ValueError(f"Mock does not match metadata: {path.name}")

    dist = ROOT / "dist"
    if dist.resolve() != dist:
        raise ValueError("Refusing a redirected dist directory")
    dist.mkdir(exist_ok=True)
    out = Path(tempfile.mkdtemp(prefix=f"mock-{screen}-", dir=dist))
    print(f"Mock evidence: {out}", flush=True)
    if build_args:
        rebuilt = out / page.name
        subprocess.run([sys.executable, ROOT / "scripts/build_design_mock.py", source, rebuilt, *build_args],
                       check=True)
        if normalized(rebuilt) != normalized(page):
            raise ValueError(f"Rebuild differs from {page.name}")
        page = rebuilt
    else:
        print("Checking the recorded HTML only (no rebuild)", flush=True)

    report = out / "validation-report.json"
    subprocess.run(["node", checker, page, out, report], check=True)
    result = json.loads(report.read_text(encoding="utf-8"))
    expected = {item if isinstance(item, str) else item["file"] for item in metadata["captures"]}
    captured = set()
    for file in out.glob("*.png"):
        with file.open("rb") as image:
            if image.read(8) != b"\x89PNG\r\n\x1a\n":
                raise ValueError(f"Invalid screenshot: {file.name}")
        captured.add(file.name)
    if (result["file"] != page.name or result["revision"] != metadata["revision"]
            or result != baseline or not result["sizes"] or not result["names"]
            or len(result["names"]) != result["checks"] or result["checks"] != result["passed"]
            or result["failed"] or any(result["problems"].values()) or not expected or captured != expected):
        raise ValueError(f"Failed or incomplete mock check: {report}")
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("screen", choices=SCREENS)
    sources = parser.add_mutually_exclusive_group()
    sources.add_argument("--wheel", type=Path, help="Rebuild with pinned Open WebUI wheel and compare")
    sources.add_argument("--fonts-dir", type=Path, help="Rebuild with pinned fonts and compare")
    args = parser.parse_args()
    build_args = []
    if args.wheel:
        build_args = ["--wheel", args.wheel]
    if args.fonts_dir:
        build_args = ["--fonts-dir", args.fonts_dir]
    try:
        check(args.screen, build_args)
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"Mock check failed: {error}") from None


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    main()
