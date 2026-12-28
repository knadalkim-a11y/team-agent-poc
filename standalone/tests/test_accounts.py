"""Cookie authentication, privilege changes and workflow boundaries through ASGI."""

import secrets
from uuid import uuid4

import httpx
import pytest

from ees.accounts import AccountError, Accounts
from ees.app import create_app
from ees.install import install
from ees.storage import ACCOUNTS, WORK, SetupError, transaction

pytestmark = pytest.mark.anyio
EMAIL = "manager@example.test"
MEMBER = "member@example.test"
HEADERS = {"X-EES-Request": "workspace"}
HOST = "https://example.test"


def client_for(app):
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=HOST, headers=HEADERS, trust_env=False
    )


@pytest.fixture
def site(tmp_path):
    data = tmp_path / "data"
    password = secrets.token_urlsafe(28)
    install(data, EMAIL, password)
    return create_app(data, HOST), data, password


async def sign_in(client, email, password):
    result = await client.post("/api/login", json={"email": email, "password": password})
    assert result.status_code == 200
    cookie = result.headers["set-cookie"].lower()
    if client.base_url.scheme == "https":
        assert all(mark in cookie for mark in ("__host-ees_session=", "httponly", "secure", "samesite=strict"))
        assert client.cookies["__Host-ees_session"] not in result.text
    else:
        assert all(mark in cookie for mark in ("ees_session=", "httponly", "samesite=strict"))
        assert "secure" not in cookie.split("; ")[1:]
        assert client.cookies["ees_session"] not in result.text
    client.headers["x-ees-csrf"] = result.json()["csrf"]
    return result.json()["user"]


async def add_user(client):
    body = {"email": MEMBER, "name": "담당자", "role": "user", "enabled": True, "expected_revision": 0}
    result = await client.post("/api/admin/user", json=body)
    assert result.status_code == 200
    return result.json()


async def activate(client, invitation):
    temporary = invitation["temporary_password"]
    user = await sign_in(client, MEMBER, temporary)
    assert user["id"] == invitation["id"] and user["must_change"]
    assert (await client.get("/api/graph")).status_code == 403
    assert (await client.get("/api/admin")).status_code == 403
    password = secrets.token_urlsafe(24)
    res = await client.post("/api/password", json={"current": temporary, "password": password})
    assert res.status_code == 200 and not res.json()["user"]["must_change"]
    client.headers["x-ees-csrf"] = res.json()["csrf"]
    return password


async def send(client, action, *, status=200, **data):
    body = {"action": action, "request_id": uuid4().hex, "expected_revision": 0, **data}
    res = await client.post("/api/command", json=body)
    assert res.status_code == status, res.text[:180]
    return res.json()


async def test_password_round_trip_at_setup_change_and_recovery(tmp_path):
    data = tmp_path / "data"
    initial = "봄"
    install(data, EMAIL, initial)
    app = create_app(data, HOST)
    async with client_for(app) as owner, client_for(app) as employee:
        await sign_in(owner, EMAIL, initial)
        invite = await add_user(owner)
        temporary = invite["temporary_password"]
        await sign_in(employee, MEMBER, temporary)
        for blank in ("", "  \t"):
            invalid = await employee.post("/api/password", json={"current": temporary, "password": blank})
            assert invalid.status_code == 400 and invalid.json()["error"]["code"] == "password_invalid"
            assert temporary not in invalid.text
            assert (await employee.get("/api/graph")).status_code == 403
        new = "7"
        changed = await employee.post("/api/password", json={"current": temporary, "password": new})
        assert changed.status_code == 200 and not changed.json()["user"]["must_change"]
        assert (await sign_in(employee, MEMBER, new))["id"] == invite["id"]

        long = " " + secrets.token_urlsafe(256) + " "
        changed = await owner.post("/api/password", json={"current": initial, "password": long})
        assert changed.status_code == 200
        assert (
            await owner.post("/api/login", json={"email": EMAIL, "password": long.strip()})
        ).status_code == 401
        await sign_in(owner, EMAIL, long)
        changed = await owner.post("/api/password", json={"current": long, "password": initial})
        assert changed.status_code == 200
        Accounts(data).recover(EMAIL, new)
        assert (await owner.get("/api/graph")).status_code == 401
        assert (await sign_in(owner, EMAIL, new))["role"] == "admin"


async def test_blank_password_does_not_create_store(tmp_path):
    data = tmp_path / "data"
    for value in ("", "   ", "\t\u3000"):
        with pytest.raises(AccountError) as error:
            install(data, EMAIL, value)
        assert error.value.code == "password_invalid"
        assert not data.exists()


async def test_origin_csrf_host_and_no_secret_reflection(site):
    app, data, password = site
    async with client_for(app) as client:
        assert (await client.get("/api/graph")).status_code == 401
        assert (await client.get("/api/health", headers={"host": "elsewhere.test"})).status_code == 403
        assert (await client.get("/api/session", headers={"origin": "https://other.example"})).status_code == 403
        invalid = await client.post("/api/login", json={"email": 2, "password": password})
        assert invalid.status_code == 422 and password not in invalid.text
        assert (await client.post("/api/login", content=b"{}")).status_code == 415
        failed = await client.post("/api/login", json={"email": EMAIL, "password": password + "a"})
        assert failed.status_code == 401 and password not in failed.text
        user = await sign_in(client, EMAIL.upper(), password)
        assert user["role"] == "admin"
        cookie = client.cookies["__Host-ees_session"]
        assert (await client.get("/api/session")).headers["cache-control"] == "no-store"
        assert (await client.get("/api/admin", headers={"x-ees-csrf": "different"})).status_code == 401
        assert (
            await client.post("/api/logout", json={}, headers={"origin": "https://other.example"})
        ).status_code == 403
        graph = (await client.get("/api/graph")).json()
        assert {p["name"] for p in graph["workflows"]} == {
            "빈 회의실 찾기",
            "설비 일상 점검",
            "설비 알람 대응",
            "LOT 온도 검증",
            "설비 이상 점검",
            "교대 전 설비 점검",
            "설비 점검표 검토",
        }
        assert len(graph["apis"]) == 13 and not graph["runs"]
        assert (await client.get("/api/unknown")).status_code == 404
        assert (await client.post("/api/logout", json={})).status_code == 200
        client.cookies.set("__Host-ees_session", cookie)
        assert (await client.get("/api/graph")).status_code == 401
    raw = (data / ACCOUNTS).read_bytes()
    assert password.encode() not in raw and cookie.encode() not in raw and b"$argon2id$" in raw
    with pytest.raises(SetupError):
        create_app(data, "http://public.example")
    with pytest.raises(SetupError):
        create_app(data, "https://user:password@public.example")


async def test_revocation_rotation_and_admin_guard(site):
    app, data, password = site
    async with client_for(app) as owner, client_for(app) as person, client_for(app) as second:
        admin = await sign_in(owner, EMAIL, password)
        invitation = await add_user(owner)
        current = await activate(person, invitation)
        await sign_in(second, MEMBER, current)
        assert (await person.get("/api/admin")).status_code == 403
        directory = await owner.get("/api/admin")
        assert all(
            key not in directory.text
            for key in ("temporary_password", "password_hash", invitation["temporary_password"])
        )
        row = next(item for item in directory.json()["users"] if item["id"] == invitation["id"])

        def edit(item):
            return {
                "id": item["id"],
                "email": item["email"],
                "name": item["name"],
                "role": item["role"],
                "expected_revision": item["revision"],
                "enabled": False,
            }

        assert (await owner.post("/api/admin/user", json=edit(admin))).status_code == 400
        assert (await owner.post("/api/admin/user", json=edit(row))).status_code == 200
        assert (await owner.post("/api/admin/user", json=edit(row))).status_code == 409
        assert (await second.get("/api/graph")).status_code == (await person.get("/api/graph")).status_code == 401
        assert (await second.post("/api/login", json={"email": MEMBER, "password": current})).status_code == 401
        # An operator can recover an existing active administrator only.
        with pytest.raises(SetupError):
            Accounts(data).recover(MEMBER, password)
        Accounts(data).recover(EMAIL, secrets.token_urlsafe(32))
        assert (await owner.get("/api/graph")).status_code == 401


async def test_team_scope_is_live_and_receipt_does_not_bypass_revocation(site):
    app, data, password = site
    async with client_for(app) as admin, client_for(app) as client:
        await sign_in(admin, EMAIL, password)
        invite = await add_user(admin)
        await activate(client, invite)
        assert (await client.get("/api/graph")).json()["systems"] == []
        for action in ("save_access", "save_factory", "api_service_save"):
            await send(client, action, status=403)
        for action in ("tool_save", "initialize_procedures", "execute_scope", "schedule_save", "link_chat"):
            await send(admin, action, status=400)
        team = {"name": "보전 1팀", "members": [invite["id"]], "expected_revision": 0}
        group = (await admin.post("/api/admin/group", json=team)).json()["id"]
        await send(
            admin,
            "save_access",
            principal_kind="group",
            principal_id=group,
            roles=["manager"],
            system_id="EMS",
            factory_id="*",
        )
        await send(admin, "save_factory", system_id="EMS", name="1공장", attributes={"line": "A"})
        graph = (await client.get("/api/graph")).json()
        assert graph["managed_systems"] == graph["systems"] == ["EMS"]
        assert (await client.get("/api/workspace?system_id=APC")).status_code == 403
        request_id = uuid4().hex
        command = {"system_id": "EMS", "name": "일상점검", "category": "ops", "request_id": request_id}
        created = await send(client, "create_workflow", **command)
        assert created == await send(client, "create_workflow", **command)
        await send(client, "create_workflow", **{**command, "name": "다른 이름"}, status=409)
        published = (await client.get("/api/graph")).json()["workflows"]
        assert {p["name"] for p in published} == {
            "설비 일상 점검",
            "설비 알람 대응",
            "설비 이상 점검",
            "교대 전 설비 점검",
            "설비 점검표 검토",
        }
        assert created["workflow_id"] not in {p["id"] for p in published}  # unposted draft
        removed = await admin.post(
            "/api/admin/group", json={**team, "id": group, "members": [], "expected_revision": 1}
        )
        assert removed.status_code == 200
        assert not (await client.get("/api/graph")).json()["systems"]
        await send(client, "create_workflow", **command, status=403)
        assert (await client.get("/api/workspace?workflow_id=" + created["workflow_id"])).status_code == 403
        with transaction(data / WORK) as db:
            assert (
                db.execute("SELECT count(*) FROM work_definitions WHERE published_version IS NULL").fetchone()[0]
                == 1
            )
            count = db.execute("SELECT count(*) FROM work_definitions").fetchone()[0]
            assert count == len(app.state.work.starters) + 1


async def test_scopes_are_factory_specific_and_read_only(site):
    app, _, password = site
    async with client_for(app) as admin, client_for(app) as person:
        await sign_in(admin, EMAIL, password)
        invitation = await add_user(admin)
        await activate(person, invitation)
        factory = (await send(admin, "save_factory", system_id="EMS", name="1공장"))["factory_id"]
        other = (await send(admin, "save_factory", system_id="EMS", name="2공장"))["factory_id"]
        await send(
            admin,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            system_id="EMS",
            roles=["viewer"],
            factory_id=factory,
        )
        assert (await person.get(f"/api/workspace?system_id=EMS&factory_id={other}")).status_code == 403
        result = (await person.get(f"/api/workspace?system_id=EMS&factory_id={factory}")).json()
        assert {row["id"] for row in result["factories"]} == {factory}
        assert not result["capabilities"]["managed_systems"]
        await send(person, "create_workflow", system_id="EMS", name="절차", status=403)


async def test_expiration_rate_limits_and_required_header(site):
    app, data, password = site
    async with client_for(app) as client:
        assert (await client.get("/api/session", headers={"X-EES-Request": ""})).status_code == 403
        await sign_in(client, EMAIL, password)
        with transaction(data / ACCOUNTS, write=True) as db:
            db.execute("UPDATE login_session SET expires=1")
        assert (await client.get("/api/graph")).status_code == 401
        for _ in range(8):
            assert (
                await client.post("/api/login", json={"email": EMAIL, "password": "wrong"})
            ).status_code == 401
        assert (await client.post("/api/login", json={"email": EMAIL, "password": password})).status_code == 429


async def test_privilege_checks_precede_principal_lookup_and_allow_disabling_a_stale_grant(site):
    app, data, password = site
    async with client_for(app) as admin, client_for(app) as client:
        await sign_in(admin, EMAIL, password)
        invite = await add_user(admin)
        await activate(client, invite)
        grant = dict(system_id="EMS", principal_id=invite["id"], principal_kind="user", roles=["manager"])
        await send(client, "save_access", **grant, status=403)
        await send(client, "save_access", **{**grant, "principal_id": "missing"}, status=403)
        await send(admin, "save_access", active="false", **grant, status=400)
        created = await send(admin, "save_access", active=True, **grant)
        target = next(u for u in (await admin.get("/api/admin")).json()["users"] if u["id"] == invite["id"])
        edit = {key: target[key] for key in ("name", "role", "email", "id")}
        res = await admin.post(
            "/api/admin/user", json={**edit, "enabled": False, "expected_revision": target["revision"]}
        )
        assert res.status_code == 200
        assert (await client.get("/api/graph")).status_code == 401
        await send(
            admin,
            "save_access",
            active=False,
            access_id=created["access_id"],
            expected_revision=created["revision"],
            **grant,
        )
        assert not (await admin.get("/api/admin")).json()["access"][0]["active"]


async def test_invalid_json_cannot_reach_the_command_layer_and_no_web_mount_in_api_mode(site):
    _, data, password = site
    with pytest.raises(SetupError):
        create_app(data, HOST, web=data.parent)
    app = create_app(data, HOST, web=None)
    async with client_for(app) as client:
        await sign_in(client, EMAIL, password)
        assert (await client.get("/map")).status_code == 404
        assert (await client.get("/assets/index.js")).status_code == 404
        for invalid in ("NaN", "1e9999", r'"\ud800"'):
            payload = (
                '{"action":"save_factory","request_id":"invalid","expected_revision":0,'
                '"system_id":"EMS","name":"test","attributes":{"value":' + invalid + "}}"
            )
            response = await client.post(
                "/api/command", content=payload, headers={"Content-Type": "application/json"}
            )
            assert response.status_code == 422
        assert (await client.get("/api/admin")).json()["factories"] == []


async def test_registered_listener_never_allows_special_addresses_or_unmanaged_http(site):
    _, data, _ = site
    for host in (
        "0.0.0.0",
        "0.0.0.1",
        "127.0.0.1",
        "169.254.0.5",
        "224.0.0.1",
        "255.255.255.255",
        "192.0.2.1",
        "198.51.100.4",
        "172.032.1.2",
        "example.test",
        "[::1]",
        "10.0.0.1@127.0.0.1",
    ):
        with pytest.raises(SetupError):
            create_app(data, f"http://{host}:8111", team=True, registered=True)
    for origin in ("http://172.32.8.9:8111", "http://100.70.8.9:8111"):
        with pytest.raises(SetupError):
            create_app(data, origin, registered=True)
        with pytest.raises(SetupError):
            create_app(data, origin, team=True)
        for suffix in ("/map", "?x", "#", "/"):
            with pytest.raises(SetupError):
                create_app(data, origin + suffix, team=True, registered=True)


@pytest.mark.parametrize(
    ("host", "registered"), [("10.27.18.230", False), ("172.32.1.2", True), ("100.64.8.3", True)]
)
async def test_managed_private_ip_is_opt_in_exact_and_supports_separate_employee_login(site, host, registered):
    # ASGI only. No requests leave the test process or connect to a live address.
    _, data, password = site
    origin = f"http://{host}:8111"
    with pytest.raises(SetupError):
        create_app(data, origin)
    for invalid in (
        "http://192.168.1.1:0",
        "http://10.0.0.1:65536",
        "http://localhost:8111",
        "http://127.0.0.1:8111",
        "http://10.0.0.1:8080/path",
        "http://example.test:8080",
        "http://0.0.0.0:8111",
        "http://u:p@10.1.1.2:8100",
        "http://198.51.100.4:8111",
        "http://172.32.1.2:8100",
        "http://[::]:8111",
        "http://10.1.1.2:8080#",
    ):
        with pytest.raises(SetupError):
            create_app(data, invalid, team=True)
    create_app(data, "http://192.168.1.80", team=True)
    app = create_app(data, origin, team=True, registered=registered)

    def pc(ip):
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=(ip, 51200)),
            base_url=origin,
            headers={**HEADERS, "origin": origin},
            trust_env=False,
        )

    async with pc(host) as admin, pc("10.56.5.21") as staff:
        for headers in [
            {"Host": "127.0.0.1:8111"},
            {"Origin": "http://10.27.18.231:8111"},
            {"Origin": f"http://{host}:8112"},
            {"Origin": "null"},
            {"Host": "10.0.0.5:8111", "X-Forwarded-Host": f"{host}:8111"},
        ]:
            assert (await staff.get("/api/health", headers=headers)).status_code == 403
        assert (
            await staff.get("/api/session", headers=[("Origin", origin), ("Origin", origin)])
        ).status_code == 403
        assert (await staff.get("/api/health")).status_code == 200
        assert (await staff.get("/api/graph")).status_code == 401
        await sign_in(admin, EMAIL, password)
        invitation = await add_user(admin)
        await activate(staff, invitation)
        assert (await staff.get("/api/graph")).json()["systems"] == []
        assert (await staff.get("/api/admin")).status_code == 403
        assert (
            await staff.get("/api/graph", headers={"x-ees-csrf": admin.headers["x-ees-csrf"]})
        ).status_code == 401
        await send(
            admin,
            "save_access",
            principal_kind="user",
            principal_id=invitation["id"],
            roles=["manager"],
            system_id="EMS",
            factory_id="*",
        )
        assert (await staff.get("/api/graph")).json()["systems"] == ["EMS"]
        assert (await staff.get("/api/workspace?system_id=APC")).status_code == 403
        created = await send(staff, "create_workflow", system_id="EMS", name="사내 공용 점검", category="ops")
        assert created["workflow_id"]
        assert (await staff.post("/api/logout", json={})).status_code == 200
        assert (await admin.get("/api/admin")).status_code == 200


async def test_only_immutable_bundles_are_compressed(site, tmp_path):
    _, data, password = site
    web = tmp_path / "web"
    assets = web / "assets"
    assets.mkdir(parents=True)
    script = b"function check() { return 1; }\n" * 300
    (assets / "ui-test0001.js").write_bytes(script)
    (assets / "ui-test0002.woff2").write_bytes(b"woff" * 1000)
    (web / "index.html").write_bytes(b"<main></main>" * 200)
    async with client_for(create_app(data, HOST, web=web)) as c:
        c.headers["accept-encoding"] = "gzip"
        result = await c.get("/assets/ui-test0001.js")
        assert result.headers["content-encoding"] == "gzip"
        assert "accept-encoding" in result.headers["vary"].lower()
        assert result.content == script and int(result.headers["content-length"]) < len(script)
        assert "immutable" in result.headers["cache-control"]
        plain = await c.get("/assets/ui-test0001.js", headers={"accept-encoding": "identity"})
        assert "content-encoding" not in plain.headers and plain.content == script
        subset = await c.get("/assets/ui-test0001.js", headers={"range": "bytes=0-1199"})
        assert subset.status_code == 206 and subset.content == script[:1200]
        assert "content-encoding" not in subset.headers
        assert "content-encoding" not in (await c.get("/assets/ui-test0002.woff2")).headers
        await sign_in(c, EMAIL, password)
        for path in ("/", "/api/graph", "/api/session"):
            result = await c.get(path)
            assert result.status_code == 200 and result.headers["cache-control"] == "no-store"
            assert "content-encoding" not in result.headers
