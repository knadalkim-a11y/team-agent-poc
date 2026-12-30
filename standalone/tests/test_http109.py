"""109 · Real HTTP to a throwaway provider. No tokens or responses in the tool contract."""

import base64
import json
import os
import secrets
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from nacl.public import Box, PrivateKey, PublicKey

from ees.app import create_app
from ees.credentials import Vault, protect
from ees.engine import api_http
from ees.engine.api_catalog import normalize
from ees.engine.authoring import WorkflowError
from ees.install import install
from ees.storage import ACCOUNTS, WORK, transaction

from .test_accounts import EMAIL, HEADERS, HOST, MEMBER, activate, add_user, client_for, send, sign_in

ALLOW = Path(__file__).resolve().parents[2] / "scripts/ees_allow_api.py"


def grant(data, url, emails="", intent="READ", scope="service", revoke=False, method="POST"):
    return subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            "-X",
            "utf8",
            str(ALLOW),
            "--data",
            str(data),
            "--scope",
            scope,
            "--method",
            method,
            *(["--revoke"] if revoke else []),
        ],
        input=url
        + "\n"
        + ("REVOKE\n" if revoke else emails + "\n" + (intent + "\n" if method == "POST" else "") + "YES\n"),
        encoding="utf-8",
        capture_output=True,
        timeout=25,
    )


@pytest.fixture
def gateway109():
    state = SimpleNamespace(
        secret=secrets.token_urlsafe(30),
        proof=secrets.token_urlsafe(22),
        hits=[],
        reverse=False,
        partial=False,
        failure=None,
    )

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            auth = self.headers.get("Authorization", "")
            proof = self.headers.get("X-User-Proof", "")
            ok = self.path == "/api/queries/assets/run" and auth == "Bearer " + state.secret
            state.hits.append((ok, proof == state.proof, self.headers["Content-Type"], body))
            keys = ["machine", "section", "label", "level", "line", "active"]
            rows = [[v, "온도", "기계", 3, "북", True] for v in body["params"]["ids"].split(",")]
            if state.reverse:
                keys = keys[::-1]
                rows = [r[::-1] for r in rows]
            raw = json.dumps(
                dict(
                    columns=keys,
                    rows=rows,
                    rowCount=len(rows),
                    truncated=state.partial,
                    echo=auth,
                    details=auth.removeprefix("Bearer "),
                    proof=proof,
                ),
                ensure_ascii=False,
            ).encode()
            status = 200 if ok else 401
            if state.failure and ok:
                status, failure = state.failure
                raw = json.dumps(failure, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        state.url = f"http://127.0.0.1:{http.server_port}/api/queries/assets/run"
        try:
            yield state
        finally:
            http.shutdown()
            thread.join(timeout=3)


def contract(service, url):
    return dict(
        name="조회",
        purpose="검사",
        method="POST",
        read_only_post=True,
        http101=True,
        url=url,
        service_id=service,
        inputs=[
            dict(
                name="params_ids",
                wire_name="params.ids",
                label="설비 ID",
                type="string",
                required=True,
                **{"in": "body"},
            )
        ],
        request_settings=dict(
            timeout=75,
            body={
                "dbId": "TEST",
                "params": {},
                "columns": ["machine", "line"],
                "timeoutSeconds": 60,
                "limit": 100,
            },
        ),
        fields=[],
        auth_requirements=[[{"header": "Authorization", "scheme": "bearer"}]],
    )


@pytest.mark.anyio
async def test_operator_grant_enroll_probe_version_dispatch_rotation_and_revocation(tmp_path, gateway109):
    g = gateway109
    root = tmp_path / "data"
    pwd = secrets.token_urlsafe()
    install(root, EMAIL, pwd)
    app = create_app(root, HOST)
    async with client_for(app) as c, client_for(app) as staff:
        await sign_in(c, EMAIL, pwd)
        await activate(staff, await add_user(c))
        assert (await c.get("/api/connections")).json()["routes"] == []
        assert grant(root, g.url).returncode == 0
        assert grant(root, g.url).returncode == 0
        (entry,) = (await c.get("/api/connections")).json()["routes"]
        assert entry["read"] and not entry["ready"]
        sid = entry["id"]
        assert (await staff.get("/api/connections")).json()["routes"] == []
        api = contract(sid, g.url)
        args = {"params_ids": "S3,S6"}
        await send(c, "api_probe", api=api, discover=True, arguments=args, status=400)
        cfg = dict(id=sid, scheme="bearer", name="사내 조회", token=g.secret)
        assert (await staff.post("/api/connections", json=cfg)).status_code == 403
        assert (await c.post("/api/connections", json=cfg)).status_code == 400
        assert not g.hits
        cfg["approve_http"] = True
        r = await c.post("/api/connections", json={**cfg, "token": "incorrect"})
        assert r.status_code == 200 and "incorrect" not in r.text
        failed = await send(c, "api_probe", api=api, arguments=args, discover=True, status=400)
        assert failed["result"]["http_status"] == 401 and len(g.hits) == 1
        assert "연결 관리" in failed["error"]["message"] and "서비스 토큰" in failed["error"]["message"]
        cfg.update(token="Bearer " + g.secret, userProof=g.proof, revision=r.json()["route"]["revision"])
        ok = await c.post("/api/connections", json=cfg)
        assert ok.status_code == 200 and g.secret not in ok.text and g.proof not in ok.text
        assert (await c.post("/api/connections", json=cfg)).status_code == 409
        for change in (
            dict(url=g.url + "/other"),
            dict(url=g.url.replace("127.0.0.1", "localhost")),
            dict(read_only_post=False),
        ):
            await send(c, "api_probe", api={**api, **change}, arguments=args, status=403)
        assert len(g.hits) == 1
        result = await send(c, "api_probe", api=api, arguments=args, discover=True)
        assert g.secret not in str(result) and g.proof not in str(result)
        observed = result["result"]["observed"]
        assert observed["rowCount"] == 2 and observed["echo"] == "[가림]"
        assert g.hits[-1] == (
            True,
            True,
            "application/json",
            {**api["request_settings"]["body"], "params": {"ids": "S3,S6"}},
        )
        api.update(result_path="$[]", fields=[dict(path="$[].machine", label="이름", type="string")])
        api["request_settings"]["matrix"] = True
        item = (await send(c, "api_save", api=api))["api"]
        assert "S3,S6" not in str(item) and not item["example"]
        assert len(g.hits) == 2
        live = dict(
            api_id=item["id"],
            expected_revision=1,
            version=1,
            arguments={"params_ids": "S8,S9,S0"},
            transient=True,
        )
        g.reverse = True
        answer = (await send(c, "api_test", **live))["result"]
        assert [row["row"]["$[].machine"] for row in answer["items"]] == ["S8", "S9", "S0"]
        assert g.hits[-1][3]["params"]["ids"] == "S8,S9,S0"
        for path in ("/api/catalog", "/api/graph", "/api/connections", "/api/admin"):
            raw = (await c.get(path)).text
            assert g.secret not in raw and g.proof not in raw
        with transaction(root / WORK) as db:
            text = "\n".join(db.iterdump())
            assert not any(v in text for v in (g.secret, g.proof, "S3,S6", "S8,S9", "incorrect"))
        assert all(
            g.secret.encode() not in f.read_bytes() and g.proof.encode() not in f.read_bytes()
            for f in root.rglob("*")
            if f.is_file()
        )
        assert grant(root, g.url, revoke=True).returncode == 0
        await send(c, "api_test", **live, status=403)
        assert len(g.hits) == 3


def test_trial_error_selects_only_short_plain_json_and_never_echoes_auth():
    secret, proof = "example-for-bearer", "temporary-identity"
    credentials = ("Bearer " + secret, proof)

    def detail(payload):
        return api_http._trial_error(json.dumps(payload).encode(), credentials)

    assert detail({"error": {"code": "BadInput", "message": "라인을 선택하세요.", "trace": secret}}) == {
        "code": "BadInput",
        "message": "라인을 선택하세요.",
    }
    assert detail({"detail": "No such item"}) == {"code": "", "message": "No such item"}
    for value in (
        secret,
        proof,
        "Bearer sample",
        "sdgp_dummy",
        "password: test",
        "%74est",
        "<b>debug</b>",
        "trace\nnext",
        "\ud800",
        "a" * 241,
        ["raw"],
        {"debug": secret},
    ):
        assert detail({"error": value}) is None
    assert detail({"code": secret, "message": "unknown"}) is None
    for raw in (b"", b"not json", b"[]", b"\xff", b"[" * 1200, b" " * 16385 + b'{"message":"large"}'):
        assert api_http._trial_error(raw, credentials) is None


@pytest.mark.anyio
async def test_provider_message_is_transient_and_never_changes_the_error_contract(tmp_path, gateway109):
    g = gateway109
    root = tmp_path / "trial"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        grant_spec = dict(url=g.url, method="POST", read=True, scope="service", emails=[])
        cfg = dict(name="조회", scheme="bearer", token=g.secret, approve_http=True, grant=grant_spec)
        route = (await admin.post("/api/connections", json=cfg)).json()["route"]
        api = contract(route["id"], g.url)
        api.update(result_path="$[]", fields=[dict(path="$[].machine", label="이름", type="string")])
        api["request_settings"]["matrix"] = True
        item = (await send(admin, "api_save", api=api))["api"]
        args = dict(api_id=item["id"], version=1, expected_revision=1, arguments={"params_ids": "T1"})

        reason = "쿼리가 없거나 권한이 없습니다. : demo_lookup"
        g.failure = 404, {"code": "NOT_FOUND", "error": reason, "debug": g.secret}
        reply = await send(admin, "api_test", status=400, **args, transient=True, request_id="safe-trial")
        assert reply["error"]["code"] == "api_http_error" and reply["result"]["http_status"] == 404
        assert reason in reply["error"]["message"] and "NOT_FOUND" in reply["error"]["message"]
        assert g.secret not in str(reply)
        replay = await send(admin, "api_test", status=409, **args, transient=True, request_id="safe-trial")
        assert reason not in str(replay) and len(g.hits) == 1
        cached = await send(admin, "api_test", status=400, **args)
        assert reason not in str(cached) and "NOT_FOUND" not in str(cached)
        assert "접근 권한" in cached["error"]["message"]
        with transaction(root / WORK) as db:
            records = "\n".join(db.iterdump())
            assert reason not in records and "NOT_FOUND" not in records and g.secret not in records


async def sealed_enrollment(client, body):
    begin = await client.post("/api/connections", json={"begin_enrollment": True})
    assert begin.status_code == 200
    key = begin.json()["key"]
    sender = PrivateKey.generate()
    box = Box(sender, PublicKey(base64.b64decode(key, validate=True)))
    encrypted = box.encrypt(json.dumps(body, ensure_ascii=False).encode())
    return {
        "key": key,
        "client_key": base64.b64encode(bytes(sender.public_key)).decode(),
        "box": base64.b64encode(encrypted).decode(),
    }


@pytest.mark.anyio
async def test_team_enrollment_from_other_pc_is_sealed_and_bound_to_one_session(tmp_path, gateway109):
    root = tmp_path / "data"
    pwd = secrets.token_urlsafe()
    install(root, EMAIL, pwd)
    host = "http://192.168.7.6:8080"
    app = create_app(root, host, team=True)

    def client(source="192.168.7.5"):
        transport = httpx.ASGITransport(app=app, client=(source, 4321))
        return httpx.AsyncClient(transport=transport, base_url=host, headers=HEADERS)

    g = gateway109
    endpoint = "/api/connections"
    async with client("192.168.7.6") as local, client() as remote, client() as other, client() as staff:
        for admin in (local, remote, other):
            await sign_in(admin, EMAIL, pwd)
            capability = (await admin.get(endpoint)).json()
            assert capability["can_grant"] is True
            assert capability["local"] is (admin is local)
            assert capability["sealed_required"] is (admin is not local)
        await activate(staff, await add_user(local))
        assert not (await staff.get(endpoint)).json()["can_grant"]
        public = dict(grant=dict(url="https://service.example.test/team", method="GET", read=True, scope="none"))
        assert (await staff.post(endpoint, json=public)).status_code == 403
        assert (await remote.post(endpoint, json=public)).json()["route"]["kind"] == "none"
        permission = dict(url=g.url, method="POST", read=True, scope="service")
        request = dict(grant=permission, name="공용 조회", scheme="bearer", token=g.secret, approve_http=True)
        staff_envelope = await sealed_enrollment(staff, request)
        assert (await staff.post(endpoint, json=staff_envelope)).status_code == 403
        for body in (request, dict(public, token=g.secret)):
            raw = await remote.post(endpoint, headers={"X-Forwarded-For": "192.168.7.6"}, json=body)
            assert raw.status_code == 403 and g.secret not in raw.text
        # A second browser logged in with the same account does not own the challenge.
        first = await sealed_enrollment(remote, request)
        assert (await other.post(endpoint, json=first)).status_code == 403
        assert (await remote.post(endpoint, json=dict(first, box="invalid"))).status_code == 403
        assert (await remote.post(endpoint, json=first)).status_code == 403
        envelope = await sealed_enrollment(remote, request)
        assert envelope["key"] != first["key"] and g.secret not in str(envelope)
        saved = await remote.post(endpoint, json=envelope)
        assert saved.status_code == 200 and g.secret not in saved.text and not g.hits
        assert (await remote.post(endpoint, json=envelope)).status_code == 403
        assert (await staff.get(endpoint)).json()["routes"] == []
        route = saved.json()["route"]
        assert route["ready"] and route["kind"] == "service"
        api = contract(route["id"], g.url)
        result = await send(remote, "api_probe", api=api, arguments={"params_ids": "S3"}, discover=True)
        assert len(g.hits) == 1 and g.hits[0][0] and g.secret not in str(result)


def test_personal_scope_and_service_switch(tmp_path):
    root = tmp_path / "data"
    pwd = secrets.token_urlsafe()
    install(root, EMAIL, pwd)
    assert grant(root, "https://service.example.test/path", scope="personal", method="GET").returncode == 0
    vault = Vault(root)
    (entry,) = vault.routes().values()
    first = entry["actor_ids"][0]
    entry["actor_ids"].append("second")
    key = secrets.token_urlsafe(18)
    actor = dict(id=first, role="user")
    public = vault.enroll(actor, dict(id=entry.sid, name="개인", scheme="basic", account=EMAIL, token=key))
    assert key not in str(public)
    header, masks = entry.auth(first)
    assert header["Authorization"].startswith("Basic ") and key in masks
    with pytest.raises(WorkflowError):
        entry.auth("second")
    assert entry.public(dict(id="second", role="user"))["ready"] is False
    # An undecryptable value should never be reused in another installation.
    if os.name == "nt":
        assert Vault(root).routes()[entry.sid].auth(first)[0] == header
        with pytest.raises(OSError):
            protect(protect(b"example", b"one"), b"two", decrypt=True)
    else:
        assert not Vault(root).routes()[entry.sid].public(actor)["ready"]
    assert not vault.enroll(actor, dict(id=entry.sid, revision=public["revision"], remove=True))["ready"]


@pytest.mark.anyio
async def test_response_timeout_reaches_http_and_file_transport(monkeypatch):
    base = "http://127.0.0.1:8100"
    grant = dict(base_url=base, post_read_paths=["/a"], file_read_paths=["/a"])
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({"srv": grant}))
    connection = Mock()
    response = connection.return_value.getresponse.return_value
    response.status = 204
    response.read1.return_value = b""
    monkeypatch.setattr(api_http.http.client, "HTTPConnection", connection)
    actor = {"id": "reader", "role": "admin"}
    api = dict(contract("srv", base + "/a"), inputs=[], auth_requirements=[])

    for settings, seconds in (({}, 75), ({"timeout": 1}, 1), ({"timeout": 91}, 91), ({"timeout": 600}, 600)):
        op = normalize(dict(api, request_settings=settings), "srv")
        assert op["request_settings"]["timeout"] == seconds
        await api_http.invoke_http(op, {}, actor)
        assert connection.call_args.kwargs["timeout"] == seconds

    # The original transport default is for older contracts without request settings.
    del api["request_settings"]
    await api_http.invoke_http(normalize(api, "srv"), {}, actor)
    assert connection.call_args.kwargs["timeout"] == 12

    upload = {"in": "file", "name": "file", "type": "array", "required": True}
    file_api = dict(api, inputs=[upload], read_only_post=False, request_settings={"timeout": 600})
    op = normalize(file_api, "srv")
    await api_http.invoke_analysis(op, {}, actor, [("test.txt", b"test")], [], trial=True)
    assert connection.call_args.kwargs["timeout"] == 600

    for bad in (0, -1, 601, 2.4, True, "600", None):
        altered = dict(api, request_settings={"timeout": bad})
        with pytest.raises(WorkflowError, match="1~600"):
            normalize(altered, "srv")
        with pytest.raises(WorkflowError) as error:
            await api_http.invoke_http(altered, {}, actor)
        assert error.value.code == "api_timeout_invalid"
    assert connection.call_count == 6


def test_untrusted_constants_and_matrix():
    form = contract("srv", "https://service.example.test/a")
    for bad in (
        {"body": {"authorization": "hidden"}},
        {"body": {"params": {"ids": ""}}},
        {"body": {"nested": [{"k": "Bearer example-key"}]}},
        {"extra": [{"key": "X-User-Proof", "value": "stripped"}]},
        {"extra": [{"key": "Content-Type", "value": "text/plain"}]},
        {"extra": [{"key": "Host", "value": "redirect.test"}]},
        {"extra": [{"key": "X-Foo", "value": "line\nend"}]},
    ):
        with pytest.raises(WorkflowError):
            normalize({**form, "request_settings": bad}, "srv")
    for bad in (
        {"columns": ["x", "x"], "rows": [[1, 2]]},
        {"columns": ["x"], "rows": [[]]},
        {"columns": ["secret"], "rows": [[3]]},
        {"columns": ["x"], "rows": [[3]], "rowCount": 3},
    ):
        with pytest.raises(WorkflowError):
            api_http._matrix_rows(bad, ())


@pytest.mark.anyio
async def test_service_token_only_sends_the_callers_proof_and_a_rotation_invalidates_it(tmp_path, gateway109):
    root = tmp_path / "users"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    g = gateway109
    async with client_for(app) as admin, client_for(app) as staff:
        await sign_in(admin, EMAIL, password)
        invitation = await add_user(admin)
        await activate(staff, invitation)
        permission = dict(url=g.url, method="POST", read=True, scope="service", emails=[MEMBER.upper(), MEMBER])
        spec = dict(name="공용", scheme="bearer", token=g.secret, approve_http=True)
        assert not (await staff.get("/api/connections")).json()["can_grant"]
        assert (await staff.post("/api/connections", json=dict(spec, grant=permission))).status_code == 403
        response = await admin.post("/api/connections", json=dict(spec, grant=permission))
        assert response.status_code == 200 and not g.hits
        route = response.json()["route"]
        sid = route["id"]
        spec["id"] = sid
        assert (await staff.post("/api/connections", json=spec)).status_code == 403
        (member,) = (await staff.get("/api/connections")).json()["routes"]
        assert member["ready"] and not member["can_edit"] and not member["proof"]
        proof = dict(id=sid, proof_only=True, revision=member["revision"], approve_http=True, userProof=g.proof)
        response = await staff.post("/api/connections", json=proof)
        assert response.status_code == 200 and response.json()["route"]["proof"]
        assert g.proof not in response.text
        assert not (await admin.get("/api/connections")).json()["routes"][0]["proof"]
        assert not g.hits
        # A staff member's optional identity must not follow the shared credential.
        probe = dict(api=contract(sid, g.url), arguments={"params_ids": "E1"}, discover=True)
        reply = await send(admin, "api_probe", **probe)
        assert reply["result"]["http_status"] == 200 and g.hits[-1][:2] == (True, False)
        assert reply["result"]["observed"]["proof"] == ""
        spec.update(revision=member["revision"], token=secrets.token_hex(12))
        assert (await admin.post("/api/connections", json=spec)).status_code == 200
        assert not (await staff.get("/api/connections")).json()["routes"][0]["proof"]
        assert (await staff.post("/api/connections", json=proof)).status_code == 409
        assert grant(root, g.url, "unknown@example.test").returncode != 0
        assert len(g.hits) == 1


@pytest.mark.anyio
async def test_http_write_never_dispatched_for_a_registration_trial(tmp_path, gateway109):
    g = gateway109
    password = secrets.token_urlsafe()
    root = tmp_path / "write"
    install(root, EMAIL, password)
    assert grant(root, g.url, intent="WRITE").returncode == 0
    app = create_app(root, HOST)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        route = (await c.get("/api/connections")).json()["routes"][0]
        cfg = dict(id=route["id"], name="업무 변경", scheme="bearer", token=g.secret, approve_http=True)
        assert (await c.post("/api/connections", json=cfg)).status_code == 200
        api = contract(route["id"], g.url)
        args = {"params_ids": "X"}
        await send(c, "api_probe", api=api, discover=True, arguments=args, status=403)
        api["read_only_post"] = False
        first = await send(c, "api_probe", api=api, discover=False, arguments=args)
        assert first["result"]["preview"] is True and g.secret not in str(first)
        assert not g.hits


def test_exact_managed_service_and_template_required_even_if_a_legacy_origin_matches(tmp_path, monkeypatch):
    from ees import credentials

    root = tmp_path / "mixed"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    target = "https://git.example.test/repos/{owner}/{repo}/issues"
    assert grant(root, target, method="GET").returncode == 0
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({"other": {"base_url": "https://git.example.test"}}))
    vault = Vault(root)
    ctx = credentials.current.set(vault)
    try:
        (entry,) = vault.routes().values()
        user = entry["actor_ids"][0]
        actor = dict(id=user, role="admin")
        key = secrets.token_hex(24)
        payload = dict(id=entry.sid, name="Issues", scheme="apikey", token=key, header="X-Access-Key")
        vault.enroll(actor, payload)
        raw = dict(
            name="Issues",
            purpose="List issues",
            method="GET",
            url=target + "?state=open&page={page}",
            http101=True,
            inputs=[
                {"name": k, "in": "path" if k != "page" else "query", "required": True, "type": "string"}
                for k in ["owner", "repo", "page"]
            ],
            auth_requirements=[[{"header": "X-Access-Key", "scheme": "apiKey"}]],
            request_settings={"extra": [{"key": "Accept", "value": "application/vnd.github+json"}]},
            fields=[],
        )
        op = normalize(raw, entry.sid)
        args = {"owner": "example", "repo": "workflow", "page": "2"}
        outbound = api_http.prepare_request(op, args, actor)
        assert outbound[2] == "/repos/example/workflow/issues?state=open&page=2"
        assert outbound[3]["X-Access-Key"] == key and outbound[3]["Accept"] == "application/vnd.github+json"
        for value in ["../other", "x%2fadmin", "/", ".."]:
            with pytest.raises(WorkflowError):
                api_http.prepare_request(op, {**args, "owner": value}, actor)
        with pytest.raises(WorkflowError):
            api_http.prepare_request({**op, "url": target + "/other"}, args, actor)
        with pytest.raises(WorkflowError):
            api_http.prepare_request({**op, "service_id": "unknown"}, args, actor)
        with pytest.raises(WorkflowError):
            api_http.prepare_request(op, args, dict(id="unapproved", role="admin"))
        assert grant(root, target, method="GET", revoke=True).returncode == 0
        # Even an older OpenAPI tool without request_settings must not match another service.
        with pytest.raises(WorkflowError):
            api_http.prepare_request({k: v for k, v in op.items() if k != "request_settings"}, args, actor)
    finally:
        credentials.current.reset(ctx)


@pytest.mark.anyio
async def test_new_grant_validates_the_whole_form_before_publishing_and_preserves_existing_data(
    tmp_path, monkeypatch
):
    from ees import route_grants

    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    token = secrets.token_urlsafe(24)
    url = "http://api.example.test:8181/queries/assets/run"
    permission = dict(method="POST", url=url, scope="service", read=True)
    body = dict(grant=permission, scheme="bearer", name="업무 조회", token=token, approve_http=True)
    path = "/api/connections"
    async with client_for(app) as client, client_for(app) as staff:
        owner = await sign_in(client, EMAIL, password)
        await activate(staff, await add_user(client))
        with transaction(root / WORK) as db:
            before = list(db.execute("SELECT * FROM work_api_services ORDER BY id"))
        for override in [
            {"approve_http": False},
            {"token": ""},
            {"id": "overwrite"},
            {"remove": True},
            {"proof_only": True},
            *[
                {"grant": dict(permission, **changes)}
                for changes in (
                    dict(emails=["missing@example.test"]),
                    dict(emails=[None]),
                    dict(scope="none"),
                    dict(method="GET", read=False),
                    dict(method="DELETE"),
                    dict(read=1),
                    dict(actor_ids=["ignored"]),
                    dict(url=url + "/{key}"),
                    dict(url=url + "?" + token),
                    dict(url=url + "/" + token),
                    dict(url="http://actor:private@example.test/"),
                    dict(url="http://169.254.0.1/"),
                    dict(url="http://example.test/a/../b"),
                    dict(url="http://example.test/a#fragment"),
                )
            ],
        ]:
            response = await client.post(path, json={**body, **override})
            assert response.status_code == 400 and token not in response.text
        with monkeypatch.context() as patch:
            original = route_grants.write_entry

            def broken(*args):
                original(*args)
                raise OSError("failed to publish")

            patch.setattr(route_grants, "write_entry", broken)
            failed = await client.post(path, json=body)
            assert failed.json()["error"]["code"] == "api_grant_failed"
        assert (await client.get(path)).json()["routes"] == []
        assert not list((root / "api-credentials").glob("*"))
        with transaction(root / WORK) as db:
            assert list(db.execute("SELECT * FROM work_api_services ORDER BY id")) == before
        reply = await client.post(path, json=body)
        assert reply.status_code == 200 and token not in reply.text
        route = reply.json()["route"]
        assert route["ready"] and route["kind"] == "service"
        assert (await staff.get(path)).json()["routes"] == []
        # A stale admin window cannot widen the audience or rotate the token.
        duplicate = await client.post(path, json={**body, "grant": dict(permission, emails=[MEMBER])})
        assert duplicate.status_code == 409 and (await client.get(path)).json()["routes"] == [route]
        assert (await staff.get(path)).json()["routes"] == []
        with transaction(root / ACCOUNTS) as db:
            (audit,) = db.execute("SELECT * FROM account_audit WHERE action='grant_api'")
            assert audit["target"] == route["id"] and audit["actor"] == owner["id"]
            assert token not in audit["details"] and url not in audit["details"]
        assert all(token.encode() not in file.read_bytes() for file in root.rglob("*") if file.is_file())
        assert grant(root, url, revoke=True).returncode == 0
        assert not (await client.get(path)).json()["routes"]


@pytest.mark.anyio
async def test_grant_personal_tokens_are_isolated_and_admin_is_always_included(tmp_path):
    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    path = "/api/connections"
    async with client_for(app) as client, client_for(app) as staff:
        await sign_in(client, EMAIL, password)
        await activate(staff, await add_user(client))
        grant_spec = dict(
            method="GET",
            url="https://API.example.test:443/assets/{id}",
            scope="personal",
            read=True,
            emails=[MEMBER],
        )
        body = dict(grant=grant_spec, scheme="bearer", name="관리자용", token=secrets.token_urlsafe())
        response = await client.post(path, json=body)
        assert response.status_code == 200
        route = response.json()["route"]
        assert (
            route["ready"] and route["origin"] == "https://api.example.test" and route["path"] == "/assets/{id}"
        )
        (member,) = (await staff.get(path)).json()["routes"]
        assert member["can_edit"] and not member["ready"] and not member["name"]
        personal = await staff.post(
            path, json=dict(id=member["id"], scheme="bearer", name="직원용", token=secrets.token_urlsafe())
        )
        assert personal.status_code == 200 and personal.json()["route"]["ready"]
        assert (await client.get(path)).json()["routes"] == [route]


def test_old_permissions_can_still_be_revoked_after_host_validation_change(tmp_path):
    root = tmp_path / "data"
    install(root, EMAIL, secrets.token_urlsafe())
    host = "https://api.example.test."
    target = host + "/lookup"
    assert grant(root, target).returncode != 0
    folder = root / "api-routes"
    folder.mkdir(exist_ok=True)
    file = folder / ("svc-route-" + "a" * 32 + ".json")
    spec = dict(base_url=host, method="POST", path="/lookup", read=True, scope="service", actor_ids=["existing"])
    file.write_text(json.dumps(spec), encoding="utf-8")
    assert Vault(root).routes()
    assert grant(root, target, revoke=True).returncode == 0
    assert not Vault(root).routes() and file.with_suffix(".revoked").exists()
