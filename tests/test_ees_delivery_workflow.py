"""Exercise the real workflow's opt-in trigger, plan, build gate and handoff."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

import yaml

from tests import ees_delivery_suite as suite

ROOT = Path(__file__).resolve().parents[1]
# BaseLoader leaves the workflow's 'on' key and scalar strings intact.
WORKFLOW = yaml.load((ROOT / ".github/workflows/ees-delivery.yml").read_text(encoding="utf-8"),
                     Loader=yaml.BaseLoader)
JOBS = WORKFLOW["jobs"]
SHA = "a" * 40


class DeliveryWorkflowTests(unittest.TestCase):
    def test_quick_runs_in_two_groups_and_keeps_the_same_evidence(self):
        steps = JOBS["quick"]["steps"]
        commands = [step["run"] for step in steps if step.get("id") == "suites"]
        self.assertEqual(len(commands), 1)
        self.assertIn("ees_delivery_suite.py --quick --parallel --output dist/ees-results", commands[0])
        self.assertEqual(steps[-1]["with"]["path"], "dist/ees-results")
        self.assertIn("always()", steps[-1]["if"])

    def test_only_a_release_request_on_main_adds_an_automatic_full_run(self):
        triggers = WORKFLOW["on"]
        self.assertEqual(set(triggers), {"pull_request", "push", "workflow_dispatch"})
        self.assertEqual(triggers["push"], {"branches": ["main"], "paths": [".github/ees-release.txt"]})
        self.assertTrue((ROOT / ".github/ees-release.txt").is_file())
        self.assertEqual(WORKFLOW["permissions"], {"contents": "read"})
        self.assertTrue(all("write" not in job.get("permissions", {}).values() for job in JOBS.values()))
        plan = JOBS["plan"]["steps"][-1]
        self.assertEqual(plan["env"]["SCOPE"], "${{ inputs.scope || 'full' }}")
        self.assertEqual(plan["env"]["SUITES"], "${{ inputs.suites }}")
        self.assertIn('--event "$GITHUB_EVENT_NAME" --ref "$GITHUB_REF"', plan["run"])
        self.assertEqual(suite.plan("full", event="push", ref="refs/heads/main"),
                         suite.plan("full", event="workflow_dispatch", ref="refs/heads/main"))
        self.assertFalse(suite.plan("full", event="pull_request")["package"])
        with self.assertRaises(suite.PlanError):
            suite.plan("quick", event="push", ref="refs/heads/main")

    def test_both_builds_must_pass_and_only_one_publishes_each_artifact(self):
        build = JOBS["source-frontend"]
        self.assertEqual(build["strategy"]["matrix"]["variant"], ["baseline", "ees"])
        self.assertNotIn("continue-on-error", build)
        steps = build["steps"]
        for needle, variant in (("--baseline", "baseline"), ("ees_frontend_native_baseline.py", "baseline"),
                                ("--output-dir dist/frontend\n", "ees"), ("tests.test_ees_frontend_build", "ees"),
                                ("ees-source-frontend-", "ees"), ("ees-source-baseline-", "baseline")):
            matching = [s for s in steps if needle in s.get("run", "") + "\n" or
                        needle in s.get("with", {}).get("name", "")]
            self.assertEqual(len(matching), 1, needle)
            self.assertIn("matrix.variant == '" + variant + "'", matching[0]["if"])
        self.assertIn("source-frontend", JOBS["fixtures"]["needs"])
        for name in ("service", "native"):
            self.assertEqual(sum("--parallel" in s.get("run", "") for s in JOBS[name]["steps"]), 1)

    def test_main_program_upload_emits_a_short_pinned_command_without_dispatch(self):
        steps = JOBS["package"]["steps"]
        upload, summary = steps[-2:]
        self.assertIn("actions/upload-artifact@", upload["uses"])
        self.assertEqual(upload["with"]["if-no-files-found"], "error")
        self.assertEqual(summary["if"], "github.ref == 'refs/heads/main' && steps.branding.outputs.enabled == 'true'")
        run = summary["run"].replace("${{ github.sha }}", SHA)
        block = re.search(r"```powershell\n(.*?)```", run, re.S)[1]
        self.assertLess(len(block.replace("\n", "\r\n")), 2500)
        self.assertEqual(re.findall(r"-Action (\w+)", block), ["Status", "Upgrade"])
        self.assertIn("-Commit '" + SHA + "'", block)
        self.assertNotRegex(block, r"Read-Host|dispatch|ResetUpdateToken|\bgh\b")
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "summary.md"
            if os.name != "nt":
                subprocess.run(["bash", "-eu", "-c", run], cwd=tmp, check=True,
                               env=dict(os.environ, GITHUB_STEP_SUMMARY=str(output)))
                self.assertIn(block, output.read_text(encoding="utf-8"))
            else:
                shell = shutil.which("powershell.exe")
                self.assertIsNotNone(shell)
                # Parse the exact emitted command, never connect or run Upgrade.
                subprocess.run([shell, "-NoProfile", "-NonInteractive", "-Command",
                                "$ErrorActionPreference='Stop'; [void][scriptblock]::Create($env:EES_BLOCK)"],
                               env=dict(os.environ, EES_BLOCK=block), check=True, timeout=20)


if __name__ == "__main__":
    unittest.main()
