"""The -Workflow switch manages a separate instance; no Native process or DB operations."""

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
import ees_upgrade as upgrade
import ees_workflow_archive as archive

manager = upgrade.manager
downloads = upgrade.downloads
Error = upgrade.UpgradeError
PORT = 8071


def read(path):
    manager.states._regular(path)
    value = json.loads(path.read_bytes())
    if not isinstance(value, dict):
        raise Error("workflow_state_invalid")
    return value


def healthy(record):
    conn = http.client.HTTPConnection("127.0.0.1", record["port"], timeout=2)
    try:
        conn.request("GET", "/api/health")
        result = conn.getresponse()
        return (result.status == 200 and result.getheader("x-ees-instance") == record["instance"]
                and result.getheader("x-ees-workflow") == record["commit"]
                and json.loads(result.read(1024)) == {"ok": True})
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def identity(record):
    owner = record.get("owner")
    if not manager.lock_owner(owner) or not re.fullmatch("[a-f0-9]{32}", record.get("instance", "")):
        raise Error("workflow_process_invalid")
    return manager.processes._identity(owner["pid"]) == owner


class Workflow:
    def __init__(self, root, python, timeout=120, port=PORT):
        self.root = manager.states._safe(root, exists=False)
        self.python, self.timeout, self.port = python, timeout, port
        self.active = self.root / "active.json"
        self.process = self.root / "process.json"
        self.stage = "preflight"

    def current(self):
        if not os.path.lexists(self.active):
            return None
        receipt = read(self.active)
        self.release(receipt)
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
        if record["port"] != self.port or not archive.SHA.fullmatch(record["commit"]):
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

    def stop(self):
        self.stage = "workflow_stop"
        instance = self.inspect()
        if not instance:
            return
        # The verified instance checks this private marker in its own event loop.
        # No PID-based kill and no unauthenticated shutdown endpoint.
        stop = self.root / ("stop-" + instance["instance"])
        if not os.path.lexists(stop):
            stop.touch(exist_ok=False)
        deadline = time.monotonic() + self.timeout
        while identity(instance):
            if time.monotonic() >= deadline:
                raise Error("workflow_stop_timeout")
            time.sleep(.2)
        stop.unlink(missing_ok=True)

    def start(self, receipt):
        self.stage = "workflow_start"
        instance = secrets.token_hex(16)
        flags = (subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP) if os.name == "nt" else 0
        process = subprocess.Popen(
            self.command(receipt, "serve", "--instance", instance, "--port", str(self.port)),
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            cwd=self.root, env=self.environment(), creationflags=flags, start_new_session=os.name != "nt",
        )
        try:
            owner = manager.processes._identity(process.pid)
            if not manager.lock_owner(owner):
                raise Error("workflow_start_failed")
            record = dict(instance=instance, owner=owner, commit=receipt["commit"], port=self.port)
            manager.write_json(self.process, record)
            deadline = time.monotonic() + self.timeout
            while process.poll() is None:
                if identity(record) and healthy(record):
                    return
                if time.monotonic() >= deadline:
                    raise Error("workflow_start_timeout")
                time.sleep(.25)
            raise Error("workflow_start_failed")
        except BaseException:
            (self.root / ("stop-" + instance)).touch(exist_ok=True)
            raise

    def apply(self, target, *, test_input=None):
        previous = self.current()
        data = manager.states._safe(self.root / "data", exists=False)
        self.stage = "verify_release"
        archive.verify(self.release(target), target["commit"], target["inventory"])
        if previous is not None and not data.is_dir():
            raise Error("workflow_data_missing")
        running = self.inspect()
        if running:
            if not previous or previous["commit"] != running["commit"] or not healthy(running):
                raise Error("workflow_process_mismatch")
            if target == previous:
                return False
        else:
            self.stage = "workflow_port"
            with socket.socket() as sock:
                if os.name == "nt":
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                else:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                sock.bind(("127.0.0.1", self.port))
        if not data.exists():
            self.execute(target, "init", *(["--test-stdin"] if test_input else []), test_input=test_input)
        self.execute(target, "verify")
        if previous and previous != target:
            archive.verify(self.release(previous), previous["commit"], previous["inventory"])
            if running:
                self.stop()
            backup = self.root / ("backup-" + secrets.token_hex(8))
            self.execute(previous, "backup", "--out", str(backup))
            manager.write_json(self.root / "previous.json", previous)
        self.start(target)
        manager.write_json(self.active, target)
        return True

    def run(self, action, config, commit):
        if action == "stop":
            self.stop()
        elif action == "start":
            current = self.current()
            if not current:
                raise Error("workflow_not_installed")
            self.apply(current)
        elif action == "restore":
            self.apply(read(self.root / "previous.json"))
        elif action == "upgrade":
            self.stage = "check_main"
            upgrade.checkout(commit)
            if upgrade.git("rev-parse", "origin/main")[1] != commit:
                raise Error("checkout_changed")
            self.stage = "workflow_select"
            if not (Path(config["state_root"]) / "github-update.dpapi").is_file():
                raise Error("credentials_missing")
            client = upgrade.github_client(config)
            artifact = downloads.select_workflow(client, commit)
            self.stage = "download"
            self.root.mkdir(mode=0o700, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=self.root, prefix="wf-download-") as temp:
                outer = Path(temp) / "artifact.zip"
                client.download_workflow(artifact, outer)
                receipt = self.prepare(outer, commit)
            upgrade.checkout(commit)
            self.apply(receipt)
        active = self.current() or {}
        process = self.inspect()
        if process and (process["commit"] != active.get("commit") or not healthy(process)):
            raise Error("workflow_health_mismatch")
        if action not in ("status", "stop") and not process:
            raise Error("workflow_not_running")
        return {"running": bool(process), "commit": active.get("commit"), "edition": 71,
                "url": f"http://127.0.0.1:{self.port}/"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("upgrade", "start", "status", "stop", "restore"))
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--commit")
    parser.add_argument("--timeout", type=int, default=120)
    parser.add_argument("--summary", action="store_true")
    args = parser.parse_args()
    server = None
    try:
        if args.action == "upgrade" and not archive.SHA.fullmatch(args.commit or ""):
            raise Error("commit_required")
        config = manager.states.load_config(args.config)
        with manager.locked(config, track_owner=True):
            if manager.read_registry(config)["phase"] != "idle":
                raise Error("operator_busy")
            server = Workflow(Path(config["state_root"]) / "workflow71", config["source_python"], args.timeout)
            result = server.run(args.action, config, args.commit)
        if args.summary:
            print("EES result=ok edition=71 commit={} running={} url={}".format(
                (result["commit"] or "-")[:12], str(result["running"]).lower(), result["url"]))
        else:
            print(json.dumps(result))
        return 0
    except (OSError, TypeError, ValueError, KeyError, RuntimeError, BadZipFile, EOFError, KeyboardInterrupt,
            http.client.HTTPException, subprocess.SubprocessError) as error:
        stage = server.stage if server else "configuration"
        code = getattr(error, "code", None) or "operation_failed"
        print(f"EES result=failed edition=71 stage={stage} code={code}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
