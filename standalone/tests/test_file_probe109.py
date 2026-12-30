"""Direct POST file trials and saved operation execution against isolated HTTP receivers."""

import base64
import json
import secrets
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest

from ees.app import create_app
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, HEADERS, MEMBER, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_flow78 import change, files, one_job, procedure, read, start, upload

pytestmark = pytest.mark.anyio
PROBE = "/api/file-probe"
RAW = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1\x00opaque attachment\xff" + bytes(range(256)) + b"\r\n"


@pytest.fixture
def receiver():
    state = SimpleNamespace(hits=[], token=secrets.token_urlsafe(), proof=secrets.token_urlsafe(), status=200)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            auth = self.headers.get("Authorization", "")
            proof = self.headers.get(getattr(state, "proof_header", "X-User-Proof"), "")
            state.hits.append(
                (
                    self.path,
                    auth == "Bearer " + state.token,
                    proof == state.proof if proof else None,
                    self.headers.get("X-Source"),
                    self.headers["Content-Type"],
                    body,
                )
            )
            result = {"items": [{"code": "ACCEPTED"}], "echo": auth, "proof": proof}
            if state.status != 200:
                result = {"code": "INVALID_FILE", "message": "문서 분류를 확인하세요.", "debug": auth}
            raw = getattr(state, "response_body", json.dumps(result).encode())
            self.send_response(state.status)
            self.send_header("Content-Type", getattr(state, "response_type", "application/json"))
            if hasattr(state, "disposition"):
                self.send_header("Content-Disposition", state.disposition)
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        state.url = f"http://127.0.0.1:{http.server_port}/documents/read"
        try:
            yield state
        finally:
            http.shutdown()
            thread.join(timeout=3)


async def connect(admin, receiver, scope="service", *, read_only=True, emails=()):
    grant = dict(url=receiver.url, method="POST", read=read_only, scope=scope, emails=list(emails))
    config = dict(grant=grant, name="자료 확인", scheme="bearer", token=receiver.token, approve_http=True)
    if scope == "service":
        config["userProof"] = receiver.proof
    result = await admin.post("/api/connections", json=config)
    assert result.status_code == 200
    return result.json()["route"]["id"]


def contract(sid, url):
    return dict(
        service_id=sid,
        method="POST",
        http101=True,
        read_only_post=False,
        name="자료 확인",
        purpose="첨부한 자료를 조회합니다.",
        url=url,
        inputs=[{"in": "file", "name": "attachment109", "wire_name": "file", "type": "array", "required": True}],
        request_settings={"timeout": 15, "extra": [{"key": "X-Source", "value": "catalog"}]},
        fields=[],
    )


def trial(api, **changes):
    return {
        "api": api,
        "arguments": {},
        "request_id": uuid4().hex,
        "name": "보호된 문서.xlsx",
        "content": base64.b64encode(RAW).decode(),
        "confirm_file": True,
        **changes,
    }


def parts(kind, body):
    assert kind.startswith("multipart/form-data; boundary=")
    message = BytesParser(policy=policy.default).parsebytes(f"Content-Type: {kind}\r\n\r\n".encode() + body)
    return {part.get_param("name", header="content-disposition"): part for part in message.iter_parts()}


@pytest.mark.parametrize("scope", ["service", "personal"])
async def test_file_probe_and_saved_run_use_same_multipart_contract(site, receiver, scope):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver, scope)
        api = contract(sid, receiver.url + "?view=summary")
        api["auth_requirements"] = [[{"header": "Authorization", "scheme": "bearer"}]]
        api["inputs"].extend(
            [
                {"in": "query", "name": "region", "type": "string", "required": True},
                {"in": "body", "name": "owner", "wire_name": "filter.owner", "type": "string", "required": True},
            ]
        )
        fixed = {"columns": ["code", "number"], "include": False, "limit": 0, "filter": {"since": None}}
        api["request_settings"].update(body=fixed, json_part="metadata")
        arguments = {"region": "a/b", "owner": "시험 전용 값"}
        request = trial(api, arguments=arguments)
        response = await admin.post(PROBE, json=request)
        assert response.status_code == 200, response.text[:180]
        assert response.json()["ok"] and response.json()["result"]["observed"]["items"] == [{"code": "ACCEPTED"}]
        assert receiver.token not in response.text and receiver.proof not in response.text
        assert (await admin.post(PROBE, json=request)).status_code == 409
        await send(admin, "api_probe", api=api, arguments=arguments, discover=True, status=400)
        api.update(result_path="items", fields=[dict(path="code", label="결과 코드", type="string")])
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["request_settings"]["json_part"] == "metadata"
        assert len(receiver.hits) == 1
        with transaction(root / WORK) as db:
            assert not db.execute("SELECT 1 FROM work_runs").fetchone()
            if db.execute("SELECT 1 FROM sqlite_master WHERE name='work_attachments'").fetchone():
                assert not db.execute("SELECT 1 FROM work_attachments").fetchone()
            records = "\n".join(db.iterdump())
            for value in (
                request["name"],
                request["content"],
                arguments["owner"],
                receiver.token,
                receiver.proof,
            ):
                assert value not in records

        definition = procedure(saved["id"], "")
        task = definition["nodes"]["lookup"]
        task.update(inputs=[dict(files("analysis"), extensions=["*"], max_files=1)], route={"mode": "end"})
        bindings = {
            "attachment109": {"input": "attachments"},
            "region": {"constant": "a/b"},
            "owner": {"constant": "실행 값"},
        }
        task["api_connections"][0].update(inputs=bindings, outputs=["code"])
        run = await start(admin, one_job(definition, "lookup", task), None)
        selected = await upload(admin, run, "실행.bin", raw=RAW[::-1])
        run = await change(admin, run, "save_inputs", inputs={"attachments": [selected]})
        run = await read(admin, run, "lookup", confirm_file_send=True)
        assert run["attempts"][0]["result"]["connections"][0]["items"][0]["row"] == {"code": "ACCEPTED"}
        expected = [(request["name"], RAW, arguments["owner"]), ("실행.bin", RAW[::-1], "실행 값")]
        for hit, (name, content, owner) in zip(receiver.hits, expected, strict=True):
            path, auth, proof, source, kind, body = hit
            assert path == "/documents/read?view=summary&region=a%2Fb"
            assert auth and source == "catalog"
            assert proof is (True if scope == "service" else None)
            sent = parts(kind, body)
            assert set(sent) == {"file", "metadata"} and sent["file"].get_filename() == name
            assert sent["file"].get_payload(decode=True) == content
            assert sent["metadata"].get_content_type() == "application/json"
            assert json.loads(sent["metadata"].get_payload(decode=True)) == {
                **fixed,
                "filter": {"since": None, "owner": owner},
            }


async def test_file_probe_requires_confirmation_and_success_before_grant(site, receiver):
    app, root, password = site
    async with client_for(app) as admin, client_for(app) as staff:
        await sign_in(admin, EMAIL, password)
        await activate(staff, await add_user(admin))
        sid = await connect(admin, receiver, emails=[MEMBER])
        api = contract(sid, receiver.url)
        saved = dict(api, result_path="items", fields=[{"path": "code", "label": "결과 코드"}])
        denied = await send(admin, "api_save", api=saved, status=400)
        assert denied["error"]["code"] == "file_service_unconfigured"
        assert not (await admin.get("/api/connections")).json()["routes"][0]["file_read"]
        assert (await staff.post(PROBE, json=trial(api))).status_code == 403
        assert (await admin.post(PROBE, json=trial(api), headers={"x-ees-csrf": "wrong"})).status_code == 401
        for wrong in (
            trial(api, confirm_file=False),
            trial(api, confirm_file=1),
            trial(api, name="../other.bin"),
            trial(api, content="bad!"),
            trial(api, arguments={"attachment109": [{"id": "forged"}]}),
            trial(dict(api, method="GET")),
            trial(dict(api, inputs=[])),
            trial(dict(api, url=receiver.url + "/other")),
            trial(dict(api, read_only_post=True)),
            trial(dict(api, request_settings={"body": {}})),
            trial(dict(api, request_settings={"body": {}, "json_part": "file"})),
            trial(dict(api, request_settings={"body": {}, "json_part": "Authorization"})),
        ):
            assert (await admin.post(PROBE, json=wrong)).status_code in (400, 403, 422)
        assert not receiver.hits
        receiver.status = 422
        bad = trial(api)
        failure = await admin.post(PROBE, json=bad)
        assert failure.status_code == 400 and failure.json()["result"]["http_status"] == 422
        assert failure.json()["error"]["code"] == "api_http_error"
        assert "INVALID_FILE" in failure.text and receiver.token not in failure.text
        assert (await admin.post(PROBE, json=bad)).status_code == 409
        assert len(receiver.hits) == 1
        assert not (await admin.get("/api/connections")).json()["routes"][0]["file_read"]
        await send(admin, "api_save", api=saved, status=400)
        with transaction(root / WORK) as db:
            assert "INVALID_FILE" not in "\n".join(db.iterdump())
        receiver.status = 200
        assert (await admin.post(PROBE, json=trial(api))).status_code == 200
        assert (await admin.get("/api/connections")).json()["routes"][0]["file_read"]
        await send(admin, "api_save", api=saved)
        assert len(receiver.hits) == 2
        assert set(parts(*receiver.hits[-1][-2:])) == {"file"}


async def test_team_file_probe_allows_remote_admin_only_for_confirmed_read_route(site, receiver):
    _, root, password = site
    host = "http://192.168.7.6:8080"
    app = create_app(root, host, team=True)

    def client(source):
        transport = httpx.ASGITransport(app=app, client=(source, 4321))
        return httpx.AsyncClient(transport=transport, base_url=host, headers=HEADERS)

    async with client("192.168.7.6") as local, client("192.168.7.5") as remote, client("192.168.7.4") as staff:
        await sign_in(local, EMAIL, password)
        await sign_in(remote, EMAIL, password)
        await activate(staff, await add_user(local))
        sid = await connect(local, receiver, emails=[MEMBER])
        request = trial(contract(sid, receiver.url))
        assert (await staff.post(PROBE, json=request)).status_code == 403
        assert (await remote.post(PROBE, json=dict(request, confirm_file=False))).status_code == 400
        assert not receiver.hits
        assert not (await remote.get("/api/connections")).json()["routes"][0]["file_read"]
        result = await remote.post(PROBE, json=request)
        assert result.status_code == 200 and receiver.token not in result.text
        assert (await local.get("/api/connections")).json()["routes"][0]["file_read"]
        (hit,) = receiver.hits
        assert hit[1] and parts(*hit[-2:])["file"].get_payload(decode=True) == RAW
        receiver.url += "/change"
        write = await connect(local, receiver, read_only=False)
        for admin in (local, remote):
            denied = await admin.post(PROBE, json=trial(contract(write, receiver.url)))
            assert denied.status_code == 403 and denied.json()["error"]["code"] == "post_read_forbidden"
        assert len(receiver.hits) == 1


async def test_file_probe_respects_legacy_file_read_paths(site, provider, monkeypatch):
    app, _, password = site
    base, hits = provider
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = (await send(admin, "api_service_save", service={"name": "자료 조회"}))["service"]["id"]
        api = contract(sid, base + "/analyze")
        config = {"base_url": base, "post_read_paths": ["/analyze"]}
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: config}))
        denied = await admin.post(PROBE, json=trial(api))
        assert denied.status_code == 400 and denied.json()["error"]["code"] == "file_service_unconfigured"
        assert not hits
        config["file_read_paths"] = ["/analyze"]
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: config}))
        # Only actual file content can exceed the regular 2 MB command budget.
        raw = RAW + b"\0" * 1_500_000
        request = trial(api, content=base64.b64encode(raw).decode())
        assert (await admin.post("/api/command", json=request)).status_code == 413
        too_large = trial(api, arguments={"text": request["content"]})
        assert (await admin.post(PROBE, json=too_large)).status_code in (413, 422)
        result = await admin.post(PROBE, json=request)
        assert result.status_code == 200
        ((path, kind, body),) = hits
        assert path == "/ems/analyze" and parts(kind, body)["file"].get_payload(decode=True) == raw


async def test_existing_run_uses_original_json_after_file_version(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = contract(sid, receiver.url)
        api.update(result_path="items", fields=[dict(path="code", label="결과 코드", type="string")])
        plain = dict(api, inputs=[], read_only_post=True, request_settings={"body": {"count": 3}})
        old = (await send(admin, "api_save", api=plain))["api"]
        definition = procedure(old["id"], "")
        task = definition["nodes"]["lookup"]
        task.update(inputs=[], route={"mode": "end"})
        task["api_connections"][0].update(inputs={}, outputs=["code"])
        run = await start(admin, one_job(definition, "lookup", task), None)
        assert (await admin.post(PROBE, json=trial(api))).status_code == 200
        latest = (await send(admin, "api_save", api=dict(api, id=old["id"]), expected_revision=1))["api"]
        assert latest["version"] == 2 and latest["inputs"][0]["in"] == "file"
        result = await read(admin, run, "lookup")
        assert result["attempts"][0]["result"]["connections"][0]["items"][0]["row"] == {"code": "ACCEPTED"}
        probe, pinned = receiver.hits
        assert parts(*probe[-2:])["file"].get_payload(decode=True) == RAW
        assert pinned[-2].startswith("application/json") and json.loads(pinned[-1]) == {"count": 3}
