"""Plan local checks for the deployed React/FastAPI application without starting a server."""
from pathlib import Path
import shutil
import sys

APP = "standalone"
WEB = APP + "/web"
# Keep representative browser flows small. Always include changed test modules.
FLOWS = {
    "tools": ("http109::test_enroll_post_from_new_task_and_publish",),
    "files": ("receive113::test_json_file_request_receives_workbook_and_reopens_without_originals",),
    "authoring": ("builder81::test_graph_edit_route_and_one_api_only",),
    "execution": ("resume", "flow91::test_only_one_live_execution_without_preparation_page_or_duplicate_run"),
    "procedures": ("workflow_delete::test_cancel_and_remove_retains_the_recorded_api_and_tools",
                   "resume::test_one_selection_restores_the_same_review_and_never_submits_it"),
    "account": ("::test_people_permissions_first_login_and_two_tabs",),
    "navigation": ("::test_navigation_search_and_graph_controls",),
    "core": ("::test_end_to_end_workflow",),
}
FEATURES = {
    "tools": "tools", "connections": "tools", "admin": "account", "procedures": "procedures",
    "builder": "authoring", "canvas100": "authoring", "review103": "authoring", "review104": "authoring",
    "graph": "execution", "simulation": "execution", "execution": "execution",
    "knowledge": "navigation", "history": "navigation",
}
DEV = ("scripts/dev_ees.py", "scripts/ees_changes.py", "scripts/ees_scope.py", "scripts/ees_measure.py",
       "scripts/ees_pr_ready.py", "scripts/check_docs.py")
DEV_TESTS = ("test_dev_ees", "test_ees_changes", "test_ees_measure", "test_ees_pr_ready", "test_check_docs")
DEPLOY_TESTS = ("test_ees_deploy_workflow", "test_ees_deploy_workflow_health", "test_ees_deploy_workflow_zip",
                "test_ees_deploy_script", "test_ees_update_download", "test_ees_deploy_state")


def group(path):
    if path.endswith(".md") and ("/" not in path or path.startswith(("docs/", "evals/", "standalone/"))):
        return "docs"
    if path in DEV or path in {"tests/" + name + ".py" for name in DEV_TESTS}:
        return "development"
    if path in {"scripts/manage-ees.ps1", "scripts/ees_update_download.py", "scripts/ees_deploy_state.py",
                "tests/test_ees_deploy_script.py", "tests/test_ees_update_download.py", "tests/test_ees_deploy_state.py"}:
        return "delivery"
    if path.startswith(("scripts/ees_workflow_", "scripts/check_ees_workflow.py",
                        "tests/test_ees_deploy_workflow", ".github/workflows/ees-workflow-zip.yml")):
        return "delivery"
    if not path.startswith("standalone/"):
        return None
    if path.startswith("standalone/web/"):
        return "web"
    if path.startswith("standalone/tests/test_"):
        return "tests"
    if path.startswith("standalone/ees/"):
        return "api"
    return "application"


def browser_case(case):
    name, sep, test = case.partition("::")
    return "tests/test_browser" + ("_" + name if name else "") + ".py" + sep + test


def plan(paths, root):
    """Return a union. Unknown app inputs include the server suite and browser smoke."""
    groups = {group(p) for p in paths}
    groups.discard(None)
    commands, flows, selected = [], set(), set()
    suites = set()
    if "development" in groups:
        suites.update(DEV_TESTS)
    if "delivery" in groups:
        suites.update(DEPLOY_TESTS)
    if suites:
        commands.append((".", [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning",
                               "-m", "unittest", *("tests." + name for name in sorted(suites))]))
    server = bool(groups & {"api", "application"})
    web = "web" in groups
    for path in paths:
        kind = group(path)
        if kind == "web" and not path.startswith(WEB + "/tests/"):
            if path.startswith(WEB + "/src/features/"):
                flows.add(FEATURES.get(path.split("/")[4], "core"))
            elif path.startswith(WEB + "/src/shared/dataflow/"):
                flows.add("execution")
            else:
                flows.add("core")
        elif kind == "tests":
            test = path.removeprefix(APP + "/")
            if (root / path).is_file() and path.endswith(".py"):
                selected.add(test)
            else:
                server = True
                flows.add("core")
        elif kind in {"api", "application"}:
            name = Path(path).stem
            if name.startswith("api_"):
                flows.add("tools")
            elif name in ("accounts", "credentials", "route_grants", "signup"):
                flows.add("account")
            elif name in ("run_commands", "operations", "routing"):
                flows.add("execution")
            elif name in ("definition", "graph", "workflow_commands"):
                flows.add("authoring")
            else:
                flows.add("core")
        if kind in {"web", "api"} and any(word in path.lower() for word in ("file", "attach", "workbook")):
            flows.add("files")
    for flow in flows:
        selected.update(map(browser_case, FLOWS[flow]))
    if server:
        selected.update(p.relative_to(root / APP).as_posix() for p in (root / APP / "tests").glob("test_*.py")
                        if not p.name.startswith("test_browser"))
    # A whole module subsumes an individual scenario. Give pytest each item once.
    selected = {s for s in selected if "::" not in s or s.split("::")[0] not in selected}
    browser = any(s.startswith("tests/test_browser") for s in selected)
    if web or browser:
        npm = shutil.which("npm") or "npm"
        commands.append((WEB, [npm, "test"]))
        if browser:
            commands.append((WEB, [npm, "run", "build"]))
    if selected:
        commands.append((APP, [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning",
                               "-m", "pytest", "-q", *sorted(selected)]))
    return sorted(groups | flows), commands
