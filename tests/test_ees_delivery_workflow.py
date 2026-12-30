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

    def test_only_manual_runs_are_enabled(self):
        self.assertEqual(set(WORKFLOW["on"]), {"workflow_dispatch"})
        inputs = WORKFLOW["on"]["workflow_dispatch"]["inputs"]
        self.assertEqual(set(inputs["scope"]["options"]), set(suite.SCOPES))
        self.assertEqual(inputs["scope"]["default"], "full")
        self.assertEqual(inputs["include_branding"]["default"], "true")
        self.assertEqual(WORKFLOW["permissions"], {"contents": "read"})
        self.assertTrue(all("write" not in job.get("permissions", {}).values() for job in JOBS.values()))
        plan = JOBS["plan"]["steps"][-1]
        self.assertEqual(plan["env"]["SCOPE"], "${{ inputs.scope }}")
        self.assertEqual(plan["env"]["SUITES"], "${{ inputs.suites }}")
        self.assertEqual(plan["env"]["INCLUDE_BRANDING"], "${{ inputs.include_branding }}")
        self.assertIn('--event "$GITHUB_EVENT_NAME" --ref "$GITHUB_REF"', plan["run"])

    @unittest.skipIf(os.name == "nt", "The plan runs under bash on Linux")
    def test_manual_plan_requires_a_complete_release_on_main(self):
        command = JOBS["plan"]["steps"][-1]["run"]
        for ref, scope, branding, ok in (
            ("main", "full", "true", True), ("main", "full", "false", False),
            ("main", "quick", "true", False), ("topic", "quick", "false", True),
            ("topic", "windows", "true", True),
        ):
            with self.subTest(ref=ref, scope=scope, branding=branding), tempfile.TemporaryDirectory() as tmp:
                output = Path(tmp) / "out"
                env = dict(os.environ, SCOPE=scope, SUITES="", INCLUDE_BRANDING=branding,
                           GITHUB_REF="refs/heads/" + ref, GITHUB_EVENT_NAME="workflow_dispatch",
                           RUNNER_TEMP=tmp, GITHUB_OUTPUT=str(output))
                run = subprocess.run(["bash", "-eu", "-c", command], cwd=ROOT, env=env, capture_output=True)
                self.assertEqual(run.returncode == 0, ok, run.stderr)
                self.assertEqual(output.exists(), ok)
                if ok:
                    self.assertIn("scope=" + scope, output.read_text(encoding="utf-8").splitlines())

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
