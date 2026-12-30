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


class ChangeTests(unittest.TestCase):
    def test_entry_points_exist(self):
        for paths in changes.AREAS.values():
            for path in paths:
                self.assertTrue((changes.ROOT / path).exists(), path)

    def test_all_operator_tests_have_a_scope(self):
        for test in (changes.ROOT / "tests").glob("test_*.py"):
            self.assertIn(changes.app.group("tests/" + test.name), {"development", "delivery"}, test.name)

    def test_git_includes_branch_staged_deleted_and_untracked(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(changes, "ROOT", Path(temp).resolve()):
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

    def test_redirected_dist_still_fails_before_spawning_checks(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            outside = root / "outside"
            outside.mkdir()
            try:
                (root / "dist").symlink_to(outside, target_is_directory=True)
            except OSError:
                self.skipTest("Directory symlinks are unavailable")
            with patch.object(changes, "ROOT", root), redirect_stdout(io.StringIO()), \
                    patch.object(changes, "changes", return_value=("a"*40, ["new.py"])), \
                    patch.object(changes.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "Redirected dist directory"):
                    changes.run_checks(Namespace(base="main", plan=False))
                run.assert_not_called()
                self.assertEqual(list(outside.iterdir()), [])

    def test_plan_has_no_side_effects_and_run_keeps_failures(self):
        # Match the real ROOT even if Windows TEMP uses an 8.3 parent alias.
        with tempfile.TemporaryDirectory() as temp, patch.object(changes, "ROOT", Path(temp).resolve()), \
                patch.object(changes, "changes", return_value=("a"*40, ["new.py"])), \
                patch.object(changes, "git", return_value="b"*40), \
                patch.object(changes.shutil, "which", side_effect=lambda name: name), \
                patch.object(changes.subprocess, "run") as run, redirect_stdout(io.StringIO()) as log:
            args = Namespace(base="main", plan=True)
            self.assertEqual(changes.run_checks(args), 0)
            self.assertIn("unittest discover", log.getvalue())
            self.assertFalse((changes.ROOT / "dist").exists())
            run.assert_not_called()
            args.plan = False
            run.side_effect = lambda cmd, **kw: Namespace(returncode=int("discover" in cmd))
            self.assertEqual(changes.run_checks(args), 1)
            result = next((changes.ROOT / "dist").glob("*/checks.json"))
            checks = json.loads(result.read_text(encoding="utf-8"))["checks"]
            self.assertEqual([i for i, c in enumerate(checks) if c["exit_code"]], [3])

    def test_context_works_without_windows_server(self):
        result = subprocess.run([sys.executable, "scripts/dev_ees.py", "context", "tools"], cwd=changes.ROOT,
                                capture_output=True, check=True)
        self.assertIn(b"standalone/ees/engine/api_http.py", result.stdout)
        self.assertIn(b"test_ees_api_http.py", result.stdout)

    def test_initial_instructions_fit_default_limit_even_with_windows_line_endings(self):
        text = (changes.ROOT / "AGENTS.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(text.replace("\n", "\r\n").encode("utf-8")), 32768)

class IndependentPlanTests(unittest.TestCase):
    def plan(self, *paths):
        with patch.object(changes, "changes", return_value=("a"*40, paths)), \
                patch.object(changes.subprocess, "run") as run, redirect_stdout(io.StringIO()) as log:
            self.assertEqual(changes.run_checks(Namespace(plan=True, base="main")), 0)
        run.assert_not_called()
        return log.getvalue()

    def test_resume_unions_targets_once_and_avoids_native_suite(self):
        plan = self.plan("standalone/README.md", "docs/STATUS.md", "standalone/web/tests/playback.test.mjs",
                         "standalone/tests/test_browser_resume.py", "standalone/web/src/features/execution/RunControls.jsx",
                         "standalone/web/src/features/procedures/Overview.jsx")
        self.assertNotIn("ees_delivery_suite", plan)
        self.assertEqual(plan.count("test_browser_resume.py"), 1)
        self.assertEqual(plan.count("run build"), 1)
        self.assertIn("test_browser_workflow_delete", plan)
        self.assertNotIn("test_migration.py", plan)

    def test_coverage_for_web_and_api_and_unknown_files(self):
        plan = self.plan("standalone/ees/credentials.py", "standalone/web/src/features/tools/ResponseFiles113.jsx")
        self.assertIn("test_accounts.py", plan)
        self.assertIn("test_migration.py", plan)
        self.assertIn("test_people_permissions", plan)
        self.assertIn("test_browser_receive113", plan)
        self.assertIn("test_browser_http109", plan)
        self.assertNotIn("--quick", plan)
        self.assertIn("test_end_to_end_workflow", self.plan("standalone/future.unknown"))
        self.assertNotIn("pytest", self.plan("standalone/README.md"))
        self.assertIn("test_ees_deploy_workflow", self.plan("scripts/ees_workflow_control.py"))

    def test_mixed_unknown_retains_both(self):
        plan = self.plan("standalone/web/src/features/builder/Some.jsx", "unknown.py")
        self.assertIn("test_browser_builder81", plan)
        self.assertIn("unittest discover", plan)
        self.assertIn("test_migration.py", plan)

    def test_cases_resolve_to_real_files_and_tests(self):
        for cases in changes.app.FLOWS.values():
            for case in cases:
                path, _, test = changes.app.browser_case(case).partition("::")
                contents = (changes.ROOT / changes.app.APP / path).read_text(encoding="utf-8")
                self.assertIn("def " + test, contents)
