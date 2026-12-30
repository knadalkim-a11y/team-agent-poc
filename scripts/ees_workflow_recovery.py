"""Explicit recovery of an interrupted first Workflow 71 handover, under the operator lock."""
import json
import os
import sys

import ees_deploy_stop_target as targets
import ees_workflow_archive as archive
from ees_workflow_git import UpgradeError as Error, manager

# The three fixed-IP releases before stop receipts. These are the workflow.json
# digests from their successful main artifacts. Never run code from these copies.
LEGACY = {
    "331ea979bb026762b188ce112d069e40e568677d": "6c47986272a9e04ee024395baf3771df35e7c8a4515de94e56e903d1c59a7305",
    "f9f6f7f5b222f214ec563e60b7504c8d7fd69921": "d65cd1510ce696d6b917f4fd234e79ab93a87421b7963a951264a6cfb10c0e0d",
    "d3bbfb285c65990172cd767e4f1e6edba33a1eb7": "61d836ca19fd0a7dc3c00148fd008124b801e087efbe36b3ecdc81f7fb36cffb",
}
TIMEOUT = "workflow_native_stop_timeout"
BACKED_UP = "workflow_native_backed_up"


def marker(server):
    path = server.root / "data" / ".ees-standalone"
    if not os.path.lexists(path):
        raise Error("workflow_data_missing")
    return manager.states._regular(path).stat()


def fingerprint(server, registry, team):
    # record() updates these two fields atomically with the receipt.
    fields = {k: v for k, v in registry.items() if k not in ("last_event", "updated_at", "workflow_stop")}
    data = marker(server)
    return archive.digest(json.dumps([fields, team, data.st_ino, data.st_mtime_ns], sort_keys=True).encode())


def remember_timeout(server, registry, team):
    config = server.config
    if (registry.get("schema_version") == 2 and config["host"] != "0.0.0.0"
            and manager.processes.port_is_free(config["host"], config["port"])
            and manager.read_registry(config) == registry):
        registry["workflow_stop"] = fingerprint(server, registry, team)
        manager.record(config, registry, TIMEOUT)


def legacy_attempt(server, proc):
    # Even an authentic old ZIP alone is insufficient. The same registered
    # process must predate the first setup, and the operator must attest locally.
    stamp = proc.get("created_at")
    if isinstance(stamp, str) and stamp.isdigit():
        started = (int(stamp) - 116444736000000000) * 100  # Windows FILETIME to Unix ns
        if 0 < started <= marker(server).st_mtime_ns:
            for commit, digest in LEGACY.items():
                release = server.release(dict(commit=commit, inventory=digest))
                if os.path.lexists(release):
                    archive.verify(release, commit, digest)
                    return
    raise Error("native_stop_evidence_missing")


def free_port(config):
    if not manager.processes.port_is_free(config["host"], config["port"]):
        raise Error("native_port_unavailable")


def preflight(server, team):
    server.stage = "native_recovery_preflight"
    config = server.config
    if (config["host"] == "0.0.0.0" or (config["host"], config["port"]) != (team["host"], team["port"])
            or os.path.lexists(server.active) or os.path.lexists(server.root / "previous.json")):
        raise Error("native_recovery_not_applicable")
    registry, _ = server.native_inputs()
    proc = registry.get("process")
    if registry["schema_version"] != 2:
        raise Error("native_recovery_not_applicable")
    scope = fingerprint(server, registry, team)
    if "workflow_stop" in registry:
        if (registry["workflow_stop"] != scope
                or registry.get("last_event") != (TIMEOUT if proc else BACKED_UP)):
            raise Error("native_stop_evidence_changed")
    elif proc:
        legacy_attempt(server, proc)
    else:
        raise Error("native_stop_evidence_missing")
    if proc:
        if (proc.get("host"), proc.get("port")) != (config["host"], config["port"]):
            raise Error("native_address_mismatch")
        if os.path.lexists(server.process):
            raise Error("workflow_process_mismatch")
        selected = targets.resolve_server_target(proc, config["source_python"])
    else:
        # A previous approved attempt verified its backup but failed at launch.
        if not registry.get("last_backup") or server.inspect():
            raise Error("native_recovery_not_applicable")
        selected = None
    free_port(config)
    return registry, scope, selected


def confirm(terminate):
    if not sys.stdin.isatty():
        raise Error("native_recovery_console_required")
    if terminate:
        message = "등록된 기존 서버 프로세스 한 개를 강제 종료합니다. 진행 중인 작업이 끊길 수 있습니다."
        answer = "STOP 71"
    else:
        message = "기존 서버가 이미 종료되어 강제 종료 없이 진행합니다."
        answer = "RESUME 71"
    prompt = f"{message}\n첫 주소 전환 중 native_stop에서 실패했고 사내망에서만 71번을 사용하려면 {answer} 입력  "
    try:
        prompt.encode(sys.stdout.encoding or "utf-8")
    except UnicodeEncodeError:
        # A redirected Windows console may not be able to display Korean.
        message = ("Force-stop one registered server process. In-flight work may be lost."
                   if terminate else "The previous server has exited. No process will be stopped.")
        prompt = f"{message}\nFor a failed first native_stop handover on the intranet only, enter {answer}  "
    try:
        response = input(prompt)
    except (EOFError, KeyboardInterrupt):
        raise Error("native_recovery_cancelled") from None
    if response.strip() != answer:
        raise Error("native_recovery_cancelled")


def resume(server, target, before):
    config, team = server.config, target["team"]
    server.stage = "verify_release"
    archive.verify(server.release(target), target["commit"], target["inventory"])
    server.execute(target, "verify")  # Never initialize, reset a password or run the old server.
    if preflight(server, team) != before:
        raise Error("native_recovery_changed")
    registry, _, selected = before
    terminate = bool(selected and selected["target"])
    server.stage = "native_recovery_confirm"
    confirm(terminate)
    server.backup_workflow(target)
    if preflight(server, team) != before:
        raise Error("native_recovery_changed")
    server.stage = "native_recovery_stop"
    proc = registry.get("process")
    if terminate:
        try:
            changed = targets.terminate_server_target(proc, config["source_python"], expected=selected)
        except manager.processes.ProcessError as error:
            if error.terminated:
                server.native_exit = "terminated"
            raise
        if not changed:
            raise Error("native_recovery_changed")
    server.native_exit = "terminated" if terminate else "exited"
    manager.require_stopped(config, registry)
    if proc:
        server.stage = "native_backup"
        backup = manager.states.backup_state(config)
        if manager.read_registry(config) != registry:
            raise Error("native_recovery_changed")
        registry.update(process=None, last_backup=backup)
        registry["workflow_stop"] = fingerprint(server, registry, team)
        manager.record(config, registry, BACKED_UP)
    server.stage = "workflow_port"
    free_port(config)
    server.launch_instance = None
    try:
        server.start(target)
        server.publish(target, None)
    except BaseException:
        server.recover(None, None, None)
        raise
