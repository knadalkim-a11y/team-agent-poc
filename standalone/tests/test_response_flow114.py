"""Real loopback calls: one reader, pinned file slots, a separately approved analysis."""

import base64
import json

import pytest

from ees.engine import api_binding, api_catalog, attachments, connections, response_files
from ees.engine.authoring import WorkflowError
from ees.engine.workflow_commands import _copy_definition_nodes
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import PROBE, connect, contract, trial
from .test_file_probe109 import receiver as receiver
from .test_flow78 import one_job, procedure, read, start
from .test_http109 import contract as query_contract
from .test_http109 import gateway109 as gateway109
from .test_inspection110 import save_post

MIME = "application/pdf"
DOCUMENTS = [
    {"name": name, "contentBase64": base64.b64encode(b"%PDF-1.7\nsynthetic" + suffix).decode()}
    for name, suffix in [("가.pdf", b"A"), ("나.pdf", b"B")]
]
RULE = dict(kind="base64", path=["docs", "*", "contentBase64"], name_path=["docs", "*", "name"], media_type=MIME)
REF = dict(job_id="lookup", connection_id="state", field="@file/0")
BY_NAME = dict(REF, selection=dict(by="name", name="나.pdf"))
BY_POSITION = dict(REF, selection=dict(by="position", index=0))


def flow(source, target, refs):
    definition = procedure(source["id"], target["id"])
    nodes = definition["nodes"]
    first = nodes["lookup"]
    first.update(
        inputs=[], route=dict(mode="next", next="collect", empty="", fail="review", connection_id="state")
    )
    first["api_connections"][0].update(
        outputs=["count"],
        file_outputs=["@file/0"],
        inputs={"params_ids": {"constant": "EQ-0081"}},
    )
    second = nodes["collect"]["api_connections"][0]
    second.pop("per")
    second.update(inputs={"attachment109": {"files": refs}}, outputs=[], file_outputs=["@file/0"])
    return definition


def test_usage_lists_each_dependent_file_port_once_without_disclosing_selectors():
    definition = flow({"id": "source"}, {"id": "target"}, [BY_NAME, BY_POSITION])
    row = {"id": "procedure", "revision": 1}
    (source,) = api_binding._uses_in(definition, "source", "draft", row, include_sources=True)
    (target,) = api_binding._uses_in(definition, "target", "draft", row, include_sources=True)
    consumer = definition["nodes"]["collect"]
    assert source["dependent_inputs"] == [
        {
            "job_id": "collect",
            "job_name": consumer["name"],
            "input": "attachment109",
            "field": "@file/0",
            "connection_id": consumer["api_connections"][0]["id"],
        }
    ]
    assert "나.pdf" not in str([source, target])
    assert "selection" not in str([source, target])
    (limited,) = api_binding._uses_in(definition, "source", "schedule", row, selected=["lookup"])
    assert not limited["dependent_inputs"]


def analysis(service, url):
    api = contract(service, url)
    api["request_settings"].update(
        json=json.dumps({"docs": [{"data": None, "name": None, "mime": None}] * 2}),
        file_parts=[dict(name="file", content_type=MIME)] * 2,
        json_files=[
            dict(path=["docs", i, "data"], name_path=["docs", i, "name"], type_path=["docs", i, "mime"])
            for i in range(2)
        ],
    )
    api.update(response_files=[dict(kind="binary", media_type=MIME)])
    return api


async def reader(admin, gateway):
    prior = await save_post(admin, gateway)
    api = query_contract(prior["service_id"], gateway.url)
    api.update(fields=[{"path": "count", "type": "integer"}], response_files=[RULE])
    gateway.failure = 200, dict(count=2, docs=DOCUMENTS)
    return (await send(admin, "api_save", api=api))["api"]


@pytest.mark.anyio
async def test_explicit_trial_returns_files_once_without_receipt_or_attachment(site, gateway109):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        op = await reader(admin, gateway109)
        catalog = (await admin.get("/api/catalog")).json()["api_catalog"]["apis"]
        visible = next(item for item in catalog if item["id"] == op["id"])
        assert visible["file_outputs"] == [
            dict(path="@file/0", label="docs", type="file", array=True, media_type=MIME, has_name=True)
        ]
        args = dict(api_id=op["id"], version=1, arguments={"params_ids": "EQ-0081"}, file_outputs=["@file/0"])
        await send(admin, "api_test", status=400, **args)
        assert not gateway109.hits
        args.update(transient=True, inspect=True, request_id="trial-114")
        reply = await send(admin, "api_test", **args)
        assert reply["result"]["items"][0]["row"] == {"count": 2}
        assert [f["base64"] for f in reply["inspection"]["files"]] == [d["contentBase64"] for d in DOCUMENTS]
        assert all(f["path"] == "@file/0" for f in reply["inspection"]["files"])
        assert "inspection" not in await send(admin, "api_test", status=409, **args)
        assert len(gateway109.hits) == 1
        with transaction(root / WORK) as db:
            assert DOCUMENTS[0]["contentBase64"] not in "\n".join(db.iterdump())


@pytest.mark.anyio
@pytest.mark.parametrize(
    "refs,order",
    [
        ([BY_NAME, BY_POSITION], [1, 0]),
        ([REF], [0, 1]),
        ([BY_NAME, dict(REF, selection=dict(by="position", index=1))], None),
    ],
)
async def test_file_outputs_send_in_declared_order_only_after_confirmation(
    site, gateway109, receiver, refs, order
):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        op = await reader(admin, gateway109)
        api = analysis(await connect(admin, receiver), receiver.url)
        receiver.response_type = MIME
        receiver.response_body = b"%PDF-1.5\nSYNTHETIC FINAL DOCUMENT\n%%EOF"
        packet = trial(api, files=[{"name": doc["name"], "content": doc["contentBase64"]} for doc in DOCUMENTS])
        del packet["name"], packet["content"]
        assert (await admin.post(PROBE, json=packet)).status_code == 200
        target = (await send(admin, "api_save", api=api))["api"]
        run = await start(admin, flow(op, target, refs), None)
        run = await read(admin, run, "lookup")
        result = run["attempts"][0]["result"]
        files = result["connections"][0]["files"]["@file/0"]
        assert [f["name"] for f in files] == ["가.pdf", "나.pdf"]
        assert DOCUMENTS[0]["contentBase64"] not in str(run)
        download = dict(action="download", run_id=run["id"], field_id=files[0]["field_id"], id=files[0]["id"])
        assert (await admin.post("/api/files", json=download)).json()["content"] == DOCUMENTS[0]["contentBase64"]
        forbidden = await send(
            admin,
            "execute_job",
            run_id=run["id"],
            expected_revision=run["revision"],
            job_id="collect",
            status=400,
        )
        assert forbidden["error"]["code"] == "file_confirmation_required" and len(receiver.hits) == 1
        if order is None:
            run = await read(admin, run, "collect", confirm_file_send=True, status=400)
            attempt = next(row for row in run["attempts"] if row["job_id"] == "collect")
            assert attempt["result"]["error"]["code"] == "file_invalid"
            assert attempt["result"]["call_count"] == 0 and len(receiver.hits) == 1
            graph = (await admin.get("/api/graph", params={"run_id": run["id"]})).json()
            assert not graph["record"]["attempts"][-1]["sources"]
            return
        run = await read(admin, run, "collect", confirm_file_send=True)
        assert len(receiver.hits) == 2
        assert json.loads(receiver.hits[-1][-1])["docs"] == [
            dict(name=DOCUMENTS[i]["name"], mime=MIME, data=DOCUMENTS[i]["contentBase64"]) for i in order
        ]
        attempt = next(row for row in run["attempts"] if row["job_id"] == "collect")
        (final,) = attempt["result"]["connections"][0]["files"]["@file/0"]
        destination = dict(download, field_id=final["field_id"], id=final["id"])
        assert (await admin.post("/api/files", json=dict(destination, id=files[0]["id"]))).status_code != 200
        response = (await admin.post("/api/files", json=destination)).json()
        assert base64.b64decode(response["content"]) == receiver.response_body
        assert response["content"] not in str(run)
        with transaction(root / WORK) as db:
            assert db.execute("SELECT count(*) FROM work_attachments").fetchone()[0] == 3
            stored = "\n".join(db.iterdump())
            assert response["content"] not in stored and DOCUMENTS[1]["contentBase64"] not in stored


def test_copy_reissues_source_jobs_and_refuses_unknown_or_ambiguous_selection():
    definition = flow({"id": "first"}, {"id": "second"}, [BY_NAME])
    definition["nodes"]["collect"]["flow_inputs"] = [dict(BY_POSITION)]
    copied = _copy_definition_nodes(definition)
    job = next(j for j in copied["nodes"].values() if "flow_inputs" in j)
    assert job["api_connections"][0]["inputs"]["attachment109"]["files"][0]["job_id"] == job["deps"][0]
    assert job["flow_inputs"][0]["job_id"] == job["deps"][0] != "lookup"
    for bad in (
        dict(REF, field="count"),
        dict(REF, selection={"by": "name", "name": "../가.pdf"}),
        dict(REF, selection={"by": "position", "index": True}),
        dict(REF, id="spoof"),
    ):
        assert not connections.valid_file_ref(bad)
    one = dict(named=True, name="나.pdf")
    for group in ([one, one], [dict(one, named=False)], [dict(one, name="다.pdf")]):
        with pytest.raises(WorkflowError):
            attachments.selected_response(BY_NAME, group)
    with pytest.raises(WorkflowError):
        attachments.selected_response(dict(REF, selection={"by": "position", "index": 1}), [one])


@pytest.mark.parametrize(
    "bad", [None, {}, {"contentBase64": "not-base64"}, {"contentBase64": "c2VjcmV0PWtleQ=="}]
)
def test_hidden_or_missing_file_cannot_shift_sibling_index(bad):
    capture = response_files.capture_for({"response_files": [RULE]}, ["@file/0"])
    with pytest.raises(WorkflowError):
        response_files.inspect_files(
            {"docs": [bad, DOCUMENTS[0]]}, b"", {}, [RULE], (), detect=False, capture=capture
        )


def test_name_type_slots_are_unique_declared_nulls():
    for path in (["docs", 1, "mime"], ["docs", 0, "data"], ["docs", 0, "unknown"]):
        api = analysis("service", "https://example.test/parse")
        api["request_settings"]["json_files"][0]["name_path"] = path
        with pytest.raises(WorkflowError):
            api_catalog.normalize(api, "service")


@pytest.mark.anyio
async def test_response_download_rechecks_owner_run_and_integrity(site, gateway109):
    app, root, password = site
    async with client_for(app) as owner, client_for(app) as viewer:
        await sign_in(owner, EMAIL, password)
        invite = await add_user(owner)
        await activate(viewer, invite)
        team = {"name": "공유 회차 열람자", "members": [invite["id"]], "expected_revision": 0}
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
        original = flow(await reader(owner, gateway109), {"id": "unused"}, [REF])
        lookup = original["nodes"]["lookup"]
        lookup.update(route={"mode": "end"})
        definition = one_job(original, "lookup", lookup)
        run = await read(owner, await start(owner, definition, None), "lookup")
        first = run["attempts"][0]["result"]["connections"][0]["files"]["@file/0"][0]
        params = dict(action="download", run_id=run["id"], id=first["id"], field_id=first["field_id"])
        public = (await viewer.get("/api/workspace", params={"run_id": run["id"]})).json()["run"]
        assert public["attempts"][0]["result"] is None
        assert (await viewer.post("/api/files", json=params)).status_code == 403
        with transaction(root / WORK, write=True) as db:
            db.execute("UPDATE work_attachments SET content=? WHERE id=?", (b"changed", first["id"]))
        stale = await owner.post("/api/files", json=params)
        assert stale.status_code != 200 and stale.json()["error"]["code"] == "file_changed"


@pytest.mark.anyio
async def test_failed_response_does_not_save_a_partial_array(site, gateway109, monkeypatch):
    app, root, password = site
    async with client_for(app) as owner:
        await sign_in(owner, EMAIL, password)
        original = flow(await reader(owner, gateway109), {"id": "unused"}, [REF])
        lookup = original["nodes"]["lookup"]
        lookup.update(route={"mode": "end"})
        run = await start(owner, one_job(original, "lookup", lookup), None)
        monkeypatch.setattr(attachments, "RUN_LIMIT", len(base64.b64decode(DOCUMENTS[0]["contentBase64"])))
        run = await read(owner, run, "lookup", status=400)
        assert run["attempts"][0]["result"]["error"]["code"] == "file_limit"
        with transaction(root / WORK) as db:
            if attachments._exists(db):
                assert not db.execute("SELECT 1 FROM work_attachments").fetchone()
