"""Procedure deletion retains execution snapshots and tool identities."""

import asyncio
import secrets
from uuid import uuid4

import pytest

from ees.app import create_app
from ees.install import backup, verify_store
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_api_delete import blocked, source
from .test_api_delete import target as tool_target
from .test_flow78 import change, publish, read, start
from .test_flow78 import flow as flow
from .test_starters import get, workflow

pytestmark = pytest.mark.anyio


def target(w):
    return dict(workflow_id=w["id"], expected_revision=w["revision"], version=w["published_version"])


async def gone(c, key):
    assert key not in {x["id"] for x in (await get(c, "workspace"))["workflows"]}
    assert key not in {x["id"] for x in (await get(c, "graph"))["workflows"]}
    assert (await c.get("/api/workspace", params={"workflow_id": key})).status_code == 404


async def completed(c, p):
    run = (await send(c, "start_run", **p, inputs={"line": "A", "shift": "day"}))["run_id"]
    opts = dict(run_id=run)
    url = "workspace?run_id=" + run
    await send(c, "execute_job", job_id="find", expected_revision=1, **opts)
    next_run = (await get(c, url))["run"]
    check = await send(c, "execute_job", job_id="check", expected_revision=next_run["revision"], **opts)
    waiting = (await get(c, url))["run"]
    assert waiting["jobs"]["check"]["status"] == "waiting_confirmation"
    done = await send(
        c,
        "decide",
        job_id="check",
        expected_revision=waiting["revision"],
        attempt_id=check["attempt"]["id"],
        result_revision=1,
        verdict="completed",
        note="점검 완료",
        **opts,
    )
    await send(c, "close_run", expected_revision=done["run"]["revision"], **opts)
    return run


async def test_published_history_tools_and_restart(site, tmp_path):
    app, root, password = site
    key = app.state.work.starters["equipment"]
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        p = target(await workflow(c, key))
        run = await completed(c, p)
        catalog = (await get(c, "graph"))["apis"]
        history = "graph?run_id=" + run
        snapshot = (await get(c, history))["record"]
        assert snapshot["status"] == "completed"
        packet = dict(**p, request_id=uuid4().hex)
        before = verify_store(root)
        removed = await send(c, "delete_workflow", **packet)
        assert removed["workflow_id"] == key
        assert await send(c, "delete_workflow", **packet) == removed
        after = verify_store(root)
        assert {table for table in before if before[table] != after[table]} == {
            "work_definitions",
            "work_deleted_workflows",
            "work_audit",
            "work_receipts",
        }
        await gone(c, key)
        await send(c, "start_run", **p, inputs={"line": "A", "shift": "day"}, status=404)
        await send(c, "copy_workflow", **p, name="삭제된 판", status=404)
        assert (await get(c, history))["record"] == snapshot
        assert {x["id"] for x in catalog} == {x["id"] for x in (await get(c, "graph"))["apis"]}
        old = await get(c, f"workspace?workflow_id={key}&run_id={run}")
        assert old["run"]["id"] == run and not old.get("workflow")
        with transaction(root / WORK) as db:
            assert (
                db.execute(
                    "SELECT count(*) FROM work_audit WHERE action='delete_workflow' AND target=?", (key,)
                ).fetchone()[0]
                == 1
            )
    copy = tmp_path / "backup"
    backup(root, copy)
    for directory in (root, copy):
        restarted = create_app(directory, HOST)
        assert verify_store(directory) == after
        async with client_for(restarted) as c:
            await sign_in(c, EMAIL, password)
            await gone(c, key)
            assert (await get(c, history))["record"] == snapshot


async def test_existing_database_only_adds_an_empty_deletion_table(site):
    app, root, password = site
    key = app.state.work.starters["equipment"]
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        run = await completed(c, target(await workflow(c, key)))
    # Simulate an installed database containing real-run rows from before this feature.
    with transaction(root / WORK, write=True) as db:
        db.execute("DROP TABLE work_deleted_workflows")
    baseline = verify_store(root)
    upgraded = create_app(root, HOST)
    upgraded_store = verify_store(root)
    assert upgraded_store.pop("work_deleted_workflows")[0] == 0
    assert upgraded_store == baseline
    async with client_for(upgraded) as c:
        await sign_in(c, EMAIL, password)
        p = target(await workflow(c, key))
        await send(c, "unpublish_workflow", **p)
        draft = target(await workflow(c, key))
        assert draft["version"] is None
        await send(c, "delete_workflow", **draft)
        await gone(c, key)
        assert (await get(c, "graph?run_id=" + run))["record"]["status"] == "completed"


async def test_duplicate_name_authority_and_stale_draft(site):
    app, root, password = site
    async with client_for(app) as c, client_for(app) as member:
        await sign_in(c, EMAIL, password)
        user = await add_user(c)
        await activate(member, user)
        await send(
            c,
            "save_access",
            system_id="EMS",
            factory_id="*",
            principal_kind="user",
            principal_id=user["id"],
            roles=["participant"],
        )
        args = dict(name="동일한 이름", system_id="EMS")
        first = (await send(c, "create_workflow", **args))["workflow"]
        second = (await send(c, "create_workflow", **args))["workflow"]
        p = target(first)
        await send(member, "delete_workflow", status=403, **p)
        await send(
            c,
            "save_draft",
            workflow_id=first["id"],
            definition=dict(first["draft"], description="다른 창에서 수정"),
            expected_revision=first["revision"],
        )
        await send(c, "delete_workflow", status=409, **p)
        current = await workflow(c, first["id"])
        await send(c, "delete_workflow", **target(current))
        await gone(c, first["id"])
        assert (await workflow(c, second["id"]))["draft"] == second["draft"]
        await send(
            c,
            "save_draft",
            workflow_id=first["id"],
            expected_revision=current["revision"],
            definition=current["draft"],
            status=404,
        )


async def test_running_and_scheduled_guard(site):
    app, root, password = site
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        key = app.state.work.starters["alarms"]
        p = target(await workflow(c, key))
        rid = (await send(c, "start_run", **p, inputs={}))["run_id"]
        await send(c, "delete_workflow", status=409, **p)
        assert (await workflow(c, key))["revision"] == p["expected_revision"]
        await send(c, "cancel_run", run_id=rid, expected_revision=1, reason="기록 확인")
        trial = await send(c, "try_open", workflow_id=key, try_window=secrets.token_urlsafe())
        # The legacy private runner reports cancelled even while its queue has work.
        with transaction(root / WORK, write=True) as db:
            db.execute(
                "INSERT INTO work_scope_runs VALUES('batch',?,'operator','queued',NULL,NULL,'{}')",
                (trial["run_id"],),
            )
        refused = await send(c, "delete_workflow", status=409, **p)
        assert refused["error"]["code"] == "workflow_running_conflict"
        with transaction(root / WORK, write=True) as db:
            db.execute("UPDATE work_scope_runs SET status='completed' WHERE id='batch'")
            db.execute(
                "INSERT INTO work_schedules VALUES('plan',?,'*','operator',1,1,0,?)", (key, '{"version":1}')
            )
        refused = await send(c, "delete_workflow", status=409, **p)
        assert refused["error"]["code"] == "workflow_schedule_conflict"
        with transaction(root / WORK, write=True) as db:
            db.execute("UPDATE work_schedules SET enabled=0 WHERE id='plan'")
            db.execute(
                "INSERT INTO work_schedule_slots VALUES('slot','plan',?,'*',0,'queued',NULL,NULL,?)",
                (key, '{"schedule":{"version":1}}'),
            )
        await send(c, "delete_workflow", status=409, **p)
        with transaction(root / WORK, write=True) as db:
            db.execute("UPDATE work_schedule_slots SET status='blocked' WHERE id='slot'")
        await send(c, "delete_workflow", **p)
        assert (await get(c, "graph?run_id=" + rid))["record"]["status"] == "cancelled"


async def test_start_and_delete_serialize(site):
    app, root, password = site
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        key = app.state.work.starters["alarms"]
        p = target(await workflow(c, key))
        start, remove = await asyncio.gather(
            *(
                c.post("/api/command", json=dict(**p, **body, request_id=uuid4().hex))
                for body in [{"action": "start_run", "inputs": {}}, {"action": "delete_workflow"}]
            )
        )
        assert (start.status_code, remove.status_code) in ((200, 409), (404, 200))
        g = await get(c, "graph")
        assert bool(g["runs"]) == (key in {w["id"] for w in g["workflows"]})


async def test_manager_revocation_and_exact_publication_required(site):
    app, _, password = site
    async with client_for(app) as admin, client_for(app) as manager:
        await sign_in(admin, EMAIL, password)
        user = await add_user(admin)
        await activate(manager, user)
        grant = dict(system_id="EMS", factory_id="*", principal_kind="user", principal_id=user["id"])
        access = await send(admin, "save_access", roles=["manager"], **grant)
        key = app.state.work.starters["equipment"]
        current = target(await workflow(manager, key))
        assert current["version"] == 1
        for version in (None, True, 1.0, 2):
            result = await send(manager, "delete_workflow", **dict(current, version=version), status=409)
            assert result["error"]["code"] == "publication_changed"
        await send(
            manager,
            "delete_workflow",
            workflow_id=key,
            expected_revision=current["expected_revision"],
            status=409,
        )
        packet = dict(current, request_id=uuid4().hex)
        receipt = await send(manager, "delete_workflow", **packet)
        assert await send(manager, "delete_workflow", **packet) == receipt
        await send(
            admin,
            "save_access",
            **grant,
            access_id=access["access_id"],
            roles=["viewer"],
            expected_revision=access["revision"],
        )
        await send(manager, "delete_workflow", **packet, status=403)


async def test_custom_http_tools_remain_callable_and_shared_pins_protected(flow):
    client, hits, definition = flow
    operation = await source(client, definition)
    run = await start(client, definition)
    run = await read(client, run, "lookup")
    run = await read(client, run, "collect")
    finished = await change(client, run, "close_run")
    key = run["workflow_id"]
    sibling = await publish(client, dict(definition, name="새로운 절차"))
    await send(client, "delete_workflow", **target(await workflow(client, key)))
    assert await source(client, definition) == operation
    message = await blocked(client, operation)
    assert "새로운 절차" in message and definition["name"] not in message
    assert "볼 수 없는 업무" not in message
    stored = (await get(client, "workspace?run_id=" + run["id"]))["run"]
    assert stored["attempts"] == finished["attempts"]
    assert "EQ-104" in str(stored["attempts"])
    count = len(hits)
    new_run = (await send(client, "start_run", version=1, inputs={"plant": "P02"}, **sibling))["run"]
    await read(client, new_run, "lookup")
    assert len(hits) == count + 1


async def test_deleted_draft_cannot_resume_an_idle_private_execution(flow):
    client, hits, definition = flow
    op = await source(client, definition)
    created = await send(client, "create_workflow", definition=definition, system_id="EMS")
    key = created["workflow_id"]
    ref = dict(workflow_id=key, try_window=secrets.token_urlsafe())
    run = (await send(client, "try_open", **ref))["run"]
    await send(client, "delete_workflow", **target(created["workflow"]))
    await send(
        client,
        "save_inputs",
        run_id=run["id"],
        expected_revision=run["revision"],
        try_window=ref["try_window"],
        inputs={"plant": "P01"},
        status=404,
    )
    assert (await client.post("/api/trial", json=ref)).status_code == 404
    assert await source(client, definition) == op
    # An inactive, inaccessible draft no longer locks an otherwise unused tool.
    await send(client, "api_delete", **tool_target(op))
    assert not hits
