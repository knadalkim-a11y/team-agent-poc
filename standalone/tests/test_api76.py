"""76: from a service-owned GET to two different repeat plans. No site data."""

import json
import secrets
import shutil
import ssl
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

import pytest

from ees.app import create_app
from ees.engine import api_http, api_openapi, connections
from ees.engine.authoring import WorkflowError
from ees.install import install
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in


def plant_doc():
    plant = {
        "name": "plantCd",
        "in": "query",
        "required": True,
        "description": "정비 중인 설비를 조회할 공장을 고르세요.",
        "schema": {"title": "공장", "type": "string", "enum": ["P01", "P02", "P03", "P04"]},
        "examples": {
            "north": {"value": "P01", "summary": "서울 공장"},
            "south": {"value": "P02", "summary": "부산 공장"},
        },
    }
    props = {
        "eqId": {"type": "string", "title": "설비 ID"},
        "name": {"type": "string", "title": "설비명"},
        "status": {"type": "string", "title": "가동 상태"},
    }
    device = {"type": "object", "properties": props}
    schema = {"type": "object", "properties": {"items": {"type": "array", "items": device}}}
    op = {
        "summary": "공장별 정비 설비 조회",
        "parameters": [plant],
        "responses": {"200": {"description": "조회 성공", "content": {"application/json": {"schema": schema}}}},
    }
    return {"openapi": "3.0.3", "info": {"title": "EMS", "version": "1.0"}, "paths": {"/equipment": {"get": op}}}


def test_openapi31_body_schema_examples_are_values_not_parameter_aliases():
    doc = plant_doc()
    doc["openapi"] = "3.1.0"
    prop = {"type": "string", "enum": ["open", "closed"], "examples": ["open"]}
    body = {"type": "object", "properties": {"state": prop}}
    doc["paths"] = {
        "/status": {
            "post": {
                "requestBody": {"content": {"application/json": {"schema": body}}},
                "responses": {"200": {"description": "OK"}},
            }
        }
    }
    (op,) = api_openapi.parse_document(json.dumps(doc))["operations"]
    assert "error" not in op, op
    (field,) = op["inputs"]
    assert field["enum"] == prop["enum"]
    assert "aliases" not in field


@pytest.mark.anyio
async def test_admin_only_draft_and_real_queries(tmp_path, monkeypatch, provider):
    base, hits = provider
    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    async with client_for(app) as client, client_for(app) as ordinary:
        user = await sign_in(client, EMAIL, password)
        await activate(ordinary, await add_user(client))
        service = (await send(client, "api_service_save", service={"name": "EMS"}))["service"]["id"]
        doc = {"source_text": json.dumps(plant_doc()), "service_id": service}
        await send(ordinary, "api_import_preview", **doc, status=403)
        await send(client, "api_import_preview", source_url=base, status=400)
        preview = await send(client, "api_import_preview", **doc)
        item = preview["operations"][0]
        assert item["inputs"][0]["aliases"][0] == {"value": "P01", "text": "서울 공장"}
        assert item["inputs"][0]["hint"] and not item.get("example")
        api = {**item, "unit": "설비", "service_id": service}
        trial = {"api": api, "arguments": {"plantCd": "P01"}}
        await send(ordinary, "api_probe", **trial, status=403)
        await send(client, "api_probe", **trial, status=400)
        monkeypatch.setenv(
            "EES_WORK_API_SERVICES", json.dumps({service: {"base_url": base, "actor_ids": [user["id"]]}})
        )
        await send(
            client, "api_probe", api={**api, "url": base + "-other"}, arguments=trial["arguments"], status=403
        )
        for name in ("access%54oken", "privateKey", "clientSecret", "passwd", "apiKey"):
            unsafe = {**api, "url": f"/equipment?{name}=must-not-save"}
            await send(client, "api_save", api=unsafe, status=400)
            await send(client, "api_probe", api=unsafe, arguments=trial["arguments"], status=400)
        await send(client, "api_probe", api=api, arguments={"plantCd": "bad"}, status=400)
        await send(client, "api_probe", api=api, arguments={}, status=400)
        write = {**trial, "api": {**api, "method": "POST"}}
        assert (await send(client, "api_probe", **write))["result"]["preview"]
        await send(client, "api_probe", **write, discover=True, status=400)
        assert not hits
        temp = await send(client, "api_probe", **trial, discover=True)
        assert "must-never" not in str(temp)
        assert temp["result"]["observed"]["items"][0]["eqId"] == "EQ-104"
        a = await send(client, "api_probe", **trial, request_id="one-probe")
        assert [i["row"]["eqId"] for i in a["result"]["items"]] == ["EQ-104", "EQ-107"]
        await send(client, "api_probe", **trial, request_id="one-probe", status=409)
        assert hits == ["/ems/equipment?plantCd=P01"] * 2
        with transaction(root / WORK) as db:
            assert all(
                "EQ-104" not in row[0] for row in db.execute("SELECT outcome FROM work_operation_receipts")
            )
        saved = (await send(client, "api_save", api=api))["api"]
        assert not saved["example"] and saved["unit"] == "설비"
        assert "value" not in saved["inputs"][0] and "EQ-104" not in str(saved)
        params = dict(api_id=saved["id"], expected_revision=1, version=1)
        ephemeral = dict(
            **params, transient=True, request_id="one-trial", arguments={"plantCd": "P02"}, outputs=["eqId"]
        )
        reply = await send(client, "api_test", **ephemeral)
        assert reply["result"]["items"][0]["row"] == {"eqId": "EQ-302"}
        await send(client, "api_test", **ephemeral, status=409)
        with transaction(root / WORK) as db:
            receipt = db.execute(
                "SELECT outcome FROM work_operation_receipts WHERE request_id = 'one-trial'"
            ).fetchone()[0]
            assert "EQ-302" not in receipt and "P02" not in receipt
            assert "api_probe_conflict" in receipt
        empty = await send(client, "api_test", **params, arguments={"plantCd": "P03"})
        assert empty["result"]["completeness"] == "empty"
        assert hits[-2:] == ["/ems/equipment?plantCd=P02", "/ems/equipment?plantCd=P03"]
        partial = await send(
            client,
            "api_probe",
            api={**api, "url": "/partial"},
            arguments=trial["arguments"],
            discover=True,
            status=400,
        )
        assert partial["error"]["code"] == "api_incomplete"
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({service: {"base_url": base, "actor_ids": []}}))
        await send(client, "api_probe", **trial, status=403)
        assert len(hits) == 5


def test_repeated_tuples_preserve_every_source_and_old_behavior():
    fields = [{"name": "eqId", "type": "string"}, {"name": "slot", "type": "integer"}]
    inputs = {
        p["name"]: {"result": {"job_id": "a", "connection_id": "b", "field": p["name"], "mode": "each"}}
        for p in fields
    }
    link = {"inputs": inputs}
    rows = [
        {"id": str(i), "row": {"eqId": eq, "slot": slot}}
        for i, (eq, slot) in enumerate([("D", 0), ("D", 0), ("E", 1), ("D", 1), ("E", 1)])
    ]

    def requests(link, rows, limit=100):
        available = {("a", "b"): {"status": "succeeded", "items": rows}}
        return connections.ReadGroup.arguments(None, link, {"inputs": fields}, available, {}, limit)

    unique = {**link, "per": "unique"}
    assert requests(link, rows) == requests({**link, "per": "row"}, rows)
    assert len(requests(link, rows)) == len(rows) == 5
    calls = requests(unique, rows)
    assert [r[0] for r in calls] == [rows[i]["row"] for i in (0, 2, 3)]
    assert [r[1]["slot"] for r in calls] == [["0", "1"], ["2", "4"], ["3"]]
    assert all(src["eqId"] == src["slot"] for _, src in calls)
    assert not requests(unique, [])
    fields[1]["type"] = "number"
    # JSON numeric spellings do not create more calls than in the browser.
    assert len(requests(unique, [rows[0], {"id": "x", "row": {"eqId": "D", "slot": 0.0}}])) == 1
    fields[1]["type"] = "integer"
    assert len(requests(unique, rows * 25)) == 3
    with pytest.raises(WorkflowError, match="100회"):
        requests(unique, rows, 2)
    with pytest.raises(WorkflowError, match="비어"):
        requests(unique, [{"id": "x", "row": {"slot": 0}}])
    assert api_http.valid_input({"type": "string", "format": "date"}, "2028-02-29")
    assert not api_http.valid_input({"type": "string", "format": "date"}, "2026-02-29")


def server_tls_context(tmp_path):
    if not shutil.which("openssl"):
        pytest.skip("Local HTTPS certificate generator unavailable")
    cert = tmp_path / "cert.pem"
    key = tmp_path / "key.pem"
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "1",
            "-subj",
            "/CN=localhost",
            "-addext",
            "subjectAltName=IP:127.0.0.1",
            "-keyout",
            str(key),
            "-out",
            str(cert),
        ],
        check=True,
        capture_output=True,
        timeout=15,
    )
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(cert, key)
    return tls, cert


@pytest.mark.anyio
@pytest.mark.parametrize("scheme", ["https", "http"])
@pytest.mark.parametrize("scope", ["personal", "service"])
async def test_auth_header_is_injected_only_for_a_trusted_target(tmp_path, monkeypatch, scheme, scope):
    marker = secrets.token_urlsafe(25)
    hits = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            auth = self.headers.get("Authorization")
            hits.append((self.path, auth == "Bearer " + marker))
            if self.path == "/factory/redirect":
                self.send_response(302)
                self.send_header("Location", "/factory/echo")
                self.end_headers()
                return
            if self.path == "/factory/denied":
                self.send_error(403)
                return
            payload = {"owner": "담당자", "note": auth, "tracking": marker, "api_key": marker, marker: "hidden"}
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(payload).encode())

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        if scheme == "https":
            tls, cert = server_tls_context(tmp_path)
            server.socket = tls.wrap_socket(server.socket, server_side=True)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            password = secrets.token_urlsafe()
            root = tmp_path / "data"
            install(root, EMAIL, password)
            async with client_for(create_app(root, HOST)) as c:
                admin = await sign_in(c, EMAIL, password)
                sid = (await send(c, "api_service_save", service={"name": "보전 시스템"}))["service"]["id"]
                base = f"{scheme}://127.0.0.1:{server.server_port}/factory"
                cfg = {"base_url": base, "actor_ids": [admin["id"]]}
                header = {"Authorization": "WORKFLOW_API_TEST_76"}
                if scope == "personal":
                    cfg["user_credential_headers"] = {admin["id"]: header}
                else:
                    cfg["credential_headers"] = header
                if scheme == "http":
                    cfg["http_credential_routes"] = ["GET /echo", "GET /denied", "GET /redirect"]
                api = {
                    "service_id": sid,
                    "method": "GET",
                    "name": "담당자 조회",
                    "purpose": "보전",
                    "url": "/echo",
                    "fields": [{"path": "owner", "label": "이름"}, {"path": "note", "label": "메모"}],
                }
                monkeypatch.delenv("WORKFLOW_API_TEST_76", raising=False)
                monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: cfg}))
                missing = await send(c, "api_probe", api=api, status=400)
                assert missing["error"]["code"] == "api_auth_required"
                monkeypatch.setenv("WORKFLOW_API_TEST_76", "Bearer " + marker)
                if scheme == "https":
                    # Before the local CA is trusted, TLS must fail without a request.
                    await send(c, "api_probe", api=api, status=400)
                    monkeypatch.setenv("SSL_CERT_FILE", str(cert))
                else:
                    denied = await send(c, "api_probe", api={**api, "url": "/echo/extra"}, status=400)
                    assert denied["error"]["code"] == "api_auth_requires_tls"
                assert not hits
                discovered = await send(c, "api_probe", api=api, discover=True)
                assert marker not in str(discovered)
                assert set(discovered["result"]["observed"]) == {"owner", "note", "tracking"}
                assert discovered["result"]["observed"]["note"] == "[가림]"
                registered = (await send(c, "api_save", api=api))["api"]
                checked = await send(
                    c, "api_test", api_id=registered["id"], version=1, expected_revision=1, transient=True
                )
                assert checked["result"]["items"][0]["row"] == {"owner": "담당자", "note": "[가림]"}
                denied = await send(c, "api_probe", api={**api, "url": "/denied"}, status=400)
                assert "HTTP 403" in denied["error"]["message"]
                redirect = await send(c, "api_probe", api={**api, "url": "/redirect"}, status=400)
                assert redirect["error"]["code"] == "api_redirect_refused"
                cfg.pop("http_credential_routes", None)
                monkeypatch.setenv(
                    "EES_WORK_API_SERVICES",
                    json.dumps({sid: {**cfg, "base_url": base.replace("https:", "http:")}}),
                )
                clear = await send(c, "api_probe", api=api, status=400)
                assert clear["error"]["code"] == "api_auth_requires_tls"
                assert hits == [("/factory/" + path, True) for path in ("echo", "echo", "denied", "redirect")]
                assert marker not in str(checked)
                assert marker.encode() not in (root / WORK).read_bytes()
        finally:
            server.shutdown()
            thread.join()


@pytest.mark.anyio
@pytest.mark.parametrize("single", [False, True], ids=["connections", "binding"])
@pytest.mark.parametrize("missing", [False, True], ids=["complete", "blank"])
async def test_published_read_uses_the_participants_own_grant(tmp_path, monkeypatch, provider, single, missing):
    from .test_starters import get

    base, hits = provider
    root = tmp_path / "team"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    async with client_for(app) as admin, client_for(app) as staff:
        owner = await sign_in(admin, EMAIL, password)
        user = await add_user(admin)
        await activate(staff, user)
        await send(
            admin,
            "save_access",
            principal_kind="user",
            principal_id=user["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        service = (await send(admin, "api_service_save", service={"name": "EMS"}))["service"]["id"]

        def allow(actor):
            monkeypatch.setenv(
                "EES_WORK_API_SERVICES", json.dumps({service: {"base_url": base, "actor_ids": [actor["id"]]}})
            )

        allow(owner)
        plant = "P04" if missing else "P02"
        doc = await send(admin, "api_import_preview", source_text=json.dumps(plant_doc()), service_id=service)
        saved = (await send(admin, "api_save", api={**doc["operations"][0], "service_id": service}))["api"]
        link = dict(
            id="link",
            operation_id=saved["id"],
            version=1,
            inputs={"plantCd": {"constant": plant}},
            outputs=["eqId"],
            output_labels={"eqId": "확인할 설비"},
        )
        nodes = {
            "p": dict(id="p", type="p", name="공장 상태 점검", parent=None, children=["s"], deps=[]),
            "s": dict(id="s", type="t", name="대상 확인", parent="p", children=["check"], deps=[]),
            "check": dict(
                id="check",
                type="j",
                name="점검할 설비 조회",
                parent="s",
                children=[],
                deps=[],
                mode="tool",
                result_block="human_confirm",
                human_confirmation=False,
                api_connections=[link],
                requested_outputs=["확인할 설비"],
            ),
        }
        if single:
            del nodes["check"]["api_connections"]
            nodes["check"]["api_binding"] = {k: v for k, v in link.items() if k not in {"id", "output_labels"}}
            nodes["check"]["requested_outputs"] = ["설비 ID"]
        definition = dict(
            name=nodes["p"]["name"],
            category="ops",
            system_id="EMS",
            nodes=nodes,
            execution_scope="system",
            job_order="sequential",
        )
        draft = await send(admin, "create_workflow", definition=definition, system_id="EMS")
        key = draft["workflow_id"]
        await send(admin, "validate_workflow", workflow_id=key, expected_revision=draft["revision"])
        published = await send(admin, "publish_workflow", workflow_id=key, expected_revision=draft["revision"])
        started = await send(
            staff, "start_run", workflow_id=key, version=1, expected_revision=published["revision"], inputs={}
        )
        params = dict(run_id=started["run_id"], job_id="check", expected_revision=1)
        await send(staff, "execute_job", **params, status=403)
        assert not hits
        allow(user)
        await send(
            staff,
            "api_test",
            api_id=saved["id"],
            version=1,
            expected_revision=1,
            arguments={"plantCd": "P02"},
            status=403,
        )
        assert not hits
        attempt = (await send(staff, "execute_job", **params, status=400 if missing else 200))["attempt"]
        assert hits == [f"/ems/equipment?plantCd={plant}"]
        label = "설비 ID" if single else "확인할 설비"
        result = attempt["result"] if single else attempt["result"]["connections"][0]
        assert result["field_labels"] == {"eqId": label}
        assert result["items"][0]["row"] == {"eqId": "EQ-302"}
        if missing:
            assert attempt["status"] == "failed"
            assert attempt["result"]["error"]["code"] == "api_result_missing"
            assert label in attempt["result"]["error"]["message"]
        else:
            assert attempt["status"] == "succeeded"
        allow(owner)
        view = await get(staff, "workspace?run_id=" + started["run_id"])
        assert view["run"]["attempts"][0]["result"] is None
        assert len(hits) == 1


@pytest.mark.anyio
async def test_yaml_query_codes_dates_and_booleans_reach_the_provider_unchanged(tmp_path, monkeypatch, provider):
    base, hits = provider
    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    document = """
openapi: 3.1.0
info: {title: 상태 조회, version: "1"}
paths:
  /equipment:
    get:
      summary: 공장 상태 조회
      parameters:
        - name: plantCd
          in: query
          required: true
          schema: {title: 공장, type: string}
        - name: day
          in: query
          required: true
          schema: {title: 기준일, type: string, format: date}
        - name: shift
          in: query
          schema: {title: 근무조, type: integer, enum: [0, 1]}
          examples:
            night: {value: 0, summary: 야간}
        - name: includeClosed
          in: query
          schema: {title: 종료 건 포함, type: boolean}
      responses:
        200:
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  items:
                    type: array
                    items:
                      type: object
                      properties:
                        eqId: {type: string, title: 설비 ID}
                        name: {type: [string, "null"], title: 설비명}
"""
    async with client_for(app) as admin:
        user = await sign_in(admin, EMAIL, password)
        service = (await send(admin, "api_service_save", service={"name": "보전"}))["service"]["id"]
        monkeypatch.setenv(
            "EES_WORK_API_SERVICES", json.dumps({service: {"base_url": base, "actor_ids": [user["id"]]}})
        )
        doc = await send(admin, "api_import_preview", source_text=document, service_id=service)
        op = {**doc["operations"][0], "service_id": service}
        assert op["inputs"][1]["format"] == "date"
        assert op["inputs"][2]["aliases"] == [{"value": 0, "text": "야간"}]
        assert op["fields"][1]["nullable"]
        args = {"plantCd": "P02", "day": "2028-02-29", "shift": 0, "includeClosed": False}
        for invalid in ({"shift": 2}, {"day": "2026-02-29"}, {"includeClosed": "false"}):
            await send(admin, "api_probe", api=op, arguments={**args, **invalid}, status=400)
        assert not hits
        result = (await send(admin, "api_probe", api=op, arguments=args))["result"]
        assert result["items"][0]["row"] == {"eqId": "EQ-302", "name": "중간 검사기"}
        assert hits == ["/ems/equipment?plantCd=P02&day=2028-02-29&shift=0&includeClosed=false"]
