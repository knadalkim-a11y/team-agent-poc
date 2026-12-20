"""Synthetic tests for isolated Windows Workflow upgrades with the registered operator."""
import io
import json
import os
from pathlib import Path
import re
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
from tests.test_ees_update_download import Api, HEAD, OLDER, artifact, run

ROOT = Path(__file__).resolve().parents[1]


def workflow(sha=HEAD, **changes):
    return dict(artifact(commit=sha, artifact_id=127), name="ees-workflow-" + sha, **changes)


class Response(Api):
    def __init__(self, apps, **kwargs):
        super().__init__(**kwargs)
        self.apps = apps

    def json(self, path):
        if "/actions/runs/10/artifacts?" in path:
            return {"artifacts": self.apps}
        return super().json(path)


class SelectionTests(unittest.TestCase):
    def test_commit_run_repository_and_single_live_artifact_required(self):
        result = download.select_workflow(Response([workflow()]), HEAD)
        self.assertEqual(result["source_commit"], HEAD)
        self.assertEqual(result["id"], 127)
        for data in ([], [workflow(OLDER)], [workflow(expired=True)], [workflow(), workflow()],
                     [workflow(workflow_run=dict(workflow()["workflow_run"], head_branch="feature"))],
                     [workflow(workflow_run=dict(workflow()["workflow_run"], id=11))],
                     [workflow(workflow_run=dict(workflow()["workflow_run"], repository_id=789))]):
            with self.subTest(payload=data), self.assertRaises(download.DownloadError):
                download.select_workflow(Response(data), HEAD)
        for kwargs in ({"artifacts": [artifact(OLDER)]},
                       {"head_run": dict(run(), status="in_progress")},
                       {"artifacts": [dict(artifact(), expired=True)]}):
            with self.subTest(keys=kwargs), self.assertRaises(download.DownloadError):
                download.select_workflow(Response([workflow()], **kwargs), HEAD)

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


def outer(sha=HEAD, *, commit=HEAD, name=None, corrupt=False, link=False, platform=None):
    files = {p: b"unit test only" for p in archive.REQUIRED}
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
                patch.object(control, "healthy", return_value=True), \
                patch.object(self.manager, "stop", side_effect=lambda: steps.append("stop")), \
                patch.object(self.manager, "execute", side_effect=lambda app, action, *args: steps.append(action)), \
                patch.object(self.manager, "start", side_effect=lambda app: steps.append("start")):
            self.assertTrue(self.manager.apply(new))
        self.assertEqual(steps, ["verify", "stop", "backup", "start"])
        self.assertEqual(self.manager.current(), new)
        self.assertEqual(control.read(self.root / "previous.json"), old)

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


class WorkflowCommandTests(unittest.TestCase):
    def test_release_gate_and_short_copy_block(self):
        jobs = yaml.load((ROOT / ".github/workflows/ees-delivery.yml").read_text(encoding="utf-8"),
                         Loader=yaml.BaseLoader)["jobs"]
        app = jobs["workflow-71"]
        self.assertIn("needs.check.result == 'success'", app["if"])
        self.assertEqual(app["runs-on"], "windows-2022")
        steps = app["steps"]
        upload = steps[-2]
        self.assertIn("check_ees_workflow.py", steps[-3]["run"])
        self.assertIn("actions/upload-artifact@", upload["uses"])
        self.assertIn("needs.plan.outputs.package == 'true'", upload["if"])
        self.assertIn("refs/heads/main", upload["if"])
        self.assertEqual(upload["with"]["name"], "ees-workflow-" + "$" + "{{ github.sha }}")
        block = re.search("```powershell\\n(.*?)```", steps[-1]["run"], re.S)[1]
        block = block.replace("$" + "{{ github.sha }}", HEAD)
        self.assertLess(len(block.replace("\n", "\r\n")), 2500)
        self.assertEqual(re.findall(r"-Action (\w+)", block), ["Status", "Update", "Upgrade"])
        self.assertIn("-Workflow -Commit $sha", block)
        self.assertIn("$head -cne $sha", block)
        self.assertNotRegex(block, r"(?i)ResetUpdateToken|ApplyDemo|git reset|dispatch|Read-Host")
        if os.name == "nt":
            subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                            "$ErrorActionPreference='Stop'; [void][scriptblock]::Create($env:EES_BLOCK)"],
                           env=dict(os.environ, EES_BLOCK=block), check=True, timeout=20)
