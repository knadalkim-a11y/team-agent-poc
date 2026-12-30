"""Exercise the unattended Windows command with no console input or live installation."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POWERSHELL = "powershell.exe" if os.name == "nt" else shutil.which("pwsh")
CONTROLLER = """
import os, sys
from pathlib import Path

assert sys.flags.isolated and sys.dont_write_bytecode
assert sys.argv[1:] == ['upgrade', '--config', os.environ['EXPECTED_CONFIG'],
                        '--latest-verified', '--existing-only', '--summary']
with Path('calls').open('a', encoding='ascii') as out:
    out.write('upgrade\\n')
case = os.environ['SCENARIO']
if case == 'invalid':
    sys.exit(2)
if case == 'missing':
    sys.exit(0)
if case == 'failed':
    print('EES result=failed edition=71 stage=workflow_start code=operation_failed recovered=workflow')
    sys.exit(1)
result = 'pending' if case == 'older' else 'ok'
main = 'bbbbbbbbbbbb' if case == 'older' else 'aaaaaaaaaaaa'
changed = 'false' if case == 'current' else 'true'
running = 'false' if case == 'stopped' else 'true'
print(f'EES result={result} edition=71 commit=aaaaaaaaaaaa running={running} address=existing main={main} changed={changed}')
sys.exit(2 if case == 'older' else 1 if case == 'nonzero' else 0)
"""


@unittest.skipUnless(POWERSHELL, "PowerShell not installed")
class UpdateScriptTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        profile = self.root / "운영 & team!"
        self.appdata = profile / "AppData" / "Local"
        self.config = self.appdata / "EES-Agent-POC" / "deployment" / "config.json"
        self.config.parent.mkdir(parents=True)
        self.config.write_text(json.dumps({"source_python": sys.executable}), encoding="utf-8")
        self.entry = profile / "team-agent-poc" / "scripts" / "manage-ees.ps1"
        self.entry.parent.mkdir(parents=True)
        shutil.copyfile(ROOT / "scripts/manage-ees.ps1", self.entry)
        self.entry.with_name("ees_workflow_control.py").write_text(CONTROLLER, encoding="ascii")
        self.log = self.root / "calls"

    def invoke(self, scenario, *extra, config=None):
        self.log.write_text("", encoding="ascii")
        return subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                               "-File", str(self.entry), "-Action", "UpdateWorkflow", *extra],
                              env=dict(os.environ, LOCALAPPDATA=str(self.appdata), SCENARIO=scenario,
                                       EXPECTED_CONFIG=str(config or self.config)),
                              cwd=self.root, stdin=subprocess.DEVNULL, capture_output=True, timeout=20, check=False)

    def test_unattended_update_reports_status_and_elapsed_time_once(self):
        for case, code, expected in (
            ("installed", 0, b"changed=true"), ("current", 0, b"changed=false"),
            ("older", 2, b"result=pending"), ("failed", 1, b"recovered=workflow"),
            ("invalid", 1, b"missing_confirmation"), ("missing", 1, b"missing_confirmation"),
            ("stopped", 1, b"missing_confirmation"), ("nonzero", 1, b"missing_confirmation"),
        ):
            with self.subTest(case=case):
                result = self.invoke(case)
                self.assertEqual(result.returncode, code, (result.stdout, result.stderr))
                self.assertEqual(self.log.read_text(encoding="ascii").splitlines(), ["upgrade"])
                self.assertIn(expected, result.stdout)
                self.assertRegex(result.stdout.strip(), rb"^EES result=(ok|pending|failed) edition=71 .* elapsed_ms=[0-9]+$")

    @unittest.skipUnless(os.name == "nt", "Windows CurrentUser DPAPI and Windows PowerShell")
    def test_real_fresh_registration_round_trip_and_status(self):
        # Use the job account's DPAPI, an empty profile location, no GitHub credentials or service.
        from scripts import ees_workflow_control as controller
        config = self.appdata / "clean" / "config.json"
        with patch.dict(os.environ, LOCALAPPDATA=str(self.appdata)):
            settings = controller.manager.states.init_workflow(config, sys.executable, "10.2.3.4", 8080)
            self.assertEqual(controller.manager.states.load_config(config, workflow=True), settings)
            result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                                     "-File", str(ROOT / "scripts/manage-ees.ps1"), "-Action", "Status",
                                     "-Workflow", "-Config", str(config)], cwd=self.root, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(json.loads(result.stdout)["running"])
        self.assertFalse((config.parent / "workflow71/data").exists())

    def test_explicit_operator_config_works_from_an_unrelated_directory(self):
        other = self.config.with_name("other.json")
        self.config.rename(other)
        self.assertEqual(self.invoke("current", "-Config", str(other), config=other).returncode, 0)
        self.assertNotEqual(self.invoke("missing").returncode, 0)
        self.assertEqual(self.log.read_text(encoding="ascii"), "")

    def test_rejects_handover_and_credentials_options_before_running_python(self):
        for option in ("-UseExistingAddress", "-ResetUpdateToken"):
            self.assertNotEqual(self.invoke("installed", option).returncode, 0)
            self.assertEqual(self.log.read_text(encoding="ascii"), "")
