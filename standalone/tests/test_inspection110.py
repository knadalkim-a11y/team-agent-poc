"""One deliberate call, two views, no editor content in durable storage."""

import json

import pytest

from ees.engine import api_http
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, activate, add_user, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import PROBE, RAW, connect, parts, trial
from .test_file_probe109 import contract as file_contract
from .test_file_probe109 import receiver as receiver
from .test_http109 import contract, grant
from .test_http109 import gateway109 as gateway109

pytestmark = pytest.mark.anyio


async def save_post(admin, gateway, *, read=True):
    grant = dict(url=gateway.url, method="POST", read=read, scope="service", emails=[])
    config = dict(name="요청 확인", scheme="bearer", token=gateway.secret, approve_http=True, grant=grant)
    route = (await admin.post("/api/connections", json=config)).json()["route"]
    api = contract(route["id"], gateway.url)
    api.update(
        read_only_post=read, result_path="$[]", fields=[dict(path="$[].machine", label="기기", type="string")]
    )
    api["request_settings"]["matrix"] = True
    return (await send(admin, "api_save", api=api))["api"]


async def test_one_call_inspection_uses_the_wire_request_and_original_matrix(site, gateway109):
    app, root, password = site
    g = gateway109
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        item = await save_post(admin, g)
        args = dict(
            api_id=item["id"],
            version=item["version"],
            expected_revision=1,
            arguments={"params_ids": "A-10,B-20"},
            inspect=True,
        )
        await send(admin, "api_test", status=400, **args)
        assert not g.hits
        g.reverse = True
        out = await send(admin, "api_test", **args, transient=True, request_id="only-this-call")
        view = out["inspection"]
        assert view["http_status"] == 200 and view["elapsed_ms"] >= 0
        assert view["request"]["url"] == g.url and view["request"]["body"] == g.hits[0][3]
        assert view["request"]["headers"]["Authorization"] == "••••••"
        assert view["request"]["headers"]["Content-Type"] == "application/json"
        assert view["response"]["columns"][-1] == "machine"
        assert view["response"]["rows"][1][-1] == "B-20"
        assert view["response"]["echo"] == "[가림]" and view["response"]["details"] == "[가림]"
        assert out["result"]["items"][0]["row"] == {"$[].machine": "A-10"}
        assert g.secret not in str(out)
        replay = await send(admin, "api_test", **args, transient=True, request_id="only-this-call", status=409)
        assert "inspection" not in replay and len(g.hits) == 1
        g.partial = True
        partial = await send(admin, "api_test", **args, transient=True)
        assert partial["result"]["status"] == "partial" and partial["inspection"]["response"]["truncated"]
        g.failure = 200, {"columns": ["renamed"], "rows": [["private-response"]], "access_token": "forbidden"}
        changed = await send(admin, "api_test", **args, transient=True, status=400)
        assert changed["error"]["code"] == "api_result_mapping_invalid"
        assert changed["inspection"]["http_status"] == 200 and "forbidden" not in str(changed)
        assert changed["inspection"]["response"]["rows"] == [["private-response"]]
        assert "result" not in changed
        g.failure = (
            404,
            {"code": "NOT_FOUND", "error": "대상이 없습니다.", "debug": g.secret, "trace": "log details"},
        )
        failure = await send(admin, "api_test", **args, transient=True, status=400)
        assert failure["inspection"]["http_status"] == 404
        assert failure["inspection"]["response"] == {"code": "NOT_FOUND", "message": "대상이 없습니다."}
        assert g.secret not in str(failure) and "log details" not in str(failure)
        g.failure = 204, {}
        empty = await send(admin, "api_test", **args, transient=True)
        assert empty["inspection"]["http_status"] == 204 and "response" not in empty["inspection"]
        assert empty["result"]["completeness"] == "empty"
        with transaction(root / WORK) as db:
            assert not db.execute("SELECT 1 FROM work_runs").fetchone()
            records = "\n".join(db.iterdump())
        assert all(v not in records for v in (g.secret, "A-10", "B-20", "private-response", "대상이 없습니다."))
        assert len(g.hits) == 5


async def test_editor_never_dispatches_a_mutation(site, gateway109):
    app, _, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        item = await save_post(admin, gateway109, read=False)
        args = dict(
            api_id=item["id"], version=1, expected_revision=1, arguments={"params_ids": "A-10"}, transient=True
        )
        out = await send(admin, "api_test", inspect=True, status=400, **args)
        assert out["error"]["code"] == "api_discovery_read_only" and "inspection" not in out
        normal = await send(admin, "api_test", **args)
        assert normal["result"]["status"] == "preview" and "inspection" not in normal
        assert not gateway109.hits


async def test_registered_upload_reuses_the_pinned_grant_without_creating_a_run(site, receiver):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        sid = await connect(admin, receiver)
        api = file_contract(sid, receiver.url)
        api["request_settings"].update(body={"optional": None, "count": 0}, json_part="metadata")
        api.update(result_path="items", fields=[dict(path="code", label="상태", type="string")])
        # Registration is the only place where a file grant can be created.
        assert (await admin.post(PROBE, json=trial(api))).status_code == 200
        op = (await send(admin, "api_save", api=api))["api"]
        packet = trial(api, api_id=op["id"], version=op["version"], outputs=["code"])
        assert (await admin.post(PROBE, json=packet)).status_code == 400
        del packet["api"]
        assert (await admin.post(PROBE, json=dict(packet, confirm_file=False))).status_code == 400
        assert len(receiver.hits) == 1
        reply = await admin.post(PROBE, json=packet)
        assert reply.status_code == 200, reply.text[:90]
        view = reply.json()["inspection"]
        _, auth, proof, _, kind, body = receiver.hits[-1]
        form = parts(kind, body)
        assert auth and proof and form["file"].get_payload(decode=True) == RAW
        assert (
            json.loads(form["metadata"].get_payload(decode=True))
            == view["request"]["body"]
            == {"optional": None, "count": 0}
        )
        assert view["request"]["files"] == [dict(key="file", name=packet["name"], size=len(RAW))]
        assert view["request"]["json_part"] == "metadata" and view["response"]["items"] == [{"code": "ACCEPTED"}]
        assert reply.json()["result"]["items"][0]["row"] == {"code": "ACCEPTED"}
        assert (await admin.post(PROBE, json=packet)).status_code == 409
        assert len(receiver.hits) == 2
        with transaction(root / WORK) as db:
            assert not db.execute("SELECT 1 FROM work_runs").fetchone()
            records = "\n".join(db.iterdump())
        assert packet["name"] not in records
        for value in (packet["content"], receiver.token, receiver.proof):
            assert value not in records and value not in reply.text


async def test_safe_display_does_not_publish_extra_credentials_or_binary_data():
    view = {}
    api_http._inspect_json(
        view,
        "response",
        {
            "columns": ["item", "api_key"],
            "rows": [[0, "never-show"]],
            "nested": [{"columns": ["password"], "rows": [["never-show"]]}],
            "other": {"token": "secret", "credentials": "secret", "free": "Bearer sensitive"},
        },
        ("private",),
    )
    assert view["response"]["rows"] == [[0, "[가림]"]]
    assert view["response"]["other"] == {"free": "[가림]"}
    assert "never-show" not in str(view)
    hidden = {}
    api_http._inspect_json(hidden, "response", [1] * 501, ())
    assert "response" not in hidden and "notice" in hidden


async def test_editor_rechecks_permission_before_returning_the_response(site, gateway109, monkeypatch):
    app, root, password = site
    g = gateway109
    async with client_for(app) as admin, client_for(app) as staff:
        await sign_in(admin, EMAIL, password)
        item = await save_post(admin, g)
        await activate(staff, await add_user(admin))
        args = dict(
            api_id=item["id"],
            version=1,
            expected_revision=1,
            arguments={"params_ids": "sensitiveRow"},
            transient=True,
            inspect=True,
        )
        denied = await send(staff, "api_test", status=403, **args)
        assert not g.hits and "inspection" not in denied
        invoke = api_http.invoke_http

        async def lost_grant(*a, **kw):
            reply = await invoke(*a, **kw)
            assert grant(root, g.url, revoke=True).returncode == 0
            return reply

        monkeypatch.setattr(api_http, "invoke_http", lost_grant)
        revoked = await send(admin, "api_test", status=403, **args)
        assert "inspection" not in revoked and "sensitiveRow" not in str(revoked)
        assert len(g.hits) == 1
        await send(admin, "api_test", status=403, **args)
        assert len(g.hits) == 1


async def test_registration_and_editor_use_the_same_redacted_exchange(site, gateway109):
    app, root, password = site
    g = gateway109
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        item = await save_post(admin, g)
        api = contract(item["service_id"], g.url)
        out = await send(
            admin, "api_probe", api=api, arguments={"params_ids": "probe-item"}, inspect=True, discover=True
        )
        obs = out["result"]["observed"]
        assert len(g.hits) == 1 and obs["rows"][0][0] == "probe-item"
        assert obs["echo"] == "[가림]" and obs["details"] == "[가림]"
        assert out["inspection"]["request"]["body"] == g.hits[0][3]
        assert "response" not in out["inspection"]
        assert g.secret not in str(out)
        with transaction(root / WORK) as db:
            assert "probe-item" not in "\n".join(db.iterdump())
