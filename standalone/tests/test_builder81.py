"""No-code editor and live execution contracts. Requests only reach the loopback provider."""

import json
import secrets
from copy import deepcopy

import pytest

from ees.service import Work

from .legacy_connections import legacy_draft
from .test_accounts import send
from .test_flow78 import analysis_flow as analysis_flow
from .test_flow78 import change, one_job, read, start, upload
from .test_flow78 import flow as flow
from .test_starters import get

pytestmark = pytest.mark.anyio


@pytest.fixture
def legacy_work(tmp_path, flow):
    return Work(tmp_path / "data")


def chain(definition):
    """The second use consumes the first use in the very same job."""
    first = definition["nodes"]["lookup"]
    second = definition["nodes"]["collect"]["api_connections"][0]
    first["api_connections"].append(second)
    first.update(human_confirmation=True, confirmation_note_required=True)
    first["route"] = {"mode": "end"}
    return one_job(definition, "lookup", first)


async def test_single_api_probe_is_bound_to_use_and_does_not_run_its_sibling(flow, legacy_work):
    c, hits, definition = flow
    definition = chain(definition)
    draft = legacy_draft(legacy_work, definition)
    window = secrets.token_urlsafe()
    target = {"workflow_id": draft["workflow_id"], "try_window": window}
    scope = {"kind": "api", "id": "lookup", "connection_id": "history"}
    for invalid in (
        {"kind": "api", "id": "lookup"},
        dict(scope, id="inspect"),
        dict(scope, operation_id="other"),
        dict(scope, connection_id="foreign"),
        dict(scope, connection_id=[]),
        dict(scope, kind="job"),
        dict(scope, inputs={"eqId": "injected"}),
    ):
        await send(c, "try_open", **target, trial_scope=invalid, status=400)
    run = (await send(c, "try_open", **target, trial_scope=scope))["run"]
    job = run["definition"]["nodes"]["lookup"]
    assert [link["id"] for link in job["api_connections"]] == ["history"]
    assert len(job["inputs"]) == 1
    field = job["inputs"][0]
    assert field["trial_source"]["connection_id"] == "state"
    assert field["id"] != "plant" and job["human_confirmation"] is False
    assert not hits
    await send(
        c,
        "save_inputs",
        run_id=run["id"],
        expected_revision=run["revision"],
        try_window=window,
        inputs={"plant": "P01"},
        status=400,
    )
    run = await change(
        c,
        run,
        "save_inputs",
        inputs={field["id"]: [{"line": i, "values": {"c1": "EQ-104"}} for i in [4, 7]]},
        try_window=window,
    )
    await send(
        c, "execute_job", job_id="lookup", run_id=run["id"], expected_revision=run["revision"], try_window=window
    )
    assert len(hits) == 1 and "history" in hits[0]
    again = (await c.post("/api/trial", json=dict(target, trial_scope=scope))).json()["try"]
    assert again["path"]["current"] == ""
    assert again["attempts"][0]["result"]["call_count"] == 1
    assert again["attempts"][0]["result"]["connections"][0]["requests"][0]["source_rows"]["eqId"] == [
        "line:4",
        "line:7",
    ]
    assert (await c.post("/api/trial", json=dict(target, trial_scope=dict(scope, connection_id="state")))).json()[
        "try"
    ] is None
    fresh = await get(c, "workspace?workflow_id=" + target["workflow_id"])
    original = fresh["workflow"]["draft"]["nodes"]["lookup"]
    assert len(original["api_connections"]) == 2 and original["human_confirmation"] is True
    assert "result" in original["api_connections"][1]["inputs"]["eqId"]


@pytest.mark.parametrize("plant,expected", [("P01", "collect"), ("P03", "review")])
async def test_choice_rejoins_at_one_common_job(flow, plant, expected):
    c, hits, definition = flow
    nodes = definition["nodes"]
    nodes["collect"].update(
        route={"mode": "next", "next": "finish", "empty": "", "fail": "", "connection_id": "history"}
    )
    nodes["review"]["route"] = {"mode": "next", "next": "finish"}
    nodes["finish"] = dict(deepcopy(nodes["review"]), id="finish", name="점검 결과 기록", route={"mode": "end"})
    nodes["act"]["children"].append("finish")
    run = await start(c, definition, plant)
    run = await read(c, run, "lookup")
    assert run["path"]["current"] == expected
    if expected == "review":
        run = await change(c, run, "human_confirm", job_id="review", verdict="completed")
    else:
        run = await read(c, run, "collect")
    assert run["path"]["current"] == "finish"
    run = await change(c, run, "human_confirm", job_id="finish", verdict="completed")
    assert [r["job_id"] for r in run["path"]["receipts"]] == ["lookup", expected, "finish"]
    assert (await change(c, run, "close_run"))["status"] == "completed"


@pytest.mark.parametrize("finish", [{"connection_id": "history"}, {}])
async def test_one_api_step_is_durable_resumable_and_not_a_decision(flow, finish, legacy_work):
    c, hits, definition = flow
    run = await start(c, chain(definition), legacy_work=legacy_work)
    first = dict(run_id=run["id"], expected_revision=run["revision"], job_id="lookup")
    for key in ("history", "bogus", "", [], None):
        await send(c, "execute_job", **first, connection_id=key, status=400)
    assert not hits
    once = dict(**first, request_id=secrets.token_hex(), connection_id="state")
    one = await send(c, "execute_job", **once)
    duplicate = await send(c, "execute_job", **once)
    assert one["ok"] and one["attempt"]["status"] == "api_pending"
    assert one["attempt"]["id"] == duplicate["attempt"]["id"] and duplicate["ok"]
    assert len(hits) == 1
    run = (await get(c, "workspace?run_id=" + run["id"]))["run"]
    assert run["progress"]["remaining"] == 1 and not run["path"]["receipts"]
    assert run["jobs"]["lookup"]["status"] == "api_pending"
    prior = run["attempts"][0]
    assert prior["result"]["next_connection_id"] == "history"
    review = dict(run_id=run["id"], expected_revision=run["revision"])
    await send(c, "close_run", **review, status=400)
    await send(
        c,
        "decide",
        **review,
        job_id="lookup",
        attempt_id=prior["id"],
        result_revision=prior["number"],
        verdict="completed",
        note="중간 판정",
        status=400,
    )
    await read(c, run, "lookup", connection_id="state", status=400)
    assert len(hits) == 1
    run = await read(c, run, "lookup", **finish)
    assert len(hits) == 3 and all("history" in h for h in hits[1:])
    assert run["jobs"]["lookup"]["status"] == "waiting_confirmation"
    last = next(x for x in run["attempts"] if x["id"] == run["jobs"]["lookup"]["current_attempt"])
    result = last["result"]
    assert result["continued_from"] == prior["id"] and result["reused_connections"] == 1
    assert result["call_count"] == 3 and result["connections"][0] == prior["result"]["connections"][0]
    assert result["connections"][1]["requests"][0]["source_rows"]["eqId"] == [
        result["connections"][0]["items"][0]["id"]
    ]
    run = await change(
        c,
        run,
        "decide",
        job_id="lookup",
        attempt_id=last["id"],
        result_revision=last["number"],
        verdict="completed",
        note="점검 완료",
    )
    assert run["progress"]["remaining"] == 0 and len(run["path"]["receipts"]) == 1
    assert (await change(c, run, "close_run"))["status"] == "completed"


async def test_input_change_discards_checkpoint_and_empty_is_not_an_http_request(flow, legacy_work):
    c, hits, definition = flow
    run = await start(c, chain(definition), legacy_work=legacy_work)
    run = await read(c, run, "lookup", connection_id="state")
    run = await change(c, run, "save_inputs", inputs={"plant": "P03"})
    assert run["jobs"]["lookup"]["status"] == "review_required"
    await read(c, run, "lookup", connection_id="history", status=400)
    assert len(hits) == 1
    run = await read(c, run, "lookup", connection_id="state")
    assert len(hits) == 2
    run = await read(c, run, "lookup", connection_id="history")
    assert len(hits) == 2
    last = next(x for x in run["attempts"] if x["id"] == run["jobs"]["lookup"]["current_attempt"])
    assert last["result"]["connections"][1]["status"] == "skipped"
    assert last["result"]["count"] == 0 and last["result"]["completeness"] == "empty"


async def test_hand_off_invalidates_unfinished_group(flow, legacy_work):
    c, hits, definition = flow
    run = await start(c, chain(definition), legacy_work=legacy_work)
    run = await read(c, run, "lookup", connection_id="state")
    first = run["jobs"]["lookup"]["current_attempt"]
    run = await change(c, run, "release_task", job_id="lookup")
    assert run["jobs"]["lookup"]["status"] == "review_required"
    await read(c, run, "lookup", connection_id="history", status=400)
    assert len(hits) == 1
    run = await read(c, run, "lookup")
    assert len(hits) == 4
    saved = next(a for a in run["attempts"] if a["id"] == first)
    assert saved["status"] == "api_pending"
    assert run["jobs"]["lookup"]["status"] == "waiting_confirmation"


async def test_two_identical_operations_still_require_two_distinct_connections(flow, legacy_work):
    c, hits, definition = flow
    definition = chain(definition)
    job = definition["nodes"]["lookup"]
    job["api_connections"].insert(1, dict(deepcopy(job["api_connections"][0]), id="second_state"))
    run = await start(c, definition, legacy_work=legacy_work)
    run = await read(c, run, "lookup", connection_id="state")
    await read(c, run, "lookup", connection_id="history", status=400)
    assert len(hits) == 1
    run = await read(c, run, "lookup", connection_id="second_state")
    assert len(hits) == 2 and hits[0] == hits[1]
    run = await read(c, run, "lookup", connection_id="history")
    last = next(a for a in run["attempts"] if a["id"] == run["jobs"]["lookup"]["current_attempt"])
    assert [v["id"] for v in last["result"]["connections"]] == ["state", "second_state", "history"]
    assert last["result"]["reused_connections"] == 2 and len(hits) == 4


async def test_review_reference_only_follows_a_completed_pinned_use(flow):
    from ees.engine.workspace import _copy_definition_nodes, definition_check

    c, hits, definition = flow
    nodes = definition["nodes"]
    definition["id"] = "demo"
    ref = dict(job_id="lookup", connection_id="state")
    nodes["review"]["review_source"] = ref
    # A designated failure handler must not rely on the failed request's evidence.
    assert any("함께 볼" in x for x in definition_check(definition)[0])
    nodes["lookup"].pop("route")
    nodes["act"]["children"] = ["review"]
    del nodes["collect"]
    assert not definition_check(definition)[0]
    for bad in (
        True,
        {},
        dict(ref, rows=[]),
        dict(ref, job_id=[]),
        dict(ref, job_id="review"),
        dict(ref, job_id="absent"),
        dict(ref, connection_id="alarm"),
    ):
        nodes["review"]["review_source"] = bad
        assert any("함께 볼" in x for x in definition_check(definition)[0])
    nodes["review"]["review_source"] = ref
    copy = _copy_definition_nodes(definition)
    copied = next(n for n in copy["nodes"].values() if n.get("review_source"))
    assert copied["review_source"]["job_id"] != "lookup"
    assert copy["nodes"][copied["review_source"]["job_id"]]["name"] == nodes["lookup"]["name"]
    assert not definition_check(copy)[0]
    run = await start(c, definition)
    run = await read(c, run, "lookup")
    run = await change(c, run, "human_confirm", job_id="review", verdict="completed")
    assert len(hits) == 1
    checked = next(a for a in run["attempts"] if a["job_id"] == "review")
    assert (
        checked["snapshot"]["prerequisite_sources"]["lookup"]["attempt_id"]
        == run["jobs"]["lookup"]["current_attempt"]
    )
    assert not checked["inputs"]


async def test_separate_file_confirmation_only_for_the_selected_use(analysis_flow, monkeypatch, legacy_work):
    c, hits, definition, grant, api = analysis_flow
    sid = api["service_id"]
    grant["file_read_paths"] = ["/analyze"]
    monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: grant}))
    history = dict(
        name="설비 보전 내역",
        method="GET",
        purpose="보전",
        service_id=sid,
        url="/history",
        result_path="items",
        inputs=[{"name": "eqId", "label": "설비 ID", "type": "string", "in": "query", "required": True}],
        fields=[{"path": "task", "label": "작업"}],
    )
    op = (await send(c, "api_save", api=history))["api"]
    read_link = dict(
        id="summary",
        operation_id=op["id"],
        version=1,
        inputs={"eqId": {"constant": "EQ-0007"}},
        outputs=["task"],
    )
    job = definition["nodes"]["lookup"]
    job["api_connections"].insert(0, read_link)
    definition = one_job(definition, "lookup", job)
    draft = legacy_draft(legacy_work, definition)
    window = secrets.token_urlsafe()
    probe = (
        await send(
            c,
            "try_open",
            workflow_id=draft["workflow_id"],
            try_window=window,
            trial_scope=dict(kind="api", id="lookup", connection_id="summary"),
        )
    )["run"]
    assert not probe["definition"]["nodes"]["lookup"].get("inputs")
    assert not hits
    run = await start(c, definition, None, legacy_work=legacy_work)
    attachment = await upload(c, run)
    run = await change(c, run, "save_inputs", inputs={"attachments": [attachment]})
    await read(c, run, "lookup", status=400, connection_id="log", confirm_file_send=True)
    assert not hits
    run = await read(c, run, "lookup", connection_id="summary")
    assert hits == ["/ems/history?eqId=EQ-0007"]
    await read(c, run, "lookup", connection_id="log", status=400)
    await read(c, run, "lookup", status=400)
    assert len(hits) == 1
    run = await read(c, run, "lookup", connection_id="log", confirm_file_send=True)
    assert len(hits) == 2 and hits[1][0] == "/ems/analyze" and hits[1][2].count(b"SYNTHETIC E104") == 1
    assert run["jobs"]["lookup"]["status"] == "completed"


async def test_single_api_keeps_prerequisites_without_forwarding_them(flow):
    c, hits, definition = flow
    definition["nodes"]["lookup"]["inputs"] = [
        dict(id="site", label="사업장", type="text", required=True),
        dict(id="other", label="별도 작업 메모", type="text", required=True),
        dict(id="unit", label="사업부", type="single", options=["U1"], depends_on="site", required=True),
        dict(id="plant", label="공장", type="single", options=["P01"], depends_on=["unit"], required=True),
    ]
    draft = await send(c, "create_workflow", definition=definition, system_id="EMS")
    window = secrets.token_urlsafe()
    scope = {"kind": "api", "id": "lookup", "connection_id": "state"}
    result = await send(c, "try_open", workflow_id=draft["workflow_id"], try_window=window, trial_scope=scope)
    run = result["run"]
    fields = run["definition"]["nodes"]["lookup"]["inputs"]
    assert [field["id"] for field in fields] == ["site", "unit", "plant"]
    run = await change(c, run, "save_inputs", inputs=dict(site="S1", unit="U1", plant="P01"), try_window=window)
    await send(
        c, "execute_job", job_id="lookup", run_id=run["id"], expected_revision=run["revision"], try_window=window
    )
    assert hits == ["/ems/equipment?plantCd=P01"]


@pytest.mark.parametrize("kind", ["api", "job", "stage", "all"])
async def test_editor_uses_only_the_current_saved_graph_and_private_window(flow, kind):
    c, hits, definition = flow
    access = (await get(c, "workspace?system_id=EMS"))["capabilities"]["start_access"]
    assert access["system_id"] == "EMS" and access["system"]
    draft = await send(c, "create_workflow", definition=definition, system_id="EMS")
    wid = draft["workflow_id"]
    saved = (await get(c, "workspace?workflow_id=" + wid))["workflow"]
    target = {"workflow_id": wid, "try_window": secrets.token_urlsafe()}
    pick = {"kind": kind, "key": "lookup"}
    if kind == "api":
        pick["connectionId"] = "state"
    args = dict(
        target,
        editor_pick=pick,
        expected_revision=saved["revision"],
        draft_hash=saved["draft_hash"],
        inputs={"plant": "P01"},
    )
    for status, change_set in [
        (409, dict(expected_revision=saved["revision"] + 1)),
        (409, dict(draft_hash="old")),
        (409, dict(trial_scope={"kind": "job", "id": "collect"})),
        (400, dict(editor_pick=dict(pick, key="obsolete"))),
        (400, dict(editor_pick=dict(pick, nodes={}))),
        (400, dict(inputs={"plant": "P01", "unknown": "value"})),
        (400, dict(inputs={"plant": ["P01"]})),
    ]:
        await send(c, "try_open", **{**args, **change_set}, status=status)
    r = (await send(c, "try_open", **args))["run"]
    assert r["trial"] and r["try"]["draft_hash"] == saved["draft_hash"]
    assert r["path"]["current"] == "lookup" and r["inputs"] == {"plant": "P01"}
    if kind != "all":
        assert r["unit84"]["kind"] == kind and r["unit84"]["keys"] == ["lookup"]
    await send(c, "try_open", **args, status=409)
    assert not hits
    await send(
        c,
        "execute_job",
        job_id="lookup",
        run_id=r["id"],
        expected_revision=r["revision"],
        try_window=target["try_window"],
    )
    assert len(hits) == 1 and "P01" in hits[0]
    hidden = await c.post("/api/trial", json=dict(target, try_window=secrets.token_urlsafe()))
    assert hidden.json()["try"] is None
    result = (await c.post("/api/trial", json=target)).json()["try"]
    assert result["attempts"][0]["result"]["connections"][0]["items"]
    assert result["path"]["current"] == ("collect" if kind == "all" else "")
    assert not (await get(c, "graph"))["runs"]
    unchanged = await get(c, "workspace?workflow_id=" + wid)
    assert unchanged["workflow"]["draft"] == saved["draft"]
    assert not unchanged["runs"]
