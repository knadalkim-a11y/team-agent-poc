"""Bounded SQLite transactions. Only the installer may create database files."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path

ACCOUNTS = "accounts.sqlite3"
WORK = "ees-work.sqlite3"
MARKER = ".ees-standalone"
FORMAT = "ees-work-standalone:1"
WEB_ROOT = Path(__file__).resolve().parent.parent / "web"


class SetupError(Exception):
    """A configuration or installation error that is safe to show to an operator."""


def check_location(data: Path, web: Path = WEB_ROOT) -> None:
    if data.resolve().is_relative_to(web.resolve()):
        raise SetupError("데이터는 웹 파일과 분리된 폴더에 저장해 주세요.")


def check_directory(data: Path) -> None:
    check_location(data)
    marker = data / MARKER
    if not marker.is_file() or marker.is_symlink() or marker.read_text(encoding="ascii").strip() != FORMAT:
        raise SetupError("독립 앱 저장소가 아닙니다. 새 폴더에 init 또는 migrate를 먼저 실행해 주세요.")
    for name in (ACCOUNTS, WORK):
        file = data / name
        if not file.is_file() or file.is_symlink() or not file.stat().st_size:
            raise SetupError(f"{name} 파일을 찾을 수 없습니다. 백업을 확인해 주세요.")


@contextmanager
def transaction(path: Path, *, write: bool = False, create: bool = False, work: Path | None = None):
    """A missing file must not silently become an empty database at startup."""
    mode = "rwc" if create else "rw"
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=" + mode, uri=True, isolation_level=None, timeout=5)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA foreign_keys=ON")
        if work is not None:
            # An approval must commit the account, memberships and direct grants together.
            db.execute("ATTACH DATABASE ? AS work", (work.resolve().as_uri() + "?mode=rw",))
        if not write:
            db.execute("PRAGMA query_only=ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def tables(db: sqlite3.Connection) -> set[str]:
    return {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
