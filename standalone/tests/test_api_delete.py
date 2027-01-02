"""Deleting an HTTP tool only releases its catalog entry, never its history or credentials."""

import json
import secrets
from uuid import uuid4

import pytest

from ees import training, workbooks
from ees.engine import api_http
from ees.engine.api_catalog import normalize
from ees.engine.authoring import WorkflowError
from ees.engine.workspace import WorkspaceMixin
from ees.storage import WORK, transaction

from .legacy_workbooks import install_legacy_workbooks
from .test_accounts import EMAIL, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_api76 import plant_doc
from .test_flow78 import change, publish, read
from .test_flow78 import flow as flow
from .test_flow105 import operation
from .test_http109 import gateway109 as gateway109
from .test_inspection110 import save_post
from .test_starters import get, workflow

pytestmark = pytest.mark.anyio


def target(op):
    return {"api_id": op["id"], "version": op["version"], "expected_revision": op["revision"]}


async def test_admin_only_stale_edits_idempotency_and_connection_survives(site, gateway109):
    app, root, password = site
    async with client_for(app) as admin, client_for(app) as member:
        actor = await sign_in(admin, EMAIL, password)
        await activate(member, await add_user(admin))
        first = await save_post(admin, gateway109)
        assert first["can_delete"]
        assert not any(op["can_delete"] for op in (await get(member, "catalog"))["api_catalog"]["apis"])
        routes = await get(admin, "connections")
        denied = await send(member, "api_delete", **target(first), status=403)
        assert denied["error"]["code"] == "admin_required"
        denied = await send(member, "api_delete_preview", **target(first), status=403)
        assert denied["error"]["code"] == "admin_required"
        update = dict(first, name="새 이름", can_delete=False)
        current = (await send(admin, "api_save", api=update, expected_revision=1))["api"]
        assert current["can_delete"]
        stale = await send(admin, "api_delete", **target(first), status=409)
        assert stale["error"]["code"] == "revision_conflict"
        stale = await send(admin, "api_delete_preview", **target(first), status=409)
        assert stale["error"]["code"] == "revision_conflict"
        for bad in (1, 2.0, None, True):
            bad_version = await send(admin, "api_delete", **dict(target(current), version=bad), status=409)
            assert bad_version["error"]["code"] == "api_version_changed"

        packet = dict(target(current), request_id=uuid4().hex)
        # A read-only preview does not remove the row or consume a command receipt.
        assert await send(admin, "api_delete_preview", **packet) == {"ok": True, "blockers": []}
        removed = await send(admin, "api_delete", **packet)
        assert removed == {"ok": True, "api_id": current["id"], "version": 2}
        assert await send(admin, "api_delete", **packet) == removed
        clash = await send(admin, "api_delete", **dict(packet, version=3), status=409)
        assert clash["error"]["code"] == "request_conflict"
        await send(admin, "api_delete", **target(current), status=404)
        await send(admin, "api_save", api=current, expected_revision=2, status=404)
        assert current["id"] not in str(await get(admin, "catalog")) + str(await get(admin, "graph"))
        assert await get(admin, "connections") == routes
        args = {"params_ids": "D-10"}
        for old in (first, current):
            await send(admin, "api_test", **target(old), arguments=args, transient=True, status=404)
        assert not gateway109.hits
        with transaction(root / WORK) as db:
            versions = db.execute(
                "SELECT version FROM work_api_versions WHERE api_id=? ORDER BY version", (first["id"],)
            )
            assert [row[0] for row in versions] == [1, 2]
            assert not db.execute(
                "SELECT 1 FROM work_api_versions WHERE json_type(data,'$.can_delete') IS NOT NULL"
            ).fetchone()
            events = db.execute(
                "SELECT actor,kind,data FROM work_operation_events WHERE target=? ORDER BY id", (first["id"],)
            ).fetchall()
            assert [row["kind"] for row in events] == ["api_save", "api_save", "api_delete"]
            assert events[-1]["actor"] == actor["id"] and json.loads(events[-1]["data"]) == {"version": 2}

        again = (await send(admin, "api_save", api=dict(first, id="")))["api"]
        assert again["id"] != first["id"] and again["version"] == 1
        assert await send(admin, "api_delete", **packet) == removed
        await send(admin, "api_test", **target(again), arguments=args, transient=True)
        assert len(gateway109.hits) == 1 and gateway109.hits[0][0]


async def test_user_practice_and_custom_workbooks_can_be_deleted_but_packaged_tools_are_protected(site):
    app, root, password = site
    install_legacy_workbooks(root)
    async with client_for(app) as admin:
        actor = await sign_in(admin, EMAIL, password)
        # Custom local workbook creation was retired. Restore a synthetic legacy
        # entry using the same reserved service as the packaged pair.
        custom = workbooks.PREFIX + uuid4().hex
        work = app.state.work
        with work._db(write=True) as db:
            template = work.api_catalog._get(db, workbooks.PREFIX + "analyze")
            spec = normalize(dict(template, url="/checklists/custom"), workbooks.SERVICE)
            work.api_catalog._persist(db, actor, None, spec, new_id=custom)
        practice = operation("http://stock.example.test/v1/limit", rows={"current": 0, "minimum": 4})
        sample = (await send(admin, "api_save", api=practice))["api"]
        before = (await get(admin, "catalog"))["api_catalog"]
        registered = {op["id"]: op for op in before["apis"]}
        for key in (training.api_id("equipment"), workbooks.PREFIX + "analyze", workbooks.PREFIX + "report"):
            assert not registered[key]["can_delete"]
            refused = await send(
                admin,
                "api_delete",
                **target(registered[key]),
                local=False,
                customFile99=True,
                can_delete=True,
                status=400,
            )
            assert refused["error"]["code"] == "api_provider_managed"
        assert (await get(admin, "catalog"))["api_catalog"] == before
        assert registered[custom]["customFile99"]
        for key in (custom, sample["id"]):
            assert registered[key]["local"] and registered[key]["can_delete"]
            await send(admin, "api_delete", **target(registered[key]))
        kept = {op["id"] for op in (await get(admin, "catalog"))["api_catalog"]["apis"]}
        assert kept == set(registered) - {custom, sample["id"]}


async def test_dispatched_trial_cannot_publish_late_results_or_retry_a_deleted_pin(site, gateway109, monkeypatch):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        item = await save_post(admin, gateway109)
        invoke = api_http.invoke_http

        async def remove_before_return(*args, **kwargs):
            reply = await invoke(*args, **kwargs)
            await send(admin, "api_delete", **target(item))
            return reply

        monkeypatch.setattr(api_http, "invoke_http", remove_before_return)
        packet = dict(
            target(item), request_id=uuid4().hex, transient=True, inspect=True, arguments={"params_ids": "D-17"}
        )
        for _ in range(2):
            answer = await send(admin, "api_test", **packet, status=404)
            assert answer["error"]["code"] == "api_not_found" and "inspection" not in answer
        assert len(gateway109.hits) == 1
        with transaction(root / WORK) as db:
            assert "D-17" not in "\n".join(db.iterdump())


async def test_reimport_same_operation_uses_a_fresh_identity_and_final_access_rules(site):
    app, _, password = site
    work = app.state.work
    async with client_for(app) as admin:
        actor = await sign_in(admin, EMAIL, password)
        team = {"name": "조회팀", "members": [], "expected_revision": 0}
        group = (await admin.post("/api/admin/group", json=team)).json()["id"]
        raw = json.dumps(plant_doc())
        args = {"action": "api_import_apply", "source_text": raw, "expected_revision": 0}

        async def register():
            preview = await send(admin, "api_import_preview", source_text=raw)
            (item,) = preview["operations"]
            assert item["mode"] == "new" and item["expected_revision"] == 0
            selection = {"key": item["key"], "expected_revision": 0}
            body = dict(args, request_id=uuid4().hex, selections=[selection])
            return (await work.api_catalog.command(actor, body))["apis"][0]

        first = await register()
        edited = (await send(admin, "api_save", api=dict(first, group_ids=[group]), expected_revision=1))["api"]
        await send(admin, "api_delete", **target(edited))
        second = await register()
        assert second["service_id"] == first["service_id"] and second["id"] != first["id"]
        assert second["version"] == 1 and second["source_path"] == first["source_path"]
        with work._db() as db:
            for mode in ({}, {"for_new": True}, {"for_new": True, "evidence": True}):
                with pytest.raises(WorkflowError) as exc:
                    work.api_catalog.resolve(db, first["id"], 1, groups={group}, **mode)
                assert exc.value.code == "api_not_found"
            with pytest.raises(WorkflowError) as exc:
                work.api_catalog.resolve(db, first["id"], 1, groups=set(), evidence=True)
            assert exc.value.code == "api_forbidden"
            assert work.api_catalog.resolve(db, first["id"], 1, groups={group}, evidence=True) == first


async def source(client, definition):
    key = definition["nodes"]["lookup"]["api_connections"][0]["operation_id"]
    return next(op for op in (await get(client, "catalog"))["api_catalog"]["apis"] if op["id"] == key)


async def replace_source(client, published, original):
    key = published["workflow_id"]
    definition = (await workflow(client, key))["draft"]
    replacement = (await send(client, "api_save", api=dict(original, id="", url="/another")))["api"]
    definition["nodes"]["lookup"]["api_connections"][0]["operation_id"] = replacement["id"]
    changed = await send(client, "save_draft", definition=definition, **published)
    return dict(workflow_id=key, expected_revision=changed["revision"])


async def blocked(client, op):
    preview = await send(client, "api_delete_preview", **target(op))
    refusal = await send(client, "api_delete", **target(op), status=409)
    assert refusal["error"]["code"] == "api_in_use"
    assert preview["blockers"] and refusal["error"]["message"].endswith("\n".join(preview["blockers"]))
    return refusal["error"]["message"]


async def test_same_endpoint_sibling_can_be_deleted_without_breaking_published_tool(flow):
    client, hits, definition = flow
    original = await source(client, definition)
    # The declaration may acquire a dependency after preview. Deletion must check again.
    assert (await send(client, "api_delete_preview", **target(original)))["blockers"] == []
    published = await publish(client, definition)
    sibling = (await send(client, "api_save", api=dict(original, id="", name="같은 주소 개발용")))["api"]
    assert sibling["id"] != original["id"]
    await send(client, "api_delete", **target(sibling))
    assert "현재 게시본" in await blocked(client, original)
    assert await source(client, definition) == original
    run = (await send(client, "start_run", version=1, inputs={"plant": "P01"}, **published))["run"]
    await read(client, run, "lookup")
    assert len(hits) == 1


async def test_old_pin_in_publication_then_run_blocks_deletion_and_history_survives(flow):
    client, hits, definition = flow
    original = await source(client, definition)
    published = await publish(client, definition)
    current = (await send(client, "api_save", api=dict(original, name="둘째 판"), expected_revision=1))["api"]
    modified = await replace_source(client, published, original)
    message = await blocked(client, current)
    assert "현재 게시본" in message and "초안" not in message and "예약" not in message
    assert definition["name"] in message and definition["nodes"]["lookup"]["name"] in message
    run = (await send(client, "start_run", version=1, inputs={"plant": "P01"}, **modified))["run"]
    newer = await send(client, "publish_workflow", **modified)
    message = await blocked(client, current)
    assert "진행 중인 업무" in message and "게시본" not in message
    assert definition["name"] not in message and run["id"] not in message and "P01" not in message
    run = await read(client, run, "lookup")
    run = await read(client, run, "collect")
    done = await change(client, run, "close_run")
    await send(client, "api_delete", **target(current))
    history = (await get(client, "workspace?run_id=" + run["id"]))["run"]
    assert history["status"] == "completed" and history["attempts"] == done["attempts"]
    assert "EQ-104" in str(history["attempts"])
    rejected = await send(client, "create_workflow", system_id="EMS", definition=definition, status=400)
    assert rejected["error"]["code"] == "invalid_definition"
    stale = await send(
        client,
        "start_run",
        version=1,
        workflow_id=published["workflow_id"],
        expected_revision=newer["revision"],
        inputs={"plant": "P01"},
        status=400,
    )
    assert stale["error"]["code"] == "execution_not_ready" and len(hits) == 3


async def test_draft_and_cancelled_status_private_try_keep_their_pin(flow):
    client, hits, definition = flow
    original = await source(client, definition)
    created = await send(client, "create_workflow", definition=definition, system_id="EMS")
    key = created["workflow_id"]
    message = await blocked(client, original)
    assert "저장한 초안" in message and "게시본" not in message and "시험 실행" not in message
    assert definition["name"] in message and definition["nodes"]["lookup"]["name"] in message
    trial = {"workflow_id": key, "try_window": secrets.token_urlsafe()}
    opened = await send(client, "try_open", **trial)
    both = await blocked(client, original)
    assert "저장한 초안" in both and "시험 실행" in both
    await replace_source(client, dict(workflow_id=key, expected_revision=created["revision"]), original)
    message = await blocked(client, original)
    assert "시험 실행" in message and "24시간" in message and "저장한 초안" not in message
    assert all(value not in message for value in [definition["name"], key, trial["try_window"], opened["run_id"]])
    assert not hits


async def test_deletion_hides_unreadable_draft_and_publication_names(flow, monkeypatch):
    client, hits, definition = flow
    original = await source(client, definition)
    published = await publish(client, definition)
    key = published["workflow_id"]
    draft = (await workflow(client, key))["draft"]
    draft["name"] = draft["nodes"]["root"]["name"] = "열 수 없는 초안"
    draft["nodes"]["lookup"]["name"] = "숨긴 작업"
    await send(client, "save_draft", definition=draft, **published)
    read = WorkspaceMixin._work_definition
    hide_publication = False

    def restricted(self, db, actor, groups, workflow_id, manage=False, **kwargs):
        if workflow_id == key and (manage or hide_publication):
            raise WorkflowError("scope_forbidden", "접근 불가")
        return read(self, db, actor, groups, workflow_id, manage, **kwargs)

    monkeypatch.setattr(WorkspaceMixin, "_work_definition", restricted)
    message = await blocked(client, original)
    assert "볼 수 없는 업무" in message and definition["name"] in message
    assert draft["name"] not in message and "숨긴 작업" not in message and key not in message
    hide_publication = True
    message = await blocked(client, original)
    assert "볼 수 없는 업무" in message
    for hidden in (definition, draft):
        assert hidden["name"] not in message and hidden["nodes"]["lookup"]["name"] not in message
    assert not hits


async def test_deletion_summary_bounds_visible_names_and_omits_input_values(flow):
    client, hits, definition = flow
    original = await source(client, definition)
    job = definition["nodes"]["lookup"]
    job["name"] = "token=synthetic-example"
    job["api_connections"][0]["inputs"]["plantCd"] = {"constant": "P04"}
    for i in range(4):
        definition["name"] = definition["nodes"]["root"]["name"] = f"설비 {i}"
        await send(client, "create_workflow", definition=definition, system_id="EMS")
    message = await blocked(client, original)
    assert "외 1곳" in message and message.count("이름 숨김") == 3
    assert "P04" not in message and "synthetic-example" not in message
    assert not hits


async def test_single_legacy_binding_is_also_protected(flow):
    client, hits, definition = flow
    original = await source(client, definition)
    nodes = definition["nodes"]
    job = nodes["lookup"]
    (link,) = job.pop("api_connections")
    link.pop("id")
    job.pop("route")
    job.update(api_binding=link, human_confirmation=True)
    nodes["root"]["children"] = ["inspect"]
    definition["nodes"] = {key: nodes[key] for key in ("root", "inspect", "lookup")}
    await send(client, "create_workflow", definition=definition, system_id="EMS")
    assert "저장한 초안" in await blocked(client, original)
    assert not hits


async def test_scheduled_old_publication_and_pending_slot_block_but_old_criteria_do_not(flow, tmp_path):
    client, hits, definition = flow
    op = await source(client, definition)
    first = await publish(client, definition)
    key = first["workflow_id"]
    changed = await replace_source(client, first, op)
    await send(client, "publish_workflow", **changed)

    # Simulate a migrated installation. The standalone app does not create new
    # schedules, and the old comparison interface is no longer available.
    store = tmp_path / "data" / WORK
    with transaction(store, write=True) as db:
        db.execute(
            "INSERT INTO work_schedules VALUES('old',?,'*','operator',1,1,0,?)",
            (key, json.dumps({"version": 1, "delegated": True})),
        )
    message = await blocked(client, op)
    assert "활성 예약" in message and "예약 작업" not in message and definition["name"] not in message
    with transaction(store, write=True) as db:
        db.execute("UPDATE work_schedules SET enabled=0")
        db.execute(
            "INSERT INTO work_schedule_slots VALUES('slot','old',?,'*',0,'queued',NULL,NULL,?)",
            (key, json.dumps({"schedule": {"version": 1}})),
        )
    message = await blocked(client, op)
    assert "예약 작업" in message and "활성 예약" not in message and definition["name"] not in message
    saved = json.dumps({"answers": [{"api": op["id"], "version": 1}]})
    with transaction(store, write=True) as db:
        db.execute("UPDATE work_schedule_slots SET status='blocked'")
        db.execute("INSERT INTO work_criteria VALUES(?,'prior',1,'operator','time','{}','',?)", (key, saved))
    await send(client, "api_delete", **target(op))
    with transaction(store) as db:
        assert db.execute("SELECT spec FROM work_criteria").fetchone()[0] == saved
    assert not hits
