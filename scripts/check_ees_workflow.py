"""Check the exact packaged 71 runtime, including launch, login and persistence."""
import argparse
import http.client
import json
from pathlib import Path
import secrets
import socket
import sys
import tempfile
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ees_workflow_control import Workflow, archive


def require(condition):
    if not condition:
        raise RuntimeError("Independent application check failed.")


def browse(server, commit, email, password):
    conn = http.client.HTTPConnection("127.0.0.1", server.port, timeout=10)
    try:
        conn.request("GET", "/")
        response = conn.getresponse()
        html = response.read()
        release = server.release(server.current())
        require(response.status == 200 and response.getheader("x-ees-workflow") == commit)
        require(html == (release / "app/web/dist/index.html").read_bytes() and b"/assets/" in html)
        conn.request("POST", "/api/login", json.dumps(dict(email=email, password=password)),
                     headers={"Content-Type": "application/json", "X-EES-Request": "workspace"})
        response = conn.getresponse()
        body = json.loads(response.read())
        require(response.status == 200 and body["user"]["role"] == "admin" and body.get("csrf"))
    finally:
        conn.close()


def check(folder, sha):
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
        email, password = "operator@example.test", secrets.token_urlsafe(28)
        receipt = server.prepare(outer, sha)
        try:
            require(server.apply(receipt, test_input=f"{email}\n{password}\n".encode()))
            first = server.inspect()
            browse(server, sha, email, password)
            require(not server.apply(receipt) and first == server.inspect())
            server.stop()
            require(not server.inspect())
            require(server.run("start", {}, None)["running"])
            browse(server, sha, email, password)
            server.stop()
            require(not server.run("status", {}, None)["running"])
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
    args = parser.parse_args()
    check(args.folder, args.commit)
