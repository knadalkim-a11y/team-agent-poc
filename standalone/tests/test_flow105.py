"""105 full HTTP registration, typed comparisons and human handoffs in the real engine."""

import json
from copy import deepcopy

import pytest

from ees import training
from ees.engine.workspace import _copy_definition_nodes, definition_check

from .test_accounts import send
from .test_flow78 import change, publish, read
from .test_flow78 import flow as flow
from .test_flow86 import answer
from .test_starters import get

pytestmark = pytest.mark.anyio


def operation(url, *, service=training.PRACTICE_SERVICE, post=False, rows=None):
    return dict(
        name="품목별 수량 확인",
        purpose="보충 요청 검토",
        service_id=service,
        url=url,
        method="POST" if post else "GET",
        http101=True,
        read_only_post=post,
        result_path="",
        inputs=[
            dict(
                name="filter.center" if post else "center",
                label="창고",
                required=True,
                type="string",
                **{"in": "body" if post else "query"},
            )
        ],
        fields=[
            dict(path=field, type="number", label=label)
            for field, label in [("current", "현재고"), ("minimum", "안전재고")]
        ],
        example=rows,
    )


async def test_live_read_post_requires_exact_operator_approval_at_probe_save_and_use(flow, provider, monkeypatch):
    c, hits, _ = flow
    base, _ = provider
    sid = next(s["id"] for s in (await get(c, "catalog"))["api_catalog"]["services"] if s["name"] == "EMS")
    cfg = {"base_url": base}

    def allow(*paths):
        cfg["post_read_paths"] = list(paths)
        monkeypatch.setenv("EES_WORK_API_SERVICES", json.dumps({sid: cfg}))

    api = operation(base + "/analyze", service=sid, post=True)
    api.update(fields=[dict(path="items[].code", label="판정", type="string")], result_path="items[]")
    args = {"filter.center": "WH123"}
    for path in ("/", "/analyze/", "/Analyze", "/ana", "/analyze?x=1"):
        allow(path)
        rejected = await send(c, "api_probe", api=api, arguments=args, discover=True, status=403)
        assert rejected["error"]["code"] == "post_read_forbidden"
    await send(c, "api_save", api=api, status=403)
    allow("/analyze")
    for suffix in ("/child", "?act=change", "/other"):
        await send(c, "api_probe", api=dict(api, url=api["url"] + suffix), arguments=args, status=403)
    preview = await send(c, "api_probe", api=dict(api, read_only_post=False), arguments=args)
    assert preview["result"]["status"] == "preview" and hits == []
    probe = await send(c, "api_probe", api=api, arguments=args, discover=True)
    assert probe["result"]["observed"]["items"][0]["code"] == "E104"
    assert hits[0][0] == "/ems/analyze" and json.loads(hits[0][2]) == {"filter": {"center": "WH123"}}
    saved = (await send(c, "api_save", api=api))["api"]
    assert saved["read_only_post"] and saved["url"] == api["url"] and "WH123" not in str(saved)
    binding = {"api_id": saved["id"], "version": 1, "expected_revision": 1, "arguments": args, "transient": True}
    await send(c, "api_test", **binding)
    allow()
    await send(c, "api_test", **binding, status=403)
    assert len(hits) == 2


async def inventory(c, definition, *, operand="row", ceiling=8, value=4, first_minimum=12, nested=False):
    source = operation("http://stock.example.test:8001/v1/limit", rows={"current": 0, "minimum": ceiling})
    if nested:
        source["result_path"] = "data.limit"
        source["example"] = {"data": {"limit": source["example"]}}
    raw = [{"current": 15, "minimum": first_minimum}, {"current": value, "minimum": 7}]
    other = operation("http://stock.example.test:8001/v1/check", post=True, rows={"data": {"items": raw}})
    other["result_path"] = "data.items[]"
    for f in other["fields"]:
        f["path"] = "data.items[]." + f["path"]
    other["fields"][0]["nullable"] = True
    other["fields"][1]["nullable"] = True
    first = (await send(c, "api_save", api=source))["api"]
    second = (await send(c, "api_save", api=other))["api"]
    d = deepcopy(definition)
    d["name"] = d["nodes"]["root"]["name"] = "발주 전 수량 점검"
    a, b, r = [d["nodes"][k] for k in ("lookup", "collect", "review")]
    a["api_connections"] = [
        dict(
            id="limit",
            operation_id=first["id"],
            version=1,
            inputs={"center": {"input": "plant"}},
            outputs=["current", "minimum"],
        )
    ]
    a["route"] = dict(mode="next", next="collect", connection_id="limit", empty="review", fail="review")
    a["inputs"].append(dict(id="threshold", type="number", label="입고 기준", required=True))
    b.pop("local_result")
    b["api_connections"] = [
        dict(
            id="stock",
            operation_id=second["id"],
            version=1,
            inputs={
                "filter.center": {
                    "input": "plant",
                    "shared": {"job_id": "lookup", "name": "center", "connection_id": "limit", "label": "창고"},
                }
            },
            outputs=["data.items[].current", "data.items[].minimum"],
        )
    ]
    rhs = {
        "row": {"kind": "row", "field": "data.items[].minimum"},
        "input": {"kind": "input", "job_id": "lookup", "input": "threshold"},
        "previous": {"kind": "previous", "job_id": "lookup", "connection_id": "limit", "field": "minimum"},
    }[operand]
    b["route"] = dict(
        mode="branch",
        connection_id="stock",
        otherwise="",
        empty="review",
        fail="review",
        rules=[dict(field="data.items[].current", op="lt", match="any", to="review", rhs=rhs)],
    )
    ref = dict(
        job_id="collect",
        connection_id="stock",
        columns=["data.items[].current", "data.items[].minimum"],
        whenMissing="note",
        additional=[dict(job_id="lookup", connection_id="limit", field="minimum", whenMissing="note")],
    )
    r.update(
        result_block="checklist",
        review_source=ref,
        review_caption="보충 수량 대조",
        confirmation_items=[
            dict(
                id="compare",
                name="보충 기준과 현 재고를 대조했다",
                basis=[
                    dict(job_id="collect", connection_id="stock", field="data.items[].current"),
                    dict(job_id="lookup", connection_id="limit", field="minimum"),
                ],
            )
        ],
    )
    return d


@pytest.mark.parametrize(
    "operand,nested", [("row", False), ("input", False), ("previous", False), ("previous", True)]
)
async def test_comparisons_across_rows_inputs_and_prior_calls_and_confirm(flow, operand, nested):
    c, hits, d = flow
    spec = await inventory(c, d, operand=operand, nested=nested)
    pub = await publish(c, spec)
    r = (await send(c, "start_run", **pub, inputs={"plant": "D4", "threshold": 6}))["run"]
    r = await read(c, r, "lookup")
    r = await read(c, r, "collect")
    assert r["path"]["current"] == "review"
    proof = r["path"]["receipts"][-1]
    assert proof["via"] == "match" and proof["matched_rows"] == {
        "connection_id": "stock",
        "total": 2,
        "indices": [1],
    }
    assert "D4" not in str(proof)
    await answer(c, r, status=400)
    r = await answer(c, r, checks=["compare"])
    assert (await change(c, r, "close_run"))["status"] == "completed" and not hits
    cloned = _copy_definition_nodes(dict(spec, id="old"))
    assert not definition_check(cloned)[0]
    tasks = list(cloned["nodes"].values())
    check = next(n for n in tasks if n.get("review_caption"))
    assert all(ref["job_id"] in cloned["nodes"] for ref in check["confirmation_items"][0]["basis"])
    condition = next(n["route"]["rules"][0] for n in tasks if n.get("route", {}).get("rules"))
    if operand != "row":
        assert condition["rhs"]["job_id"] not in ("lookup", "collect")


@pytest.mark.parametrize("operand", ["input", "previous"])
async def test_isolated_branch_requires_its_criteria_before_recording_a_run(flow, operand):
    c, hits, definition = flow
    spec = await inventory(c, definition, operand=operand)
    pub = await publish(c, spec)
    pub["version"] = 1
    # The stored criteria for the job belong to a different step. Pretending
    # an isolated read has made this decision could select the wrong branch.
    denied = await send(
        c, "start_scope", **pub, pick=dict(kind="job", key="collect"), inputs={"plant": "D4"}, status=400
    )
    assert denied["error"]["code"] == "invalid_route"
    assert not (await get(c, "graph"))["runs"]
    # Testing the API alone never tries to evaluate the parent job's route.
    api = dict(kind="api", key="collect", connectionId="stock")
    r = (await send(c, "start_scope", **pub, pick=api, inputs={"plant": "D4"}))["run"]
    r = await read(c, r, "collect")
    assert not r["path"]["current"] and not hits
    await change(c, r, "close_run")


@pytest.mark.parametrize("threshold, delay", [(20, False), (6, True)])
async def test_missing_evidence_considers_only_matching_rows_even_after_another_job(flow, threshold, delay):
    c, hits, definition = flow
    spec = await inventory(c, definition, operand="input", first_minimum=None)
    nodes = spec["nodes"]
    review = nodes["review"]
    source = review["review_source"]
    if delay:
        # The human checks the selected rows one step after the branch.
        nodes["act"]["children"].insert(1, "arrive")
        nodes["arrive"] = dict(
            id="arrive",
            type="j",
            name="창고에 도착",
            parent="act",
            mode="human",
            deps=[],
            children=[],
            result_block="human_confirm",
            human_confirmation=True,
            route=dict(mode="next", next="review"),
        )
        nodes["collect"]["route"]["rules"][0]["to"] = "arrive"
    else:
        # One chosen column, with no per-checkbox overrides.
        source.pop("columns")
        source.pop("additional")
        source["field"] = "data.items[].minimum"
        review["confirmation_items"][0].pop("basis")
    pub = await publish(c, spec)
    r = (await send(c, "start_run", **pub, inputs={"plant": "D4", "threshold": threshold}))["run"]
    r = await read(c, r, "lookup")
    r = await read(c, r, "collect")
    if delay:
        assert r["path"]["current"] == "arrive"
        r = await answer(c, r)
    else:
        await answer(c, r, checks=["compare"], status=400)
    assert r["path"]["current"] == "review"
    r = await answer(c, r, checks=["compare"], note="" if delay else "빈 행은 창고 대장으로 확인함")
    assert not r["path"]["current"] and not hits


async def test_missing_value_never_enters_other_or_failure_arm(flow):
    c, hits, definition = flow
    spec = await inventory(c, definition, value=None)
    pub = await publish(c, spec)
    r = (await send(c, "start_run", **pub, inputs={"plant": "D4", "threshold": 6}))["run"]
    r = await read(c, r, "lookup")
    r = await read(c, r, "collect", status=400)
    assert r["path"]["current"] == "collect" and r["jobs"]["collect"]["status"] == "failed"
    assert all(proof["job_id"] != "collect" for proof in r["path"]["receipts"])
    assert not hits


async def test_alternate_path_does_not_reuse_evidence_and_must_record_a_note(flow):
    c, hits, definition = flow
    spec = await inventory(c, definition)
    spec["nodes"]["lookup"]["route"] = dict(
        mode="branch",
        connection_id="limit",
        otherwise="collect",
        rules=[dict(field="current", op="eq", match="any", value=0, to="review")],
        empty="review",
        fail="review",
    )
    pub = await publish(c, spec)
    r = (await send(c, "start_run", **pub, inputs={"plant": "D4", "threshold": 6}))["run"]
    r = await read(c, r, "lookup")
    assert r["path"]["current"] == "review"
    await answer(c, r, checks=["compare"], status=400)
    r = await answer(c, r, checks=["compare"], note="납품 수량은 현장에서 대조함")
    assert not r["path"]["current"] and not hits


async def test_unknown_or_forward_references_cannot_be_published(flow):
    c, _, definition = flow
    good = await inventory(c, definition)
    for rhs in [
        {"kind": "previous", "job_id": "review", "connection_id": "stock", "field": "current"},
        {"kind": "previous", "job_id": "lookup", "connection_id": "limit", "field": "notSelected"},
        {"kind": "input", "job_id": "review", "input": "threshold"},
        {"kind": "row", "field": "data.items[].notSelected"},
        {"kind": "row", "field": "data.items[].minimum", "value": "other"},
        {"kind": "row", "field": []},
    ]:
        bad = deepcopy(good)
        bad["nodes"]["collect"]["route"]["rules"][0]["rhs"] = rhs
        assert definition_check(bad)[0], rhs
    for key, val in [("job_id", "review"), ("field", "bogus"), ("field", ["minimum"])]:
        bad = deepcopy(good)
        bad["nodes"]["review"]["confirmation_items"][0]["basis"][0][key] = val
        assert definition_check(bad)[0]
    bad = deepcopy(good)
    bad["nodes"]["review"]["review_source"]["additional"] = [None]
    assert definition_check(bad)[0]


async def test_practice_cannot_be_redirected_or_become_a_real_service(flow, provider):
    c, hits, _ = flow
    base, _ = provider
    raw = operation("https://inventory.example.test/stock", rows={"current": 10, "minimum": 20})
    for address in [
        base + "/equipment",
        "https://example.test.other/a",
        "https://fake-example.test/a",
        "/analyze",
    ]:
        await send(c, "api_save", api=dict(raw, url=address), status=400)
    saved = (await send(c, "api_save", api=raw))["api"]
    assert saved["id"].startswith(training.PRACTICE_PREFIX) and saved["local"]
    sid = next(s["id"] for s in (await get(c, "catalog"))["api_catalog"]["services"] if s["name"] == "EMS")
    await send(
        c, "api_save", api=dict(saved, service_id=sid, url=base + "/equipment"), expected_revision=1, status=400
    )
    assert not hits
