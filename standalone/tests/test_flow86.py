"""Exercise the real API, role, publication, route and persistence boundaries of 86."""

import secrets

import pytest

from ees.app import create_app
from ees.engine.workspace import _copy_definition_nodes, definition_check
from ees.starters import _shift

from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in
from .test_flow78 import change, publish, read, start
from .test_flow78 import flow as flow
from .test_starters import get
from .test_starters import profile as profile

pytestmark = pytest.mark.anyio


@pytest.fixture
async def shift(profile):
    root, password = profile
    app = create_app(root, HOST)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        yield c, dict(workflow_id=app.state.work.starters["shift"], version=1), app


async def answer(c, r, verdict="completed", checks=(), note="", status=200, **params):
    return (
        await send(
            c,
            "review_job",
            run_id=r["id"],
            job_id=r["path"]["current"],
            expected_revision=r["revision"],
            check_ids=list(checks),
            verdict=verdict,
            note=note,
            status=status,
            **params,
        )
    ).get("run")


@pytest.mark.parametrize(
    ("eq", "manual", "alarm"),
    [("EQ-0001", False, False), ("EQ-0007", False, True), ("EQ-EMPTY", True, False), ("EQ-FAIL", True, True)],
)
async def test_one_target_verdict_and_conditional_handoff(shift, eq, manual, alarm):
    c, ref, _ = shift
    r = (await send(c, "start_run", **ref, inputs={"eq": eq}))["run"]
    r = await read(c, r, "lookup", status=400 if eq == "EQ-FAIL" else 200)
    if manual:
        assert r["path"]["current"] == "review" and r["jobs"]["review"]["effective_inputs"] == {"eq": eq}
        await answer(c, r, checks=["plate"], status=400)
        r = await answer(c, r, "unknown", ["plate"], "현장 확인 중")
        r = (await get(c, "workspace?run_id=" + r["id"]))["run"]
        assert r["path"]["current"] == "review"
        assert r["jobs"]["review"]["timeline"][-1]["held"]
        r = await answer(c, r, "action_required" if alarm else "completed", ["plate", "lamp"])
        assert r["path"]["receipts"][0]["resolved_by"] == r["jobs"]["review"]["current_attempt"]
        assert len(r["jobs"]["review"]["timeline"]) == 2
    if alarm:
        assert r["path"]["current"] == "collect"
        assert r["jobs"]["collect"]["effective_inputs"] == {"eq": eq}
        r = await read(c, r, "collect")
        calls = r["attempts"][0]["result"]["connections"]
        assert calls[0]["items"][0]["row"]["code"] == "E104"
        assert calls[1]["items"][0]["row"]["step"] == "센서 연결 확인"
    else:
        assert r["jobs"]["collect"]["status"] == "excluded"
    assert r["path"]["current"] == "record"
    await answer(c, r, checks=["told"], status=400)
    r = await answer(c, r, checks=["told"], note="교대자에게 전달")
    src = next(a for a in r["attempts"] if a["job_id"] == "record")["snapshot"]["prerequisite_sources"]
    assert ("collect" in src) == alarm
    if alarm:
        assert src["collect"]["attempt_id"] == r["jobs"]["collect"]["current_attempt"]
    assert r["progress"]["remaining"] == 0
    r = await change(c, r, "close_run")
    assert r["status"] == "completed"


async def test_unverified_needs_a_reason_and_does_not_approve(shift):
    c, ref, _ = shift
    r = (await send(c, "start_run", **ref, inputs={"eq": "EQ-EMPTY"}))["run"]
    r = await read(c, r, "lookup")
    await answer(c, r, "unchecked", status=400)
    r = await answer(c, r, "unchecked", note="현장 접근 불가")
    assert r["path"]["receipts"][-1]["incomplete"]
    assert (
        r["jobs"]["review"]["status"] == "failed" and not r["jobs"]["review"]["decision_summary"]["all_approved"]
    )
    assert r["jobs"]["record"]["status"] == "excluded"
    assert (await change(c, r, "close_run"))["status"] == "completed"


async def test_required_review_fallback_and_copy(shift):
    c, _, app = shift
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = "대체 메모 확인"
    spec["nodes"]["record"]["confirmation_note_required"] = False
    spec["nodes"]["record"]["review_source"]["whenMissing"] = "note"
    pub = await publish(c, spec, legacy_work=app.state.work)
    for eq in ("EQ-0001", "EQ-0007"):
        r = (await send(c, "start_run", **pub, inputs={"eq": eq}))["run"]
        r = await read(c, r, "lookup")
        if eq == "EQ-0001":
            await answer(c, r, checks=["told"], status=400)
            r = await answer(c, r, checks=["told"], note="현장에서 확인")
        else:
            r = await read(c, r, "collect")
            r = await answer(c, r, checks=["told"])
        assert (await change(c, r, "close_run"))["status"] == "completed"
    spec["id"] = "check"
    cloned = _copy_definition_nodes(spec)
    assert not definition_check(cloned)[0]
    assert all(n.get("context_input", {}).get("job_id") != "lookup" for n in cloned["nodes"].values())
    assert (
        next(n for n in cloned["nodes"].values() if n["name"] == "알람 원인 확인")["api_connections"][0][
            "inputs"
        ]["eq_id"]["shared"]["job_id"]
        != "lookup"
    )
    del spec["nodes"]["record"]["review_source"]["whenMissing"]
    assert definition_check(spec)[0]


async def test_isolated_published_api_trial_real_and_stage_resume(shift):
    c, ref, _ = shift
    window = secrets.token_urlsafe()
    pick = dict(kind="api", key="collect", connectionId="guide")
    for invalid in (
        {**pick, "connectionId": "other"},
        {**pick, "keys": ["lookup"]},
        {"kind": "stage", "key": "review", "entry": "lookup"},
    ):
        await send(c, "start_scope", **ref, pick=invalid, status=400)
    values = {'["collect","guide","code"]': "E888"}
    r = (await send(c, "start_scope", **ref, pick=pick, inputs=values, trial=True, try_window=window))["run"]
    assert r["trial"] and r["unit84"]["keys"] == ["collect"]
    assert not (await get(c, "graph"))["runs"]
    check = {"run_id": r["id"], "published": True, "try_window": window}
    assert (await c.post("/api/trial", json={**check, "try_window": secrets.token_urlsafe()})).status_code == 404
    await send(c, "execute_job", run_id=r["id"], job_id="collect", expected_revision=1, try_window=window)
    response = (await c.post("/api/trial", json=check)).json()
    assert set(response) == {"ok", "try"}
    trial = response["try"]
    (call,) = trial["attempts"][0]["result"]["connections"]
    assert call["items"][0]["row"]["step"] == "설비 점검 이력 확인"
    assert not (await get(c, "graph"))["runs"]
    live = (await send(c, "start_scope", **ref, pick=pick, inputs=values))["run"]
    await read(c, live, "lookup", status=400)
    live = await read(c, live, "collect")
    assert live["progress"]["total"] == 1 and not live["path"]["current"]
    await change(c, live, "close_run")
    stage = dict(kind="stage", key="review", entry="review")
    actual = (await send(c, "start_scope", **ref, pick=stage, inputs={"eq": "EQ-0007"}))["run"]
    assert actual["jobs"]["review"]["effective_inputs"] == {"eq": "EQ-0007"}
    await send(c, "start_run", **ref, status=400)
    await send(c, "start_scope", **ref, pick=pick, inputs=values, status=400)
    actual = await answer(c, actual, "unknown", note="확인 중")
    saved = (await get(c, "workspace?run_id=" + actual["id"]))["run"]
    assert saved["jobs"]["review"]["timeline"][-1]["held"] and saved["unit84"]["entry"] == "review"
    actual = await answer(c, saved, "action_required", ["plate", "lamp"])
    actual = await read(c, actual, "collect")
    assert actual["path"]["boundary"] == "record" and not actual["path"]["current"]
    assert actual["jobs"]["record"]["status"] == "excluded"
    assert (await change(c, actual, "close_run"))["status"] == "completed"
    assert len((await get(c, "graph"))["runs"]) == 2


async def test_match_scope_only_filters_current_edge(flow):
    c, hits, definition = flow
    definition["nodes"]["lookup"]["route"]["rules"][0].update(onlyMatches=True, field="eqId", value="EQ-104")
    r = await start(c, definition)
    r = await read(c, r, "lookup")
    before = r["attempts"][0]["result"]["connections"][0]["items"]
    keep = {item["row"]["eqId"] for item in before if item["row"]["eqId"] == "EQ-104"}
    assert keep and len(keep) < len(before)
    r = await read(c, r, "collect")
    requests = r["attempts"][0]["result"]["connections"][0]["requests"]
    assert len(requests) == len(keep) == len(hits) - 1
    assert r["attempts"][1]["result"]["connections"][0]["items"] == before


async def test_participant_probe_never_discloses_draft_or_another_window(shift):
    c, ref, app = shift
    invitation = await add_user(c)
    async with client_for(app) as member:
        await activate(member, invitation)
        request = dict(
            **ref,
            pick={"kind": "job", "key": "lookup"},
            trial=True,
            try_window=secrets.token_urlsafe(),
            inputs={"eq": "EQ-0007"},
        )
        await send(member, "start_scope", **request, status=403)
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        r = (await send(member, "start_scope", **request))["run"]
        read_trial = {"try_window": request["try_window"], "published": True, "run_id": r["id"]}
        assert (await c.post("/api/trial", json=read_trial)).status_code == 404
        assert (await member.get("/api/workspace?run_id=" + r["id"])).status_code == 404
        await send(
            member,
            "execute_job",
            run_id=r["id"],
            job_id="lookup",
            expected_revision=1,
            try_window=request["try_window"],
        )
        body = (await member.post("/api/trial", json=read_trial)).json()
        assert set(body) == {"ok", "try"} and body["try"]["jobs"]["lookup"]["status"] == "completed"
        assert "window" not in body["try"]["try"]
        await send(
            member, "try_open", workflow_id=ref["workflow_id"], try_window=request["try_window"], status=403
        )
        assert not (await get(member, "graph"))["runs"]


@pytest.mark.parametrize("policy", ["verify", "jump", "valid"])
async def test_zero_row_gate_is_not_a_failure_or_an_approval(shift, policy):
    c, _, app = shift
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = f"0건일 때 담당자 확인 {policy}"
    node = spec["nodes"]["lookup"]
    node.update(
        human_confirmation=True,
        route={
            **spec["nodes"]["review"]["route"],
            "connection_id": "state",
            "emptyMode": policy,
            "fail": "review",
            "empty": "review",
        },
    )
    pub = await publish(c, spec, legacy_work=app.state.work)
    r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-EMPTY"}))["run"]
    r = await read(c, r, "lookup")
    j = r["jobs"]["lookup"]
    if policy == "jump":
        assert r["path"]["current"] == "review"
        assert r["path"]["receipts"][0]["via"] == "empty"
        assert not j["decisions"] and not j.get("timeline")
        return
    assert j["status"] == "waiting_confirmation" and not r["path"]["receipts"]
    proof = dict(attempt_id=j["current_attempt"], result_revision=j["result_revision"])
    await answer(c, r, attempt_id="not-current", result_revision=j["result_revision"], status=409)
    if policy == "verify":
        await answer(c, r, status=400, **proof)
    r = await answer(c, r, note="전화로 확인" if policy == "verify" else "", **proof)
    receipt = r["path"]["receipts"][0]
    assert receipt["via"] == "otherwise" and r["path"]["current"] == "record"
    if policy == "verify":
        assert receipt["resolved_by"] == j["current_attempt"]
    else:
        assert "problem" not in receipt


async def test_invalid_unit_and_stale_publication_do_not_persist(shift):
    c, ref, _ = shift
    pick = dict(kind="api", key="collect", connectionId="guide")
    await send(c, "start_scope", **ref, pick=pick, inputs={"eq": "EQ-0007"}, status=400)
    await send(c, "start_scope", **ref, pick=pick, inputs={'["collect","alarm","device"]': "EQ-0007"}, status=400)
    await send(c, "start_scope", **{**ref, "version": 2}, pick=pick, status=409)
    assert not (await get(c, "graph"))["runs"]
    for patch in ({"caption": "a" * 49}, {"onlyMatches": "true"}, {"onlyMatches": True, "field": ""}):
        spec = _shift()
        spec["nodes"]["lookup"]["route"]["rules"][0].update(patch)
        await send(c, "create_workflow", system_id="EMS", definition=spec, status=400)


async def test_checklist_cannot_be_bypassed_and_old_human_flags_are_supported(shift):
    c, _, app = shift
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = "담당자 수동 작업과 연결 확인"
    spec["nodes"]["record"].pop("review_source")
    spec["nodes"]["record"].update(
        human_confirmation=False, confirmation_note_required=False, confirmation_items=[]
    )
    pub = await publish(c, spec, legacy_work=app.state.work)
    r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-EMPTY"}))["run"]
    r = await read(c, r, "lookup")
    await answer(c, r, checks=["lamp"], status=400)
    r = await answer(c, r, checks=["plate", "lamp"])
    r = await answer(c, r, "unknown", note="교대자 대기")
    assert r["path"]["current"] == "record"
    assert (await get(c, "graph"))["runs"][0]["verdict"]["held"]
    r = await answer(c, r, note="교대자 확인")
    assert not r["path"]["current"] and r["jobs"]["record"]["status"] == "completed"
    assert "verdict" not in (await get(c, "graph"))["runs"][0]
    assert len(r["jobs"]["record"]["timeline"]) == 2


async def test_dynamic_choice_is_rechecked_on_the_consuming_job(flow):
    c, hits, definition = flow
    lookup = definition["nodes"]["lookup"]
    collect = definition["nodes"]["collect"]
    lookup["inputs"][0].update(type="single", options_source="common", options_query={"kind": "systems"})
    history = collect["api_connections"][0]
    history.pop("per")
    lookup["api_connections"] = [dict(history, id="state", inputs={"eqId": {"input": "plant"}})]
    lookup["route"]["rules"][0].update(field="eqId", value="EMS")
    history["inputs"]["eqId"] = {
        "input": "plant",
        "shared": {"job_id": "lookup", "connection_id": "state", "name": "eqId", "label": "시스템"},
    }
    collect["deps"] = []
    del collect["connection_deps"]
    r = await start(c, definition, "EMS")
    r = await read(c, r, "lookup")
    assert r["path"]["current"] == "collect"
    r = await read(c, r, "collect")
    assert hits == ["/ems/history?eqId=EMS"] * 2
    snapshot = next(a["snapshot"] for a in r["attempts"] if a["job_id"] == "collect")
    assert snapshot["options"]["plant"]["context"]["job_id"] == "collect"
    assert snapshot["inputs"] == {"plant": "EMS"}


async def test_manual_review_transfers_only_after_release_and_keeps_both_actors(shift):
    c, ref, app = shift
    invitation = await add_user(c)
    async with client_for(app) as member:
        await activate(member, invitation)
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        r = (
            await send(
                c,
                "start_scope",
                **ref,
                pick=dict(kind="stage", key="review", entry="review"),
                inputs={"eq": "EQ-0007"},
            )
        )["run"]
        r = await answer(c, r, "unknown", ["plate"], "교대 후 재확인")
        held = r["jobs"]["review"]["current_attempt"]
        await answer(member, r, "completed", ["plate", "lamp"], status=400)
        r = await change(c, r, "release_task", job_id="review")
        saved = (await get(member, "workspace?run_id=" + r["id"]))["run"]
        assert saved["jobs"]["review"]["timeline"][-1]["held"]
        r = await answer(member, saved, "action_required", ["plate", "lamp"])
        assert r["path"]["current"] == "collect"
        timeline = r["jobs"]["review"]["timeline"]
        assert len(timeline) == 2 and timeline[0]["actor"] != timeline[1]["actor"]
        assert {e["attempt"] for e in timeline} == {held}


async def test_release_does_not_transfer_actor_private_api_evidence(shift):
    c, _, app = shift
    invitation = await add_user(c)
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = "개인 조회 근거 확인"
    lookup = spec["nodes"]["lookup"]
    lookup.update(
        human_confirmation=True,
        route={**spec["nodes"]["review"]["route"], "connection_id": "state", "fail": "review", "empty": "review"},
    )
    pub = await publish(c, spec, legacy_work=app.state.work)
    async with client_for(app) as member:
        await activate(member, invitation)
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-0007"}))["run"]
        r = await read(c, r, "lookup")
        j = r["jobs"]["lookup"]
        proof = dict(attempt_id=j["current_attempt"], result_revision=j["result_revision"])
        r = await answer(c, r, "unknown", note="추가 확인 중", **proof)
        r = await change(c, r, "release_task", job_id="lookup")
        before = (await get(member, "workspace?run_id=" + r["id"]))["run"]
        assert before["attempts"][0]["result"] is None
        await answer(member, before, "completed", status=403, **proof)
        current = (await get(c, "workspace?run_id=" + r["id"]))["run"]
        assert current["revision"] == r["revision"]
        assert current["jobs"]["lookup"]["status"] == "waiting_confirmation"


async def test_saved_human_whole_job_does_not_require_old_checklist_ids(shift):
    c, _, app = shift
    definition = _shift()
    definition["name"] = definition["nodes"]["root"]["name"] = "작업 전체 확인으로 변경된 절차"
    definition["nodes"]["review"]["result_block"] = "human_confirm"
    assert definition["nodes"]["review"]["confirmation_items"]
    pub = await publish(c, definition, legacy_work=app.state.work)
    run = (await send(c, "start_run", **pub, inputs={"eq": "EQ-EMPTY"}))["run"]
    run = await read(c, run, "lookup")
    run = await answer(c, run, "unknown", note="점검 재개 예정")
    run = await answer(c, run, "completed", note="확인 완료")
    assert run["path"]["current"] == "record"
    job = run["jobs"]["review"]
    assert job["status"] == "completed"
    assert [d["item_id"] for d in job["decisions"]] == ["job"]
    attempt = next(a for a in run["attempts"] if a["id"] == job["current_attempt"])
    assert attempt["result"]["items"] == []


async def test_inherited_run_input_invalidates_consumers_and_their_dependents(shift):
    c, _, app = shift
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = "각자 수행하는 설비 점검"
    spec["job_order"] = "dependencies"
    nodes = spec["nodes"]
    for node in nodes.values():
        node.pop("route", None)
    for key in ("review", "record"):
        nodes[key].update(result_block="human_confirm", confirmation_items=[], confirmation_note_required=False)
    nodes["record"].update(deps=["review"])
    del nodes["record"]["context_input"], nodes["record"]["review_source"]
    assert not definition_check({**spec, "id": "fixture"})[0]
    pub = await publish(c, spec, legacy_work=app.state.work)
    r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-0007"}))["run"]
    assert "path" not in r
    for key in ("lookup", "collect"):
        r = await read(c, r, key)
    for key in ("review", "record"):
        r = await change(c, r, "human_confirm", job_id=key, verdict="completed")
    keys = {"lookup", "review", "collect", "record"}
    for key in keys:
        assert r["jobs"][key]["status"] == "completed"
    r = await change(c, r, "save_inputs", inputs={"eq": "EQ-0001"})
    assert {k for k, j in r["jobs"].items() if j["status"] == "review_required"} == keys
    r = await read(c, r, "lookup")
    await send(c, "close_run", run_id=r["id"], expected_revision=r["revision"], status=400)
    r = await read(c, r, "collect")
    for key in ("review", "record"):
        r = await change(c, r, "human_confirm", job_id=key, verdict="completed")
    assert (await change(c, r, "close_run"))["status"] == "completed"


@pytest.mark.parametrize("source", ["workflow", "review", "record"])
async def test_graph_verdict_does_not_strand_custom_reviewers(source):
    spec = dict(_shift(), id="fixture")
    if source == "record":
        spec["nodes"]["record"]["review_source"]["whenMissing"] = "note"
    config = spec if source == "workflow" else spec["nodes"][source]
    config["judgments"] = [{"id": "ok", "label": "검수 완료", "status": "completed"}]
    assert not definition_check(spec, complete=False)[0]
    assert any("사용자 정의 판정" in error for error in definition_check(spec)[0])
    # A job can still opt out of the inherited custom choices.
    if source == "workflow":
        spec["nodes"]["review"]["judgments"] = []
    elif source == "review":
        del spec["nodes"]["review"]["route"]
    else:
        spec["nodes"]["record"]["review_source"]["whenMissing"] = "skip"
    assert not definition_check(spec)[0]


async def test_unresolved_private_lookup_retains_only_a_neutral_marker(shift):
    c, _, app = shift
    spec = _shift()
    spec["name"] = spec["nodes"]["root"]["name"] = "점검 결과 비공개"
    nodes = spec["nodes"]
    nodes["root"]["children"] = ["initial"]
    spec["nodes"] = {k: nodes[k] for k in ["root", "initial", "lookup"]}
    nodes["lookup"]["route"] = {"mode": "end"}
    pub = await publish(c, spec)
    invitation = await add_user(c)
    async with client_for(app) as member:
        await activate(member, invitation)
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-EMPTY"}))["run"]
        r = await read(c, r, "lookup")
        r = await change(c, r, "close_run")
        assert r["path"]["receipts"][0]["problem"] == "조회 0건"
        other = (await get(member, "workspace?run_id=" + r["id"]))["run"]
        assert other["status"] == "completed" and other["attempts"][0]["result"] is None
        (receipt,) = other["path"]["receipts"]
        assert receipt["via"] == "private" and "problem" not in receipt
        assert receipt["unresolved"] is True
        again = (await get(c, "workspace?run_id=" + r["id"]))["run"]
        assert again["path"] == r["path"]


async def test_sequential_fallback_without_a_fork_can_still_be_reviewed(shift):
    c, _, _ = shift
    spec = _shift()
    nodes = spec["nodes"]
    spec["name"] = nodes["root"]["name"] = "설비 점검 대체 근거"
    nodes["root"]["children"] = ["initial", "finish"]
    spec["nodes"] = {key: nodes[key] for key in ("root", "initial", "lookup", "finish", "record")}
    for n in spec["nodes"].values():
        n.pop("route", None)
    nodes["record"].update(
        confirmation_note_required=False,
        review_source=dict(job_id="lookup", connection_id="state", field="state", whenMissing="note"),
    )
    pub = await publish(c, spec)
    r = (await send(c, "start_run", **pub, inputs={"eq": "EQ-EMPTY"}))["run"]
    r = await read(c, r, "lookup")
    assert r["path"]["current"] == "record"
    await answer(c, r, checks=["told"], status=400)
    r = await answer(c, r, checks=["told"], note="현장에서 설비 상태를 확인하고 인계했습니다.")
    assert r["path"]["receipts"][0]["resolved_by"] == r["jobs"]["record"]["current_attempt"]
    assert (await change(c, r, "close_run"))["status"] == "completed"


@pytest.mark.parametrize("restriction", ["withdrawn", "group"])
async def test_isolated_execution_checks_only_selected_pinned_apis(shift, restriction):
    c, ref, app = shift
    invitation = await add_user(c)
    alarm, guide = _shift()["nodes"]["collect"]["api_connections"]
    op = next(v for v in (await get(c, "catalog"))["api_catalog"]["apis"] if v["id"] == alarm["operation_id"])
    if restriction == "group":
        restricted = (
            await c.post("/api/admin/group", json=dict(expected_revision=0, members=[], name="알람 담당"))
        ).json()
        policy = dict(group_ids=[restricted["id"]])
    else:
        policy = dict(state="withdrawn")
    await send(c, "api_save", api={**op, **policy}, expected_revision=op["revision"])
    async with client_for(app) as actor:
        await activate(actor, invitation)
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        eq = {"eq": "EQ-0007"}
        # A participant can perform a manual inspection unrelated to the unavailable API.
        r = (await send(actor, "start_scope", **ref, pick=dict(kind="job", key="review"), inputs=eq))["run"]
        assert r["unit84"]["keys"] == ["review"]
        r = await answer(actor, r, checks=["plate", "lamp"])
        await change(actor, r, "close_run")
        r = (await send(actor, "start_scope", **ref, pick=dict(kind="stage", key="lookup"), inputs=eq))["run"]
        r = await read(actor, r, "lookup")
        await change(actor, r, "close_run")
        # The guide runs with a substitute input. It cannot also invoke the first API in this job.
        unit = dict(kind="api", key="collect", connectionId=guide["id"])
        values = {'["collect","guide","code"]': "E888"}
        r = (await send(actor, "start_scope", **ref, pick=unit, inputs=values))["run"]
        r = await read(actor, r, "collect")
        (call,) = r["attempts"][0]["result"]["connections"]
        assert call["id"] == "guide" and call["requests"][0]["values"] == {"code": "E888"}
        await change(actor, r, "close_run")
        window = secrets.token_urlsafe()
        trial = (
            await send(actor, "start_scope", **ref, pick=unit, inputs=values, trial=True, try_window=window)
        )["run"]
        await send(
            actor, "execute_job", run_id=trial["id"], job_id="collect", expected_revision=1, try_window=window
        )
        for pick in [
            {"kind": "stage", "key": "review", "entry": "collect"},
            {"kind": "job", "key": "collect"},
            {**unit, "connectionId": alarm["id"]},
        ]:
            denial = await send(
                actor, "start_scope", **ref, pick=pick, inputs=eq, status=403 if restriction == "group" else 400
            )
            assert denial["error"]["code"] == ("api_forbidden" if restriction == "group" else "api_unavailable")
        trial_error = await send(
            actor,
            "start_scope",
            **ref,
            inputs=eq,
            trial=True,
            pick={"kind": "all", "key": "lookup"},
            try_window=window,
            status=400,
        )
        assert trial_error["error"]["code"] == "execution_not_ready"
        err = await send(actor, "start_run", **ref, inputs=eq, status=400)
        assert err["error"]["code"] == "execution_not_ready"
        assert len((await get(actor, "graph"))["runs"]) == 3
    if restriction == "withdrawn":
        # The editor applies the same rule when rehearsing a saved draft.
        info = {"workflow_id": ref["workflow_id"], "try_window": secrets.token_urlsafe()}
        await send(c, "try_open", **info, status=400)
        trial = (await send(c, "try_open", **info, trial_scope=dict(kind="job", id="review")))["run"]
        assert trial["jobs"]["collect"]["status"] == "excluded"
