"""Classify a managed Workflow endpoint without trusting an HTTP error as ownership."""

import ctypes
import http.client
import json
import os
from pathlib import Path
import socket
import struct
import subprocess
import time

import ees_deploy_stop_target as targets
from ees_workflow_git import UpgradeError as Error, manager


SILENT = {"workflow_health_timeout", "workflow_connection_refused", "workflow_connection_lost"}


def host(record):
    return record.get("team", {}).get("host", "127.0.0.1")


def probe(record, timeout=2):
    """Return only a fixed reason or None. Do not log addresses, headers or response data."""
    conn = http.client.HTTPConnection(host(record), record["port"], timeout=timeout)
    try:
        conn.request("GET", "/api/health")
        result = conn.getresponse()
        if result.status != 200:
            return f"workflow_health_http_{result.status}"
        if result.getheader("x-ees-instance") != record["instance"]:
            return "workflow_instance_mismatch"
        if result.getheader("x-ees-workflow") != record["commit"]:
            return "workflow_response_commit_mismatch"
        body = json.loads(result.read(1024))
        if body != {"ok": True} or body["ok"] is not True:
            return "workflow_health_body_invalid"
    except TimeoutError:
        return "workflow_health_timeout"
    except ConnectionRefusedError:
        return "workflow_connection_refused"
    except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, http.client.RemoteDisconnected):
        return "workflow_connection_lost"
    except OSError:
        return "workflow_health_network_error"
    except (ValueError, http.client.HTTPException, RecursionError):
        return "workflow_health_response_invalid"
    finally:
        conn.close()


def match(active, record):
    if not active:
        raise Error("workflow_active_missing")
    if active["commit"] != record["commit"]:
        raise Error("workflow_commit_mismatch")
    if active.get("team") != record.get("team"):
        raise Error("workflow_address_mismatch")


def check(active, record):
    match(active, record)
    # Only retry missing responses. Even one conflicting response blocks intervention.
    for timeout in (2, 4, 8):
        if timeout != 2:
            time.sleep(.25)
        issue = probe(record, timeout)
        if not issue:
            return None
        if issue not in SILENT:
            raise Error(issue)
    return issue


def _windows_listeners(ip, port):
    """IPv4 TCP_TABLE_OWNER_PID_LISTENER, limited to the exact endpoint and wildcard."""
    from ctypes import wintypes
    table = ctypes.WinDLL("iphlpapi").GetExtendedTcpTable
    table.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.DWORD), wintypes.BOOL,
                      wintypes.DWORD, wintypes.DWORD, wintypes.DWORD]
    table.restype = wintypes.DWORD
    size = wintypes.DWORD()
    buf = None
    for _ in range(3):
        status = table(buf, ctypes.byref(size), False, socket.AF_INET, 3, 0)
        if status == 0 and buf is not None:
            return _owners(buf.raw, ip, port)
        if status != 122 or not 4 <= size.value <= 16 * 1024 * 1024:  # ERROR_INSUFFICIENT_BUFFER
            break
        buf = ctypes.create_string_buffer(size.value)
    raise Error("workflow_listener_unverified")


def _owners(data, ip, port):
    row = struct.Struct("=I4sIIII")
    if len(data) < 4:
        raise Error("workflow_listener_unverified")
    count, = struct.unpack_from("=I", data)
    if 4 + count * row.size > len(data):
        raise Error("workflow_listener_unverified")
    addresses = (socket.inet_aton(ip), bytes(4))
    return {pid for state, addr, local, _, _, pid in row.iter_unpack(data[4:4 + count * row.size])
            if state == 2 and addr in addresses and socket.ntohs(local & 0xffff) == port}


def owner(record, python):
    """The old 71 launcher always used CREATE_NEW_PROCESS_GROUP, including venv launchers."""
    saved = record["owner"]
    if saved["executable"] != os.path.normcase(os.path.realpath(python)):
        raise Error("workflow_interpreter_mismatch")
    ip, port = host(record), record["port"]
    if os.name != "nt":  # Offline tests only. Never terminate a process on this path.
        if not manager.processes.port_is_free(ip, port):
            raise Error("workflow_listener_unverified")
        return None
    selected = targets.resolve_server_target(dict(saved, group_id=saved["pid"]), python, hidden_console=True)
    if not selected["target"]:
        raise Error("workflow_process_changed")
    listeners = _windows_listeners(ip, port)
    if listeners and listeners != {selected["target"]["pid"]}:
        raise Error("workflow_listener_mismatch")
    if not listeners and not manager.processes.port_is_free(ip, port):
        raise Error("workflow_listener_unverified")
    return selected


def verify_command(pid, expected):
    """Compare the recorded launcher's exact original invocation locally. Emit no command lines."""
    if type(pid) is not int or not 1 <= pid <= 0xffffffff:
        raise Error("workflow_command_unverified")
    shell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    check = (
        "$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.UTF8Encoding]::new($false);"
        f"$p=Get-CimInstance Win32_Process -Filter 'ProcessId={pid}' -Property CommandLine;"
        "if (![string]::Equals($p.CommandLine,[Console]::In.ReadToEnd(),[StringComparison]::Ordinal)){exit 1}"
    )
    try:
        subprocess.run([str(shell), "-NoProfile", "-NonInteractive", "-Command", check],
                       input=subprocess.list2cmdline(expected).encode("utf-8"),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=15)
    except (OSError, subprocess.SubprocessError):
        raise Error("workflow_command_unverified") from None
