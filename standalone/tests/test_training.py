"""Bundled examples are authenticated reads and never become production data."""

import secrets

import pytest

from ees.app import create_app
from ees.install import install
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, HOST, MEMBER, add_user, client_for, sign_in

pytestmark = pytest.mark.anyio


@pytest.fixture
def lesson(tmp_path):
    data = tmp_path / "data"
    password = secrets.token_urlsafe(20)
    install(data, EMAIL, password)
    return create_app(data, HOST), data, password


async def read(client, path, expected=200):
    res = await client.get("/api/practice/" + path)
    assert res.status_code == expected, (path, res.status_code)
    if expected == 200:
        assert res.headers["cache-control"] == "no-store"
        return res.json()


def snapshot(data):
    with transaction(data / WORK) as db:
        return list(db.iterdump())


async def test_same_origin_ready_account_even_without_business_grants(lesson):
    app, data, password = lesson
    async with client_for(app) as guest, client_for(app) as owner:
        await read(guest, "rooms", 401)
        await sign_in(owner, EMAIL, password)
        invitation = await add_user(owner)
        secret = invitation["temporary_password"]
        await sign_in(guest, MEMBER, secret)
        await read(guest, "rooms", 403)
        res = await guest.post("/api/password", json={"current": secret, "password": secrets.token_urlsafe(15)})
        guest.headers["x-ees-csrf"] = res.json()["csrf"]
        for headers, expected in (({"origin": "https://else.test"}, 403), ({"x-ees-csrf": ""}, 401)):
            assert (await guest.get("/api/practice/rooms", headers=headers)).status_code == expected
        assert not (await guest.get("/api/graph")).json()["workflows"]
        before = snapshot(data)
        rooms = (await read(guest, "rooms"))["rooms"]
        ids = [room["roomId"] for room in rooms if room["capacity"] >= 6]
        assert len(rooms) == 6 and ids == ["201", "202", "301", "302"]
        statuses = [await read(guest, f"rooms/{key}/availability?hour=14") for key in ids]
        assert [row["roomId"] for row in statuses if row["available"]] == ["201", "301"]
        assert not (await read(guest, "rooms/302/availability?hour=14"))["available"]
        assert (await read(guest, "rooms/302/availability?hour=16"))["available"]
        assets = (await read(guest, "equipment?line=A"))["items"]
        ids = [row["eqId"] for row in assets if row["status"] == "가동"]
        checks = [await read(guest, f"equipment/{key}/checks?shift=day") for key in ids]
        assert len(assets) == 6 and len(checks) == 4
        assert [(row["eqId"], row["paperTime"]) for row in checks if not row["records"]] == [
            ("EQ-03", "08:53"),
            ("EQ-06", None),
        ]
        assert (await guest.get("/api/admin")).status_code == 403
        assert snapshot(data) == before
        await guest.post("/api/logout", json={})
        await read(guest, "equipment?line=A", 401)


async def test_nested_pairs_and_lot_bounds_are_real_reads(lesson):
    app, data, password = lesson
    async with client_for(app) as owner:
        await sign_in(owner, EMAIL, password)
        before = snapshot(data)
        equipment = (await read(owner, "ems/equipment/alarms"))["result"]["equipment"]
        pairs = [(r["eqId"], a["code"]) for r in equipment for a in r["alarms"] if a["level"] >= 3]
        assert pairs == [("EQ-01", "A01"), ("EQ-02", "A01"), ("EQ-03", "B02"), ("EQ-04", "C30")]
        answers = [await read(owner, f"ems/equipment/{key}/alarms/{code}") for key, code in pairs]
        assert [row["action"] for row in answers[:2]] == ["접점 마모 점검", "배선·커넥터 확인"]
        lots = (await read(owner, "apc/production/lots"))["data"]["lots"]
        ids = [r["lotId"] for r in lots if not r["limits"]["min"] <= r["temp"] <= r["limits"]["max"]]
        assert len(lots) == 9 and ids == ["LOT-102", "LOT-103", "LOT-104", "LOT-109"]
        reviews = [await read(owner, f"apc/lot/{key}/review") for key in ids]
        assert [r["deviation"] for r in reviews] == [3, -2, 5, 1]
        assert reviews[2]["step"] == "검토 대기"
        assert snapshot(data) == before


async def test_only_fixed_synthetic_targets_and_read_methods(lesson):
    app, data, password = lesson
    async with client_for(app) as owner:
        await sign_in(owner, EMAIL, password)
        before = snapshot(data)
        for path in ("rooms/201/availability?hour=25", "equipment?line=C", "equipment/EQ-01/checks?shift=x"):
            await read(owner, path, 422)
        for path in (
            "rooms/900/availability?hour=10",
            "equipment/other/checks?shift=day",
            "ems/equipment/EQ-01/alarms/C30",
            "apc/lot/not-a-lot/review",
        ):
            await read(owner, path, 404)
        assert (await owner.post("/api/practice/rooms", json={})).status_code == 405
        assert snapshot(data) == before
