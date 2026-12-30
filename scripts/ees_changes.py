"""Find EES feature entry points and run a conservative local subset of the CI checks."""
import argparse
import importlib.metadata
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from typing import NamedTuple
from zipfile import BadZipFile, ZipFile
from zlib import error as CompressionError

if __package__:
    from . import ees_scope as app
else:
    import ees_scope as app


def native_build():
    if __package__:
        from . import build_ees_frontend, build_ees_webui
    else:
        import build_ees_frontend, build_ees_webui
    return build_ees_frontend, build_ees_webui

ROOT = Path(__file__).resolve().parents[1]
WORK = "agent-pack/skills/ees-work-demo/scripts/"
SERVER = WORK + "ees_workflow_"
UI = "branding/ees/ui/ees-work-"
MOCKS = "docs/mockups/ees-work/"
SUITE = "tests/ees_delivery_suite.py"
EXAMPLES = "tests/fixtures/ees_workflow_examples.json"


class Area(NamedTuple):
    paths: tuple
    tests: tuple
    follow_up: str
    # Affected area is known, but isolating its tests would miss other consumers.
    quick_paths: tuple = ()


# The same table powers navigation and preflight. Anything outside the listed
# source paths goes through quick. Backend and UI areas can deliberately overlap.
AREAS = {
    "core": Area(
        (SERVER + "contract.py", SERVER + "definition.py", SERVER + "view.py", SERVER + "model.py",
         WORK + "workflow_tool.py", WORK + "workflow_tool_examples.json", WORK + "workflow_procedure_examples.json",
         WORK + "workflow_help.json"),
        ("test_ees_workflow.py", "test_ees_workflow_contract.py", "test_ees_workflow_model.py",
         "test_ees_workflow_tool.py", "test_ees_work_routes.py", "test_ees_work_history_reference.py",
         "test_ees_work_workspace.py", "test_ees_work_operations.py"),
        "저장·입력·결과·이력 계약. 사용자 권한과 Native 연결은 contracts·native-contracts도 확인.",
        (WORK + "ees_workflow.py", SERVER + "native.py", WORK + "workflow_policy.json", "tests/workflow_fixture.py")),
    "confluence": Area(
        ("agent-pack/skills/confluence-read/scripts/confluence_tool.py", "scripts/check_confluence_canary.py",
         "examples/confluence/confluence-readonly.openapi.json", "examples/confluence/register_confluence_demo.py",
         "tests/confluence_provider.py", WORK + "workflow_confluence_guide.json"),
        ("test_confluence_read.py", "test_confluence_canary.py", "test_confluence_workflow_sample.py"),
        "문서 조회 및 가이드 등록 → 페이지 조회 → 확정 결과 전달. 합성 시험과 사내 권한·실제 연결을 구분."),
    "frontend": Area(
        (UI + "launcher.js", UI + "view.js", UI + "designer.js", UI + "api-catalog.js", UI + "api-picker.js",
         "tests/test_ees_work_figma_authoring_native.py", "tests/test_ees_work_figma_layout_native.py",
         "tests/test_ees_source_shell_native.py"),
        ("test_ees_branding_build.py", "test_ees_frontend_build.py", "test_ees_native_return_selection.cjs",
         "test_ees_execution_ui.cjs", "test_ees_work_authoring_ui.cjs", "test_ees_work_figma_runtime_ui.cjs",
         "test_ees_work_figma_authoring.py", "test_ees_motion.cjs", "test_ees_v4_drafts.cjs", "test_ees_v4_layout.cjs"),
        "공통 UI → native-compose·native-account의 실제 배치·복귀·권한 확인. 화면 흐름 변경 시 "
        "tests/ees_work_integrated_app.py와 tests/ees_work_native_chat.py도 제품에서 확인.",
        (UI + "launcher.css", "branding/ees/ui/chat-theme.css", "frontend/patches/0001-ees-native-hooks.patch",
         "frontend/open-webui-source.json", "scripts/build_ees_frontend.py", "scripts/build_ees_webui.py",
         "tests/ees_workspace_ui_fixture.cjs", "tests/ees_work_integrated_app.py", "tests/ees_work_integrated_fixture.py",
         "tests/ees_work_native_chat.py")),
    "tools": Area(
        (SERVER + "graph.py", SERVER + "api_binding.py", SERVER + "api_catalog.py", SERVER + "api_http.py", SERVER + "api_openapi.py",
         UI + "api-catalog.js", UI + "api-picker.js", "docs/specs/shared-tools.md",
         WORK + "workflow_confluence_guide.json", EXAMPLES,
         "tests/test_ees_api_catalog_native.py", "tests/test_ees_api_job_registration_native.py"),
        ("test_ees_api_catalog.py", "test_ees_api_binding.py", "test_ees_api_http.py",
         "test_ees_api_spec_execution.py", "test_ees_work_authoring_ui.cjs", "test_ees_workflow_examples.py"),
        "API 등록 → 작업 연결 → 호출·확정. 화면 변경은 native-compose와 실제 권한별 동작도 확인."),
    "authoring": Area(
        (UI + "designer.js", SERVER + "definition.py", SERVER + "authoring.py", SERVER + "workspace.py",
         WORK + "workflow_procedure_examples.json", WORK + "workflow_help.json", EXAMPLES),
        ("test_ees_work_authoring.py", "test_ees_work_workspace.py", "test_ees_work_authoring_ui.cjs",
         "test_ees_work_try.py", "test_ees_workflow_examples.py"),
        "작성 → 저장 → 게시 → 다시 열기. 화면 흐름은 native-compose와 제품 통합 검사도 확인."),
    "execution": Area(
        (SERVER + "workspace.py", SERVER + "operations.py", SERVER + "execution.py", SERVER + "view.py",
         SERVER + "contract.py", SERVER + "definition.py", SERVER + "model.py", UI + "launcher.js", UI + "view.js",
         "tests/test_ees_work_figma_runtime_native.py", EXAMPLES),
        ("test_ees_work_operations.py", "test_ees_workflow_execution.py", "test_ees_execution_ui.cjs",
         "test_ees_work_figma_runtime_ui.cjs", "test_ees_progress_example.py", "test_ees_workflow_examples.py"),
        "실행 → 판정 → 다음 작업. 권한·중복 호출·재실행과 native-compose·native-execution도 확인."),
    "dashboard": Area(
        (MOCKS + "design-mock-src/27-progress.html", MOCKS + "design-mock-src/28-incident.html",
         SERVER + "workspace.py", SERVER + "view.py", "tests/fixtures/ees_progress_example.json"),
        ("test_build_design_mock.py", "test_ees_progress_example.py"),
        "27·28번은 목업. 부분 결과를 포함할지는 미결. 변경한 화면은 mock progress 또는 mock incident로 대조."),
    "dev": Area(
        ("scripts/dev_ees.py", "scripts/ees_changes.py", "scripts/ees_pr_ready.py", "scripts/ees_measure.py",
         "scripts/ees_mock_check.py", "scripts/check_docs.py", "scripts/build_design_mock.py"),
        ("test_dev_ees.py", "test_ees_changes.py", "test_ees_pr_ready.py", "test_ees_measure.py", "test_ees_mock_check.py",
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
        capture = path.rpartition("/")[0] == MOCKS + folder and path.endswith(".png")
        if capture or path in {f"{MOCKS}design-mock-{page}", f"{MOCKS}design-mock-src/{page}",
                               f"{MOCKS}{folder}/metadata.json", f"{MOCKS}{folder}/check.cjs",
                               f"evals/artifacts/{folder}/validation-report.json"}:
            return screen
    return None


def selection(paths):
    areas, tests, fallback = set(), set(), []
    for path in paths:
        shared = {k for k, area in AREAS.items() if path in area.quick_paths}
        hits = {k for k, area in AREAS.items() if path in area.paths or
                any(path == "tests/" + name for name in area.tests)}
        if path.startswith("frontend/workspace/"):
            shared.add("frontend")
        if mock_screen(path):
            hits.add("dashboard")
        areas.update(hits | shared)
        docs = path.endswith(".md") and ("/" not in path or path.startswith(("docs/", "evals/")))
        if shared or not (hits or docs):
            fallback.append(path)
    for name in areas:
        tests.update(AREAS[name].tests)
    return sorted(areas), sorted(tests), fallback


def product_inputs():
    """Advisory only. Never install or launch a product during check --plan."""
    frontend, _ = native_build()
    inventory = ROOT / "evals/assets/restructure-step0b-20261001/venv-final-inventory.json"
    try:
        packages = json.loads(inventory.read_text(encoding="utf-8"))["packages"]
        required = {**packages, "ftfy": "6.3.1", "wcwidth": "0.2.13"}
        mismatched = 0
        for name, version in required.items():
            try:
                mismatched += importlib.metadata.version(name) != version
            except importlib.metadata.PackageNotFoundError:
                mismatched += 1
        yield f"현재 Python {sys.version.split()[0]} (기준 3.11) · 고정 패키지 {len(required)}개 중 누락·버전 차이 {mismatched}개"
    except (OSError, ValueError, KeyError, TypeError):
        yield "현재 Python · 제품 의존성 목록 확인 불가"

    chrome = os.environ.get("EES_TEST_CHROME") or "google-chrome"
    yield "브라우저 · " + ("실행 파일 있음" if shutil.which(chrome) else "EES_TEST_CHROME 설정 필요")
    directory = ROOT / (os.environ.get("EES_TEST_BRANDING_DIR") or "dist/branding")
    built = ROOT / (os.environ.get("EES_TEST_FRONTEND_DIR") or "dist/frontend")
    try:
        inputs = frontend._source_inputs()
    except (OSError, ValueError, KeyError, TypeError):
        yield "빌드 자료 확인 불가 · 화면 원본을 확인해 주세요."
        return
    try:
        matches = frontend._json(built / "manifest.json")["source_inputs"] == inputs
        yield "화면 빌드 입력 · " + ("소스 일치" if matches else "소스 불일치, 다시 빌드 필요")
    except FileNotFoundError:
        yield "화면 빌드 입력 · 없음, EES_TEST_FRONTEND_DIR 확인 필요"
    except (OSError, ValueError, KeyError, TypeError):
        yield "화면 빌드 자료 확인 불가 · manifest.json 확인 필요"
    # A packaged product can still be tested without the local frontend build.
    try:
        yield "제품 wheel · " + wheel_status(directory, inputs)
    except (OSError, ValueError, KeyError, TypeError, BadZipFile, CompressionError, RuntimeError, EOFError):
        yield "제품 wheel · 빌드 자료 확인 불가, manifest.json과 제품 파일 확인 필요"


def wheel_status(directory, inputs):
    frontend, branding = native_build()
    wheel = directory / branding.WHEEL_FILENAME
    if not wheel.is_file():
        return "없음, EES_TEST_BRANDING_DIR 확인 필요"
    manifest = frontend._json(directory / "manifest.json")
    if manifest["source_frontend"]["source_inputs"] != inputs:
        return "화면 소스 불일치, 다시 빌드 필요"
    if manifest["wheel"] != dict(filename=wheel.name, size=wheel.stat().st_size, sha256=branding.sha256_file(wheel)):
        return "파일 크기 또는 해시 불일치"
    # The frontend fingerprint does not include the Python workflow modules.
    with ZipFile(wheel) as archive:
        for source, target in branding.WORK_ASSETS.items():
            if archive.read(target) != (branding.WORK_DIR / source).read_bytes():
                return "업무 소스 불일치, 다시 패키징 필요"
    return "화면 입력·업무 소스·파일 해시 일치"


def run_checks(args):
    base, paths = changes(args.base)
    active, app_commands = app.plan(paths, ROOT)
    legacy = [path for path in paths if not app.group(path)]
    areas, tests, fallback = selection(legacy)
    if active:
        print("71번 · " + ", ".join(active))
    print(f"기준 {base[:12]} · 변경 {len(paths)}개 · 기능 {', '.join(areas) or '-'}")
    if args.plan and ("frontend" in areas or any(p.endswith("_native.py") for p in paths)):
        print("제품 통합 시험 사전 점검 (설치·실행 없음)")
        for item in product_inputs():
            print("  " + item)
    if not paths:
        print("비교 대상과 변경이 없습니다. 검사를 실행하지 않았습니다.")
        return 0
    py = [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning"]
    commands = [["git", "diff", "--check", base, "--"], ["git", "diff", "--cached", "--check", base, "--"],
                [*py, "scripts/check_docs.py"]]
    if legacy:
        commands.append([*py, SUITE, "--audit"])
    if fallback:
        print("공통·미분류 변경 → quick:", ", ".join(fallback[:5]))
        commands.append([*py, SUITE, "--quick", "--parallel"])
    else:
        for test in tests:
            commands.append([*py, SUITE, "--module", test])
    for screen in sorted(set(filter(None, map(mock_screen, paths)))):
        commands.append([*py, "scripts/ees_mock_check.py", screen])
    for name in areas:
        print(AREAS[name].follow_up)
    for path in paths:
        if path.startswith("tests/") and path.endswith("_native.py"):
            print(f"별도 제품 검사 필요 · {path}")
    if legacy:
        print("Native 제품 빌드·브라우저 시험과 현장 검증은 별도입니다.")
    commands = [(".", cmd) for cmd in commands] + app_commands
    for path in paths:
        source = ROOT / path
        if path.endswith(".md") and source.is_file() and not source.is_symlink():
            content = source.read_bytes()
            left = 1024 * 1024 - len(content) - content.count(b"\n") + content.count(b"\r\n")
            if left < 50 * 1024:
                print(f"문서 한도 주의 · {path} · CRLF 여유 {left}바이트")
    if args.plan:
        for directory, command in commands:
            print(f"[{directory}]", " ".join(command + (["--output", "<dist>"] if SUITE in command else [])))
        return 0

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    if output.resolve() != output:
        raise ValueError("Redirected dist directory")
    report = Path(tempfile.mkdtemp(prefix="change-", dir=output))
    print(f"결과 {report.relative_to(ROOT)}", flush=True)
    head = git("rev-parse", "HEAD").strip()
    results = []
    for directory, command in commands:
        if SUITE in command:
            command.extend(["--output", str(report)])
        started = time.monotonic()
        with (report / f"{len(results)}.log").open("wb") as log:
            try:
                if directory == app.APP and any(s.startswith("tests/test_browser") for s in command):
                    if not shutil.which(os.environ.get("EES_CHROMIUM") or "chromium"):
                        raise OSError("EES_CHROMIUM 설정 필요. 브라우저 검사를 건너뛰지 않습니다.")
                status = subprocess.run(command, cwd=ROOT / directory, stdout=log, stderr=subprocess.STDOUT).returncode
            except OSError as exc:
                log.write(str(exc).encode("utf-8"))
                status = 1
        elapsed = round(time.monotonic() - started, 2)
        label = " ".join(command[len(py):] if command[0] == sys.executable else command)
        print(f"{'FAIL' if status else 'OK'} · {elapsed}s · {len(results)}.log · {label}", flush=True)
        results.append(dict(directory=directory, command=command, seconds=elapsed, exit_code=status))
        if directory == app.WEB and status and "build" in command:
            print("빌드 실패. 이전 화면으로 브라우저 검사를 진행하지 않습니다.")
            break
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
    summary = dict(skipped=skipped, head=head, head_changed=moved, base=base, areas=areas + active, changed=paths,
                   fallback=fallback, checks=results)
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
        print("\n".join((*area.paths, *(f"{p} (quick)" for p in area.quick_paths),
                         *("tests/" + t for t in area.tests), area.follow_up)))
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
