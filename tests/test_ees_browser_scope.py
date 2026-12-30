"""Offline dependency planning. Synthetic modules are parsed, never executed."""
import tempfile
import unittest
from pathlib import Path

from scripts import ees_scope


class BrowserScopeTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.folder = self.root / "standalone/tests"
        self.folder.mkdir(parents=True)
        self.source = "def action(): return 1\ndef test_a(): action()\ndef test_b(): pass\n"
        self.path = self.write("test_browser", self.source.replace("return 1", "return 2"))

    def write(self, module, source):
        path = self.folder / (module + ".py")
        path.write_text(source, encoding="utf-8")
        return path.relative_to(self.root).as_posix()

    def plan(self, *extra, before=None):
        _, commands = ees_scope.plan([self.path, *extra], self.root,
                                     previous={self.path: self.source if before is None else before})
        return {case for d, cmd in commands if d == "standalone" for case in cmd if case.startswith("tests/")}

    def test_helper_alias_transitive_reexport_and_local_import(self):
        self.write("test_browser_flow", "from .test_browser import action as start\n"
                   "def run(): start()\ndef test_here(): run()\ndef test_b(): pass\n")
        self.write("helpers", "from tests.test_browser_flow import run as wrapper\n")
        self.write("test_browser_other", "def test_other():\n from .helpers import wrapper\n wrapper()\n"
                   "def test_no(): pass\n")
        self.write("test_browser_unrelated", "def action(): pass\ndef test_skip(): action()\n")
        self.assertEqual(self.plan(), {"tests/test_browser.py::test_a", "tests/test_browser_flow.py::test_here",
                                      "tests/test_browser_other.py::test_other"})

    def test_parametrized_async_test_selects_all_parameters_and_preserves_feature_examples(self):
        before = "raise RuntimeError('do not execute')\n@pytest.mark.parametrize('x', [1])\n" \
                 "async def test_x(x): pass\ndef test_y(): pass"
        self.write("test_browser", before.replace("[1]", "[1, 2]"))
        self.assertEqual(self.plan("standalone/web/src/features/procedures/Overview.jsx", before=before),
                         {"tests/test_browser.py::test_x",
                          *map(ees_scope.browser_case, ees_scope.FLOWS["procedures"])})

    def test_fixtures_globals_deletion_and_unavailable_base_include_whole_consumers(self):
        self.write("test_browser_other", "from .test_browser import action\ndef test_other(): pass")
        for before in ("", self.source, "@pytest.fixture\n" + self.source,
                       "VALUE = 1\n" + self.source, self.source + "def gone(): pass\n"):
            with self.subTest(before=before):
                self.write("test_browser", self.source)
                self.assertEqual(self.plan(before=before), {"tests/test_browser.py", "tests/test_browser_other.py"})

    def test_module_import_star_reference_dynamic_lookup_and_class_widen(self):
        for source in ("from .test_browser import *", "import tests.test_browser as other",
                       "from tests import test_browser as other", "from . import test_browser",
                       "from .test_browser import action\nclass TestSuite:\n def test_call(self): action()",
                       "from .test_browser import action\ndef test_call(): globals()['action']()"):
            with self.subTest(source=source):
                self.write("test_browser_more", source + "\ndef test_other(): pass")
                self.assertIn("tests/test_browser_more.py", self.plan())

    def test_broken_syntax_removed_files_or_shared_setup_include_all_tests(self):
        self.write("test_browser_more", "def test_x(): pass")
        self.write("test_server", "def test_y(): pass")
        all_files = {"tests/test_browser_more.py", "tests/test_browser.py", "tests/test_server.py"}
        self.assertEqual(self.plan(before="def :"), all_files)
        for path in ("standalone/tests/conftest.py", "standalone/tests/test_removed.py"):
            self.assertTrue(all_files <= self.plan(path))
        self.write("test_browser", "bad syntax")
        self.assertEqual(self.plan(), all_files)

    def test_nonbrowser_module_still_runs_whole_and_covers_importers(self):
        server = self.write("test_server", "def helper(): pass\ndef test_y(): pass")
        self.write("test_browser_more", "from .test_server import helper\ndef test_x(): helper()")
        self.assertTrue({"tests/test_server.py", "tests/test_browser_more.py"} <= self.plan(server))

    def test_new_file_helper_only_change_or_cycle_cannot_empty_selection(self):
        self.write("test_browser", "def a(): b()\ndef b(): a()\ndef test_x(): pass")
        self.assertEqual(self.plan(before="def a(): pass\ndef b(): a()\ndef test_x(): pass"),
                         {"tests/test_browser.py"})
        _, commands = ees_scope.plan([self.path], self.root)
        self.assertIn("tests/test_browser.py", commands[-1][1])

    def test_unknown_imports_and_pytest_configuration_do_not_filter_an_unrelated_test(self):
        self.write("test_browser_other", "def test_x(): pass")
        self.assertIn("tests/test_browser_other.py", self.plan("standalone/pyproject.toml"))
        self.write("test_browser_other", "from importlib import import_module as load\n"
                   "def test_x(): load('tests.test_browser').action()")
        self.assertIn("tests/test_browser_other.py", self.plan())

    def test_class_and_local_helper_uses_include_the_whole_class_module(self):
        self.write("test_browser_more", "from .test_browser import action\n"
                   "def wrapper(): action()\nclass TestReader:\n def test_flow(self): wrapper()")
        self.assertIn("tests/test_browser_more.py", self.plan())
