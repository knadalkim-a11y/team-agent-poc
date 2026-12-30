"""Read-only verification and restart for an explicit legacy handover or rollback.

Existing app inventories, certificates, ownership checks and lock records remain authoritative.
No installation, bundle processing, account migration or program replacement is provided here.
"""
import base64
import csv
from email.parser import BytesParser
import hashlib
import io
import json
import os
from pathlib import Path
import re
import ssl
import subprocess

import ees_workflow_inventory as branding
from ees_workflow_operator import (
    DeploymentError, _selection, processes, record, require_free_port, safe_log_id,
    states, validate_registry,
)

DEFAULT_HEALTH_TIMEOUT = 300
MAX_CA_BYTES = 4 * 1024 * 1024
PACKAGING_FILES = frozenset({"requirements-min.txt", "data/readme.txt"})
MAX_JSON_BYTES = 1024 * 1024
HEX40 = re.compile(r"[0-9a-f]{40}\Z")
HEX64 = re.compile(r"[0-9a-f]{64}\Z")
PACKAGE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*\Z")
VERSION = re.compile(r"[A-Za-z0-9][A-Za-z0-9._+!-]*\Z")
RESERVED = re.compile(r"(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?\Z", re.I)
PROBE = """import importlib.metadata as m, importlib.util, json, pathlib, sys
items = []
metadata_root = None
for d in m.distributions():
    direct = json.loads(d.read_text('direct_url.json') or '{}')
    name = d.metadata.get('Name')
    if (name or '').lower().replace('_', '-') == 'open-webui':
        metadata_root = str(pathlib.Path(d.locate_file('')).absolute())
    items.append({'name': name, 'version': d.version,
                  'direct': bool(direct), 'archive': 'archive_info' in direct,
                  'editable': bool(direct.get('dir_info', {}).get('editable')),
                  'requires': (d.requires or []) if (name or '').lower().replace('_', '-') == 'open-webui' else []})
spec = importlib.util.find_spec('open_webui')
package_dir = str(pathlib.Path(spec.origin).absolute().parent) if spec and spec.origin else None
print(json.dumps({'python_version': sys.version, 'python_minor': list(sys.version_info[:2]),
                  'platform': sys.platform, 'packages': items,
                  'app': {'package_dir': package_dir, 'metadata_root': metadata_root}}))
"""


class ReleaseError(ValueError):
    """Invalid input or an unprepared candidate; safe to display without raw logs."""


def _json(content):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ReleaseError("Duplicate JSON keys are not supported.")
            result[key] = value
        return result
    if len(content) > MAX_JSON_BYTES:
        raise ReleaseError("Manifest exceeds the supported size.")
    try:
        value = json.loads(content, object_pairs_hook=unique)
        if not isinstance(value, dict):
            raise ValueError()
        return value
    except (ValueError, UnicodeError) as error:
        raise ReleaseError("Invalid JSON manifest.") from error


def _digest(stream):
    result, size = hashlib.sha256(), 0
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        result.update(chunk)
        size += len(chunk)
    return result.hexdigest(), size


def _linked(path):
    return path.is_symlink() or (path.exists() and bool(getattr(path.lstat(), "st_file_attributes", 0) & 0x400))


def _ca_directory(target_dir):
    target = Path(target_dir).absolute()
    directory = target / "trusted-ca"
    if (not target.is_dir() or any(_linked(path) for path in (directory, target, *target.parents))
            or (directory.exists() and not directory.is_dir())):
        raise ReleaseError("Trusted CA paths must be ordinary directories inside the prepared release.")
    return directory


def _validate_ca_payload(payload):
    try:
        if (not isinstance(payload, bytes) or not 0 < len(payload) <= MAX_CA_BYTES
                or not re.fullmatch(rb"(?:-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*)+", payload)):
            raise ValueError()
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.load_verify_locations(cadata=payload.decode("ascii"))
        if not context.get_ca_certs():
            raise ValueError()
    except (ValueError, UnicodeError, ssl.SSLError):
        raise ReleaseError("Trusted CA export must contain a nonempty, valid public CA bundle.") from None


def windows_ca_path(target_dir, digest):
    """Resolve only an intact public CA snapshot belonging to this release."""
    if not isinstance(digest, str) or not HEX64.fullmatch(digest):
        raise ReleaseError("The selected trusted CA fingerprint is invalid.")
    path = _ca_directory(target_dir) / (digest + ".pem")
    if (_linked(path) or not path.is_file() or path.stat().st_nlink != 1
            or not 0 < path.stat().st_size <= MAX_CA_BYTES):
        raise ReleaseError("The selected trusted CA snapshot is missing or is not a regular file.")
    payload = path.read_bytes()
    if hashlib.sha256(payload).hexdigest() != digest:
        raise ReleaseError("The selected trusted CA snapshot changed; preserve and inspect the release.")
    _validate_ca_payload(payload)
    return path


def _environment(env=None):
    keep = {"PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE", "COMSPEC", "TEMP", "TMP", "TMPDIR",
            "HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "LANG", "UV_CACHE_DIR",
            "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE"}
    return {k: v for k, v in (os.environ if env is None else env).items() if k.upper() in keep}


def probe_python(executable, env=None):
    try:
        result = subprocess.run([str(executable), "-I", "-B", "-c", PROBE], check=True, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, env=_environment(env), timeout=60)
        data = _json(result.stdout)
        packages, requires = {}, []
        for item in data["packages"]:
            name, version = item["name"], item["version"]
            if not isinstance(name, str) or not PACKAGE.fullmatch(name) or not isinstance(version, str) or not VERSION.fullmatch(version):
                raise ReleaseError("Installed package metadata cannot be reproduced safely.")
            name = re.sub(r"[-_.]+", "-", name).lower()
            if (name in packages or item.get("editable")
                    or (item["direct"] and (name != "open-webui" or not item.get("archive")))):
                raise ReleaseError("Duplicate, editable, or direct-URL dependencies require a reviewed wheel inventory.")
            packages[name] = version
            if name == "open-webui":
                requires = sorted(item["requires"])
        if data["python_minor"] != [3, 11] or packages.get("open-webui") not in {branding.UPSTREAM_VERSION, branding.VERSION}:
            raise ReleaseError("Expected the existing Python 3.11 and supported Open WebUI runtime.")
        return {"python_version": data["python_version"], "platform": data["platform"], "packages": packages, "requires": requires, "app": data.get("app")}
    except (OSError, subprocess.SubprocessError, KeyError, TypeError) as error:
        raise ReleaseError("Could not inspect the selected Python runtime without importing the application.") from error


def _metadata_digest(metadata):
    return hashlib.sha256(json.dumps({k: v for k, v in metadata.items() if k != "metadata_sha256"},
                                    sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def validate_prepared(target_dir, expected_commit, source_python, env=None):
    target_dir, source_python = Path(target_dir).absolute(), Path(source_python).absolute()
    if any(_linked(parent) for parent in (target_dir, *target_dir.parents)):
        raise ReleaseError("Prepared release paths cannot contain symlinks.")
    metadata = _json((target_dir / "release.json").read_bytes())
    if (not isinstance(expected_commit, str) or not HEX40.fullmatch(expected_commit)
            or type(metadata.get("schema_version")) is not int or metadata.get("schema_version") != 1
            or metadata.get("state") != "prepared" or metadata.get("source_commit") != expected_commit
            or metadata.get("webui_version") != branding.VERSION
            or metadata.get("metadata_sha256") != _metadata_digest(metadata)
            or metadata.get("source_python") != str(source_python)
            or metadata.get("venv_dir") != str(target_dir / "venv")):
        raise ReleaseError("Prepared release metadata does not match the requested candidate.")
    before = probe_python(source_python, env=env)
    target_python = target_dir / "venv" / ("Scripts/python.exe" if before["platform"] == "win32" else "bin/python")
    if (metadata.get("target_python") != str(target_python) or metadata.get("python_executable") != str(target_python)
            or any(_linked(parent) for parent in target_python.parents if parent != target_dir and target_dir in parent.parents)
            or _linked(target_dir / "release.json")):
        raise ReleaseError("Prepared interpreter is outside the candidate environment.")
    after = probe_python(target_python, env=env)
    expected = dict(before["packages"], **{"open-webui": branding.VERSION})
    if (metadata.get("packages") != {"before": before["packages"], "after": after["packages"]}
            or after["packages"] != expected or before["python_version"] != after["python_version"]
            or metadata.get("source_python_version") != before["python_version"]
            or before["platform"] != after["platform"] or before["requires"] != after["requires"]):
        raise ReleaseError("Source or candidate inventory changed after preparation.")
    return metadata


class CustomizationError(ValueError):
    """A fixed diagnostic safe for the operator's short report."""


def _version_paths(version):
    return f"open_webui-{version}.dist-info/", f"open_webui/frontend/{branding.PROGRAM_FRONTENDS[version]}/"


def _allowed_name(name, info=branding.TARGET_INFO):
    # Reuse the ZIP path rules, also when validating an extracted RECORD.
    parts = name.split("/")
    return (isinstance(name, str) and 0 < len(name) <= 240
            and not any(ord(char) < 32 for char in name) and "\\" not in name
            and not any(part in {"", ".", ".."} or part.endswith((".", " "))
                        or ":" in part or RESERVED.fullmatch(part) for part in parts)
            and (name.startswith("open_webui/") or name.startswith(info))
            and not any(part.lower().endswith((".pth", ".data")) or part in {"__pycache__", ".env"} for part in parts)
            and not name.lower().endswith((".pyc", ".pyo")))


def _record_rows(content, *, allow_packaging=False, version=branding.VERSION, allow_legacy_inventory=False):
    info, app = _version_paths(version)
    record_name = info + "RECORD"
    required = {record_name, info + "METADATA", info + "WHEEL", "open_webui/__init__.py",
                "open_webui/env.py", "open_webui/main.py", "open_webui/frontend/index.html", app + "version.json"}
    if version in {"0.11.3+ees.3", "0.11.3+ees.4", "0.11.3+ees.5", "0.11.3+ees.6", "0.11.3+ees.7", "0.11.3+ees.8", "0.11.3+ees.9", "0.11.3+ees.10", "0.11.3+ees.11", "0.11.3+ees.12", "0.11.3+ees.13", "0.11.3+ees.14"}:
        required.update(app + name for name in branding.THEME_FILES)
    if version == "0.11.3+ees.5":
        required.update(branding.LEGACY_WORK_FILES)
    if version in {"0.11.3+ees.6", "0.11.3+ees.7", "0.11.3+ees.8", "0.11.3+ees.9", "0.11.3+ees.10", "0.11.3+ees.11", "0.11.3+ees.12", "0.11.3+ees.13", "0.11.3+ees.14"}:
        # Previous installations keep their own frontend namespace after the
        # wrapper upgrades. Validate their files before Apply/Restore as well.
        prior13_files = branding.WORK_FILES_V13 if allow_legacy_inventory else branding.WORK_FILES_V13_COMPLETE
        work_files = ((branding.WORK_FILES_V14_PRE_SHARED if allow_legacy_inventory else branding.WORK_FILES) if version == "0.11.3+ees.14" else
                      prior13_files if version == "0.11.3+ees.13" else
                      branding.WORK_FILES_V12 if version == "0.11.3+ees.12" else
                      branding.WORK_FILES_V11 if version == "0.11.3+ees.11" else
                      branding.WORK_FILES_V9 if version in {"0.11.3+ees.9", "0.11.3+ees.10"}
                      else branding.WORK_FILES_V6)
        required.update(app + name[len(branding.TARGET_APP):] if name.startswith(branding.TARGET_APP)
                        else name for name in work_files)
    if version in {"0.11.3+ees.9", "0.11.3+ees.10", "0.11.3+ees.11", "0.11.3+ees.12", "0.11.3+ees.13", "0.11.3+ees.14"}:
        # Earlier program backups predate the guard and must remain restorable.
        required.update(branding.ASSET_GUARD_FILES)
    rows = {}
    folded = set()
    try:
        for row in csv.reader(io.StringIO(content.decode("utf-8"))):
            if (len(row) != 3 or (not _allowed_name(row[0], info)
                                 and not (allow_packaging and row[0] in PACKAGING_FILES))
                    or row[0].casefold() in folded):
                raise CustomizationError("Program RECORD contains an unsupported or duplicate path.")
            name, digest, size = row
            if name == record_name:
                if digest or size:
                    raise CustomizationError("Program RECORD self entry is invalid.")
            elif (not digest.startswith("sha256=") or len(digest) != 50
                  or not size.isascii() or not size.isdecimal() or str(int(size)) != size
                  or int(size) > 64 * 1024 * 1024):
                raise CustomizationError("Program RECORD requires exact SHA256 hashes and file sizes.")
            rows[name] = (digest, size)
            folded.add(name.casefold())
        if not required.issubset(rows) or len(rows) > 10000:
            raise CustomizationError("The complete app, frontend and metadata must be present together.")
        if allow_legacy_inventory and version == "0.11.3+ees.13":
            def prior_namespace(files):
                return {app + name[len(branding.TARGET_APP):] if name.startswith(branding.TARGET_APP)
                        else name for name in files}
            work_files = set(rows).intersection(prior_namespace(branding.WORK_FILES_V13_COMPLETE))
            inventories = tuple(prior_namespace(files) for files in (
                branding.WORK_FILES_V13, branding.WORK_FILES_V13_EASY_AUTHORING,
                branding.WORK_FILES_V13_PROCEDURE_EXAMPLES, branding.WORK_FILES_V13_COMPLETE))
            if work_files not in inventories:
                raise CustomizationError("The complete app, frontend and metadata must be present together.")
        if any(name.startswith(branding.SOURCE_APP) for name in rows):
            raise CustomizationError("The selected wheel still contains the original frontend location.")
        if any(name.startswith(f"open_webui/frontend/{namespace}/")
               for item, namespace in branding.PROGRAM_FRONTENDS.items() if item != version for name in rows):
            raise CustomizationError("The selected program contains another release's frontend.")
        for name in folded:
            if any("/".join(name.split("/")[:i]) in folded for i in range(1, name.count("/") + 1)):
                raise CustomizationError("Program RECORD contains conflicting paths.")
        return rows
    except (UnicodeError, csv.Error, ValueError) as error:
        if isinstance(error, CustomizationError):
            raise
        raise CustomizationError("Program RECORD is invalid.") from None


def _metadata(read, version=branding.VERSION):
    info, app = _version_paths(version)
    metadata = BytesParser().parsebytes(read(info + "METADATA"))
    wheel = BytesParser().parsebytes(read(info + "WHEEL"))
    if (metadata.get_all("Name") != ["open-webui"] or metadata.get_all("Version") != [version]
            or wheel.get_all("Wheel-Version") != ["1.0"] or wheel.get_all("Root-Is-Purelib") != ["true"]
            or wheel.get_all("Tag") != ["py3-none-any"]):
        raise CustomizationError("Only the supported purelib Open WebUI app wheel is allowed.")
    try:
        frontend = json.loads(read(app + "version.json"))
    except (ValueError, UnicodeError):
        raise CustomizationError("The selected frontend version metadata is invalid.") from None
    browser = frontend.get("version") if isinstance(frontend, dict) else None
    if browser != version and not (version == branding.VERSION and isinstance(browser, str)
                                   and re.fullmatch(re.escape(version) + r"\.ui\.[a-f0-9]{64}", browser)):
        raise CustomizationError("The selected app and frontend versions differ.")
    return sorted(metadata.get_all("Requires-Dist", []))


def _files(path):
    result = {}
    if not path.exists():
        return result
    for directory, folders, names in os.walk(path, followlinks=False):
        for folder in folders:
            states._safe(Path(directory) / folder)
        for name in names:
            target = states._regular(Path(directory) / name)
            result[target.relative_to(path).as_posix()] = target
    return result


def _check_tree(path, selection, *, partial=False, staging=False):
    _selection(selection)
    if selection is None:
        raise CustomizationError("An original app has no wrapper program directory.")
    version = selection["webui_version"]
    record_name = _version_paths(version)[0] + "RECORD"
    path = states._safe(path)
    if not path.is_dir():
        raise CustomizationError("The selected program directory is missing.")
    files = _files(path)
    if record_name not in files:
        if partial and not files:
            return {}
        # An interrupted first RECORD write cannot contain any app files yet.
        if staging and set(files) <= {".record.part"}:
            return files
        raise CustomizationError("The selected program metadata is missing; fallback is disabled.")
    record = files[record_name].read_bytes()
    if hashlib.sha256(record).hexdigest() != selection["record_sha256"]:
        raise CustomizationError("The selected program RECORD changed; preserve it for review.")
    # The recorded hash identifies the exact selected installation. Existing
    # ees.13 programs may predate the help/tool pair, procedure examples or C18 icons;
    # ees.14 programs may predate the shared-tool module. Incoming wheels still
    # use the strict current inventory in _wheel_layout.
    # Exact file and RECORD checks below cover current programs and cleanup.
    rows = _record_rows(record, version=version, allow_legacy_inventory=True)
    if (not set(files).issubset(rows) or (not partial and set(files) != set(rows))):
        raise CustomizationError("The selected program has missing or unexpected files.")
    for name, target in files.items():
        if name == record_name:
            continue
        digest, size = rows[name]
        if staging:
            if target.stat().st_size > int(size):
                raise CustomizationError("An incomplete staged file exceeds its declared size.")
            continue
        with target.open("rb") as source:
            actual, count = _digest(source)
        encoded = base64.urlsafe_b64encode(bytes.fromhex(actual)).rstrip(b"=").decode()
        if digest != "sha256=" + encoded or size != str(count):
            raise CustomizationError("A selected program file changed; preserve it for review.")
    if not partial:
        _metadata(lambda name: files[name].read_bytes(), version)
    return files


def validate_program(path, selection):
    """Verify app, static files and metadata against the recorded complete wheel."""
    _check_tree(Path(path), selection)
    return Path(path)


def commit_id(value):
    if not value or not re.fullmatch(r"[0-9a-f]{40}", value):
        raise DeploymentError("Use the complete 40-character commit from the selected CI artifact.")
    return value


def target_for(config, commit):
    return Path(config["releases_dir"]) / commit_id(commit)


def selected_environment(config, selected, env):
    if selected["kind"] == "original":
        if "ca_bundle_sha256" in selected:
            raise DeploymentError("Windows CA selection is supported only for an EES release.")
        if selected["python"] != config["source_python"]:
            raise DeploymentError("Original interpreter does not match the registered environment.")
        return selected["python"], dict(env)
    if selected["kind"] != "release":
        raise DeploymentError("Selected program kind is invalid; inspect the local deployment record.")
    commit = commit_id(selected["source_commit"])
    metadata = validate_prepared(target_for(config, commit), commit, config["source_python"], env=env)
    if selected["python"] != metadata["target_python"]:
        raise DeploymentError("Selected release interpreter does not match its prepared record.")
    child_env = dict(env)
    child_env["WEBUI_NAME"] = "EES Assistant"
    if "ca_bundle_sha256" in selected:
        ca_path = windows_ca_path(target_for(config, commit), selected["ca_bundle_sha256"])
        child_env["REQUESTS_CA_BUNDLE"] = str(ca_path)
        child_env["SSL_CERT_FILE"] = str(ca_path)
    return metadata["target_python"], child_env


def selected_program(config, registry):
    """Validate the app selection before even returning already_running."""
    if "runtime_ca_sha256" in registry:
        if registry["schema_version"] != 2:
            raise DeploymentError("Runtime Windows CA selection requires the Apply/Restore wrapper.")
        windows_ca_path(Path(config["state_root"]), registry["runtime_ca_sha256"])
    if registry["schema_version"] == 1:
        return None
    validate_registry(registry)
    selected = registry["current"]
    if selected != {"kind": "original", "source_commit": None, "python": config["source_python"]}:
        raise DeploymentError("The wrapper must use the registered original interpreter.")
    value = registry["customization"]
    if value["pending"]:
        if value["pending"]["action"] == "apply" and value["pending"]["stage"] == "promote":
            raise DeploymentError("Program promotion is incomplete; use Restore or, after manual promotion, Apply --resume before Start.")
        raise DeploymentError("Program file replacement is incomplete; use Restore before Start.")
    active = value["active"]
    if active:
        return validate_program(Path(config["state_root"]) / "program", active)
    return None


def start_selected(config, selected, env, registry, health_timeout=DEFAULT_HEALTH_TIMEOUT, *, progress=None):
    progress = progress if progress is not None else {}
    progress.pop("log_id", None)
    progress["stage"] = "select_program"
    executable, child_env = selected_environment(config, selected, env)
    program = selected_program(config, registry)
    if "runtime_ca_sha256" in registry:
        ca_path = windows_ca_path(Path(config["state_root"]), registry["runtime_ca_sha256"])
        child_env["REQUESTS_CA_BUNDLE"] = str(ca_path)
        child_env["SSL_CERT_FILE"] = str(ca_path)
    progress["stage"] = "port_check"
    require_free_port(config)
    progress["stage"] = "process_start"
    try:
        identity = processes.start_server(executable, config["cwd"], child_env,
                                          config["host"], config["port"], Path(config["state_root"]) / "logs",
                                          **({"program_path": str(program),
                                              "program_version": registry["customization"]["active"]["webui_version"]}
                                             if program else {}))
    except processes.LaunchUncertain as error:
        progress["log_id"] = safe_log_id(getattr(error, "log_id", None))
        registry["phase"] = "recovery_required"
        registry["launch_uncertain"] = True
        try:
            record(config, registry, "process_identity_unavailable_after_launch")
        except (OSError, ValueError, TypeError):
            raise processes.LaunchUncertain("A server launch is unverified and its state could not be saved; "
                                            "inspect the local process before continuing.",
                                            reason="launch_unverified", log_id=progress["log_id"]) from None
        raise
    log_file = identity.get("log_file")
    progress["log_id"] = safe_log_id(Path(log_file).name) if isinstance(log_file, str) else None
    registry["process"] = identity
    # Persist identity before health probing, including startup failures.
    progress["stage"] = "process_record"
    record(config, registry, "process_started")
    progress["stage"] = "health_check"
    processes.wait_healthy(identity, timeout=health_timeout)
    progress["accept_guard"] = processes.accept_guard_status(identity)
    return identity
