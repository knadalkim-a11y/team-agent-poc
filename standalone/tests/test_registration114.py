"""Registered text encodings and file declarations at the real loopback HTTP boundary."""

import base64
import json

import pytest

from ees.engine import api_catalog, api_http
from ees.engine.authoring import WorkflowError
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import connect, contract
from .test_file_probe109 import receiver as receiver
from .test_request_bodies109 import FORM_INPUT
from .test_response_flow114 import DOCUMENTS, RULE


def encoded(value):
    return base64.b64encode(value.encode("utf-8")).decode("ascii")


def registration(sid, url):
    title = dict(FORM_INPUT, label="제목", base64=True)
    names = dict(title, label="보고서명", name="form109_2", type="array")
    note = dict(title, label="비고", name="form109_3", required=False)
    inputs = [title, names, note]
    paths = [["title"], ["options", "names"], ["options", "note"]]
    pairs = list(zip(paths, inputs, strict=True))
    return dict(
        contract(sid, url),
        read_only_post=True,
        inputs=inputs,
        request_settings={
            "json": '{"title":null,"options":{"note":null,"names":null},"limit":3}',
            "bindings": [{"path": path, "input": field["name"]} for path, field in pairs],
            "json_fields": [
                {"path": path, "required": field["required"], "schema_type": field["type"]}
                for path, field in pairs
            ],
        },
        fields=[
            dict(path="message", label="결과", type="string", base64=True, required=True),
            dict(path="names", label="분석표 이름", type="array", base64=True, required=True),
            dict(path="note", label="설명", type="string", base64=True, required=False),
        ],
        response_files=[dict(RULE, label="분석표", required=False)],
    )


@pytest.mark.anyio
async def test_registered_text_and_file_fields_survive_reopening_and_a_trial(site, receiver):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        api = registration(await connect(admin, receiver), receiver.url)
        saved = (await send(admin, "api_save", api=api))["api"]
        catalog = (await admin.get("/api/catalog")).json()["api_catalog"]["apis"]
        reopened = next(op for op in catalog if op["id"] == saved["id"])
        assert reopened["fields"] == api["fields"]
        assert reopened["response_files"] == api["response_files"]
        (file,) = reopened["file_outputs"]
        assert file["label"] == "분석표" and file["required"] is False and file["array"] is True
        assert [i["required"] for i in reopened["inputs"]] == [True, True, False]
        assert all(i["base64"] for i in reopened["inputs"])

        title = "점검 결과\n한글"
        names = ["설비 B", "설비 A"]
        wire_names = [encoded(name) for name in names]
        receiver.response_body = json.dumps(
            {"message": encoded("조회 성공"), "names": wire_names, "docs": DOCUMENTS}
        ).encode()
        args = dict(form109_1=title, form109_2=names)
        call = dict(api_id=saved["id"], version=saved["version"], transient=True, inspect=True)
        result = await send(admin, "api_test", **call, arguments=args, file_outputs=[file["path"]])
        wire = {"title": encoded(title), "options": {"names": wire_names}, "limit": 3}
        assert json.loads(receiver.hits[-1][-1]) == result["inspection"]["request"]["body"] == wire
        assert result["result"]["items"][0]["row"] == {"message": "조회 성공", "names": names, "note": None}
        assert [f["base64"] for f in result["inspection"]["files"]] == [d["contentBase64"] for d in DOCUMENTS]

        await send(admin, "api_test", **call, arguments=dict(args, form109_3="재점검"))
        assert json.loads(receiver.hits[-1][-1])["options"]["note"] == encoded("재점검")
        with transaction(root / WORK) as db:
            dump = "\n".join(db.iterdump())
        assert all(text not in dump for text in (encoded(title), names[0], DOCUMENTS[0]["contentBase64"]))


@pytest.mark.anyio
async def test_base64_fields_reject_missing_required_values_and_invalid_encodings(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        api = registration(await connect(admin, receiver), receiver.url)
        saved = (await send(admin, "api_save", api=api))["api"]
        call = dict(api_id=saved["id"], version=saved["version"], transient=True, status=400)
        missing = await send(admin, "api_test", **call, arguments={"form109_2": []})
        assert missing["error"]["code"] == "api_input_required"
        bad = await send(admin, "api_test", **call, arguments={"form109_1": "A", "form109_2": ["B", 1]})
        assert bad["error"]["code"] == "api_input_type"
        assert not receiver.hits

        for body in (
            {"names": []},
            {"message": "not-base64!", "names": []},
            {"message": encoded("완료"), "names": [encoded("A"), "/w=="]},  # invalid UTF-8
            {"message": encoded("완료"), "names": [], "note": "!"},
        ):
            receiver.response_body = json.dumps(body).encode()
            error = await send(admin, "api_test", **call, arguments={"form109_1": "A", "form109_2": []})
            assert error["error"]["code"] == "api_result_mapping_invalid"
        assert len(receiver.hits) == 4


def test_registration_flags_do_not_create_duplicate_file_ports_or_encode_numbers():
    api = registration("service", "https://example.test/reports")
    for changes in (
        dict(response_files=[*api["response_files"], dict(RULE, label="다른 이름", required=True)]),
        dict(fields=[dict(path="count", type="integer", base64=True)]),
        dict(fields=[dict(path="message", required="false")]),
        dict(inputs=[dict(api["inputs"][0], base64=1), *api["inputs"][1:]]),
    ):
        with pytest.raises(WorkflowError):
            api_catalog.normalize({**api, **changes}, "service")


def test_optional_json_omissions_keep_fixed_tokens_whitespace_and_array_positions():
    text = (
        '[\n  {"a":null, "b":null,"value": 1.0000000000000001, "c": null, "keep":null},\n'
        r'  {"text":"\"null\",", "d\"e":null, "precise":1.2300e+10, "f":null, "g":null},'
        '\n  {"h":null}, null\n]'
    )
    paths = [[0, "a"], [0, "b"], [0, "c"], [0, "keep"], [1, 'd"e'], [1, "f"], [1, "g"], [2, "h"]]
    template = {"json": text, "bindings": [dict(path=path, input=path[-1]) for path in paths]}
    assert api_http.render_json(template, {"keep": "한글"}, 4096) == (
        '[\n  {"value": 1.0000000000000001, "keep":"한글"},\n'
        r'  {"text":"\"null\",", "precise":1.2300e+10},'
        "\n  {}, null\n]"
    )
    template["bindings"].append(dict(path=[3], input="missing"))
    with pytest.raises(WorkflowError) as exc:
        api_http.render_json(template, {"keep": "한글"}, 4096)
    assert exc.value.code == "api_input_required"


@pytest.mark.anyio
async def test_nested_optional_inputs_keep_schema_initials_separate_from_trial_and_wire(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        inputs = [
            dict(FORM_INPUT, required=False),
            dict(FORM_INPUT, name="form109_2", type="integer", required=False),
            dict(FORM_INPUT, name="form109_3", type="boolean", required=False),
        ]
        fields = [
            dict(path=["params", "site"], required=True, optional_parents=[1], schema_type="string", initial="A"),
            dict(
                path=["params", "limit"], required=False, optional_parents=[1], schema_type="integer", initial=0
            ),
            dict(path=["all"], required=False, schema_type="boolean", initial=False),
        ]
        settings = {
            "json": '{"params":{"site":null,"limit":null},"all":null,"format":"xlsx"}',
            "json_fields": fields,
            "bindings": [
                dict(path=row["path"], input=slot["name"]) for row, slot in zip(fields, inputs, strict=True)
            ],
        }
        api = dict(
            contract(await connect(admin, receiver), receiver.url),
            read_only_post=True,
            inputs=inputs,
            request_settings=settings,
            result_path="items",
            fields=[{"path": "code", "label": "결과 코드"}],
        )
        trial = dict(form109_1="시험 전용", form109_2=0, form109_3=False)
        await send(admin, "api_probe", api=api, arguments=trial, discover=True)
        assert json.loads(receiver.hits[-1][-1]) == {
            "params": {"site": "시험 전용", "limit": 0},
            "all": False,
            "format": "xlsx",
        }
        saved = (await send(admin, "api_save", api=api))["api"]
        catalog = (await admin.get("/api/catalog")).json()["api_catalog"]["apis"]
        reopened = next(op for op in catalog if op["id"] == saved["id"])
        assert reopened["request_settings"]["json_fields"] == fields
        assert "시험 전용" not in json.dumps(reopened["request_settings"], ensure_ascii=False)
        call = dict(api_id=saved["id"], version=saved["version"])
        await send(admin, "api_test", **call, arguments={})
        assert json.loads(receiver.hits[-1][-1]) == {"format": "xlsx"}
        bad = await send(admin, "api_test", **call, arguments={"form109_2": 7}, status=400)
        assert bad["error"]["code"] == "api_input_required"
        assert len(receiver.hits) == 2
        await send(admin, "api_test", **call, arguments={"form109_1": "B"})
        assert json.loads(receiver.hits[-1][-1]) == {"params": {"site": "B"}, "format": "xlsx"}


def test_nested_omission_keeps_literals_and_only_removes_empty_optional_ancestors():
    paths = [["outer", "inner", "site"], ["outer", "region"], ["last", "choice"]]
    template = {
        "json": r'{"outer":{"inner":{"site":null},"region":null},"literal":"{\"x\":null}",'
        r'"exact":1.2300e+10,"fixed":null,"last":{"choice":null}}',
        "bindings": [dict(path=p, input=p[-1]) for p in paths],
        "json_fields": [
            dict(path=p, required=p[-1] == "site", optional_parents=list(range(1, len(p)))) for p in paths
        ],
    }
    expected = r'"literal":"{\"x\":null}","exact":1.2300e+10,"fixed":null}'
    assert api_http.render_json(template, {}, 4096) == "{" + expected
    assert api_http.render_json(template, {"region": "KR"}, 4096) == '{"outer":{"region":"KR"},' + expected
    template["json"] = template["json"].replace('"site":null', '"site":null,"fixed":null')
    with pytest.raises(WorkflowError) as exc:
        api_http.render_json(template, {}, 4096)
    assert exc.value.code == "api_input_required"


def test_json_initial_is_a_validated_hint_on_a_typed_workflow_input_only():
    api = dict(contract("service", "https://example.test/reports"), inputs=[FORM_INPUT])
    slot = dict(path=["name"], required=True, schema_type="string", initial="A")
    settings = dict(json='{"name":null}', bindings=[dict(path=["name"], input="form109_1")], json_fields=[slot])

    def normalize(inputs, settings):
        return api_catalog.normalize(dict(api, inputs=inputs, request_settings=settings), "service")

    for value in (" ", "x" * 4097, "token=sensitive", "Bearer example", 1, None, [], {"x": 3}):
        with pytest.raises(WorkflowError):
            normalize([FORM_INPUT], dict(settings, json_fields=[dict(slot, initial=value)]))
    for source in (dict(FORM_INPUT, prior=True), dict(FORM_INPUT, base64=True)):
        with pytest.raises(WorkflowError):
            normalize([source], settings)
    with pytest.raises(WorkflowError):
        normalize([], dict(settings, bindings=[]))
    with pytest.raises(WorkflowError):
        normalize(
            [dict(FORM_INPUT, type="integer")],
            dict(settings, json_fields=[dict(slot, schema_type="integer", initial=2**53)]),
        )
