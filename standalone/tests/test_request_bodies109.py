"""Versioned 109 request body formats from direct registration to the loopback receiver."""

import base64
import json
from email import policy
from email.parser import BytesParser
from urllib.parse import parse_qsl
from uuid import uuid4

import pytest

from ees.engine import api_catalog, attachments
from ees.engine.authoring import WorkflowError
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import PROBE, RAW, connect, contract, trial
from .test_file_probe109 import receiver as receiver
from .test_flow78 import change, files, one_job, procedure, read, start, upload

FORM_INPUT = {"in": "body", "type": "string", "name": "form109_1", "required": True}
FORM = [{"key": "tag", "value": " a+b "}, {"key": "tag", "input": "form109_1"}, {"key": "note", "value": ""}]


def decoded(kind, body):
    assert kind.startswith("multipart/form-data; boundary=")
    message = BytesParser(policy=policy.default).parsebytes(f"Content-Type: {kind}\r\n\r\n".encode() + body)
    result = []
    for part in message.iter_parts():
        key = part.get_param("name", header="content-disposition")
        result.append((key, part.get_filename(), part.get_content_type(), part.get_payload(decode=True)))
    return result


def multiple(api, originals, arguments):
    entries = [{"name": name, "content": base64.b64encode(raw).decode()} for name, raw in originals]
    return dict(api=api, arguments=arguments, confirm_file=True, request_id=uuid4().hex, files=entries)


@pytest.mark.anyio
async def test_saved_variable_multipart_card_accepts_repeated_files_after_registration(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        api = contract(await connect(admin, receiver), receiver.url)
        originals = [("first.xlsx", RAW), ("second.xlsx", RAW[::-1])]
        # Registration still needs one explicit probe before granting file transfer.
        assert (await admin.post(PROBE, json=multiple(api, originals, {}))).status_code == 400
        assert not receiver.hits
        assert (await admin.post(PROBE, json=trial(api))).status_code == 200
        api.update(result_path="items", fields=[{"path": "code", "label": "결과 코드"}])
        saved = (await send(admin, "api_save", api=api))["api"]
        packet = multiple(api, originals, {})
        del packet["api"]
        packet.update(api_id=saved["id"], version=saved["version"])
        reply = await admin.post(PROBE, json=packet)
        assert reply.status_code == 200, reply.text[:180]
        assert len(receiver.hits) == 2
        assert decoded(*receiver.hits[-1][-2:]) == [
            ("file", name, "application/octet-stream", raw) for name, raw in originals
        ]
        assert [f["key"] for f in reply.json()["inspection"]["request"]["files"]] == ["file", "file"]


@pytest.mark.anyio
@pytest.mark.parametrize("binary", [True, False])
async def test_file_formats_preserve_raw_bytes_and_attachment_order_in_workflow(site, receiver, binary):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = contract(sid, receiver.url)
        settings = api["request_settings"]
        settings.pop("extra")
        settings["file_parts"] = [{"name": "file", "content_type": "application/pdf"}]
        api["inputs"].append({"in": "header", "name": "client", "wire_name": "X-Source", "required": True})
        arguments = {"client": "trial"}
        originals = [("파일.pdf", RAW)]
        if binary:
            settings["body_type"] = "binary"
            probe = trial(api, arguments=arguments)
        else:
            settings["file_parts"].extend(
                [
                    {"name": "photos[]", "content_type": "image/png"},
                    {"name": "photos[]", "content_type": "image/jpeg"},
                ]
            )
            settings.update(form=FORM, json_part="meta", body={"limit": 0})
            api["inputs"].append(FORM_INPUT)
            arguments["form109_1"] = "시험 값"
            originals.extend([("첫째.png", b"first"), ("둘째.jpg", b"last")])
            probe = multiple(api, originals, arguments)
            incomplete = multiple(api, originals[:-1], arguments)
            assert (await admin.post(PROBE, json=incomplete)).status_code == 400
            assert not receiver.hits
        reply = await admin.post(PROBE, json=probe)
        assert reply.status_code == 200, reply.text[:200]
        assert (await admin.post(PROBE, json=probe)).status_code == 409
        api.update(result_path="items", fields=[{"path": "code", "label": "결과 코드"}])
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["request_settings"] == settings
        packet = multiple(api, originals, arguments)
        del packet["api"]
        packet.update(api_id=saved["id"], version=saved["version"])
        if not binary:
            short = dict(packet, files=packet["files"][:-1], request_id=uuid4().hex)
            assert (await admin.post(PROBE, json=short)).status_code == 400
            assert len(receiver.hits) == 1
        replay = await admin.post(PROBE, json=packet)
        assert replay.status_code == 200, replay.text[:180]
        view = replay.json()["inspection"]["request"]
        assert [f["key"] for f in view["files"]] == [p["name"] for p in settings["file_parts"]]
        assert all(e["content"] not in replay.text for e in packet["files"])
        assert (await admin.post(PROBE, json=packet)).status_code == 409
        with transaction(root / WORK) as db:
            records = "\n".join(db.iterdump())
            assert "시험 값" not in records
            for name, raw in originals:
                assert name not in records and base64.b64encode(raw).decode() not in records

        definition = procedure(saved["id"], "")
        task = definition["nodes"]["lookup"]
        field = dict(files("analysis"), extensions=["*"], max_files=len(originals))
        task.update(inputs=[field], route={"mode": "end"})
        bindings = {"attachment109": {"input": "attachments"}, "client": {"constant": "workflow"}}
        if not binary:
            bindings["form109_1"] = {"constant": "업무 값"}
        task["api_connections"][0].update(inputs=bindings, outputs=["code"])
        run = await start(admin, one_job(definition, "lookup", task), None)
        ordered = [(name, raw[::-1]) for name, raw in originals]
        chosen = [await upload(admin, run, name, raw=raw) for name, raw in ordered]
        run = await change(admin, run, "save_inputs", inputs={"attachments": chosen})
        run = await read(admin, run, "lookup", confirm_file_send=True)
        assert run["attempts"][0]["result"]["connections"][0]["items"][0]["row"] == {"code": "ACCEPTED"}
        for hit, sent, tag in zip(
            receiver.hits, (originals, originals, ordered), ("시험 값", "시험 값", "업무 값"), strict=True
        ):
            _, auth, proof, source, kind, body = hit
            assert auth and proof and source == ("trial" if sent is originals else "workflow")
            if binary:
                assert kind == "application/pdf" and body == sent[0][1]
            else:
                received = decoded(kind, body)
                assert received[:3] == [
                    (part["name"], name, part["content_type"], raw)
                    for part, (name, raw) in zip(settings["file_parts"], sent, strict=True)
                ]
                assert [(p[0], p[3].decode()) for p in received[3:6]] == [
                    ("tag", " a+b "),
                    ("tag", tag),
                    ("note", ""),
                ]
                assert received[6][:3] == ("meta", None, "application/json")
                assert json.loads(received[6][3]) == {"limit": 0}


@pytest.mark.anyio
async def test_text_and_form_bodies_reach_receiver_without_granting_file_access(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = dict(contract(sid, receiver.url), inputs=[], read_only_post=True)
        raw = "  <설비> A &amp; B </설비>\r\n"
        settings = api["request_settings"]
        settings.update(body_type="text", content_type="application/xml", text=raw)
        await send(admin, "api_probe", api=api, arguments={}, discover=True)
        assert receiver.hits[-1][-2:] == ("application/xml", raw.encode())
        api.update(inputs=[FORM_INPUT], request_settings={"form": FORM, "body_type": "urlencoded"})
        arguments = {"form109_1": "한글 & 80% /+?"}
        await send(admin, "api_probe", api=api, arguments=arguments, discover=True)
        kind, body = receiver.hits[-1][-2:]
        assert kind == "application/x-www-form-urlencoded"
        expected = [("tag", " a+b "), ("tag", arguments["form109_1"]), ("note", "")]
        assert parse_qsl(body.decode(), keep_blank_values=True) == expected
        api["request_settings"]["body_type"] = "multipart"
        await send(admin, "api_probe", api=api, arguments=arguments, discover=True)
        assert [(p[0], p[3].decode()) for p in decoded(*receiver.hits[-1][-2:])] == expected
        assert not (await admin.get("/api/connections")).json()["routes"][0]["file_read"]
        for bad in ({}, {"form109_1": "Bearer fake"}, {"form109_1": "x" * 4097}):
            await send(admin, "api_probe", api=api, arguments=bad, discover=True, status=400)
        assert len(receiver.hits) == 3


def test_invalid_formats_are_rejected_at_registration():
    api = contract("service", "https://files.example.test/check")
    for settings in (
        {"file_parts": [{"name": "different"}]},
        {"file_parts": [{"name": "file"}] * 4},
        {"file_parts": [{"name": "file", "content_type": "text/plain\r\nX-Test: yes"}]},
        {"file_parts": [{"name": "file"}, {"name": "a\r\n"}]},
        {"file_parts": [{"name": "file"}, {"name": "b"}], "json_part": "b", "body": {}},
        {"file_parts": [{"name": "file"}, {"name": "b"}], "body_type": "binary"},
        {"form": [{"key": "file", "value": "unexpected"}]},
        {"form": [{"key": "api-key", "value": "sensitive"}]},
        {"body_type": "binary", "form": [{"key": "foo", "value": "bar"}]},
        {"body_type": "binary", "body": {}, "json_part": "payload"},
        {"body_type": "urlencoded", "form": [{"key": "mode", "value": "read"}]},
        {"body_type": "text", "text": "must not override files"},
    ):
        with pytest.raises(WorkflowError):
            api_catalog.normalize(dict(api, request_settings=settings), "service")

    for settings in (
        {"body_type": "binary"},
        {"body_type": "text", "text": "token=synthetic"},
        {"body_type": "text", "text": "token%253Dsynthetic"},
        {"body_type": "text", "text": "ok", "content_type": "multipart/form-data"},
        {"body_type": "text", "text": "ok", "content_type": "application/octet-stream"},
        {"body_type": "text", "text": "ok", "body": {}},
        {"body_type": "urlencoded", "form": []},
        {"body_type": "urlencoded", "form": FORM},
        {"body_type": "multipart", "form": [{"key": "tag", "value": "Bearer synthetic"}]},
        {"form": [{"key": "foo", "value": "bar"}]},
        {"file_parts": [{"name": "file"}]},
    ):
        with pytest.raises(WorkflowError):
            api_catalog.normalize(dict(api, inputs=[], request_settings=settings), "service")


def test_multi_probe_rejects_mixed_envelopes_and_bounds_total(monkeypatch):
    monkeypatch.setattr(attachments, "RUN_LIMIT", 6)
    sample = {"name": "a.bin", "content": base64.b64encode(b"123").decode()}
    assert len(attachments.probe_files({"files": [sample] * 2})) == 2
    for body in ({"files": [sample] * 3}, {"files": []}, {"files": [sample], **sample}, {"files": [None]}):
        with pytest.raises(WorkflowError):
            attachments.probe_files(body)


@pytest.mark.anyio
async def test_dual_auth_and_multipart_json_across_probe_saved_and_prior_result(site, receiver):
    """The registration probe, pinned trial and two-job run hit a real loopback POST receiver."""
    app, root, password = site
    receiver.proof_header = "X-Pygw-Secret-Dbgw"
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        config = dict(
            name="문서 조회",
            grant=dict(url=receiver.url, method="POST", read=True, scope="service", emails=[]),
            scheme="bearer",
            token=receiver.token,
            extraHeaders=[dict(header=receiver.proof_header, token=receiver.proof, personal=True)],
            approve_http=True,
        )
        connected = await admin.post("/api/connections", json=config)
        assert connected.status_code == 200, connected.status_code
        api = contract(connected.json()["route"]["id"], receiver.url)
        api["auth_requirements"] = [
            [
                {"header": "Authorization", "scheme": "bearer"},
                {"header": receiver.proof_header, "scheme": "apiKey"},
            ]
        ]
        api["inputs"] += [
            dict(FORM_INPUT, label="분류명"),
            dict(FORM_INPUT, name="form109_2", label="앞선 작업 결과", prior=True),
            dict(FORM_INPUT, name="form109_3", type="integer"),
            dict(FORM_INPUT, name="form109_4", type="boolean"),
            dict(FORM_INPUT, name="form109_5"),
        ]
        settings = api["request_settings"]
        settings.update(
            timeout=75,
            file_parts=[{"name": "file", "content_type": "application/octet-stream"}],
            form=[
                {
                    "key": "params",
                    "json": '{"id":null, "note":"null", "empty":null, "filter":[{"a.b":null,"code":null}]}',
                    "bindings": [
                        {"path": ["filter", 0, "a.b"], "input": "form109_1"},
                        {"path": ["filter", 0, "code"], "input": "form109_2"},
                        {"path": ["id"], "input": "form109_3"},
                    ],
                    "json_fields": [
                        {
                            "path": ["filter", 0, "code"],
                            "required": True,
                            "optional_parents": [1, 2],
                            "nullable_parents": [2],
                        },
                        {"path": ["id"], "required": True},
                        {"path": ["note"], "required": False},
                    ],
                },
                {"key": "timeoutSeconds", "value": "60"},
                {
                    "key": "metadata",
                    "part": True,
                    "json": "[null,9007199254740993,1.2300e+10]",
                    "bindings": [{"path": [0], "input": "form109_4"}],
                    "json_fields": [{"path": [0], "required": True}, {"path": [1], "required": False}],
                },
                {"key": "label", "input": "form109_5"},
            ],
        )
        args = dict(
            form109_1='시험 "문서"\n라인',
            form109_2="sample-code",
            form109_3=123,
            form109_4=False,
            form109_5="구분 A",
        )
        for bad in ({"form109_1": "Bearer private"}, {"form109_3": True}, {"form109_1": "일" * 4095}):
            assert (await admin.post(PROBE, json=trial(api, arguments={**args, **bad}))).status_code == 400
        assert not receiver.hits
        probe = await admin.post(PROBE, json=trial(api, arguments=args, inspect=True))
        assert probe.status_code == 200, probe.text[:180]
        assert probe.json()["result"]["observed"]["items"] == [{"code": "ACCEPTED"}]
        inspected = probe.json()["inspection"]["request"]
        assert inspected["headers"][receiver.proof_header] == inspected["headers"]["Authorization"] == "••••••"
        assert json.loads(inspected["form"][0]["value"])["id"] == 123
        assert inspected["form"][2]["part"] and inspected["form"][2]["value"][0] is False
        api.update(result_path="items", fields=[{"path": "code", "label": "결과 코드"}])
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["request_settings"] == settings
        assert saved["inputs"][2]["prior"] is True
        again = dict(args, form109_1="단독 확인", form109_2="one-use", form109_3=0)
        packet = trial(api, api_id=saved["id"], version=1, arguments=again)
        del packet["api"]
        replay = await admin.post(PROBE, json=packet)
        assert replay.status_code == 200, replay.text[:180]
        assert replay.json()["result"]["items"][0]["row"] == {"code": "ACCEPTED"}
        assert (await admin.post(PROBE, json=packet)).status_code == 409
        with transaction(root / WORK) as db:
            records = "\n".join(db.iterdump())
        for secret in (receiver.token, receiver.proof):
            assert secret not in probe.text + replay.text + records
        for temporary in (args["form109_2"], again["form109_1"], packet["content"], packet["name"]):
            assert temporary not in records

        # Only the saved contract, never registration values, participates in either job.
        source = dict(
            api,
            name="분류 조회",
            url=receiver.url + "?phase=source",
            inputs=[],
            read_only_post=True,
            request_settings={"body": {}},
        )
        prior = (await send(admin, "api_save", api=source))["api"]
        definition = procedure(prior["id"], saved["id"])
        lookup, job = (definition["nodes"][k] for k in ("lookup", "collect"))
        lookup["inputs"] = []
        lookup["api_connections"][0].update(inputs={}, outputs=["code"])
        lookup["route"]["rules"][0].update(field="code", value="ACCEPTED")
        job["inputs"] = [
            dict(files("analysis"), extensions=["*"], max_files=1),
            dict(id="category", label="분류명", type="text", required=True),
        ]
        link = job["api_connections"][0]
        link.pop("per")
        link.update(
            outputs=["code"],
            inputs={
                "attachment109": {"input": "attachments"},
                "form109_1": {"input": "category"},
                "form109_2": {"result": dict(job_id="lookup", connection_id="state", mode="one", field="code")},
                "form109_3": {"constant": 5},
                "form109_4": {"constant": True},
                "form109_5": {"constant": "업무 라벨"},
            },
        )
        run = await start(admin, definition, None)
        run = await read(admin, run, "lookup")
        selected = await upload(admin, run, "검토.bin", raw=RAW[::-1])
        run = await change(admin, run, "save_inputs", inputs={"attachments": [selected], "category": "실행 분류"})
        run = await read(admin, run, "collect", confirm_file_send=True)
        assert run["jobs"]["collect"]["status"] == "completed"
        sent = dict(
            form109_1="실행 분류", form109_2="ACCEPTED", form109_3=5, form109_4=True, form109_5="업무 라벨"
        )
        assert len(receiver.hits) == 4
        assert receiver.hits[2][-2:] == ("application/json", b"{}")
        for hit, values, raw in zip(
            [receiver.hits[0], receiver.hits[1], receiver.hits[-1]],
            [args, again, sent],
            [RAW, RAW, RAW[::-1]],
            strict=True,
        ):
            _, bearer, personal, tag, media, payload = hit
            assert bearer and personal and tag == "catalog"
            items = decoded(media, payload)
            assert [p[0] for p in items] == ["file", "params", "timeoutSeconds", "metadata", "label"]
            assert items[0][3] == raw
            assert items[1][1:3] == (None, "text/plain")
            assert json.loads(items[1][3]) == {
                "id": values["form109_3"],
                "note": "null",
                "empty": None,
                "filter": [{"a.b": values["form109_1"], "code": values["form109_2"]}],
            }
            assert items[2][3] == b"60" and items[3][1:3] == (None, "application/json")
            assert (
                items[3][3] == b"[" + json.dumps(values["form109_4"]).encode() + b",9007199254740993,1.2300e+10]"
            )
            assert items[4][3].decode() == values["form109_5"]


@pytest.mark.anyio
async def test_json_text_and_ordered_fields_with_request_inspection(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = dict(contract(sid, receiver.url), inputs=[FORM_INPUT], read_only_post=True)
        template = {
            "json": r'[{"s":"null","a":"\"null\"","v":null}, null, {"0":null}, 1.0000000000000001]',
            "bindings": [{"path": [2, "0"], "input": "form109_1"}],
            "json_fields": [
                {"path": [2, "0"], "required": False, "optional_parents": [1]},
                {"path": [3], "required": True},
            ],
        }
        value = 'x" }, "escape":"한글\n'
        trial_args = dict(arguments={"form109_1": value}, discover=True, inspect=True)
        expected = template["json"].replace('"0":null', '"0":' + json.dumps(value, ensure_ascii=False))
        api["request_settings"] = template
        res = await send(admin, "api_probe", api=api, **trial_args)
        assert receiver.hits[-1][-2:] == ("application/json", expected.encode())
        assert res["inspection"]["request"]["body"] == json.loads(expected)
        saved = (await send(admin, "api_save", api=api))["api"]
        catalog = (await admin.get("/api/catalog")).json()["api_catalog"]
        reopened = next(row for row in catalog["apis"] if row["id"] == saved["id"])
        assert reopened["request_settings"] == dict(template, timeout=75)
        assert reopened["inputs"][0]["required"] is True
        missing = await send(admin, "api_test", api_id=saved["id"], version=1, arguments={}, status=400)
        assert missing["error"]["code"] == "api_input_required"
        assert len(receiver.hits) == 1

        api["request_settings"] = {"body_type": "text", "text_input": "form109_1"}
        res = await send(admin, "api_probe", api=api, **trial_args)
        assert receiver.hits[-1][-2:] == ("text/plain", value.encode())
        assert res["inspection"]["request"]["body"] == value

        for kind in ("urlencoded", "multipart"):
            form = [dict(template, key="custom"), {"key": "tag", "value": "A"}, {"key": "tag", "value": "B"}]
            api["request_settings"] = {"body_type": kind, "form": form}
            res = await send(admin, "api_probe", api=api, **trial_args)
            rows = [("custom", expected), ("tag", "A"), ("tag", "B")]
            assert res["inspection"]["request"]["form"] == [{"key": k, "value": v} for k, v in rows]
            if kind == "urlencoded":
                assert parse_qsl(receiver.hits[-1][-1].decode()) == rows
            else:
                assert [(p[0], p[3].decode()) for p in decoded(*receiver.hits[-1][-2:])] == rows

        # The 4,096-character form limit does not restrict a standalone JSON request.
        api["request_settings"] = dict(template, json='[{},null,{"0":null}, "' + "x" * 4097 + '"]')
        await send(admin, "api_probe", api=api, **trial_args)
        assert json.loads(receiver.hits[-1][-1])[2]["0"] == value


@pytest.mark.anyio
async def test_nullable_object_metadata_survives_reopening_and_edit_to_null(site, receiver):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = dict(contract(sid, receiver.url), inputs=[], read_only_post=True)
        field = {
            "path": ["params", "limits", "count"],
            "required": True,
            "schema_type": "integer",
            "optional_parents": [1],
            "nullable_parents": [1, 2],
        }
        api["request_settings"] = {"json": '{"params":{"limits":{"count":2}}}', "json_fields": [field]}
        saved = (await send(admin, "api_save", api=api))["api"]
        catalog = (await admin.get("/api/catalog")).json()["api_catalog"]
        reopened = next(row for row in catalog["apis"] if row["id"] == saved["id"])
        assert reopened["request_settings"]["json_fields"] == [field]
        reopened["request_settings"].update(
            json='{"params":null}',
            json_fields=[{"path": ["params"], "required": False, "schema_type": "null"}],
        )
        edited = (await send(admin, "api_save", api=reopened, expected_revision=saved["revision"]))["api"]
        assert edited["id"] == saved["id"] and edited["version"] == 2
        await send(admin, "api_test", api_id=edited["id"], version=edited["version"], arguments={})
        assert len(receiver.hits) == 1
        assert receiver.hits[0][-2:] == ("application/json", b'{"params":null}')


def test_json_bindings_require_unique_typed_locations_and_no_embedded_credentials():
    api = dict(contract("service", "https://example.test/upload"), inputs=[FORM_INPUT])
    slot = {"path": ["a", 0], "input": "form109_1"}
    base = {"json": '{"a":[null]}', "bindings": [slot]}

    def bad(**settings):
        with pytest.raises(WorkflowError):
            api_catalog.normalize(dict(api, request_settings=settings), "service")

    for text in (
        "null",
        '{"a":[false]}',
        '{"a":[NaN]}',
        '{"a":[null],"a":[null]}',
        '{"a":[null],"constructor":{}}',
        json.dumps({"a": [None], "text": json.dumps({"token": "hidden"})}),
        r'{"a":[null],"\u0074oken":"synthetic"}',
        r'{"a":[null],"text":"\u0042earer hidden"}',
        r'{"a":[null],"text":"\ud800"}',
        '{"a":[null],"b":' + "[" * 13 + "]" * 13 + "}",
    ):
        bad(**dict(base, json=text))
    for loc in (["a", False], ["a", "0"], ["a", -1], ["a", {}], ["a"], ["missing"], [], "a.0"):
        bad(**dict(base, bindings=[dict(slot, path=loc)]))
    bad(**dict(base, bindings=[slot, slot]))
    bad(**dict(base, bindings=[dict(slot, input="unregistered")]))
    bad(**base, body={})
    bad(bindings=[slot])
    bad(body_type="text", text="fixed", text_input="form109_1")
    bad(body_type="multipart", form=[dict(base, key="first"), dict(base, key="second")])
    bad(body_type="multipart", form=[dict(base, key="a", value="fixed")])
    bad(body_type="multipart", form=[dict(base, key="a", part="true")])
    bad(body_type="urlencoded", form=[dict(base, key="a", part=True)])
    bad(body_type="multipart", form=[dict(base, key="a", json=base["json"] + " " * 4096)])


def test_json_fields_only_mark_existing_scalar_paths_once():
    api = dict(contract("service", "https://example.test/upload"), inputs=[])
    text = '{"a":[null,{"0":false},[],{}],"a.b":"x","num":0}'
    first = {"path": ["a", 0], "required": True}
    valid = [
        dict(first, nullable_type="boolean", nullable_parents=[1]),
        {"path": ["a", 1, "0"], "required": True, "schema_type": "boolean", "optional_parents": [1, 2]},
        {"path": ["a.b"], "required": True},
        {"path": ["num"], "required": False, "schema_type": "number"},
    ]

    def normalize(**settings):
        return api_catalog.normalize(dict(api, request_settings=settings), "service")["request_settings"]

    assert normalize(json=text, json_fields=valid)["json_fields"] == valid
    assert "json_fields" not in normalize(json=text)
    for bad in (
        None,
        first,
        [None],
        [first, dict(first, required=False)],
        [dict(first, required=1)],
        [dict(first, required="true")],
        [dict(first, example="discard")],
        [dict(first, nullable_type="object")],
        [dict(first, nullable_type=None)],
        [dict(first, schema_type="example")],
        [dict(first, nullable_type="integer", schema_type="integer")],
        [dict(first, label="other")],
        [{"path": ["a", 0]}],
        [{"required": True}],
        [first] * 6001,
    ):
        with pytest.raises(WorkflowError):
            normalize(json=text, json_fields=bad)
        with pytest.raises(WorkflowError):
            normalize(body_type="multipart", form=[{"key": "p", "json": text, "json_fields": bad}])
    for path in (
        [],
        ["a"],
        ["a", 1],
        ["a", 2],
        ["a", 3],
        ["a", 1, 0],
        ["a", False],
        ["a", "0"],
        ["a", 0.0],
        ["a", -1],
        ["a", 4],
        ["a", {}],
        ["a", []],
        ["missing"],
        ["a", "b"],
        "a.0",
    ):
        with pytest.raises(WorkflowError):
            normalize(json=text, json_fields=[dict(first, path=path)])
    with pytest.raises(WorkflowError):
        normalize(body={"a": [None]}, json_fields=[first])
    with pytest.raises(WorkflowError):
        normalize(body_type="multipart", form=[{"key": "p", "value": text, "json_fields": valid}])


@pytest.mark.parametrize("name", ["optional_parents", "nullable_parents"])
def test_json_parent_depths_are_increasing_strict_prefixes(name):
    api = dict(contract("service", "https://example.test/upload"), inputs=[])
    text = '{"a":[{"b":false}]}'
    field = {"path": ["a", 0, "b"], "required": True, "optional_parents": [1, 2], "nullable_parents": [1, 2]}

    def normalize(settings):
        return api_catalog.normalize(dict(api, request_settings=settings), "service")["request_settings"]

    assert normalize({"json": text, "json_fields": [field]})["json_fields"] == [field]
    for depths in (None, 1, [True], [1.0], ["1"], [0], [-1], [3], [4], [1, 1], [2, 1]):
        template = {"json": text, "json_fields": [{**field, name: depths}]}
        with pytest.raises(WorkflowError):
            normalize(template)
        with pytest.raises(WorkflowError):
            normalize({"body_type": "multipart", "form": [{"key": "p", **template}]})
