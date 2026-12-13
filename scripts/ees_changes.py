"""Find EES feature entry points and run a conservative local subset of the CI checks."""
import argparse
import json
from fnmatch import fnmatchcase
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[1]
SERVER = "agent-pack/skills/ees-work-demo/scripts/ees_workflow_"
UI = "branding/ees/ui/ees-work-"
MOCKS = "docs/mockups/ees-work/"
SUITE = "tests/ees_delivery_suite.py"


class Area(NamedTuple):
    paths: tuple
    tests: tuple
    follow_up: str


# The same table powers navigation and preflight. Anything outside the listed
# source paths goes through quick. Backend and UI areas can deliberately overlap.
AREAS = {
    "tools": Area(
        (SERVER + "api_binding.py", SERVER + "api_catalog.py", SERVER + "api_http.py", SERVER + "api_openapi.py",
         UI + "api-catalog.js", UI + "api-picker.js", "docs/specs/shared-tools.md",
         "tests/test_ees_api_catalog_native.py", "tests/test_ees_api_job_registration_native.py"),
        ("test_ees_api_catalog.py", "test_ees_api_binding.py", "test_ees_api_http.py",
         "test_ees_api_spec_execution.py", "test_ees_work_authoring_ui.cjs"),
        "API 등록 → 작업 연결 → 호출·확정. 화면 변경은 native-compose와 실제 권한별 동작도 확인."),
    "authoring": Area(
        (UI + "designer.js", SERVER + "definition.py", SERVER + "authoring.py", SERVER + "workspace.py"),
        ("test_ees_work_authoring.py", "test_ees_work_workspace.py", "test_ees_work_authoring_ui.cjs"),
        "작성 → 저장 → 게시 → 다시 열기. 화면 흐름은 native-compose와 제품 통합 검사도 확인."),
    "execution": Area(
        (SERVER + "workspace.py", SERVER + "operations.py", SERVER + "execution.py", UI + "launcher.js", UI + "view.js",
         "tests/test_ees_work_figma_runtime_native.py"),
        ("test_ees_work_operations.py", "test_ees_workflow_execution.py", "test_ees_execution_ui.cjs",
         "test_ees_work_figma_runtime_ui.cjs", "test_ees_progress_example.py"),
        "실행 → 판정 → 다음 작업. 권한·중복 호출·재실행과 native-compose·native-execution도 확인."),
    "dashboard": Area(
        (MOCKS + "design-mock-src/27-progress.html", MOCKS + "design-mock-src/28-incident.html",
         SERVER + "workspace.py", "tests/fixtures/ees_progress_example.json"),
        ("test_build_design_mock.py", "test_ees_progress_example.py"),
        "27·28번은 목업. 부분 결과를 포함할지는 미결. 변경한 화면은 mock progress 또는 mock incident로 대조."),
    "dev": Area(
        ("scripts/dev_ees.py", "scripts/ees_changes.py", "scripts/ees_pr_ready.py",
         "scripts/ees_mock_check.py", "scripts/check_docs.py", "scripts/build_design_mock.py"),
        ("test_dev_ees.py", "test_ees_changes.py", "test_ees_pr_ready.py", "test_ees_mock_check.py",
         "test_build_design_mock.py", "test_check_docs.py"),
        "PR 자동 리뷰·CI는 ready로 별도 조회. 로컬 실행은 병합·배포 근거가 아님."),
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode("utf-8")


def changes(ref):
    commit = git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").strip()
    base = git("merge-base", commit, "HEAD").strip()
    names = set()
    # Include commits, index, worktree and new files. Both names in a rename
    # matter. A staged change might be undone only in the working copy.
    for args in (("diff", "--name-only", "--no-renames", base),
                 ("diff", "--name-only", "--no-renames", "--cached", base),
                 ("ls-files", "--others", "--exclude-standard")):
        names.update(git(*args, "-z", "--").split("\0"))
    return base, sorted(names - {""})


# Only these two recorded dashboard bundles have the check.cjs + metadata
# contract. Unknown assets or other scripts must still trigger the fallback.
def mock_screen(path):
    for screen, prefix, date in (("progress", "27", "20261209"), ("incident", "28", "20261210")):
        folder = f"{screen}-{date}"
        page = f"{prefix}-{screen}.html"
        if path in {f"{MOCKS}design-mock-{page}", f"{MOCKS}design-mock-src/{page}",
                    f"{MOCKS}{folder}/metadata.json", f"{MOCKS}{folder}/check.cjs",
                    f"evals/artifacts/{folder}/validation-report.json"} or fnmatchcase(path, f"{MOCKS}{folder}/*.png"):
            return screen
    return None


def selection(paths):
    areas, tests, unknown = set(), set(), []
    for path in paths:
        hits = {k for k, area in AREAS.items() if path in area.paths or
                any(path == "tests/" + name for name in area.tests)}
        if mock_screen(path):
            hits.add("dashboard")
        if hits:
            areas.update(hits)
        elif path.endswith(".md") and ("/" not in path or path.startswith(("docs/", "evals/"))):
            continue
        else:
            unknown.append(path)
    for name in areas:
        tests.update(AREAS[name].tests)
    return sorted(areas), sorted(tests), unknown


def run_checks(args):
    base, paths = changes(args.base)
    areas, tests, unknown = selection(paths)
    print(f"기준 {base[:12]} · 변경 {len(paths)}개 · 기능 {', '.join(areas) or '-'}")
    if not paths:
        print("비교 대상과 변경이 없습니다. 검사를 실행하지 않았습니다.")
        return 0
    py = [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning"]
    commands = [["git", "diff", "--check", base, "--"], ["git", "diff", "--cached", "--check", base, "--"],
                [*py, "scripts/check_docs.py"], [*py, SUITE, "--audit"]]
    if unknown:
        print("개별 검사 범위 밖 → quick:", ", ".join(unknown[:5]))
        commands.append([*py, SUITE, "--quick"])
    else:
        for test in tests:
            commands.append(["node", "tests/" + test] if test.endswith(".cjs")
                            else [*py, SUITE, "--module", test])
    for screen in sorted(set(filter(None, map(mock_screen, paths)))):
        commands.append([*py, "scripts/ees_mock_check.py", screen])
    for name in areas:
        print(AREAS[name].follow_up)
    for path in paths:
        if path.startswith("tests/") and path.endswith("_native.py"):
            print(f"별도 제품 검사 필요 · {path}")
    print("실제 제품 빌드·제품 브라우저 시험·사내 검증은 별도입니다.")
    for path in paths:
        source = ROOT / path
        if path.endswith(".md") and source.is_file() and not source.is_symlink():
            content = source.read_bytes()
            left = 1024 * 1024 - len(content) - content.count(b"\n") + content.count(b"\r\n")
            if left < 50 * 1024:
                print(f"문서 한도 주의 · {path} · CRLF 여유 {left}바이트")
    if args.plan:
        for command in commands:
            print(" ".join(command + (["--output", "<dist>"] if SUITE in command else [])))
        return 0

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    if output.resolve() != output:
        raise ValueError("Redirected dist directory")
    report = Path(tempfile.mkdtemp(prefix="change-", dir=output))
    print(f"결과 {report.relative_to(ROOT)}", flush=True)
    head = git("rev-parse", "HEAD").strip()
    results = []
    for command in commands:
        if SUITE in command:
            command.extend(["--output", str(report)])
        started = time.monotonic()
        with (report / f"{len(results)}.log").open("wb") as log:
            try:
                status = subprocess.run(command, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT).returncode
            except OSError as exc:
                log.write(str(exc).encode("utf-8"))
                status = 1
        elapsed = round(time.monotonic() - started, 2)
        label = " ".join(command[len(py):] if command[0] == sys.executable else command)
        print(f"{'FAIL' if status else 'OK'} · {elapsed}s · {len(results)}.log · {label}", flush=True)
        results.append(dict(command=command, seconds=elapsed, exit_code=status))
    # --quick deliberately skips tests needing a built product.
    skipped = 0
    for record in report.rglob("test_*.json"):
        data = json.loads(record.read_text(encoding="utf-8"))
        skipped += data.get("counts", {}).get("skipped", 0)
    if skipped:
        print(f"건너뛴 Python 시험 {skipped}건 · 모듈별 JSON에서 사유 확인")
    moved = head != git("rev-parse", "HEAD").strip()
    if moved:
        print("검사 도중 HEAD가 변경되었습니다. 다시 검사하세요.")
    summary = dict(skipped=skipped, head=head, head_changed=moved, base=base, areas=areas, changed=paths,
                   fallback=unknown, checks=results)
    (report / "checks.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return int(moved or any(r["exit_code"] for r in results))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    types = parser.add_subparsers(required=True, dest="command")
    types.add_parser("context").add_argument("area", choices=list(AREAS))
    check = types.add_parser("check")
    check.add_argument("--base", default="origin/main", help="비교할 로컬 Git 참조 (기본 origin/main)")
    check.add_argument("--plan", action="store_true", help="예상 검사만 표시")
    args = parser.parse_args()
    if args.command == "context":
        area = AREAS[args.area]
        print("\n".join((*area.paths, *("tests/" + t for t in area.tests), area.follow_up)))
        return 0
    try:
        return run_checks(args)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"검사 준비 실패. 저장소·비교 기준(--base)·공통 이력을 확인하세요. {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    raise SystemExit(main())
