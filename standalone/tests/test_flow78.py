"""78. Browser-sized API contracts, actual requests to an isolated loopback fixture."""

import base64
import hashlib
import json
import secrets
from copy import deepcopy
from email import policy
from email.parser import BytesParser

import pytest

from ees.app import create_app
from ees.engine import api_http, routing
from ees.engine.workspace import _copy_definition_nodes, definition_check
from ees.install import install

from .legacy_connections import legacy_draft
from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_api76 import plant_doc
from .test_starters import get

pytestmark = pytest.mark.anyio


def procedure(source, target, per="unique"):
    first = dict(
        id="state",
        operation_id=source,
        version=1,
        inputs={"plantCd": {"input": "plant"}},
        outputs=["eqId", "name", "status"],
    )
    ref = dict(job_id="lookup", connection_id="state", mode="each", field="eqId")
    second = dict(
        id="history",
        operation_id=target,
        version=1,
        inputs={"eqId": {"result": ref}},
        outputs=["task", "eqId"],
        per=per,
    )
    rule = dict(field="status", op="eq", value="정비", match="any", to="collect")
    route = dict(mode="branch", connection_id="state", rules=[rule], otherwise="", empty="review", fail="review")
    nodes = {}

    def add(key, title, kind, parent, children=(), **props):
        nodes[key] = dict(id=key, name=title, type=kind, parent=parent, children=list(children), deps=[], **props)

    add("root", "설비 이상 점검", "p", None, ["inspect", "act"])
    add("inspect", "가동 상태 확인", "t", "root", ["lookup"])
    add("act", "이상 대응 및 확인", "t", "root", ["collect", "review"])
    add(
        "lookup",
        "설비 상태 조회",
        "j",
        "inspect",
        mode="tool",
        human_confirmation=False,
        result_block="human_confirm",
        inputs=[dict(id="plant", label="공장", type="text", required=True)],
        api_connections=[first],
        route=route,
    )
    add(
        "collect",
        "이력 조회",
        "j",
        "act",
        mode="tool",
        human_confirmation=False,
        result_block="human_confirm",
        api_connections=[second],
        route={"mode": "end"},
        local_result=True,
    )
    nodes["collect"].update(deps=["lookup"], connection_deps=["lookup"])
    add("review", "담당자 확인", "j", "act", mode="human", result_block="human_confirm", human_confirmation=True)
    return dict(
        name=nodes["root"]["name"],
        category="incident",
        system_id="EMS",
        nodes=nodes,
        execution_scope="system",
        job_order="sequential",
    )


@pytest.fixture
async def flow(tmp_path, monkeypatch, provider):
    base, hits = provider
    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    app = create_app(root, HOST)
    async with client_for(app) as client:
        await sign_in(client, EMAIL, password)
        sid = (await send(client, "api_service_save", service={"name": "EMS"}))["service"]["id"]
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: {"base_url": base}}))
        preview = await send(client, "api_import_preview", source_text=json.dumps(plant_doc()), service_id=sid)
        first = (await send(client, "api_save", api=dict(preview["operations"][0], service_id=sid)))["api"]
        history = dict(
            name="이력 조회",
            method="GET",
            purpose="보전",
            service_id=sid,
            url="/history",
            result_path="items",
            inputs=[{"name": "eqId", "label": "설비 ID", "type": "string", "in": "query", "required": True}],
            fields=[{"path": "eqId", "label": "설비 ID"}, {"path": "task", "label": "보전 이력"}],
        )
        second = (await send(client, "api_save", api=history))["api"]
        yield client, hits, procedure(first["id"], second["id"])


async def publish(client, definition, *, legacy_work=None):
    draft = (
        legacy_draft(legacy_work, definition)
        if legacy_work is not None
        else await send(client, "create_workflow", definition=definition, system_id="EMS")
    )
    key = draft["workflow_id"]
    info = dict(workflow_id=key, expected_revision=draft["revision"])
    await send(client, "validate_workflow", **info)
    published = await send(client, "publish_workflow", **info)
    return dict(workflow_id=key, expected_revision=published["revision"])


async def start(client, definition, plant="P01", *, legacy_work=None):
    published = await publish(client, definition, legacy_work=legacy_work)
    return (await send(client, "start_run", **published, version=1, inputs={"plant": plant} if plant else {}))[
        "run"
    ]


async def read(client, run, job, status=200, **extra):
    await send(
        client,
        "execute_job",
        run_id=run["id"],
        expected_revision=run["revision"],
        job_id=job,
        status=status,
        **extra,
    )
    return (await get(client, "workspace?run_id=" + run["id"]))["run"]


async def change(client, run, action, **params):
    return (await send(client, action, run_id=run["id"], expected_revision=run["revision"], **params))["run"]


async def test_routing_evidence_and_reselect_after_input_change(flow):
    c, hits, definition = flow
    route = definition["nodes"]["lookup"]["route"]
    route["rules"].insert(0, dict(field="", op="gte", value=2, match="any", to="collect"))
    run = await start(c, definition)
    assert run["path"]["current"] == "lookup"
    graph = await get(c, "graph")
    public = next(w for w in graph["workflows"] if w["name"] == definition["name"])
    paths = public["stages"][0]["jobs"][0]["outcomes"]
    assert paths[0] == {"via": "match", "rule": 1, "to": "collect"}
    assert paths[-1] == {"via": "fail", "to": "review"} and "정비" not in str(paths)
    assert public["stages"][1]["jobs"][0]["local_result"] is True
    await send(c, "human_confirm", run_id=run["id"], job_id="review", expected_revision=1, status=400)
    assert not hits
    assert graph["runs"][0]["current_job"] == "lookup"
    run = await read(c, run, "lookup")
    assert (await get(c, "graph"))["runs"][0]["current_job"] == "collect"
    assert run["path"]["receipts"][0]["rule"] == 1
    assert run["path"]["current"] == "collect"
    run = await read(c, run, "collect")
    assert run["path"]["skipped"] == ["review"]
    assert run["jobs"]["review"]["status"] == "excluded" and run["progress"]["remaining"] == 0
    assert len(hits) == 3
    # The input edit invalidates both the receipt and downstream evidence.
    run = await change(c, run, "save_inputs", inputs={"plant": "P03"})
    assert run["path"]["current"] == "lookup" and not run["path"]["receipts"]
    run = await read(c, run, "lookup")
    assert run["path"]["receipts"][0]["via"] == "empty"
    assert run["path"]["current"] == "review"
    assert run["jobs"]["collect"]["status"] == "excluded"
    await send(c, "close_run", run_id=run["id"], expected_revision=run["revision"], status=400)
    run = await change(c, run, "human_confirm", job_id="review", verdict="completed")
    assert (await change(c, run, "close_run"))["status"] == "completed"
    assert len(hits) == 4


async def test_end_local_clone_and_missing_source(flow):
    c, hits, definition = flow
    nodes = definition["nodes"]
    clone = _copy_definition_nodes({**definition, "id": "demo"})
    assert not definition_check(clone)[0]
    assert "review" not in str([n.get("route") for n in clone["nodes"].values()])
    nodes["lookup"]["route"]["empty"] = "collect"
    assert definition_check({**definition, "id": "demo"})[0]
    nodes["lookup"]["route"] = {"mode": "end"}
    await send(c, "create_workflow", definition=definition, system_id="EMS", status=400)
    link = nodes["collect"]["api_connections"][0]
    link["inputs"] = {"eqId": {"constant": "EQ-104"}}
    del link["per"]
    nodes["collect"].update(deps=[], connection_deps=[])
    nodes["lookup"]["local_result"] = True
    run = await read(c, await start(c, definition), "lookup")
    assert run["path"]["skipped"] == ["collect", "review"]
    assert len(run["attempts"][0]["result"]["connections"][0]["items"]) == 2
    assert (await change(c, run, "close_run"))["progress"]["remaining"] == 0 and len(hits) == 1


async def test_known_failure_routes_unknown_and_partial_stop(flow):
    c, hits, definition = flow
    source = definition["nodes"]["lookup"]
    assert routing.decide(source, "failed", {"status": "failed", "error": {"code": "api_input_required"}}) is None
    assert routing.decide(source, "unknown", {}) is None
    assert routing.decide(source, "partial", {}) is None
    api_id = source["api_connections"][0]["operation_id"]
    api = next(a for a in (await get(c, "catalog"))["api_catalog"]["apis"] if a["id"] == api_id)
    api.update(url="/unavailable", source_path="/unavailable")
    changed = (await send(c, "api_save", expected_revision=api["revision"], api=api))["api"]
    source["api_connections"][0]["version"] = changed["version"]
    run = await read(c, await start(c, definition), "lookup", status=400)
    assert run["jobs"]["lookup"]["status"] == "failed"
    assert run["path"]["handled"] == ["lookup"] and run["path"]["current"] == "review"
    assert run["jobs"]["collect"]["status"] == "excluded"
    run = await change(c, run, "human_confirm", job_id="review", verdict="completed")
    assert (await change(c, run, "close_run"))["status"] == "completed"
    assert run["progress"]["completed"] == 1 and run["progress"]["handled"] == 1
    assert len(hits) == 1


@pytest.mark.parametrize("kind,scope_id", [("job", "collect"), ("stage", "act")])
async def test_scoped_try_replaces_only_external_ports_and_limits_calls(flow, kind, scope_id):
    c, hits, definition = flow
    draft = await send(c, "create_workflow", definition=definition, system_id="EMS")
    window = secrets.token_urlsafe()
    target = {
        "workflow_id": draft["workflow_id"],
        "try_window": window,
        "trial_scope": dict(kind=kind, id=scope_id),
    }
    for invalid in [
        {"id": scope_id, "kind": kind, "inputs": {}},
        {"kind": "job", "id": "act"},
        {"kind": "stage", "id": "missing"},
    ]:
        await send(c, "try_open", **{**target, "trial_scope": invalid}, status=400)
    run = (await send(c, "try_open", **target))["run"]
    assert run["jobs"]["lookup"]["status"] == "excluded"
    fields = run["definition"]["nodes"]["collect"]["inputs"]
    assert len(fields) == 1 and fields[0]["trial_source"]["job_id"] == "lookup"
    assert (await c.post("/api/trial", json={**target, "try_window": secrets.token_urlsafe()})).json()[
        "try"
    ] is None
    assert (await c.post("/api/trial", json={**target, "trial_scope": None})).json()["try"] is None
    rows = [{"line": i, "values": {"c1": "EQ-104"}} for i in [4, 7]]
    run = await change(c, run, "save_inputs", inputs={fields[0]["id"]: rows}, try_window=window)
    params = dict(run_id=run["id"], expected_revision=run["revision"], try_window=window)
    await send(c, "execute_job", job_id="lookup", status=400, **params)
    assert not hits
    await send(c, "execute_job", job_id="collect", **params)
    run = (await c.post("/api/trial", json=target)).json()["try"]
    assert len(hits) == 1 and "history" in hits[0]
    req = run["attempts"][0]["result"]["connections"][0]["requests"][0]
    assert req["source_rows"]["eqId"] == ["line:4", "line:7"]
    assert run["path"]["current"] == ""
    fresh = await get(c, "workspace?workflow_id=" + target["workflow_id"])
    assert "result" in fresh["workflow"]["draft"]["nodes"]["collect"]["api_connections"][0]["inputs"]["eqId"]


async def test_reject_bad_conditions_before_sending(flow):
    c, hits, definition = flow
    for bad in ({"to": "lookup"}, {"value": True}, {"field": "invisible"}, {"match": "first"}, {"op": "gt"}):
        attempt = deepcopy(definition)
        attempt["nodes"]["lookup"]["route"]["rules"][0].update(bad)
        await send(c, "create_workflow", definition=attempt, system_id="EMS", status=400)
    assert not hits


def one_job(definition, key, task):
    nodes = definition["nodes"]
    definition["nodes"] = {
        "root": dict(nodes["root"], children=["inspect"]),
        "inspect": dict(nodes["inspect"], children=[key]),
        key: dict(task, parent="inspect", deps=[], connection_deps=[]),
    }
    return definition


async def test_table_mapping_preserves_original_lines_and_caps_before_http(flow):
    c, hits, definition = flow
    job = definition["nodes"]["collect"]
    job["inputs"] = [
        dict(
            id="table",
            label="점검표",
            type="list",
            required=True,
            columns=[dict(key="id", label="설비 번호", type="string")],
        )
    ]
    job["api_connections"][0]["inputs"] = {"eqId": {"table": {"input": "table", "field": "id", "mode": "each"}}}
    run = await start(c, one_job(definition, "collect", job), None)
    rows = [{"line": i, "values": {"id": v}} for i, v in [(1, "EQ-104"), (4, "EQ-104"), (7, "EQ-107")]]
    for invalid in [rows[:1] * 2, [{"line": 1, "values": {"id": 123}}], [{"line": 1, "values": {"id": ""}}]]:
        await send(c, "save_inputs", expected_revision=1, run_id=run["id"], inputs={"table": invalid}, status=400)
    run = await change(c, run, "save_inputs", inputs={"table": rows})
    assert not hits
    run = await read(c, run, "collect")
    data = run["attempts"][0]["result"]["connections"][0]
    assert len(hits) == len(data["requests"]) == 2
    assert data["requests"][0]["source_rows"]["eqId"] == ["line:1", "line:4"]
    assert data["requests"][1]["source_rows"]["eqId"] == ["line:7"]


def files(purpose):
    return dict(
        id="attachments",
        name="확인할 파일",
        type="files",
        purpose=purpose,
        required=True,
        extensions=["txt", "log"],
        max_files=2,
    )


async def upload(c, run, name="설비.log", status=200, *, raw=b"SYNTHETIC E104\n", **kwargs):
    response = await c.post(
        "/api/files",
        json=dict(
            action="upload",
            run_id=run["id"],
            field_id="attachments",
            expected_revision=run["revision"],
            name=name,
            content=base64.b64encode(raw).decode(),
            **kwargs,
        ),
    )
    assert response.status_code == status, response.text[:200]
    return response.json()


async def test_evidence_files_private_ids_cannot_move_or_hide_in_definition(flow):
    c, hits, definition = flow
    task = definition["nodes"]["review"]
    task["inputs"] = [files("evidence")]
    single = one_job(definition, "review", task)
    run = await start(c, single, plant="")
    other = await start(c, dict(single, name="다른 증빙 절차"), plant="")
    for name in ["../../test.log", "untrusted.html", "a\nname.txt"]:
        await upload(c, run, name, status=400)
    item = await upload(c, run)
    assert item == await upload(c, run) and "content" not in item
    for target, bad in [(other, item), (run, dict(item, name="forged.txt"))]:
        await send(
            c, "save_inputs", run_id=target["id"], expected_revision=1, inputs={"attachments": [bad]}, status=400
        )
    run = await change(c, run, "save_inputs", inputs={"attachments": [item]})
    download = dict(action="download", field_id="attachments", id=item["id"])
    assert (await c.post("/api/files", json=dict(download, run_id=other["id"]))).status_code == 403
    res = (await c.post("/api/files", json=dict(download, run_id=run["id"]))).json()
    assert base64.b64decode(res["content"]) == b"SYNTHETIC E104\n"
    run = await change(c, run, "human_confirm", job_id="review", verdict="completed")
    assert "SYNTHETIC" not in str(run) and not hits
    assert (await change(c, run, "close_run"))["status"] == "completed"


@pytest.fixture
async def analysis_flow(flow, monkeypatch, provider):
    c, hits, definition = flow
    sid = (await send(c, "api_service_save", service={"name": "진단"}))["service"]["id"]
    base, _ = provider
    grant = {"base_url": base}
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: grant}))
    api = dict(
        service_id=sid,
        name="로그 분석",
        purpose="오류 조회",
        url="/analyze",
        method="POST",
        inputs=[
            {"name": "files", "in": "file", "required": True, "type": "array"},
            {"name": "device", "in": "body", "required": True, "type": "string"},
        ],
        fields=[{"path": "code", "label": "오류 코드"}, {"path": "report", "label": "보고서"}],
        result_path="items",
    )
    op = (await send(c, "api_save", api=api))["api"]
    task = definition["nodes"]["lookup"]
    task.update(
        inputs=[files("analysis")],
        route={"mode": "end"},
        api_connections=[
            dict(
                id="log",
                operation_id=op["id"],
                version=1,
                inputs={"files": {"input": "attachments"}, "device": {"constant": "EQ-0007"}},
                outputs=["code", "report"],
            )
        ],
    )
    return c, hits, definition, grant, api


@pytest.mark.parametrize("code", [422, 503, None])
async def test_analysis_routes_only_on_confirmed_http_failure(analysis_flow, monkeypatch, code):
    c, _, definition, grant, api = analysis_flow
    grant["file_read_paths"] = ["/analyze"]
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({api["service_id"]: grant}))
    nodes = definition["nodes"]
    del nodes["collect"]
    nodes["act"]["children"] = ["review"]
    nodes["lookup"]["route"] = dict(mode="next", connection_id="log", next="", empty="", fail="review")

    def exchange(origin, method, path, headers, body):
        assert method == "POST" and path == "/ems/analyze" and b"SYNTHETIC E104" in body
        if code is None:
            raise api_http.WorkflowError("api_io_unknown", "응답을 확인할 수 없습니다.")
        return code, b""

    monkeypatch.setattr(api_http, "_exchange", exchange)
    run = await start(c, definition, None)
    run = await change(c, run, "save_inputs", inputs={"attachments": [await upload(c, run)]})
    run = await read(c, run, "lookup", status=400, confirm_file_send=True)
    request = run["attempts"][0]["result"]["connections"][0]["requests"][0]
    if code is None:
        assert request["status"] == "unknown"
        assert run["path"]["current"] == "lookup" and not run["path"]["handled"]
    else:
        assert request["status"] == "failed" and request["http_status"] == code
        assert run["path"]["current"] == "review" and run["path"]["handled"] == ["lookup"]


def test_write_post_server_error_stays_unknown():
    result = api_http._project_response({"method": "POST", "inputs": []}, [], "POST", 503, b"", (), {})
    assert result["status"] == "unknown"


async def test_analysis_requires_operator_path_and_explicit_send(analysis_flow, monkeypatch):
    c, hits, definition, grant, api = analysis_flow
    sid = api["service_id"]
    for path in ("/../analyze", "/v1/./analyze", "/a//b", "/analyze?run=true", "/analyze/{part}"):
        await send(c, "api_save", api=dict(api, url=path), status=400)
    task = definition["nodes"]["lookup"]
    run = await start(c, one_job(definition, "lookup", task), None)
    first, second = await upload(c, run), await upload(c, run, "점검.txt")
    run = await change(c, run, "save_inputs", inputs={"attachments": [first, second]})
    params = dict(run_id=run["id"], job_id="lookup", expected_revision=run["revision"])
    await send(c, "execute_job", status=400, confirm_file_send=True, **params)
    grant["file_read_paths"] = ["/analyze"]
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: grant}))
    await send(c, "execute_job", status=400, **params)
    assert not hits
    run = await read(c, run, "lookup", confirm_file_send=True)
    ((path, kind, body),) = hits
    assert path == "/ems/analyze" and kind.startswith("multipart/form-data; boundary=")
    assert body.count(b"SYNTHETIC E104") == 2 and b"EQ-0007" in body
    assert b'name="files"' in body and b'name="device"' in body
    assert "SYNTHETIC" not in str(run)
    assert run["attempts"][0]["result"]["connections"][0]["items"][0]["row"]["code"] == "E104"


@pytest.mark.parametrize(
    "extensions,name",
    [(["xlsx"], "문서.XLSX"), (["*"], "보호된 문서.xlsx"), (["*"], "content.bin"), (["*"], "document")],
)
async def test_external_file_only_preserves_opaque_bytes(flow, provider, monkeypatch, extensions, name):
    c, hits, definition = flow
    sid = (await send(c, "api_service_save", service={"name": "문서 접수"}))["service"]["id"]
    grant = {"base_url": provider[0], "post_read_paths": ["/analyze"]}
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: grant}))
    api = dict(
        service_id=sid,
        name="문서 확인",
        purpose="문서의 확인 결과를 조회합니다.",
        method="POST",
        url="/analyze",
        inputs=[{"name": "files", "wire_name": "sourceFile", "in": "file", "required": True, "type": "array"}],
        fields=[{"path": "code", "label": "결과 코드"}],
        result_path="items",
    )
    op = (await send(c, "api_save", api=api))["api"]
    task = definition["nodes"]["lookup"]
    task["inputs"] = [dict(files("analysis"), extensions=extensions, max_files=1)]
    task["route"] = {"mode": "end"}
    task["api_connections"][0].update(
        operation_id=op["id"], inputs={"files": {"input": "attachments"}}, outputs=["code"]
    )
    run = await start(c, one_job(definition, "lookup", task), None)

    # Opaque compound-file signature and arbitrary binary data. No workbook parser can read it.
    raw = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1\x00EncryptedPackage\xff" + bytes(range(256)) + b"\r\n"
    for invalid in ("../invalid.xlsx", 'file".xlsx', "file\r\n.xlsx", ".hidden", "name."):
        await upload(c, run, invalid, raw=raw, status=400)
    await upload(c, run, name, raw=b"", status=400)
    if extensions == ["xlsx"]:
        await upload(c, run, "other.bin", raw=raw, status=400)
    item = await upload(c, run, name, raw=raw)
    assert item["name"] == name and item["size"] == len(raw)
    assert item["sha256"] == hashlib.sha256(raw).hexdigest() and "content" not in item
    run = await change(c, run, "save_inputs", inputs={"attachments": [item]})
    args = dict(run_id=run["id"], job_id="lookup", expected_revision=run["revision"])
    denied = await send(c, "execute_job", status=400, confirm_file_send=True, **args)
    assert denied["error"]["code"] == "file_service_unconfigured"
    grant["file_read_paths"] = ["/analyze"]
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: dict(grant, actor_ids=[])}))
    await send(c, "execute_job", status=403, confirm_file_send=True, **args)
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: grant}))
    missing = await send(c, "execute_job", status=400, **args)
    assert missing["error"]["code"] == "file_confirmation_required"
    assert not hits

    run = await read(c, run, "lookup", confirm_file_send=True)
    ((path, kind, body),) = hits
    assert path == "/ems/analyze" and kind.startswith("multipart/form-data; boundary=")
    message = BytesParser(policy=policy.default).parsebytes(f"Content-Type: {kind}\r\n\r\n".encode() + body)
    (file,) = message.iter_parts()
    assert file.get_param("name", header="content-disposition") == "sourceFile"
    assert file.get_filename() == name and file.get_payload(decode=True) == raw
    assert base64.b64encode(raw).decode() not in str(run)
    assert run["attempts"][0]["result"]["connections"][0]["items"][0]["row"]["code"] == "E104"


async def test_evidence_cannot_opt_in_to_opaque_external_upload(flow):
    c, hits, definition = flow
    task = definition["nodes"]["review"]
    task["inputs"] = [dict(files("evidence"), extensions=["*"])]
    single = one_job(definition, "review", task)
    await send(c, "create_workflow", definition=single, system_id="EMS", status=400)
    single["nodes"]["review"]["inputs"][0]["extensions"] = ["xlsx", "txt"]
    run = await start(c, single, None)
    for name in ("file.xlsx", "file.txt"):
        await upload(c, run, name, raw=b"\xd0\xcf\x11\xe0\x00", status=400, purpose="analysis")
    assert not hits


async def test_attachment_visibility_follows_run_access_and_attached_evidence(site):
    app, _, password = site
    definition = procedure("", "")
    review = definition["nodes"]["review"]
    review["inputs"] = [files("evidence")]
    async with client_for(app) as owner, client_for(app) as viewer:
        await sign_in(owner, EMAIL, password)
        invite = await add_user(owner)
        await activate(viewer, invite)
        run = await start(owner, one_job(definition, "review", review), None)
        selected = await upload(owner, run)
        other = await upload(owner, run, "교체.log")
        run = await change(owner, run, "save_inputs", inputs={"attachments": [selected]})
        args = dict(action="download", field_id="attachments", id=selected["id"], run_id=run["id"])
        assert (await viewer.post("/api/files", json=args)).status_code == 403
        assert not (await get(viewer, "graph"))["runs"]
        team = {"name": "확인 팀", "members": [invite["id"]], "expected_revision": 0}
        group = (await owner.post("/api/admin/group", json=team)).json()["id"]
        await send(
            owner,
            "save_access",
            principal_kind="group",
            principal_id=group,
            roles=["viewer"],
            system_id="EMS",
            factory_id="*",
        )
        (entry,) = (await get(viewer, "graph"))["runs"]
        assert not entry["can_write"] and entry["id"] == run["id"]
        response = await viewer.post("/api/files", json=args)
        assert response.status_code == 200
        assert base64.b64decode(response.json()["content"]) == b"SYNTHETIC E104\n"
        assert (await viewer.post("/api/files", json=dict(args, id=other["id"]))).status_code == 403
        await upload(viewer, run, status=403)
        owner.headers.pop("x-ees-csrf")
        assert (await owner.post("/api/files", json=args)).status_code == 401


async def test_table_batch_sends_one_query_and_keeps_every_source_row(flow):
    c, hits, definition = flow
    source = definition["nodes"]["collect"]
    previous = source["api_connections"][0]["operation_id"]
    old = next(a for a in (await get(c, "catalog"))["api_catalog"]["apis"] if a["id"] == previous)
    old["inputs"][0]["type"] = "array"
    updated = (await send(c, "api_save", expected_revision=old["revision"], api=old))["api"]
    source["inputs"] = [
        dict(id="table", type="list", required=True, columns=[dict(key="id", label="설비 ID", type="string")])
    ]
    link = source["api_connections"][0]
    del link["per"]
    link.update(
        version=updated["version"], inputs={"eqId": {"table": {"input": "table", "field": "id", "mode": "batch"}}}
    )
    run = await start(c, one_job(definition, "collect", source), None)
    rows = [
        {"line": line, "values": {"id": device}} for line, device in [(4, "EQ-104"), (7, "EQ-107"), (9, "EQ-104")]
    ]
    run = await change(c, run, "save_inputs", inputs={"table": rows})
    run = await read(c, run, "collect")
    assert hits == ["/ems/history?eqId=EQ-104&eqId=EQ-107&eqId=EQ-104"]
    data = run["attempts"][0]["result"]["connections"][0]
    assert data["requests"][0]["source_rows"]["eqId"] == ["line:4", "line:7", "line:9"]


async def test_review_gates_branch_and_prevents_later_upload(flow):
    c, hits, definition = flow
    first = definition["nodes"]["lookup"]
    first["human_confirmation"] = True
    definition["nodes"]["review"]["inputs"] = [files("evidence")]
    run = await start(c, definition)
    await upload(c, run, status=400)
    run = await read(c, run, "lookup")
    assert run["path"]["current"] == "lookup" and not run["path"]["receipts"]
    await read(c, run, "collect", status=400)
    assert run["jobs"]["lookup"]["status"] == "waiting_confirmation"
    attempt = run["attempts"][0]
    run = await change(
        c,
        run,
        "decide",
        job_id="lookup",
        attempt_id=attempt["id"],
        result_revision=attempt["number"],
        verdict="completed",
    )
    assert run["path"]["current"] == "collect"
    await upload(c, run, status=400)
    assert len(hits) == 1


async def test_restart_removes_only_trial_files_and_backup_keeps_attached_evidence(site):
    from ees.install import backup, verify_store

    app, data, password = site
    definition = procedure("", "")
    task = definition["nodes"]["review"]
    task["inputs"] = [files("evidence")]
    async with client_for(app) as owner:
        await sign_in(owner, EMAIL, password)
        run = await start(owner, one_job(definition, "review", task), None)
        saved = await upload(owner, run)
        run = await change(owner, run, "save_inputs", inputs={"attachments": [saved]})
        target = dict(
            workflow_id=run["workflow_id"],
            try_window=secrets.token_urlsafe(),
            trial_scope={"kind": "job", "id": "review"},
        )
        trial = (await send(owner, "try_open", **target))["run"]
        item = await upload(owner, trial, try_window=target["try_window"])
        payload = dict(run_id=trial["id"], action="download", field_id="attachments", id=item["id"])
        assert (await owner.post("/api/files", json=payload)).status_code == 404
        assert verify_store(data)["work_attachments"][0] == 2
        fresh = (await send(owner, "try_restart", run_id=trial["id"], **target))["run"]
        assert fresh["id"] != trial["id"] and "attachments" not in fresh["inputs"]
        assert verify_store(data)["work_attachments"][0] == 1
    copy = data.with_name("backup")
    backup(data, copy)
    assert verify_store(data) == verify_store(copy)
    async with client_for(create_app(copy, HOST)) as client:
        await sign_in(client, EMAIL, password)
        res = await client.post("/api/files", json=dict(payload, run_id=run["id"], id=saved["id"]))
        assert base64.b64decode(res.json()["content"]) == b"SYNTHETIC E104\n"
