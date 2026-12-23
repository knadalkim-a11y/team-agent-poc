"""A complete trial uses the real published graph without becoming a production run."""

import secrets

import pytest

from ees.engine.authoring import WorkflowError
from ees.engine.connections import ReadGroup

from .test_accounts import send
from .test_flow86 import answer
from .test_flow86 import shift as shift
from .test_starters import get
from .test_starters import profile as profile

pytestmark = pytest.mark.anyio


async def test_whole_trial_is_window_bound_uses_the_path_and_never_advances_a_live_run(shift):
    c, ref, _ = shift
    window = secrets.token_urlsafe()
    live = (await send(c, "start_run", **ref, inputs={"eq": "EQ-0001"}, graph_run=True))["run"]
    args = {**ref, "try_window": window, "trial": True, "inputs": {"eq": "EQ-0007"}}
    for bad in ({"key": "record"}, {"key": "lookup", "entry": "collect"}):
        await send(c, "start_scope", **args, pick={"kind": "all", **bad}, status=400)
    pick = dict(kind="all", key="lookup")
    await send(c, "start_scope", **{**args, "version": 2}, pick=pick, status=409)
    r = (await send(c, "start_scope", **args, pick=pick))["run"]
    assert r["trial"] and not r.get("unit84") and r["path"]["current"] == "lookup"
    params = {"run_id": r["id"], "try_window": window}
    check = {"published": True, **params}
    assert (await c.post("/api/trial", json={**check, "try_window": secrets.token_urlsafe()})).status_code == 404
    for key in ("lookup", "collect"):
        assert r["path"]["current"] == key
        await send(c, "execute_job", **params, expected_revision=r["revision"], job_id=key)
        r = (await c.post("/api/trial", json=check)).json()["try"]
    assert r["path"]["current"] == "record"
    alarm, method = next(a for a in r["attempts"] if a["job_id"] == "collect")["result"]["connections"]
    assert method["requests"][0]["values"]["code"] == alarm["items"][0]["row"]["code"] == "E104"
    assert method["requests"][0]["source_rows"]["code"] == [alarm["items"][0]["id"]]
    r = await answer(c, r, checks=["told"], note="시험 인계", try_window=window)
    assert not r["path"]["current"]
    assert [row["id"] for row in (await get(c, "graph"))["runs"]] == [live["id"]]
    same = (await get(c, "workspace?run_id=" + live["id"]))["run"]
    assert same["inputs"] == {"eq": "EQ-0001"} and same["revision"] == 1
    assert same["path"]["current"] == "lookup" and not same["attempts"]


def test_optional_run_binding_can_be_absent_without_losing_zero_or_false():
    op = {
        "inputs": [
            {"name": "id", "type": "string", "required": True},
            {"name": "filter", "type": "string", "required": False},
            {"name": "page", "type": "integer", "required": False},
            {"name": "active", "type": "boolean", "required": False},
        ]
    }
    link = {"inputs": {p["name"]: {"input": "from_" + p["name"]} for p in op["inputs"]}}

    def resolve(**values):
        return ReadGroup.arguments(None, link, op, {}, values, 100)

    assert resolve(from_id="X") == [({"id": "X"}, {})]
    assert resolve(from_id="X", from_filter=" ", from_page=0, from_active=False) == [
        ({"id": "X", "page": 0, "active": False}, {})
    ]
    assert resolve(from_id="X", from_filter="ready")[0][0]["filter"] == "ready"
    with pytest.raises(WorkflowError) as exc:
        resolve(from_filter="ready")
    assert exc.value.code == "api_input_required"
    with pytest.raises(WorkflowError) as exc:
        resolve(from_id="X", from_page="wrong")
    assert exc.value.code == "api_input_type"
