"""Development measurements must not turn missing values into successes or store prompts."""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import ees_measure as meter


class SessionTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve() / "sessions"
        target = patch.object(meter, "DIRECTORY", self.root)
        target.start()
        self.addCleanup(target.stop)

    def run_cli(self, *args, stdin=""):
        with patch("sys.stdout", new_callable=io.StringIO) as stdout, patch("sys.stdin", io.StringIO(stdin)), \
                patch("sys.stderr", new_callable=io.StringIO):
            meter.main(args)
            return json.loads(stdout.getvalue())

    def test_work_in_progress_and_missing_inputs_do_not_change_denominators(self):
        self.assertIsNone(self.run_cli("report")["median_seconds"])
        self.assertFalse(self.root.exists())
        for key in ("api-1", "api-2", "api-3", "api-4", "ui-1"):
            self.run_cli("start", key)
        result = self.run_cli("finish", "api-1")
        self.assertIsNone(result["tokens"])
        self.assertIsNone(result["rework"])
        self.assertGreaterEqual(result["seconds"], 0)
        self.assertIsNone(self.run_cli("report")["rework_percent"])
        self.run_cli("finish", "api-2", "--tokens", "80", "20", "--rework", "yes")
        self.run_cli("finish", "api-3", "--tokens", "0", "0", "--rework", "no")
        self.run_cli("finish", "ui-1", "--tokens", "800", "10", "--rework", "yes")
        summary = self.run_cli("report", "api-")
        self.assertEqual((summary["finished"], summary["pending"]), (3, 1))
        self.assertEqual((summary["usage_samples"], summary["median_tokens"]), (2, 50))
        self.assertEqual((summary["rework_samples"], summary["reworked"], summary["rework_percent"]), (2, 1, 50))
        self.assertEqual(self.run_cli("report")["finished"], 4)

    def test_usage_input_retains_counts_only_and_never_adds_cached_tokens_twice(self):
        self.run_cli("start", "a")
        usage = {"input_tokens": 100, "cached_input_tokens": 60, "output_tokens": 30}
        raw = {"usage": usage, "text": "synthetic-private-prompt"}
        result = self.run_cli("finish", "a", "--usage-stdin", stdin=json.dumps(raw))
        self.assertEqual(result["tokens"], [100, 30])
        self.assertEqual(meter.usage_counts(usage), [100, 30])
        for record in self.root.iterdir():
            self.assertNotIn(raw["text"], record.read_text(encoding="utf-8"))

    def test_bad_usage_can_be_corrected_and_finished_record_is_immutable(self):
        self.run_cli("start", "a")
        for usage in [{}, [], {"input_tokens": False, "output_tokens": 3}, {"usage": None},
                      {"input_tokens": 23}, {"input_tokens": 3, "output_tokens": -1}]:
            with self.assertRaises(SystemExit):
                self.run_cli("finish", "a", "--usage-stdin", stdin=json.dumps(usage))
        with self.assertRaises(SystemExit):
            self.run_cli("finish", "a", "--tokens", "-1", "1")
        self.run_cli("finish", "a", "--tokens", "2", "1")
        for args in [("finish", "a"), ("start", "a"), ("finish", "absent"), ("start", "../x"), ("report", "*")]:
            with self.assertRaises(SystemExit):
                self.run_cli(*args)
        self.assertEqual(self.run_cli("report")["median_tokens"], 3)

    def test_redirected_directory_is_rejected(self):
        self.root.parent.joinpath("other").mkdir()
        try:
            self.root.symlink_to(self.root.parent / "other", target_is_directory=True)
        except OSError:
            self.skipTest("Directory links are unavailable")
        with self.assertRaises(SystemExit):
            self.run_cli("start", "redirect")
        self.assertEqual(list(self.root.iterdir()), [])
