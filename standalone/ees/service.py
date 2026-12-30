"""The application owns account and work databases. There is no implicit administrator or demo seeding."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from .accounts import Accounts
from .engine.api_catalog import ApiCatalog
from .engine.authoring import WorkflowError, _value
from .engine.graph import workspace_graph
from .engine.operations import OperationsRuntime, init_operations
from .engine.workspace import WorkspaceMixin
from .models import Models
from .storage import WORK, SetupError, check_directory, tables, transaction

_REQUIRED = {
    "work_schema",
    "work_definitions",
    "work_runs",
    "work_versions",
    "work_settings",
    "work_factories",
    "work_access",
    "work_jobs",
    "work_attempts",
    "work_decisions",
    "work_review_revisions",
    "work_receipts",
    "work_audit",
    "work_ui",
    "work_chat_links",
    "system_groups",
    "work_api_services",
    "work_api_operations",
    "work_api_versions",
    "work_operations_schema",
    "work_operation_receipts",
    "work_operation_events",
    "work_job_claims",
    "work_external_requests",
    "work_request_intents",
    "work_scope_runs",
    "work_schedules",
    "work_schedule_slots",
    "work_tool_contracts",
}


def check_work(db: sqlite3.Connection):
    if not _REQUIRED <= tables(db):
        raise SetupError("필수 업무 테이블이 없습니다. 원본의 버전과 백업을 확인해 주세요.")
    for table, version in (("work_schema", 2), ("work_operations_schema", 1)):
        row = db.execute(f"SELECT version FROM {table} WHERE id=1").fetchone()
        if not row or row[0] != version:
            raise SetupError("지원하는 업무 저장 형식이 아닙니다. 버전을 확인해 주세요.")


def _prepare_workflow_deletions(db: sqlite3.Connection):
    # A deleted procedure keeps its identity, versions, criteria and historical
    # references. Existing installations need no rewrite of the definitions.
    db.execute("""CREATE TABLE IF NOT EXISTS work_deleted_workflows (
        workflow_id TEXT PRIMARY KEY NOT NULL REFERENCES work_definitions(id),
        deleted_at TEXT NOT NULL, deleted_by TEXT NOT NULL
    )""")


def initialize_work(data: Path, *, imported: bool):
    with transaction(data / WORK, create=not imported, write=True) as db:
        if imported:
            check_work(db)
        db.execute("""CREATE TABLE IF NOT EXISTS system_groups(system_id TEXT PRIMARY KEY, group_id TEXT NOT NULL,
                    active INTEGER NOT NULL, revision INTEGER NOT NULL)""")
        WorkspaceMixin()._init_workspace(db)
        _prepare_workflow_deletions(db)
        ApiCatalog.init(db)
        init_operations(db)
        check_work(db)


class Work(WorkspaceMixin):
    def __init__(self, data: Path):
        check_directory(data)
        self.database = data / WORK
        self.accounts = Accounts(data)
        self.accounts.check()
        self.user_lookup = self.accounts.lookup
        self.group_lookup = self.accounts.groups
        with self._db(write=True) as db:
            check_work(db)
            _prepare_workflow_deletions(db)
            ApiCatalog.prepare_operations(db)
            available = tables(db)
            self.has_archived_apis = "work_guide_archive_api_operations" in available
            self.has_archived_definitions = "work_guide_archive_definitions" in available
            self.has_tool_pins = "work_shared_tool_pins" in available
        self.api_catalog = ApiCatalog(self)
        self.operations = OperationsRuntime(self, Models())

    def _db(self, write=False):
        return transaction(self.database, write=write)

    async def _user(self, user):
        key = _value(user, "id")
        current = self.user_lookup(key) if isinstance(key, str) else None
        if (
            not current
            or current["id"] != key
            or not current["ready"]
            or _value(user, "revision", current["revision"]) != current["revision"]
        ):
            raise WorkflowError("unauthorized", "계정 정보가 바뀌었습니다. 다시 로그인해 주세요.")
        return current

    async def _groups_directory(self):
        return self.accounts.groups()

    async def graph(self, user, run_id=""):
        return await workspace_graph(self, user, run_id)

    def recover_interrupted(self):
        """Called only by the process holding the single-server lock. Never repeat an external request."""
        with self._db(write=True) as db:
            for row in db.execute("""SELECT c.attempt_id FROM work_job_claims c JOIN work_attempts a
                        ON a.id=c.attempt_id WHERE c.state='running' AND a.status='running'""").fetchall():
                self._work_finish_attempt(db, row[0], "unknown", {"error": {"code": "execution_interrupted"}})
                db.execute(
                    "UPDATE work_job_claims SET state='unknown', worker=NULL, lease=NULL WHERE attempt_id=?",
                    (row[0],),
                )
