"""Synthetic tests for isolated Windows Workflow upgrades with the registered operator."""
import builtins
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
        normal, recovery = re.findall(r"```powershell\n(.*?)```", steps[-1]["run"], re.S)
        self.assertNotIn("RecoverNativeStop", normal)
        self.assertEqual(recovery, normal.replace("-HealthTimeout", "-RecoverNativeStop -HealthTimeout"))
        for block in (normal, recovery):
            self.check_command(block.replace("$" + "{{ github.sha }}", HEAD))

    def check_command(self, block):
        self.assertLess(len(block.replace("\n", "\r\n")), 2500)
        self.assertEqual(re.findall(r"-Action (\w+)", block), ["Status", "Update", "Upgrade"])
        self.assertIn("-Workflow -Commit $sha -UseExistingAddress -TrustRegisteredIntranet", block)
        self.assertNotIn("8071", block)
        self.assertIn("$head -cne $sha", block)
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
        self.patch(control, "healthy", return_value=True)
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
        self.patch(control, "healthy", return_value=True)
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
        self.patch(control, "healthy", return_value=True)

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
        self.patch(self.server, "stop", side_effect=lambda: self.events.append("stop_workflow"))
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
