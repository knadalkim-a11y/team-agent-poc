"""Local change selection must never narrow a PR or release check."""
from argparse import Namespace
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from scripts import ees_changes as changes
from tests import ees_delivery_suite as suite


class ChangeTests(unittest.TestCase):
    def test_map_uses_real_entry_points_and_source_only_tests(self):
        local = set(suite.QUICK_MODULES)
        for name in suite.QUICK_SUITES:
            local.update(suite.selected(name))
            local.update(suite.NODE_SCRIPTS.get(name, []))
        for name, area in changes.AREAS.items():
            for path in area.paths:
                self.assertTrue((changes.ROOT / path).is_file(), path)
            self.assertFalse(set(area.tests) - local, name)

    def test_shared_code_uses_union_and_unknown_mixed_changes_fall_back(self):
        names, tests, unknown = changes.selection([changes.SERVER + "workspace.py", "README.md"])
        self.assertEqual(names, ["authoring", "dashboard", "execution"])
        self.assertEqual(len(tests), len(set(tests)))
        self.assertIn("test_ees_progress_example.py", tests)
        self.assertFalse(unknown)
        self.assertEqual(changes.selection(["docs/STATUS.md", "CHANGELOG.md"]), ([], [], []))
        for path in ["some/new.py", "agent-pack/SKILL.md", "tests/test_new.py",
                     "branding/ees/ui/ees-work-launcher.css", ".github/workflows/ees-delivery.yml"]:
            self.assertEqual(changes.selection([changes.UI + "api-catalog.js", path])[2], [path])

    def test_dashboard_review_includes_browser_on_source_capture_or_report_change(self):
        for feature, page, folder in (("progress", "27-progress", "progress-20261209"),
                                       ("incident", "28-incident", "incident-20261210")):
            paths = ["README.md", changes.MOCKS + "design-mock-" + page + ".html",
                     changes.MOCKS + "design-mock-src/" + page + ".html",
                     f"evals/artifacts/{folder}/validation-report.json"] + [
                changes.MOCKS + folder + "/" + name for name in ("metadata.json", "check.cjs", "test.png")]
            self.assertEqual(changes.selection(paths)[2], [])
            for path in paths[1:]:
                self.assertEqual(changes.mock_screen(path), feature)
            with patch.object(changes, "changes", return_value=("a"*40, paths)), redirect_stdout(io.StringIO()) as log:
                changes.run_checks(Namespace(plan=True, base="main"))
            self.assertIn("ees_mock_check.py " + feature, log.getvalue())
            self.assertNotIn("--quick", log.getvalue())
            self.assertIsNone(changes.mock_screen(changes.MOCKS + folder + "/new.cjs"))

    def test_git_includes_branch_staged_deleted_and_untracked(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(changes, "ROOT", Path(temp)):
            root = changes.ROOT
            changes.git("init", "--quiet")
            def commit():
                changes.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                            "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "example")
            for name in ("remove", "staged", "edit"):
                (root / name).write_bytes(b"base\n")
            changes.git("add", ".")
            commit()
            base = changes.git("rev-parse", "HEAD").strip()
            changes.git("mv", "remove", "renamed")
            commit()
            (root / "staged").write_bytes(b"staged\n")
            changes.git("add", "staged")
            (root / "staged").write_bytes(b"base\n")
            (root / "edit").write_bytes(b"edited\n")
            (root / "새 파일").touch()
            self.assertEqual(changes.changes(base), (base, ["edit", "remove", "renamed", "staged", "새 파일"]))

    def test_plan_has_no_side_effects_and_run_keeps_failures(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(changes, "ROOT", Path(temp)), \
                patch.object(changes, "changes", return_value=("a"*40, ["new.py"])), \
                patch.object(changes, "git", return_value="b"*40), \
                patch.object(changes.subprocess, "run") as run, redirect_stdout(io.StringIO()) as log:
            args = Namespace(base="main", plan=True)
            self.assertEqual(changes.run_checks(args), 0)
            self.assertIn("--quick", log.getvalue())
            self.assertFalse((changes.ROOT / "dist").exists())
            run.assert_not_called()
            args.plan = False
            run.side_effect = lambda cmd, **kw: Namespace(returncode=int("--audit" in cmd))
            self.assertEqual(changes.run_checks(args), 1)
            result = next((changes.ROOT / "dist").glob("*/checks.json"))
            checks = json.loads(result.read_text(encoding="utf-8"))["checks"]
            self.assertEqual([entry["exit_code"] for entry in checks], [0, 0, 0, 1, 0])

    def test_context_works_without_windows_server(self):
        result = subprocess.run([sys.executable, "scripts/dev_ees.py", "context", "tools"], cwd=changes.ROOT,
                                capture_output=True, check=True)
        self.assertIn(b"ees_workflow_api_binding.py", result.stdout)
        self.assertIn(b"test_ees_api_http.py", result.stdout)

    def test_initial_instructions_fit_default_limit_even_with_windows_line_endings(self):
        text = (changes.ROOT / "AGENTS.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(text.replace("\n", "\r\n").encode("utf-8")), 32768)
