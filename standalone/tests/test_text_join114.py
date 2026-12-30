"""Text composition uses actual, permission-checked predecessor rows only."""

import secrets
from urllib.parse import parse_qs, urlsplit

import pytest

from ees.engine import api_binding, connections
from ees.engine.authoring import WorkflowError
from ees.engine.workflow_commands import _copy_definition_nodes

from .test_accounts import activate, add_user, send
from .test_flow78 import flow as flow
from .test_flow78 import procedure, publish, read, start
from .test_starters import get

ID = dict(job_id="lookup", connection_id="state", field="eqId")
NAME = dict(ID, field="name")


def compose(definition):
    link = definition["nodes"]["collect"]["api_connections"][0]
    del link["per"]
    link["inputs"]["eqId"] = {"join": [ID, {"constant": "검사 대상"}, NAME], "separator": " · "}
    return link


@pytest.mark.anyio
@pytest.mark.parametrize("trial", [True, False])
async def test_trial_and_production_send_exact_selected_row_and_keep_constants_off_graph(flow, trial):
    c, hits, definition = flow
    compose(definition)
    published = await publish(c, definition)
    if trial:
        window = secrets.token_urlsafe()
        args = dict(**published, version=1, trial=True, try_window=window)
        await send(c, "start_scope", status=400, **args, pick=dict(kind="job", key="collect"), inputs={})
        run = (
            await send(c, "start_scope", **args, pick=dict(kind="all", key="lookup"), inputs={"plant": "P02"})
        )["run"]
        token = dict(try_window=window, run_id=run["id"])
        for key in ("lookup", "collect"):
            await send(c, "execute_job", job_id=key, expected_revision=run["revision"], **token)
            run = (await c.post("/api/trial", json={**token, "published": True})).json()["try"]
    else:
        run = (await send(c, "start_run", **published, version=1, inputs={"plant": "P02"}))["run"]
        run = await read(c, await read(c, run, "lookup"), "collect")
        graph = await get(c, "graph?run_id=" + run["id"])
        assert "검사 대상" not in str(graph) and "EQ-302" not in str(graph)
        record = graph["record"]
        (item,) = record["stages"][1]["jobs"][0]["connections"][0]["inputs"]
        assert item == dict(name="eqId", kind="join", join=[ID, {"kind": "constant"}, NAME], separator=" · ")
        assert [r["field"] for r in record["attempts"][-1]["sources"]] == ["eqId", "name"]
    assert len(hits) == 2
    assert parse_qs(urlsplit(hits[-1]).query)["eqId"] == ["EQ-302 · 검사 대상 · 중간 검사기"]
    (source,) = (a for a in run["attempts"] if a["job_id"] == "lookup")
    (target,) = (a for a in run["attempts"] if a["job_id"] == "collect")
    refs = target["snapshot"]["argument_sources"]
    assert (
        refs['["history","eqId",0]']["attempt_id"] == refs['["history","eqId",2]']["attempt_id"] == source["id"]
    )


@pytest.mark.anyio
async def test_restricting_one_source_masks_the_entire_combination_and_evidence(flow):
    c, hits, definition = flow
    compose(definition)
    run = await read(c, await read(c, await start(c, definition, "P02"), "lookup"), "collect")
    invite = await add_user(c)
    await send(
        c,
        "save_access",
        principal_kind="user",
        principal_id=invite["id"],
        roles=["viewer"],
        system_id="EMS",
        factory_id="*",
    )
    source = definition["nodes"]["lookup"]["api_connections"][0]["operation_id"]
    op = next(a for a in (await get(c, "catalog"))["api_catalog"]["apis"] if a["id"] == source)
    team = {"name": "조회 전용 팀", "members": [], "expected_revision": 0}
    group = (await c.post("/api/admin/group", json=team)).json()["id"]
    await send(c, "api_save", api=dict(op, group_ids=[group]), expected_revision=op["revision"])
    assert (await c.post("/api/logout", json={})).status_code == 200
    await activate(c, invite)
    graph = await get(c, "graph?run_id=" + run["id"])
    assert "검사 대상" not in str(graph) and "EQ-302" not in str(graph)
    record = graph["record"]
    (item,) = record["stages"][1]["jobs"][0]["connections"][0]["inputs"]
    assert item == dict(name="eqId", kind="unavailable")
    assert not any(attempt["sources"] for attempt in record["attempts"])
    assert len(hits) == 2


@pytest.mark.anyio
async def test_multiple_rows_and_missing_output_are_stopped_before_send(flow):
    c, hits, definition = flow
    link = compose(definition)
    link["inputs"]["eqId"]["join"][0] = dict(ID, field="unknown")
    await send(c, "create_workflow", system_id="EMS", definition=definition, status=400)
    link["inputs"]["eqId"]["join"][0] = ID
    run = await read(c, await start(c, definition), "lookup")
    run = await read(c, run, "collect", status=400)
    attempt = next(row for row in run["attempts"] if row["job_id"] == "collect")
    assert attempt["result"]["error"]["code"] == "api_result_cardinality" and len(hits) == 1


def test_usage_lists_only_joined_field_references():
    definition = procedure("first", "next")
    compose(definition)
    row = {"id": "procedure", "revision": 1}
    (source,) = api_binding._uses_in(definition, "first", "draft", row, include_sources=True)
    (target,) = api_binding._uses_in(definition, "next", "draft", row, include_sources=True)
    assert [d["field"] for d in source["dependent_inputs"]] == ["eqId", "name"]
    assert "검사 대상" not in str([source, target])


def test_duplicate_fields_bad_literals_and_unavailable_paths_are_rejected():
    definition = procedure("first", "next")
    link = compose(definition)
    clone = _copy_definition_nodes(definition)
    task = next(n for n in clone["nodes"].values() if n.get("connection_deps"))
    parts = task["api_connections"][0]["inputs"]["eqId"]["join"]
    assert parts[0]["job_id"] == parts[2]["job_id"] == task["deps"][0] != "lookup"
    for invalid in [
        [],
        [ID, dict(reversed(ID.items()))],
        [dict(ID, field="@file/0")],
        [dict(ID, field="@file/999")],
        [dict(ID, field="api_key")],
        [dict(constant=s) for s in ("Bearer", "hidden")],
        [dict(constant="password=private")],
        [dict(constant="  ")],
        [dict(constant="x" * 1001)],
        [dict(constant=42)],
        [dict(constant=str(i)) for i in range(9)],
        [dict(ID, mode="each")],
    ]:
        link["inputs"]["eqId"] = {"join": invalid, "separator": " "}
        assert connections.shape_error(definition["nodes"]["collect"])
    link["inputs"]["eqId"] = {"join": [ID], "separator": "bad"}
    assert connections.shape_error(definition["nodes"]["collect"])


def test_compose_requires_one_present_safe_scalar_for_each_result():
    source = {"join": [ID, {"constant": "측정"}, NAME], "separator": "\n"}
    data = {"status": "succeeded", "items": []}
    available = {("lookup", "state"): data}
    with pytest.raises(WorkflowError):
        connections._joined(source, available)
    for bad in (None, "  ", ["item"], {}, float("inf"), float("nan"), "[가림]", "token=sample", "Bearer hidden"):
        data["items"] = [{"id": "row", "row": {"eqId": 1, "name": bad}}]
        with pytest.raises(WorkflowError):
            connections._joined(source, available)
    data["items"] = [{"id": "row", "row": {"eqId": 0.0, "name": False}}]
    assert connections._joined(source, available)[0] == "0\n측정\nfalse"
    data["items"][0]["row"].update(eqId=1.5, name=" 한글 ")
    assert connections._joined(source, available)[0] == "1.5\n측정\n 한글 "
    data["items"][0]["row"].update(eqId=1.25e-6, name=-1.5e-7)
    assert connections._joined(source, available)[0] == "0.00000125\n측정\n-1.5e-7"
