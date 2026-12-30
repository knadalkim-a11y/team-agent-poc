"""Additional API credentials are bound to the route and to the caller when required."""

import json
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from types import SimpleNamespace

import pytest

from ees.credentials import Route, Vault, make_header
from ees.engine import api_http
from ees.engine.authoring import WorkflowError
from ees.storage import WORK, transaction

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site

PORTAL = "X-Pygw-Secret-Dbgw"


@pytest.fixture
def dual_gateway():
    state = SimpleNamespace(service=secrets.token_hex(22), personal=secrets.token_hex(24), hits=[])

    class Provider(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            service = self.headers.get_all("Authorization") == ["Bearer " + state.service]
            personal = self.headers.get_all(PORTAL) == [state.personal]
            state.hits.append((service, personal))
            ok = service and personal
            content = (
                {"id": "M-17", "echo": state.service + " " + state.personal}
                if ok
                else {"error": "missing credential", "details": state.personal}
            )
            self.send_response(200 if ok else 401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(content).encode())

    with ThreadingHTTPServer(("127.0.0.1", 0), Provider) as http:
        state.url = f"http://127.0.0.1:{http.server_port}/read"
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield state
        finally:
            http.shutdown()
            thread.join(timeout=3)


@pytest.mark.anyio
async def test_api_key_alone_then_both_headers_on_wire_and_redacted_after_save(site, dual_gateway):
    app, root, password = site
    gw = dual_gateway
    path = "/api/connections"
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        permission = dict(url=gw.url, method="GET", read=True, scope="personal")
        first = dict(
            name="조회", grant=permission, scheme="apikey", header=PORTAL, token=gw.personal, approve_http=True
        )
        r = await admin.post(path, json=first)
        assert r.status_code == 200
        route = r.json()["route"]
        key = {"header": PORTAL, "scheme": "apiKey"}
        spec = dict(
            name="조회",
            purpose="조회 시험",
            method="GET",
            url=gw.url,
            http101=True,
            service_id=route["id"],
            inputs=[],
            fields=[],
            request_settings={"timeout": 10},
            auth_requirements=[[key]],
        )
        failed = await send(admin, "api_probe", api=spec, arguments={}, discover=True, status=400)
        assert failed["result"]["http_status"] == 401 and gw.hits == [(False, True)]
        assert failed["result"]["error"]["sent_auth_names"] == [PORTAL]
        assert PORTAL in failed["error"]["message"]
        replacement = dict(
            id=route["id"],
            revision=route["revision"],
            scheme="bearer",
            token=gw.service,
            extraHeaders=[dict(header=PORTAL, token=gw.personal, personal=True)],
            name="조회",
            approve_http=True,
        )
        changed = await admin.post(path, json=replacement)
        assert changed.status_code == 200 and changed.json()["route"]["extra_headers"] == [PORTAL]
        spec["auth_requirements"] = [[dict(header="Authorization", scheme="bearer"), key]]
        probe = await send(admin, "api_probe", api=spec, arguments={}, discover=True)
        assert probe["result"]["observed"]["echo"] == "[가림] [가림]"
        spec["fields"] = [dict(path="id", label="장비", type="string")]
        api = (await send(admin, "api_save", api=spec))["api"]
        replay = await send(
            admin, "api_test", api_id=api["id"], version=1, expected_revision=1, arguments={}, transient=True
        )
        assert replay["result"]["http_status"] == 200 and gw.hits == [(False, True), (True, True), (True, True)]
        with transaction(root / WORK) as db:
            output = [
                r.text,
                changed.text,
                failed,
                probe,
                api,
                replay,
                (await admin.get(path)).text,
                *db.iterdump(),
            ]
        assert all(value not in str(output) for value in (gw.service, gw.personal))


def test_mixed_scope_uses_only_requested_actor_and_revision(tmp_path, monkeypatch):
    vault = Vault(tmp_path)
    route = Route(
        vault,
        "service",
        dict(
            method="GET",
            path="/data",
            scope="service",
            read=True,
            base_url="https://provider.example.test",
            actor_ids=["owner", "member"],
        ),
    )
    monkeypatch.setattr(vault, "routes", lambda: {route.sid: route})
    admin, member = dict(id="owner", role="admin"), dict(id="member", role="user")
    service, shared, mine, theirs, proof = (secrets.token_urlsafe() for _ in range(5))
    original = vault.enroll(admin, dict(id=route.sid, name="조회", scheme="bearer", token=service))
    extra = [dict(header="App_Key", token=shared, personal=False), dict(header=PORTAL, token=mine, personal=True)]
    form = dict(
        id=route.sid,
        name="조회",
        scheme="bearer",
        keepPrimary=True,
        extraHeaders=extra,
        revision=original["revision"],
    )
    updated = vault.enroll(admin, form)
    assert updated["personal_headers"] == [PORTAL] and updated["personal_ready"]
    assert not route.public(member)["personal_ready"]
    assert mine not in str(vault.get(route.slot("member")))
    with pytest.raises(WorkflowError):
        route.auth("member")
    user = dict(id=route.sid, revision=updated["revision"], proof_only=True, userProof=proof)
    for attempted in (
        [],
        [dict(header="Other", token=theirs, personal=True)],
        [dict(header=PORTAL, token=theirs, personal=False)],
    ):
        with pytest.raises(WorkflowError):
            vault.enroll(member, dict(user, extraHeaders=attempted))
    user["extraHeaders"] = [dict(header=PORTAL, token=theirs, personal=True)]
    public = vault.enroll(member, user)
    assert public["personal_ready"] and public["proof"] and theirs not in str(public)
    common = {"Authorization": "Bearer " + service, "App_Key": shared}
    assert route.auth("owner")[0] == {**common, PORTAL: mine}
    assert route.auth("member")[0] == {**common, PORTAL: theirs, "X-User-Proof": proof}
    # Rotating personal header values alone keeps the user's proof on the same service revision.
    rotated = secrets.token_urlsafe()
    user.pop("userProof")
    user["extraHeaders"][0]["token"] = rotated
    vault.enroll(member, user)
    assert route.auth("member")[0] == {**common, PORTAL: rotated, "X-User-Proof": proof}
    for changes in (dict(scheme="raw"), dict(header="X-New"), dict(token="unexpected")):
        with pytest.raises(WorkflowError):
            vault.enroll(admin, dict(form, revision=updated["revision"], **changes))
    vault.enroll(admin, dict(form, revision=updated["revision"]))
    assert not route.public(member)["personal_ready"] and not route.public(member)["proof"]
    with pytest.raises(WorkflowError):
        route.auth("member")
    with pytest.raises(WorkflowError):
        vault.enroll(member, user)


def test_echoed_numeric_and_prefixed_values_in_nested_objects_are_redacted():
    secret = "Token 629174368"
    echo = {"data": [{"id": 629174368, "detail": secret}, {"629174368": 0}, {"id": 17}]}
    result = api_http._safe_output(echo, (secret,))
    assert result == {"data": [{"id": "[가림]", "detail": "[가림]"}, {}, {"id": 17}]}
    assert api_http._trial_error(b'{"message":"denied 629174368"}', (secret,)) is None


def test_raw_authorization_keeps_custom_prefix_and_protects_the_bare_value(tmp_path, monkeypatch):
    vault = Vault(tmp_path)
    route = Route(
        vault,
        "svc",
        dict(
            method="GET",
            path="/read",
            scope="personal",
            read=True,
            base_url="https://example.test",
            actor_ids=["reader"],
        ),
    )
    monkeypatch.setattr(vault, "routes", lambda: {route.sid: route})
    actor = dict(id="reader", role="user")
    key = secrets.token_urlsafe()
    cfg = dict(id=route.sid, name="조회", scheme="raw", token="Token " + key)
    for changes in (
        dict(token="Token " + key + "\r\n"),
        dict(name=key),
        dict(extraHeaders=[dict(header="X-" + key, token="sample-key")]),
    ):
        with pytest.raises(WorkflowError):
            vault.enroll(actor, dict(cfg, **changes))
    public = vault.enroll(actor, cfg)
    headers, masks = route.auth("reader")
    assert headers["Authorization"] == "Token " + key and key not in str(public)
    assert api_http._safe_output([key, headers["Authorization"]], masks) == ["[가림]", "[가림]"]
    assert make_header(dict(scheme="raw", token=key))["value"] == key


def test_named_keys_and_invalid_extra_headers(tmp_path, monkeypatch):
    vault = Vault(tmp_path)
    route = Route(
        vault,
        "svc",
        dict(
            method="GET", path="/a", scope="personal", read=True, base_url="https://example.test", actor_ids=["a"]
        ),
    )
    monkeypatch.setattr(vault, "routes", lambda: {route.sid: route})
    actor = dict(id="a", role="user")
    for name in ("Auth-Token", "App_Key", "api.v2", PORTAL):
        assert make_header(dict(scheme="apikey", header=name, token="Token custom-prefix"))["header"] == name
    form = dict(id=route.sid, scheme="apikey", header="Client_Key", token=secrets.token_urlsafe(), name="test")

    def row(key, value="other-test-credential"):
        return dict(header=key, token=value)

    for header in (
        "Proxy-Authorization",
        "Cookie",
        "Content_length",
        "Host",
        "X-Forwarded-Host",
        "Authorization",
        "X-User-Proof",
        "x_original_url",
        "TE",
        "Accept",
        "Accept_Encoding",
        "Transfer-Encoding",
        "Bad\r\nKey",
        "X-Ees-Request",
        "X-ghp_secretInName",
    ):
        with pytest.raises(WorkflowError):
            make_header(dict(scheme="apikey", header=header, token="invalid"))
    for rows in (
        [row("client-key")],
        [row("Ticket"), row("TICKET")],
        [row("Auth", "a\r\nb")],
        [row("X-Key", "")],
        [row("X-Key", "test")],
        [row("Transfer_encoding")],
        [row("X-" + str(i)) for i in range(9)],
        [dict(row("test"), personal="false")],
    ):
        with pytest.raises(WorkflowError):
            vault.enroll(actor, dict(form, extraHeaders=rows))
    assert not route.public(actor)["ready"]


def test_general_headers_reject_embedded_credentials_and_control_characters():
    assert api_http.public_header("X-Trace", "id=abc")
    for value in ("name=abc&access_token=test", "token%3Dtest", "abc\r\n", "abc\t"):
        assert not api_http.public_header("X-Trace", value)


@pytest.fixture
def personal_connection(tmp_path, monkeypatch):
    vault = Vault(tmp_path)
    route = Route(
        vault,
        "service",
        dict(
            method="GET",
            path="/data",
            scope="service",
            read=True,
            base_url="https://provider.example.test",
            actor_ids=["owner", "member"],
        ),
    )
    monkeypatch.setattr(vault, "routes", lambda: {route.sid: route})
    return vault, route, dict(id="owner", role="admin"), dict(id="member", role="user")


def test_incremental_private_registration_and_shared_rotation(personal_connection):
    vault, route, admin, member = personal_connection
    service, extra, owner, staff, proof, more, second, replacement = (secrets.token_urlsafe() for _ in range(8))
    base = vault.enroll(
        admin,
        dict(
            id=route.sid,
            name="조회",
            scheme="bearer",
            token=service,
            extraHeaders=[dict(header="Client_Key", token=extra)],
        ),
    )

    def enroll(actor, previous, header, token, profile="portal"):
        return vault.enroll(
            actor,
            dict(
                id=route.sid,
                revision=previous["revision"],
                personalHeader=dict(header=header, token=token, profile=profile),
            ),
        )

    for denied_name in (
        "Authorization",
        "Client-Key",
        "X-User-Proof",
        "Proxy",
        "Cookie",
        "Content_Type",
        "X-" + service,
    ):
        with pytest.raises(WorkflowError):
            enroll(admin, base, denied_name, owner)
    with pytest.raises(WorkflowError):
        enroll(member, base, PORTAL, staff)
    first = enroll(admin, base, PORTAL, owner)
    assert first["personal_registered"] == [PORTAL]
    assert route.public(member)["personal_registered"] == []
    assert route.public(member)["personal_profiles"] == {PORTAL: "portal"}
    assert owner not in str(vault.get(route.slot("owner")))
    with pytest.raises(WorkflowError, match="연결이 바뀌었습니다"):
        enroll(member, base, PORTAL, staff)
    member_payload = dict(
        id=route.sid,
        revision=first["revision"],
        proof_only=True,
        userProof=proof,
        extraHeaders=[dict(header=PORTAL, token=staff, personal=True, profile="portal")],
    )
    vault.enroll(member, member_payload)
    updated = enroll(admin, first, "External_Ticket", more, "bearer")
    common = {"Authorization": "Bearer " + service, "Client_Key": extra}
    assert route.auth("owner")[0] == {**common, PORTAL: owner, "External_Ticket": "Bearer " + more}
    partial = route.public(member)
    assert partial["personal_registered"] == [PORTAL] and partial["proof"] and not partial["personal_ready"]
    with pytest.raises(WorkflowError):
        route.auth("member")
    for changes in (dict(remove=True), dict(keepPrimary=True), dict(token=staff), dict(proof_only=True)):
        with pytest.raises(WorkflowError):
            vault.enroll(
                member,
                dict(
                    id=route.sid,
                    revision=updated["revision"],
                    personalHeader=dict(header=PORTAL, token=staff),
                    **changes,
                ),
            )
    enrolled = enroll(member, updated, "External_Ticket", "Bearer " + second, "bearer")
    assert enrolled["revision"] == updated["revision"]
    assert route.auth("member")[0] == {
        **common,
        PORTAL: staff,
        "External_Ticket": "Bearer " + second,
        "X-User-Proof": proof,
    }
    reset = vault.enroll(
        member, dict(id=route.sid, revision=updated["revision"], personalHeader=dict(header=PORTAL, remove=True))
    )
    assert reset["personal_registered"] == ["External_Ticket"] and reset["proof"]
    assert route.auth("owner")[0][PORTAL] == owner
    reloaded = enroll(member, updated, PORTAL, staff)
    assert reloaded["personal_ready"] and route.auth("member")[0]["X-User-Proof"] == proof
    rotate = dict(
        id=route.sid,
        name="조회",
        scheme="bearer",
        token=replacement,
        revision=updated["revision"],
        keepExtras=True,
    )
    with pytest.raises(WorkflowError):
        vault.enroll(member, rotate)
    with pytest.raises(WorkflowError):
        vault.enroll(admin, dict(rotate, scheme="apikey", header="External-Ticket"))
    renewed = vault.enroll(admin, rotate)
    assert renewed["extra_headers"] == ["Client_Key", PORTAL, "External_Ticket"]
    for actor in (admin, member):
        info = route.public(actor)
        assert not info["personal_ready"] and not info["personal_registered"] and not info["proof"]
        with pytest.raises(WorkflowError):
            route.auth(actor["id"])
        assert all(v not in str(info) for v in (owner, staff, service, extra, proof, more, second, replacement))
    enroll(member, renewed, PORTAL, staff)
    enroll(member, renewed, "External_Ticket", second, "bearer")
    assert route.auth("member")[0] == {
        "Authorization": "Bearer " + replacement,
        "Client_Key": extra,
        PORTAL: staff,
        "External_Ticket": "Bearer " + second,
    }


def test_personal_authorization_with_shared_api_key(personal_connection):
    vault, route, admin, member = personal_connection
    service, personal = (secrets.token_urlsafe() for _ in range(2))
    base = vault.enroll(admin, dict(id=route.sid, name="조회", scheme="apikey", header="X-App-ID", token=service))

    def payload(profile, token):
        return dict(
            id=route.sid,
            revision=base["revision"],
            personalHeader=dict(header="Authorization", profile=profile, token=token),
        )

    for wrong, invalid_value in (
        ("api", personal),
        ("unknown", personal),
        ("bearer", "Bearer"),
        ("bearer", personal + "\r"),
    ):
        with pytest.raises(WorkflowError):
            vault.enroll(admin, payload(wrong, invalid_value))
    result = vault.enroll(admin, payload("bearer", personal))
    assert route.auth(admin["id"])[0] == {"X-App-ID": service, "Authorization": "Bearer " + personal}
    assert personal in route.auth(admin["id"])[1] and personal not in str(result)
    with pytest.raises(WorkflowError):
        route.auth(member["id"])


def test_additional_personal_key_on_account_only_permission(personal_connection):
    vault, route, admin, member = personal_connection
    route.scope = "personal"
    primary, personal = (secrets.token_urlsafe() for _ in range(2))
    base = vault.enroll(member, dict(id=route.sid, name="조회", scheme="raw", token=primary))
    next_route = vault.enroll(
        member, dict(id=route.sid, revision=base["revision"], personalHeader=dict(header=PORTAL, token=personal))
    )
    assert not route.public(admin)["ready"] and route.public(admin)["extra_headers"] == []
    assert next_route["personal_registered"] == [PORTAL]
    assert route.auth(member["id"])[0] == {"Authorization": primary, PORTAL: personal}
    vault.enroll(
        member,
        dict(id=route.sid, revision=next_route["revision"], personalHeader=dict(header=PORTAL, remove=True)),
    )
    assert route.auth(member["id"])[0] == {"Authorization": primary}
