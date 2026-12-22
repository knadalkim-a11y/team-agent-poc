"""The on-disk installation, ownership, catalog and execution paths used by 71."""

import asyncio
import json
import secrets
from uuid import uuid4

import pytest

from ees import starters, training
from ees.app import create_app
from ees.engine import api_http
from ees.engine.authoring import WorkflowError
from ees.install import backup, install, verify_store
from ees.service import Work
from ees.storage import ACCOUNTS, WORK, transaction

from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in

pytestmark = pytest.mark.anyio


@pytest.fixture
def profile(tmp_path):
    root = tmp_path / "data"
    password = secrets.token_urlsafe()
    install(root, EMAIL, password)
    return root, password


async def get(client, path):
    response = await client.get("/api/" + path)
    assert response.is_success, response.status_code
    return response.json()


async def workflow(client, key):
    return (await get(client, "workspace?workflow_id=" + key))["workflow"]


def offline(*args, **kwargs):
    pytest.fail("A bundled read tried to use a network service")


async def test_existing_installation_receipt_backup_and_colliding_names(profile, tmp_path):
    root, password = profile
    original = Work(root)
    with transaction(root / ACCOUNTS) as db:
        account_id = db.execute("SELECT id FROM account").fetchone()["id"]
    actor = original.accounts.lookup(account_id)
    external = (
        await original.api_catalog.command(
            actor,
            dict(
                action="api_save",
                request_id=uuid4().hex,
                expected_revision=0,
                service_name="EES Workflow",
                api=dict(
                    name="설비 목록 조회",
                    purpose="현장 설비 조회",
                    url="https://inventory.example.test/assets",
                    method="GET",
                    fields=[{"path": "id"}],
                ),
            ),
        )
    )["api"]
    existing = await original.workspace_command(
        actor,
        dict(
            action="create_workflow",
            request_id=uuid4().hex,
            expected_revision=0,
            system_id="EMS",
            name="설비 일상 점검",
        ),
    )
    existing_id = existing["workflow_id"]
    before = await original.workspace_state(actor, workflow_id=existing_id)
    before_accounts = (root / ACCOUNTS).read_bytes()
    with transaction(root / WORK) as db:
        assert "work_catalog_installations" not in {r[0] for r in db.execute("SELECT name FROM sqlite_master")}
    app = create_app(root, HOST)
    assert (root / ACCOUNTS).read_bytes() == before_accounts
    ids = app.state.work.starters
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        graph = await get(c, "graph")
        assert len(graph["workflows"]) == 4 and len(graph["apis"]) == 9
        assert not graph["runs"]
        assert graph["managed_systems"] == graph["systems"]
        assert (await workflow(c, existing_id)) == before["workflow"]
        assert (await workflow(c, ids["equipment"]))["name"] == "설비 일상 점검 (2)"
        catalog = (await get(c, "catalog"))["api_catalog"]
        assert {s["name"] for s in catalog["services"]} == {"EES Workflow", "EES Workflow (2)"}
        apis = {op["id"]: op for op in catalog["apis"]}
        assert apis[training.api_id("equipment")]["name"] == "설비 목록 조회 (2)"
        assert apis[external["id"]] == dict(external, can_use=True)
        # A human edit, an unpublication and a catalog rename are all durable.
        proc = await workflow(c, ids["equipment"])
        draft = proc["draft"]
        draft["description"] = "교대조 자체 점검"
        saved = await send(
            c, "save_draft", expected_revision=proc["revision"], workflow_id=proc["id"], definition=draft
        )
        await send(c, "unpublish_workflow", expected_revision=saved["revision"], workflow_id=proc["id"])
        op = apis[training.api_id("equipment")]
        renamed = await send(
            c, "api_save", api=dict(op, name="A라인 설비 확인"), expected_revision=op["revision"]
        )
        assert renamed["api"]["version"] == 2
    baseline = verify_store(root)
    archive = tmp_path / "backup"
    backup(root, archive)
    for directory in (root, archive):
        restarted = create_app(directory, HOST)
        assert restarted.state.work.starters == ids
        assert verify_store(directory) == baseline
        async with client_for(restarted) as client:
            await sign_in(client, EMAIL, password)
            graph = await get(client, "graph")
            assert len(graph["workflows"]) == 3 and len(graph["apis"]) == 9
            assert "A라인 설비 확인" in {op["name"] for op in graph["apis"]}
            assert (await workflow(client, proc["id"]))["draft"] == draft


async def test_seed_rollback_and_recovery(profile, monkeypatch):
    root, _ = profile
    original = verify_store(root)

    def broken():
        yield next(original_procedures())
        raise RuntimeError("interrupt after first publication")

    original_procedures = starters._procedures
    with monkeypatch.context() as patch:
        patch.setattr(starters, "_procedures", broken)
        with pytest.raises(RuntimeError, match="interrupt after"):
            create_app(root, HOST)
    assert verify_store(root) == original
    assert len(create_app(root, HOST).state.work.starters) == 4
    assert verify_store(root)["work_api_versions"][0] == 8


async def test_clone_current_publication_and_change_api_pins(profile):
    root, password = profile
    app = create_app(root, HOST)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        source = app.state.work.starters["equipment"]
        proc = await workflow(c, source)
        draft = proc["draft"]
        draft["description"] = "별도 미게시 변경"
        changed = await send(
            c, "save_draft", workflow_id=source, definition=draft, expected_revision=proc["revision"]
        )
        request = dict(workflow_id=source, expected_revision=changed["revision"], name="야간 점검 복사본")
        await send(c, "copy_workflow", version=2, status=409, **request)
        await send(c, "copy_workflow", version=True, status=409, **request)
        copied = await send(c, "copy_workflow", version=1, **request)
        clone = await workflow(c, copied["workflow_id"])
        assert not clone["published_version"] and clone["revision"] == 1
        item = clone["draft"]
        assert item["description"] == proc["published"]["description"] != draft["description"]
        assert (
            item["name"] == next(n["name"] for n in item["nodes"].values() if n["type"] == "p") == request["name"]
        )
        assert not set(item["nodes"]).intersection(draft["nodes"])
        jobs = {n["api_connections"][0]["id"]: n for n in item["nodes"].values() if n["type"] == "j"}
        target = jobs["checks"]["api_connections"][0]["inputs"]["eq_id"]["result"]
        assert target["job_id"] == jobs["equipment"]["id"]
        assert jobs["checks"]["deps"] == jobs["checks"]["connection_deps"] == [target["job_id"]]
        assert (await workflow(c, source))["draft"] == draft
        assert "resource_versions" not in item
        checked = await send(c, "validate_workflow", workflow_id=clone["id"], expected_revision=1)
        assert not checked["validation"]["errors"]
        await send(c, "publish_workflow", workflow_id=clone["id"], expected_revision=1)
        assert len((await get(c, "graph"))["workflows"]) == 5


async def test_catalog_access_no_network_and_fixed_routes(profile, monkeypatch):
    root, password = profile
    app = create_app(root, HOST)
    monkeypatch.setattr(api_http, "_exchange", offline)
    monkeypatch.setenv(
        "EES_WORK_API_SERVICES", json.dumps({training.SERVICE: {"base_url": "https://ignored.example.test"}})
    )
    async with client_for(app) as c, client_for(app) as staff:
        await sign_in(c, EMAIL, password)
        invitation = await add_user(c)
        await activate(staff, invitation)
        assert not (await get(staff, "graph"))["workflows"]
        catalog = (await get(c, "catalog"))["api_catalog"]
        assert len(catalog["apis"]) == 8
        assert (await get(c, "admin"))["services"][0]["configured"]
        for op in catalog["apis"]:
            args = op["test_values"]
            assert op["method"] == "GET" and op["url"].startswith("/api/practice/")
            request = dict(api_id=op["id"], version=1, expected_revision=1, arguments=args)
            preview = await api_http.invoke_http(op, args, {}, preview=True)
            assert preview["status"] == "preview" and not preview["items"]
            response = await send(c, "api_test", **request)
            assert response["result"]["count"] > 0
        await send(staff, "api_test", status=403, **request)
        assert not (await get(c, "graph"))["runs"]
        op = next(o for o in catalog["apis"] if o["id"] == training.api_id("equipment"))
        for change in (
            {"method": "POST"},
            {"url": "https://else.example.test/equipment"},
            {"inputs": []},
            {"fields": [{"path": "items[].other"}]},
        ):
            error = await send(c, "api_save", api={**op, **change}, expected_revision=1, status=400)
            assert error["error"]["code"] == "api_provider_managed"
        added = await send(c, "api_save", api=dict(op, id="", url="/api/practice/extra"), status=400)
        assert added["error"]["code"] == "api_provider_managed"
        for patch in (
            {"service_id": "external"},
            {"id": "unknown"},
            {"url": "/api/practice/rooms"},
            {"method": "POST"},
        ):
            with pytest.raises(WorkflowError) as caught:
                await api_http.invoke_http({**op, **patch}, {"line": "A"}, {})
            assert caught.value.code == "api_target_forbidden"
        for bad in ({"line": "C"}, {"line": "A", "other": "bad"}, {}):
            with pytest.raises(WorkflowError):
                await api_http.invoke_http(op, bad, {})
        flow = app.state.work.starters["equipment"]
        await send(
            c,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        assert {p["system_id"] for p in (await get(staff, "graph"))["workflows"]} == {"EMS"}
        await send(staff, "copy_workflow", workflow_id=flow, expected_revision=2, version=1, status=403)
        await send(c, "api_save", api=dict(op, state="withdrawn"), expected_revision=1)
        assert (await staff.get("/api/practice/equipment?line=A")).status_code == 400
        await send(staff, "start_run", workflow_id=flow, version=1, expected_revision=2, inputs={}, status=400)


async def test_four_real_workflows_and_evidence(profile, monkeypatch):
    root, password = profile
    app = create_app(root, HOST)
    monkeypatch.setattr(api_http, "_exchange", offline)
    values = {"rooms": {"people": "6", "hour": "14"}, "equipment": {"line": "A", "shift": "day"}}
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        for alias, workflow_id in app.state.work.starters.items():
            proc = await workflow(c, workflow_id)
            assert proc["local"] and proc["published_version"] == 1
            assert not proc["unpublished_changes"]
            opened = await send(
                c,
                "start_run",
                workflow_id=workflow_id,
                version=1,
                expected_revision=2,
                inputs=values.get(alias, {}),
            )
            run_id = opened["run_id"]
            call = dict(run_id=run_id, job_id="find", expected_revision=1, request_id=uuid4().hex)
            first = (await send(c, "execute_job", **call))["attempt"]
            assert (await send(c, "execute_job", **call))["attempt"]["id"] == first["id"]
            a = first["result"]["connections"][0]
            run = (await get(c, "workspace?run_id=" + run_id))["run"]
            assert run["jobs"]["find"]["status"] == "completed"
            if alias == "alarms":
                b = first["result"]["connections"][1]
                assert (a["received"], a["count"], b["count"]) == (8, 4, 4)
                assert [(q["values"]["eq_id"], q["values"]["code"]) for q in b["requests"]] == [
                    ("EQ-01", "A01"),
                    ("EQ-02", "A01"),
                    ("EQ-03", "B02"),
                    ("EQ-04", "C30"),
                ]
                assert [item["row"]["action"] for item in b["items"][:2]] == [
                    "접점 마모 점검",
                    "배선·커넥터 확인",
                ]
                assert run["jobs"]["check"]["status"] == "pending"
                continue
            second = (
                await send(c, "execute_job", run_id=run_id, job_id="check", expected_revision=run["revision"])
            )["attempt"]
            b = second["result"]["connections"][0]
            assert len(b["requests"]) == a["count"] == 4
            assert all(v["attempt_id"] == first["id"] for v in second["snapshot"]["argument_sources"].values())
            assert (await get(c, "workspace?run_id=" + run_id))["run"]["jobs"]["check"][
                "status"
            ] == "waiting_confirmation"
            rows = [item["row"] for item in b["items"]]
            if alias == "rooms":
                assert a["received"] == 6 and [row["roomId"] for row in rows] == ["201", "301"]
            elif alias == "equipment":
                assert a["received"] == 6 and [(row["eqId"], row["onsite"]) for row in rows] == [
                    ("EQ-03", "08:53"),
                    ("EQ-06", "기록 없음"),
                ]
            else:
                assert a["received"] == 9 and [row["lotId"] for row in rows] == [
                    "LOT-102",
                    "LOT-103",
                    "LOT-104",
                    "LOT-109",
                ]
                assert [row["deviation"] for row in rows] == [3, -2, 5, 1]
                assert rows[2]["step"] == "검토 대기"
            record = (await get(c, "graph?run_id=" + run_id))["record"]
            assert record["id"] == run_id
        runs = (await get(c, "graph"))["runs"]
        assert len(runs) == 4 and all(r["local"] for r in runs)


async def test_all_supported_choices_and_empty_selection_through_start_execute_close(profile, monkeypatch):
    """Exercise the workflow engine, not the provider functions alone."""
    root, password = profile
    app = create_app(root, HOST)
    monkeypatch.setattr(api_http, "_exchange", offline)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)

        async def follow(alias, inputs):
            started = await send(
                c,
                "start_run",
                expected_revision=2,
                workflow_id=app.state.work.starters[alias],
                version=1,
                inputs=inputs,
            )
            key = started["run_id"]
            path = "workspace?run_id=" + key
            await send(c, "execute_job", run_id=key, job_id="find", expected_revision=1)
            run = (await get(c, path))["run"]
            result = await send(c, "execute_job", run_id=key, job_id="check", expected_revision=run["revision"])
            attempt = result["attempt"]
            run = (await get(c, path))["run"]
            confirmed = await send(
                c,
                "decide",
                run_id=key,
                job_id="check",
                expected_revision=run["revision"],
                attempt_id=attempt["id"],
                result_revision=1,
                verdict="completed",
                note="조회 결과 확인",
            )
            await send(c, "close_run", run_id=key, expected_revision=confirmed["run"]["revision"])
            return attempt["result"]["connections"][0]

        for people in (2, 4, 6, 8, 10, 12):
            for hour in (10, 14, 16):
                item = await follow("rooms", {"people": str(people), "hour": str(hour)})
                fits = [room for room, (count, _) in training.ROOMS.items() if count >= people]
                assert [q["values"]["room_id"] for q in item["requests"]] == fits
                assert [r["row"]["roomId"] for r in item["items"]] == [
                    r for r in fits if hour not in training.ROOMS[r][1]
                ]
        for line, shift, want in (
            ("A", "day", ["EQ-03", "EQ-06"]),
            ("A", "night", ["EQ-04"]),
            ("B", "day", ["EQ-08"]),
            ("B", "night", []),
        ):
            item = await follow("equipment", {"line": line, "shift": shift})
            assert [r["row"]["eqId"] for r in item["items"]] == want
            assert len(item["requests"]) == (4 if line == "A" else 3)
        runs = (await get(c, "graph"))["runs"]
        assert len(runs) == 22 and all(row["status"] == "completed" for row in runs)


async def test_external_service_keeps_its_normal_path_and_cannot_take_fixed_data(profile, monkeypatch):
    root, password = profile
    app = create_app(root, HOST)
    monkeypatch.setattr(api_http, "_exchange", offline)
    async with client_for(app) as c:
        await sign_in(c, EMAIL, password)
        catalog = (await get(c, "catalog"))["api_catalog"]
        op = next(o for o in catalog["apis"] if o["id"] == training.api_id("checks"))
        external = dict(
            op,
            url="https://inventory.example.test/equipment/{eq_id}/checks",
            name="현장 조회",
            service_id="",
            id="",
            source_path="",
            local=True,
        )
        saved = (await send(c, "api_save", api=external, service_name="현장"))["api"]
        assert training.provider_for(saved) is None and "local" not in saved
        draft = (await workflow(c, app.state.work.starters["equipment"]))["draft"]
        draft["nodes"]["check"]["api_connections"][0]["operation_id"] = saved["id"]
        error = await send(c, "create_workflow", system_id="EMS", definition=draft, status=400)
        assert "다른 절차" in error["error"]["message"]
        assert len((await get(c, "graph"))["workflows"]) == 4


async def test_group_policy_also_protects_legacy_get_and_activation(profile):
    root, password = profile
    app = create_app(root, HOST)
    async with client_for(app) as c, client_for(app) as staff:
        await sign_in(c, EMAIL, password)
        invitation = await add_user(c)
        await activate(staff, invitation)
        group = (
            await c.post("/api/admin/group", json={"expected_revision": 0, "members": [], "name": "공통 담당"})
        ).json()
        api_id = training.api_id("rooms")
        op = next(o for o in (await get(c, "catalog"))["api_catalog"]["apis"] if o["id"] == api_id)
        await send(c, "api_save", api=dict(op, group_ids=[group["id"]]), expected_revision=1)
        assert (await staff.get("/api/practice/rooms")).status_code == 403
        assert api_id not in {o["id"] for o in (await get(staff, "graph"))["apis"]}
        updated = await c.post(
            "/api/admin/group",
            json={"id": group["id"], "name": "공통 담당", "members": [invitation["id"]], "expected_revision": 1},
        )
        assert updated.status_code == 200
        assert (await staff.get("/api/practice/rooms")).status_code == 200
        assert api_id in {o["id"] for o in (await get(staff, "graph"))["apis"]}


async def test_one_live_run_per_procedure_across_people_and_publications(profile):
    root, password = profile
    app = create_app(root, HOST)
    key = app.state.work.starters["alarms"]
    async with client_for(app) as admin, client_for(app) as person:
        await sign_in(admin, EMAIL, password)
        member = await add_user(admin)
        await activate(person, member)
        await send(
            admin,
            "save_access",
            principal_kind="user",
            principal_id=member["id"],
            roles=["participant"],
            system_id="EMS",
            factory_id="*",
        )
        body = dict(action="start_run", workflow_id=key, version=1, expected_revision=2, inputs={})
        clients = [admin, person]
        requests = [dict(body, request_id=uuid4().hex) for _ in clients]
        results = await asyncio.gather(*(c.post("/api/command", json=r) for c, r in zip(clients, requests)))
        assert sorted(r.status_code for r in results) == [200, 400]
        winner = next(i for i, r in enumerate(results) if r.status_code == 200)
        run_id = results[winner].json()["run_id"]
        assert results[1 - winner].json()["error"]["code"] == "system_run_active"
        assert run_id not in results[1 - winner].text
        retry = await clients[winner].post("/api/command", json=requests[winner])
        assert retry.json()["run_id"] == run_id
        for who in clients:
            (active,) = (await get(who, "graph"))["runs"]
            assert active["can_write"] and active["id"] == run_id
            assert set(active["job_states"].values()) == {"pending"}
            assert not {"inputs", "snapshot", "owner", "attempts"}.intersection(active)

        # Republishing keeps the existing snapshot and cannot release the slot.
        info = dict(workflow_id=key, expected_revision=2)
        await send(admin, "validate_workflow", **info)
        posted = await send(admin, "publish_workflow", **info)
        fresh = dict(workflow_id=key, version=2, expected_revision=posted["revision"], inputs={})
        refused = await send(person, "start_run", status=400, **fresh)
        assert refused["error"]["code"] == "system_run_active"
        assert (await get(person, "graph?run_id=" + run_id))["record"]["version"] == 1

        await send(person, "cancel_run", run_id=run_id, expected_revision=1, reason="확인 완료")
        new = await send(admin, "start_run", **fresh)
        runs = {r["id"]: r for r in (await get(admin, "graph"))["runs"]}
        assert len(runs) == 2 and runs[run_id]["status"] == "cancelled"
        assert "job_states" not in runs[run_id] and "can_write" not in runs[run_id]
        assert runs[new["run_id"]]["version"] == 2 and new["run_id"] != run_id


async def test_active_procedure_covers_factories_without_exposing_other_runs(profile):
    root, password = profile
    app = create_app(root, HOST)
    key = app.state.work.starters["equipment"]
    async with client_for(app) as admin, client_for(app) as operator:
        await sign_in(admin, EMAIL, password)
        first = (await send(admin, "save_factory", system_id="EMS", name="1공장"))["factory_id"]
        other = (await send(admin, "save_factory", system_id="EMS", name="2공장"))["factory_id"]
        member = await add_user(admin)
        await activate(operator, member)
        await send(
            admin,
            "save_access",
            system_id="EMS",
            factory_id=other,
            principal_kind="user",
            principal_id=member["id"],
            roles=["participant"],
        )
        source = await workflow(admin, key)
        draft = dict(source["draft"], execution_scope="factory")
        saved = await send(
            admin, "save_draft", workflow_id=key, expected_revision=source["revision"], definition=draft
        )
        info = dict(workflow_id=key, expected_revision=saved["revision"])
        await send(admin, "validate_workflow", **info)
        published = await send(admin, "publish_workflow", **info)
        start = dict(workflow_id=key, version=2, inputs={}, expected_revision=published["revision"])
        # A personal try may be open on either side of a real start.
        trial = dict(workflow_id=key, factory_id=first, try_window=secrets.token_urlsafe())
        await send(admin, "try_open", **trial)
        run = await send(admin, "start_run", **start, factory_id=first)
        await send(admin, "try_open", **dict(trial, try_window=secrets.token_urlsafe()))
        assert len((await get(admin, "graph"))["runs"]) == 1
        assert not (await get(operator, "graph"))["runs"]
        denied = await send(operator, "start_run", **start, factory_id=other, status=400)
        assert denied["error"]["code"] == "factory_run_active"
        assert all(value not in str(denied) for value in (run["run_id"], first, "1공장"))
        await send(admin, "cancel_run", run_id=run["run_id"], expected_revision=1, reason="종료")
        next_run = await send(operator, "start_run", **start, factory_id=other)
        (visible,) = (await get(operator, "graph"))["runs"]
        assert visible["id"] == next_run["run_id"] and visible["can_write"]
