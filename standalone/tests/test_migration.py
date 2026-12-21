"""Never attach to an earlier data directory or trust its passwords, tokens and executable settings."""

import hashlib
import io
import json
import secrets
import sqlite3

import pytest

from ees.__main__ import _password
from ees.accounts import AccountError, Accounts
from ees.install import install, inventory
from ees.service import Work
from ees.storage import ACCOUNTS, FORMAT, MARKER, WORK, SetupError, transaction

ADMIN = "lead@example.test"
OPERATOR = "worker@example.test"
ADMIN_ID = "old-lead-id"
WORKER_ID = "old-worker-id"
GROUP = "old-group-id"


def test_password_prompt_retries_without_echo_or_truncation(monkeypatch, capsys):
    terminal = io.StringIO()
    monkeypatch.setattr(terminal, "isatty", lambda: True)
    monkeypatch.setattr("sys.stdin", terminal)
    chosen = " 짧게 "
    answers = iter(["   ", "one", "two", chosen, chosen])
    monkeypatch.setattr("getpass.getpass", lambda prompt: next(answers))
    assert _password(False) == chosen
    messages = capsys.readouterr().err
    assert "공백" in messages and "일치하지" in messages
    assert all(value not in messages for value in ("one", "two", chosen))

    secret = secrets.token_hex(600)
    monkeypatch.setattr("sys.stdin", io.StringIO(secret + "\n"))
    assert _password(True) == secret


def sha(file):
    with file.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


@pytest.fixture()
def snapshot(tmp_path):
    source = tmp_path / "historical"
    target = tmp_path / "new"
    legacy_secret = secrets.token_hex(24)
    install(source, ADMIN, secrets.token_hex(24))
    user_file = source / "identity-copy.db"
    with sqlite3.connect(user_file) as auth:
        auth.executescript("""
          CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT, name TEXT, role TEXT, settings TEXT);
          CREATE TABLE auth (id TEXT, active INTEGER, password TEXT);
          CREATE TABLE "group" (id TEXT PRIMARY KEY, name TEXT);
          CREATE TABLE group_member (group_id TEXT, user_id TEXT);
          CREATE TABLE chat (body TEXT);
        """)
        for key, role, email, active in (
            (ADMIN_ID, "admin", ADMIN, 1),
            (WORKER_ID, "user", OPERATOR, 1),
            ("inactive", "user", "blocked@example.test", 0),
            ("approval", "pending", "new@example.test", 1),
        ):
            auth.execute("INSERT INTO user VALUES(?,?,?,?,?)", (key, email, "이름", role, legacy_secret))
            auth.execute("INSERT INTO auth VALUES(?,?,?)", (key, active, legacy_secret))
        auth.execute('INSERT INTO "group" VALUES(?,?)', (GROUP, "보전조"))
        auth.execute("INSERT INTO group_member VALUES(?,?)", (GROUP, WORKER_ID))
        auth.execute("INSERT INTO chat VALUES(?)", (legacy_secret,))
    with transaction(source / WORK, write=True) as db:
        db.execute("INSERT INTO system_groups VALUES('EMS',?,1,3)", (GROUP,))
        db.execute(
            "INSERT INTO work_access VALUES ('prior','APC','*','user',?,?,1,7)",
            (WORKER_ID, json.dumps(["viewer"])),
        )
        db.execute("INSERT INTO work_factories VALUES ('f1','EMS','1공장','{}',3)")
        db.execute("INSERT INTO work_ui VALUES(?,1,'{}')", (WORKER_ID,))
        db.execute("CREATE TABLE historical_documents (id TEXT PRIMARY KEY, record BLOB)")
        db.execute("INSERT INTO historical_documents VALUES('one',?)", (b"\x01\xff",))
        db.execute("INSERT INTO work_schedules VALUES('s1','w1','*',?,1,1,1,'{}')", (ADMIN_ID,))
    return source / WORK, user_file, target, legacy_secret


def load(work, accounts, target, password, email=ADMIN):
    return install(target, email, password, work=work, accounts=accounts)


@pytest.mark.anyio
async def test_stable_ids_archive_and_source_hashes(snapshot):
    work, accounts, target, legacy = snapshot
    hashes = sha(work), sha(accounts)
    with transaction(work) as db:
        before = inventory(db)
    new_password = secrets.token_urlsafe(18)
    report = load(work, accounts, target, new_password)
    assert report["users"] == 4 and report["groups"] == report["memberships"] == report["paused_schedules"] == 1
    assert (target / MARKER).read_text(encoding="utf-8").strip() == FORMAT
    assert not (target / accounts.name).exists()
    assert legacy.encode() not in (target / ACCOUNTS).read_bytes()
    service = Work(target)
    auth = service.accounts
    for email in (ADMIN, OPERATOR, "blocked@example.test", "new@example.test"):
        with pytest.raises(AccountError):
            auth.login(email, legacy, "local")
    admin = auth.session(auth.login(ADMIN, new_password, "local"))
    assert admin["id"] == ADMIN_ID
    directory = auth.directory(admin["id"])
    worker = next(u for u in directory["users"] if u["email"] == OPERATOR)
    assert not worker["provisioned"] and worker["enabled"] and worker["id"] == WORKER_ID
    assert all(not u["enabled"] for u in directory["users"] if u["id"] in {"inactive", "approval"})
    assert directory["groups"][0]["members"] == [WORKER_ID]
    issued = auth.save_user(
        ADMIN_ID,
        id=WORKER_ID,
        name="보전 담당자",
        email=OPERATOR,
        role="user",
        expected_revision=1,
        enabled=True,
        reset=True,
    )
    temp = issued["temporary_password"]
    token = auth.login(OPERATOR, temp, "local")
    user = auth.session(auth.change_password(token, temp, secrets.token_urlsafe(20)))
    assert user["id"] == WORKER_ID
    graph = await service.graph(user)
    assert set(graph["systems"]) == {"EMS", "APC"}
    assert graph["managed_systems"] == ["EMS"]
    with transaction(target / WORK) as db:
        assert before == inventory(db)
        assert db.execute("SELECT COUNT(*) FROM work_schedule_slots").fetchone()[0] == 0
    assert (sha(work), sha(accounts)) == hashes


@pytest.mark.parametrize(
    "problem", ["active", "same", "existing", "corrupt", "role", "missing", "newer", "empty"]
)
def test_incomplete_or_unsafe_import_never_publishes(snapshot, problem):
    work, accounts, target, _ = snapshot
    email = ADMIN
    if problem == "active":
        work.with_name(work.name + "-wal").write_bytes(b"pending")
    elif problem == "same":
        accounts = work
    elif problem == "existing":
        target.mkdir()
        (target / "sentinel").write_text("keep", encoding="utf-8")
    elif problem == "corrupt":
        work.write_bytes(b"broken")
    elif problem == "role":
        email = OPERATOR
    elif problem == "missing":
        with transaction(work, write=True) as db:
            db.execute("DROP TABLE work_api_versions")
    elif problem == "newer":
        with transaction(work, write=True) as db:
            db.execute("UPDATE work_schema SET version=99")
    elif problem == "empty":
        accounts.write_bytes(b"")
    hashes = sha(work), sha(accounts)
    with pytest.raises(SetupError):
        load(work, accounts, target, secrets.token_urlsafe(20), email)
    assert (sha(work), sha(accounts)) == hashes
    if problem == "existing":
        assert (target / "sentinel").read_text(encoding="utf-8") == "keep"
    else:
        assert not target.exists()


def test_missing_database_does_not_create_one(tmp_path):
    store = tmp_path / "one"
    passwd = secrets.token_urlsafe(22)
    install(store, ADMIN, passwd)
    (store / WORK).rename(store / "saved")
    with pytest.raises(SetupError):
        Work(store)
    assert not (store / WORK).exists()
    untouched = sha(store / ACCOUNTS)
    with pytest.raises(SetupError):
        install(store, ADMIN, passwd)
    assert untouched == sha(store / ACCOUNTS)
    assert Accounts(store).session(Accounts(store).login(ADMIN, passwd, "localhost"))["role"] == "admin"


def test_previous_tool_pins_are_history_not_permission_to_execute():
    from ees.engine.api_binding import retired_binding_errors
    from ees.engine.definition import tool_connection_required

    for link in (
        {"shared_tool_id": "old"},
        {"tool_reference": {"tool_id": "old"}},
        {"execution": {"reference": "old"}},
        {"tool_contract_id": "old"},
    ):
        node = {"id": "job", "type": "j", "mode": "tool", **link}
        assert tool_connection_required(node)
        assert tool_connection_required({**node, "result_block": "change_request"})
        assert retired_binding_errors({"nodes": {"job": node}})
    assert not tool_connection_required(
        {"mode": "tool", "api_binding": {"operation_id": "operation", "version": 1}}
    )
    assert not tool_connection_required({"mode": "human"})


def test_exclusive_standalone_backup_and_session_boundary(tmp_path):
    from ees.__main__ import exclusive
    from ees.install import backup, verify_store

    source = tmp_path / "source"
    target = tmp_path / "copy"
    secret = secrets.token_urlsafe(32)
    install(source, ADMIN, secret)
    accounts = Accounts(source)
    token = accounts.login(ADMIN, secret, "local")
    before = verify_store(source)
    with exclusive(source):
        with pytest.raises(SetupError):
            with exclusive(source):
                pytest.fail("lock was not exclusive")
        with pytest.raises(SetupError):
            backup(source, source / "child")
        report = backup(source, target)
        with pytest.raises(SetupError):
            backup(source, target)
    assert report == {"tables_verified": len(before), "sessions": 0}
    assert verify_store(target) == before
    assert accounts.session(token)["email"] == ADMIN
    copy = Accounts(target)
    with pytest.raises(AccountError):
        copy.session(token)
    assert copy.session(copy.login(ADMIN, secret, "local"))["id"] == accounts.session(token)["id"]


def test_backup_does_not_accept_missing_audit_history(tmp_path, monkeypatch):
    from ees import install as installer

    source, target = tmp_path / "active", tmp_path / "backup"
    install(source, ADMIN, secrets.token_urlsafe(32))
    verify = installer.verify_store

    def simulate_omission(path):
        if path != source:
            with transaction(path / ACCOUNTS, write=True) as db:
                db.execute("DELETE FROM account_audit")
        return verify(path)

    monkeypatch.setattr(installer, "verify_store", simulate_omission)
    with pytest.raises(SetupError, match="계정·그룹"):
        installer.backup(source, target)
    assert not target.exists()
    with transaction(source / ACCOUNTS) as db:
        assert db.execute("SELECT COUNT(*) FROM account_audit").fetchone()[0] > 0
