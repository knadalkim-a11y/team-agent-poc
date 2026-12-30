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
        for hit, sent, tag in zip(receiver.hits, (originals, ordered), ("시험 값", "업무 값"), strict=True):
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
