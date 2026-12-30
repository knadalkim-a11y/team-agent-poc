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
from zipfile import ZipFile

from scripts import ees_changes as changes
from tests import ees_delivery_suite as suite


class ChangeTests(unittest.TestCase):
    def test_map_uses_real_entry_points_and_source_only_tests(self):
        local = set(suite.QUICK_MODULES)
        for name in suite.QUICK_SUITES:
            local.update(suite.selected(name))
            local.update(suite.NODE_SCRIPTS.get(name, []))
        for name, area in changes.AREAS.items():
            for path in area.paths + area.quick_paths:
                self.assertTrue((changes.ROOT / path).is_file(), path)
                areas, _, fallback = changes.selection([path])
                self.assertIn(name, areas)
                self.assertEqual(bool(fallback), path in area.quick_paths, path)
            for test in area.tests:
                self.assertIn(test, changes.selection(["tests/" + test])[1])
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

    def test_workflow_example_covers_api_authoring_and_execution_once(self):
        for path in ("tests/fixtures/ees_workflow_examples.json", "tests/test_ees_workflow_examples.py"):
            names, tests, fallback = changes.selection([path])
            self.assertEqual(names, ["authoring", "execution", "tools"])
            self.assertEqual(tests.count("test_ees_workflow_examples.py"), 1)
            self.assertTrue({"test_ees_api_binding.py", "test_ees_work_try.py",
                             "test_ees_workflow_execution.py"} <= set(tests))
            self.assertFalse(fallback)

    def test_core_and_confluence_paths_select_existing_product_contracts(self):
        for path, areas, expected in (
            (changes.SERVER + "view.py", {"core", "dashboard", "execution"},
             {"test_ees_work_history_reference.py", "test_ees_progress_example.py", "test_ees_work_operations.py"}),
            (changes.SERVER + "definition.py", {"core", "authoring", "execution"},
             {"test_ees_workflow_contract.py", "test_ees_work_try.py", "test_ees_workflow_execution.py"}),
            (changes.WORK + "workflow_confluence_guide.json", {"confluence", "tools"},
             {"test_confluence_workflow_sample.py", "test_ees_api_http.py", "test_ees_api_spec_execution.py"}),
        ):
            names, tests, fallback = changes.selection([path])
            self.assertEqual(set(names), areas)
            self.assertTrue(expected <= set(tests))
            self.assertFalse(fallback)

    def test_launcher_fix_keeps_runtime_and_cross_screen_checks(self):
        # PR #163 changed a shared input handler while two rows could be open.
        paths = [changes.UI + "launcher.js", "tests/test_ees_work_figma_runtime_native.py",
                 "tests/test_ees_work_figma_runtime_ui.cjs"]
        names, tests, fallback = changes.selection(paths)
        self.assertEqual(names, ["execution", "frontend"])
        self.assertFalse(fallback)
        for test in ("test_ees_execution_ui.cjs", "test_ees_work_figma_runtime_ui.cjs",
                     "test_ees_v4_layout.cjs", "test_ees_v4_drafts.cjs", "test_ees_native_return_selection.cjs",
                     "test_ees_branding_build.py", "test_ees_workflow_examples.py"):
            self.assertEqual(tests.count(test), 1)
        self.assertNotIn("test_ees_work_figma_runtime_native.py", tests)

    def test_screen_plan_checks_prerequisites_without_installing_or_running_node(self):
        paths = [changes.UI + "view.js"]
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(changes, "ROOT", root))
        self.enterContext(patch.object(changes, "changes", return_value=("a"*40, paths)))
        self.enterContext(patch.dict(changes.os.environ, {}, clear=True))
        self.enterContext(patch.object(changes.shutil, "which", return_value=None))
        run = self.enterContext(patch.object(changes.subprocess, "run"))
        with redirect_stdout(io.StringIO()) as log:
            self.assertEqual(changes.run_checks(Namespace(plan=True, base="main")), 0)
        plan = log.getvalue()
        self.assertIn("제품 의존성 목록 확인 불가", plan)
        self.assertIn("EES_TEST_CHROME 설정 필요", plan)
        self.assertIn("화면 빌드 입력 · 없음", plan)
        self.assertIn("제품 wheel · 없음", plan)
        self.assertIn("ees_delivery_suite.py --module test_ees_execution_ui.cjs", plan)
        self.assertNotIn("node tests/", plan)
        run.assert_not_called()
        self.assertEqual(list(root.iterdir()), [])

    def test_wheel_preflight_catches_stale_ui_backend_and_corruption(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.multiple(changes.native_build()[1], WORK_DIR=root, WORK_ASSETS={"a.py": "app/a.py"}))
        module = root / "a.py"
        module.write_bytes(b"x = 1")
        wheel = root / changes.native_build()[1].WHEEL_FILENAME
        with ZipFile(wheel, "w") as archive:
            archive.write(module, "app/a.py")
        inputs = {"view.js": "123"}
        manifest = {"source_frontend": {"source_inputs": inputs}, "wheel": {
            "filename": wheel.name, "size": wheel.stat().st_size, "sha256": changes.native_build()[1].sha256_file(wheel)}}
        (root / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
        self.assertIn("파일 해시 일치", changes.wheel_status(root, inputs))
        self.assertIn("화면 소스 불일치", changes.wheel_status(root, {"view.js": "456"}))
        module.write_bytes(b"x = 2")
        self.assertIn("업무 소스 불일치", changes.wheel_status(root, inputs))
        wheel.write_bytes(bytes(wheel.stat().st_size))
        self.assertIn("해시 불일치", changes.wheel_status(root, inputs))

    def test_preflight_reports_stale_frontend_and_missing_product_packages(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.dict(changes.os.environ, {"EES_TEST_FRONTEND_DIR": str(root),
                                                        "EES_TEST_BRANDING_DIR": str(root)}))
        self.enterContext(patch.object(changes.importlib.metadata, "version",
                                       side_effect=changes.importlib.metadata.PackageNotFoundError))
        (root / "manifest.json").write_text('{"source_inputs": {}}', encoding="utf-8")
        report = "\n".join(changes.product_inputs())
        self.assertIn("누락·버전 차이 201개", report)
        self.assertIn("화면 빌드 입력 · 소스 불일치", report)
        (root / "manifest.json").write_text("{", encoding="utf-8")
        with patch.object(changes, "wheel_status", return_value="독립 확인"):
            report = "\n".join(changes.product_inputs())
        self.assertIn("화면 빌드 자료 확인 불가", report)
        self.assertIn("제품 wheel · 독립 확인", report)
        with patch.object(changes, "wheel_status", side_effect=changes.CompressionError):
            self.assertIn("제품 wheel · 빌드 자료 확인 불가", "\n".join(changes.product_inputs()))

    def test_shared_css_or_patch_keeps_quick_and_mock_checks_in_mixed_change(self):
        # Common CSS in #162 and #164–167 also affects screens outside the named feature.
        for path in (changes.UI + "launcher.css", "branding/ees/ui/chat-theme.css",
                     "frontend/patches/0001-ees-native-hooks.patch"):
            paths = [path, changes.UI + "api-catalog.js", changes.MOCKS + "design-mock-src/27-progress.html"]
            with patch.object(changes, "changes", return_value=("a"*40, paths)), redirect_stdout(io.StringIO()) as log:
                self.assertEqual(changes.run_checks(Namespace(plan=True, base="main")), 0)
            plan = log.getvalue()
            self.assertEqual(plan.count("--quick"), 1)
            self.assertIn("--quick --parallel", plan)
            self.assertNotIn("--module", plan)
            self.assertIn("ees_mock_check.py progress", plan)
            self.assertIn("ees_work_integrated_app.py", plan)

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
            other = changes.MOCKS + folder + "/unknown/other.png"
            self.assertEqual(changes.selection(paths + [other])[2], [other])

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
        self.assertIn("--quick", plan)

    def test_cases_resolve_to_real_files_and_tests(self):
        for cases in changes.app.FLOWS.values():
            for case in cases:
                path, _, test = changes.app.browser_case(case).partition("::")
                contents = (changes.ROOT / changes.app.APP / path).read_text(encoding="utf-8")
                self.assertIn("def " + test, contents)
