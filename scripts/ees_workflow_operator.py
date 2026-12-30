"""Workflow state, process guards and the existing Windows operator lock."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import tempfile

import ees_deploy_process as processes
import ees_deploy_state as states

SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")
VERSIONS = {f"0.11.3+ees.{number}" for number in range(1, 15)}


class DeploymentError(RuntimeError):
    pass


def _selection(value):
    if value is None:
        return
    if (not isinstance(value, dict) or set(value) != {"source_commit", "wheel_sha256", "record_sha256", "webui_version"}
            or not isinstance(value["webui_version"], str) or value["webui_version"] not in VERSIONS
            or not isinstance(value["source_commit"], str) or not SHA.fullmatch(value["source_commit"])
            or any(not isinstance(value[key], str) or not DIGEST.fullmatch(value[key])
                   for key in ("wheel_sha256", "record_sha256"))):
        raise DeploymentError("The saved program selection is invalid; preserve the deployment record.")


def _previous(value):
    if value is not None:
        if not isinstance(value, dict) or set(value) != {"active"}:
            raise DeploymentError("The saved previous program selection is invalid.")
        _selection(value["active"])


def _owner(value):
    if (not isinstance(value, dict) or set(value) != {"pid", "executable", "created_at"}
            or type(value["pid"]) is not int or value["pid"] <= 0
            or any(not isinstance(value[key], str) or not value[key] for key in ("executable", "created_at"))):
        raise DeploymentError("The operation owner cannot be verified.")


def validate_registry(registry):
    """Validate v2 customization state; leave all historical deployment fields intact."""
    if registry.get("schema_version") == 1:
        if "customization" in registry:
            raise DeploymentError("Legacy deployment state contains an unexpected program selection.")
        return {"active": None, "previous": None, "pending": None}
    value = registry.get("customization")
    if registry.get("schema_version") != 2 or not isinstance(value, dict) or set(value) != {"active", "previous", "pending"}:
        raise DeploymentError("The customization record is missing or invalid.")
    _selection(value["active"])
    _previous(value["previous"])
    pending = value["pending"]
    if pending is not None:
        if (not isinstance(pending, dict) or set(pending) != {"action", "owner", "before", "target", "old_previous", "stage"}
                or pending["action"] not in {"apply", "restore"}
                or pending["stage"] not in {"staging", "retire_previous", "move_active", "promote", "restore"}):
            raise DeploymentError("The incomplete program operation record is invalid.")
        _owner(pending["owner"])
        _selection(pending["before"])
        _selection(pending["target"])
        _previous(pending["old_previous"])
        if pending["target"] is None:
            raise DeploymentError("The incomplete program operation has no target identity.")
    return value


def write_json(path, value):
    path = Path(path)
    descriptor, temporary = tempfile.mkstemp(prefix=".ees-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if Path(temporary).exists():
            Path(temporary).unlink()


def registry_path(config):
    return Path(config["state_root"]) / "deployment.json"


def read_registry(config):
    try:
        value = json.loads(states._regular(registry_path(config)).read_text(encoding="utf-8"))
        if (type(value["schema_version"]) is not int or value["schema_version"] not in (1, 2)
                or value["phase"] not in {"idle", "switching", "recovery_required"}):
            raise ValueError()
        validate_registry(value)
        if config.get("schema_version") == 2 and (
                value["schema_version"] != 1 or value.get("edition") != 71 or value.get("process")):
            raise DeploymentError("Unexpected deployment record for this Workflow installation.")
        return value
    except (OSError, ValueError, KeyError, TypeError):
        raise DeploymentError("Deployment record is missing or invalid; inspect the local state before continuing.") from None


def lock_owner(value):
    return (isinstance(value, dict) and set(value) == {"pid", "executable", "created_at"}
            and type(value["pid"]) is int and 1 <= value["pid"] <= 0xFFFFFFFF
            and isinstance(value["executable"], str) and bool(value["executable"])
            and isinstance(value["created_at"], str) and bool(value["created_at"]))


@contextmanager
def locked(config, *, restore=False, track_owner=False):
    path = Path(config["state_root"]) / "deployment.lock"
    # Only file replacement has a resumable transaction owner. Preserve the
    # existing lock behavior for operations without such a transaction.
    owner = processes._identity(os.getpid()) if track_owner or restore else os.getpid()
    if (track_owner or restore) and not lock_owner(owner):
        raise DeploymentError("The operation owner could not be identified; no files were changed.")
    if restore and path.exists():
        # Only Restore may recover an exact, dead, recorded transaction owner.
        # PID reuse, inaccessible processes and old PID-only locks remain blocked.
        content = states._regular(path).read_bytes()
        try:
            saved = json.loads(content)
        except (ValueError, UnicodeError):
            saved = None
        registry = read_registry(config)
        pending = registry.get("customization", {}).get("pending") or {}
        if (not lock_owner(saved) or pending.get("owner") != saved
                or processes._identity(saved["pid"]) is not None):
            raise DeploymentError("The interrupted-operation lock cannot be safely reclaimed; it was preserved.")
        if states._regular(path).read_bytes() != content:
            raise DeploymentError("The operation lock changed; it was preserved.")
        path.unlink()
    try:
        handle = path.open("x", encoding="ascii")
    except FileExistsError:
        raise DeploymentError("Another operation or interrupted-operation lock exists; do not start a second deployment.") from None
    try:
        with handle:
            json.dump(owner, handle, ensure_ascii=True, sort_keys=True)
            handle.flush()
            os.fsync(handle.fileno())
        yield owner
    finally:
        # Never remove a lock that was replaced by another operation.
        if path.exists() and json.loads(states._regular(path).read_bytes()) == owner:
            path.unlink()


def record(config, registry, event):
    registry["last_event"] = event
    registry["updated_at"] = datetime.now(timezone.utc).isoformat()
    write_json(registry_path(config), registry)


def require_idle(registry):
    if registry["phase"] != "idle":
        raise DeploymentError("A previous switch needs recovery; use status and stop before attempting another operation.")


def require_stopped(config, registry):
    if registry.get("launch_uncertain"):
        raise DeploymentError("The last process launch is unverified; no program files were changed.")
    if registry.get("process") and processes._identity(registry["process"].get("pid")) is not None:
        raise DeploymentError("Stop the registered server before changing program files.")
    require_free_port(config)


def require_free_port(config):
    if not processes.port_is_free(config["host"], config["port"], raise_on_error=True):
        raise DeploymentError("The configured port is unavailable; no unrelated process was stopped.")


def safe_log_id(value):
    return value if isinstance(value, str) and re.fullmatch(r"server-[0-9a-f]{32}\.log", value) else None


def stop_registered(config, registry, *, progress=None, upgrading=False):
    progress = progress if progress is not None else {}
    progress["stage"] = "process_stop"
    if registry.get("launch_uncertain"):
        raise DeploymentError("A launched process could not be identified. Inspect and stop that process locally before recovering the deployment record.")
    if registry.get("process"):
        log_file = registry["process"].get("log_file")
        progress["log_id"] = safe_log_id(Path(log_file).name) if isinstance(log_file, str) else None
        try:
            identity = registry["process"]
            if upgrading and sys.platform == "win32":
                if identity.get("host") != config["host"] or identity.get("port") != config["port"]:
                    raise processes.ProcessError("The registered listen address changed; no signal was sent.",
                                                 operation="process_inspect", reason="identity_changed")
                progress["stop_wait"] = {}
                processes.stop_server(identity, upgrade_stop=progress["stop_wait"])
            else:
                processes.stop_server(identity)
        except processes.ProcessError as error:
            error.stage = "process_stop"
            if not error.log_id:
                error.log_id = progress["log_id"]
            raise
        registry["process"] = None
        progress["stage"] = "stop_record"
        record(config, registry, "process_stopped")
    progress["stage"] = "port_check"
    require_free_port(config)


# Only the explicit first handover and return path need the original operator.
def selected_program(config, registry):
    from ees_workflow_legacy import selected_program as verify
    return verify(config, registry)


def selected_environment(config, selected, env):
    from ees_workflow_legacy import selected_environment as verify
    return verify(config, selected, env)


def start_selected(config, selected, env, registry, **options):
    from ees_workflow_legacy import start_selected as start
    return start(config, selected, env, registry, **options)


def program_result(registry):
    value = registry.get("customization", {})
    active, pending = value.get("active"), value.get("pending")
    return {"source_commit": active["source_commit"] if active else registry["current"].get("source_commit"),
            "original_program": registry["current"]["kind"] == "original" and not active and not pending,
            "program_incomplete": bool(pending)}
