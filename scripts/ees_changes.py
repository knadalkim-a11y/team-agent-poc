"""Select local, impact-based Workflow 71 checks and retain their timings."""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from contextlib import nullcontext
from pathlib import Path

if __package__:
    from . import ees_scope as app
    from . import ees_web_build
else:
    import ees_scope as app
    import ees_web_build


ROOT = Path(__file__).resolve().parents[1]
PYTHON = [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning"]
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


def previous_sources(base, paths):
    """Missing, new or partially staged modules must not be narrowed to a few cases."""
    candidates = [p for p in paths if p.startswith("standalone/tests/test_browser") and p.endswith(".py")]
    if not candidates:
        return {}
    staged = set(git("diff", "--cached", "--name-only", "--no-renames", "-z", base, "--", *candidates).split("\0"))
    unstaged = set(git("diff", "--name-only", "--no-renames", "-z", "--", *candidates).split("\0"))
    existing = set(git("ls-tree", "-r", "-z", "--name-only", base, "--", *candidates).split("\0"))
    safe = existing - (staged & unstaged)
    return {p: subprocess.check_output(["git", "show", f"{base}:{p}"], cwd=ROOT) for p in candidates if p in safe}


def plan_for(ref):
    base, paths = changes(ref)
    areas, commands = app.plan(paths, ROOT, previous=previous_sources(base, paths))
    return base, paths, areas, [
        (".", ["git", "diff", "--check", base, "--"]),
        (".", ["git", "diff", "--cached", "--check", base, "--"]),
        (".", [*PYTHON, "scripts/check_docs.py"]), *commands,
    ]


def clean_tree():
    return not git("--no-optional-locks", "status", "--porcelain", "-z", "--untracked-files=normal")


def verified_report(directory, head, base):
    """Bind local results to the exact PR, including its complete current check plan."""
    folder = (ROOT / directory).resolve()
    if folder.parent != ROOT / "dist" or not folder.name.startswith("change-"):
        return False
    data = json.loads((folder / "checks.json").read_bytes())
    if (data["head"] != head or data["base"] != base or data["head_changed"] is not False
            or data["clean"] is not True or git("rev-parse", "HEAD").strip() != head or not clean_tree()):
        return False
    ancestor, paths, areas, commands = plan_for(base)
    results = data["checks"]
    return bool(paths and ancestor == base and data["changed"] == paths and data["areas"] == areas
                and len(commands) == len(results)
                and all(r["directory"] == cwd and r["command"] == cmd and r["exit_code"] == 0
                        for (cwd, cmd), r in zip(commands, results)))


def run_checks(args):
    output = ROOT / "dist"
    if output.resolve() != output:
        raise ValueError("Redirected dist directory")
    if not args.plan:
        head = git("rev-parse", "HEAD").strip()
        clean = clean_tree()
    base, paths, areas, commands = plan_for(args.base)
    print(f"기준 {base[:12]} · 변경 {len(paths)}개 · 검사 {', '.join(areas) or '-'}")
    if not paths:
        print("비교 대상과 변경이 없습니다. 검사를 실행하지 않았습니다.")
        return 0
    if args.plan:
        for directory, command in commands:
            print(f"[{directory}]", " ".join(command))
        return 0

    output.mkdir(exist_ok=True)
    has_build = any(cwd == app.WEB and cmd[1:] == ["run", "build"] for cwd, cmd in commands)
    with ees_web_build.web_session(output) if has_build else nullcontext():
        return execute(commands, output, base, head, clean, paths, areas, getattr(args, "rebuild", False))


def execute(commands, output, base, head, clean, paths, areas, rebuild):
    report = Path(tempfile.mkdtemp(prefix="change-", dir=output))
    print(f"결과 {report.relative_to(ROOT)}", flush=True)
    results = []
    for directory, command in commands:
        reused = False
        started = time.monotonic()
        with (report / f"{len(results)}.log").open("wb") as log:
            try:
                if (directory == app.APP and app.needs_browser(command)
                        and not shutil.which(os.environ.get("EES_CHROMIUM") or "chromium")):
                    raise OSError("EES_CHROMIUM 설정 필요. 브라우저 검사를 건너뛰지 않습니다.")
                if directory == app.WEB and command[1:] == ["run", "build"]:
                    status, reused = ees_web_build.build(
                        ROOT / directory, output / "web-build.json", command, log, force=rebuild)
                else:
                    status = subprocess.run(command, cwd=ROOT / directory, stdout=log,
                                            stderr=subprocess.STDOUT, check=False).returncode
            except OSError as exc:
                log.write(str(exc).encode("utf-8"))
                status = 1
        elapsed = round(time.monotonic() - started, 2)
        label = " ".join(command[len(PYTHON):] if command[0] == sys.executable else command)
        outcome = "FAIL" if status else "REUSE" if reused else "OK"
        print(f"{outcome} · {elapsed}s · {len(results)}.log · {label}", flush=True)
        results.append({"directory": directory, "command": command, "seconds": elapsed,
                        "exit_code": status, "reused": reused})
        if directory == app.WEB and status and "build" in command:
            print("빌드 실패. 이전 화면으로 브라우저 검사를 진행하지 않습니다.")
            break
    moved = head != git("rev-parse", "HEAD").strip()
    if moved:
        print("검사 도중 HEAD가 변경되었습니다. 다시 검사하세요.")
    finished_clean = clean_tree()
    if clean and not finished_clean:
        print("검사 중 작업 트리가 바뀌었습니다. 변경 내용을 확인하고 다시 검사하세요.")
    summary = {"head": head, "head_changed": moved, "clean": clean and finished_clean, "base": base,
               "areas": areas, "changed": paths, "checks": results}
    (report / "checks.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return int(moved or (clean and not finished_clean) or any(r["exit_code"] for r in results))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    types = parser.add_subparsers(required=True, dest="command")
    types.add_parser("context").add_argument("area", choices=list(AREAS))
    check = types.add_parser("check")
    check.add_argument("--base", default="origin/main", help="비교할 로컬 Git 참조 (기본 origin/main)")
    check.add_argument("--rebuild", action="store_true", help="로컬 웹 빌드를 재사용하지 않고 새로 실행")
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
