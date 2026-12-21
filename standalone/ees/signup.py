"""Self-service requests stay separate from accounts and can never start a session."""

from __future__ import annotations

import json
import time
from uuid import uuid4

from .accounts import (
    AccountError,
    _audit,
    _check_admin,
    _digest,
    _enforce_limit,
    display_name,
    email_address,
    make_hash,
    validate_password,
)
from .engine.authoring import _hash, _now
from .engine.definition import SYSTEMS
from .engine.workspace import ROLES
from .storage import tables, transaction

AVAILABLE = (*SYSTEMS, "COMMON")
_QUEUE = """CREATE TABLE IF NOT EXISTS signup_request(
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    password_hash TEXT NOT NULL, systems TEXT NOT NULL, submitted_at INTEGER NOT NULL)"""


def submit(accounts, *, name: str, email: str, password: str, systems: list[str], address: str):
    name, email = display_name(name), email_address(email)
    validate_password(password)
    if not systems or not set(systems).issubset(AVAILABLE) or len(set(systems)) != len(systems):
        raise AccountError("systems_invalid", "담당 시스템을 선택해 주세요.")
    now = int(time.time())
    with transaction(accounts.path, write=True) as db:
        _enforce_limit(db, {_digest("apply:" + email): 5, _digest("signup-ip:" + address): 100}, now)
    # Do this outside the write lock, also for duplicates. Do not reveal or replace a
    # previous request, a disabled login, an imported identity or an existing account.
    encoded = make_hash(password)
    with transaction(accounts.path, write=True) as db:
        db.execute(_QUEUE)
        if db.execute("SELECT 1 FROM account WHERE email=?", (email,)).fetchone():
            return
        db.execute(
            """INSERT INTO signup_request(id,email,name,password_hash,systems,submitted_at)
               VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING""",
            (str(uuid4()), email, name, encoded, json.dumps(systems), now),
        )


def group_options(teams, access, mappings):
    """These are the effective assignments an admin must see before adding a member."""
    scopes = {}
    for row in access:
        if row["principal_kind"] == "group" and row["active"]:
            # Match _work_authorize_scope: any work role gives read access,
            # and a manager can also perform tasks in the assigned scope.
            roles = set(row["roles"]) & set(ROLES)
            if not roles:
                continue
            roles.add("viewer")
            if "manager" in roles:
                roles.add("participant")
            scopes.setdefault(row["principal_id"], []).append(
                {
                    "system_id": row["system_id"],
                    "factory_id": row["factory_id"],
                    "roles": [key for key in ROLES if key in roles],
                }
            )
    for row in mappings:
        scopes.setdefault(row["group_id"], []).append(
            {"system_id": row["system_id"], "factory_id": "*", "roles": ["viewer", "participant", "manager"]}
        )
    result = []
    for team in teams:
        key = team["id"]
        if grants := scopes.get(key):
            grants.sort(key=lambda g: (g["system_id"], g["factory_id"], g["roles"]))
            result.append(
                {
                    "id": key,
                    "name": team["name"],
                    "grants": grants,
                    "version": _hash([key, team["revision"], grants]),
                }
            )
    return result


def _join_groups(db, selected, user_id, systems):
    covered = set()
    if not selected:
        return covered
    # Look up the grants again under both write locks. Never rely on a browser
    # description of a group, or silently include another system's permissions.
    options = group_options(
        db.execute("SELECT id,name,revision FROM team"),
        (
            {**dict(row), "roles": json.loads(row["roles"])}
            for row in db.execute("SELECT * FROM work.work_access WHERE principal_kind='group' AND active=1")
        ),
        db.execute("SELECT * FROM work.system_groups WHERE active=1"),
    )
    by_id = {option["id"]: option for option in options}
    if len({item["id"] for item in selected}) != len(selected):
        raise AccountError("group_invalid", "그룹이 중복되었습니다.")
    for item in selected:
        group = by_id.get(item["id"])
        if not group or group["version"] != item["version"]:
            raise AccountError("group_changed", "그룹 권한이 바뀌었습니다. 목록을 새로고침해 주세요.", 409)
        if any(scope["system_id"] not in systems for scope in group["grants"]):
            raise AccountError("group_scope", "신청하지 않은 시스템의 권한이 포함된 그룹입니다.")
        covered.update(scope["system_id"] for scope in group["grants"])
        db.execute("INSERT INTO membership(team_id,account_id) VALUES(?,?)", (item["id"], user_id))
        db.execute("UPDATE team SET revision=revision+1 WHERE id=?", (item["id"],))
    return covered


def _grant(work, db, actor, user_id, grants, systems):
    seen = set()
    for grant in grants:
        system = grant["system_id"]
        if system not in systems or system in seen:
            raise AccountError("grant_invalid", "신청 시스템별로 권한을 한 번씩 지정해 주세요.")
        seen.add(system)
        roles = grant["roles"]
        if not set(roles).issubset({"viewer", "participant", "manager"}) or len(roles) != len(set(roles)):
            raise AccountError("grant_invalid", "조회, 수행, 절차 관리 중에서 역할을 지정해 주세요.")
        if "manager" in roles and grant["factory_id"] != "*":
            raise AccountError("grant_invalid", "절차 관리는 전체 공장에서만 부여할 수 있습니다.")
        # Use the same factory and role checks as the regular access editor.
        command = {
            **grant,
            "action": "save_access",
            "expected_revision": 0,
            "principal_kind": "user",
            "principal_id": user_id,
        }
        result = work._workspace_mutation(db, actor, {"is_admin": True}, set(), command, [])
        db.execute(
            """INSERT INTO work.work_audit(actor_id,action,target,before_revision,after_revision,
               request_id,payload_hash,created_at) VALUES(?,?,?,0,1,?,?,?)""",
            (actor["id"], "save_access", result["access_id"], str(uuid4()), _hash(command), _now()),
        )


def review(work, actor, *, id: str, decision: str, groups: list[dict], grants: list[dict]):
    """Resolve the immutable request once. A failed grant must leave it pending."""
    approve = decision == "approve"
    if decision not in ("approve", "reject") or approve != bool(groups or grants):
        raise AccountError("decision_invalid", "승인할 때 권한 그룹이나 시스템별 업무 권한을 지정해 주세요.")
    with transaction(work.accounts.path, write=True, work=work.database if approve else None) as db:
        _check_admin(db, actor["id"])
        row = None
        if "signup_request" in tables(db):
            row = db.execute("SELECT * FROM signup_request WHERE id=?", (id,)).fetchone()
        if not row:
            raise AccountError("signup_resolved", "이미 처리된 신청입니다. 목록을 새로고침해 주세요.", 409)
        db.execute("DELETE FROM signup_request WHERE id=?", (id,))
        if not approve:
            _audit(db, actor["id"], "reject_signup", id)
            return {"ok": True}
        if db.execute("SELECT 1 FROM account WHERE email=?", (row["email"],)).fetchone():
            raise AccountError("email_in_use", "이미 등록된 이메일입니다. 신청을 반려해 주세요.", 409)
        user_id = str(uuid4())
        db.execute(
            """INSERT INTO account(id,email,name,role,enabled,password_hash,must_change,revision)
               VALUES(?,?,?,'user',1,?,0,1)""",
            (user_id, row["email"], row["name"], row["password_hash"]),
        )
        systems = set(json.loads(row["systems"]))
        covered = _join_groups(db, groups, user_id, systems)
        _grant(work, db, actor, user_id, grants, systems - covered)
        db.execute("DELETE FROM login_attempt WHERE key=?", (_digest("login:" + row["email"]),))
        _audit(
            db,
            actor["id"],
            "approve_signup",
            user_id,
            request=id,
            groups=[g["id"] for g in groups],
            grants=grants,
        )
        return {"ok": True, "id": user_id}
