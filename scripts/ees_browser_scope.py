"""Conservative pytest selection for the flat standalone/tests package. Never import tests."""
import ast
from collections import defaultdict
from pathlib import Path

FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef)
DYNAMIC = {"globals", "locals", "getattr", "getfixturevalue"}
UNRESOLVED = {"__import__", "import_module", "eval", "exec"}


def _parts(tree):
    functions, other = {}, []
    for node in tree.body:
        if isinstance(node, FUNCTIONS):
            if node.name in functions:
                raise ValueError("multiple definitions")
            functions[node.name] = node
        else:
            other.append(ast.dump(node))
    return functions, other


def _ordinary(node):
    # Fixtures, hooks and setup/teardown can affect tests without a Python call.
    if node.name.startswith("test"):
        return all(ast.unparse(d).startswith("pytest.mark.") for d in node.decorator_list)
    return not node.decorator_list and not node.name.startswith(("pytest_", "setup", "teardown", "__"))


def _seeds(module, tree, before):
    if not before:
        return {module}
    old, globals_before = _parts(ast.parse(before))
    new, globals_after = _parts(tree)
    if globals_before != globals_after or old.keys() - new.keys():
        return {module}
    changed = set()
    for name, node in new.items():
        if name in old and ast.dump(node) == ast.dump(old[name]):
            continue
        if not _ordinary(node) or name in old and not _ordinary(old[name]):
            return {module}
        changed.add(f"{module}.{name}")
    # Text-only diffs and staged changes reverted in the worktree still get coverage.
    return changed or {module}


def _dependencies(module, tree, modules, users):
    """Index local calls, imported names, re-exports and consumers of entire modules."""
    for statement in tree.body:
        function = isinstance(statement, FUNCTIONS)
        target = f"{module}.{statement.name}" if function and _ordinary(statement) else module
        for node in ast.walk(statement):
            if ((isinstance(node, ast.Name) and node.id in UNRESOLVED)
                    or (isinstance(node, ast.Attribute) and node.attr in UNRESOLVED)
                    or (isinstance(node, ast.alias) and node.name in UNRESOLVED)):
                raise ValueError("dynamic lookup")
            if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
                users[f"{module}.{node.id}"].add(target)
                if node.id in DYNAMIC:
                    users[f"{module}.*"].add(module)
            elif isinstance(node, ast.Attribute) and node.attr in DYNAMIC:
                users[f"{module}.*"].add(module)
            elif isinstance(node, (ast.Import, ast.ImportFrom)):
                source = getattr(node, "module", None)
                if source in {"tests", "standalone.tests"}:
                    source = None
                for alias in node.names:
                    imported = (source or alias.name).split(".")[-1]
                    if imported not in modules:
                        continue
                    users[imported].add(module)
                    name = alias.asname or alias.name
                    if not source or alias.name == "*" or name.startswith("test"):
                        users[f"{imported}.*"].add(module)
                    else:
                        users[f"{imported}.{alias.name}"].add(target if function else f"{module}.{name}")


def select(paths, root, previous):
    """Return pytest selectors relative to standalone. Widen on uncertain inputs."""
    folder = root / "standalone/tests"
    files = {p.stem: p for p in folder.glob("*.py")}
    all_tests = {p.relative_to(folder.parent).as_posix() for p in folder.rglob("test_*.py")}
    if any(Path(p).stem not in files or not p.startswith("standalone/tests/test_")
           or Path(p).parent != Path("standalone/tests") for p in paths):
        return all_tests
    users = defaultdict(set)
    pending, tests = set(), set()
    try:
        for module, file in files.items():
            tree = ast.parse(file.read_bytes())
            _dependencies(module, tree, files, users)
            if not module.startswith("test_"):
                continue
            tests.add(module)
            tests.update(f"{module}.{node.name}" for node in tree.body
                         if isinstance(node, FUNCTIONS) and node.name.startswith("test"))
            path = file.relative_to(root).as_posix()
            if path in paths:
                before = previous.get(path) if module.startswith("test_browser") else None
                pending.update(_seeds(module, tree, before))
    except (OSError, SyntaxError, ValueError, RecursionError):
        return all_tests

    seen = set()
    while pending:
        symbol = pending.pop()
        if symbol in seen:
            continue
        seen.add(symbol)
        pending.update(users[symbol])
        if "." in symbol:
            pending.update(users[symbol.split(".")[0] + ".*"])
    selected = set()
    for symbol in seen & tests:
        module, _, test = symbol.partition(".")
        selected.add(f"tests/{module}.py" + (f"::{test}" if test else ""))
    for path in paths:
        filename = path.removeprefix("standalone/")
        if not any(case.startswith(filename + "::") for case in selected):
            selected.add(filename)
    return selected
