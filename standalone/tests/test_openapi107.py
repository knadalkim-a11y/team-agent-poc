"""OpenAPI authoring and actual requests against synthetic services only."""

import json
import secrets
from pathlib import Path

import pytest
import yaml

from ees.app import create_app
from ees.engine import api_http as http
from ees.engine import connections
from ees.engine.api_catalog import normalize
from ees.engine.api_openapi import parse_document
from ees.engine.authoring import WorkflowError
from ees.install import install
from ees.storage import WORK

from .test_accounts import EMAIL, HOST, client_for, send, sign_in

SAMPLE = Path(__file__).parents[1] / "web/src/features/tools/inspection.openapi.json"


def inspection():
    return json.loads(SAMPLE.read_text(encoding="utf-8"))


def compile_op(document):
    return parse_document(json.dumps(document, ensure_ascii=False))["operations"][0]


def post(document):
    return document["paths"]["/api/inspections/search"]["post"]


def media(operation):
    return operation["requestBody"]["content"]["application/json"]


@pytest.mark.parametrize("version", ["3.0.3", "3.0.4", "3.1.0", "3.1.1", "3.2.0"])
def test_platform_export_and_example_boundaries(version):
    doc = inspection()
    doc["openapi"] = version
    result = parse_document(yaml.safe_dump(doc, sort_keys=False, allow_unicode=True))
    assert result["openapi"] == version
    op = compile_op(doc)
    assert result["operations"] == [op]
    assert op["auth_requirements"] == [[{"header": "Authorization", "scheme": "bearer"}]]
    assert op["url"] == "https://ems.example.test/api/inspections/search"
    assert op["operation_key"] == "searchInspections"
    params = op["inputs"]
    assert [(f["label"], f["required"]) for f in params] == [("설비 번호", True), ("점검 유형", False)]
    assert params[0]["hint"] == "설비 명판의 관리 번호"
    assert params[1]["enum"] == ["정기", "수시"]
    preview = op["preview"]
    assert preview["request_examples"] == [
        {"title": "", "values": {"equipmentNo": "EQ-042", "inspectionType": "정기"}}
    ]
    assert [case["code"] for case in preview["response_examples"]] == ["200", "200", "400"]
    assert preview["response_examples"][1]["value"] == {"items": []}
    assert preview["response_examples"][2]["value"]["code"] == "MISSING_INPUT"
    assert op["result_path"] == "items" and [f["label"] for f in op["fields"]] == ["점검일", "점검 결과"]
    spec = normalize({**op, "example": None}, "svc")
    assert not http.is_read(spec)
    assert not any(x in str(spec) for x in ["EQ-042", "2026-06-12", "MISSING_INPUT", "preview"])


def test_input_metadata_and_credential_requirements_do_not_supply_credentials(monkeypatch):
    doc = inspection()
    mode = post(doc).pop("security")
    doc["security"] = mode
    cfg = {"base_url": doc["servers"][0]["url"]}
    actor = {"id": "staff"}
    args = {"equipmentNo": "E-101"}
    api = normalize(compile_op(doc), "ops")
    with pytest.raises(WorkflowError, match="인증 방식"):
        http._target(api, args, cfg, actor)
    marker = secrets.token_urlsafe()
    cfg["credential_headers"] = {"Authorization": "WORKFLOW_TEST_HEADER"}
    monkeypatch.setenv("WORKFLOW_TEST_HEADER", marker)
    with pytest.raises(WorkflowError, match="인증 방식"):
        http._target(api, args, cfg, actor)
    monkeypatch.setenv("WORKFLOW_TEST_HEADER", "Bearer " + marker)
    assert http._target(api, args, cfg, actor)[3]["Authorization"] == "Bearer " + marker
    cfg["user_credential_headers"] = {"another": {"Authorization": "WORKFLOW_TEST_HEADER"}}
    with pytest.raises(WorkflowError, match="현재 사용자"):
        http._target(api, args, cfg, actor)
    cfg["user_credential_headers"]["staff"] = {"Authorization": "WORKFLOW_TEST_HEADER"}
    assert http._target(api, args, cfg, actor)[3]["Authorization"] == "Bearer " + marker
    post(doc)["security"] = []
    assert compile_op(doc)["auth_requirements"] == []
    doc["components"]["securitySchemes"]["other"] = {"type": "apiKey", "in": "header", "name": "X-Auth"}
    post(doc)["security"] = [{"other": []}, {"bearerAuth": []}]
    op = normalize(compile_op(doc), "ops")
    assert http._target(op, args, cfg, actor)[4] == b'{"equipmentNo":"E-101"}'
    post(doc)["security"] = [{"other": [], "bearerAuth": []}]
    with pytest.raises(WorkflowError, match="인증 방식"):
        http._target(normalize(compile_op(doc), "ops"), args, cfg, actor)
    doc["components"]["securitySchemes"]["other"]["in"] = "query"
    assert "인증 방식" in compile_op(doc)["error"]


@pytest.mark.parametrize(
    "bad",
    [
        {"oneOf": [{"type": "string"}, {"type": "integer"}]},
        {"$ref": "https://schema.example.test/field"},
        {"type": "array", "items": {"oneOf": [{"type": "string"}, {"type": "boolean"}]}},
        {"type": "string", "pattern": "(?=unsafe)"},
        {"type": "string", "minLength": 8, "maxLength": 4},
        {"type": "string", "enum": []},
    ],
)
def test_invalid_optional_input_cannot_disappear_from_a_valid_operation(bad):
    doc = inspection()
    media(post(doc))["schema"]["properties"]["optional"] = bad
    doc["paths"]["/other"] = {"get": {"responses": {"204": {"description": "empty"}}}}
    first, second = parse_document(json.dumps(doc))["operations"]
    assert first.get("error") and "error" not in second


@pytest.mark.parametrize(
    "text",
    [
        '{"openapi":"3.0.3","info":{"title":"x","version":"1"},"paths":{},"paths":{}}',
        'openapi: 3.0.3\ninfo: {title: x, version: "1"}\npaths: {}\npaths: {}',
        '{"openapi":"3.9.9","info":{"title":"x","version":"1"},"paths":{}}',
    ],
)
def test_unknown_version_and_duplicate_names_are_rejected(text):
    with pytest.raises(WorkflowError):
        parse_document(text)


def test_named_request_examples_nested_arrays_dates_and_nullable():
    doc = inspection()
    doc["openapi"] = "3.1.1"
    doc["components"]["schemas"] = {
        "Filter": {
            "type": "object",
            "required": ["start", "sites"],
            "additionalProperties": False,
            "properties": {
                "start": {"type": "string", "format": "date"},
                "sites": {"type": "array", "items": {"type": "integer", "minimum": 0}, "minItems": 1},
                "tag": {"type": ["string", "null"], "pattern": "^EQ-[0-9]{3}$"},
            },
        }
    }
    data = {"filter": {"start": "2028-02-29", "sites": [0, 1], "tag": None}, "ready": False}
    operation = post(doc)
    operation["security"] = []
    operation["requestBody"] = {
        "required": True,
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "filter": {"$ref": "#/components/schemas/Filter"},
                        "ready": {"type": "boolean"},
                        "score": {
                            "type": ["integer", "null"],
                            "examples": [0],
                            "minimum": 0,
                            "exclusiveMaximum": 10,
                        },
                        "serverId": {"type": "integer", "readOnly": True},
                    },
                    "required": ["filter", "serverId"],
                },
                "examples": {
                    "sample": {"summary": "전체 조회", "value": data},
                    "more": {"value": {**data, "score": 0}},
                },
            }
        },
    }
    op = compile_op(doc)
    assert "error" not in op
    assert len(op["inputs"]) == 3
    cases = op["preview"]["request_examples"]
    assert cases[0] == {"title": "전체 조회", "values": data}
    assert cases[1]["values"]["score"] == 0
    saved = normalize(op, "service")
    assert saved == normalize(json.loads(json.dumps(saved)), "service")

    def request(**args):
        return json.loads(http._target(saved, args, {"base_url": doc["servers"][0]["url"]}, {})[4])

    assert request(**data) == data
    for score in (0, 9, None):
        assert request(**data, score=score)["score"] == score
    for value in (-1, 10, "3", True):
        with pytest.raises(WorkflowError):
            request(**data, score=value)
    for invalid in (
        {"start": "2027-02-29"},
        {"tag": "invalid"},
        {"sites": [False]},
        {"sites": [-1]},
        {"sites": []},
        {"unknown": False},
    ):
        with pytest.raises(WorkflowError):
            request(filter={**data["filter"], **invalid})
    with pytest.raises(WorkflowError):
        request(filter={"sites": [0]})


def test_parameter_override_and_body_presence_match_wire_protocol():
    doc = inspection()
    op = post(doc)
    op["security"] = []
    op["parameters"] = [
        {
            "name": "equipmentNo",
            "in": "query",
            "example": ["G1", "G2"],
            "schema": {"type": "array", "items": {"type": "string"}},
        },
        {"name": "X-Zone", "in": "header", "schema": {"type": "integer", "example": 0}},
    ]
    op["requestBody"]["required"] = False
    entry = compile_op(doc)
    args = entry["preview"]["request_examples"][0]["values"]
    assert args["body_equipmentNo"] == "EQ-042" and args["X-Zone"] == 0
    cfg = {"base_url": doc["servers"][0]["url"]}
    api = normalize(entry, "ops")
    assert http._target(api, {}, cfg, {})[4] is None
    link = {"inputs": {"inspectionType": {"constant": "정기"}}, "outputs": []}
    with pytest.raises(WorkflowError, match="본문"):
        connections._validate_fields({}, link, {**api, "read_only_post": True}, {}, set())
    with pytest.raises(WorkflowError, match="본문"):
        http._target(api, {"inspectionType": "정기"}, cfg, {})
    _, _, path, headers, body, _ = http._target(api, args, cfg, {})
    assert path.endswith("?equipmentNo=G1&equipmentNo=G2")
    assert headers["X-Zone"] == "0" and json.loads(body) == media(op)["example"]
    op["requestBody"]["required"] = True
    media(op)["schema"].pop("required")
    assert http._target(normalize(compile_op(doc), "ops"), {}, cfg, {})[4] == b"{}"
    op["parameters"][0]["explode"] = False
    assert "error" in compile_op(doc)


@pytest.mark.anyio
async def test_import_does_not_save_raw_content_and_bad_auth_never_dials(tmp_path, provider, monkeypatch):
    base, hits = provider
    password = secrets.token_urlsafe()
    root = tmp_path / "data"
    install(root, EMAIL, password)
    doc = inspection()
    op = post(doc)
    doc["servers"] = [{"url": base}]
    doc["paths"] = {"/analyze": {"post": op}}
    marker = secrets.token_urlsafe()
    doc["info"]["description"] = marker
    async with client_for(create_app(root, HOST)) as client:
        await sign_in(client, EMAIL, password)
        sid = (await send(client, "api_service_save", service={"name": "검사"}))["service"]["id"]
        cfg = {"base_url": base, "post_read_paths": ["/analyze"]}
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: cfg}))

        async def preview():
            result = await send(client, "api_import_preview", source_text=json.dumps(doc))
            assert marker not in str(result)
            return result["operations"][0]

        entry = await preview()
        assert not hits and "error" not in entry
        args = entry["preview"]["request_examples"][0]["values"]
        request = {**entry, "http101": True, "service_id": sid, "read_only_post": True}
        assert (await send(client, "api_probe", api=request, arguments=args, status=400))["error"][
            "code"
        ] == "api_auth_required"
        assert not hits
        op["security"] = []
        media(op)["schema"]["properties"]["equipmentNo"]["pattern"] = "^EQ-[0-9]{3}$"
        request = {
            **(await preview()),
            "service_id": sid,
            "http101": True,
            "read_only_post": True,
            "example": None,
        }
        for bad in ({}, {"equipmentNo": "bad"}, {**args, "inspectionType": "없는 값"}):
            await send(client, "api_probe", api=request, arguments=bad, status=400)
        assert not hits
        await send(client, "api_probe", api=request, arguments=args, discover=True)
        assert len(hits) == 1 and json.loads(hits[0][2]) == args
        saved = (await send(client, "api_save", api=request))["api"]
        for key in ("preview", "request_examples", "response_examples", "EQ-042", marker, "MISSING_INPUT"):
            assert key not in str(saved)
        await send(
            client,
            "api_test",
            api_id=saved["id"],
            version=saved["version"],
            arguments={"equipmentNo": "invalid"},
            status=400,
        )
        assert len(hits) == 1
        assert marker.encode() not in (root / WORK).read_bytes()


def test_generated_fastapi_contract_keeps_nullable_values_and_omits_empty_queries():
    from datetime import date

    from fastapi import FastAPI, Query
    from pydantic import BaseModel, Field

    class Search(BaseModel):
        number: str = Field(title="설비 번호")
        since: date | None = Field(None, title="기준일")
        kinds: list[int] = Field(default_factory=list, title="점검 종류")

    class Inspection(BaseModel):
        performed: date
        details: str | None

    app = FastAPI(servers=[{"url": "https://ems.example.test/v1"}])

    @app.post("/records", summary="점검 기록 조회")
    def search(body: Search, completed: bool | None = Query(None, title="완료 여부")) -> list[Inspection]:
        return []

    generated = app.openapi()
    entry = compile_op(generated)
    assert "error" not in entry
    api = normalize(entry, "svc")
    fields = {p["name"]: p for p in api["inputs"]}
    assert fields["since"]["format"] == "date" and fields["since"]["constraints"]["nullable"]
    assert fields["number"]["required"] and not fields["completed"]["required"]
    assert api["fields"][1]["nullable"] is True
    cfg = {"base_url": generated["servers"][0]["url"]}
    body = {"number": "A-012", "since": None, "kinds": [0, 3]}
    _, _, path, _, payload, _ = http._target(api, body, cfg, {})
    assert path == "/v1/records" and json.loads(payload) == body
    assert http._target(api, {**body, "completed": False}, cfg, {})[2] == "/v1/records?completed=false"
    with pytest.raises(WorkflowError):
        http._target(api, {**body, "completed": None}, cfg, {})
    with pytest.raises(WorkflowError):
        http._target(api, {**body, "since": "2029-02-29"}, cfg, {})


def test_general_unions_and_unencodable_media_are_not_silently_reinterpreted():
    doc = inspection()
    request = media(post(doc))
    request["schema"]["properties"]["other"] = {"anyOf": [{"type": "integer"}, {"type": "string"}]}
    assert "anyOf" in compile_op(doc)["error"]
    del request["schema"]["properties"]["other"]
    post(doc)["requestBody"]["content"] = {"application/vnd.example+json": request}
    assert "application/json" in compile_op(doc)["error"]
    post(doc)["requestBody"]["content"]["application/json"] = request
    post(doc)["parameters"] = [{"name": "plants", "in": "query", "schema": {"type": "array"}}]
    assert "items" in compile_op(doc)["error"]
    post(doc)["parameters"][0]["schema"]["items"] = {"type": "integer"}
    assert compile_op(doc)["inputs"][0]["constraints"]["minItems"] == 1


def test_nullable_entire_json_body_is_not_flattened_into_properties():
    doc = inspection()
    doc["openapi"] = "3.1.1"
    op = post(doc)
    op["security"] = []
    m = media(op)
    m["schema"] = {"anyOf": [{"type": "null"}, m["schema"]]}
    m["example"] = None
    entry = compile_op(doc)
    assert entry["inputs"][0]["whole_body"]
    api = normalize(entry, "svc")
    assert http._target(api, {"body": None}, {"base_url": doc["servers"][0]["url"]}, {})[4] == b"null"


def test_single_nested_list_is_the_row_unit_and_siblings_do_not_get_joined():
    doc = inspection()
    media_type = post(doc)["responses"]["200"]["content"]["application/json"]
    schema = media_type["schema"]
    media_type["schema"] = {
        "type": "object",
        "properties": {"data": schema, "total": {"type": "integer"}},
    }
    for sample in media_type["examples"].values():
        sample["value"] = {"data": sample["value"], "total": len(sample["value"]["items"])}
    api = normalize(compile_op(doc), "service")
    assert api["result_path"] == "data.items"
    assert [f["label"] for f in api["fields"]] == ["점검일", "점검 결과"]
    assert http._project_rows({"data": {"items": []}, "total": 0}, api["result_path"]) == []
    media_type["schema"]["properties"]["other"] = {"type": "array", "items": {"type": "string"}}
    sibling = normalize(compile_op(doc), "service")
    assert sibling["result_path"] == ""
    assert [f["path"] for f in sibling["fields"] if f["type"] == "array"] == ["data.items", "other"]


def test_transport_headers_are_not_business_inputs_and_credentials_are_not_ordinary_headers():
    doc = inspection()
    op = post(doc)
    op["security"] = []
    op["parameters"] = [
        {"in": "header", "name": key, "required": True, "schema": {"type": "string"}}
        for key in ["Content-Type", "aCcEpT", "X-Plant"]
    ]
    entry = compile_op(doc)
    assert [p["name"] for p in entry["inputs"]] == ["X-Plant", "equipmentNo", "inspectionType"]
    args = {"X-Plant": "P01", "equipmentNo": "E-101"}
    headers = http._target(normalize(entry, "svc"), args, {"base_url": doc["servers"][0]["url"]}, {})[3]
    assert headers["Accept"] == headers["Content-Type"] == "application/json"
    assert headers["X-Plant"] == "P01"
    op["parameters"][-1]["name"] = "Authorization"
    assert "securitySchemes" in compile_op(doc)["error"]


def test_published_request_distinguishes_omission_from_an_explicit_nullable_body():
    doc = inspection()
    op = post(doc)
    op["security"] = []
    op["requestBody"]["required"] = False
    payload = media(op)
    payload.pop("example", None)
    payload["schema"] = {
        "type": "object",
        "required": ["ticket"],
        "properties": {
            "ticket": {"type": "string", "nullable": True},
            "note": {"type": "string", "nullable": True},
            "active": {"type": "boolean"},
        },
    }
    saved = normalize(compile_op(doc), "service")
    link = {"inputs": {field["name"]: {"input": field["name"]} for field in saved["inputs"]}}

    def send_body(values):
        [(args, _)] = connections.ReadGroup.arguments(None, link, saved, {}, values, 100)
        return http._target(saved, args, {"base_url": doc["servers"][0]["url"]}, {})[4]

    assert send_body({}) is None
    assert send_body({"note": " ", "active": None}) is None
    with pytest.raises(WorkflowError) as exc:
        send_body({"note": None})
    assert exc.value.code == "api_input_required"
    assert json.loads(send_body({"ticket": None})) == {"ticket": None}
    link["inputs"]["ticket"] = {"constant": None}
    assert json.loads(send_body({"note": None, "active": False})) == {
        "ticket": None,
        "note": None,
        "active": False,
    }
