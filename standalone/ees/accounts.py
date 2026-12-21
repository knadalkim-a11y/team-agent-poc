"""Local people, teams and revocable opaque sessions. No password or token enters a work record."""

from __future__ import annotations

import hashlib
import json
import re
import secrets
import time
from pathlib import Path
from threading import BoundedSemaphore
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .storage import ACCOUNTS, SetupError, tables, transaction

SESSION_SECONDS = 12 * 60 * 60
ATTEMPT_WINDOW = 15 * 60
ACTIVE_ROLES = {"admin", "user"}
_HASHER = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
_SLOTS = BoundedSemaphore(3)
_PUBLIC = "id,email,name,role,enabled,must_change,revision"
_SCHEMA = (
    """CREATE TABLE account(
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user','admin','pending')),
        enabled INTEGER NOT NULL, password_hash TEXT, must_change INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE team(id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE membership(team_id TEXT REFERENCES team, account_id TEXT REFERENCES account,
        PRIMARY KEY(team_id,account_id))""",
    """CREATE INDEX account_memberships ON membership(account_id)""",
    """CREATE TABLE login_session(token_hash TEXT PRIMARY KEY, account_id TEXT REFERENCES account,
        expires INTEGER NOT NULL)""",
    """CREATE INDEX account_sessions ON login_session(account_id)""",
    """CREATE TABLE login_attempt(key TEXT NOT NULL, at INTEGER NOT NULL)""",
    """CREATE INDEX attempt_limit ON login_attempt(key, at)""",
    """CREATE TABLE account_audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL,
        action TEXT NOT NULL, target TEXT NOT NULL, details TEXT NOT NULL)""",
)


class AccountError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        self.code, self.message, self.status = code, message, status
        super().__init__(message)


def email_address(email: str) -> str:
    address = email.strip().casefold()
    if len(address) > 254 or not re.fullmatch(r"[^@\s\x00-\x1f]+@[^@\s\x00-\x1f]+", address):
        raise AccountError("email_invalid", "이메일 주소를 확인해 주세요.")
    return address


def display_name(name: str) -> str:
    if not name.strip() or len(name) > 120 or any(ord(c) < 32 for c in name):
        raise AccountError("name_invalid", "이름은 1~120자로 입력해 주세요.")
    return name.strip()


def validate_password(password: str) -> None:
    if not password.strip():
        raise AccountError("password_invalid", "비밀번호를 입력해 주세요. 공백만 사용할 수는 없습니다.")


def make_hash(password: str) -> str:
    validate_password(password)
    with _SLOTS:
        return _HASHER.hash(password)


def _verify(encoded: str, password: str) -> bool:
    try:
        with _SLOTS:
            return _HASHER.verify(encoded, password)
    except (InvalidHashError, VerificationError):
        return False


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def csrf(token: str) -> str:
    return _digest("ees-csrf:" + token)


def _public(row) -> dict:
    return {key: bool(row[key]) if key in {"enabled", "must_change"} else row[key] for key in _PUBLIC.split(",")}


def _revision(row, expected: int) -> None:
    if row is None or row["revision"] != expected:
        raise AccountError(
            "revision_conflict", "저장된 정보가 변경되었습니다. 새로고침 후 다시 확인해 주세요.", 409
        )


def _audit(db, actor, action, target, **info):
    db.execute(
        "INSERT INTO account_audit(at,actor,action,target,details) VALUES(?,?,?,?,?)",
        (int(time.time()), actor, action, target, json.dumps(info, ensure_ascii=False)),
    )


def _new_session(db, key: str, now: int) -> str:
    token = secrets.token_urlsafe(36)
    db.execute("DELETE FROM login_session WHERE expires <= ?", (now,))
    db.execute("INSERT INTO login_session VALUES(?,?,?)", (_digest(token), key, now + SESSION_SECONDS))
    return token


def _enforce_limit(db, keys: dict[str, int], now: int):
    db.execute("DELETE FROM login_attempt WHERE at <= ?", (now - ATTEMPT_WINDOW,))
    for key, limit in keys.items():
        if db.execute("SELECT count(*) FROM login_attempt WHERE key=?", (key,)).fetchone()[0] >= limit:
            raise AccountError("slow_down", "요청이 많습니다. 15분 후 다시 시도해 주세요.", 429)
    db.executemany("INSERT INTO login_attempt VALUES(?,?)", [(key, now) for key in keys])


def _application(db, email):
    # Older stores have no requests table. Do not change a store to read or verify it.
    if "signup_request" not in tables(db):
        return None
    return db.execute("SELECT * FROM signup_request WHERE email=?", (email,)).fetchone()


def _check_admin(db, actor):
    row = db.execute("SELECT * FROM account WHERE id=?", (actor,)).fetchone()
    if not row or row["role"] != "admin" or not row["enabled"] or row["must_change"] or not row["password_hash"]:
        raise AccountError("admin_required", "관리자 권한이 필요합니다.", 403)


class Accounts:
    def __init__(self, data: Path):
        self.path = data / ACCOUNTS
        self._dummy = make_hash(secrets.token_urlsafe(24))

    def initialize(self, users, teams, members, admin_id: str, password: str):
        """Only an installer in a private, unpublished directory calls this method."""
        encoded = make_hash(password)
        with transaction(self.path, write=True, create=True) as db:
            for command in _SCHEMA:
                db.execute(command)
            for user in users:
                selected = admin_id == user["id"]
                db.execute(
                    "INSERT INTO account VALUES(?,?,?,?,?,?,?,1)",
                    (
                        user["id"],
                        email_address(user["email"]),
                        user["name"],
                        user["role"],
                        int(user["enabled"]),
                        encoded if selected else None,
                        0 if selected else 1,
                    ),
                )
            db.executemany("INSERT INTO team(id,name) VALUES(?,?)", teams)
            db.executemany("INSERT INTO membership VALUES(?,?)", members)
            _check_admin(db, admin_id)
            _audit(db, admin_id, "initialize", admin_id, accounts=len(users), teams=len(teams))
            db.execute("PRAGMA user_version=1")

    def check(self):
        with transaction(self.path) as db:
            names = {"account", "team", "membership", "login_session", "login_attempt", "account_audit"}
            if db.execute("PRAGMA user_version").fetchone()[0] != 1 or not names <= tables(db):
                raise SetupError("계정 저장소의 형식 또는 버전을 확인해 주세요.")

    def login(self, email: str, password: str, address: str) -> str:
        address = _digest("client:" + address)
        address_mail = email_address(email)
        user_key = _digest("login:" + address_mail)
        now = int(time.time())
        with transaction(self.path, write=True) as db:
            _enforce_limit(db, {user_key: 8, address: 100}, now)
            user = db.execute("SELECT * FROM account WHERE email=?", (address_mail,)).fetchone()
            pending = None if user else _application(db, address_mail)
        allowed = user and user["enabled"] and user["role"] in ACTIVE_ROLES and user["password_hash"]
        encoded = pending["password_hash"] if pending else allowed or self._dummy
        verified = _verify(encoded, password)
        if pending and verified:
            raise AccountError("signup_pending", "가입 승인 대기 중입니다. 승인 후 다시 로그인해 주세요.", 403)
        if not verified or not allowed:
            raise AccountError("invalid_login", "이메일과 비밀번호를 확인해 주세요.", 401)
        with transaction(self.path, write=True) as db:
            _revision(
                db.execute("SELECT revision FROM account WHERE id=?", (user["id"],)).fetchone(), user["revision"]
            )
            db.execute("DELETE FROM login_attempt WHERE key=?", (user_key,))
            db.execute(
                "DELETE FROM login_attempt WHERE rowid=(SELECT min(rowid) FROM login_attempt WHERE key=?)",
                (address,),
            )
            return _new_session(db, user["id"], now)

    def session(self, token: str) -> dict:
        if token and len(token) <= 128:
            with transaction(self.path) as db:
                row = db.execute(
                    """SELECT a.* FROM account a JOIN login_session s ON s.account_id=a.id
                     WHERE s.token_hash=? AND s.expires>? AND a.enabled=1 AND a.role IN ('user','admin')""",
                    (_digest(token), int(time.time())),
                ).fetchone()
                if row:
                    return _public(row)
        raise AccountError("session_expired", "로그인이 만료되었습니다. 다시 로그인해 주세요.", 401)

    def logout(self, token: str):
        with transaction(self.path, write=True) as db:
            db.execute("DELETE FROM login_session WHERE token_hash=?", (_digest(token),))

    def change_password(self, token: str, current: str, password: str) -> str:
        user = self.session(token)
        key = _digest("change:" + user["id"])
        now = int(time.time())
        with transaction(self.path, write=True) as db:
            _enforce_limit(db, {key: 8}, now)
            encoded = db.execute("SELECT password_hash FROM account WHERE id=?", (user["id"],)).fetchone()[0]
        if not _verify(encoded, current):
            raise AccountError("incorrect_password", "현재 비밀번호를 확인해 주세요.")
        if secrets.compare_digest(current.encode(), password.encode()):
            raise AccountError("same_password", "현재와 다른 비밀번호를 입력해 주세요.")
        encoded = make_hash(password)
        with transaction(self.path, write=True) as db:
            row = db.execute(
                """SELECT a.revision FROM account a JOIN login_session s ON a.id=s.account_id
                                 WHERE s.token_hash=? AND s.expires>?""",
                (_digest(token), int(time.time())),
            ).fetchone()
            _revision(row, user["revision"])
            db.execute(
                "UPDATE account SET password_hash=?, must_change=0, revision=revision+1 WHERE id=?",
                (encoded, user["id"]),
            )
            db.execute("DELETE FROM login_attempt WHERE key=?", (key,))
            db.execute("DELETE FROM login_session WHERE account_id=?", (user["id"],))
            _audit(db, user["id"], "change_password", user["id"])
            return _new_session(db, user["id"], now)

    def lookup(self, key: str):
        with transaction(self.path) as db:
            row = db.execute(
                """SELECT id,role,name,revision,(password_hash IS NOT NULL AND NOT must_change) AS ready FROM account
                                 WHERE id=? AND enabled AND role IN ('admin','user')""",
                (key,),
            ).fetchone()
            return dict(row) if row else None

    def groups(self, account_id: str | None = None) -> list[dict]:
        with transaction(self.path) as db:
            if account_id is None:
                rows = db.execute("SELECT id,name FROM team ORDER BY name,id")
            else:
                rows = db.execute(
                    """SELECT t.id,t.name FROM team t JOIN membership m ON m.team_id=t.id
                                     WHERE m.account_id=? ORDER BY t.name,t.id""",
                    (account_id,),
                )
            return [dict(row) for row in rows]

    def directory(self, actor: str) -> dict:
        with transaction(self.path) as db:
            _check_admin(db, actor)
            users = [
                {**_public(row), "provisioned": bool(row["provisioned"])}
                for row in db.execute(
                    f"SELECT {_PUBLIC}, password_hash IS NOT NULL AS provisioned FROM account ORDER BY name,email"
                )
            ]
            teams = {
                row["id"]: {**dict(row), "members": []}
                for row in db.execute("SELECT * FROM team ORDER BY name,id")
            }
            for member in db.execute("SELECT * FROM membership ORDER BY account_id"):
                teams[member["team_id"]]["members"].append(member["account_id"])
            requests = []
            if "signup_request" in tables(db):
                requests = [
                    {**dict(row), "systems": json.loads(row["systems"])}
                    for row in db.execute(
                        "SELECT id,name,email,systems,submitted_at FROM signup_request ORDER BY submitted_at,id"
                    )
                ]
            return {"users": users, "groups": list(teams.values()), "requests": requests}

    def save_user(
        self,
        actor: str,
        *,
        id: str,
        name: str,
        email: str,
        role: str,
        enabled: bool,
        expected_revision: int,
        reset: bool = False,
    ) -> dict:
        email, name = email_address(email), display_name(name)
        if role not in ACTIVE_ROLES or (id and id == actor):
            raise AccountError("role_invalid", "다른 구성원의 역할을 선택해 주세요.")
        temporary = secrets.token_urlsafe(18) if enabled and (not id or reset) else None
        encoded = make_hash(temporary) if temporary else None
        key = id or str(uuid4())
        with transaction(self.path, write=True) as db:
            _check_admin(db, actor)
            if not id and _application(db, email):
                raise AccountError("signup_pending", "가입 승인에서 이 이메일의 신청을 먼저 처리해 주세요.", 409)
            if db.execute("SELECT id FROM account WHERE email=? AND id<>?", (email, key)).fetchone():
                raise AccountError("email_in_use", "이미 등록된 이메일 주소입니다.", 409)
            if id:
                user = db.execute("SELECT * FROM account WHERE id=?", (id,)).fetchone()
                _revision(user, expected_revision)
                if email != user["email"]:
                    raise AccountError("identity_fixed", "등록한 계정의 이메일은 변경할 수 없습니다.")
                if enabled and not encoded and not user["password_hash"]:
                    raise AccountError(
                        "provisioning_required", "로그인할 수 있도록 임시 비밀번호를 발급해 주세요."
                    )
                db.execute(
                    """UPDATE account SET name=?,role=?,enabled=?,password_hash=?,must_change=?,
                             revision=revision+1 WHERE id=?""",
                    (
                        name,
                        role,
                        int(enabled),
                        (encoded or user["password_hash"]) if enabled else None,
                        int(bool(temporary) or user["must_change"] or not enabled),
                        key,
                    ),
                )
                db.execute("DELETE FROM login_session WHERE account_id=?", (key,))
            else:
                if expected_revision or not enabled:
                    raise AccountError("user_invalid", "신규 계정의 상태를 확인해 주세요.")
                db.execute("INSERT INTO account VALUES(?,?,?,?,1,?,1,1)", (key, email, name, role, encoded))
            if temporary:
                db.execute(
                    "DELETE FROM login_attempt WHERE key IN (?,?)",
                    (_digest("login:" + email), _digest("change:" + key)),
                )
            _audit(
                db,
                actor,
                "update_user" if id else "create_user",
                key,
                role=role,
                enabled=enabled,
                issued=bool(temporary),
            )
        return {"id": key, "temporary_password": temporary}

    def save_group(self, actor: str, *, id: str, name: str, members: list[str], expected_revision: int):
        name = display_name(name)
        key = id or str(uuid4())
        with transaction(self.path, write=True) as db:
            _check_admin(db, actor)
            if not set(members) <= {row[0] for row in db.execute("SELECT id FROM account")}:
                raise AccountError("member_not_found", "선택한 구성원을 찾을 수 없습니다.")
            if db.execute("SELECT id FROM team WHERE name=? AND id<>?", (name, key)).fetchone():
                raise AccountError("group_exists", "이름이 같은 그룹이 있습니다.", 409)
            if id:
                _revision(db.execute("SELECT * FROM team WHERE id=?", (key,)).fetchone(), expected_revision)
                db.execute("UPDATE team SET name=?, revision=revision+1 WHERE id=?", (name, key))
                db.execute("DELETE FROM membership WHERE team_id=?", (key,))
            elif expected_revision:
                raise AccountError("group_invalid", "그룹 정보를 확인해 주세요.")
            else:
                db.execute("INSERT INTO team VALUES(?,?,1)", (key, name))
            db.executemany("INSERT INTO membership VALUES(?,?)", [(key, member) for member in set(members)])
            _audit(db, actor, "update_group" if id else "create_group", key, members=sorted(set(members)))
        return {"id": key}

    def recover(self, email: str, password: str):
        """Operator recovery cannot change role, reactivate a disabled user or create a new administrator."""
        email = email_address(email)
        encoded = make_hash(password)
        with transaction(self.path, write=True) as db:
            row = db.execute(
                "SELECT id FROM account WHERE email=? AND enabled AND role='admin'", (email,)
            ).fetchone()
            if row is None:
                raise SetupError("활성 관리자 계정의 이메일을 확인해 주세요.")
            key = row["id"]
            db.execute(
                "UPDATE account SET password_hash=?, must_change=0, revision=revision+1 WHERE id=?",
                (encoded, key),
            )
            db.execute("DELETE FROM login_session WHERE account_id=?", (key,))
            db.execute(
                "DELETE FROM login_attempt WHERE key IN (?,?)",
                (_digest("login:" + email), _digest("change:" + key)),
            )
            _audit(db, "operator", "recover_admin", key)
