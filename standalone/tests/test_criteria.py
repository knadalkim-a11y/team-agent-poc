"""Criteria are manager-only synthetic checks. Their lifetime is independent of runs."""

import asyncio
from copy import deepcopy

import pytest

from ees import criteria, training
from ees.app import create_app
from ees.engine.definition import _dump
from ees.install import backup, verify_store

from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in
from .test_starters import get
from .test_starters import profile as profile

pytestmark = pytest.mark.anyio


def example(work):
    name = "설비 상태 조회"
    answer = dict(
        job="lookup",
        id="state",
        api=training.api_id("state"),
        version=1,
        title=name,
        state="ok",
        labels=[["eqId", "설비 ID"], ["state", "상태"], ["vibration", "진동값"]],
        batches96=[{"rows": [{"eqId": "EQ-0007", "state": "이상", "vibration": 18}]}],
    )
    wire = dict(
        job="lookup",
        id="state",
        field="device",
        label="설비 ID",
        title=name,
        origin="직접 입력",
        type="input",
        substitute=False,
        signature=["device", None, "input"],
        values=["EQ-0007"],
        sourceRows=[[]],
        each=False,
    )
    key = "case-" + "a" * 24
    spec = {
        "schema": 96,
        "id": key,
        "name": "이상 설비 상태",
        "promise": "경로 · 입력값",
        "scope": "상태 조회",
        "pick": dict(kind="api", key="lookup", connectionId="state"),
        "start": "lookup",
        "next": "lookup",
        "test": "state",
        "inputs": {"lookup": {"device": "EQ-0007"}},
        "hints": [dict(job="lookup", label="설비 ID", value="EQ-0007")],
        "answers": [answer],
        "decisions": {},
        "groups": dict(path=True, data=True, human=False),
        "path": [
            dict(job="lookup", name=name, no="1.1", to="", state="ok", wait=False, calls=["state"], title=name)
        ],
        "human": [],
        "data": [wire],
        "forbid": [],
        "require": [],
        "waiting": "",
        "incomplete": False,
        "outside": "",
        "atSave": "match",
    }
    return dict(
        workflow_id=work.starters["inspection"],
        expected_revision=0,
        workflow_revision=2,
        criterion_id=key,
        spec=spec,
    )


async def read(c, body):
    return await get(c, "criteria?workflow_id=" + body["workflow_id"])


async def save(c, body, status=200):
    res = await c.post("/api/criteria", json=body)
    assert res.status_code == status, res.text
    return res.json()


async def test_criteria_no_side_effects_reopen_old_database_and_restore(profile, tmp_path):
    root, pw = profile
    app = create_app(root, HOST)
    work = app.state.work
    body = example(work)
    # Model a database created before the additive migration.
    with work._db(write=True) as db:
        db.execute("DROP TABLE work_criteria")
    before = verify_store(root)
    app = create_app(root, HOST)
    assert set(verify_store(root)) - set(before) == {"work_criteria"}
    async with client_for(app) as c:
        await sign_in(c, EMAIL, pw)
        assert (await read(c, body))["inspection"]
        first = await save(c, body)
        assert first == await save(c, body)
        assert first["revision"] == 1
        assert (await read(c, body))["items"] == [first]
        current = verify_store(root)
        assert all(current[k] == v for k, v in before.items())
        assert not (await get(c, "graph"))["runs"]
        backup(root, tmp_path / "backup")
    for directory in (root, tmp_path / "backup"):
        async with client_for(create_app(directory, HOST)) as c:
            await sign_in(c, EMAIL, pw)
            assert (await read(c, body))["items"] == [first]


async def test_concurrent_writes_immutable_capture_and_archival(profile):
    root, pw = profile
    app = create_app(root, HOST)
    body = example(app.state.work)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, pw)
        first = await save(c, body)
        body["expected_revision"] = 1
        for patch in ({"atSave": "miss"}, {"inputs": {}}, {"path": [dict(body["spec"]["path"][0], to="review")]}):
            await save(c, dict(body, spec=body["spec"] | patch), 400)
        replies = await asyncio.gather(
            *(
                c.post("/api/criteria", json=dict(body, spec=body["spec"] | {"name": name}))
                for name in ("첫 창", "둘째 창")
            )
        )
        assert sorted(r.status_code for r in replies) == [200, 409]
        [second] = (await read(c, body))["items"]
        assert second["basis"] == first["basis"] and second["revision"] == 2
        body.update(expected_revision=2, spec=second["spec"])
        body["spec"]["groups"]["data"] = False
        await save(c, body, 400)
        third = await save(c, dict(body, reason="경로만 비교"))
        assert third["revision"] == 3 and third["reason"] == "경로만 비교"
        assert third["basis"] == first["basis"]
        await save(c, dict(body, expected_revision=3, action="archive", spec=None))
        assert (await read(c, body))["items"] == []
        await save(c, body, 404)


async def test_capacity_counts_only_live_revisions_and_includes_edits(profile, monkeypatch):
    root, pw = profile
    app = create_app(root, HOST)
    first = example(app.state.work)
    second = deepcopy(first)
    second["criterion_id"] = second["spec"]["id"] = "case-" + "b" * 24
    third = deepcopy(first)
    third["criterion_id"] = third["spec"]["id"] = "case-" + "c" * 24
    monkeypatch.setattr(criteria, "_MAX_ACTIVE_CRITERIA", 2)
    monkeypatch.setattr(criteria, "_MAX_ACTIVE_CHARS", len(_dump(first["spec"])) * 2)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, pw)
        await save(c, first)
        await save(c, second)
        first["expected_revision"] = 1
        first["spec"]["name"] += "수정"
        assert (await save(c, first, 400))["error"]["code"] == "criteria_limit"
        second["expected_revision"] = 1
        second["spec"]["name"] = "기준"
        await save(c, second)
        assert (await save(c, first))["revision"] == 2
        monkeypatch.setattr(criteria, "_MAX_ACTIVE_CHARS", len(_dump(first["spec"])) * 3)
        assert (await save(c, third, 400))["error"]["code"] == "criteria_limit"
        await save(c, dict(first, expected_revision=2, action="archive", spec=None))
        await save(c, third)
        assert {item["spec"]["id"] for item in (await read(c, third))["items"]} == {
            second["criterion_id"],
            third["criterion_id"],
        }


async def test_capture_rejects_raw_documents_file_tokens_unrelated_version_and_stale_save(profile):
    root, pw = profile
    app = create_app(root, HOST)
    body = example(app.state.work)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, pw)
        await save(c, dict(body, workflow_revision=1), 409)
        await save(c, dict(body, published_version=2), 409)
        for patch in (
            {"note": "do-not-store"},
            {"files": []},
            {"raw": {}},
            {"answers": []},
            {"inputs": {"lookup": {"device": {"name": "do-not-store", "sha256": "1234"}}}},
            {"inputs": {"lookup": {"device": "Bearer do-not-store"}}},
            {"inputs": {"lookup": {"__proto__": "do-not-store"}}},
            {"data": []},
            {"groups": {"path": False, "data": False, "human": False}},
        ):
            r = await c.post("/api/criteria", json=dict(body, spec=body["spec"] | patch))
            assert r.status_code in (400, 422)
            assert "do-not-store" not in r.text
        for patch in (
            {"version": 2},
            {"api": training.api_id("alarm")},
            {"batches96": [{"rows": [{"authorization": "do-not-store"}]}]},
            {"batches96": [{"rows": [{"extra": "do-not-store"}]}]},
        ):
            copy = deepcopy(body)
            copy["spec"]["answers"][0].update(patch)
            sensitive = "authorization" in str(patch)
            failure = await save(c, copy, 403 if sensitive else 400)
            if sensitive:
                assert failure["error"]["code"] == "secret_forbidden"
        assert not (await read(c, body))["items"]


async def test_recheck_manager_and_api_permissions_before_replay_or_write(profile):
    root, pw = profile
    app = create_app(root, HOST)
    body = example(app.state.work)
    async with client_for(app) as admin, client_for(app) as person:
        await sign_in(admin, EMAIL, pw)
        await save(admin, body)
        invite = await add_user(admin)
        await activate(person, invite)
        url = "/api/criteria?workflow_id=" + body["workflow_id"]
        assert (await person.get(url)).status_code == 403
        await save(person, body, 403)
        await send(
            admin,
            "save_access",
            principal_kind="user",
            principal_id=invite["id"],
            roles=["manager"],
            system_id="EMS",
            factory_id="*",
        )
        assert len((await read(person, body))["items"]) == 1
        group = (
            await admin.post(
                "/api/admin/group", json={"expected_revision": 0, "members": [], "name": "설비 운영"}
            )
        ).json()
        op = next(
            o for o in (await get(admin, "catalog"))["api_catalog"]["apis"] if o["id"] == training.api_id("state")
        )
        await send(admin, "api_save", api=dict(op, group_ids=[group["id"]]), expected_revision=1)
        hidden = await read(person, body)
        assert hidden["items"] == [] and not hidden["inspection"]
        await save(person, dict(body, expected_revision=1), 404)


async def test_tampered_scope_connection_and_unrelated_responses_cannot_enter_the_store(profile):
    root, pw = profile
    app = create_app(root, HOST)
    body = example(app.state.work)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, pw)
        for area, patch in [
            ("answers", {"labels": []}),
            ("answers", {"batches96": [{"rows": [{"eqId": "EQ-0007"}]}]}),
            ("answers", {"batches96": [{"rows": [], "failed": True}]}),
            ("answers", {"batches96": []}),
            ("data", {"signature": ["eq", None, "input"]}),
            ("data", {"substitute": True}),
            ("data", {"each": True}),
            ("data", {"type": "constant"}),
            ("data", {"values": [], "sourceRows": []}),
            ("data", {"sourceRows": [["unrelated"]]}),
            ("path", {"wait": True}),
            ("path", {"to": "nonexistent"}),
        ]:
            candidate = deepcopy(body)
            candidate["spec"][area][0].update(patch)
            await save(c, candidate, 400)
        assert (await read(c, body))["items"] == []
        saved = await save(c, body)
        assert saved["spec"] == body["spec"]
