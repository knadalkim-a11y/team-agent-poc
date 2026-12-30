"""Operate Workflow 71 separately or hand over the existing managed PC listener."""

import argparse
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from zipfile import BadZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ees_workflow_git as upgrade
import ees_workflow_archive as archive
import ees_workflow_health as health
import ees_workflow_recovery as recovery

# Import the shared validator without putting standalone/tests ahead of the root test suite.
sys.path.insert(0, str(upgrade.ROOT))
from standalone.ees.lan import is_rfc1918, team_origin

manager = upgrade.manager
downloads = upgrade.downloads
Error = upgrade.UpgradeError
PORT = 8071
LAUNCH_FLAGS = (subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP) if os.name == "nt" else 0


class ReloadOperator(Exception):
    """The verified update changed the checkout. Leave the lock before reloading Python."""


def read(path):
    manager.states._regular(path)
    value = json.loads(path.read_bytes())
    if not isinstance(value, dict):
        raise Error("workflow_state_invalid")
    return value


def read_release(path):
    # Activation time describes this installation, never the identity of a release.
    receipt = read(path)
    receipt.pop("deployed_at", None)
    return receipt


def check_team(address, config):
    """Validate saved and newly selected endpoints against the signed operator config."""
    if not isinstance(address, dict):
        raise Error("workflow_address_invalid")
    registered = address.get("registered") is True
    fields = {"host", "port", "registered"} if registered else {"host", "port"}
    if set(address) != fields:
        raise Error("workflow_address_invalid")
    if not config or address["port"] != config["port"]:
        raise Error("workflow_address_changed")
    # A wildcard may only select an RFC1918 interface. The opt-in is never a
    # way to supply a different IP from the one in the protected registration.
    if registered:
        if config["host"] == "0.0.0.0" or config["host"] != address["host"]:
            raise Error("workflow_registered_address_mismatch")
    elif config["host"] not in (address["host"], "0.0.0.0"):
        raise Error("workflow_address_changed")
    try:
        return team_origin(**address)
    except ValueError:
        code = "workflow_registered_ipv4_invalid" if registered else "workflow_private_ipv4_required"
        raise Error(code) from None


def local_interface(host):
    # Check the NIC, not DNS or a route to an outside service. No listening socket.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.bind((host, 0))
    except OSError:
        raise Error("workflow_ip_not_on_pc") from None


def team_address(config, saved=None, *, trust_registered=False):
    host, port = config["host"], config["port"]
    if host == "0.0.0.0":
        if saved:
            check_team(saved, config)
            try:
                local_interface(saved["host"])
                return saved
            except Error:
                pass  # An old DHCP lease is gone. Only an explicit upgrade may choose a new one.
        value = input(f"기존 사내 접속 주소의 PC IPv4를 입력하세요 (등록된 포트 {port})  ").strip()
        host, colon, suffix = value.removeprefix("http://").removesuffix("/").partition(":")
        if colon and suffix != str(port):
            raise Error("workflow_address_changed")
    address = {"host": host, "port": port}
    if config["host"] != "0.0.0.0" and not is_rfc1918(host):
        address["registered"] = True
    check_team(address, config)
    if address.get("registered") and address != saved and not trust_registered:
        raise Error("workflow_registered_trust_required")
    local_interface(host)
    return address


def identity(record):
    owner = record.get("owner")
    if not manager.lock_owner(owner) or not re.fullmatch("[a-f0-9]{32}", record.get("instance", "")):
        raise Error("workflow_process_invalid")
    return manager.processes._identity(owner["pid"]) == owner


class Workflow:
    def __init__(self, root, python, timeout=120, port=PORT, *, config=None):
        self.config = config
        self.recovery = None
        self.native_exit = None
        self.launch_instance = None
        self.confirmed = None
        self.restart = None
        self.issue = None
        self.root = manager.states._safe(root, exists=False)
        self.python, self.timeout, self.port = python, timeout, port
        self.active = self.root / "active.json"
        self.process = self.root / "process.json"
        self.stage = "preflight"

    def current(self):
        if not os.path.lexists(self.active):
            return None
        receipt = read_release(self.active)
        self.release(receipt)
        if "team" in receipt:
            check_team(receipt["team"], self.config)
        return receipt

    def release(self, receipt):
        commit, digest = receipt["commit"], receipt["inventory"]
        if not archive.SHA.fullmatch(commit) or not re.fullmatch("[0-9a-f]{64}", digest):
            raise Error("workflow_state_invalid")
        return manager.states._safe(self.root / ("r-" + commit[:12] + "-" + digest[:12]), exists=False)

    def inspect(self):
        if not os.path.lexists(self.process):
            return None
        record = read(self.process)
        port = self.port
        if "team" in record:
            check_team(record["team"], self.config)
            port = record["team"]["port"]
        if record["port"] != port or not archive.SHA.fullmatch(record["commit"]):
            raise Error("workflow_process_invalid")
        if identity(record):
            return record
        return None

    def prepare(self, outer, commit):
        self.stage = "verify_artifact"
        with tempfile.TemporaryDirectory(dir=self.root, prefix="wf-stage-") as folder:
            stage = Path(folder) / "release"
            stage.mkdir()
            receipt = {"commit": commit, "inventory": archive.unpack(outer, stage, commit)}
            release = self.release(receipt)
            if not os.path.lexists(release):
                stage.rename(release)
            archive.verify(release, commit, receipt["inventory"])
            return receipt

    def command(self, receipt, operation, *params):
        return [str(self.python), "-I", "-B", "-S", "-X", "utf8", str(self.release(receipt) / "launch.py"),
                operation, "--root", str(self.root), *params]

    @staticmethod
    def environment():
        # Do not reuse Native settings, API registries or Python import paths.
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith(
            ("EES_", "PYTHON", "UVICORN_", "WEBUI_", "DATABASE_", "GITHUB_", "GH_"))}
        if os.getenv("EES_WORKFLOW_API_SERVICES"):
            env["EES_WORK_API_SERVICES"] = os.environ["EES_WORKFLOW_API_SERVICES"]
        return env

    def execute(self, receipt, action, *params, test_input=None):
        self.stage = "workflow_" + action
        code = subprocess.run(self.command(receipt, action, *params), input=test_input,
                              cwd=self.root, env=self.environment()).returncode
        if code:
            raise Error(self.stage + "_failed")

    def ensure_current(self, previous, running):
        if self.current() != previous or self.inspect() != running:
            raise Error("workflow_process_changed")

    def stop_unresponsive(self, previous, running, selected):
        """Last resort for a silent Windows Workflow, never for a Native handover or plain Stop."""
        if not selected or os.name != "nt":
            raise Error("workflow_stop_timeout")
        self.stage = "workflow_stop_unresponsive"
        self.ensure_current(previous, running)
        if not health.check(previous, running):
            raise Error("workflow_stop_timeout")
        owner = running["owner"]
        # A slow graceful shutdown can finish while the last probes are outstanding.
        if (manager.processes._identity(owner["pid"]) is None
                and manager.processes._identity(selected["target"]["pid"]) is None
                and read(self.process) == running and self.current() == previous):
            return
        health.verify_command(owner["pid"], self.serve_command(previous, running["instance"]))
        archive.verify(self.release(previous), previous["commit"], previous["inventory"])
        local_interface(health.host(running))
        # Command-line and disk checks can take seconds. Never escalate a
        # recovered service or a conflicting reply observed in that interval.
        issue = health.probe(running)
        if issue not in health.SILENT:
            raise Error(issue or "workflow_stop_timeout")
        if health.owner(running, self.python) != selected:
            raise Error("workflow_process_changed")
        self.ensure_current(previous, running)
        lock = Path(self.config["state_root"]) / "deployment.lock"
        if read(lock) != manager.processes._identity(os.getpid()):
            raise Error("workflow_lock_changed")
        if not health.targets.terminate_server_target(dict(owner, group_id=owner["pid"]), self.python,
                                                      expected=selected):
            raise Error("workflow_process_changed")
        self.restart = "terminated"

    def stop(self, *, expected=None, repair=None):
        self.stage = "workflow_stop"
        instance = self.inspect()
        if expected is not None and instance != expected:
            raise Error("workflow_process_changed")
        if not instance:
            return
        # The verified instance checks this private marker in its own event loop.
        stop = self.root / ("stop-" + instance["instance"])
        created = not os.path.lexists(stop)
        if created:
            stop.touch(exist_ok=False)
        try:
            deadline = time.monotonic() + self.timeout
            while identity(instance):
                if time.monotonic() >= deadline:
                    if repair is None:
                        raise Error("workflow_stop_timeout")
                    self.stop_unresponsive(repair[0], instance, repair[1])
                    break
                time.sleep(.2)
        except BaseException:
            if created and repair is not None:
                stop.unlink(missing_ok=True)
            raise
        stop.unlink(missing_ok=True)
        if repair is not None:
            self.restart = self.restart or "graceful"

    def serve_command(self, receipt, instance):
        team = receipt.get("team")
        if team:
            check_team(team, self.config)
        port = team["port"] if team else self.port
        params = ["--instance", instance, "--port", str(port)]
        if team:
            params.extend(["--registered-ip" if team.get("registered") else "--team-ip", team["host"]])
        return self.command(receipt, "serve", *params)

    def start(self, receipt):
        self.stage = "workflow_start"
        instance = self.launch_instance = secrets.token_hex(16)
        team = receipt.get("team")
        port = team["port"] if team else self.port
        process = subprocess.Popen(
            self.serve_command(receipt, instance),
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            cwd=self.root, env=self.environment(), creationflags=LAUNCH_FLAGS, start_new_session=os.name != "nt",
        )
        try:
            owner = manager.processes._identity(process.pid)
            if not manager.lock_owner(owner):
                raise Error("workflow_start_failed")
            record = dict(instance=instance, owner=owner, commit=receipt["commit"], port=port)
            if team:
                record["team"] = team
            manager.write_json(self.process, record)
            deadline = time.monotonic() + self.timeout
            while process.poll() is None:
                if identity(record) and not health.probe(record):
                    if self.inspect() != record:
                        raise Error("workflow_process_changed")
                    self.confirmed = record
                    return
                if time.monotonic() >= deadline:
                    raise Error("workflow_start_timeout")
                time.sleep(.25)
            raise Error("workflow_start_failed")
        except BaseException:
            marker = self.root / ("stop-" + instance)
            marker.touch(exist_ok=True)
            try:
                process.wait(timeout=self.timeout)
            except subprocess.TimeoutExpired:
                raise Error("workflow_stop_timeout") from None
            marker.unlink(missing_ok=True)
            raise

    def native_inputs(self):
        config = self.config
        if config.get("schema_version") == 2:
            raise Error("native_not_registered")
        registry = manager.read_registry(config)
        manager.require_idle(registry)
        if (registry.get("pending") or registry.get("launch_uncertain")
                or registry.get("customization", {}).get("pending")):
            raise Error("operation_incomplete")
        env = manager.states.runtime_environment(config)
        manager.selected_program(config, registry)
        manager.selected_environment(config, registry["current"], env)
        return registry, env

    def native_state(self):
        """Normal handover and restore always require a live, healthy registered server."""
        registry, env = self.native_inputs()
        if registry.get("process"):
            self.verify_native(registry["process"])
        return registry, env

    def verify_native(self, proc):
        if not proc:
            raise Error("workflow_registered_listener_required")
        if (proc.get("host"), proc.get("port")) != (self.config["host"], self.config["port"]):
            raise Error("native_address_mismatch")
        if not manager.processes.verify_identity(proc):
            raise Error("native_process_mismatch")
        try:
            manager.processes.wait_healthy(proc, timeout=min(self.timeout, 8))
        except manager.processes.ProcessError:
            raise Error("native_health_unverified") from None

    def serve_native(self, registry, env):
        manager.require_stopped(self.config, registry)
        manager.start_selected(self.config, registry["current"], env, registry,
                               health_timeout=self.timeout)

    def stop_native(self, registry, first_team):
        self.stage = "native_stop"
        try:
            manager.stop_registered(self.config, registry, upgrading=True)
        except manager.processes.ProcessError as error:
            if error.reason == "stop_timeout" and first_team:
                recovery.remember_timeout(self, registry, first_team)
            raise
        manager.require_stopped(self.config, registry)
        self.stage = "native_backup"
        registry["last_backup"] = manager.states.backup_state(self.config)
        manager.record(self.config, registry, "data_backup_verified")

    def backup_workflow(self, previous):
        archive.verify(self.release(previous), previous["commit"], previous["inventory"])
        self.execute(previous, "backup", "--out", str(self.root / ("backup-" + secrets.token_hex(8))))

    def recover(self, previous, running, native):
        """Restore only verified services which this controller stopped."""
        stage = self.stage
        try:
            active_process = self.inspect()
            if active_process and active_process != running:
                if not self.launch_instance or active_process.get("instance") != self.launch_instance:
                    raise Error("workflow_process_mismatch")
                self.stop(expected=active_process)
            if native:
                registry, env = native
                if not registry.get("process"):
                    self.serve_native(registry, env)
                    self.recovery = "native"
            if running and not self.inspect():
                self.start(previous)
                self.recovery = "both" if self.recovery == "native" else "workflow"
        except Exception as exc:
            self.recovery = "check_required"
            raise Error("workflow_recovery_required") from exc
        finally:
            self.stage = stage

    def _write_active(self, target):
        active = dict(target, deployed_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
        try:
            manager.write_json(self.active, active)
        except PermissionError as exc:
            # Windows may temporarily deny replacement while a health probe reads active.json.
            if getattr(exc, "winerror", None) not in {5, 32, 33}:
                raise
            time.sleep(.05)
            manager.write_json(self.active, active)

    def publish(self, target, previous):
        # A failed launch must not replace the operator's last working rollback point.
        self.stage = "workflow_activate"
        if previous == target:
            return  # Restart or repair of the same installation, including pre-timestamp releases.
        if not previous:
            self._write_active(target)
            return
        prior = self.root / "previous.json"
        saved = read(prior) if os.path.lexists(prior) else None
        manager.write_json(prior, previous)
        try:
            self._write_active(target)
        except BaseException:
            if saved is None:
                prior.unlink(missing_ok=True)
            else:
                manager.write_json(prior, saved)
            raise

    def apply(self, target, *, test_input=None, handover=False, trust_registered=False, auto_recover=False):
        previous = self.current()
        data = manager.states._safe(self.root / "data", exists=False)
        self.stage = "verify_release"
        archive.verify(self.release(target), target["commit"], target["inventory"])
        if previous is not None and not data.is_dir():
            raise Error("workflow_data_missing")
        running = self.inspect()
        repair = None
        if running:
            self.stage = "workflow_health"
            if running.get("team"):
                local_interface(health.host(running))
            self.issue = health.check(previous, running)
            if self.issue:
                if not auto_recover or target.get("team") != previous.get("team"):
                    raise Error(self.issue)
                repair = (previous, health.owner(running, self.python))
            elif target == previous:
                self.confirmed = running
                return False

        team = target.get("team")
        native = None
        if team:
            self.stage = "workflow_address"
            check_team(team, self.config)
            local_interface(team["host"])
            first_registered = team.get("registered") and team != (previous or {}).get("team")
            if first_registered and not (handover and trust_registered):
                raise Error("workflow_registered_trust_required")
            # A stopped 71 server does not need a working copy of the previous product.
            # An explicit first handover still verifies that product before stopping it.
            independent = self.config.get("schema_version") == 2
            if not running and (independent or (previous and team == previous.get("team") and not handover)):
                registry = manager.read_registry(self.config)
                manager.require_idle(registry)
                if (registry.get("process") or registry.get("pending") or registry.get("launch_uncertain")
                        or registry.get("customization", {}).get("pending")):
                    raise Error("operation_incomplete")
                manager.require_free_port(self.config)
            elif not running or running.get("team") != team:
                self.stage = "native_preflight"
                registry, env = self.native_state()
                if first_registered and not registry.get("process"):
                    raise Error("workflow_registered_listener_required")
                if registry.get("process"):
                    if not handover:
                        raise Error("native_still_running")
                    native = (registry, env)
                elif not running or not running.get("team"):
                    manager.require_stopped(self.config, registry)
        elif previous and previous.get("team"):
            raise Error("workflow_restore_address_changed")
        elif not running:
            self.stage = "workflow_port"
            with socket.socket() as sock:
                if os.name == "nt":
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                else:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                sock.bind(("127.0.0.1", self.port))

        # Download, inventory, local IP and interactive admin setup all finish
        # before the existing PC service is interrupted.
        if not data.exists():
            self.execute(target, "init", *(["--test-stdin"] if test_input else []), test_input=test_input)
        self.execute(target, "verify")
        if previous and previous != target:
            archive.verify(self.release(previous), previous["commit"], previous["inventory"])
        if running:
            self.ensure_current(previous, running)
            if repair:
                self.stage = "workflow_health"
                # A slow request may have finished during verification. Do not restart
                # a healthy identical release or escalate a normal shutdown.
                issue = health.probe(running)
                if issue and issue not in health.SILENT:
                    raise Error(issue)
                if not issue:
                    self.issue = repair = None
                    if previous == target:
                        self.confirmed = running
                        return False
                elif health.owner(running, self.python) != repair[1]:
                    raise Error("workflow_process_changed")
                self.ensure_current(previous, running)
        self.launch_instance = None
        if running:
            self.stop(expected=running, repair=repair)
        try:
            if previous and (previous != target or repair):
                self.backup_workflow(previous)
            if native:
                if team.get("registered"):
                    # Administrator setup and backups can take time. Confirm again
                    # before interrupting the existing service.
                    self.stage = "native_preflight"
                    local_interface(team["host"])
                    self.verify_native(native[0].get("process"))
                self.stop_native(native[0], None if previous else team)
            if team:
                self.stage = "workflow_port"
                manager.require_free_port(team)
            self.start(target)
            self.publish(target, previous)
        except BaseException:
            self.recover(previous, running, native)
            raise
        return True

    def return_native(self):
        """The independent database stays intact. No data or code is copied back."""
        self.stage = "native_preflight"
        previous = self.current()
        if not previous or not previous.get("team"):
            raise Error("workflow_not_shared")
        registry, env = self.native_state()
        running = self.inspect()
        if running and (running.get("team") != previous["team"] or running["commit"] != previous["commit"]):
            raise Error("workflow_process_mismatch")
        if registry.get("process"):
            if running:
                raise Error("native_still_running")
            return
        if running:
            archive.verify(self.release(previous), previous["commit"], previous["inventory"])
            self.stop(expected=running)
        try:
            self.backup_workflow(previous)
            self.stage = "native_start"
            self.serve_native(registry, env)
        except BaseException:
            # An uncertain or unhealthy launch may already own the port.
            if running and not registry.get("process") and not registry.get("launch_uncertain"):
                self.recover(previous, running, None)
            raise

    def acquire(self, client, artifact, commit, selected, current, *, reuse):
        # An unchanged installation can reuse the identical Actions
        # artifact. apply() still validates every installed file and process.
        digest = artifact.get("digest")
        if (reuse and current and current["commit"] == commit and current.get("team") == selected
                and digest and digest == current.get("artifact_digest")):
            return current
        self.stage = "download"
        self.root.mkdir(mode=0o700, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.root, prefix="wf-download-") as temp:
            outer = Path(temp) / "artifact.zip"
            client.download_workflow(artifact, outer)
            receipt = self.prepare(outer, commit)
        if selected:
            receipt["team"] = selected
        # Keep an identical legacy receipt to avoid restarting only to add metadata.
        if current and receipt == {k: v for k, v in current.items() if k != "artifact_digest"}:
            return current
        if reuse and digest:
            receipt["artifact_digest"] = digest
        return receipt

    def latest(self, prepared=None):
        """Resolve a release under the operator lock, before changing any running service."""
        self.stage = "check_main"
        before = upgrade.checkout()
        if prepared is None:
            self.stage = "git_fetch"
            upgrade.git("fetch", "origin", "main")
        elif before != prepared:
            raise Error("checkout_changed")
        main = upgrade.git("rev-parse", "origin/main")[1]
        if not archive.SHA.fullmatch(main):
            raise Error("checkout_changed")
        # The first-parent line is the sequence of published main revisions.
        # A rerun of an older SHA must not outrank a more recent release.
        history = upgrade.git("rev-list", "--first-parent", main)[1].splitlines()
        if before not in history:
            raise Error("local_main_ahead_or_diverged")
        self.stage = "workflow_select"
        if not (Path(self.config["state_root"]) / "github-update.dpapi").is_file():
            raise Error("credentials_missing")
        client = upgrade.github_client(self.config)
        # After a fast-forward the replacement process verifies the chosen
        # release again. An intervening build cannot switch or restart this request.
        artifact = downloads.latest_workflow(client, [prepared] if prepared else history)
        target = artifact["source_commit"]
        installed = (self.current() or {}).get("commit")
        if installed and (installed not in history or history.index(installed) < history.index(target)):
            raise Error("workflow_downgrade_blocked")
        self.stage = "wrapper_update"
        self.check_snapshot(before, main)
        if history.index(target) < history.index(before):
            upgrade.git("merge", "--ff-only", "--no-overwrite-ignore", target)
            upgrade.checkout(target)
            raise ReloadOperator(target)
        # A previous manual Update can already have advanced past the last
        # release. Never reset the operator or mix incompatible control code.
        if target != before and upgrade.git(
            "diff", "--quiet", target, before, "--", "scripts/ees_deploy*.py", "scripts/ees_workflow*.py",
            "scripts/ees_upgrade.py", "scripts/ees_update_download.py", "scripts/manage-ees.ps1",
            "scripts/manage_ees.py", "scripts/ees_webui_customization.py", "scripts/connect-ees-api.ps1",
            "scripts/allow-ees-api.ps1", "scripts/ees_allow_api.py", "standalone/ees/storage.py",
            "standalone/ees/route_grants.py", "standalone/ees/lan.py", "standalone/ees/__init__.py",
            "deploy.ps1", ".github/workflows/ees-delivery.yml", ".github/workflows/ees-workflow-zip.yml",
            optional=True,
        )[0]:
            raise Error("workflow_operator_unverified")
        return client, artifact, before, main

    @staticmethod
    def check_snapshot(wrapper, main):
        upgrade.checkout(wrapper)
        if upgrade.git("rev-parse", "origin/main")[1] != main:
            raise Error("checkout_changed")

    def run(self, action, config, commit, *, handover=False, trust_registered=False, recover_stop=False,
            latest_verified=False, prepared=None):
        if ((trust_registered and not (handover and action == "upgrade"))
                or (recover_stop and not trust_registered)
                or (latest_verified and (action != "upgrade" or commit is not None))
                or (prepared is not None and not latest_verified)):
            raise Error("invalid_action")
        self.config = config
        self.restart = self.issue = self.confirmed = None
        selection = {}
        if action == "return-native":
            self.return_native()
            return {"running": True, "edition": "native", "commit": manager.program_result(
                    manager.read_registry(config))["source_commit"], "address": "existing"}
        if action == "stop":
            self.stop()
        elif action == "start":
            current = self.current()
            if not current:
                raise Error("workflow_not_installed")
            self.apply(current)
        elif action == "restore":
            previous = read_release(self.root / "previous.json")
            if previous.get("team") != (self.current() or {}).get("team"):
                raise Error("workflow_restore_address_changed")
            self.apply(previous)
        elif action == "upgrade":
            self.stage = "check_main"
            if latest_verified:
                client, artifact, wrapper, main = self.latest(prepared)
                commit = artifact["source_commit"]
                selection = {"main": main}
            else:
                wrapper = main = commit
                self.check_snapshot(wrapper, main)
            self.stage = "workflow_address"
            current = self.current()
            saved = (current or {}).get("team")
            if recover_stop and config["host"] == "0.0.0.0":
                raise Error("native_recovery_fixed_address_required")
            selected = team_address(config, saved, trust_registered=trust_registered) if handover else saved
            if recover_stop:
                interrupted = recovery.preflight(self, selected)
            elif (config.get("schema_version") != 2 and selected
                  and selected.get("registered") and selected != saved):
                self.stage = "native_preflight"
                self.verify_native(manager.read_registry(config).get("process"))
            self.stage = "workflow_select"
            if not latest_verified:
                if not (Path(config["state_root"]) / "github-update.dpapi").is_file():
                    raise Error("credentials_missing")
                client = upgrade.github_client(config)
                artifact = downloads.select_workflow(client, commit)
            receipt = self.acquire(client, artifact, commit, selected, current,
                                   reuse=latest_verified and not recover_stop)
            self.stage = "check_main"
            self.check_snapshot(wrapper, main)
            if recover_stop:
                recovery.resume(self, receipt, interrupted)
            else:
                changed = self.apply(receipt, handover=handover, trust_registered=trust_registered,
                                     auto_recover=latest_verified)
                if latest_verified:
                    selection["changed"] = changed
                if self.restart:
                    selection.update(restart=self.restart, reason=self.issue)
        active = self.current() or {}
        process = self.inspect()
        if self.confirmed is not None:
            # start() verified this exact process inside the rollback boundary.
            # Do not introduce another independent network failure after publication.
            if self.confirmed != process:
                raise Error("workflow_process_changed")
            health.match(active, process)
        elif process:
            self.stage = "workflow_health"
            if process.get("team"):
                local_interface(health.host(process))
            issue = health.check(active, process)
            if issue:
                raise Error(issue)
        if action not in ("status", "stop") and not process:
            raise Error("workflow_not_running")
        if active.get("team"):
            url = check_team(active["team"], config) + "/"
        else:
            url = f"http://127.0.0.1:{self.port}/"
        return {"running": bool(process), "commit": active.get("commit"), "edition": 71,
                "address": "existing" if active.get("team") else "local", "url": url, **selection}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host")
    parser.add_argument("--port", type=int)
    parser.add_argument("action", choices=("operator-status", "init", "upgrade", "start", "status", "stop", "restore", "return-native"))
    parser.add_argument("--use-existing-address", action="store_true")
    parser.add_argument("--trust-registered-intranet", action="store_true")
    parser.add_argument("--recover-native-stop", action="store_true")
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--commit")
    parser.add_argument("--latest-verified", action="store_true")
    parser.add_argument("--existing-only", action="store_true")
    parser.add_argument("--reset-update-token", action="store_true")
    parser.add_argument("--prepared-release", help=argparse.SUPPRESS)
    parser.add_argument("--timeout", type=int, default=120)
    parser.add_argument("--summary", action="store_true")
    args = parser.parse_args()
    server = None
    try:
        if args.reset_update_token and (args.existing_only or args.action != "upgrade"):
            raise Error("invalid_action")
        if args.action == "init":
            if (not args.host or not args.port or args.existing_only or args.latest_verified or args.commit
                    or args.prepared_release or args.use_existing_address or args.recover_native_stop):
                raise Error("invalid_action")
            if sys.version_info[:2] != (3, 11) or sys.platform != "win32":
                raise Error("workflow_python_required")
            if args.host == "0.0.0.0":
                raise Error("workflow_address_invalid")
            address = {"host": args.host, "port": args.port}
            team_address(address, trust_registered=args.trust_registered_intranet)
            manager.require_free_port(address)
            manager.states.init_workflow(args.config, sys.executable, args.host, args.port)
            print("EES action=init result=ok edition=71")
            return 0
        if args.port is not None or args.host is not None:
            raise Error("invalid_action")
        if args.existing_only and (not args.latest_verified or args.use_existing_address
                                   or args.trust_registered_intranet or args.recover_native_stop):
            raise Error("invalid_action")
        if args.use_existing_address and args.action != "upgrade":
            raise Error("invalid_action")
        if args.latest_verified and (args.action != "upgrade" or args.commit is not None):
            raise Error("invalid_action")
        if args.prepared_release is not None and (
                not args.latest_verified or not archive.SHA.fullmatch(args.prepared_release)):
            raise Error("invalid_action")
        if args.action == "upgrade" and not args.latest_verified and not archive.SHA.fullmatch(args.commit or ""):
            raise Error("commit_required")
        config = manager.states.load_config(args.config, workflow=True)
        with manager.locked(config, track_owner=True):
            registry = manager.read_registry(config)
            if args.action == "operator-status":
                print(json.dumps({"phase": registry["phase"], "managed_process_running":
                                  bool(registry.get("process") and manager.processes.verify_identity(registry["process"])),
                                  "program_incomplete": bool(registry.get("pending") or registry.get("launch_uncertain")
                                                             or registry.get("customization", {}).get("pending"))}))
                return 0
            if registry["phase"] != "idle":
                raise Error("operator_busy")
            if args.action != "status" and (registry.get("pending") or registry.get("launch_uncertain")):
                raise Error("operation_incomplete")
            if args.action == "upgrade" and registry.get("customization", {}).get("pending"):
                raise Error("program_incomplete")
            server = Workflow(Path(config["state_root"]) / "workflow71", config["source_python"], args.timeout,
                              config=config)
            if args.reset_update_token and not args.prepared_release:
                upgrade.checkout()
                upgrade.token_for(config, reset=True)
            if config.get("schema_version") == 2 and args.action == "upgrade" and not args.existing_only:
                if args.recover_native_stop:
                    raise Error("native_not_registered")
                if not server.current() and not args.use_existing_address:
                    raise Error("workflow_address_required")
                if not (Path(config["state_root"]) / "github-update.dpapi").exists():
                    upgrade.checkout()
                    upgrade.token_for(config)
            if args.existing_only:
                # Scheduled updates must never enter first-use setup or take over the Native address.
                if registry.get("process"):
                    raise Error("native_still_running")
                if not (server.current() or {}).get("team"):
                    raise Error("workflow_not_shared")
                if not manager.states._safe(server.root / "data", exists=False).is_dir():
                    raise Error("workflow_data_missing")
            result = server.run(args.action, config, args.commit, handover=args.use_existing_address,
                                trust_registered=args.trust_registered_intranet,
                                recover_stop=args.recover_native_stop, latest_verified=args.latest_verified,
                                prepared=args.prepared_release)
        if args.existing_only and (not result["running"] or result["address"] != "existing"):
            raise Error("workflow_not_running")
        pending = args.existing_only and result["commit"] != result["main"]
        if args.summary:
            where = "address=existing" if result["address"] == "existing" else "url=" + result["url"]
            if server.native_exit:
                where = f"native={server.native_exit} backup=verified " + where
            if "main" in result:
                where += " main=" + result["main"][:12]
            if "changed" in result:
                where += " changed=" + str(result["changed"]).lower()
            if "restart" in result:
                where += f" restart={result['restart']} reason={result['reason']} backup=verified"
            outcome = "pending" if pending else "ok"
            print("EES result={} edition={} commit={} running={} {}".format(
                outcome, result["edition"], (result["commit"] or "-")[:12], str(result["running"]).lower(), where))
        else:
            print(json.dumps(result))
        return 2 if pending else 0
    except ReloadOperator as reload:
        # A new process imports the verified wrapper and rechecks the selection.
        # No download or shutdown has started. Never repeat a failed deploy.
        command = [sys.executable, "-I", "-B", str(Path(__file__).resolve()),
                   *sys.argv[1:], "--prepared-release", reload.args[0]]
        try:
            return subprocess.run(command).returncode
        except OSError:
            print("EES result=failed edition=71 stage=wrapper_update code=updated_runner_unavailable")
            return 1
    except (OSError, TypeError, ValueError, KeyError, RuntimeError, BadZipFile, EOFError, KeyboardInterrupt,
            http.client.HTTPException, subprocess.SubprocessError) as error:
        stage = server.stage if server else "configuration"
        code = getattr(error, "code", None) or "operation_failed"
        if isinstance(error, manager.processes.ProcessError):
            code = error.reason or code
        detail = f" recovered={server.recovery}" if server and server.recovery else ""
        if server and server.native_exit:
            detail += f" native={server.native_exit}"
        if server and server.issue and server.issue != code:
            detail += f" reason={server.issue}"
        if server and server.restart:
            detail += f" restart={server.restart}"
        print(f"EES result=failed edition=71 stage={stage} code={code}{detail}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
