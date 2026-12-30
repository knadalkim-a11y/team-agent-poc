"""Synthetic tests for isolated Windows Workflow upgrades with the registered operator."""
import builtins
import io
import json
import os
from pathlib import Path
import re
import shutil
import socket
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import yaml

from scripts import ees_update_download as download
from scripts import ees_workflow_archive as archive
from scripts import ees_workflow_control as control
from tests.test_ees_update_download import HEAD, OLDER, artifact, run

ROOT = Path(__file__).resolve().parents[1]


def workflow(sha=HEAD, run_id=10, **changes):
    return dict(artifact(commit=sha, artifact_id=127, run_id=run_id), name="ees-workflow-" + sha, **changes)


def standalone_run(sha=HEAD, run_id=20):
    return dict(run(sha, run_id), workflow_id=36, path=".github/workflows/ees-workflow-zip.yml",
                event="workflow_dispatch")


class ReleaseHistory:
    def __init__(self, *runs, files=None, builds=()):
        self.runs = runs
        self.builds = builds
        self.files = files
        self.requests = []
        self.downloaded = []

    def json(self, path):
        self.requests.append(path)
        if path.endswith("/workflows/ees-delivery.yml"):
            return {"id": 25, "path": download.WORKFLOW_PATH}
        if path.endswith("/workflows/ees-delivery.yml/runs?branch=main&status=success&per_page=100"):
            return {"workflow_runs": list(self.runs)}
        if path.endswith("/workflows/ees-workflow-zip.yml"):
            return {"id": 36, "path": ".github/workflows/ees-workflow-zip.yml"}
        if path.endswith("/workflows/ees-workflow-zip.yml/runs?branch=main&status=success&per_page=100"):
            return {"workflow_runs": list(self.builds)}
        for item in self.runs + self.builds:
            if path.endswith(f"/actions/runs/{item['id']}/artifacts?per_page=100"):
                sha = item["head_sha"]
                files = [workflow(sha, run_id=item["id"])]
                if item in self.runs:
                    files.insert(0, artifact(sha, run_id=item["id"]))
                return {"artifacts": self.files if self.files is not None else files}
        raise AssertionError(path)

    def download_workflow(self, item, path):
        sha = item["source_commit"]
        self.downloaded.append(sha)
        path.write_bytes(outer(sha, commit=sha).getvalue())


class SelectionTests(unittest.TestCase):
    def test_latest_uses_main_order_not_rerun_time_or_newer_incomplete_main(self):
        pending = "e" * 40
        api = ReleaseHistory(run(OLDER, 86), dict(run(pending, 82), conclusion=None, status="in_progress"),
                             run("c" * 40, 80), dict(run(HEAD, 74), event="workflow_dispatch"), run(HEAD, 73))
        selected = download.latest_workflow(api, [pending, HEAD, OLDER])
        self.assertEqual(selected["source_commit"], HEAD)
        self.assertEqual(selected["workflow_run"]["id"], 74)
        self.assertEqual(len(api.requests), 5)
        self.assertNotIn("/actions/runs/86/", api.requests[-1])

    def test_release_order_across_independent_zip_and_full_runs(self):
        for full, build, expected_id in (
            (run(OLDER, 90), standalone_run(HEAD, 30), 30),
            (run(HEAD, 30), standalone_run(OLDER, 90), 30),
            (run(HEAD, 50), standalone_run(HEAD, 51), 51),
            (run(HEAD, 51), standalone_run(HEAD, 50), 51),
        ):
            api = ReleaseHistory(full, builds=(build,))
            selected = download.latest_workflow(api, [HEAD, OLDER])
            self.assertEqual(selected["source_commit"], HEAD)
            self.assertEqual(selected["workflow_run"]["id"], expected_id)
            self.assertEqual(selected["name"], "ees-workflow-" + HEAD)

    def test_only_manual_zip_from_the_expected_workflow_and_repository(self):
        for edit in (dict(head_branch="feature"), dict(event="push"), dict(conclusion="failure"),
                     dict(path=download.WORKFLOW_PATH), dict(workflow_id=25), dict(status="in_progress"),
                     dict(head_repository={"id": 789, "full_name": download.REPOSITORY})):
            api = ReleaseHistory(builds=(dict(standalone_run(), **edit),))
            with self.subTest(edit=edit), self.assertRaisesRegex(download.DownloadError, "unavailable"):
                download.latest_workflow(api, [HEAD])
        with self.assertRaisesRegex(download.DownloadError, "unavailable"):
            download.latest_workflow(ReleaseHistory(standalone_run()), [HEAD])

    def test_standalone_requires_exactly_one_valid_zip_from_this_run_without_fallback(self):
        valid = workflow(run_id=20)
        for rows in ([], [workflow()], [workflow(OLDER, 20)], [valid, valid], [valid, artifact()],
                     [dict(valid, digest="bad")], [dict(valid, expired=True)], [dict(valid, size_in_bytes=0)],
                     [dict(valid, workflow_run=dict(valid["workflow_run"], repository_id=456))]):
            api = ReleaseHistory(run(OLDER, 21), files=rows, builds=(standalone_run(),))
            with self.subTest(rows=rows), self.assertRaises(download.DownloadError):
                download.latest_workflow(api, [HEAD, OLDER])
            self.assertIn("/actions/runs/20/", api.requests[-1])

    def test_no_verified_main_run_never_downloads(self):
        for edit in (dict(head_branch="feature"), dict(event="pull_request"), dict(status="queued"),
                     dict(head_sha="c" * 40), dict(conclusion="failure"), dict(path="other"),
                     dict(workflow_id=43), dict(head_repository={"id": 888, "full_name": download.REPOSITORY})):
            api = ReleaseHistory(dict(run(), **edit))
            with self.subTest(keys=edit.keys()), self.assertRaisesRegex(download.DownloadError, "unavailable"):
                download.latest_workflow(api, [HEAD, OLDER])
            self.assertEqual(len(api.requests), 4)

    def test_missing_expired_mixed_or_invalid_release_never_silently_uses_older_zip(self):
        for rows in ([], [workflow()], [artifact()], [artifact(), workflow(), workflow()],
                     [artifact(), workflow(expired=True)], [dict(artifact(), size_in_bytes=0), workflow()],
                     [artifact(), workflow(digest="bad")], [artifact(run_id=32), workflow()],
                     [artifact(), workflow(workflow_run=None)], [artifact(), workflow(OLDER)],
                     [artifact(), workflow(workflow_run=dict(workflow()["workflow_run"], head_sha=OLDER))]):
            api = ReleaseHistory(run(), run(OLDER, 9), files=rows)
            with self.subTest(files=len(rows)), self.assertRaises(download.DownloadError):
                download.latest_workflow(api, [HEAD, OLDER])
            self.assertEqual(len(api.requests), 5)

    def test_pin_uses_one_exact_release_for_first_install_without_any_program_artifact(self):
        api = ReleaseHistory(run(OLDER, 42), builds=(standalone_run(),))
        item = download.select_workflow(api, HEAD)
        self.assertEqual((item["source_commit"], item["workflow_run"]["id"]), (HEAD, 20))
        self.assertEqual(download.select_workflow(api, OLDER)["workflow_run"]["id"], 42)
        for bad in ("", HEAD[:12], "c" * 40, None):
            with self.subTest(sha=bad), self.assertRaises(download.DownloadError):
                download.select_workflow(api, bad)
        for changes in (dict(repository={"id": 5}), dict(head_repository={}),
                        dict(head_branch="branch"), dict(event="workflow_call")):
            with self.subTest(keys=changes), self.assertRaises(download.DownloadError):
                download.select_workflow(ReleaseHistory(dict(run(), **changes)), HEAD)

    def test_download_checks_expected_artifact_name_and_exact_digest(self):
        client = download.GithubClient("test-only-placeholder")
        item = dict(workflow(), source_commit=HEAD)
        with patch.object(client, "_download") as call:
            client.download_workflow(item, Path("test.zip"))
            call.assert_called_once_with(127, Path("test.zip"), "0" * 64, 1)
            for change in (dict(name="ees-program-" + HEAD), dict(source_commit=OLDER),
                           dict(digest=""), dict(size_in_bytes=0), dict(expired=True)):
                with self.subTest(change=change), self.assertRaises(download.DownloadError):
                    client.download_workflow(dict(item, **change), Path("ignored.zip"))
            self.assertEqual(call.call_count, 1)


def outer(sha=HEAD, *, commit=HEAD, name=None, corrupt=False, link=False, platform=None, launch=None, runtime_files=None):
    files = {p: b"unit test only" for p in archive.REQUIRED}
    files.update(runtime_files or {})
    if launch is not None:
        files["launch.py"] = launch
    if name:
        files[name] = b"extra"
    raw = {"edition": 71, "runtime": platform or archive.runtime(), "commit": commit,
           "files": {k: archive.digest(v) for k, v in files.items()}}
    if corrupt:
        files["launch.py"] = b"tampered"
    with io.BytesIO() as inner:
        with zipfile.ZipFile(inner, "w") as z:
            z.writestr(archive.MANIFEST, json.dumps(raw))
            for key, value in files.items():
                entry = zipfile.ZipInfo(key)
                if link and key == "launch.py":
                    entry.external_attr = (stat.S_IFLNK | 0o777) << 16
                z.writestr(entry, value)
        result = io.BytesIO()
        with zipfile.ZipFile(result, "w") as z:
            z.writestr(archive.archive_name(sha), inner.getvalue())
    result.seek(0)
    return result


class ArchiveAndStateTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.manager = control.Workflow(self.root, sys.executable, timeout=2)

    def test_validate_commit_runtime_paths_digest_and_file_type_before_install(self):
        for options in (dict(commit=OLDER), dict(platform="not-this-runtime"), dict(link=True),
                        dict(corrupt=True), dict(name="lib/../escape"), dict(name="app/foo:stream"),
                        dict(name="lib/NUL.txt"), dict(name="lib/./name"), dict(name="lib/bad./x"),
                        dict(name="lib//x"), dict(name="lib/UVICORN/__init__.py"), dict(name="data/user.db")):
            with self.subTest(options=options), self.assertRaisesRegex(ValueError, "Workflow"):
                self.manager.prepare(outer(**options), HEAD)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_installed_tree_changes_are_rejected_before_launch(self):
        target = self.manager.prepare(outer(), HEAD)
        path = self.manager.release(target) / "app" / "ees" / "unlisted.py"
        path.write_text("pass", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Workflow"), patch.object(self.manager, "start") as start:
            self.manager.apply(target)
        start.assert_not_called()
        self.assertFalse((self.root / "data").exists())

    def test_missing_data_never_silently_recreates_the_database(self):
        receipt = self.manager.prepare(outer(), HEAD)
        control.manager.write_json(self.manager.active, receipt)
        with self.assertRaisesRegex(ValueError, "workflow_data_missing"), patch.object(self.manager, "execute") as cmd:
            self.manager.apply(receipt)
        cmd.assert_not_called()

    def test_busy_port_does_not_initialize_or_stop_another_service(self):
        target = self.manager.prepare(outer(), HEAD)
        with socket.socket() as other:
            other.bind(("127.0.0.1", 0))
            other.listen()
            self.manager.port = other.getsockname()[1]
            with self.assertRaises(OSError), patch.object(self.manager, "execute") as cmd:
                self.manager.apply(target)
            cmd.assert_not_called()
        self.assertFalse((self.root / "data").exists())

    def test_changed_release_only_stops_own_instance_and_backs_up_first(self):
        new = self.manager.prepare(outer(), HEAD)
        old = self.manager.prepare(outer(OLDER, commit=OLDER), OLDER)
        (self.root / "data").mkdir()
        control.manager.write_json(self.manager.active, old)
        steps = []
        with patch.object(self.manager, "inspect", return_value={"commit": OLDER}), \
                patch.object(control.health, "probe", return_value=None), \
                patch.object(self.manager, "stop", side_effect=lambda **_: steps.append("stop")), \
                patch.object(self.manager, "execute", side_effect=lambda app, action, *args: steps.append(action)), \
                patch.object(self.manager, "start", side_effect=lambda app: steps.append("start")):
            self.assertTrue(self.manager.apply(new))
        self.assertEqual(steps, ["verify", "stop", "backup", "start"])
        self.assertEqual(self.manager.current(), new)
        self.assertEqual(control.read(self.root / "previous.json"), old)

    @unittest.skipUnless(shutil.which("powershell.exe" if os.name == "nt" else "pwsh"), "PowerShell not installed")
    def test_operator_connects_only_named_actors_and_keeps_other_services(self):
        # Exercise the actual operator script without changing a persistent Windows setting.
        script = ROOT / "scripts/connect-ees-api.ps1"
        command = r"""
$ErrorActionPreference = 'Stop'
$global:syntheticPrompts = [Collections.Generic.Queue[string]]::new()
function Read-Host([string]$Prompt) { return $global:syntheticPrompts.Dequeue() }
function Add-Service([string]$id, [string[]]$answers, [string[]]$filePaths = @(), [string[]]$postPaths = @(),
                     [string[]]$routes = @(), [switch]$shared) {
    $global:syntheticPrompts.Clear()
    foreach ($item in $answers) { $global:syntheticPrompts.Enqueue($item) }
    $options = @{ SharedCredential = $shared; HttpCredentialRoute = $routes; WarningAction = 'SilentlyContinue' }
    & $env:SCRIPT_PATH -SessionOnly -ServiceId $id -ActorId 'u-1','u-2' -FileReadPath $filePaths -ReadPostPath $postPaths @options | Out-Null
    if ($global:syntheticPrompts.Count) { throw 'Unexpected remaining prompts.' }
}
$id = 'svc-' + ('a' * 32)
$other = 'svc-' + ('b' * 32)
$plain = 'svc-' + ('c' * 32)
Add-Service $id @('https://example.test/factory','Authorization','WORKFLOW_API_FIRST','WORKFLOW_API_SECOND') @('/analyze','/v2/inspect') @('/v2/search')
Add-Service $plain @('http://private.test/ems','')
$common = @('http://plant.test:8095/api','Authorization','WORKFLOW_API_SHARED')
Add-Service ('svc-' + ('d' * 32)) $common -postPaths @('/query/run') -routes @('POST /query/run') -shared
Add-Service ('svc-' + ('e' * 32)) @('http://plant.test/api','X-API-Key','WORKFLOW_API_FIRST','WORKFLOW_API_SECOND') -routes @('GET /equipment/{id}','GET /state')
Add-Service ('svc-' + ('f' * 32)) @('https://plant.test/api','X-API-Key','WORKFLOW_API_SHARED') -shared
$prior = $env:EES_WORKFLOW_API_SERVICES
foreach ($bad in @('*','GET /*','GET /../out','GET /a//b','GET /x?val=1','GET /x%2fy','POST /bad#fragment',
                   'GET /{bad','GET /{id}/.','post /run','POST','GET ','GET /x ','POST https://other.test/a')) {
    $stopped = $false
    try { Add-Service $other $common -routes @($bad) -shared } catch { $stopped = $true }
    if (!$stopped -or $prior -cne $env:EES_WORKFLOW_API_SERVICES) { throw 'Invalid HTTP route accepted.' }
}
foreach ($case in @('already-set','key-in-url','insecure','duplicate-identity','missing','bad-name','traversal','duplicate-path','query','blank-path',
                    'duplicate-post','post-query','post-overlap','post-relative','no-header','no-route','wrong-protocol','duplicate-route','missing-shared')) {
    $stopped = $false
    try {
        switch ($case) {
            'no-header' { Add-Service $other @('http://plant.test/api','') -routes @('POST /query/run') -shared }
            'no-route' { Add-Service $other $common -shared }
            'wrong-protocol' { Add-Service $other @('https://plant.test','Authorization','WORKFLOW_API_SHARED') -routes @('GET /items') -shared }
            'duplicate-route' { Add-Service $other $common -routes @('POST /query/run','POST /query/run') -shared }
            'missing-shared' { Add-Service $other @('https://plant.test','Authorization','WORKFLOW_API_NO_TEST_VALUE') -shared }
            'duplicate-post' { Add-Service $other @('https://example.test','') @() @('/list','/list') }
            'post-query' { Add-Service $other @('https://example.test','') @() @('/list?x=1') }
            'post-overlap' { Add-Service $other @('https://example.test','') @('/inspect') @('/inspect') }
            'post-relative' { Add-Service $other @('https://example.test','') @() @('/v2/../edit') }
            'traversal' { Add-Service $other @('https://example.test','') @('/v2/../edit') }
            'duplicate-path' { Add-Service $other @('https://example.test','') @('/analyze','/analyze') }
            'query' { Add-Service $other @('https://example.test','') @('/log?apiKey=invalid') }
            'blank-path' { Add-Service $other @('https://example.test','') @('/v2//log') }
            'already-set' { Add-Service $id @('https://changed.test','') }
            'key-in-url' { Add-Service $other @('https://example.test/?token=invalid','') }
            'insecure' { Add-Service $other @('http://example.test','Authorization','WORKFLOW_API_FIRST','WORKFLOW_API_SECOND') }
            'duplicate-identity' { Add-Service $other @('https://example.test','Authorization','WORKFLOW_API_FIRST','WORKFLOW_API_FIRST') }
            'missing' { Add-Service $other @('https://example.test','Authorization','WORKFLOW_API_NO_TEST_VALUE','WORKFLOW_API_FIRST') }
            'bad-name' { Add-Service $other @('https://example.test','Authorization','GITHUB_TOKEN','WORKFLOW_API_SECOND') }
        }
    } catch { $stopped = $true }
    if (!$stopped -or $prior -cne $env:EES_WORKFLOW_API_SERVICES) { throw "Unsafe update: $case" }
}
Write-Output $prior
"""
        old = {"base_url": "https://existing.test", "actor_ids": ["current"]}
        result = subprocess.run(
            ["powershell.exe" if os.name == "nt" else "pwsh", "-NoProfile", "-NonInteractive", "-Command", command],
            env=dict(os.environ, SCRIPT_PATH=str(script), EES_WORKFLOW_API_SERVICES=json.dumps({"old": old}),
                     WORKFLOW_API_FIRST="placeholder-a", WORKFLOW_API_SECOND="placeholder-b", WORKFLOW_API_SHARED="placeholder-c"),
            check=False, capture_output=True, encoding="utf-8", timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("placeholder", result.stdout)
        config = json.loads(result.stdout)
        self.assertEqual(config["old"], old)
        self.assertEqual(len(config), 6)
        self.assertEqual(config["svc-" + "d" * 32], {
            "base_url": "http://plant.test:8095/api", "actor_ids": ["u-1", "u-2"],
            "http_credential_routes": ["POST /query/run"], "post_read_paths": ["/query/run"],
            "credential_headers": {"Authorization": "WORKFLOW_API_SHARED"},
        })
        personal = config["svc-" + "e" * 32]
        self.assertEqual(personal["http_credential_routes"], ["GET /equipment/{id}", "GET /state"])
        self.assertEqual(personal["user_credential_headers"],
                         {"u-1": {"X-API-Key": "WORKFLOW_API_FIRST"}, "u-2": {"X-API-Key": "WORKFLOW_API_SECOND"}})
        shared = config["svc-" + "f" * 32]
        self.assertEqual(shared["credential_headers"], {"X-API-Key": "WORKFLOW_API_SHARED"})
        self.assertNotIn("http_credential_routes", shared)
        self.assertEqual(config["svc-" + "c" * 32], {"base_url": "http://private.test/ems", "actor_ids": ["u-1", "u-2"]})
        self.assertEqual(config["svc-" + "a" * 32]["file_read_paths"], ["/analyze", "/v2/inspect"])
        self.assertEqual(config["svc-" + "a" * 32]["post_read_paths"], ["/v2/search"])
        self.assertEqual(config["svc-" + "a" * 32]["user_credential_headers"],
                         {"u-1": {"Authorization": "WORKFLOW_API_FIRST"}, "u-2": {"Authorization": "WORKFLOW_API_SECOND"}})
        with patch.dict(os.environ, {"EES_WORKFLOW_API_SERVICES": result.stdout.strip(),
                                     "WORKFLOW_API_FIRST": "placeholder-a", "WORKFLOW_API_SECOND": "placeholder-b"}):
            child = self.manager.environment()
            self.assertEqual(json.loads(child["EES_WORK_API_SERVICES"]), config)
            self.assertEqual(child["WORKFLOW_API_FIRST"], "placeholder-a")
            self.assertNotIn("EES_WORKFLOW_API_SERVICES", child)


    def test_invalid_process_or_environment_cannot_cross_to_native(self):
        with patch.dict(os.environ, {"WEBUI_SECRET_KEY": "not-a-real-key", "EES_DATA": "unknown",
                                     "EES_WORK_API_SERVICES": "unrelated", "EES_WORKFLOW_API_SERVICES": "{}",
                                     "GITHUB_TOKEN": "placeholder", "PYTHONPATH": "outside"}):
            env = self.manager.environment()
            self.assertNotIn("WEBUI_SECRET_KEY", env)
            self.assertNotIn("GITHUB_TOKEN", env)
            self.assertNotIn("PYTHONPATH", env)
            self.assertNotIn("EES_DATA", env)
            self.assertEqual(env["EES_WORK_API_SERVICES"], "{}")
        control.manager.write_json(self.manager.process,
                                   dict(commit=HEAD, port=self.manager.port, owner={}, instance="../old"))
        with self.assertRaises(ValueError):
            self.manager.stop()

    def test_commit_mismatch_never_selects_or_downloads(self):
        with patch.object(control.upgrade, "checkout", return_value=HEAD), \
                patch.object(control.upgrade, "git", return_value=(0, OLDER)), \
                patch.object(control.upgrade, "github_client") as client, self.assertRaises(ValueError):
            self.manager.run("upgrade", {}, HEAD)
        client.assert_not_called()


class VerifiedUpdateTests(unittest.TestCase):
    """Real Git histories and local ZIPs. No GitHub connection or Windows service is needed."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.source = self.root / "source"
        self.checkout = self.root / "team-agent-poc"
        self.source.mkdir()
        self.git(self.source, "init", "-q", "-b", "main")
        self.old = self.publish("app", "installed")
        self.release = self.publish("app", "verified")
        self.tip = self.publish("app", "unreleased")
        self.git(self.root, "clone", "-q", str(self.source), str(self.checkout))
        self.git(self.checkout, "remote", "set-url", "origin", control.upgrade.REPOSITORY)
        self.enterContext(patch.object(control.upgrade, "ROOT", self.checkout))
        git = control.upgrade.git

        def fetch_local(*args, **kwargs):
            if args == ("fetch", "origin", "main"):
                return git("fetch", str(self.source), "refs/heads/main:refs/remotes/origin/main")
            return git(*args, **kwargs)

        self.enterContext(patch.object(control.upgrade, "git", side_effect=fetch_local))
        self.client = ReleaseHistory(run(self.old, 60), run(self.release, 57))
        self.auth = self.enterContext(patch.object(control.upgrade, "github_client", return_value=self.client))
        self.config = dict(state_root=str(self.root), source_python=sys.executable)
        (self.root / "github-update.dpapi").write_bytes(b"test")
        self.server = control.Workflow(self.root / "workflow71", sys.executable, config=self.config)
        self.stop = self.enterContext(patch.object(self.server, "stop", side_effect=AssertionError("unexpected stop")))
        self.start = self.enterContext(patch.object(self.server, "start", side_effect=AssertionError("unexpected start")))

    def git(self, directory, *args):
        return subprocess.run(["git", "-C", str(directory), "-c", "user.name=Test", "-c",
                               "user.email=operator@example.test", "-c", "commit.gpgsign=false", *args],
                              check=True, capture_output=True, encoding="utf-8", timeout=20).stdout.strip()

    def publish(self, path, value):
        target = self.source / path
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_text(value, encoding="utf-8")
        self.git(self.source, "add", "--", path)
        self.git(self.source, "commit", "-q", "-m", "fixture")
        return self.git(self.source, "rev-parse", "HEAD")

    def test_later_ui_merge_does_not_break_current_release_or_restart_a_healthy_service(self):
        self.server.root.mkdir()
        receipt = self.server.prepare(outer(self.release, commit=self.release), self.release)
        control.manager.write_json(self.server.active, receipt)
        (self.server.root / "data").mkdir()
        with patch.object(self.server, "inspect", return_value={"commit": self.release}), \
                patch.object(control.health, "probe", return_value=None):
            result = self.server.run("upgrade", self.config, None, latest_verified=True)
        self.assertEqual(result["commit"], self.release)
        self.assertEqual(result["main"], self.tip)
        self.assertFalse(result["changed"])
        self.assertEqual(self.client.downloaded, [self.release])
        self.assertEqual(control.upgrade.checkout(), self.tip)

    def test_repeat_verifies_installed_files_and_health_without_redownload(self):
        artifact = control.downloads.latest_workflow(self.client, [self.release])
        receipt = self.server.acquire(self.client, artifact, self.release, None, None, reuse=True)
        self.assertEqual(receipt["artifact_digest"], artifact["digest"])
        control.manager.write_json(self.server.active, receipt)
        (self.server.root / "data").mkdir()
        with patch.object(self.server, "inspect", return_value={"commit": self.release}), \
                patch.object(control.health, "probe", return_value=None) as checked:
            self.assertFalse(self.server.run("upgrade", self.config, None, latest_verified=True)["changed"])
            self.assertTrue(checked.called)
            (self.server.release(receipt) / "launch.py").write_bytes(b"changed")
            with self.assertRaises(control.archive.InvalidRelease):
                self.server.run("upgrade", self.config, None, latest_verified=True)
        self.assertEqual(self.client.downloaded, [self.release])

    def test_zip_only_advances_operator_and_revalidates_after_reload(self):
        new = self.publish("app", "just the app")
        self.client.builds = (standalone_run(new, 80),)
        with self.assertRaises(control.ReloadOperator) as reload:
            self.server.run("upgrade", self.config, None, latest_verified=True)
        self.assertEqual(reload.exception.args, (new,))
        self.assertEqual(control.upgrade.checkout(), new)
        self.assertFalse(self.client.downloaded)

        def activate(target, **kwargs):
            self.server.publish(target, None)
            return True

        with patch.object(self.server, "apply", side_effect=activate), \
                patch.object(self.server, "inspect", return_value={"commit": new}), \
                patch.object(control.health, "probe", return_value=None):
            result = self.server.run("upgrade", self.config, None, latest_verified=True, prepared=new)
        self.assertEqual(result["commit"], new)
        self.assertTrue(result["changed"])
        self.assertEqual(self.client.downloaded, [new])

    def test_advance_to_verified_release_only_then_recheck_in_a_new_process(self):
        target = self.publish("app", "approved")
        head = self.publish("app", "still testing")
        self.client.runs = (run(target, 70),)
        with self.assertRaises(control.ReloadOperator) as reload:
            self.server.run("upgrade", self.config, None, latest_verified=True)
        self.assertEqual(reload.exception.args, (target,))
        self.assertEqual(control.upgrade.checkout(), target)
        self.assertEqual(self.git(self.checkout, "rev-parse", "origin/main"), head)
        self.assertFalse(self.client.downloaded)
        _, app, before, main = self.server.latest(target)
        self.assertEqual((app["source_commit"], before, main), (target, target, head))
        self.client.runs = (run(head, 75), run(target, 70))
        self.assertEqual(self.server.latest(target)[1]["source_commit"], target)
        self.client.runs = (run(head, 75),)
        with self.assertRaisesRegex(control.downloads.DownloadError, "unavailable"):
            self.server.latest(target)
        self.assertEqual(control.upgrade.checkout(), target)

    def test_reload_after_unlock_forwards_the_same_options_and_child_result(self):
        target = self.publish("app", "ready")
        self.client.runs = (run(target, 70),)
        argv = ["manager", "upgrade", "--config", str(self.root / "config.json"), "--latest-verified",
                "--use-existing-address", "--trust-registered-intranet", "--timeout", "120", "--summary"]
        with patch.object(sys, "argv", argv), patch.object(control.manager, "locked") as lock, \
                patch.object(control.manager.states, "load_config", return_value=self.config), \
                patch.object(control.manager, "read_registry", return_value={"phase": "idle"}), \
                patch.object(control, "subprocess", wraps=subprocess) as child:
            def reloaded(command):
                lock.return_value.__exit__.assert_called_once()
                self.assertEqual(command[4:], [*argv[1:], "--prepared-release", target])
                return subprocess.CompletedProcess(command, 13)

            child.run.side_effect = reloaded
            self.assertEqual(control.main(), 13)
            child.run.assert_called_once()
        self.assertFalse(self.client.downloaded)
        self.assertEqual(control.upgrade.checkout(), target)

    def test_changes_during_download_cannot_reach_apply(self):
        download_zip = self.client.download_workflow

        def change(item, path):
            download_zip(item, path)
            self.git(self.checkout, "update-ref", "refs/remotes/origin/main", self.release)

        self.client.download_workflow = change
        with patch.object(self.server, "apply") as apply, self.assertRaisesRegex(control.Error, "checkout_changed"):
            self.server.run("upgrade", self.config, None, latest_verified=True)
        apply.assert_not_called()

    def test_preserve_local_edits_and_never_auto_downgrade_or_accept_override(self):
        with self.assertRaisesRegex(control.Error, "invalid_action"):
            self.server.run("upgrade", self.config, self.old, latest_verified=True)
        with self.assertRaisesRegex(control.Error, "checkout_changed"):
            self.server.run("upgrade", self.config, self.release)
        with patch.object(self.server, "current", return_value={"commit": self.tip}), \
                self.assertRaisesRegex(control.Error, "downgrade_blocked"):
            self.server.run("upgrade", self.config, None, latest_verified=True)
        (self.checkout / "app").write_text("operator edit", encoding="utf-8")
        with self.assertRaisesRegex(control.Error, "local_changes"):
            self.server.run("upgrade", self.config, None, latest_verified=True)
        self.assertEqual((self.checkout / "app").read_text(encoding="utf-8"), "operator edit")
        self.assertFalse(self.client.downloaded)

    def test_unverified_connection_helper_is_operator_code(self):
        head = self.publish("scripts/connect-ees-api.ps1", "unreleased")
        self.git(self.checkout, "fetch", str(self.source), head)
        self.git(self.checkout, "merge", "--ff-only", head)
        with self.assertRaisesRegex(control.Error, "operator_unverified"):
            self.server.latest()
        self.assertFalse(self.client.downloaded)

    def test_unverified_permission_helper_is_operator_code(self):
        head = self.publish("scripts/ees_allow_api.py", "unreleased")
        self.git(self.checkout, "fetch", str(self.source), head)
        self.git(self.checkout, "merge", "--ff-only", head)
        with self.assertRaisesRegex(control.Error, "operator_unverified"):
            self.server.latest()
        self.assertFalse(self.client.downloaded)

    def test_unverified_operator_drift_and_divergence_are_preserved(self):
        new_head = self.publish("scripts/manage-ees.ps1", "unreleased")
        self.git(self.checkout, "fetch", str(self.source), new_head)
        self.git(self.checkout, "merge", "--ff-only", new_head)
        with self.assertRaisesRegex(control.Error, "operator_unverified"):
            self.server.latest()
        self.git(self.checkout, "commit", "--allow-empty", "-m", "local")
        with self.assertRaisesRegex(control.Error, "local_main_ahead_or_diverged"):
            self.server.latest()
        self.assertFalse(self.client.downloaded)


class WorkflowCommandTests(unittest.TestCase):
    def test_legacy_workflow_is_callable_only_and_cannot_publish_a_partial_delivery(self):
        full = yaml.load((ROOT / ".github/workflows/ees-delivery.yml").read_text(encoding="utf-8"),
                         Loader=yaml.BaseLoader)
        caller = yaml.load((ROOT / ".github/workflows/ees-workflow-checks.yml").read_text(encoding="utf-8"),
                           Loader=yaml.BaseLoader)
        self.assertEqual(caller["on"], {"workflow_dispatch": ""})
        self.assertEqual(caller["jobs"]["windows"]["uses"], "./.github/workflows/ees-delivery.yml")
        self.assertEqual(full["on"], {"workflow_call": ""})
        self.assertEqual(full["jobs"]["workflow-71"]["runs-on"], "windows-2022")
        self.assertIn("check_ees_workflow.py", str(full["jobs"]["workflow-71"]["steps"]))
        self.assertNotIn("upload-artifact", str(full))
        self.assertNotIn("upload-artifact", str(caller))
        normal = (ROOT / "deploy.ps1").read_text(encoding="ascii")
        self.assertNotIn("RecoverNativeStop", normal)
        recovery = normal.replace("-HealthTimeout", "-RecoverNativeStop -HealthTimeout")
        for block in (normal, recovery):
            self.check_command(block)

    @unittest.skipUnless(os.name == "nt" or shutil.which("pwsh"), "PowerShell not installed")
    def test_actual_summary_bootstraps_only_the_old_operator(self):
        block = (ROOT / "deploy.ps1").read_text(encoding="ascii")
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        manager = root / "team-agent-poc" / "scripts" / "manage-ees.ps1"
        manager.parent.mkdir(parents=True)
        manager.write_text("""param([string]$Action)
if ($Action -eq 'Status') { return '{"phase":"idle","program_incomplete":false}' }
if ($Action -ne 'Update') { throw 'Upgrade called before bootstrap' }
Copy-Item -LiteralPath "$PSScriptRoot/new.ps1" -Destination $PSCommandPath -Force
'bootstrap'
""", encoding="utf-8")
        manager.with_name("new.ps1").write_text("""param([string]$Action, [switch]$LatestVerified,
[switch]$Workflow, [switch]$UseExistingAddress, [switch]$TrustRegisteredIntranet, [int]$HealthTimeout, [switch]$Summary)
if ($Action -eq 'Status') { return '{"phase":"idle","program_incomplete":false}' }
if ($Action -ne 'Upgrade' -or !$LatestVerified -or !$Workflow -or !$UseExistingAddress -or
    !$TrustRegisteredIntranet -or $HealthTimeout -ne 120 -or !$Summary) { throw 'Unexpected action' }
'upgrade'
""", encoding="utf-8")
        command = "$env:USERPROFILE = $env:EES_TEST_PROFILE\n" + block + "\n" + block
        result = subprocess.run(["powershell.exe" if os.name == "nt" else "pwsh", "-NoProfile", "-NonInteractive",
                                 "-Command", command], check=True, capture_output=True, timeout=30,
                                env=dict(os.environ, EES_TEST_PROFILE=str(root)), encoding="utf-8")
        self.assertEqual(result.stdout.split(), ["bootstrap", "upgrade", "upgrade"])

    def check_command(self, block):
        self.assertLess(len(block.replace("\n", "\r\n")), 2500)
        self.assertEqual(re.findall(r"-Action (\w+)", block), ["Status", "Update", "Upgrade"])
        self.assertIn("-Workflow -LatestVerified -UseExistingAddress -TrustRegisteredIntranet", block)
        self.assertIn("Parameters.ContainsKey('LatestVerified')", block)
        self.assertNotIn("8071", block)
        self.assertNotRegex(block, r"(?i)\$sha|rev-parse|main SHA mismatch|-Commit\b")
        self.assertNotRegex(block, r"(?i)ResetUpdateToken|ApplyDemo|git reset|dispatch|Read-Host")
        if os.name == "nt":
            subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                            "$ErrorActionPreference='Stop'; [void][scriptblock]::Create($env:EES_BLOCK)"],
                           env=dict(os.environ, EES_BLOCK=block), check=True, timeout=20)


class ManagedAddressTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.root = Path(directory).resolve()
        self.config = dict(host="10.2.3.4", port=8123, source_python=sys.executable,
                           state_root=str(self.root))
        self.address = {"host": self.config["host"], "port": self.config["port"]}
        self.server = control.Workflow(self.root, sys.executable, timeout=2, config=self.config)
        self.target = dict(self.server.prepare(outer(), HEAD), team=self.address)
        self.registry = {"phase": "idle", "process": dict(self.address, pid=345),
                         "current": dict(kind="original", source_commit=None, python=sys.executable)}
        self.events = []

    def patch(self, owner, func, **opts):
        return self.enterContext(patch.object(owner, func, **opts))

    def native(self):
        self.patch(control, "local_interface")
        self.patch(control.manager, "read_registry", return_value=self.registry)
        self.patch(control.manager.states, "runtime_environment", return_value={})
        self.patch(control.manager, "selected_environment")
        self.patch(control.manager, "selected_program")
        self.verify = self.patch(control.manager.processes, "verify_identity", return_value=True)
        self.health = self.patch(control.manager.processes, "wait_healthy")
        self.patch(control.manager, "record")
        self.patch(control.manager, "require_free_port")
        self.patch(control.manager, "require_stopped")
        self.saved = self.patch(control.manager.states, "backup_state",
                                side_effect=lambda config: self.events.append("backup_native") or "saved")

        def stop(config, registry, upgrading=False):
            self.assertTrue(upgrading)
            self.events.append("stop_native")
            registry["process"] = None

        self.stop_native = self.patch(control.manager, "stop_registered", side_effect=stop)
        self.start_native = self.patch(control.manager, "start_selected",
                                       side_effect=lambda *a, **kw: self.events.append("start_native"))
        self.execute = self.patch(self.server, "execute",
                                  side_effect=lambda target, action, *a, **kw: self.events.append(action))
        self.start = self.patch(self.server, "start",
                                side_effect=lambda receipt: self.events.append("start_workflow"))

    def test_listener_must_be_this_pc_and_same_saved_port(self):
        with patch.object(control, "local_interface") as check, patch("builtins.input") as prompt:
            self.assertEqual(control.team_address(self.config), self.address)
            check.assert_called_once_with("10.2.3.4")
            prompt.assert_not_called()
            self.config["host"] = "0.0.0.0"
            prompt.return_value = "http://10.2.3.4:8123/"
            self.assertEqual(control.team_address(self.config), self.address)
            self.assertEqual(control.team_address(self.config, self.address), self.address)
            self.assertEqual(prompt.call_count, 1)
            for text in ("", "0.0.0.0", "127.0.0.1", "192.0.2.5", "10.2.3.4:8124",
                         "10.2.3.4:8123/path", "https://10.2.3.4:8123", "10.2.3.4:8123@gateway"):
                prompt.return_value = text
                with self.subTest(text=text), self.assertRaises(control.Error):
                    control.team_address(self.config)
        self.config["host"] = "10.2.3.4"
        with patch("socket.socket.bind", side_effect=OSError), self.assertRaisesRegex(control.Error, "not_on_pc"):
            control.team_address(self.config)
        for mutated in (dict(self.address, host="10.1.2.3"), dict(self.address, port=8124), {}):
            with self.subTest(mutated=mutated), self.assertRaises(control.Error):
                control.check_team(mutated, self.config)

    def fixed_registration(self):
        # Synthetic unicast. These tests stub the NIC and never contact this IP.
        self.native()
        self.config["host"] = self.registry["process"]["host"] = "172.32.8.9"
        self.address = dict(host=self.config["host"], port=self.config["port"], registered=True)
        self.target["team"] = self.address

    def test_fixed_intranet_opt_in_reuses_only_the_protected_address(self):
        self.fixed_registration()
        with patch("builtins.input") as prompt:
            for host in ("172.32.8.9", "100.64.0.1", "100.127.255.254"):
                config = dict(self.config, host=host)
                with self.assertRaisesRegex(control.Error, "registered_trust_required"):
                    control.team_address(config)
                approved = control.team_address(config, trust_registered=True)
                self.assertEqual(approved, dict(self.address, host=host))
                self.assertEqual(control.team_address(config, approved), approved)
                self.assertEqual(control.check_team(approved, config), "http://" + host + ":8123")
            prompt.assert_not_called()
        for change in (dict(host="172.32.8.8"), dict(port=8081), dict(registered=1),
                       dict(registered=False), dict(unchecked=True)):
            with self.subTest(change=change), self.assertRaises(control.Error):
                control.check_team(dict(self.address, **change), self.config)
        with self.assertRaises(control.Error):
            control.check_team(dict(host=self.config["host"], port=8123), self.config)
        with self.assertRaisesRegex(control.Error, "registered_address_mismatch"):
            control.check_team(self.address, dict(self.config, host="0.0.0.0"))

    def test_trust_option_does_not_widen_wildcard_or_special_addresses(self):
        with patch.object(control, "local_interface") as nic:
            wildcard = dict(self.config, host="0.0.0.0")
            with patch("builtins.input", return_value="172.32.8.9"), self.assertRaisesRegex(
                    control.Error, "private_ipv4_required"):
                control.team_address(wildcard, trust_registered=True)
            for host in ("127.0.0.1", "::1", "169.254.1.1", "0.1.2.3", "224.0.0.1", "255.255.255.255",
                         "198.51.100.1", "::ffff:10.0.0.1", "example.test", "172.32.8.9/path"):
                with self.subTest(host=host), self.assertRaisesRegex(control.Error, "registered_ipv4_invalid"):
                    control.team_address(dict(self.config, host=host), trust_registered=True)
            nic.assert_not_called()
            self.assertEqual(control.team_address(self.config, trust_registered=True), self.address)
        with patch("socket.socket.bind", side_effect=OSError), self.assertRaisesRegex(control.Error, "not_on_pc"):
            control.team_address(dict(self.config, host="172.32.8.9"), trust_registered=True)

    def test_first_registered_handover_requires_running_verified_native_before_download(self):
        self.fixed_registration()
        self.patch(control.upgrade, "checkout")
        self.patch(control.upgrade, "git", return_value=(0, HEAD))
        client = self.patch(control.upgrade, "github_client")
        with self.assertRaisesRegex(control.Error, "invalid_action"):
            self.server.run("upgrade", self.config, HEAD, trust_registered=True)
        with self.assertRaisesRegex(control.Error, "registered_trust_required"):
            self.server.run("upgrade", self.config, HEAD, handover=True)
        self.verify.return_value = False
        with self.assertRaisesRegex(control.Error, "native_process_mismatch"):
            self.server.run("upgrade", self.config, HEAD, handover=True, trust_registered=True)
        self.registry["process"] = None
        with self.assertRaisesRegex(control.Error, "registered_listener_required"):
            self.server.run("upgrade", self.config, HEAD, handover=True, trust_registered=True)
        with self.assertRaisesRegex(control.Error, "registered_listener_required"):
            self.server.apply(self.target, handover=True, trust_registered=True)
        self.assertEqual(self.events, [])
        self.assertIsNone(self.server.current())
        client.assert_not_called()

    def test_registered_upgrade_redacts_address_and_never_downloads_on_failed_health(self):
        self.fixed_registration()
        self.patch(control.manager.states, "load_config", return_value=self.config)
        self.patch(control, "Workflow", return_value=self.server)
        self.patch(control.upgrade, "checkout")
        self.patch(control.upgrade, "git", return_value=(0, HEAD))
        client = self.patch(control.upgrade, "github_client")
        self.patch(control.downloads, "select_workflow", return_value=workflow())
        client.return_value.download_workflow.side_effect = lambda item, path: path.write_bytes(outer().getvalue())
        (self.root / "github-update.dpapi").write_bytes(b"synthetic")
        self.patch(sys, "argv", new=["manager", "upgrade", "--config", str(self.root / "config.json"),
                                     "--use-existing-address", "--trust-registered-intranet",
                                     "--commit", HEAD, "--summary"])
        self.health.side_effect = control.manager.processes.ProcessError("unhealthy " + self.address["host"])
        with patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(control.main(), 1)
        self.assertEqual(output.getvalue().strip(),
                         "EES result=failed edition=71 stage=native_preflight code=native_health_unverified")
        client.assert_not_called()
        self.stop_native.assert_not_called()
        self.health.side_effect = None
        running = dict(commit=HEAD, team=self.address)
        self.patch(self.server, "inspect", side_effect=[None, running])
        self.patch(control.health, "probe", return_value=None)
        with patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(control.main(), 0)
        self.assertEqual(output.getvalue().strip(),
                         f"EES result=ok edition=71 commit={HEAD[:12]} running=true address=existing")
        self.assertEqual(self.server.current()["team"], self.address)
        self.assertEqual(self.events, ["init", "verify", "stop_native", "backup_native", "start_workflow"])
        self.assertEqual(self.health.call_count, 4)

    def test_verified_registered_listener_is_rechecked_before_stop(self):
        self.fixed_registration()
        with self.assertRaisesRegex(control.Error, "registered_trust_required"):
            self.server.apply(self.target, handover=True)
        self.verify.side_effect = [True, False]
        with self.assertRaisesRegex(control.Error, "native_process_mismatch"):
            self.server.apply(self.target, handover=True, trust_registered=True)
        self.assertEqual(self.events, ["init", "verify"])
        self.stop_native.assert_not_called()
        self.assertIsNone(self.server.current())

    def test_verified_registered_listener_can_restart_with_the_same_receipt(self):
        self.fixed_registration()
        self.assertTrue(self.server.apply(self.target, handover=True, trust_registered=True))
        self.assertEqual(self.events, ["init", "verify", "stop_native", "backup_native", "start_workflow"])
        self.assertEqual(self.health.call_count, 2)
        (self.root / "data").mkdir()
        self.assertEqual(self.server.current()["team"], self.address)
        self.assertTrue(self.server.apply(self.server.current()))
        self.stop_native.assert_called_once()
        self.assertEqual(self.start.call_count, 2)
        self.config["host"] = "172.32.9.9"
        with self.assertRaisesRegex(control.Error, "registered_address_mismatch"):
            self.server.current()

    def test_setup_is_complete_before_verified_handover_and_noop_is_stable(self):
        self.native()
        self.server.apply(self.target, handover=True)
        self.assertEqual(self.events, ["init", "verify", "stop_native", "backup_native", "start_workflow"])
        self.assertEqual(self.registry["last_backup"], "saved")
        self.assertEqual(self.server.current()["team"], self.address)
        (self.root / "data").mkdir()
        self.patch(self.server, "inspect", return_value=dict(commit=HEAD, team=self.address))
        self.patch(control.health, "probe", return_value=None)
        self.assertFalse(self.server.apply(self.target, handover=True))
        self.stop_native.assert_called_once()
        self.assertEqual(self.server.run("status", self.config, None)["url"], "http://10.2.3.4:8123/")
        self.assertEqual(self.start.call_count, 1)

    def test_unverified_owner_changed_port_or_implicit_start_never_interrupts_native(self):
        self.native()
        with self.assertRaisesRegex(control.Error, "native_still_running"):
            self.server.apply(self.target)
        self.verify.return_value = False
        with self.assertRaisesRegex(control.Error, "native_process_mismatch"):
            self.server.apply(self.target, handover=True)
        self.registry["process"]["port"] = 8124
        with self.assertRaisesRegex(control.Error, "native_address_mismatch"):
            self.server.apply(self.target, handover=True)
        self.assertEqual(self.events, [])

    def test_bad_setup_and_busy_registry_leave_native_running(self):
        self.native()
        self.registry["launch_uncertain"] = True
        with self.assertRaisesRegex(control.Error, "operation_incomplete"):
            self.server.apply(self.target, handover=True)
        self.registry["launch_uncertain"] = False
        self.execute.side_effect = control.Error("init_failed")
        with self.assertRaisesRegex(control.Error, "init_failed"):
            self.server.apply(self.target, handover=True)
        self.stop_native.assert_not_called()
        self.start.assert_not_called()
        self.assertIsNone(self.server.current())

    def test_failed_native_backup_restarts_unchanged_service(self):
        self.native()
        self.saved.side_effect = RuntimeError("backup_failed")
        with self.assertRaisesRegex(RuntimeError, "backup_failed"):
            self.server.apply(self.target, handover=True)
        self.start_native.assert_called_once()
        self.assertEqual(self.server.recovery, "native")
        self.start.assert_not_called()
        self.assertIsNone(self.server.current())

    def test_failed_launch_recovers_only_the_original_registered_service(self):
        self.native()
        self.start.side_effect = control.Error("workflow_start_failed")
        with self.assertRaisesRegex(control.Error, "workflow_start_failed"):
            self.server.apply(self.target, handover=True)
        self.assertEqual(self.events[-3:], ["stop_native", "backup_native", "start_native"])
        self.assertIsNone(self.server.current())
        self.assertEqual(self.server.recovery, "native")

    def test_failed_upgrade_preserves_existing_rollback_before_and_after_launch(self):
        self.native()
        (self.root / "data").mkdir()
        previous = self.server.prepare(outer(OLDER, commit=OLDER), OLDER)
        control.manager.write_json(self.server.active, previous)
        prior = self.root / "previous.json"
        saved = dict(previous, commit="c" * 40)
        control.manager.write_json(prior, saved)
        self.start.side_effect = control.Error("workflow_start_failed")
        with self.assertRaisesRegex(control.Error, "workflow_start_failed"):
            self.server.apply(self.target, handover=True)
        self.assertEqual(control.read(prior), saved)
        self.assertEqual(self.server.current(), previous)
        self.start.side_effect = None
        write = control.manager.write_json

        def fail_active(path, value):
            if path == self.server.active:
                raise OSError("cannot publish")
            write(path, value)

        with patch.object(control.manager, "write_json", side_effect=fail_active):
            with self.assertRaisesRegex(OSError, "cannot publish"):
                self.server.apply(self.target, handover=True)
        self.assertEqual(control.read(prior), saved)
        self.assertEqual(self.server.current(), previous)

    def test_recovery_must_not_stop_an_unrelated_instance(self):
        self.patch(self.server, "inspect", return_value=dict(instance="a" * 32))
        self.server.launch_instance = "b" * 32
        stop = self.patch(self.server, "stop")
        with self.assertRaisesRegex(control.Error, "recovery_required"):
            self.server.recover(None, None, None)
        stop.assert_not_called()

    def test_interrupted_native_stop_does_not_launch_or_force_terminate(self):
        self.native()
        self.stop_native.side_effect = RuntimeError("stop_timeout")
        with self.assertRaisesRegex(RuntimeError, "stop_timeout"):
            self.server.apply(self.target, handover=True)
        self.saved.assert_not_called()
        self.start.assert_not_called()
        self.start_native.assert_not_called()

    def interrupted(self, *, live=True):
        self.fixed_registration()
        self.registry["schema_version"] = 2
        self.proc = self.registry["process"]
        self.proc.update(created_at="132000000000000000", group_id=345, executable=sys.executable)
        self.marker = self.root / "data" / ".ees-standalone"
        self.marker.parent.mkdir()
        self.marker.write_text("synthetic", encoding="ascii")
        self.old = self.server.prepare(outer(OLDER, commit=OLDER), OLDER)
        self.patch(control.recovery, "LEGACY", new={OLDER: self.old["inventory"]})
        self.selection = dict(target=self.proc if live else None, parent=None)
        self.resolve = self.patch(control.recovery.targets, "resolve_server_target", return_value=self.selection)
        self.terminate = self.patch(control.recovery.targets, "terminate_server_target",
                                    side_effect=lambda *a, **kw: self.events.append("terminate") or True)
        self.port_free = self.patch(control.manager.processes, "port_is_free", return_value=True)
        self.tty = self.patch(sys.stdin, "isatty", return_value=True)
        self.prompt = self.patch(builtins, "input", return_value="STOP 71" if live else "RESUME 71")
        control.manager.record.side_effect = lambda cfg, registry, event: registry.update(last_event=event)
        self.patch(control.upgrade, "checkout")
        self.patch(control.upgrade, "git", return_value=(0, HEAD))
        self.client = self.patch(control.upgrade, "github_client")
        self.patch(control.downloads, "select_workflow", return_value=workflow())
        self.client.return_value.download_workflow.side_effect = lambda item, path: path.write_bytes(outer().getvalue())
        (self.root / "github-update.dpapi").write_bytes(b"synthetic")
        self.patch(self.server, "inspect", side_effect=self.server.current)
        self.patch(control.health, "probe", return_value=None)

    def resume(self):
        return self.server.run("upgrade", self.config, HEAD, handover=True, trust_registered=True, recover_stop=True)

    def test_legacy_stop_recovery_is_explicit_and_preserves_installed_accounts(self):
        self.interrupted()
        self.patch(control.manager.states, "load_config", return_value=self.config)
        self.patch(control, "Workflow", return_value=self.server)
        self.patch(sys, "argv", new=["manager", "upgrade", "--config", str(self.root / "config.json"),
                                     "--use-existing-address", "--trust-registered-intranet",
                                     "--recover-native-stop", "--commit", HEAD, "--summary"])
        with patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(control.main(), 0, output.getvalue())
        self.assertNotIn(self.address["host"], output.getvalue())
        self.assertIn("running=true native=terminated backup=verified address=existing", output.getvalue())
        self.assertEqual(self.events, ["verify", "backup", "terminate", "backup_native", "start_workflow"])
        self.terminate.assert_called_once_with(self.proc, self.config["source_python"], expected=self.selection)
        self.assertIsNone(self.registry["process"])
        self.assertEqual(self.registry["last_backup"], "saved")
        self.assertEqual(self.server.current(), self.target)
        with self.assertRaisesRegex(control.Error, "native_recovery_not_applicable"):
            self.resume()
        self.terminate.assert_called_once()
        self.start_native.assert_not_called()
        self.stop_native.assert_not_called()

    def test_exited_server_cannot_be_upgraded_to_a_termination_after_confirmation(self):
        self.interrupted(live=False)
        self.resolve.side_effect = [self.selection, self.selection, dict(target=self.proc, parent=None)]
        with self.assertRaisesRegex(control.Error, "native_recovery_changed"):
            self.resume()
        self.terminate.assert_not_called()
        self.saved.assert_not_called()
        self.resolve.side_effect = None
        self.assertTrue(self.resume()["running"])
        self.terminate.assert_not_called()
        self.start_native.assert_not_called()
        self.assertEqual(self.server.native_exit, "exited")

    def test_timeout_is_recorded_without_termination_or_automatic_retry(self):
        self.interrupted()
        self.stop_native.side_effect = control.manager.processes.ProcessError("synthetic", reason="stop_timeout")
        self.patch(control.manager.states, "load_config", return_value=self.config)
        self.patch(control, "Workflow", return_value=self.server)
        self.patch(sys, "argv", new=["manager", "upgrade", "--config", str(self.root / "config.json"),
                                     "--use-existing-address", "--trust-registered-intranet",
                                     "--commit", HEAD, "--summary"])
        with patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(control.main(), 1)
        self.assertIn("stage=native_stop code=stop_timeout", output.getvalue())
        self.assertEqual(self.registry["last_event"], control.recovery.TIMEOUT)
        self.terminate.assert_not_called()
        self.prompt.assert_not_called()
        self.start.assert_not_called()
        with patch.object(control.recovery, "LEGACY", {}):
            self.assertTrue(self.resume()["running"])
        self.terminate.assert_called_once()

    def test_recovery_never_accepts_an_unrelated_first_install_or_busy_address(self):
        self.interrupted()
        for action, opts in (("start", {}), ("upgrade", {}), ("upgrade", dict(handover=True))):
            with self.assertRaisesRegex(control.Error, "invalid_action"):
                self.server.run(action, self.config, HEAD, recover_stop=True, **opts)
        with patch.dict(self.config, host="0.0.0.0"), self.assertRaisesRegex(control.Error, "fixed_address"):
            self.resume()
        for change in (dict(schema_version=1), dict(process=None), dict(launch_uncertain=True),
                       dict(workflow_stop="unrelated"), dict(process=dict(self.proc, port=8090)),
                       dict(process=dict(self.proc, created_at="199999999999999999"))):
            with self.subTest(change=change), patch.dict(self.registry, change), self.assertRaises(control.Error):
                self.resume()
        with patch.object(control.recovery, "LEGACY", {}), self.assertRaisesRegex(control.Error, "evidence_missing"):
            self.resume()
        self.port_free.return_value = False
        with self.assertRaisesRegex(control.Error, "native_port_unavailable"):
            self.resume()
        self.port_free.return_value = True
        (self.server.release(self.old) / "launch.py").write_bytes(b"modified")
        with self.assertRaises(control.archive.InvalidRelease):
            self.resume()
        self.marker.unlink()
        with self.assertRaisesRegex(control.Error, "workflow_data_missing"):
            self.resume()
        self.client.assert_not_called()
        self.prompt.assert_not_called()
        self.terminate.assert_not_called()
        self.execute.assert_not_called()

    def test_operator_must_confirm_the_exact_action_at_the_console(self):
        self.interrupted()
        self.tty.return_value = False
        with self.assertRaisesRegex(control.Error, "console_required"):
            self.resume()
        self.prompt.assert_not_called()
        self.tty.return_value = True
        self.prompt.return_value = "RESUME 71"
        with self.assertRaisesRegex(control.Error, "cancelled"):
            self.resume()
        self.terminate.assert_not_called()
        self.saved.assert_not_called()
        self.start.assert_not_called()

    def test_narrow_console_retains_warning_and_interrupted_input_never_authorizes(self):
        with io.TextIOWrapper(io.BytesIO(), encoding="cp1252") as stream, patch.object(sys, "stdout", stream), \
                patch.object(sys.stdin, "isatty", return_value=True), patch("builtins.input") as prompt:
            for terminate, signal, warning, answer in (
                    (True, KeyboardInterrupt, "work may be lost", "STOP 71"),
                    (False, EOFError, "No process will be stopped", "RESUME 71")):
                prompt.side_effect = signal
                with self.assertRaisesRegex(control.Error, "native_recovery_cancelled"):
                    control.recovery.confirm(terminate)
                message = prompt.call_args.args[0]
                self.assertTrue(message.isascii())
                self.assertIn(answer, message)
                self.assertIn(warning, message)

    def test_registry_or_port_change_during_approval_never_stops_a_process(self):
        self.interrupted()
        self.prompt.side_effect = lambda _: self.registry.update(newer=True) or "STOP 71"
        with self.assertRaisesRegex(control.Error, "native_recovery_changed"):
            self.resume()
        self.prompt.side_effect = lambda _: setattr(self.port_free, "return_value", False) or "STOP 71"
        with self.assertRaisesRegex(control.Error, "native_port_unavailable"):
            self.resume()
        self.terminate.assert_not_called()
        self.saved.assert_not_called()
        self.start.assert_not_called()

    def test_install_verification_and_workflow_backup_must_both_pass_before_termination(self):
        self.interrupted()
        self.execute.side_effect = [control.Error("workflow_verify_failed"), None, control.Error("backup_failed")]
        for message in ("workflow_verify_failed", "backup_failed"):
            with self.assertRaisesRegex(control.Error, message):
                self.resume()
        self.terminate.assert_not_called()
        self.saved.assert_not_called()
        self.start.assert_not_called()

    def test_failed_native_backup_or_start_never_revives_old_server_or_repeats_termination(self):
        self.interrupted()
        self.saved.side_effect = [RuntimeError("native_backup_failed"), "saved"]
        with self.assertRaisesRegex(RuntimeError, "native_backup_failed"):
            self.resume()
        self.start.assert_not_called()
        self.assertIsNone(self.server.current())
        self.resolve.return_value = dict(target=None, parent=None)
        self.prompt.return_value = "RESUME 71"
        self.start.side_effect = [control.Error("workflow_start_failed"), None]
        with self.assertRaisesRegex(control.Error, "workflow_start_failed"):
            self.resume()
        self.assertIsNone(self.server.current())
        self.assertIsNone(self.registry["process"])
        self.assertTrue(self.resume()["running"])
        self.terminate.assert_called_once()
        self.start_native.assert_not_called()
        self.assertEqual(self.saved.call_count, 2)
        self.assertEqual(self.server.current(), self.target)

    def test_return_to_native_stops_and_backs_up_separate_store_first(self):
        self.native()
        self.registry["process"] = None
        control.manager.write_json(self.server.active, self.target)
        self.patch(self.server, "inspect", return_value=dict(commit=HEAD, team=self.address))
        self.patch(self.server, "stop", side_effect=lambda **_: self.events.append("stop_workflow"))
        self.server.return_native()
        self.assertEqual(self.events, ["stop_workflow", "backup", "start_native"])
        self.assertEqual(self.server.current(), self.target)

    def test_saved_workflow_address_does_not_change_in_a_local_program_restore(self):
        self.native()
        control.manager.write_json(self.server.active, self.target)
        local = self.server.prepare(outer(OLDER, commit=OLDER), OLDER)
        control.manager.write_json(self.root / "previous.json", local)
        with self.assertRaisesRegex(control.Error, "restore_address_changed"):
            self.server.run("restore", self.config, None)
        self.assertEqual(self.events, [])

    @unittest.skipUnless(os.name == "nt", "Run the real Windows PowerShell parameter binder")
    def test_powershell_forwards_only_the_explicit_upgrade_or_return_mode(self):
        entry = self.root / "manage-ees.ps1"
        entry.write_bytes((ROOT / "scripts/manage-ees.ps1").read_bytes())
        (self.root / "ees_workflow_control.py").write_text(
            "import sys, json\nprint(json.dumps(sys.argv[1:]))\n", encoding="utf-8")
        config = self.root / "config.json"
        config.write_text(json.dumps(self.config), encoding="utf-8")

        def invoke(*args):
            return subprocess.run(["powershell.exe", "-NonInteractive", "-NoProfile", "-File", str(entry),
                                   "-Config", str(config), *args], capture_output=True, timeout=30)

        update = invoke("-Action", "Upgrade", "-Workflow", "-UseExistingAddress",
                        "-Commit", HEAD, "-HealthTimeout", "120", "-Summary")
        self.assertEqual(update.returncode, 0)
        self.assertEqual(json.loads(update.stdout),
                         ["upgrade", "--config", str(config), "--use-existing-address",
                          "--commit", HEAD, "--timeout", "120", "--summary"])
        latest = invoke("-Action", "Upgrade", "-Workflow", "-LatestVerified", "-UseExistingAddress",
                        "-TrustRegisteredIntranet", "-HealthTimeout", "120", "-Summary")
        self.assertEqual(latest.returncode, 0)
        self.assertEqual(json.loads(latest.stdout),
                         ["upgrade", "--config", str(config), "--latest-verified", "--use-existing-address",
                          "--trust-registered-intranet", "--timeout", "120", "--summary"])
        for extras in (["-Action", "Upgrade"], ["-Action", "Status", "-Workflow"],
                       ["-Action", "Upgrade", "-Workflow", "-Commit", HEAD]):
            self.assertNotEqual(invoke(*extras, "-LatestVerified").returncode, 0)
        registered = invoke("-Action", "Upgrade", "-Workflow", "-UseExistingAddress",
                            "-TrustRegisteredIntranet", "-Commit", HEAD, "-HealthTimeout", "120", "-Summary")
        self.assertEqual(registered.returncode, 0)
        self.assertEqual(json.loads(registered.stdout),
                         ["upgrade", "--config", str(config), "--use-existing-address",
                          "--trust-registered-intranet", "--commit", HEAD, "--timeout", "120", "--summary"])
        recovery = invoke("-Action", "Upgrade", "-Workflow", "-UseExistingAddress",
                          "-TrustRegisteredIntranet", "-RecoverNativeStop", "-Commit", HEAD, "-Summary")
        self.assertEqual(recovery.returncode, 0)
        self.assertEqual(json.loads(recovery.stdout),
                         ["upgrade", "--config", str(config), "--use-existing-address",
                          "--trust-registered-intranet", "--recover-native-stop", "--commit", HEAD, "--summary"])
        self.assertNotEqual(invoke("-Action", "Upgrade", "-Workflow", "-UseExistingAddress", "-Commit", HEAD,
                                   "-RecoverNativeStop").returncode, 0)
        self.assertNotEqual(invoke("-Action", "Status", "-RecoverNativeStop").returncode, 0)
        self.assertNotEqual(invoke("-Action", "Upgrade", "-Workflow", "-Commit", HEAD,
                                   "-TrustRegisteredIntranet").returncode, 0)
        self.assertNotEqual(invoke("-Action", "Status", "-TrustRegisteredIntranet").returncode, 0)
        restore = invoke("-Action", "Restore", "-Workflow", "-ReturnToNative")
        self.assertEqual(restore.returncode, 0)
        self.assertEqual(json.loads(restore.stdout), ["return-native", "--config", str(config)])
        self.assertNotEqual(invoke("-Action", "Status", "-UseExistingAddress").returncode, 0)


class StandaloneOperatorTests(unittest.TestCase):
    """No active PC, system password, or production storage is used."""

    def setUp(self):
        self.profile = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.root = self.profile / "deployment"
        self.path = self.root / "config.json"
        self.states = control.manager.states
        self.enterContext(patch.dict(os.environ, LOCALAPPDATA=str(self.profile)))
        self.enterContext(patch.object(self.states, "_protect", side_effect=lambda b: b"test" + b))
        self.enterContext(patch.object(self.states, "_unprotect", side_effect=lambda b: b[4:]))
        self.python = self.profile / "python.exe"
        self.python.write_bytes(b"test")

    def register(self):
        return self.states.init_workflow(self.path, self.python, "10.1.2.3", 8080)

    def test_fresh_registration_and_stopped_start_do_not_require_a_previous_server(self):
        config = self.register()
        self.assertEqual(self.states.load_config(self.path, workflow=True), config)
        self.assertEqual(control.manager.read_registry(config)["edition"], 71)
        server = control.Workflow(self.root / "workflow71", self.python, config=config)
        api = ReleaseHistory(builds=(standalone_run(),))
        receipt = server.acquire(api, download.latest_workflow(api, [HEAD]), HEAD,
                                 {"host": "10.1.2.3", "port": 8080}, None, reuse=True)
        with patch.object(server, "native_state", side_effect=AssertionError("not a handover")), \
                patch.object(control, "local_interface"), patch.object(control.manager, "require_free_port"), \
                patch.object(server, "execute") as execute, patch.object(server, "start") as start:
            server.apply(receipt, handover=True)
            self.assertEqual([call.args[1] for call in execute.call_args_list], ["init", "verify"])
            (server.root / "data").mkdir()
            server.apply(receipt)
            self.assertEqual(start.call_count, 2)
        with self.assertRaisesRegex(control.Error, "native_not_registered"):
            server.return_native()

    def test_never_reinitialize_or_change_registered_address_or_credentials(self):
        config = self.register()
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        with self.assertRaises(self.states.StateError):
            self.register()
        self.assertEqual({p.name: p.read_bytes() for p in self.root.iterdir()}, before)
        self.path.write_bytes(self.states._json(dict(config, host="10.1.2.4")))
        with self.assertRaises(self.states.StateError):
            self.states.load_config(self.path, workflow=True)
        self.path.write_bytes(before["config.json"])
        (self.root / "environment.dpapi").write_bytes(b"changed")
        with self.assertRaises(self.states.StateError):
            self.states.load_config(self.path, workflow=True)

    def test_previous_config_is_verified_without_loading_old_database(self):
        config = dict(self.register(), schema_version=1, data_dir=str(self.profile / "retired"))
        blob = self.states._protect(self.states._json({"config_sha256": self.states._fingerprint(config),
                                                     "values": {"WEBUI_SECRET_KEY": "synthetic"}}))
        config["environment_sha256"] = self.states._sha(blob)
        (self.root / "environment.dpapi").write_bytes(blob)
        self.path.write_bytes(self.states._json(config))
        snapshot = {p.name: p.read_bytes() for p in self.root.iterdir()}
        with patch.object(self.states, "runtime_environment", side_effect=AssertionError("old runtime")):
            self.assertEqual(self.states.load_config(self.path, workflow=True), config)
        self.assertFalse(Path(config["data_dir"]).exists())
        self.assertEqual({p.name: p.read_bytes() for p in self.root.iterdir()}, snapshot)
        with self.assertRaises(self.states.StateError):
            self.states.load_config(self.path)

    def test_registration_cannot_adopt_an_existing_store(self):
        data = self.root / "workflow71/data"
        data.mkdir(parents=True)
        (data / "sentinel").write_bytes(b"intact")
        with self.assertRaises(self.states.StateError):
            self.register()
        self.assertFalse(self.path.exists())
        self.assertEqual((data / "sentinel").read_bytes(), b"intact")

    def test_ordinary_commands_import_without_any_packager_or_native_operator(self):
        code = """
import sys
sys.path.insert(0, 'scripts')
for module in ('build_ees_webui','build_ees_frontend','ees_webui_customization','ees_deploy_release',
               'manage_ees','ees_upgrade','open_webui'):
    sys.modules[module] = None
import ees_workflow_control
import ees_workflow_git
"""
        subprocess.run([sys.executable, "-I", "-B", "-c", code], cwd=ROOT, check=True)

    def test_only_missing_retired_workflow_can_be_ignored(self):
        for reason in ("artifact_unavailable", "invalid_workflow", "credentials_rejected", "github_connection_failed"):
            api = ReleaseHistory(builds=(standalone_run(),))
            fetch = api.json

            def read(path):
                if path.endswith("/workflows/ees-delivery.yml"):
                    raise download.DownloadError(reason)
                return fetch(path)

            api.json = read
            if reason == "artifact_unavailable":
                self.assertEqual(download.latest_workflow(api, [HEAD])["source_commit"], HEAD)
            else:
                with self.assertRaisesRegex(download.DownloadError, reason):
                    download.latest_workflow(api, [HEAD])


class LegacyReceiptTests(unittest.TestCase):
    def test_return_checks_the_registered_interpreter_and_directory(self):
        import ees_workflow_legacy as legacy
        config = {"source_python": "registered.exe"}
        selected = {"kind": "original", "python": "registered.exe"}
        self.assertEqual(legacy.selected_environment(config, selected, {"KEEP": "ok"}),
                         ("registered.exe", {"KEEP": "ok"}))
        with self.assertRaises(legacy.DeploymentError):
            legacy.selected_environment(config, dict(selected, python="other.exe"), {})
        self.assertIsNone(legacy.selected_program(config, {"schema_version": 1}))
        self.assertEqual(legacy.target_for({"releases_dir": "."}, HEAD), Path(HEAD))
        with self.assertRaises(legacy.DeploymentError):
            legacy.target_for({"releases_dir": "."}, "../elsewhere")

    def test_old_inventory_requires_all_files_and_refuses_cross_version_assets(self):
        import ees_workflow_legacy as legacy
        catalog = legacy.branding
        for version in ("0.11.3+ees.1", "0.11.3+ees.13", catalog.VERSION):
            info, app = legacy._version_paths(version)
            required = {info + "WHEEL", info + "METADATA", "open_webui/__init__.py",
                        "open_webui/env.py", "open_webui/main.py", "open_webui/frontend/index.html",
                        app + "version.json"}
            if version != "0.11.3+ees.1":
                required.update(catalog.ASSET_GUARD_FILES)
                required.update(app + name for name in catalog.THEME_FILES)
                inventory = catalog.WORK_FILES if version == catalog.VERSION else catalog.WORK_FILES_V13
                required.update(name.replace(catalog.TARGET_APP, app) for name in inventory)

            def record(names):
                lines = [info + "RECORD,,"]
                lines.extend(name + ",sha256=" + "a" * 43 + ",0" for name in sorted(names))
                return legacy._record_rows("\n".join(lines).encode(), version=version, allow_legacy_inventory=True)

            self.assertIn(info + "RECORD", record(required))
            for invalid in (required - {"open_webui/env.py"}, required | {catalog.SOURCE_APP + "x.js"},
                            required | {"../extra.py"}):
                with self.subTest(version=version), self.assertRaises(legacy.CustomizationError):
                    record(invalid)
