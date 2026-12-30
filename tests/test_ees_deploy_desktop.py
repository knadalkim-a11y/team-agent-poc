"""Run the one-click entry point against a synthetic existing operator, without a real server."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / "EES-Update.cmd"
MANAGER = r"""
param([string]$Action, [switch]$LatestVerified, [switch]$Workflow, [switch]$UseExistingAddress,
      [switch]$TrustRegisteredIntranet, [int]$HealthTimeout, [switch]$Summary)
Add-Content -LiteralPath (Join-Path $env:USERPROFILE 'calls') -Value $Action -Encoding ASCII
if ($Action -eq 'Status') {
    if ($env:SCENARIO -eq 'busy') { return '{"phase":"switching","program_incomplete":false}' }
    if ($env:SCENARIO -eq 'native') { return '{"phase":"idle","program_incomplete":false,"managed_process_running":true}' }
    return '{"phase":"idle","program_incomplete":false,"managed_process_running":false}'
}
if ($Action -eq 'Update') {
    if ($env:SCENARIO -eq 'bootstrap-failed') { exit 1 }
    if ($env:SCENARIO -ne 'missing') {
        New-Item -ItemType File -Path "$PSScriptRoot/../.github/workflows/ees-workflow-zip.yml" | Out-Null
    }
    return
}
if ($Action -ne 'Upgrade' -or !$LatestVerified -or !$Workflow -or $UseExistingAddress -or
    $TrustRegisteredIntranet -or $HealthTimeout -ne 120 -or !$Summary) { throw 'Unexpected action' }
if ($env:SCENARIO -eq 'failed') {
    'EES result=failed edition=71 stage=workflow_start code=operation_failed recovered=workflow'
    throw 'launch failed'
}
if ($env:SCENARIO -eq 'malformed') { return 'EES result=ok edition=71 running=false' }
$main = if ($env:SCENARIO -eq 'older') { 'bbbbbbbbbbbb' } else { 'aaaaaaaaaaaa' }
$changed = if ($env:SCENARIO -in 'current','older') { 'false' } else { 'true' }
"EES result=ok edition=71 commit=aaaaaaaaaaaa running=true address=existing main=$main changed=$changed"
if ($env:SCENARIO -eq 'nonzero') { exit 1 }
"""


class DesktopTests(unittest.TestCase):
    def test_download_is_a_single_windows_file(self):
        data = LAUNCHER.read_bytes()
        self.assertTrue(data.startswith(b"@echo off\r\n"))
        self.assertNotIn(b"\n", data.replace(b"\r\n", b""))
        self.assertIn(b"DisableDelayedExpansion", data)
        self.assertNotRegex(data.lower(), rb"recovernativestop|resetupdatetoken|dispatch|git reset|invoke-expression")

    @unittest.skipUnless(os.name == "nt" or shutil.which("pwsh"), "PowerShell not installed")
    def test_desktop_uses_existing_operator_once_and_distinguishes_outcomes(self):
        with tempfile.TemporaryDirectory() as tmp:
            user = Path(tmp).resolve() / "operator & team!"
            repo = user / "team-agent-poc"
            manager = repo / "scripts/manage-ees.ps1"
            manager.parent.mkdir(parents=True)
            manager.write_text(MANAGER, encoding="ascii")
            marker = repo / ".github/workflows/ees-workflow-zip.yml"
            marker.parent.mkdir(parents=True)
            state = user / "local/EES-Agent-POC/deployment"
            active = state / "workflow71/active.json"
            active.parent.mkdir(parents=True)
            (state / "config.json").write_text(json.dumps({"state_root": str(state)}), encoding="utf-8")
            log = user / "calls"
            if os.name == "nt":
                command = [os.environ["COMSPEC"], "/d", "/c", str(LAUNCHER)]
            else:
                # On Linux run the very same quoted -Command arguments in PowerShell Core.
                fragments = re.findall(r'^  "([^"\n]+)"(?: \^)?$', LAUNCHER.read_text(encoding="utf-8"), re.M)
                command = ["pwsh", "-NoProfile", "-Command", *fragments]

            def check(scenario, code, calls, message):
                log.write_bytes(b"")
                env = dict(os.environ, USERPROFILE=str(user), LOCALAPPDATA=str(user / "local"), SCENARIO=scenario)
                result = subprocess.run(command, env=env, input=b"\n", capture_output=True, timeout=30)
                self.assertEqual(result.returncode, code, (scenario, result.stdout, result.stderr))
                self.assertEqual(log.read_text(encoding="ascii").split(), calls)
                self.assertIn(message, result.stdout.decode("utf-8", errors="replace"))

            check("unregistered", 1, [], "확인")
            active.write_text('{"team":{"port":8123}}', encoding="ascii")
            check("native", 1, ["Status"], "확인")
            check("busy", 1, ["Status"], "확인")
            check("bootstrap-failed", 1, ["Status", "Update"], "확인")
            check("missing", 1, ["Status", "Update"], "확인")
            check("legacy", 0, ["Status", "Update", "Upgrade"], "업데이트 완료")
            check("current", 0, ["Status", "Upgrade"], "이미 최신")
            check("older", 2, ["Status", "Upgrade"], "아직 반영되지 않은")
            check("failed", 1, ["Status", "Upgrade"], "recovered=workflow")
            check("nonzero", 1, ["Status", "Upgrade"], "업데이트 중단")
            check("malformed", 1, ["Status", "Upgrade"], "확인")
