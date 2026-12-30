"""Select local, impact-based Workflow 71 checks and retain their timings."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

if __package__:
    from . import ees_scope as app
else:
    import ees_scope as app


ROOT = Path(__file__).resolve().parents[1]
AREAS = {
    "tools": ("standalone/web/src/features/tools", "standalone/ees/engine/api_http.py",
              "standalone/tests/test_ees_api_http.py"),
    "authoring": ("standalone/web/src/features/builder", "standalone/web/src/features/canvas100",
                  "standalone/ees/engine/authoring.py", "standalone/tests/test_browser_builder81.py"),
    "execution": ("standalone/web/src/features/execution", "standalone/ees/engine/run_commands.py",
                  "standalone/tests/test_browser_resume.py"),
    "dashboard": ("standalone/web/src/features/knowledge", "standalone/web/src/features/procedures",
                  "standalone/tests/test_browser.py"),
    "core": ("standalone/ees/app.py", "standalone/ees/storage.py", "standalone/tests/test_migration.py"),
    "delivery": ("scripts/manage-ees.ps1", "scripts/ees_workflow_control.py", "tests/test_ees_deploy_workflow.py"),
    "dev": ("scripts/ees_scope.py", "scripts/ees_changes.py", "tests/test_ees_changes.py"),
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


def run_checks(args):
    base, paths = changes(args.base)
    areas, app_commands = app.plan(paths, ROOT)
    print(f"기준 {base[:12]} · 변경 {len(paths)}개 · 검사 {', '.join(areas) or '-'}")
    if not paths:
        print("비교 대상과 변경이 없습니다. 검사를 실행하지 않았습니다.")
        return 0
    py = [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning"]
    commands = [(".", ["git", "diff", "--check", base, "--"]),
                (".", ["git", "diff", "--cached", "--check", base, "--"]),
                (".", [*py, "scripts/check_docs.py"]), *app_commands]
    if args.plan:
        for directory, command in commands:
            print(f"[{directory}]", " ".join(command))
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
    moved = head != git("rev-parse", "HEAD").strip()
    if moved:
        print("검사 도중 HEAD가 변경되었습니다. 다시 검사하세요.")
    summary = dict(head=head, head_changed=moved, base=base, areas=areas, changed=paths, checks=results)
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
        print("\n".join(AREAS[args.area]))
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
