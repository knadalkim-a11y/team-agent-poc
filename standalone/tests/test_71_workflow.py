"""End-to-end server guarantees for the same practice flows as the HTML mock."""

import json
import secrets
from copy import deepcopy
from uuid import uuid4

import pytest

from ees.engine import api_catalog, api_http, connections
from ees.engine.authoring import WorkflowError
from ees.engine.workspace import WorkspaceMixin, _copy_definition_nodes, definition_check
from ees.install import install
from ees.service import Work
from ees.storage import transaction
from scripts.testkit import practice71 as kit


def command(action, revision, **params):
    return dict(action=action, expected_revision=revision, request_id=uuid4().hex, **params)


@pytest.mark.anyio
async def test_disconnected_practice_examples_and_same_job_authorization(tmp_path, monkeypatch):
    profile = tmp_path / "practice"
    install(profile, kit.EMAIL, secrets.token_urlsafe(25))
    work = Work(profile)
    with transaction(work.accounts.path) as db:
        actor_id = db.execute("SELECT id FROM account").fetchone()["id"]
    actor = work.accounts.lookup(actor_id)
    with kit.examples(port=0) as base:
        services = await kit.seed(work, actor, base)
        grants = {k: dict(base_url=base) for k in services}
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps(grants))
        graph = await work.graph(actor)
        assert len(graph["workflows"]) == 3
        assert len(graph["apis"]) == 7
        assert all("example" not in op and "url" not in op for op in graph["apis"])
        for proc in graph["workflows"]:
            workflow_id = proc["id"]
            node = (await work.workspace_state(actor, workflow_id=workflow_id))["workflow"]["draft"]
            clone = _copy_definition_nodes(node)
            assert not definition_check(clone)[0]
            for job in clone["nodes"].values():
                for link in job.get("api_connections", []):
                    for source in link["inputs"].values():
                        if "result" in source:
                            assert source["result"]["job_id"] in clone["nodes"]
                            assert source["result"]["job_id"] not in node["nodes"]
            started = await work.workspace_command(
                actor, command("start_run", 3, workflow_id=workflow_id, inputs={})
            )
            assert started["ok"]
            run_id = started["run_id"]
            launch = command("execute_job", 1, run_id=run_id, job_id="investigate")
            first = await work.operations.command(actor, launch)
            attempt = first["attempt"]
            assert attempt["status"] == "succeeded", attempt["result"].get("error")
            a, b = attempt["result"]["connections"]
            run = (await Work(profile).workspace_state(actor, run_id=run_id))["run"]
            assert run["jobs"]["investigate"]["status"] == "waiting_confirmation"
            assert len(b["requests"]) == a["count"]
            replay = await work.operations.command(actor, launch)
            assert replay["attempt"]["id"] == attempt["id"]
            if "지그" in proc["name"]:
                assert (a["received"], a["count"], b["count"]) == (12, 6, 11)
                assert [r["values"]["jigId"] for r in b["requests"] if not r["received"]] == ["JIG-701"]
                verdict = command(
                    "decide",
                    run["revision"],
                    run_id=run_id,
                    job_id="investigate",
                    attempt_id=attempt["id"],
                    result_revision=1,
                    verdict="completed",
                    note="현장 기록 대조",
                )
                confirmed = await work.workspace_command(actor, verdict)
                assert confirmed["ok"], confirmed
                more = await work.operations.command(
                    actor, command("execute_job", confirmed["run"]["revision"], run_id=run_id, job_id="further")
                )
                result = more["attempt"]["result"]
                assert (result["call_count"], result["count"]) == (6, 3)
                assert all(r["row"]["items[].task"] == "정밀 교정" for r in result["connections"][0]["items"])
                assert all(
                    src["attempt_id"] == attempt["id"]
                    for src in more["attempt"]["snapshot"]["argument_sources"].values()
                )
                recorded = await work.graph(actor, run_id)
                assert recorded["record"]
                monkeypatch.setenv("EES_WORK_API_SERVICES", "{}")
                hidden = await Work(profile).workspace_state(actor, run_id=run_id)
                assert all(x["result"] is None for x in hidden["run"]["attempts"])
                monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps(grants))
            if "알람" in proc["name"]:
                assert (a["received"], a["count"], b["count"]) == (8, 4, 4)
                assert [(q["values"]["eqId"], q["values"]["code"]) for q in b["requests"]] == [
                    ("EQ-01", "A01"),
                    ("EQ-02", "A01"),
                    ("EQ-03", "B02"),
                    ("EQ-04", "C30"),
                ]
                assert [i["row"]["data[].action"] for i in b["items"]][:2] == [
                    "접점 마모 점검",
                    "배선·커넥터 확인",
                ]
            if "LOT" in proc["name"]:
                assert (a["received"], a["count"], b["count"]) == (9, 4, 4)
                assert {i["row"]["data[].lotId"] for i in b["items"]} == {
                    "LOT-102",
                    "LOT-103",
                    "LOT-104",
                    "LOT-109",
                }


def test_long_graph_reused_prerequisites_and_implicit_order():
    nodes = {
        "root": dict(id="root", name="절차", type="p", parent=None, children=["stage"], deps=[]),
        "stage": dict(id="stage", name="단계", type="t", parent="root", children=[], deps=[]),
    }
    definition = dict(
        id="proc", name="설비 점검", system_id="EMS", category="ops", job_order="sequential", nodes=nodes
    )
    for i in range(190):
        key = f"task-{i}"
        nodes[key] = dict(
            id=key,
            name=f"점검 {i}",
            type="j",
            mode="human",
            result_block="human_confirm",
            parent="stage",
            children=[],
            deps=list(nodes["stage"]["children"][-2:]),
        )
        nodes["stage"]["children"].append(key)
    assert not definition_check(definition)[0]
    assert connections.gate_before(definition, "task-173") == "task-172"
    nodes["task-0"]["deps"] = ["task-189"]
    assert definition_check(definition)[0]
    for job in nodes.values():
        job["deps"] = []
    nodes["task-4"]["deps"] = ["task-12"]
    assert definition_check(definition)[0]
    definition.pop("job_order")
    assert not definition_check(definition)[0]


def test_read_shape_group_and_row_limits():
    ref = dict(job_id="j", connection_id="a", field="v", mode="each")
    a = dict(id="a", operation_id="read", version=1, inputs={}, outputs=["v"])
    b = dict(id="b", operation_id="read", version=1, inputs={"target": {"result": ref}}, outputs=["v"])
    job = dict(id="j", mode="tool", type="j", result_block="human_confirm", api_connections=[a, b])
    assert not connections.shape_error(job)
    for override in (
        dict(api_connections=[]),
        dict(api_connections=[a, a]),
        dict(api_binding={}),
        dict(mode="human"),
        dict(api_connections=[{**a, "id": str(i)} for i in range(17)]),
    ):
        assert connections.shape_error({**job, **override})
    op = dict(method="GET", fields=[dict(path="v", type="string")], inputs=[])
    target = {**op, "inputs": [dict(name="target", required=True, type="string")]}
    ports = {}
    with pytest.raises(WorkflowError):
        connections._validate_fields(job, b, target, ports, set())
    with pytest.raises(WorkflowError):
        connections._validate_fields(job, a, {**op, "method": "POST"}, ports, set())
    connections._validate_fields(job, a, op, ports, set())
    connections._validate_fields(job, b, target, ports, set())
    rows = [dict(id=str(i), row={"v": str(i)}) for i in range(101)]
    data = {("j", "a"): dict(status="succeeded", items=rows)}
    with pytest.raises(WorkflowError, match="100회"):
        connections.ReadGroup.arguments(None, b, target, data, {}, 100)
    grouped = deepcopy(b)
    grouped["inputs"]["target"]["result"]["mode"] = "batch"
    batch = {**op, "inputs": [dict(name="target", required=True, type="array")]}
    connections._validate_fields(job, grouped, batch, ports, set())
    (sent,) = connections.ReadGroup.arguments(None, grouped, batch, data, {}, 100)
    assert sent[0]["target"] == sent[1]["target"] == [str(i) for i in range(101)]


def test_incompatible_nested_grains_and_overlarge_rows_are_rejected():
    definition = deepcopy(kit.SAMPLES["apis"]["alarms"])
    definition["url"] = "http://127.0.0.1:18771" + definition["path"]
    definition["fields"][0]["path"] = "result.others[].id"
    with pytest.raises(WorkflowError):
        api_catalog.normalize(definition, "service")
    with pytest.raises(WorkflowError):
        api_http._project_rows({"items": {}}, "items[]")
    with pytest.raises(WorkflowError):
        api_http._project_rows({"items": [{"values": [1] * 251}] * 2}, "items[].values[]")
    assert api_http._project_rows({"items": []}, "items[].values[]") == []
    assert len(api_http._project_rows([{"items": [1, 2]}], "$[].items[]")) == 2


def test_run_order_uses_known_conditions_but_keeps_explicit_edges():
    ids = ["active", "skip", "maybe", "next"]
    nodes = {
        "root": dict(type="p", children=["stage"]),
        "stage": dict(type="t", children=ids, parent="root"),
        **{key: dict(type="j", parent="stage", id=key) for key in ids},
    }
    definition = dict(nodes=nodes, job_order="sequential")
    states = dict(active=True, skip=False, maybe=None, next=True)
    prerequisites = WorkspaceMixin._work_prerequisite_jobs
    assert prerequisites(definition, "next", states) == {"maybe"}
    states["maybe"] = False
    assert prerequisites(definition, "next", states) == {"active"}
    assert prerequisites(definition, "next") == {"maybe"}
    assert "next" in WorkspaceMixin._work_dependent_ids(definition, "active", states)
    assert "next" not in WorkspaceMixin._work_dependent_ids(definition, "skip", states)
    nodes["next"]["deps"] = ["skip"]
    assert prerequisites(definition, "next", states) == {"active", "skip"}
    nodes["next"]["deps"] = []
    ref = {"result": {"job_id": "maybe"}}
    for key, binding in [
        ("api_binding", {"inputs": {"line": ref}}),
        ("argument_bindings", {"line": ref}),
        ("api_connections", [{"inputs": {"line": ref}}]),
        ("result_source_job_id", "maybe"),
    ]:
        nodes["next"][key] = binding
        assert prerequisites(definition, "next", states) == {"active", "maybe"}
        del nodes["next"][key]
