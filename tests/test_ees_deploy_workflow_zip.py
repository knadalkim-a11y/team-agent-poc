"""Exercise the manual ZIP-only workflow and the archive check it runs before upload."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

import yaml

from tests.test_ees_deploy_workflow import HEAD, outer

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
ZIP = yaml.load((WORKFLOWS / "ees-workflow-zip.yml").read_bytes(), Loader=yaml.BaseLoader)
FULL = yaml.load((WORKFLOWS / "ees-delivery.yml").read_bytes(), Loader=yaml.BaseLoader)
JOB = ZIP["jobs"]["workflow-71"]
STEPS = JOB["steps"]


class WorkflowZipTests(unittest.TestCase):
    def test_only_manual_main_can_publish_one_windows_zip(self):
        self.assertEqual(ZIP["on"], {"workflow_dispatch": ""})
        self.assertEqual(ZIP["permissions"], {"contents": "read"})
        self.assertEqual(list(ZIP["jobs"]), ["workflow-71"])
        self.assertEqual(JOB["runs-on"], "windows-2022")
        self.assertEqual(STEPS[0]["if"], "github.ref != 'refs/heads/main'")
        self.assertTrue(STEPS[0]["run"].startswith("throw "))
        self.assertFalse(any(s.get("continue-on-error") for s in STEPS))
        actions = [s for s in STEPS if "uses" in s]
        reference = [s for s in FULL["jobs"]["workflow-71"]["steps"] if "uses" in s]
        self.assertEqual(actions[:-1], reference[:-1])
        self.assertEqual(actions[-1], dict(reference[-1], **{"if": "github.ref == 'refs/heads/main'"}))
        self.assertIn("package.py --build-only --out", STEPS[4]["run"])
        self.assertEqual(STEPS[5:7], FULL["jobs"]["workflow-71"]["steps"][4:6])
        self.assertEqual(STEPS[7]["shell"], "python")
        self.assertEqual(STEPS[8]["run"], "python -B -m unittest discover -s tests -p test_ees_deploy_script.py")
        self.assertEqual(STEPS[9], actions[-1])
        self.assertEqual(len(STEPS), 11)
        command = (r'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File '
                   r'"$env:USERPROFILE\team-agent-poc\scripts\manage-ees.ps1" -Action UpdateWorkflow')
        for summary in (STEPS[-1]["run"], FULL["jobs"]["workflow-71"]["steps"][-1]["run"]):
            self.assertIn(command, summary)
            self.assertIn("${{ github.sha }}", summary)
            self.assertNotIn(".cmd", summary)
        self.assertIn("-Action Update", STEPS[-1]["run"])
        self.assertIn("deploy.ps1", STEPS[-1]["run"])

    def test_archive_gate_round_trip_rejects_tampering_and_mixed_zips(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            shutil.copy(ROOT / "scripts/ees_workflow_archive.py", root / "scripts")
            dest = root / "dist/workflow/delivery"
            dest.mkdir(parents=True)
            for corrupt, extra in ((False, False), (True, False), (False, True)):
                with self.subTest(corrupt=corrupt, extra=extra):
                    with zipfile.ZipFile(outer(corrupt=corrupt)) as source:
                        source.extractall(dest)
                    if extra:
                        (dest / "EES-Workflow-other.zip").write_bytes(b"other")
                    result = subprocess.run([sys.executable, "-I", "-B", "-c", STEPS[7]["run"]],
                                            env=dict(os.environ, GITHUB_SHA=HEAD), cwd=root,
                                            capture_output=True, timeout=15)
                    self.assertEqual(result.returncode == 0, not corrupt and not extra, result.stderr)
                    if corrupt or extra:
                        self.assertIn(b"InvalidRelease", result.stderr)
