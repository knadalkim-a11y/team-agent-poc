"""Plan local checks for the deployed React/FastAPI application without starting a server."""
import shutil
import sys
from pathlib import Path

if __package__:
    from . import ees_browser_scope
else:
    import ees_browser_scope

APP = "standalone"
WEB = APP + "/web"
# Keep representative browser flows small. Add impacted tests separately.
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
       "scripts/ees_pr_ready.py", "scripts/check_docs.py", "scripts/ees_browser_scope.py", "scripts/ees_web_build.py")
DEV_TESTS = ("test_dev_ees", "test_ees_changes", "test_ees_measure", "test_ees_pr_ready", "test_check_docs",
             "test_ees_browser_scope", "test_ees_web_build")
DEPLOY_TESTS = ("test_ees_deploy_workflow", "test_ees_deploy_workflow_health", "test_ees_deploy_workflow_zip",
                "test_ees_deploy_script", "test_ees_update_download", "test_ees_deploy_state",
                "test_ees_deploy_accept", "test_ees_deploy_process", "test_ees_deploy_stop_target",
                "test_ees_deploy_port")


def group(path):
    if path.endswith(".md") and ("/" not in path or path.startswith(("docs/", "evals/", "standalone/"))):
        return "docs"
    if path in DEV or path in {"tests/" + name + ".py" for name in DEV_TESTS}:
        return "development"
    if path in {"deploy.ps1", "scripts/manage-ees.ps1", "scripts/ees_update_download.py",
                "scripts/allow-ees-api.ps1", "scripts/connect-ees-api.ps1", "scripts/ees_allow_api.py",
                "scripts/check_ees_workflow.py"} or path.startswith((
                    "scripts/ees_workflow_", "scripts/ees_deploy_", ".github/workflows/ees-")):
        return "delivery"
    if path in {"tests/" + name + ".py" for name in DEPLOY_TESTS}:
        return "delivery"
    if path.startswith("docs/mockups/"):
        return "mock"
    if not path.startswith("standalone/"):
        return "unclassified"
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


def needs_browser(items):
    return any(Path(item.split("::")[0]).name.startswith("test_browser") for item in items)


def plan(paths, root, *, previous=None):
    """Return a union. Unknown app inputs include the server suite and browser smoke."""
    groups = {group(p) for p in paths}
    commands, flows, selected = [], set(), set()
    suites = set()
    if "development" in groups:
        suites.update(DEV_TESTS)
    if "delivery" in groups:
        suites.update(DEPLOY_TESTS)
    if "unclassified" in groups:
        commands.append((".", [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning",
                               "-m", "unittest", "discover", "-s", "tests"]))
        flows.add("core")
    elif suites:
        commands.append((".", [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning",
                               "-m", "unittest", *("tests." + name for name in sorted(suites))]))
    if "mock" in groups:
        folders = {Path(p).parent for p in paths if group(p) == "mock"}
        tests = sorted(p.relative_to(root).as_posix() for folder in folders
                       for p in (root / folder).glob("*.test.mjs") if p.is_file())
        if tests:
            commands.append((".", ["node", "--test", *tests]))
    server = bool(groups & {"api", "application", "unclassified"})
    web = "web" in groups
    test_paths = {p for p in paths if p.startswith(APP + "/tests/") and p.endswith(".py")}
    if APP + "/pyproject.toml" in paths or APP + "/conftest.py" in paths:
        test_paths.add(APP + "/tests/conftest.py")
    if test_paths:
        selected.update(ees_browser_scope.select(test_paths, root, previous or {}))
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
            if not (root / path).is_file() or not path.endswith(".py"):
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
    browser = needs_browser(selected)
    if web or browser:
        npm = shutil.which("npm") or "npm"
        commands.append((WEB, [npm, "test"]))
        if browser:
            commands.append((WEB, [npm, "run", "build"]))
    if selected:
        commands.append((APP, [sys.executable, "-X", "warn_default_encoding", "-W", "error::EncodingWarning",
                               "-m", "pytest", "-q", *sorted(selected)]))
    return sorted(groups | flows), commands
