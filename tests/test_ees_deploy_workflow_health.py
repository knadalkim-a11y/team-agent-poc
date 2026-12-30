"""Synthetic 71 updates: the only process that may be stopped is a test-owned launcher."""
import http.client
import io
import os
import socket
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import ees_workflow_control as control
from scripts import ees_workflow_launch as launcher
from tests.test_ees_deploy_workflow import HEAD, OLDER, outer

health = control.health
Error = control.Error
TIMEOUT = "workflow_health_timeout"
REFUSED = "workflow_connection_refused"


class HealthTests(unittest.TestCase):
    def setUp(self):
        self.record = dict(instance="1" * 32, commit=OLDER, port=8071)
        conn = self.enterContext(patch.object(http.client, "HTTPConnection"))
        self.connection = conn.return_value
        self.response = self.connection.getresponse.return_value
        self.headers = {"x-ees-instance": self.record["instance"], "x-ees-workflow": OLDER}
        self.response.status = 200
        self.response.getheader.side_effect = self.headers.get
        self.response.read.return_value = b'{"ok":true}'

    def test_positive_or_conflicting_responses_never_authorize_recovery(self):
        self.assertIsNone(health.probe(self.record))
        self.connection.request.assert_called_once_with("GET", "/api/health")
        self.response.read.assert_called_once_with(1024)
        for status, body, extra, reason in [
                (503, b"", {}, "http_503"), (200, b"private", {}, "response_invalid"),
                (200, b'{"ok":false}', {}, "body_invalid"),
                (200, b"", {"x-ees-instance": None}, "instance_mismatch"),
                (200, b"", {"x-ees-instance": "other"}, "instance_mismatch"),
                (200, b"", {"x-ees-workflow": HEAD}, "response_commit_mismatch")]:
            self.connection.reset_mock()
            self.response.status, self.response.read.return_value = status, body
            with patch.dict(self.headers, extra), self.assertRaisesRegex(Error, reason):
                health.check(self.record, self.record)
            self.connection.close.assert_called_once()

    def test_only_missing_responses_are_retryable(self):
        for exc, expected in ((TimeoutError, TIMEOUT), (ConnectionRefusedError, REFUSED),
                              (http.client.RemoteDisconnected, "workflow_connection_lost"),
                              (ConnectionResetError, "workflow_connection_lost"),
                              (PermissionError, "workflow_health_network_error"),
                              (http.client.BadStatusLine("private"), "workflow_health_response_invalid")):
            with self.subTest(expected=expected):
                self.connection.getresponse.side_effect = exc
                self.assertEqual(health.probe(self.record), expected)
        self.assertEqual(health.SILENT, {TIMEOUT, REFUSED, "workflow_connection_lost"})

    def test_windows_listener_table_matches_ipv4_and_wildcard_only(self):
        def row(addr, port, pid):
            return struct.pack("=I4sIIII", 2, socket.inet_aton(addr), socket.htons(port), 0, 0, pid)
        table = (struct.pack("=I", 4) + row("10.1.2.3", 80, 4) + row("0.0.0.0", 8071, 5)
                 + row("10.1.2.3", 8071, 6) + row("10.1.2.4", 8071, 7))
        self.assertEqual(health._owners(table, "10.1.2.3", 8071), {5, 6})
        with self.assertRaisesRegex(Error, "listener_unverified"):
            health._owners(table[:-1], "10.1.2.3", 8071)

    def test_listener_must_belong_to_the_exact_interpreter_or_its_checked_venv_child(self):
        saved = dict(pid=7, created_at="123", executable=os.path.normcase(os.path.realpath(sys.executable)))
        self.record.update(owner=saved)
        selected = dict(target={"pid": 19}, parent=saved)
        with patch.object(health.targets, "resolve_server_target", return_value=selected), \
                patch.object(health, "_windows_listeners", return_value={19}) as owners, \
                patch.object(health.manager.processes, "port_is_free", return_value=False) as free, \
                patch.object(health.os, "name", "nt"):
            self.assertEqual(health.owner(self.record, sys.executable), selected)
            for conflict in ({19, 20}, {20}, {7}):
                owners.return_value = conflict
                with self.assertRaisesRegex(Error, "listener_mismatch"):
                    health.owner(self.record, sys.executable)
            owners.return_value = set()
            with self.assertRaisesRegex(Error, "listener_unverified"):
                health.owner(self.record, sys.executable)
            free.return_value = True
            self.assertEqual(health.owner(self.record, sys.executable), selected)
            with self.assertRaisesRegex(Error, "interpreter_mismatch"):
                health.owner(self.record, sys.executable + ".other")


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.config = dict(host="10.1.2.3", port=8123, source_python=sys.executable, state_root=str(self.root))
        self.address = dict(host=self.config["host"], port=self.config["port"])
        self.server = control.Workflow(self.root, sys.executable, timeout=1, config=self.config)
        self.old = dict(self.server.prepare(outer(OLDER, commit=OLDER), OLDER), team=self.address)
        self.new = dict(self.server.prepare(outer(), HEAD), team=self.address)
        (self.root / "data").mkdir()
        self.write_active(self.old)
        self.earlier = self.root / "previous.json"
        control.manager.write_json(self.earlier, {"sentinel": True})
        self.running = dict(team=self.address, port=8123, commit=OLDER, instance="b" * 32,
                            owner=dict(pid=123, executable=sys.executable, created_at="100"))
        self.live = self.running
        self.steps = []
        self.mock(self.server, "inspect", side_effect=lambda: self.live)
        self.mock(control, "local_interface")
        self.mock(control.manager, "require_free_port")
        self.mock(control.time, "sleep")
        self.mock(self.server, "stop_native", side_effect=AssertionError("unrelated Native stop"))
        self.mock(self.server, "native_state", side_effect=AssertionError("unexpected handover"))
        self.probe = self.mock(health, "probe", side_effect=lambda r, *a: TIMEOUT if r is self.running else None)
        self.selected = dict(target={"pid": 123}, parent=None)
        self.owner = self.mock(health, "owner", return_value=self.selected)
        self.terminate = self.mock(health.targets, "terminate_server_target", return_value=True)
        self.execute = self.mock(self.server, "execute",
                                 side_effect=lambda receipt, op, *a, **kw: self.steps.append(op))
        self.start = self.mock(self.server, "start", side_effect=self.launch)
        self.stop = self.mock(self.server, "stop", side_effect=self.shutdown)

    def mock(self, *args, **kwargs):
        return self.enterContext(patch.object(*args, **kwargs))

    def write_active(self, receipt):
        control.manager.write_json(self.server.active, receipt)

    def launch(self, receipt):
        self.steps.append("start")
        self.live = dict(self.running, commit=receipt["commit"], instance="d" * 32)

    def shutdown(self, *, expected, repair):
        self.assertIs(expected, self.running)
        self.steps.append("stop")
        self.live = None
        if repair:
            self.assertEqual(repair, (self.old, self.selected))
            self.server.restart = "graceful"

    def latest(self, receipt, *, handover=True):
        self.mock(self.server, "latest", return_value=(None, {"source_commit": receipt["commit"]}, HEAD, HEAD))
        self.mock(self.server, "acquire", return_value=receipt)
        self.mock(self.server, "check_snapshot")
        return self.server.run("upgrade", self.config, None, handover=handover, latest_verified=True)

    def deployment_time(self, receipt):
        return launcher.deployment_time(self.server.active, receipt["commit"], receipt["inventory"])

    def test_active_file_replacement_retries_a_windows_reader_once(self):
        replace = os.replace
        for winerror, failures, expected in ((32, 2, 2), (None, 1, 1), (5, 1, 2)):
            attempts = []

            def overlap(source, dest, *, attempts=attempts, failures=failures, winerror=winerror):
                if dest == self.server.active:
                    attempts.append(dest)
                    if len(attempts) <= failures:
                        issue = PermissionError()
                        issue.winerror = winerror
                        raise issue
                replace(source, dest)

            with self.subTest(winerror=winerror), patch.object(os, "replace", side_effect=overlap):
                if failures == expected:
                    with self.assertRaises(PermissionError):
                        self.server.publish(self.new, self.old)
                    self.assertEqual(self.server.current(), self.old)
                    self.assertEqual(control.read(self.earlier), {"sentinel": True})
                else:
                    self.server.publish(self.new, self.old)
                    self.assertEqual(self.server.current(), self.new)
                    self.assertEqual(control.read(self.earlier), self.old)
                self.assertEqual(len(attempts), expected)

    def test_deployment_time_follows_publication_and_explicit_restore(self):
        self.server.active.unlink()
        self.assertIsNone(self.deployment_time(self.old))
        with patch.object(control.time, "gmtime", return_value=time.gmtime(1640995200)):
            self.server.publish(self.old, None)
        self.assertEqual(self.deployment_time(self.old), "2022-01-01T00:00:00Z")
        self.assertEqual(self.server.current(), self.old)
        self.assertIsNone(self.deployment_time(self.new))
        self.probe.side_effect = None
        self.probe.return_value = None
        with patch.object(control.time, "gmtime", return_value=time.gmtime(1640995201)):
            self.latest(self.new)
        self.assertEqual(self.deployment_time(self.new), "2022-01-01T00:00:01Z")
        self.assertIsNone(self.deployment_time(self.old))
        self.assertEqual(control.read(self.earlier), self.old)
        self.running = self.live
        with patch.object(control.time, "gmtime", return_value=time.gmtime(1640995202)):
            self.server.run("restore", self.config, None)
        self.assertEqual(self.deployment_time(self.old), "2022-01-01T00:00:02Z")
        self.assertEqual(control.read(self.earlier), self.new)

    def test_optional_deployment_time_requires_valid_utc_and_matching_release(self):
        self.server.publish(self.old, self.old)
        self.assertIsNone(self.deployment_time(self.old))  # Pre-timestamp installation.
        for invalid in (None, 17, "2025-02-29T00:00:00Z", "2025-01-01T00:00:00+00:00",
                        "2025-01-01T00:00:00Z\r\n"):
            self.write_active(dict(self.old, deployed_at=invalid))
            self.assertIsNone(self.deployment_time(self.old))
            self.assertEqual(self.server.current(), self.old)
        self.write_active(dict(self.old, deployed_at="2024-02-29T00:00:00Z"))
        self.assertIsNone(self.deployment_time(dict(self.old, commit=HEAD)))
        self.assertIsNone(self.deployment_time(dict(self.old, inventory="0" * 64)))
        self.server.active.write_bytes(b"{")
        self.assertIsNone(self.deployment_time(self.old))

    def test_script_reuses_saved_team_without_native_handover(self):
        self.probe.side_effect = None
        self.probe.return_value = None
        result = self.latest(self.new, handover=False)
        self.assertEqual(self.server.acquire.call_args.args[3], self.address)
        self.assertEqual(self.steps, ["verify", "stop", "backup", "start"])
        self.assertEqual(control.read(self.earlier), self.old)
        self.assertEqual((result["address"], result["commit"], result["running"]), ("existing", HEAD, True))
        self.assertFalse(self.latest(self.new, handover=False)["changed"])
        self.assertEqual(self.steps, ["verify", "stop", "backup", "start"])

    def script(self, registry, *options):
        self.mock(control.manager.states, "load_config", return_value=self.config)
        self.mock(control.manager, "read_registry", return_value=registry)
        self.mock(control, "Workflow", return_value=self.server)
        argv = ["operator", "upgrade", "--config", "unused", "--latest-verified", "--existing-only",
                "--summary", *options]
        with patch.object(sys, "argv", argv), patch("sys.stdout", new_callable=io.StringIO) as output:
            code = control.main()
        self.assertNotIn(self.address["host"], output.getvalue())
        return code, output.getvalue()

    def test_script_rechecks_registration_before_selection_even_after_operator_reload(self):
        select = self.mock(self.server, "latest", side_effect=AssertionError("unexpected deployment"))
        idle = {"phase": "idle"}
        for registry, flags, reason in (
            ({"phase": "busy"}, [], "operator_busy"),
            (dict(idle, customization={"pending": {"step": 1}}), [], "program_incomplete"),
            (dict(idle, process={"pid": 123}), [], "native_still_running"),
            (idle, ["--use-existing-address"], "invalid_action"),
        ):
            code, line = self.script(registry, *flags)
            self.assertEqual(code, 1)
            self.assertIn("code=" + reason, line)
        self.write_active({k: v for k, v in self.old.items() if k != "team"})
        self.assertIn("code=workflow_not_shared", self.script(idle)[1])
        self.server.active.unlink()
        self.assertIn("code=workflow_not_shared", self.script(idle, "--prepared-release", HEAD)[1])
        self.write_active(self.old)
        (self.root / "data").rmdir()
        self.assertIn("code=workflow_data_missing", self.script(idle)[1])
        select.assert_not_called()
        self.assertFalse(self.steps)

    def test_script_uses_full_commit_for_pending_and_reports_unchanged_without_restart(self):
        self.probe.side_effect = None
        self.probe.return_value = None
        other = OLDER[:12] + ("b" if OLDER[12] != "b" else "a") * 28
        self.mock(self.server, "latest", side_effect=[
            (None, {"source_commit": OLDER}, OLDER, current) for current in (other, OLDER)])
        self.mock(self.server, "acquire", return_value=self.old)
        self.mock(self.server, "check_snapshot")
        for expected, status in ((2, "pending"), (0, "ok")):
            code, line = self.script({"phase": "idle"})
            self.assertEqual(code, expected, line)
            self.assertIn(f"result={status} edition=71 commit={OLDER[:12]} running=true address=existing", line)
            self.assertIn("changed=false", line)
        self.assertFalse(self.steps)

    def test_unavailable_service_upgrade_preserves_data_and_rollback(self):
        result = self.latest(self.new)
        self.assertEqual(self.steps, ["verify", "stop", "backup", "start"])
        self.assertEqual(self.server.current(), self.new)
        self.assertEqual(control.read(self.earlier), self.old)
        self.assertEqual((result["running"], result["changed"], result["restart"], result["reason"]),
                         (True, True, "graceful", TIMEOUT))
        self.terminate.assert_not_called()

    def test_unavailable_same_release_restarts_without_losing_previous(self):
        self.write_active(dict(self.old, deployed_at="2024-02-29T00:00:00Z"))
        self.probe.side_effect = lambda r, *a: REFUSED if r is self.running else None
        self.assertTrue(self.latest(self.old)["changed"])
        self.assertEqual(self.deployment_time(self.old), "2024-02-29T00:00:00Z")
        self.assertEqual(self.steps, ["verify", "stop", "backup", "start"])
        self.assertEqual(control.read(self.earlier), {"sentinel": True})
        self.assertIsNone(self.server.run("status", self.config, None).get("restart"))

    def test_short_delay_needs_no_restart(self):
        self.probe.side_effect = [TIMEOUT, REFUSED, None, None]
        self.assertFalse(self.latest(self.old)["changed"])
        self.assertEqual([c.args[1] for c in self.probe.call_args_list[:3]], [2, 4, 8])
        self.assertFalse(self.steps)
        self.owner.assert_not_called()

    def test_old_service_recovers_during_verification(self):
        self.probe.side_effect = [TIMEOUT] * 3 + [None, None]
        self.assertFalse(self.latest(self.old)["changed"])
        self.assertEqual(self.steps, ["verify"])
        self.stop.assert_not_called()

    def test_status_start_restore_and_manual_target_cannot_stop_an_unresponsive_app(self):
        control.manager.write_json(self.earlier, self.new)
        for action in ("status", "start", "restore"):
            with self.subTest(action=action), self.assertRaisesRegex(Error, TIMEOUT):
                self.server.run(action, self.config, None)
        with self.assertRaisesRegex(Error, TIMEOUT):
            self.server.apply(self.new)
        self.owner.assert_not_called()
        self.stop.assert_not_called()
        self.terminate.assert_not_called()

    def test_no_automatic_recovery_for_missing_or_mismatched_receipts(self):
        for receipt, code in [(None, "active_missing"), (self.new, "commit_mismatch"),
                              ({k:v for k,v in self.old.items() if k!="team"}, "address_mismatch")]:
            if receipt is None:
                self.server.active.unlink()
            else:
                self.write_active(receipt)
            with self.assertRaisesRegex(Error, code):
                self.server.apply(self.new, auto_recover=True)
        self.probe.assert_not_called()
        self.stop.assert_not_called()
        self.assertFalse(self.steps)

    def test_no_automatic_recovery_across_addresses(self):
        with self.assertRaisesRegex(Error, TIMEOUT):
            self.server.apply({k:v for k,v in self.new.items() if k!="team"}, auto_recover=True)
        self.stop.assert_not_called()

    def test_conflicting_response_while_waiting_blocks_shutdown(self):
        for delay in (0, 1, 3):
            self.probe.side_effect = [TIMEOUT] * delay + ["workflow_instance_mismatch"]
            with self.assertRaisesRegex(Error, "instance_mismatch"):
                self.server.apply(self.new, auto_recover=True)
        self.stop.assert_not_called()
        self.start.assert_not_called()

    def test_changed_listener_or_process_during_verification_blocks_shutdown(self):
        self.owner.side_effect = [self.selected, {"target": {"pid": 456}}]
        with self.assertRaisesRegex(Error, "process_changed"):
            self.server.apply(self.new, auto_recover=True)
        self.owner.side_effect = None
        self.execute.side_effect = lambda *a: setattr(self, "live", dict(self.running, instance="a" * 32))
        with self.assertRaisesRegex(Error, "process_changed"):
            self.server.apply(self.new, auto_recover=True)
        self.stop.assert_not_called()
        self.terminate.assert_not_called()

    def test_storage_and_installed_release_are_checked_before_stop(self):
        self.execute.side_effect = Error("workflow_verify_failed")
        with self.assertRaisesRegex(Error, "verify_failed"):
            self.server.apply(self.new, auto_recover=True)
        self.execute.side_effect = None
        (self.server.release(self.old) / "launch.py").write_bytes(b"tampered")
        with self.assertRaises(control.archive.InvalidRelease):
            self.server.apply(self.new, auto_recover=True)
        self.stop.assert_not_called()

    def test_failed_backup_or_new_start_returns_to_old_release(self):
        self.write_active(dict(self.old, deployed_at="2024-02-29T00:00:00Z"))
        for operation in ("backup", "start"):
            with self.subTest(operation=operation):
                self.live = self.running
                self.start.reset_mock()
                self.execute.side_effect = lambda receipt, action, *args: None
                if operation == "backup":
                    self.execute.side_effect = [None, Error("workflow_backup_failed")]
                else:
                    self.start.side_effect = [Error("workflow_start_failed"), None]
                with self.assertRaisesRegex(Error, operation+"_failed"):
                    self.server.apply(self.new, auto_recover=True)
                self.start.assert_called_with(self.old)
                self.assertEqual(self.server.current(), self.old)
                self.assertEqual(self.server.recovery, "workflow")
                self.assertEqual(self.deployment_time(self.old), "2024-02-29T00:00:00Z")
                self.assertEqual(control.read(self.earlier), {"sentinel": True})

    def test_status_summary_redacts_addresses_and_distinguishes_cause(self):
        self.mock(control.manager.states, "load_config", return_value=self.config)
        self.mock(control.manager, "read_registry", return_value={"phase": "idle"})
        self.mock(control, "Workflow", return_value=self.server)
        self.mock(sys, "argv", new=["operator","status","--config","unused","--summary"])
        with patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(control.main(), 1)
        self.assertEqual(output.getvalue().strip(), "EES result=failed edition=71 stage=workflow_health code="+TIMEOUT)
        self.assertFalse(self.steps)


class StopTests(unittest.TestCase):
    """Temporary child, port and app root only. No live registry or company data."""
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(prefix="ees test "))).resolve()
        self.config = dict(source_python=sys.executable, state_root=str(self.root))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.server = control.Workflow(self.root, sys.executable, 2, port, config=self.config)
        (self.root / "data").mkdir()
        self.record = dict(port=port, instance="c"*32, commit=OLDER,
                           owner=dict(pid=131, created_at="321", executable=sys.executable))
        self.new = self.server.prepare(outer(), HEAD)
        self.enterContext(control.manager.locked(self.config, track_owner=True))
        self.marker = self.root / ("stop-" + self.record["instance"])

    def child(self, hung):
        program = b"""import pathlib,sys,time
root=pathlib.Path(sys.argv[sys.argv.index('--root')+1])
stop=root / ('stop-' + sys.argv[sys.argv.index('--instance')+1])
(root/'ready').touch()
"""
        program += (b"time.sleep(90)" if hung else b"while not stop.is_file(): time.sleep(.02)")
        old = self.server.prepare(outer(OLDER, commit=OLDER, launch=program), OLDER)
        control.manager.write_json(self.server.active, old)
        command = self.server.serve_command(old, self.record["instance"])
        child = subprocess.Popen(command, cwd=self.root, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 creationflags=control.LAUNCH_FLAGS)

        def cleanup():
            if child.poll() is None:
                child.terminate()
            child.wait(timeout=10)

        self.addCleanup(cleanup)
        deadline = time.monotonic()+10
        while not (self.root/"ready").exists() and child.poll() is None and time.monotonic()<deadline:
            time.sleep(.02)
        self.assertTrue((self.root/"ready").exists())
        self.record["owner"] = control.manager.processes._identity(child.pid)
        control.manager.write_json(self.server.process, self.record)
        return child, old

    def replace(self):
        with patch.object(health, "probe", return_value=REFUSED), \
                patch.object(self.server, "execute") as execute, patch.object(self.server, "start") as start:
            self.assertTrue(self.server.apply(self.new, auto_recover=True))
        self.assertEqual([c.args[1] for c in execute.call_args_list], ["verify", "backup"])
        start.assert_called_once_with(self.new)
        self.assertEqual(self.server.current(), self.new)
        self.assertFalse(self.marker.exists())

    def test_lost_listener_cooperates_with_stop_marker(self):
        child, old = self.child(hung=False)
        with patch.object(health.targets, "terminate_server_target") as force:
            self.replace()
        self.assertEqual(self.server.restart, "graceful")
        self.assertEqual(control.read(self.root/"previous.json"), old)
        self.assertEqual(child.wait(timeout=10), 0)
        force.assert_not_called()

    def test_marker_cannot_follow_another_instance(self):
        with patch.object(self.server, "inspect", return_value=dict(self.record, instance="a"*32)), \
                self.assertRaisesRegex(Error, "process_changed"):
            self.server.stop(expected=self.record)
        self.assertEqual(list(self.root.glob("stop-*")), [])

    def test_ordinary_stop_never_escalates(self):
        with patch.object(self.server, "inspect", return_value=self.record), \
                patch.object(control, "identity", return_value=True), \
                patch.object(time, "monotonic", side_effect=[0, 3]), \
                patch.object(self.server, "stop_unresponsive") as force, self.assertRaisesRegex(Error, "stop_timeout"):
            self.server.stop()
        force.assert_not_called()

    def test_hard_stop_rechecks_command_health_lock_and_original_target(self):
        old = self.server.prepare(outer(OLDER, commit=OLDER), OLDER)
        control.manager.write_json(self.server.active, old)
        chosen = dict(target=self.record["owner"], parent=None)
        lock_owner = control.manager.processes._identity(os.getpid())
        with patch.object(self.server, "inspect", return_value=self.record), \
                patch.object(control.manager.processes, "_identity", return_value=lock_owner) as identify, \
                patch.object(control, "os", wraps=os) as platform, \
                patch.object(health, "check", return_value=TIMEOUT) as check, \
                patch.object(health, "probe", return_value=TIMEOUT) as probe, \
                patch.object(health, "verify_command") as verify, \
                patch.object(health, "owner", return_value=chosen) as owner, \
                patch.object(health.targets, "terminate_server_target", return_value=True) as terminate:
            platform.name = "nt"
            do_stop = lambda: self.server.stop_unresponsive(old, self.record, chosen)
            check.return_value = None
            with self.assertRaisesRegex(Error, "stop_timeout"):
                do_stop()
            check.return_value = TIMEOUT
            verify.side_effect = Error("workflow_command_unverified")
            with self.assertRaisesRegex(Error, "command_unverified"):
                do_stop()
            verify.side_effect = None
            for response in (None, "workflow_instance_mismatch"):
                probe.return_value = response
                with self.assertRaisesRegex(Error, response or "stop_timeout"):
                    do_stop()
            probe.return_value = TIMEOUT
            owner.return_value = dict(target={"pid": 678}, parent=None)
            with self.assertRaisesRegex(Error, "process_changed"):
                do_stop()
            owner.return_value = chosen
            identify.return_value = {}
            with self.assertRaisesRegex(Error, "lock_changed"):
                do_stop()
            identify.return_value = lock_owner
            terminate.assert_not_called()
            do_stop()
            self.assertEqual(self.server.restart, "terminated")
            terminate.assert_called_once_with(dict(self.record["owner"], group_id=131), sys.executable, expected=chosen)

    @unittest.skipUnless(os.name == "nt", "Windows registered-process and command-line checks")
    def test_windows_stuck_child_verified_before_single_termination(self):
        child, old = self.child(hung=True)
        wrong = self.server.serve_command(old, "f"*32)
        with self.assertRaisesRegex(Error, "command_unverified"):
            health.verify_command(child.pid, wrong)
        self.assertIsNone(child.poll())
        self.replace()
        self.assertEqual(self.server.restart, "terminated")
        self.assertIsNotNone(child.poll())

    @unittest.skipUnless(os.name == "nt", "Windows hidden-console venv launcher")
    def test_windows_hidden_venv_terminates_only_the_runtime(self):
        env = self.root / "venv"
        subprocess.run([sys.executable, "-m", "venv", "--without-pip", str(env)], check=True, timeout=30)
        self.server.python = self.config["source_python"] = str(env / "Scripts" / "python.exe")
        child, _ = self.child(hung=True)
        selected = health.owner(self.record, self.server.python)
        self.assertEqual(selected["parent"]["pid"], child.pid)
        self.assertNotEqual(selected["target"]["pid"], child.pid)
        processes = health.targets.processes
        with patch.object(processes, "terminate_registered_process",
                          wraps=processes.terminate_registered_process) as terminate:
            self.replace()
        self.assertEqual(self.server.restart, "terminated")
        self.assertEqual(terminate.call_count, 1)
        self.assertEqual(terminate.call_args.args[0], selected["target"])
        self.assertIsNotNone(child.poll())

    @unittest.skipUnless(os.name == "nt", "Windows TCP ownership table")
    def test_foreign_silent_listener_receives_no_shutdown(self):
        child, _ = self.child(hung=False)
        with socket.socket() as foreign:
            foreign.bind(("127.0.0.1", self.server.port))
            foreign.listen()
            self.assertEqual(health._windows_listeners("127.0.0.1", self.server.port), {os.getpid()})
            with patch.object(health, "probe", return_value=TIMEOUT), self.assertRaisesRegex(Error, "listener_mismatch"):
                self.server.apply(self.new, auto_recover=True)
            self.assertFalse(self.marker.exists())
            self.assertIsNone(child.poll())
        self.server.stop()
        self.assertEqual(child.wait(timeout=10), 0)
