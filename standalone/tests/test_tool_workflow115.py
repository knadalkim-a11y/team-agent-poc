"""115-6. Keep editor-only metadata off the wire, version workflow labels and exposed ports."""

import json

import pytest

from ees.engine import api_catalog, response_files
from ees.engine.authoring import WorkflowError

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site
from .test_flow78 import one_job, read, start
from .test_http109 import contract
from .test_http109 import gateway109 as gateway109
from .test_response_flow114 import DOCUMENTS, REF, RULE, flow, reader
from .test_starters import get

OMITTED = dict(key="shift", label="근무조", type="string", location="json", required=False)
FIXED = dict(key="limit", label="최대 건수", type="integer", location="json", required=True, fixed=True)


def test_visibility_and_omitted_descriptors_are_typed_and_cannot_store_values():
    api = contract("service", "https://example.test/reports")
    saved = api_catalog.normalize(dict(api, omitted_inputs=[OMITTED, FIXED]), "service")
    assert saved["omitted_inputs"] == [OMITTED, FIXED]
    assert "omitted_inputs" not in api_catalog.normalize({"omitted_inputs": []}, "service", saved)
    for changes in (
        dict(omitted_inputs=[dict(OMITTED, value="never persist")]),
        dict(omitted_inputs=[dict(OMITTED, array="false")]),
        dict(omitted_inputs=[dict(OMITTED, required=True)]),
        dict(omitted_inputs=[dict(OMITTED, key="authorization")]),
        dict(omitted_inputs=[dict(OMITTED, label="password=secret")]),
        dict(omitted_inputs=[OMITTED, OMITTED]),
        dict(fields=[dict(path="count", workflow_hidden="true")]),
        dict(response_files=[dict(RULE, workflow_hidden=1)]),
        dict(response_files=[RULE, dict(RULE, workflow_hidden=True)]),
    ):
        with pytest.raises(WorkflowError):
            api_catalog.normalize(dict(api, **changes), "service")


def job_for(op, path, file):
    definition = flow(op, {"id": "unused"}, [REF])
    lookup = definition["nodes"]["lookup"]
    lookup.update(route={"mode": "end"})
    lookup["api_connections"][0].update(version=op["version"], outputs=[path], file_outputs=[file])
    return one_job(definition, "lookup", lookup)


@pytest.mark.anyio
async def test_edit_keeps_pins_trial_and_file_indices_separate_from_workflow(site, gateway109):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        initial = await reader(admin, gateway109)
        old_run = await start(admin, job_for(initial, "count", "@file/0"), None)
        edited = dict(
            initial,
            inputs=[dict(initial["inputs"][0], label="설비 번호")],
            omitted_inputs=[OMITTED, FIXED],
            fields=[
                dict(path="count", label="원래 건수", type="integer", workflow_hidden=True),
                dict(path="status", label="분석 상태", type="string"),
            ],
            response_files=[
                dict(RULE, label="내부 문서", workflow_hidden=True),
                dict(
                    RULE,
                    path=["reports", "*", "contentBase64"],
                    name_path=["reports", "*", "name"],
                    label="보고서",
                ),
            ],
        )
        saved = (await send(admin, "api_save", api=edited, expected_revision=1))["api"]
        assert saved["version"] == 2
        catalog = (await get(admin, "catalog"))["api_catalog"]["apis"]
        tool = next(op for op in catalog if op["id"] == saved["id"])
        assert tool["fields"] == edited["fields"]
        assert tool["response_files"] == edited["response_files"]
        assert tool["omitted_inputs"] == [OMITTED, FIXED]
        with pytest.raises(WorkflowError):
            response_files.capture_for(tool, ["@file/0"])
        graph = await get(admin, "graph")
        latest = next(op for op in graph["apis"] if op["id"] == saved["id"])
        pinned = next(op for op in graph["versions"] if op["id"] == saved["id"])
        assert latest["fields"] == [edited["fields"][1]]
        assert latest["inputs"][0]["label"] == "설비 번호"
        assert "omitted_inputs" not in latest
        assert latest["file_outputs"] == tool["file_outputs"]
        assert [(f["path"], f["label"]) for f in latest["file_outputs"]] == [("@file/1", "보고서")]
        assert pinned["version"] == 1
        assert pinned["fields"][0]["path"] == "count"
        assert pinned["file_outputs"][0]["path"] == "@file/0"

        gateway109.failure = 200, dict(count=1, docs=DOCUMENTS[:1], reports=DOCUMENTS[1:], status="완료")
        trial = await send(
            admin,
            "api_test",
            api_id=saved["id"],
            version=2,
            transient=True,
            inspect=True,
            arguments={"params_ids": "EQ-0081"},
            file_outputs=["@file/0", "@file/1"],
        )
        assert trial["result"]["items"][0]["row"] == {"status": "완료", "count": 1}
        assert [file["name"] for file in trial["inspection"]["files"]] == ["가.pdf", "나.pdf"]
        sent = trial["inspection"]["request"]["body"]
        assert sent["limit"] == 100 and "shift" not in sent
        old = await read(admin, old_run, "lookup")
        old_conn = old["attempts"][0]["result"]["connections"][0]
        assert old_conn["items"][0]["row"] == {"count": 1}
        assert old_conn["files"]["@file/0"][0]["name"] == "가.pdf"
        for field, file in [("count", "@file/1"), ("status", "@file/0")]:
            bad = job_for(saved, field, file)
            refused = await send(admin, "create_workflow", system_id="EMS", definition=bad, status=400)
            assert refused["error"]["code"] == "invalid_definition"
        valid = job_for(saved, "status", "@file/1")
        new_run = await start(admin, valid, None)
        current = await read(admin, new_run, "lookup")
        data = current["attempts"][0]["result"]["connections"][0]
        assert data["items"][0]["row"] == {"status": "완료"}
        assert data["field_labels"] == {"status": "분석 상태"}
        assert data["file_labels"] == {"@file/1": "보고서"}
        assert data["files"]["@file/1"][0]["name"] == "나.pdf"
        assert "가.pdf" not in json.dumps(current, ensure_ascii=False)
