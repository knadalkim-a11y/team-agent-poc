"""Dashboard checks preserve versioned mock HTML, screenshots and validation reports."""

from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from scripts import ees_mock_check as mock


class MockCheckTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        self.mocks = self.root / mock.MOCKS
        self.page = self.mocks / "design-mock-27-progress.html"
        self.source = self.mocks / "design-mock-src/27-progress.html"
        self.source.parent.mkdir(parents=True)
        self.checker = self.mocks / "progress-20261209/check.cjs"
        self.checker.parent.mkdir()
        self.checker.touch()
        self.page.write_bytes(b"mock\r\n")
        self.source.write_bytes(b"source\n")
        self.checker.with_name("metadata.json").write_text(json.dumps({
            "revision": 3, "checks": {
                "script": self.checker.relative_to(self.root).as_posix(),
                "report": "evals/artifacts/progress-20261209/validation-report.json"},
            "captures": [{"file": "ST1.png"}], "mock": {
                "file": self.page.relative_to(self.root).as_posix(), "sha256": sha256(b"mock\n").hexdigest(),
                "source": self.source.relative_to(self.root).as_posix(),
                "source_sha256": sha256(b"source\n").hexdigest()}}), encoding="utf-8")
        self.result = dict(file=self.page.name, revision=3, checks=2, passed=2, failed=[],
                           sizes=["1920x1080", "900x800"], names=["wide", "narrow"], problems={"requests": []})
        baseline = self.root / "evals/artifacts/progress-20261209/validation-report.json"
        baseline.parent.mkdir(parents=True)
        baseline.write_text(json.dumps(self.result), encoding="utf-8")
        self.enterContext(patch.object(mock, "ROOT", self.root))
        self.runner = self.enterContext(patch.object(mock.subprocess, "run", side_effect=self.run_check))

    def run_check(self, command, *, check):
        self.assertTrue(check)
        if command[0] == "node":
            _, checker, page, out, report = command
            self.assertEqual(checker, self.checker)
            self.assertEqual(out.parent, self.root / "dist")
            self.assertEqual(report.parent, out)
            self.assertEqual(mock.normalized(page), b"mock\n")
            (out / "ST1.png").write_bytes(b"\x89PNG\r\n\x1a\nmock capture")
            report.write_text(json.dumps(self.result), encoding="utf-8")
        else:
            self.assertEqual(command[2], self.source)
            self.assertEqual(command[3].parent.parent, self.root / "dist")
            command[3].write_bytes(b"mock\n")

    def test_recorded_and_rebuilt_are_isolated_and_crlf_safe(self):
        first = mock.check("progress")
        second = mock.check("progress", ["--wheel", "test.whl"])
        self.assertNotEqual(first, second)
        self.assertEqual(self.page.read_bytes(), b"mock\r\n")
        self.assertEqual(self.runner.call_args_list[1].args[0][-2:], ["--wheel", "test.whl"])
        self.assertEqual(self.runner.call_args.args[0][2], second / self.page.name)

    def test_missing_ambiguous_and_stale_inputs_refused_before_launch(self):
        with self.assertRaisesRegex(ValueError, "found 0"):
            mock.check("incident")
        other = self.mocks / "design-mock-29-progress.html"
        other.touch()
        with self.assertRaisesRegex(ValueError, "found 2"):
            mock.check("progress")
        other.unlink()
        self.source.write_bytes(b"stale")
        with self.assertRaisesRegex(ValueError, "metadata"):
            mock.check("progress")
        self.runner.assert_not_called()

    def test_mismatching_build_does_not_run_browser(self):
        self.runner.side_effect = lambda command, **kwargs: command[3].write_bytes(b"different")
        with self.assertRaisesRegex(ValueError, "Rebuild differs"):
            mock.check("progress", ["--fonts-dir", "fonts"])
        self.assertEqual(self.runner.call_count, 1)

    def test_missing_viewport_without_a_capture_is_detected(self):
        self.result.update(checks=1, passed=1, sizes=["1920x1080"], names=["wide"])
        with self.assertRaisesRegex(ValueError, "incomplete"):
            mock.check("progress")

    def test_failed_browser_and_incomplete_reports_are_not_a_pass(self):
        self.result.update(passed=0)
        with self.assertRaisesRegex(ValueError, "incomplete"):
            mock.check("progress")
        self.runner.side_effect = subprocess.CalledProcessError(1, "node")
        with self.assertRaises(subprocess.CalledProcessError):
            mock.check("progress")
