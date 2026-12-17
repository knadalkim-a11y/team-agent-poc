"""Provision only into new locations. Source files are opened read-only, including by SQLite."""

from __future__ import annotations

import hashlib
import os
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from .accounts import Accounts, display_name, email_address
from .service import check_work, initialize_work
from .storage import (
    ACCOUNTS,
    FORMAT,
    MARKER,
    WORK,
    SetupError,
    check_directory,
    check_location,
    tables,
    transaction,
)


def _backup_digest(path: Path) -> bytes:
    if not path.is_file() or path.is_symlink():
        raise SetupError("정상적인 SQLite 백업 파일을 지정해 주세요.")
    for extension in ("-journal", "-wal", "-shm"):
        if Path(str(path) + extension).exists():
            raise SetupError(
                "사용 중이거나 미반영 내용이 있는 DB입니다. SQLite 백업 기능으로 만든 사본을 사용해 주세요."
            )
    with path.open("rb") as source:
        if source.read(16) != b"SQLite format 3\x00":
            raise SetupError("SQLite 백업 형식을 확인해 주세요.")
        source.seek(0)
        return hashlib.file_digest(source, "sha256").digest()


def _integrity(db):
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SetupError("저장소 무결성 검사가 실패했습니다. 다른 백업을 확인해 주세요.")


def _directory(path: Path, admin_email: str) -> tuple:
    # Read four allowlisted projections only. Do not copy the account database to the target.
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if not {"user", "auth", "group", "group_member"} <= tables(db):
            raise SetupError("계정 백업에 사용자 또는 그룹 테이블이 없습니다.")
        _integrity(db)
        users, admin_id = [], None
        for row in db.execute("""SELECT u.id, u.email, u.name, u.role, a.active FROM "user" u
                                   LEFT JOIN auth a ON a.id=u.id ORDER BY u.id"""):
            if (
                not isinstance(row["id"], str)
                or not row["id"]
                or row["role"] not in {"admin", "user", "pending"}
                or not isinstance(row["email"], str)
                or not isinstance(row["name"], str)
            ):
                raise SetupError("이관할 계정의 ID, 역할, 이메일과 이름을 확인해 주세요.")
            email = email_address(row["email"])
            enabled = row["active"] == 1 and row["role"] != "pending"
            if email == admin_email and row["role"] == "admin" and enabled:
                admin_id = row["id"]
            users.append(dict(id=row["id"], name=row["name"], email=email, role=row["role"], enabled=enabled))
        if not admin_id:
            raise SetupError("이관 전 백업에서 사용 중인 관리자 계정의 이메일이 필요합니다.")
        teams = [tuple(row) for row in db.execute('SELECT id,name FROM "group"')]
        members = [tuple(row) for row in db.execute("SELECT DISTINCT group_id,user_id FROM group_member")]
    return users, teams, members, admin_id


def inventory(db) -> dict[str, tuple[int, str]]:
    """Per-table row comparison includes receipts, snapshots, versions and archived material."""
    _integrity(db)
    check_work(db)
    return _fingerprints(db, tables(db))


def _directory_fingerprints(data: Path) -> dict[str, tuple[int, str]]:
    # Compare identity, authorization and audit records even when deleting
    # transient sessions in a backup would leave a structurally valid database.
    with transaction(data / ACCOUNTS) as db:
        return _fingerprints(db, tables(db) - {"login_session", "login_attempt"})


def _fingerprints(db, names: set[str]) -> dict[str, tuple[int, str]]:
    result = {}
    for table in sorted(names):
        if table.startswith("sqlite_"):
            continue
        key = '"' + table.replace('"', '""') + '"'
        digest, count = hashlib.sha256(), 0
        for row in db.execute(f"SELECT * FROM {key}"):
            digest.update(repr(tuple(row)).encode("utf-8"))
            digest.update(b"\n")
            count += 1
        result[table] = count, digest.hexdigest()
    return result


def install(
    data: Path,
    email: str,
    password: str,
    *,
    name: str = "관리자",
    work: Path | None = None,
    accounts: Path | None = None,
) -> dict:
    check_location(data)
    if os.path.lexists(data):
        raise SetupError("이미 있는 경로에는 설치할 수 없습니다. 새 폴더 이름을 지정해 주세요.")
    if bool(work) != bool(accounts):
        raise SetupError("업무와 계정 백업을 함께 지정해야 합니다.")
    email = email_address(email)
    before = {}
    if work and accounts:
        if work.samefile(accounts):
            raise SetupError("업무 DB와 계정 DB를 각각 지정해 주세요.")
        before = {source: _backup_digest(source) for source in (work, accounts)}
        users, teams, members, admin_id = _directory(accounts, email)
    else:
        admin_id = str(uuid4())
        users = [dict(id=admin_id, email=email, name=display_name(name), role="admin", enabled=True)]
        teams, members = [], []

    data.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".ees-install-", dir=data.parent) as temporary:
        target = Path(temporary) / "new"
        target.mkdir(mode=0o700)
        if work:
            shutil.copyfile(work, target / WORK)
            if _backup_digest(target / WORK) != before[work]:
                raise SetupError("업무 백업을 복사하는 중 내용이 변경되었습니다.")
            with transaction(target / WORK) as db:
                baseline = inventory(db)
        Accounts(target).initialize(users, teams, members, admin_id, password)
        initialize_work(target, imported=bool(work))
        with transaction(target / WORK) as db:
            result = inventory(db)
            if work and any(result.get(key) != value for key, value in baseline.items()):
                raise SetupError("이관 전후의 업무 기록이 달라 설치를 중단했습니다.")
            flags = {
                "paused_schedules": db.execute("SELECT COUNT(*) FROM work_schedules WHERE enabled=1").fetchone()[
                    0
                ],
                "in_flight": db.execute("SELECT COUNT(*) FROM work_attempts WHERE status='running'").fetchone()[
                    0
                ],
            }
        if any(_backup_digest(path) != sha for path, sha in before.items()):
            raise SetupError("이관 중 백업 파일이 변경되었습니다.")
        (target / MARKER).write_text(FORMAT + "\n", encoding="ascii")
        for file in target.iterdir():
            file.chmod(0o600)
        if os.path.lexists(data):
            raise SetupError("설치할 폴더가 이미 존재합니다.")
        target.rename(data)
    counts = {
        key.removeprefix("work_"): result[key][0]
        for key in (
            "work_definitions",
            "work_versions",
            "work_runs",
            "work_attempts",
            "work_api_operations",
            "work_access",
        )
    }
    return {
        "tables_verified": len(result),
        **counts,
        "users": len(users),
        "groups": len(teams),
        "memberships": len(members),
        **flags,
    }


def verify_store(data: Path) -> dict[str, tuple[int, str]]:
    check_directory(data)
    Accounts(data).check()
    with transaction(data / ACCOUNTS) as db:
        _integrity(db)
        if db.execute("PRAGMA foreign_key_check").fetchone():
            raise SetupError("계정 및 그룹 연결을 확인해 주세요.")
        if not db.execute(
            "SELECT 1 FROM account WHERE role='admin' AND enabled=1 AND password_hash IS NOT NULL"
        ).fetchone():
            raise SetupError("로그인할 수 있는 관리자 계정을 확인해 주세요.")
    with transaction(data / WORK) as db:
        return inventory(db)


def backup(data: Path, destination: Path) -> dict:
    """Called under the exclusive CLI lock. A restored backup requires fresh logins."""
    check_location(destination)
    if destination.resolve().is_relative_to(data.resolve()) or os.path.lexists(destination):
        raise SetupError("현재 저장소 밖에 새 백업 경로를 지정해 주세요.")
    before = verify_store(data)
    directory = _directory_fingerprints(data)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent, prefix=".ees-backup-") as staging:
        target = Path(staging) / "ready"
        target.mkdir(mode=0o700)
        for name in (ACCOUNTS, WORK):
            with transaction(data / name) as source, closing(sqlite3.connect(target / name)) as copy:
                source.backup(copy)
        with transaction(target / ACCOUNTS, write=True) as db:
            db.execute("DELETE FROM login_session")
            db.execute("DELETE FROM login_attempt")
        (target / MARKER).write_text(FORMAT + "\n", encoding="ascii")
        for path in target.iterdir():
            path.chmod(0o600)
        if before != verify_store(target):
            raise SetupError("백업과 원본 업무 기록의 내용이 다릅니다.")
        if directory != _directory_fingerprints(target):
            raise SetupError("백업과 원본 계정·그룹 기록의 내용이 다릅니다.")
        if os.path.lexists(destination):
            raise SetupError("이미 존재하는 폴더입니다.")
        target.rename(destination)
    return {"tables_verified": len(before), "sessions": 0}
