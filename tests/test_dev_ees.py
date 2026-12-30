"""The CLI can inspect current workflows without importing an old installation."""
import sys
import unittest
from unittest.mock import patch

from scripts import dev_ees


class DeveloperCommands(unittest.TestCase):
    def test_context_and_checks_use_the_active_tree_and_forward_options(self):
        for args, script, expected in [
            (["context", "authoring"], "ees_changes.py", ["context", "authoring"]),
            (["check", "--base", "other/main"], "ees_changes.py", ["check", "--base", "other/main"]),
            (["ready", "199"], "ees_pr_ready.py", ["199"]),
            (["measure", "report"], "ees_measure.py", ["report"]),
        ]:
            with patch.object(dev_ees.subprocess, "call", return_value=2) as call:
                self.assertEqual(dev_ees.main(args), 2)
                call.assert_called_once_with([sys.executable, str(dev_ees.ROOT / "scripts" / script), *expected],
                                             cwd=dev_ees.ROOT)

    def test_build_does_not_install_or_replace_an_active_program(self):
        with patch.object(dev_ees.subprocess, "call", return_value=0) as call:
            self.assertEqual(dev_ees.main(["build"]), 0)
            self.assertIn("standalone/scripts/package.py", call.call_args.args[0])
            self.assertEqual(call.call_args.args[0][-1], "dist/workflow/application.zip")
            self.assertEqual(dev_ees.main(["install-main"]), 2)
            self.assertEqual(call.call_count, 1)
