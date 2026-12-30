"""OpenAPI JSON file settings are paths only. Bytes are injected at the approved POST boundary."""

import base64
import json

import pytest

from ees.engine import api_catalog, attachments
from ees.engine.authoring import WorkflowError
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import PROBE, RAW, connect, contract
from .test_file_probe109 import receiver as receiver
from .test_flow78 import change, files, one_job, procedure, read, start, upload
from .test_request_bodies109 import FORM_INPUT, multiple

PART = {"name": "file", "content_type": "application/octet-stream"}
PATH = {"path": ["docs", 0, "data"]}


def json_api(service_id, url):
    api = contract(service_id, url)
    api["request_settings"].update(
        json='{"docs":[{"data":null}]}',
        json_files=[PATH],
        file_parts=[PART],
    )
    return api


@pytest.mark.anyio
async def test_base64_trial_and_saved_run_send_only_the_confirmed_files(site, receiver):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = json_api(sid, receiver.url)
        api["inputs"].append(FORM_INPUT)
        settings = api["request_settings"]
        settings.update(
            json='{"label":null, "docs":[{"data":null},{"data":null}], "scale":1.000, "optional":null}',
            json_fields=[dict(PATH, required=True, schema_type="string")],
            bindings=[{"path": ["label"], "input": "form109_1"}],
            json_files=[{"path": ["docs", 1, "data"]}, PATH],
            file_parts=[PART, PART],
        )
        originals = [("자료.xlsx", RAW), ("요약.pdf", b"pdf" + RAW)]
        args = {"form109_1": '사전 "null" 확인'}
        for params in (
            dict(multiple(api, originals, args), confirm_file=False),
            multiple(api, originals[:1], args),
            multiple(api, originals, dict(args, attachment109=[])),
        ):
            assert (await admin.post(PROBE, json=params)).status_code == 400
        assert not receiver.hits
        packet = dict(multiple(api, originals, args), inspect=True)
        reply = await admin.post(PROBE, json=packet)
        assert reply.status_code == 200, reply.text[:200]
        assert (await admin.post(PROBE, json=packet)).status_code == 409
        view = reply.json()["inspection"]["request"]
        assert view["headers"]["Content-Type"] == "application/json"
        assert view["body"]["docs"] == [{"data": None}, {"data": None}]
        assert view["body"]["label"] == args["form109_1"]
        assert view["json_files"] == settings["json_files"]
        assert [entry["name"] for entry in view["files"]] == [name for name, _ in originals]
        assert all(entry["content"] not in reply.text for entry in packet["files"])
        api.update(result_path="items", fields=[{"path": "code", "type": "string"}])
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["request_settings"] == settings
        retry = multiple(api, originals, args)
        del retry["api"]
        retry.update(api_id=saved["id"], version=saved["version"])
        replay = await admin.post(PROBE, json=retry)
        assert replay.status_code == 200
        assert replay.json()["inspection"]["request"] == view
        with transaction(root / WORK) as db:
            records = "\n".join(db.iterdump())
            assert args["form109_1"] not in records
            for f in packet["files"]:
                assert f["name"] not in records and f["content"] not in records

        definition = procedure(saved["id"], "")
        task = definition["nodes"]["lookup"]
        field = dict(files("analysis"), extensions=["*"], max_files=2)
        task.update(inputs=[field], route={"mode": "end"})
        task["api_connections"][0].update(
            inputs={"attachment109": {"input": "attachments"}, "form109_1": {"constant": "업무 값"}},
            outputs=["code"],
        )
        run = await start(admin, one_job(definition, "lookup", task), None)
        ordered = [(name, raw[::-1]) for name, raw in originals]
        selected = [await upload(admin, run, name, raw=raw) for name, raw in ordered]
        run = await change(admin, run, "save_inputs", inputs={"attachments": selected})
        run = await read(admin, run, "lookup", confirm_file_send=True)
        assert run["attempts"][0]["result"]["connections"][0]["items"][0]["row"] == {"code": "ACCEPTED"}
        assert len(receiver.hits) == 3
        for index, (_, auth, proof, source, media, raw) in enumerate(receiver.hits):
            assert auth and proof and source == "catalog" and media == "application/json"
            assert b'"scale":1.000' in raw
            data = json.loads(raw)
            assert data["optional"] is None
            assert data["label"] == ("업무 값" if index == 2 else args["form109_1"])
            assert [base64.b64decode(row["data"], validate=True) for row in data["docs"]] == [
                item[1] for item in reversed(ordered if index == 2 else originals)
            ]


def test_base64_root_large_file_preserves_padding_and_rejects_oversize(monkeypatch):
    api = json_api("service", "https://example.test/parse")
    api["request_settings"].update(json="null", json_files=[{"path": []}])
    spec = api_catalog.normalize(api, "service")
    links = spec["request_settings"]["json_files"]
    raw = RAW + b"x" * (1024 * 1024 + 1)
    wire = attachments.json_body(b"null", links, [("source.bin", raw)])
    assert base64.b64decode(json.loads(wire), validate=True) == raw
    monkeypatch.setattr(attachments.workbooks, "MAX_UPLOAD", len(raw) - 1)
    with pytest.raises(WorkflowError):
        attachments.json_body(b"null", links, [("source.bin", raw)])
    monkeypatch.setattr(attachments, "RUN_LIMIT", 1)
    with pytest.raises(WorkflowError):
        attachments.json_body(b"null", links, [("source.bin", b"ab")])


def test_base64_rejects_overlaps_unmatched_slots_and_contradictory_transports():
    for bad in (
        {"json_files": []},
        {"json_files": [{"path": ["docs", False, "data"]}]},
        {"json_files": [{"path": ["docs", -1, "data"]}]},
        {"json_files": [{"path": ["docs", 0]}]},
        {"json_files": [{"path": ["docs", 0, "other"]}]},
        {"json_files": [{"path": [{}]}]},
        {"json_files": [{"path": ["docs", 0, "data"], "value": "sensitive"}]},
        {"json_files": [PATH, PATH], "file_parts": [PART, PART]},
        {"json": '{"docs":[{"data":"fixed"}]}'},
        {"json": '{"password":null}', "json_files": [{"path": ["password"]}]},
        {"bindings": [dict(PATH, input="form109_1")]},
        {"json_part": "metadata"},
        {"body_type": "binary"},
        {"form": [{"key": "text", "value": "value"}]},
        {"file_parts": [PART, PART]},
    ):
        api = json_api("service", "https://example.test/parse")
        if "bindings" in bad:
            api["inputs"].append(FORM_INPUT)
        api["request_settings"].update(bad)
        with pytest.raises(WorkflowError):
            api_catalog.normalize(api, "service")
    api = json_api("service", "https://example.test/parse")
    api["inputs"] = []
    with pytest.raises(WorkflowError):
        api_catalog.normalize(api, "service")
