"""Check the exact packaged 71 runtime, including launch, login and persistence."""
import argparse
import http.client
import json
import secrets
import socket
import subprocess
import sys
import tempfile
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ees_workflow_control import (
    Workflow,
    archive,
    health,
    manager,
    recovery,
    team_address,
    team_origin,
)


def require(condition):
    if not condition:
        raise RuntimeError("Independent application check failed.")


def browse(server, commit, email, password):
    address = server.current().get("team", dict(host="127.0.0.1", port=server.port))
    conn = http.client.HTTPConnection(address["host"], address["port"], timeout=10)
    try:
        conn.request("GET", "/")
        response = conn.getresponse()
        html = response.read()
        release = server.release(server.current())
        require(response.status == 200 and response.getheader("x-ees-workflow") == commit)
        require(html == (release / "app/web/dist/index.html").read_bytes() and b"/assets/" in html)
        require(response.getheader("x-ees-deployed-at") is None)
        conn.request("GET", "/api/health")
        response = conn.getresponse()
        require(response.status == 200 and json.loads(response.read()) == {"ok": True})
        deployed_at = json.loads(server.active.read_bytes())["deployed_at"]
        require(deployed_at and response.getheader("x-ees-deployed-at") == deployed_at)
        conn.request("POST", "/api/login", json.dumps(dict(email=email, password=password)),
                     headers={"Content-Type": "application/json", "X-EES-Request": "workspace"})
        response = conn.getresponse()
        body = json.loads(response.read())
        require(response.status == 200 and body["user"]["role"] == "admin" and body.get("csrf"))
        return deployed_at
    finally:
        conn.close()


def requester(address, origin):
    headers = {"Content-Type": "application/json", "X-EES-Request": "workspace", "Origin": origin}

    def request(session, path, data=None, status=200):
        conn = http.client.HTTPConnection(address["host"], address["port"], timeout=10)
        try:
            method, body = ("GET", None) if data is None else ("POST", json.dumps(data))
            conn.request(method, path, body, headers={**headers, **session})
            reply = conn.getresponse()
            require(reply.status == status)
            result = json.loads(reply.read())
            cookie = reply.getheader("set-cookie")
            if cookie:
                require("httponly" in cookie.lower() and "samesite=strict" in cookie.lower())
                session.update(Cookie=cookie.split(";")[0])
                session["X-EES-CSRF"] = result["csrf"]
            return result
        finally:
            conn.close()

    return request


def check_token_post(server, email, password):
    """Run against the real ZIP with a disposable loopback gateway. No private endpoints."""
    token = secrets.token_hex(32)
    payload = {"params": {"ids": "XA,XB"}, "columns": ["asset", "state"], "limit": 100, "active": True}
    hits = []

    class Gateway(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            hits.append(
                self.path == "/lookup"
                and self.headers.get_all("Authorization") == ["Bearer " + token]
                and self.headers["Content-Type"] == "application/json"
                and data == payload
            )
            reply = json.dumps(
                {
                    "columns": ["asset", "state"],
                    "rows": [["XA", "on"], ["XB", "off"]],
                    "rowCount": 2,
                    "truncated": False,
                    "echo": token,
                }
            ).encode()
            self.send_response(200 if hits[-1] else 401)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)

    with ThreadingHTTPServer(("127.0.0.1", 0), Gateway) as api:
        url = f"http://127.0.0.1:{api.server_port}/lookup"
        config = server.root.parent / "check-config.json"
        config.write_text(
            json.dumps({"source_python": sys.executable, "state_root": str(server.root.parent)}),
            encoding="utf-8",
        )
        if sys.platform == "win32":
            command = [
                "powershell.exe",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(Path(__file__).with_name("allow-ees-api.ps1")),
                "-Config",
                str(config),
            ]
        else:
            command = [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                str(Path(__file__).with_name("ees_allow_api.py")),
                "--data",
                str(server.root / "data"),
            ]
        subprocess.run(
            command, input=(url + "\n\nREAD\nYES\n").encode(), capture_output=True, check=True, timeout=30
        )
        address = {"host": "127.0.0.1", "port": server.port}
        request = requester(address, f"http://127.0.0.1:{server.port}")
        admin = {}
        request(admin, "/api/login", {"email": email, "password": password})
        (grant,) = request(admin, "/api/connections")["routes"]
        require(grant["read"] and not grant["ready"])
        reply = request(
            admin,
            "/api/connections",
            {"id": grant["id"], "token": token, "name": "Lookup", "scheme": "bearer", "approve_http": True},
        )
        require(reply["route"]["ready"] and token not in str(reply))
        if sys.platform == "win32":
            # A fresh process must be able to decrypt the credential under the same account.
            server.stop()
            require(server.run("start", {}, None)["running"])
            admin.clear()
            request(admin, "/api/login", {"email": email, "password": password})
            require(request(admin, "/api/connections")["routes"][0]["ready"])
        worker = Thread(target=api.serve_forever, daemon=True)
        worker.start()
        try:
            op = {
                "name": "Lookup",
                "purpose": "check",
                "method": "POST",
                "service_id": grant["id"],
                "url": url,
                "read_only_post": True,
                "http101": True,
                "request_settings": {"body": payload, "timeout": 75},
                "inputs": [],
                "fields": [],
                "auth_requirements": [[{"header": "Authorization", "scheme": "bearer"}]],
            }
            result = request(
                admin,
                "/api/command",
                {
                    "action": "api_probe",
                    "api": op,
                    "arguments": {},
                    "discover": True,
                    "request_id": secrets.token_hex(16),
                    "expected_revision": 0,
                },
            )
            require(hits == [True] and result["result"]["http_status"] == 200 and token not in str(result))
            require(result["result"]["observed"]["rows"] == [["XA", "on"], ["XB", "off"]])
        finally:
            api.shutdown()
            worker.join(timeout=5)
    print(
        "Workflow token verified",
        "Windows DPAPI restart" if sys.platform == "win32" else "memory",
        "operator grant, Bearer HTTP POST, matrix, echo redaction",
    )


def check_employee(address, email, password):
    """Test manual invitations and approved signups with isolated browser sessions."""
    request = requester(address, team_origin(**address))
    admin, staff = {}, {}
    request({"Origin": "http://other.invalid"}, "/api/login", {}, 403)
    request({"Host": "other.invalid"}, "/api/login", {}, 403)
    request(admin, "/api/login", dict(email=email, password=password))
    # The operator uses the existing team URL from the host PC, not a separate localhost site.
    require(request(admin, "/api/connections")["local"])
    user = dict(name="Member", email="staff@example.test", role="user", enabled=True, expected_revision=0)
    invitation = request(admin, "/api/admin/user", user)
    temporary = invitation["temporary_password"]
    member = request(staff, "/api/login", dict(email=user["email"], password=temporary))
    require(member["user"]["must_change"] and staff["Cookie"] != admin["Cookie"])
    changed = request(staff, "/api/password", dict(current=temporary, password=secrets.token_urlsafe(8)))
    require(not changed["user"]["must_change"] and changed["user"]["id"] == invitation["id"])
    request(staff, "/api/admin/user", user, 403)
    require(request(staff, "/api/connections")["routes"] == [])

    applicant = {}
    credentials = dict(email="applicant@example.test", password=secrets.token_urlsafe(6))
    require("EMS" in request(applicant, "/api/signup")["systems"])
    request(applicant, "/api/signup", dict(**credentials, name="Applicant", systems=["EMS"]), 202)
    pending = request(applicant, "/api/login", credentials, 403)
    require(not applicant and pending["error"]["code"] == "signup_pending")
    invitation, = request(admin, "/api/admin")["requests"]
    require(invitation["email"] == credentials["email"] and "password_hash" not in invitation)
    grant = dict(system_id="EMS", roles=["viewer"])
    decision = dict(id=invitation["id"], decision="approve", grants=[grant])
    request(staff, "/api/admin/signup", decision, 403)
    approved = request(admin, "/api/admin/signup", decision)
    employee = request(applicant, "/api/login", credentials)["user"]
    require(employee["id"] == approved["id"] and employee["role"] == "user" and not employee["must_change"])
    require(request(applicant, "/api/graph")["systems"] == ["EMS"])
    print("Employee signup verified", "pending, admin approval, scoped access")


def check_handover(server, receipt, email, password, *, registered=False):
    """Bind a temporary private NIC on an isolated test machine. All stores are synthetic."""
    for item in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET, socket.SOCK_STREAM):
        host = item[4][0]
        try:
            team_origin(host, 8080)
        except ValueError:
            continue
        break
    else:
        raise RuntimeError("Team listener test requires a private IPv4 interface")

    with socket.socket() as old, socket.socket() as restored:
        old.bind((host, 0))
        old.listen()
        config = dict(host=host, port=old.getsockname()[1])
        address = team_address(config)
        if registered:
            # Exercise the registered-only launcher on a private test NIC. Non-RFC1918
            # policy and login are covered by in-process tests, never a public socket.
            address["registered"] = True
        target = dict(receipt, team=address)
        server.config = config
        registry = {"process": dict(address), "current": {}}

        def stop_old(identity, **kwargs):
            require(identity == address)
            old.close()

        def restore_old(*args, **kwargs):
            restored.bind((host, config["port"]))
            restored.listen()

        # Use placeholder Native processes, never the developer's real registration.
        # The lock-free fixture still exercises the manager's real port and stop checks.
        with patch.object(server, "native_state", return_value=(registry, {})), \
                patch.object(server, "verify_native") as verify, \
                patch.object(manager, "record"), \
                patch.object(manager.processes, "stop_server", side_effect=stop_old), \
                patch.object(manager.states, "backup_state", return_value={"verified": True}) as backup, \
                patch.object(manager, "start_selected", side_effect=restore_old):
            require(server.apply(target, handover=True, trust_registered=registered,
                                 test_input=f"{email}\n{password}\n".encode()))
            require(verify.call_count == int(registered))
            require(backup.call_count == 1 and old.fileno() == -1)
            require(server.run("status", config, None)["url"] == team_origin(**address) + "/")
            browse(server, receipt["commit"], email, password)
            check_employee(address, email, password)
            server.stop()
            require(server.run("start", config, None)["running"])
            browse(server, receipt["commit"], email, password)
            server.return_native()
            require(not server.inspect() and restored.getsockname() == (host, config["port"]))
    mode = "registered" if registered else "private"
    print("Workflow team address verified: port handover, host, origin, employee, restart, return", mode)


def check_stop_recovery(root, outer, sha, host, email, password):
    """On Windows exercise one disposable process, the real backup and the packaged server."""
    with socket.socket() as sock:
        sock.bind((host, 0))
        config = dict(host=host, port=sock.getsockname()[1], state_root=str(root), source_python=sys.executable)
    address = dict(team_address(config), registered=True)
    app = root / "interrupted"
    app.mkdir()
    server = Workflow(app, sys.executable, timeout=45, config=config)
    target = dict(server.prepare(outer, sha), team=address)
    with subprocess.Popen([sys.executable, "-I", "-S", "-c", "import time; time.sleep(120)"],
                          creationflags=subprocess.CREATE_NEW_PROCESS_GROUP, stdin=subprocess.DEVNULL) as child:
        try:
            identity = dict(manager.processes._identity(child.pid), group_id=child.pid, host=host, port=config["port"])
            registry = dict(schema_version=2, phase="idle", process=identity, current={},
                            customization=dict(active=None, previous=None, pending=None))
            manager.record(config, registry, "process_started")
            timeout = manager.processes.ProcessError("Synthetic timeout", reason="stop_timeout")
            with manager.locked(config, track_owner=True), \
                    patch.object(manager.states, "runtime_environment", return_value={}), \
                    patch.object(manager, "selected_program"), patch.object(manager, "selected_environment"), \
                    patch.object(manager.states, "backup_state", return_value={"verified": True}) as backup, \
                    patch.object(server, "verify_native"), patch.object(manager, "stop_registered", side_effect=timeout):
                try:
                    server.apply(target, handover=True, trust_registered=True,
                                 test_input=f"{email}\n{password}\n".encode())
                except manager.processes.ProcessError as error:
                    require(error is timeout and server.stage == "native_stop")
                else:
                    raise RuntimeError("A timeout started an application without recovery")
                require(child.poll() is None and not server.current() and not backup.called)
                verified = recovery.preflight(server, address)
                with patch.object(recovery, "confirm") as approve:
                    recovery.resume(server, target, verified)
                approve.assert_called_once_with(True)
                require(child.wait(timeout=10) is not None and server.native_exit == "terminated")
                require(backup.call_count == 1 and manager.read_registry(config)["process"] is None)
                require(len(list(app.glob("backup-*/accounts.sqlite3"))) == 1)
                browse(server, sha, email, password)
        finally:
            if child.poll() is None:
                child.terminate()  # Only the test's own Popen handle.
            server.stop()
    print("Workflow stop recovery verified: disposable Windows process, preserved admin, login on same port")


def check_silent_workflow(server, receipt, email, password):
    """Drop only the old test instance's replies. Use real Windows PID and socket checks."""
    before = server.inspect()
    selected = health.owner(before, server.python)
    console = selected.get("console")
    if console:
        require(console["pid"] != selected["target"]["pid"])
        print("Workflow Windows hidden console verified separately from the application")
    probe = health.probe

    def silent(record, timeout=2):
        if record == before:
            return "workflow_health_timeout"
        return probe(record, timeout)

    with patch.object(health, "probe", side_effect=silent), \
            patch.object(health.targets, "terminate_server_target", side_effect=AssertionError("unexpected force")):
        require(server.apply(receipt, auto_recover=True))
    require(server.restart == "graceful" and server.inspect() != before)
    require(len(list(server.root.glob("backup-*/accounts.sqlite3"))) == 1)
    require(not (server.root / "previous.json").exists())
    browse(server, receipt["commit"], email, password)
    print("Workflow silent endpoint verified: exact Windows listener, graceful restart, backup and login")


def check(folder, sha, *, team=False):
    with tempfile.TemporaryDirectory(prefix="ees-71-") as temp:
        root = Path(temp)
        app = root / "workflow71"
        app.mkdir()
        outer = root / "actions.zip"
        inner = folder / archive.archive_name(sha)
        with zipfile.ZipFile(outer, "x") as z:
            z.write(inner, inner.name)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        server = Workflow(app, sys.executable, timeout=45, port=port)
        # Keep the packaged first-run path below the former 12-character threshold.
        email, password = "operator@example.test", secrets.token_urlsafe(8)
        receipt = server.prepare(outer, sha)
        try:
            require(server.apply(receipt, test_input=f"{email}\n{password}\n".encode()))
            first = server.inspect()
            deployed_at = browse(server, sha, email, password)
            require(not server.apply(receipt) and first == server.inspect())
            check_token_post(server, email, password)
            if sys.platform == "win32":
                check_silent_workflow(server, receipt, email, password)
            server.stop()
            require(not server.inspect())
            require(server.run("start", {}, None)["running"])
            require(browse(server, sha, email, password) == deployed_at)
            if team:
                check_handover(server, receipt, email, password)
                fixed_root = root / "registered"
                fixed_root.mkdir()
                fixed = Workflow(fixed_root, sys.executable, timeout=45, port=port)
                try:
                    check_handover(fixed, fixed.prepare(outer, sha), email, password, registered=True)
                finally:
                    fixed.stop()
                if sys.platform == "win32":
                    check_stop_recovery(root, outer, sha, fixed.config["host"], email, password)
            server.stop()
            require(not server.run("status", server.config, None)["running"])
            # Never start a modified tree or a different commit's package.
            (server.release(receipt) / "app/web/dist/index.html").write_bytes(b"unverified")
            try:
                server.apply(receipt)
            except archive.InvalidRelease:
                pass
            else:
                raise RuntimeError("A changed application was accepted.")
        finally:
            server.stop()
    print("EES Workflow 71 verified", sha, "login, exact React assets, repeated deploy, stop/start, tamper rejection")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--check-team", action="store_true")
    args = parser.parse_args()
    check(args.folder, args.commit, team=args.check_team)
