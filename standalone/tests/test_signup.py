"""Exercise the public request boundary and the administrator's atomic decision."""

import asyncio
import secrets

import pytest

from ees.app import create_app
from ees.install import backup, install
from ees.storage import ACCOUNTS, WORK, tables, transaction

from .test_accounts import EMAIL, HOST, MEMBER, client_for, send, sign_in

pytestmark = pytest.mark.anyio


@pytest.fixture
def instance(tmp_path):
    data = tmp_path / "store"
    secret = secrets.token_urlsafe(24)
    install(data, EMAIL, secret)
    return data, secret, create_app(data, HOST)


def application(**changes):
    return {
        "email": MEMBER,
        "name": "담당자",
        "password": secrets.token_urlsafe(7),
        "systems": ["EMS"],
        **changes,
    }


async def directory(owner):
    result = await owner.get("/api/admin")
    assert result.status_code == 200
    return result.json()


async def grant_group(owner, system="EMS"):
    team = {"name": "보전 담당", "expected_revision": 0, "members": []}
    response = await owner.post("/api/admin/group", json=team)
    group = response.json()["id"]
    await send(
        owner, "save_access", system_id=system, principal_kind="group", principal_id=group, roles=["manager"]
    )
    (option,) = (await directory(owner))["approval_groups"]
    assert option["id"] == group
    return {key: option[key] for key in ("id", "version")}


async def test_public_request_never_logs_in_or_exposes_directory(instance):
    data, password, app = instance
    form = application(systems=["EMS", "APC"])
    async with client_for(app) as guest, client_for(app) as owner:
        with transaction(data / ACCOUNTS) as db:
            assert "signup_request" not in tables(db)
        options = (await guest.get("/api/signup")).json()
        assert set(options) == {"systems"} and "EMS" in options["systems"]
        assert (
            await guest.post("/api/signup", json=form, headers={"origin": "https://else.test"})
        ).status_code == 403
        for fields in (
            {"role": "admin"},
            {"groups": []},
            {"enabled": True},
            {"systems": []},
            {"systems": ["ZZ"]},
            {"systems": ["EMS", "EMS"]},
            {"password": "  "},
            {"name": "  "},
            {"email": "wrong"},
        ):
            invalid = await guest.post("/api/signup", json={**form, **fields})
            assert invalid.status_code in (400, 422) and form["password"] not in invalid.text
        submitted = await guest.post("/api/signup", json=form)
        assert submitted.status_code == 202 and submitted.json() == {"ok": True}
        assert "set-cookie" not in submitted.headers
        for email in (MEMBER.upper(), EMAIL):
            repeated = await guest.post("/api/signup", json=application(name="다른 신청자", email=email))
            assert repeated.status_code == 202 and repeated.content == submitted.content
        assert (await guest.get("/api/session")).json()["user"] is None
        assert (await guest.get("/api/admin")).status_code == 401
        assert (await guest.get("/api/graph")).status_code == 401
        assert (await guest.post("/api/admin/signup", json={})).status_code == 401
        wrong = await guest.post("/api/login", json={"email": MEMBER, "password": "no"})
        assert wrong.status_code == 401
        pending = await guest.post("/api/login", json={"email": MEMBER, "password": form["password"]})
        assert pending.status_code == 403 and pending.json()["error"]["code"] == "signup_pending"
        assert "set-cookie" not in pending.headers
        await sign_in(owner, EMAIL, password)
        view = await directory(owner)
        (request,) = view["requests"]
        assert request["systems"] == form["systems"] and request["name"] == form["name"]
        assert len(view["users"]) == 1 and set(request) == {"id", "name", "email", "systems", "submitted_at"}
        assert form["password"] not in str(view) and "password_hash" not in str(view)
        manual = await owner.post(
            "/api/admin/user",
            json={"name": "중복", "role": "user", "enabled": True, "email": MEMBER, "expected_revision": 0},
        )
        assert manual.status_code == 409
        assert form["password"].encode() not in (data / ACCOUNTS).read_bytes()


async def test_approval_assigns_group_and_direct_grants_and_survives_restart(instance):
    data, password, app = instance
    form = application(systems=["EMS", "APC"])
    async with client_for(app) as guest, client_for(app) as owner:
        await sign_in(owner, EMAIL, password)
        group = await grant_group(owner)
        (option,) = (await directory(owner))["approval_groups"]
        assert option["grants"][0]["roles"] == ["viewer", "participant", "manager"]
        assert (await guest.post("/api/signup", json=form)).status_code == 202
        (request,) = (await directory(owner))["requests"]
        grant = {"system_id": "APC", "roles": ["viewer", "participant"]}
        decision = {"id": request["id"], "decision": "approve", "groups": [group], "grants": [grant]}
        denied = await owner.post("/api/admin/signup", json=decision, headers={"x-ees-csrf": "wrong"})
        assert denied.status_code == 401
        assert (await owner.post("/api/admin/signup", json={**decision, "role": "admin"})).status_code == 422
        first, second = await asyncio.gather(*(owner.post("/api/admin/signup", json=decision) for _ in range(2)))
        assert sorted([first.status_code, second.status_code]) == [200, 409]
        view = await directory(owner)
        assert not view["requests"] and len(view["users"]) == 2
        person = next(u for u in view["users"] if u["email"] == MEMBER)
        assert person["role"] == "user" and person["enabled"] and not person["must_change"]
        assert view["groups"][0]["members"] == [person["id"]] and view["groups"][0]["revision"] == 2
        assert len([a for a in view["access"] if a["principal_id"] == person["id"]]) == 1
        stale = await owner.post(
            "/api/admin/group", json={"id": group["id"], "name": "그룹", "expected_revision": 1, "members": []}
        )
        assert stale.status_code == 409

    async with client_for(create_app(data, HOST)) as person:
        await sign_in(person, MEMBER, form["password"])
        assert (await person.post("/api/admin/signup", json=decision)).status_code == 403
        graph = (await person.get("/api/graph")).json()
        assert graph["managed_systems"] == ["EMS"]
        assert set(graph["systems"]) == {"EMS", "APC"}
        assert (await person.get("/api/admin")).status_code == 403
    with transaction(data / ACCOUNTS) as db:
        assert db.execute("SELECT count(*) FROM signup_request").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM account_audit WHERE action='approve_signup'").fetchone()[0] == 1


async def test_invalid_grants_leave_no_partial_account_or_membership(instance):
    data, password, app = instance
    async with client_for(app) as owner, client_for(app) as guest:
        await sign_in(owner, EMAIL, password)
        group = await grant_group(owner)
        await guest.post("/api/signup", json=application(systems=["EMS", "APC"]))
        (request,) = (await directory(owner))["requests"]
        decision = {"id": request["id"], "decision": "approve"}
        first = {"system_id": "APC", "roles": ["viewer"]}
        invalid = [
            {},
            {"groups": [{**group, "version": "old"}]},
            {"groups": [group], "grants": [first, {"system_id": "EMS", "roles": ["viewer"]}]},
            {"groups": [group], "grants": [{**first, "roles": ["admin"]}]},
            {"grants": [{**first, "roles": ["reviewer"]}]},
            {"grants": [first, {**first, "system_id": "EMS", "factory_id": "unknown"}]},
            {"grants": [{**first, "factory_id": "unknown"}]},
            {"grants": [{**first, "system_id": "FDC"}]},
            {"decision": "reject", "groups": [group]},
        ]
        for changes in invalid:
            result = await owner.post("/api/admin/signup", json={**decision, **changes})
            assert result.status_code in (400, 403, 409, 422)
        changed = await send(
            owner,
            "save_access",
            system_id="FDC",
            principal_kind="group",
            principal_id=group["id"],
            roles=["viewer"],
        )
        assert changed["access_id"]
        assert (await owner.post("/api/admin/signup", json={**decision, "groups": [group]})).status_code == 409
        updated = (await directory(owner))["approval_groups"][0]
        group["version"] = updated["version"]
        invalid = await owner.post("/api/admin/signup", json={**decision, "groups": [group]})
        assert invalid.json()["error"]["code"] == "group_scope"
        view = await directory(owner)
        assert len(view["requests"]) == len(view["users"]) == 1
        assert not view["groups"][0]["members"] and view["groups"][0]["revision"] == 1
        with transaction(data / WORK) as db:
            assert db.execute("SELECT count(*) FROM work_access WHERE principal_kind='user'").fetchone()[0] == 0


async def test_reject_and_reapply_across_backup(instance, tmp_path):
    data, password, app = instance
    form = application()
    async with client_for(app) as guest:
        await guest.post("/api/signup", json=form)
    copy = tmp_path / "backup"
    backup(data, copy)
    restored = create_app(copy, HOST)
    async with client_for(restored) as owner, client_for(restored) as guest:
        await sign_in(owner, EMAIL, password)
        (row,) = (await directory(owner))["requests"]
        reject = {"decision": "reject", "id": row["id"]}
        assert (await owner.post("/api/admin/signup", json=reject)).status_code == 200
        login = await guest.post("/api/login", json={"email": MEMBER, "password": form["password"]})
        assert login.status_code == 401
        replacement = application()
        await guest.post("/api/signup", json=replacement)
        (request,) = (await directory(owner))["requests"]
        assert request["id"] != row["id"]
        assert (await owner.post("/api/admin/signup", json=reject)).status_code == 409
        decision = {
            "id": request["id"],
            "decision": "approve",
            "grants": [{"system_id": "EMS", "roles": ["viewer"]}],
        }
        assert (await owner.post("/api/admin/signup", json=decision)).status_code == 200
        assert (
            await guest.post("/api/login", json={"email": MEMBER, "password": form["password"]})
        ).status_code == 401
        assert not (await sign_in(guest, MEMBER, replacement["password"]))["must_change"]
        await send(guest, "create_workflow", system_id="EMS", name="새 절차", status=403)


async def test_signup_rate_limit_is_separate_and_disabled_accounts_remain_disabled(instance):
    _, password, app = instance
    form = application()
    async with client_for(app) as owner, client_for(app) as guest:
        await sign_in(owner, EMAIL, password)
        user = dict(email=MEMBER, name="이전 담당자", enabled=True, role="user", expected_revision=0)
        invited = await owner.post("/api/admin/user", json=user)
        user.update(id=invited.json()["id"], enabled=False, expected_revision=1)
        assert (await owner.post("/api/admin/user", json=user)).status_code == 200
        for _ in range(5):
            result = await guest.post("/api/signup", json=form)
            assert result.status_code == 202 and result.json() == {"ok": True}
        limited = await guest.post("/api/signup", json={**form, "email": MEMBER.upper()})
        assert limited.status_code == 429
        assert (
            await guest.post("/api/signup", json=application(email="another@example.test"))
        ).status_code == 202
        assert (
            await guest.post("/api/login", json=dict(email=MEMBER, password=form["password"]))
        ).status_code == 401
        view = await directory(owner)
        assert [r["email"] for r in view["requests"]] == ["another@example.test"]
        disabled = next(u for u in view["users"] if u["email"] == MEMBER)
        assert not disabled["enabled"] and disabled["name"] == user["name"]


async def test_legacy_group_and_factory_subset_are_enforced(instance):
    data, password, app = instance
    form = application(systems=["EMS", "APC", "FDC"])
    async with client_for(app) as owner, client_for(app) as guest:
        await sign_in(owner, EMAIL, password)
        response = await owner.post(
            "/api/admin/group", json={"name": "APC 관리", "members": [], "expected_revision": 0}
        )
        group_id = response.json()["id"]
        with transaction(data / WORK, write=True) as db:
            db.execute("INSERT INTO system_groups VALUES('APC',?,1,1)", (group_id,))
        factory = (await send(owner, "save_factory", system_id="EMS", name="1공장"))["factory_id"]
        other = (await send(owner, "save_factory", system_id="EMS", name="2공장"))["factory_id"]
        assert (await guest.post("/api/signup", json=form)).status_code == 202
        view = await directory(owner)
        (option,) = view["approval_groups"]
        assert option["grants"] == [
            {"system_id": "APC", "factory_id": "*", "roles": ["viewer", "participant", "manager"]}
        ]
        grant = {"system_id": "EMS", "roles": ["viewer"], "factory_id": factory}
        decision = dict(
            id=view["requests"][0]["id"],
            decision="approve",
            groups=[{"id": group_id, "version": option["version"]}],
            grants=[grant],
        )
        invalid = {**decision, "grants": [{**grant, "roles": ["manager"]}]}
        assert (await owner.post("/api/admin/signup", json=invalid)).status_code == 400
        assert (await owner.post("/api/admin/signup", json=decision)).status_code == 200
        await sign_in(guest, MEMBER, form["password"])
        graph = (await guest.get("/api/graph")).json()
        assert set(graph["systems"]) == {"EMS", "APC"} and graph["managed_systems"] == ["APC"]
        assert (await guest.get(f"/api/workspace?system_id=EMS&factory_id={other}")).status_code == 403
        visible = (await guest.get(f"/api/workspace?system_id=EMS&factory_id={factory}")).json()
        assert {row["id"] for row in visible["factories"]} == {factory}
