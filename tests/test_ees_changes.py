"""Local change selection must never narrow a PR or release check."""
import io
import json
import subprocess
import sys
import tempfile
import unittest
from argparse import Namespace
from contextlib import redirect_stdout
from pathlib import Path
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
                patch.object(changes.ees_web_build, "build", return_value=(0, False)), \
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
        with patch.object(changes, "previous_sources", return_value={}), patch.object(
                changes, "changes", return_value=("a"*40, paths)), \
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


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch.object(changes, "ROOT", self.root))
        self.enterContext(redirect_stdout(io.StringIO()))
        changes.git("init", "--quiet")
        (self.root / ".gitignore").write_bytes(b"/dist/\n")
        script = self.root / "scripts/check_docs.py"
        script.parent.mkdir(exist_ok=True)
        script.write_bytes(b"pass\n")
        self.base = self.commit()
        (self.root / "README.md").write_bytes(b"checked in\n")
        self.head = self.commit()

    def commit(self):
        changes.git("add", ".")
        changes.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                    "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "example")
        return changes.git("rev-parse", "HEAD").strip()

    def run_local(self):
        self.assertEqual(changes.run_checks(Namespace(plan=False, base=self.base)), 0)
        return next((self.root / "dist").glob("change-*"))

    def test_only_a_complete_clean_and_current_result_can_finish_review(self):
        report = self.run_local()
        verify = changes.verified_report
        self.assertTrue(verify(report, self.head, self.base))
        self.assertFalse(verify(report, self.base, self.base))
        self.assertFalse(verify(report, self.head, self.head))
        self.assertFalse(verify(self.root, self.head, self.base))
        path = report / "checks.json"
        data = json.loads(path.read_bytes())
        for update in (dict(clean=False), dict(head_changed=True), dict(changed=[]), dict(checks=[]),
                       dict(checks=data["checks"][:-1]), dict(checks=data["checks"][::-1]),
                       dict(checks=[dict(c, exit_code=1) for c in data["checks"]])):
            path.write_text(json.dumps(dict(data, **update)), encoding="utf-8")
            self.assertFalse(verify(report, self.head, self.base))
        path.write_text(json.dumps(data), encoding="utf-8")
        (self.root / "new.py").touch()
        self.assertFalse(verify(report, self.head, self.base))
        self.commit()
        self.assertFalse(verify(report, self.head, self.base))

    def test_dirty_check_does_not_become_review_evidence_after_cleanup(self):
        (self.root / "README.md").write_bytes(b"edited\n")
        with patch.object(changes, "plan_for", return_value=(self.base, ["README.md"], ["docs"],
                                                             [(".", ["git", "status"])])):
            self.assertEqual(changes.run_checks(Namespace(plan=False, base=self.base)), 0)
        report = next((self.root / "dist").glob("change-*"))
        self.assertFalse(json.loads((report / "checks.json").read_bytes())["clean"])

    def test_git_baseline_for_browser_edits_new_files_and_partial_staging(self):
        path = "standalone/tests/test_browser.py"
        file = self.root / path
        file.parent.mkdir(parents=True)
        file.write_bytes(b"def test_x(): pass\n")
        self.assertEqual(changes.previous_sources(self.base, [path]), {})
        base = self.commit()
        file.write_bytes(b"def test_x(): return 1\n")
        self.assertEqual(changes.previous_sources(base, [path]), {path: b"def test_x(): pass\n"})
        changes.git("add", path)
        file.write_bytes(b"def test_x(): return 2\n")
        self.assertEqual(changes.previous_sources(base, [path]), {})

    def test_web_reuse_keeps_unit_and_browser_checks_and_failure_stops_the_browser(self):
        plan = [("standalone/web", ["npm", "test"]), ("standalone/web", ["npm", "run", "build"]),
                ("standalone", ["python", "-m", "pytest", "tests/test_browser.py::test_one"])]
        for status in (1, 0):
            with (patch.object(changes, "plan_for", return_value=(self.base, ["web"], ["web"], plan)),
                  patch.object(changes, "git", return_value=""),
                  patch.object(changes.shutil, "which", return_value="chromium"),
                  patch.object(changes.ees_web_build, "build", return_value=(status, not status)) as build,
                  patch.object(changes.subprocess, "run", return_value=Namespace(returncode=0)) as run):
                self.assertEqual(changes.run_checks(Namespace(plan=False, base=self.base)), status)
                self.assertEqual(build.call_count, 1)
                self.assertEqual([call.args[0] for call in run.call_args_list],
                                 [plan[0][1]] if status else [plan[0][1], plan[-1][1]])
