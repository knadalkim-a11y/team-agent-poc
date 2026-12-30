"""Transactional workflow definitions, snapshots, trials and human decisions."""

import hashlib
import hmac
import json
import logging
import re
import sqlite3
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from . import attachments, reviews, routing, run_commands, views, workflow_commands
from .api_binding import binding_errors, retired_binding_errors
from .authoring import WorkflowError, _fail, _hash, _now, _resolve, _revision, _value
from .definition import (
    ROLES,
    SYSTEMS,
    _closed,
    _draft_hash,
    _dump,
    _id,
    _is_try,
    _public,
    tool_connection_required,
)
from .validation import (
    _factory_condition_results,
    _options_query_valid,
    _order_edges,
    definition_check,
    input_errors,
    prerequisite_jobs,
    settings_errors,
)
from .workflow_commands import _copy_definition_nodes as _copy_definition_nodes

# A try ('시험해 보기', mock 21) is a work_runs row with mode='try' that belongs to
# the browser window holding this random key. Only its SHA-256 is stored.
TRY_WINDOW = re.compile(r"[!-~]{16,256}")
TRY_IDLE_SECONDS = 24 * 3600
# try_open sweeps a few idle tries inside its own transaction; the background
# loop sweeps more (operations TRY_SWEEP_LIMIT).
TRY_SWEEP_OPEN_LIMIT = 5
# Ids per receipt-deleting statement, well under SQLite's parameter and expression depth limits.
TRY_RECEIPT_CHUNK = 100


def _run_not_found():
    _fail("run_not_found", "접근할 수 있는 진행 건이 없습니다.")


def _try_window_hash(body):
    key = body.get("try_window") if isinstance(body, dict) else None
    return hashlib.sha256(key.encode()).hexdigest() if isinstance(key, str) and TRY_WINDOW.fullmatch(key) else ""


class WorkspaceMixin:
    def _work_input_errors(
        self, db, definition, fields, values, complete=True, options_snapshot=None, run_id=None
    ):
        errors = input_errors(fields, values, complete, options_snapshot)
        for field in fields:
            k = field["id"]
            if (
                field["type"] == "files"
                and k in values
                and not attachments.verified(db, run_id, field, values[k])
            ):
                errors.append(f"{field.get('label', k)} · 이 회차에 첨부한 파일만 사용할 수 있습니다.")
        return errors

    def _init_workspace(self, db):
        # Called inside the service initialization transaction. A partial schema
        # cannot silently reset to an empty database.
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_schema (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL)"
        )
        marker = db.execute("SELECT version FROM work_schema WHERE id=1").fetchone()
        if marker and marker["version"] not in (1, 2):
            _fail("workspace_upgrade_required", "업무 저장소 버전을 확인해 주세요.")
        definitions = {
            "work_definitions": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, draft TEXT NOT NULL, revision INTEGER NOT NULL, published_version INTEGER, validation TEXT, created_by TEXT NOT NULL, updated_at TEXT NOT NULL",
            "work_versions": "workflow_id TEXT NOT NULL, version INTEGER NOT NULL, definition TEXT NOT NULL, hash TEXT NOT NULL, publisher TEXT NOT NULL, published_at TEXT NOT NULL, PRIMARY KEY(workflow_id,version)",
            "work_factories": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, name TEXT NOT NULL, attributes TEXT NOT NULL, revision INTEGER NOT NULL",
            "work_access": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, factory_id TEXT NOT NULL, principal_kind TEXT NOT NULL, principal_id TEXT NOT NULL, roles TEXT NOT NULL, active INTEGER NOT NULL, revision INTEGER NOT NULL",
            "work_settings": "workflow_id TEXT NOT NULL, factory_id TEXT NOT NULL, values_json TEXT NOT NULL, revision INTEGER NOT NULL, updated_by TEXT NOT NULL, PRIMARY KEY(workflow_id,factory_id)",
            "work_runs": "id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, version INTEGER NOT NULL, system_id TEXT NOT NULL, factory_id TEXT NOT NULL, owner TEXT NOT NULL, sharing TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL, inputs TEXT NOT NULL, snapshot TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, closed_at TEXT",
            "work_jobs": "run_id TEXT NOT NULL, job_id TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL, current_attempt TEXT, claim_actor TEXT, reason TEXT NOT NULL DEFAULT '', PRIMARY KEY(run_id,job_id)",
            "work_attempts": "id TEXT PRIMARY KEY, run_id TEXT NOT NULL, job_id TEXT NOT NULL, number INTEGER NOT NULL, actor_id TEXT NOT NULL, inputs TEXT NOT NULL, snapshot TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created_at TEXT NOT NULL, finished_at TEXT, UNIQUE(run_id,job_id,number)",
            "work_decisions": "id TEXT PRIMARY KEY, run_id TEXT NOT NULL, job_id TEXT NOT NULL, item_id TEXT NOT NULL, attempt_id TEXT NOT NULL, result_revision INTEGER NOT NULL, verdict TEXT NOT NULL, note TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(run_id,job_id,item_id,attempt_id,result_revision)",
            "work_receipts": "actor_id TEXT NOT NULL, request_id TEXT NOT NULL, payload_hash TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(actor_id,request_id)",
            "work_audit": "id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, before_revision INTEGER, after_revision INTEGER, request_id TEXT NOT NULL, payload_hash TEXT NOT NULL, created_at TEXT NOT NULL",
            "work_ui": "actor_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL",
            "work_chat_links": "actor_id TEXT NOT NULL, chat_id TEXT NOT NULL, run_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(actor_id,chat_id,run_id)",
        }
        if marker:
            present = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not set(definitions) <= present:
                _fail("workspace_corrupt", "업무 저장소 일부가 없습니다. 백업과 복구 상태를 확인해 주세요.")
            if marker["version"] == 2 and "work_review_revisions" not in present:
                _fail("workspace_corrupt", "검토 본문 이력이 없습니다. 백업과 복구 상태를 확인해 주세요.")
        for name, columns in definitions.items():
            db.execute(f"CREATE TABLE IF NOT EXISTS {name} ({columns})")
        # A reviewed draft is editable evidence, never an overwrite of the AI
        # result. The surrounding initialization transaction upgrades v1 in place.
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_review_revisions (attempt_id TEXT NOT NULL, revision INTEGER NOT NULL, text TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL, decision_id TEXT, PRIMARY KEY(attempt_id,revision), UNIQUE(decision_id))"
        )
        columns = [
            (item["name"], item["type"].upper(), item["notnull"], item["pk"])
            for item in db.execute("PRAGMA table_info(work_review_revisions)")
        ]
        expected = [
            ("attempt_id", "TEXT", 1, 1),
            ("revision", "INTEGER", 1, 2),
            ("text", "TEXT", 1, 0),
            ("actor_id", "TEXT", 1, 0),
            ("created_at", "TEXT", 1, 0),
            ("decision_id", "TEXT", 0, 0),
        ]
        decision_unique = any(
            index["unique"]
            and not index["partial"]
            and [
                item["name"]
                for item in db.execute("SELECT name FROM pragma_index_info(?) ORDER BY seqno", (index["name"],))
            ]
            == ["decision_id"]
            for index in db.execute("PRAGMA index_list(work_review_revisions)")
        )
        if columns != expected or not decision_unique:
            _fail(
                "workspace_corrupt", "검토 본문 저장 구조가 완전하지 않습니다. 백업과 복구 상태를 확인해 주세요."
            )
        db.execute("INSERT OR IGNORE INTO work_schema VALUES(1,2)")
        db.execute("UPDATE work_schema SET version=2 WHERE id=1 AND version=1")
        db.execute("CREATE INDEX IF NOT EXISTS work_run_scope ON work_runs(system_id,factory_id,status)")
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_initial_procedures (system_id TEXT PRIMARY KEY, created_by TEXT NOT NULL, created_at TEXT NOT NULL)"
        )
        db.execute("CREATE INDEX IF NOT EXISTS work_attempt_job ON work_attempts(run_id,job_id,number)")
        # Additive indexes: the draft save time and try deletion read the audit by
        # target, and tries are looked up by mode. Older programs ignore both.
        db.execute("CREATE INDEX IF NOT EXISTS work_audit_target ON work_audit(target,action)")
        db.execute("CREATE INDEX IF NOT EXISTS work_run_try ON work_runs(mode,workflow_id)")
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_attempt_finished_immutable BEFORE UPDATE ON work_attempts WHEN OLD.status <> 'running' BEGIN SELECT RAISE(ABORT,'immutable completed attempt'); END"
        )
        # Published evidence and human decisions are append-only, including for
        # a later program version accidentally using an UPDATE.
        for table in ("work_versions", "work_decisions", "work_review_revisions"):
            for action in ("UPDATE", "DELETE"):
                if action == "DELETE" and table != "work_versions":
                    continue  # Replaced below by triggers that let only a try be deleted.
                db.execute(
                    f"CREATE TRIGGER IF NOT EXISTS {table}_{action.lower()}_immutable BEFORE {action} ON {table} BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
                )
        # Real attempts, decisions and review revisions still cannot be deleted.
        # A try's can: '처음부터' and the 24 hour cleanup remove it whole. The
        # relaxed triggers have new names, so a previous program re-creates its
        # strict ones on start; it never deletes, and the next start drops them.
        for name in (
            "work_attempt_delete_immutable",
            "work_decisions_delete_immutable",
            "work_review_revisions_delete_immutable",
        ):
            db.execute(f"DROP TRIGGER IF EXISTS {name}")
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_attempt_delete_keep_work BEFORE DELETE ON work_attempts WHEN NOT EXISTS (SELECT 1 FROM work_runs WHERE id=OLD.run_id AND mode='try') BEGIN SELECT RAISE(ABORT,'immutable attempt history'); END"
        )
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_decisions_delete_keep_work BEFORE DELETE ON work_decisions WHEN NOT EXISTS (SELECT 1 FROM work_runs WHERE id=OLD.run_id AND mode='try') BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
        )
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_review_revisions_delete_keep_work BEFORE DELETE ON work_review_revisions WHEN NOT EXISTS (SELECT 1 FROM work_attempts a JOIN work_runs r ON r.id=a.run_id WHERE a.id=OLD.attempt_id AND r.mode='try') BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
        )

    async def _work_actor(self, user):
        actor = await self._user(user)
        try:
            rows = await _resolve(self.group_lookup(_value(actor, "id"))) if self.group_lookup else []
            if not isinstance(rows, (list, tuple)):
                raise ValueError("groups")
            groups = {_value(row, "id") for row in rows if isinstance(_value(row, "id"), str)}
        except Exception:
            _fail("authorization_unavailable", "현재 그룹 권한을 확인하지 못했습니다.")
        return actor, {"actor_id": _value(actor, "id"), "is_admin": _value(actor, "role") == "admin"}, groups

    def _work_authorize_scope(
        self, db, actor, groups, system_id, factory_id="", role="participant", *, read=None
    ):
        if system_id not in (*SYSTEMS, "COMMON"):
            _fail("scope_forbidden", "접근할 수 있는 작업 위치를 선택해 주세요.")
        if _value(actor, "role") == "admin":
            return
        actor_id = _value(actor, "id")
        # Only synchronous read transactions opt in. Cache rows, not an
        # actor's grant decision; writes and later requests always read anew.
        key = ("scope", system_id)
        if read is not None and key in read:
            mapping, access = read[key]
        else:
            mapping = (
                db.execute(
                    "SELECT group_id FROM system_groups WHERE system_id=? AND active=1", (system_id,)
                ).fetchone()
                if read is not None or role in ("manager", "viewer", "participant")
                else None
            )
            access = None
            if read is not None:
                access = tuple(
                    db.execute("SELECT * FROM work_access WHERE system_id=? AND active=1", (system_id,))
                )
                read[key] = (mapping, access)
        if role in ("manager", "viewer", "participant"):
            if mapping and mapping["group_id"] in groups:
                return
        for row in (
            access
            if access is not None
            else db.execute("SELECT * FROM work_access WHERE system_id=? AND active=1", (system_id,))
        ):
            if row["principal_id"] not in ({actor_id} if row["principal_kind"] == "user" else groups):
                continue
            if row["factory_id"] not in ("*", factory_id):
                continue
            roles = json.loads(row["roles"])
            if (
                role in roles
                or (role == "viewer" and set(roles) & set(ROLES))
                or (role == "participant" and "manager" in roles)
            ):
                return
        _fail("scope_forbidden", "이 작업 위치의 권한이 없습니다.")

    def _work_system_visible(self, db, actor, groups, system_id, *, read=None):
        try:
            self._work_authorize_scope(db, actor, groups, system_id, "", "viewer", read=read)
            return True
        except WorkflowError:
            for factory in db.execute("SELECT id FROM work_factories WHERE system_id=?", (system_id,)):
                try:
                    self._work_authorize_scope(db, actor, groups, system_id, factory["id"], "viewer", read=read)
                    return True
                except WorkflowError:
                    pass
        return False

    def _work_definition(self, db, actor, groups, workflow_id, manage=False, *, read=None):
        row = db.execute(
            "SELECT * FROM work_definitions WHERE id=? AND id NOT IN (SELECT workflow_id FROM work_deleted_workflows)",
            (workflow_id,),
        ).fetchone()
        if not row:
            _fail("workflow_not_found", "접근할 수 있는 절차가 없습니다.")
        try:
            self._work_authorize_scope(
                db, actor, groups, row["system_id"], "", "manager" if manage else "viewer", read=read
            )
        except WorkflowError:
            if manage:
                raise
            allowed = False
            for factory in db.execute("SELECT id FROM work_factories WHERE system_id=?", (row["system_id"],)):
                try:
                    self._work_authorize_scope(
                        db, actor, groups, row["system_id"], factory["id"], "viewer", read=read
                    )
                    allowed = True
                    break
                except WorkflowError:
                    pass
            if not allowed:
                raise
        return row

    def _work_run(self, db, actor, groups, run_id, write=False, *, read=None):
        # Even cancelled private probes can execute again. Old windows and
        # workers must not resume a deleted draft. Real history is independent.
        row = db.execute(
            "SELECT * FROM work_runs WHERE id=? AND "
            "(mode<>'try' OR workflow_id NOT IN (SELECT workflow_id FROM work_deleted_workflows))",
            (run_id,),
        ).fetchone()
        return self._work_check_run(db, actor, groups, row, write=write, read=read)

    def _work_check_run(self, db, actor, groups, row, write=False, *, read=None):
        if not row:
            _run_not_found()
        # Runs belong to their factory/system, including records created before
        # this policy. Keep owner/sharing as historical data, not an access ACL.
        # The window key of a try is checked at the HTTP entry points instead:
        # background workers call this without one.
        self._work_authorize_scope(
            db,
            actor,
            groups,
            row["system_id"],
            row["factory_id"],
            "participant" if write else "viewer",
            read=read,
        )
        if write and _closed(row):
            _fail("run_closed", "종료된 진행 건은 기록으로 보존됩니다.")
        return row

    def _work_real_run(self, db, actor, groups, run_id, write=False, *, read=None):
        """A run for paths that never see tries: GET routes, exports and chat."""
        row = db.execute("SELECT * FROM work_runs WHERE id=?", (run_id,)).fetchone()
        if _is_try(row):
            _run_not_found()
        return self._work_check_run(db, actor, groups, row, write=write, read=read)

    def _work_try_gate(self, db, actor, groups, row, body):
        """Another window's try, or a try without its key, looks like no run at all.

        A try shows the procedure's draft, so like the draft it is for the
        procedure's managers only.
        """
        if _is_try(row):
            stored = (json.loads(row["snapshot"]).get("try") or {}).get("window")
            supplied = _try_window_hash(body)
            if not isinstance(stored, str) or not supplied or not hmac.compare_digest(stored, supplied):
                _run_not_found()
            if json.loads(row["snapshot"])["try"].get("published"):
                if (
                    row["owner"] != _value(actor, "id")
                    or db.execute(
                        "SELECT 1 FROM work_deleted_workflows WHERE workflow_id=?", (row["workflow_id"],)
                    ).fetchone()
                ):
                    _run_not_found()
                self._work_authorize_scope(db, actor, groups, row["system_id"], row["factory_id"], "participant")
            else:
                self._work_definition(db, actor, groups, row["workflow_id"], True)
        return row

    @staticmethod
    def _work_try_window(body):
        supplied = _try_window_hash(body)
        if not supplied:
            _fail("try_window_required", "이 창의 실행 정보를 확인하지 못했습니다. 화면을 새로 고쳐 주세요.")
        return supplied

    def _work_deadline(self, job, values):
        rule = job.get("deadline")
        if not rule:
            at = job.get("due_at")
            if not at:
                return {"at": None, "calendar_status": "unset", "reason": "deadline_unset"}
            try:
                due = datetime.fromisoformat(at.replace("Z", "+00:00"))
                if due.tzinfo is None:
                    return {"at": None, "calendar_status": "unknown", "reason": "deadline_timezone_required"}
                now = datetime.fromtimestamp(
                    self.operations.clock()
                    if hasattr(self, "operations")
                    else datetime.now(timezone.utc).timestamp(),
                    due.tzinfo,
                )
                return {
                    "at": due.isoformat(),
                    "days_remaining": (due.date() - now.date()).days,
                    "weekday": due.weekday(),
                    "calendar_status": "configured",
                    "timezone": str(due.tzinfo),
                }
            except (ValueError, AttributeError, TypeError):
                return {"at": None, "calendar_status": "unknown", "reason": "deadline_invalid"}
        if rule.get("calendar") == "business":
            return {
                "at": None,
                "calendar_status": "unknown",
                "reason": "business_calendar_unconfigured",
                "timezone": rule.get("timezone"),
                "input": rule.get("input"),
            }
        raw = values.get(rule.get("input"))
        if not raw:
            return {
                "at": None,
                "calendar_status": "unknown",
                "reason": "deadline_input_required",
                "input": rule.get("input"),
            }
        try:
            zone = ZoneInfo(rule["timezone"])
            base = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            local = base.astimezone(zone) if base.tzinfo else base.replace(tzinfo=zone)
            due = local + timedelta(days=rule["offset_days"])
            now = datetime.fromtimestamp(
                self.operations.clock()
                if hasattr(self, "operations")
                else datetime.now(timezone.utc).timestamp(),
                zone,
            )
            return {
                "at": due.isoformat(),
                "days_remaining": (due.date() - now.date()).days,
                "weekday": due.weekday(),
                "calendar_status": "calendar_days",
                "timezone": rule["timezone"],
                "input": rule["input"],
                "offset_days": rule["offset_days"],
                "holidays_checked": False,
            }
        except (ValueError, AttributeError, TypeError, ZoneInfoNotFoundError):
            return {"at": None, "calendar_status": "unknown", "reason": "deadline_invalid"}

    def _work_run_inputs(self, db, run, *, read=None):
        """Resolve common, factory and run values once, in override order."""
        values, sources = {}, {}
        for factory in dict.fromkeys(("", run["factory_id"])):
            key = ("settings", run["workflow_id"], factory)
            if read is not None and key in read:
                setting = read[key]
            else:
                setting = db.execute(
                    "SELECT * FROM work_settings WHERE workflow_id=? AND factory_id=?",
                    (run["workflow_id"], factory),
                ).fetchone()
                if read is not None:
                    read[key] = setting
            if setting:
                for key, value in json.loads(setting["values_json"]).items():
                    values[key] = value
                    sources[key] = {
                        "scope": "factory" if factory else "workflow",
                        "factory_id": factory,
                        "revision": setting["revision"],
                    }
        for key, value in json.loads(run["inputs"]).items():
            values[key] = value
            sources[key] = {"scope": "run", "revision": run["revision"]}
        return values, sources

    def _work_effective_inputs(self, job, values, sources, nodes):
        """Give each displayed or executed job its own inputs, including mutable lists."""
        if not job or job.get("type") != "j":
            _fail("job_not_found", "작업을 찾지 못했습니다.")
        deadline = self._work_deadline(job, values)
        deadline_id = (job.get("deadline") or {}).get("input")
        deadline_source = (
            {"input": deadline_id, "value": deepcopy(values.get(deadline_id)), "source": sources.get(deadline_id)}
            if deadline_id
            else None
        )
        inputs = {
            field["id"]: deepcopy(values[field["id"]])
            for field in routing.effective_fields(nodes, job)
            if field["id"] in values
            and (field.get("scope") != "factory" or sources[field["id"]]["scope"] == "factory")
        }
        return {
            "inputs": inputs,
            "settings_sources": {key: dict(sources[key]) for key in inputs},
            "deadline": deadline,
            "deadline_source": deadline_source,
        }

    def _work_snapshot(self, db, run, job_id, *, read=None):
        saved = json.loads(run["snapshot"])
        definition = saved["definition"]
        job = definition["nodes"].get(job_id)
        effective = self._work_effective_inputs(
            job, *self._work_run_inputs(db, run, read=read), definition["nodes"]
        )
        reference = deepcopy(job.get("tool_reference"))
        if job.get("api_binding"):
            binding = job["api_binding"]
            reference = {"kind": "api", "tool_id": binding["operation_id"], "version": binding["version"]}
        return {
            "job": deepcopy(job),
            "definition": deepcopy(definition),
            "version": run["version"],
            "definition_hash": saved["definition_hash"],
            "factory": saved.get("factory"),
            "condition_results": saved.get("condition_results", {}),
            "inputs": effective["inputs"],
            "settings_sources": effective["settings_sources"],
            "tool_reference": reference,
            "model_id": job.get("model_id"),
            "deadline": effective["deadline"],
            "deadline_source": effective["deadline_source"],
        }

    @staticmethod
    def _work_dependent_ids(definition, job_id, conditions=None):
        nodes = definition["nodes"]
        impacted = {job_id}
        changed = True
        while changed:
            changed = False
            for key, node in nodes.items():
                parents, parent = [], node.get("parent")
                while parent in nodes:
                    parents.append(parent)
                    parent = nodes[parent].get("parent")
                deps = set(node.get("deps", []))
                if node.get("type") == "j":
                    deps.update(_order_edges(definition, key, conditions))
                for parent in parents:
                    deps.update(nodes[parent].get("deps", []))
                expanded = set(deps)
                for dep in deps:
                    stack = [dep]
                    while stack:
                        item = stack.pop()
                        expanded.add(item)
                        stack.extend(nodes.get(item, {}).get("children", []))
                if key not in impacted and expanded & impacted:
                    impacted.add(key)
                    changed = True
        return impacted - {job_id}

    def _work_partial_confirmed(self, db, run, job):
        """A current human-confirmed read may advance without claiming completeness."""
        if job["status"] != "partial" or not job["current_attempt"]:
            return False
        attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        if not attempt or attempt["status"] != "partial":
            return False
        prior = json.loads(attempt["snapshot"])
        node = prior["job"]
        if (
            node.get("mode") != "tool"
            or node.get("result_block") == "change_request"
            or not node.get("api_binding")
        ):
            return False
        if (node.get("completion") or {}).get("kind") == "delivery":
            return False
        current = self._work_snapshot(db, run, job["job_id"])
        if not _closed(run) and (
            json.loads(attempt["inputs"]) != current["inputs"]
            or (prior.get("deadline_source") or {}).get("value")
            != (current.get("deadline_source") or {}).get("value")
            or not self._work_sources_current(db, run, prior)
        ):
            return False
        result = json.loads(attempt["result"] or "{}")
        required = {
            str(item["id"])
            for item in result.get("items", [])
            if isinstance(item, dict)
            and "id" in item
            and item.get("required", True)
            and (node.get("result_block") != "list_confirm" or item.get("selected", True))
        }
        if node.get("result_block") == "list_confirm" and not required:
            return False
        decisions = {
            row["item_id"]: row["verdict"]
            for row in db.execute(
                "SELECT item_id,verdict FROM work_decisions WHERE attempt_id=?", (attempt["id"],)
            )
        }
        return all(decisions.get(item) == "completed" for item in (required or {"job"}))

    def _work_partial_prerequisites(self, db, run, job_id):
        # Capture fresh evidence when starting an attempt, including after retries.
        def confirmed_attempt(key):
            row = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], key)).fetchone()
            if row and self._work_partial_confirmed(db, run, row):
                return row["current_attempt"]

        saved = json.loads(run["snapshot"])
        return self._work_partial_sources(
            saved["definition"], job_id, confirmed_attempt, saved.get("condition_results")
        )

    def _work_partial_sources(self, definition, job_id, confirmed_attempt, conditions=None):
        pending = list(self._work_prerequisite_jobs(definition, job_id, conditions))
        seen = set()
        partials = []
        while pending:
            key = pending.pop()
            if key in seen:
                continue
            seen.add(key)
            attempt_id = confirmed_attempt(key)
            if attempt_id:
                partials.append(
                    {"job_id": key, "name": definition["nodes"][key]["name"], "attempt_id": attempt_id}
                )
            pending.extend(self._work_prerequisite_jobs(definition, key, conditions))
        return sorted(partials, key=lambda item: item["job_id"])

    @staticmethod
    def _work_shared_search(node, attempt):
        snapshot = json.loads(attempt["snapshot"])
        return bool(
            node.get("shared_tool_id")
            and snapshot.get("shared_tool", {}).get("reference", {}).get("function") == "search_pages"
        )

    @staticmethod
    def _work_allows_empty_list(node, attempt):
        if WorkspaceMixin._work_shared_search(node, attempt):
            return True
        if not node.get("api_binding"):
            return False
        result = json.loads(attempt["result"]) if attempt["result"] else {}
        return (
            result.get("source") == "api" and result.get("completeness") == "empty" and result.get("items") == []
        )

    def _work_dependencies_ready(self, db, run_id, definition, job_id):
        node = definition["nodes"][job_id]
        resolved_policy = (
            node.get("dependency_policy") == "all_resolved"
            and node.get("mode") == "ai"
            and node.get("result_block") == "ai_review"
        )
        run = db.execute("SELECT * FROM work_runs WHERE id=?", (run_id,)).fetchone()
        saved = json.loads(run["snapshot"])
        conditions = saved.get("condition_results")
        if not routing.allowed(saved, job_id):
            return False
        handled = saved.get("path", {}).get("handled", [])
        for dependency in self._work_prerequisite_jobs(definition, job_id, conditions):
            job = db.execute(
                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run_id, dependency)
            ).fetchone()
            if not job:
                return False
            if job["reason"] == "delivery_unconfigured":
                return False
            if job["status"] == "completed" or dependency in handled and job["status"] == "failed":
                continue
            if self._work_partial_confirmed(db, run, job):
                continue
            if not resolved_policy or not job["current_attempt"]:
                return False
            attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
            current = self._work_snapshot(db, run, dependency)
            prior = json.loads(attempt["snapshot"]) if attempt else {}
            if (
                not attempt
                or attempt["status"] not in ("succeeded", "partial", "waiting_confirmation")
                or json.loads(attempt["inputs"]) != current["inputs"]
                or (prior.get("deadline_source") or {}).get("value")
                != (current.get("deadline_source") or {}).get("value")
                or not self._work_sources_current(db, run, prior)
            ):
                return False
            result = json.loads(attempt["result"]) if attempt["result"] else {}
            items = result.get("items", []) if isinstance(result, dict) else []
            required = {
                str(item["id"])
                for item in items
                if isinstance(item, dict) and "id" in item and item.get("required", True)
            } or {"job"}
            decisions = {
                row["item_id"]
                for row in db.execute(
                    "SELECT item_id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=?",
                    (run_id, dependency, attempt["id"]),
                )
            }
            if not required <= decisions:
                return False
        return True

    @staticmethod
    def _work_source_record(job, effective, decision_ids):
        return {
            "attempt_id": job["current_attempt"],
            "status": job["status"],
            "decision_ids": decision_ids,
            "input_hash": _hash(
                {
                    "inputs": effective["inputs"],
                    "deadline_value": (effective.get("deadline_source") or {}).get("value"),
                }
            ),
        }

    def _work_prerequisite_sources(self, db, run, job_id):
        """Bind every transitive prerequisite to the evidence used at start.

        A later upstream retry can happen while this job is in flight. Keep
        the actual result, but never let it confirm a newly changed source.
        Claim/release and unrelated run revisions do not change these values.
        """

        def fetch(source_id):
            row = db.execute(
                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], source_id)
            ).fetchone()
            if not row:
                return None
            snapshot = self._work_snapshot(db, run, source_id)
            decisions = [
                item["id"]
                for item in db.execute(
                    "SELECT id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=? ORDER BY id",
                    (run["id"], source_id, row["current_attempt"]),
                )
            ]
            return self._work_source_record(row, snapshot, decisions)

        saved = json.loads(run["snapshot"])
        return self._work_collect_sources(saved["definition"], job_id, fetch, saved.get("condition_results"))

    def _work_collect_sources(self, definition, job_id, lookup, conditions=None):
        pending = list(self._work_prerequisite_jobs(definition, job_id, conditions))
        sources = {}
        while pending:
            source_id = pending.pop()
            if source_id in sources:
                continue
            record = lookup(source_id)
            if record is None:
                continue
            sources[source_id] = record
            pending.extend(self._work_prerequisite_jobs(definition, source_id, conditions))
        return sources

    def _work_sources_current(self, db, run, snapshot):
        return snapshot.get("prerequisite_sources", {}) == self._work_prerequisite_sources(
            db, run, snapshot["job"]["id"]
        )

    def _work_job_due(self, db, run, job):
        trigger = job.get("trigger", {})
        # A try is for trying a job now; scheduled offsets apply to real work only.
        if not trigger or _is_try(run):
            return None
        if "at" in trigger:
            return datetime.fromisoformat(trigger["at"].replace("Z", "+00:00")).timestamp()
        anchor = datetime.fromisoformat(run["created_at"].replace("Z", "+00:00")).timestamp()
        slot = db.execute(
            "SELECT scheduled_at FROM work_schedule_slots WHERE json_extract(data,'$.run_id')=? ORDER BY scheduled_at LIMIT 1",
            (run["id"],),
        ).fetchone()
        if slot:
            anchor = slot["scheduled_at"]
        return anchor + trigger["offset_seconds"]

    def _work_begin_attempt(
        self, db, actor, groups, run_id, job_id, expected_revision, inputs=None, options_snapshot=None
    ):
        run = self._work_run(db, actor, groups, run_id, write=True)
        _revision({"expected_revision": expected_revision}, run["revision"])
        job_row = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run_id, job_id)).fetchone()
        if not job_row or job_row["status"] == "excluded":
            _fail("job_unavailable", "실행할 수 있는 작업이 아닙니다.")
        if job_row["status"] == "running":
            _fail("execution_overlap", "이 작업의 실행 결과를 먼저 확인해 주세요.")
        if job_row["claim_actor"] and job_row["claim_actor"] != _value(actor, "id"):
            _fail("task_claimed", "다른 담당자가 처리 중입니다.")
        saved = json.loads(run["snapshot"])
        routing.check_idle(db, run_id, saved)
        snapshot = self._work_snapshot(db, run, job_id)
        if snapshot["condition_results"].get(job_id) is None:
            _fail("factory_condition_unknown", "공장 속성을 확인한 뒤 새 진행 건을 시작해 주세요.")
        if inputs is not None:
            _fail("input_save_required", "이번 입력을 먼저 저장한 뒤 실행해 주세요.")
        job = snapshot["job"]
        if not self._work_dependencies_ready(db, run_id, snapshot["definition"], job_id):
            _fail("prerequisite_required", "필수 선행 작업과 필요한 판정을 먼저 해결해 주세요.")
        due = self._work_job_due(db, run, job)
        now_seconds = (
            self.operations.clock() if hasattr(self, "operations") else datetime.now(timezone.utc).timestamp()
        )
        if due is not None and due > now_seconds:
            _fail("scheduled_time_required", "정해진 실행 시각이 되면 진행할 수 있습니다.")
        for field_id, record in (options_snapshot or {}).items():
            context = record.get("context", {})
            if (
                context.get("run_id") != run_id
                or context.get("job_id") != job_id
                or context.get("revision") != run["revision"]
                or context.get("input_hash") != _hash(snapshot["inputs"])
                or context.get("authorization_hash")
                != self._work_options_authority(db, actor, groups, run["system_id"])
            ):
                _fail("options_context_changed", "입력이 바뀌었습니다. 선택지를 다시 확인해 주세요.")
        errors = self._work_input_errors(
            db,
            snapshot["definition"],
            routing.effective_fields(snapshot["definition"]["nodes"], job),
            snapshot["inputs"],
            options_snapshot=options_snapshot,
            run_id=run_id,
        )
        if errors:
            _fail("input_required", "\n".join(errors))
        number = db.execute(
            "SELECT COALESCE(MAX(number),0)+1 FROM work_attempts WHERE run_id=? AND job_id=?", (run_id, job_id)
        ).fetchone()[0]
        attempt_id = str(uuid4())
        actor_id = _value(actor, "id")
        now = _now()
        snapshot["actor_id"] = actor_id
        snapshot["options"] = deepcopy(options_snapshot or {})
        snapshot["prerequisite_sources"] = self._work_prerequisite_sources(db, run, job_id)
        snapshot["partial_prerequisites"] = self._work_partial_prerequisites(db, run, job_id)
        db.execute(
            "INSERT INTO work_attempts VALUES(?,?,?,?,?,?,?,?,NULL,?,NULL)",
            (
                attempt_id,
                run_id,
                job_id,
                number,
                actor_id,
                _dump(snapshot["inputs"]),
                _dump(snapshot),
                "running",
                now,
            ),
        )
        db.execute(
            "UPDATE work_jobs SET status='running',revision=revision+1,current_attempt=?,claim_actor=?,reason='' WHERE run_id=? AND job_id=?",
            (attempt_id, actor_id, run_id, job_id),
        )
        for dependent in self._work_dependent_ids(
            snapshot["definition"], job_id, snapshot.get("condition_results")
        ):
            db.execute(
                "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='선행 작업 재실행' WHERE run_id=? AND job_id=? AND status NOT IN ('excluded','running','pending','blocked')",
                (run_id, dependent),
            )
        db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, run_id))
        if "path" in saved:
            routing.refresh(db, run_id)
        self._work_touch_try(db, run_id)
        return {
            "id": attempt_id,
            "run_id": run_id,
            "job_id": job_id,
            "number": number,
            "actor_id": actor_id,
            "inputs": snapshot["inputs"],
            "snapshot": snapshot,
            "status": "running",
            "revision": run["revision"] + 1,
        }

    _work_prerequisite_jobs = staticmethod(prerequisite_jobs)

    def _work_finish_attempt(self, db, attempt_id, status, result, *, require_review=False):
        if status not in (
            "succeeded",
            "failed",
            "partial",
            "api_pending",
            "unknown",
            "blocked",
            "waiting_confirmation",
            "cancelled",
        ):
            _fail("invalid_result", "실행 결과 상태를 확인해 주세요.")
        _public(result)
        row = db.execute("SELECT * FROM work_attempts WHERE id=?", (attempt_id,)).fetchone()
        if not row or row["status"] != "running":
            _fail("attempt_finished", "이미 기록된 실행 결과는 바꿀 수 없습니다.")
        job = json.loads(row["snapshot"])["job"]
        # Only an explicitly configured zero-row jump may bypass an API
        # review. Legacy publications retain their existing confirmation gate.
        skip_review = (
            job.get("route", {}).get("emptyMode") == "jump"
            and status == "succeeded"
            and result.get("status") == "succeeded"
            and result.get("completeness") in ("complete", "empty")
            and reviews.lookup_empty(job, result)
        )
        state = (
            (
                "waiting_confirmation"
                # A human submission is itself a review, including on an
                # older manual job with a disabled post-API confirmation.
                if require_review
                or (job.get("human_confirmation", True) and not skip_review)
                or job.get("result_block") == "item_verdict"
                or (job.get("mode") == "ai" and job.get("result_block") == "ai_review")
                else "completed"
            )
            if status == "succeeded"
            else status
        )
        run = db.execute("SELECT * FROM work_runs WHERE id=?", (row["run_id"],)).fetchone()
        current_snapshot = self._work_snapshot(db, run, row["job_id"])
        current_inputs = current_snapshot["inputs"]
        prior_snapshot = json.loads(row["snapshot"])
        deadline_changed = (prior_snapshot.get("deadline_source") or {}).get("value") != (
            current_snapshot.get("deadline_source") or {}
        ).get("value")
        if (
            state in ("completed", "waiting_confirmation", "api_pending") or state == "failed" and "route" in job
        ) and (
            current_inputs != json.loads(row["inputs"])
            or deadline_changed
            or not self._work_sources_current(db, run, prior_snapshot)
        ):
            state = "review_required"
        now = _now()
        db.execute(
            "UPDATE work_attempts SET status=?,result=?,finished_at=? WHERE id=? AND status='running'",
            (status, _dump(result), now, attempt_id),
        )
        db.execute(
            "UPDATE work_jobs SET status=?,revision=revision+1 WHERE run_id=? AND job_id=? AND current_attempt=?",
            (state, row["run_id"], row["job_id"], attempt_id),
        )
        db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, row["run_id"]))
        if "path" in json.loads(run["snapshot"]):
            routing.refresh(db, row["run_id"])
        return {"attempt_id": attempt_id, "status": state, "result": deepcopy(result)}

    @staticmethod
    def _work_evidence_references(snapshot):
        references = []
        if snapshot.get("tool_reference"):
            references.append(snapshot["tool_reference"])
        references.extend(
            record["source"]["reference"]
            for record in snapshot.get("options", {}).values()
            if record.get("source", {}).get("kind") == "tool"
        )
        references.extend(snapshot.get("source_references", []))
        return references

    def _work_manual_handoff(self, attempt):
        # A held manual checklist belongs to the shared run. External evidence
        # still belongs to the original reader, including option lookups.
        snapshot = json.loads(attempt["snapshot"])
        job = snapshot["job"]
        return (
            job.get("mode") == "human"
            and not job.get("api_binding")
            and not job.get("api_connections")
            and not snapshot.get("shared_tool")
            and not snapshot.get("evidence_attempt_ids")
            and not self._work_evidence_references(snapshot)
        )

    async def _work_check_evidence(self, actor, attempt):
        snapshot = (
            json.loads(attempt["snapshot"]) if isinstance(attempt["snapshot"], str) else attempt["snapshot"]
        )
        if attempt["actor_id"] != _value(actor, "id"):
            _fail("evidence_access_required", "본인 권한으로 근거를 다시 조회해 주세요.")
        if snapshot.get("shared_tool"):
            _fail(
                "evidence_access_required",
                "기존 도구의 권한을 확인할 수 없습니다. 연결된 API로 다시 조회해 주세요.",
            )
        refs = self._work_evidence_references(snapshot)
        if (
            snapshot["job"].get("mode") == "ai"
            and self._work_prerequisite_jobs(
                snapshot["definition"], snapshot["job"]["id"], snapshot.get("condition_results")
            )
            and not snapshot.get("evidence_attempt_ids")
        ):
            _fail("evidence_access_required", "근거의 권한을 다시 조회해 주세요.")
        api_refs = [ref for ref in refs if isinstance(ref, dict) and ref.get("kind") == "api"]
        if api_refs:
            from .api_http import authorize_service

            actor, _, groups = await self._work_actor(actor)
            with self._db() as db:
                for ref in api_refs:
                    operation = self.api_catalog.resolve(
                        db, ref["tool_id"], ref["version"], groups=groups, evidence=True
                    )
                    authorize_service(operation, actor)
        for ref in refs:
            if ref in api_refs:
                continue
            _fail("evidence_access_required", "이전 도구의 근거는 권한을 확인할 수 없어 열 수 없습니다.")

    async def _work_evidence_access(self, actor, groups, run_id=""):
        allowed, records = set(), []
        with self._db() as db:
            read = {}
            # The scan over all runs is for real work. A try is read by its id,
            # after the caller checked its window key.
            for run in db.execute(
                "SELECT * FROM work_runs" + (" WHERE id=?" if run_id else " WHERE mode<>'try'"),
                (run_id,) if run_id else (),
            ):
                try:
                    self._work_check_run(db, actor, groups, run, read=read)
                except WorkflowError:
                    continue
                records.extend(
                    dict(row)
                    for row in db.execute(
                        "SELECT * FROM work_attempts WHERE run_id=? AND actor_id=?",
                        (run["id"], _value(actor, "id")),
                    )
                )
        for attempt in records:
            try:
                await self._work_check_evidence(actor, attempt)
                allowed.add(attempt["id"])
            except Exception:
                pass
        return allowed

    @staticmethod
    def _work_options_authority(db, actor, groups, system_id):
        grants = [
            dict(row)
            for row in db.execute(
                "SELECT * FROM work_access WHERE system_id=? AND active=1 ORDER BY id", (system_id,)
            )
            if row["principal_id"] in ({_value(actor, "id")} if row["principal_kind"] == "user" else groups)
        ]
        owners = [
            dict(row)
            for row in db.execute("SELECT * FROM system_groups WHERE system_id=? AND active=1", (system_id,))
            if row["group_id"] in groups
        ]
        return _hash(
            {
                "actor": _value(actor, "id"),
                "role": _value(actor, "role"),
                "groups": sorted(groups),
                "grants": grants,
                "owners": owners,
            }
        )

    def _work_options_context(self, db, actor, groups, body):
        run_id, workflow_id, job_id, field_id = (
            body.get(key, "") for key in ("run_id", "workflow_id", "job_id", "field_id")
        )
        if run_id:
            run = self._work_run(db, actor, groups, run_id)
            routing.check_active(json.loads(run["snapshot"]), job_id)
            if workflow_id and workflow_id != run["workflow_id"]:
                _fail("options_context_changed", "진행 건과 절차가 다릅니다.")
            snapshot = self._work_snapshot(db, run, job_id)
            definition, values = snapshot["definition"], snapshot["inputs"]
            workflow_id, revision, factory_id = run["workflow_id"], run["revision"], run["factory_id"]
        else:
            row = self._work_definition(db, actor, groups, workflow_id)
            try:
                self._work_authorize_scope(db, actor, groups, row["system_id"], "", "manager")
                definition = json.loads(row["draft"])
            except WorkflowError:
                published = db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                    (workflow_id, row["published_version"]),
                ).fetchone()
                if not published:
                    _fail("publication_required", "게시된 절차를 선택해 주세요.")
                definition = json.loads(published["definition"])
            revision, factory_id, values = row["revision"], body.get("factory_id", ""), {}
            self._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "viewer")
            for scope in ("", factory_id):
                setting = db.execute(
                    "SELECT values_json FROM work_settings WHERE workflow_id=? AND factory_id=?",
                    (workflow_id, scope),
                ).fetchone()
                if setting:
                    values.update(json.loads(setting["values_json"]))
        node = definition["nodes"].get(job_id)
        if not node or node.get("type") != "j":
            _fail("job_not_found", "선택지를 조회할 작업을 확인해 주세요.")
        fields = {field["id"]: field for field in routing.effective_fields(definition["nodes"], node)}
        field = fields.get(field_id)
        if not field or field.get("type") not in ("single", "multi"):
            _fail("field_not_found", "선택 입력을 확인해 주세요.")
        supplied = body.get("inputs", {})
        if not isinstance(supplied, dict) or any(key not in fields for key in supplied):
            _fail("invalid_inputs", "이 작업에 선언된 입력만 조회에 사용할 수 있습니다.")
        values.update(deepcopy(supplied))
        values = {key: value for key, value in values.items() if key in fields}
        errors = self._work_input_errors(
            db, definition, list(fields.values()), values, complete=False, run_id=run_id or None
        )
        if errors:
            _fail("invalid_inputs", "\n".join(errors))
        context = {
            "workflow_id": workflow_id,
            "run_id": run_id,
            "job_id": job_id,
            "field_id": field_id,
            "revision": revision,
            "input_hash": _hash(values),
            "system_id": definition["system_id"],
            "factory_id": factory_id,
            "authorization_hash": self._work_options_authority(db, actor, groups, definition["system_id"]),
        }
        return field, values, context

    async def _work_input_options(self, user, body):
        actor, capabilities, groups = await self._work_actor(user)
        _public(body)
        with self._db() as db:
            field, values, context = self._work_options_context(db, actor, groups, body)
        source = field.get("options_source", "manual")
        query = field.get("options_query", {})
        if source == "manual":
            options = [
                {"id": item.get("id"), "name": item.get("name", str(item.get("id")))}
                if isinstance(item, dict)
                else {"id": item, "name": str(item)}
                for item in field.get("options", [])
            ]
            provenance = {"kind": "manual", "definition_revision": context["revision"]}
        elif not _options_query_valid(field):
            _fail("options_unconfigured", "현재 권한으로 조회하는 선택지 연결이 구성되지 않았습니다.")
        elif source == "common":
            options = []
            if query["kind"] == "groups":
                options = [
                    {"id": group["id"], "name": group["name"]}
                    for group in await self._groups_directory()
                    if capabilities["is_admin"] or group["id"] in groups
                ]
            else:
                with self._db() as db:
                    if query["kind"] == "systems":
                        options = [
                            {"id": system, "name": system}
                            for system in (*SYSTEMS, "COMMON")
                            if self._work_system_visible(db, actor, groups, system)
                        ]
                    else:
                        for row in db.execute(
                            "SELECT id,name,system_id FROM work_factories WHERE system_id=? ORDER BY name,id",
                            (context["system_id"],),
                        ):
                            try:
                                self._work_authorize_scope(
                                    db, actor, groups, row["system_id"], row["id"], "viewer"
                                )
                                options.append({"id": row["id"], "name": row["name"]})
                            except WorkflowError:
                                pass
            provenance = {"kind": "common", "registry": query["kind"]}
        else:
            _fail("options_unconfigured", "입력 선택지는 직접 정의하거나 공통 설정 목록에서 선택해 주세요.")
        # No private data or stale dependency response crosses a scope change.
        actor, capabilities, groups = await self._work_actor(actor)
        with self._db() as db:
            _, _, latest = self._work_options_context(db, actor, groups, body)
            if latest != context:
                _fail("options_context_changed", "작업이나 입력이 바뀌었습니다. 선택지를 다시 조회해 주세요.")
        return {"ok": True, "options": options, "source": provenance, "context": context}

    async def input_options(self, user, body):
        try:
            if not isinstance(body, dict):
                _fail("invalid_inputs", "선택지 조회 대상을 확인해 주세요.")
            if isinstance(body.get("run_id"), str) and body["run_id"]:
                actor, _, groups = await self._work_actor(user)
                with self._db() as db:
                    self._work_try_gate(
                        db,
                        actor,
                        groups,
                        db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(),
                        body,
                    )
            return await self._work_input_options(user, body)
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except Exception:
            return {
                "ok": False,
                "error": {"code": "options_unavailable", "message": "선택지 조회를 완료하지 못했습니다."},
            }

    async def _work_resolve_job_options(self, user, run_id, job_id):
        actor, _, groups = await self._work_actor(user)
        with self._db() as db:
            run = self._work_run(db, actor, groups, run_id)
            routing.check_active(json.loads(run["snapshot"]), job_id)
            snapshot = self._work_snapshot(db, run, job_id)
            fields = routing.effective_fields(snapshot["definition"]["nodes"], snapshot["job"])
        results = {}
        for field in fields:
            if field.get("options_source", "manual") != "manual":
                result = await self._work_input_options(
                    actor, {"run_id": run_id, "job_id": job_id, "field_id": field["id"]}
                )
                results[field["id"]] = {key: result[key] for key in ("options", "source", "context")}
        return results

    def _work_people_user_ids(self, db, actor, groups, *, read=None):
        user_ids = {_value(actor, "id")}
        for row in db.execute(
            "SELECT DISTINCT principal_id,system_id,factory_id FROM work_access WHERE active=1 AND principal_kind='user'"
        ):
            try:
                self._work_authorize_scope(
                    db,
                    actor,
                    groups,
                    row["system_id"],
                    "" if row["factory_id"] == "*" else row["factory_id"],
                    "viewer",
                    read=read,
                )
                user_ids.add(row["principal_id"])
            except WorkflowError:
                pass
        return user_ids

    async def _work_people(self, actor, capabilities, groups):
        groups_directory = await self._groups_directory()
        groups_directory = [
            group for group in groups_directory if capabilities["is_admin"] or group["id"] in groups
        ]
        with self._db() as db:
            user_ids = self._work_people_user_ids(db, actor, groups)
        people = []
        for user_id in sorted(user_ids):
            person = await _resolve(self.user_lookup(user_id))
            if person and _value(person, "role") in ("admin", "user"):
                name = _value(person, "name", user_id)
                people.append(
                    {"id": user_id, "name": name, "label": name, "value": {"kind": "user", "id": user_id}}
                )
        people.extend(
            {
                "id": group["id"],
                "name": group["name"],
                "label": group["name"],
                "value": {"kind": "group", "id": group["id"]},
            }
            for group in groups_directory
        )
        return people, groups_directory

    async def workspace_state(self, user, workflow_id="", run_id="", system_id="", factory_id=""):
        try:
            actor, capabilities, groups = await self._work_actor(user)
            observed_role, observed_groups = _value(actor, "role"), groups
            people, groups_directory = await self._work_people(actor, capabilities, groups)
            evidence_access = await self._work_evidence_access(actor, groups)
            actor, capabilities, groups = await self._work_actor(actor)
            if _value(actor, "role") != observed_role or groups != observed_groups:
                _fail("scope_changed", "권한이 변경되었습니다. 다시 열어 주세요.")
            with self._db() as db:
                # This cache ends with this synchronous SQLite snapshot. Never
                # carry it across awaits, commands or later requests.
                read = {}
                # Directory candidates were fetched before awaits. Scope
                # grants can change even when the actor's role/groups do not.
                # Filter without another await using this final DB snapshot.
                user_ids = self._work_people_user_ids(db, actor, groups, read=read)
                groups_directory = [
                    group for group in groups_directory if capabilities["is_admin"] or group["id"] in groups
                ]
                visible_ids = {"user": user_ids, "group": {group["id"] for group in groups_directory}}
                people = [
                    person for person in people if person["value"]["id"] in visible_ids[person["value"]["kind"]]
                ]
                if system_id:
                    if factory_id:
                        self._work_authorize_scope(db, actor, groups, system_id, factory_id, "viewer", read=read)
                    elif not self._work_system_visible(db, actor, groups, system_id, read=read):
                        _fail("scope_forbidden", "이 작업 위치의 권한이 없습니다.")
                systems, factories, scope_options = views.scopes(self, db, actor, groups, system_id, read=read)
                workflows = views.list_workflows(self, db, actor, groups, system_id, factory_id, read=read)
                runs, workflow_active_runs = views.list_runs(
                    self, db, actor, groups, workflow_id, system_id, factory_id, evidence_access, read=read
                )
                selected_workflow = None
                historical_run = bool(
                    run_id
                    and workflow_id
                    and (
                        db.execute(
                            "SELECT 1 FROM work_deleted_workflows d JOIN work_runs r ON r.workflow_id=d.workflow_id "
                            "WHERE d.workflow_id=? AND r.id=? AND r.mode<>'try'",
                            (workflow_id, run_id),
                        ).fetchone()
                        or self.has_archived_definitions
                        and db.execute(
                            "SELECT 1 FROM work_guide_archive_definitions d JOIN work_runs r ON r.workflow_id=d.id "
                            "WHERE d.id=? AND r.id=? AND r.mode<>'try'",
                            (workflow_id, run_id),
                        ).fetchone()
                    )
                )
                if workflow_id and not historical_run:
                    row = self._work_definition(db, actor, groups, workflow_id, read=read)
                    existing = next((item for item in workflows if item["id"] == workflow_id), None)
                    selected_workflow = (
                        deepcopy(existing)
                        if existing is not None
                        else views.workflow(self, db, actor, groups, row, read=read)
                    )
                selected_run = None
                if run_id:
                    # GET has no window key: a try is read only through try_state.
                    row = self._work_real_run(db, actor, groups, run_id, read=read)
                    existing = next((item for item in runs if item["id"] == run_id), None)
                    selected_run = (
                        deepcopy(existing)
                        if existing is not None
                        else views.run(self, db, actor, groups, row, evidence_access, read=read)
                    )
                if (
                    selected_workflow
                    and system_id
                    and selected_workflow["system_id"] != system_id
                    or selected_run
                    and (
                        workflow_id
                        and selected_run["workflow_id"] != workflow_id
                        or system_id
                        and selected_run["system_id"] != system_id
                        or factory_id
                        and selected_run["factory_id"] != factory_id
                        and selected_run["definition"].get("execution_scope") != "system"
                    )
                ):
                    _fail(
                        "target_mismatch",
                        "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요.",
                    )
                if factory_id and selected_workflow:
                    factory = db.execute(
                        "SELECT system_id FROM work_factories WHERE id=?", (factory_id,)
                    ).fetchone()
                    if not factory or factory["system_id"] != selected_workflow["system_id"]:
                        _fail(
                            "target_mismatch",
                            "선택한 공장과 절차의 시스템이 다릅니다. 작업 위치를 다시 선택해 주세요.",
                        )
                    # The picker includes denied names. Only the authorized factory
                    # collection carries attributes that can contribute to a preview.
                    site = next((item for item in factories if item["id"] == factory_id), None)
                    definition = selected_workflow.get("draft") or selected_workflow["published"]
                    if (
                        site
                        and isinstance(site["attributes"], dict)
                        and isinstance(definition, dict)
                        and definition.get("execution_scope") != "system"
                    ):
                        attributes = {**site["attributes"], "factory_id": factory_id}
                        selected_workflow["factory_preview"] = {
                            "factory_id": factory_id,
                            "revision": selected_workflow["revision"],
                            "conditions": _factory_condition_results(definition, attributes),
                        }
                capabilities["managed_systems"] = []
                for system in systems:
                    try:
                        self._work_authorize_scope(db, actor, groups, system, "", "manager", read=read)
                        capabilities["managed_systems"].append(system)
                    except WorkflowError:
                        pass
                capabilities["can_author"] = bool(capabilities["managed_systems"])
                # New editors have a system but no saved workflow ID yet.
                # Use the same participant check as start_run. Commands always
                # authorize again in the write, including after a system change.
                selected_system = selected_workflow["system_id"] if selected_workflow else system_id
                if selected_system:

                    def participant_at(site_id):
                        try:
                            self._work_authorize_scope(
                                db, actor, groups, selected_system, site_id, "participant", read=read
                            )
                            return True
                        except WorkflowError as error:
                            if error.code != "scope_forbidden":
                                raise
                            return False

                    capabilities["start_access"] = {
                        "system_id": selected_system,
                        "system": participant_at(""),
                        "factory_ids": [
                            f["id"]
                            for f in factories
                            if f["system_id"] == selected_system and participant_at(f["id"])
                        ],
                    }
                access = (
                    [
                        dict(row) | {"roles": json.loads(row["roles"])}
                        for row in db.execute("SELECT * FROM work_access ORDER BY id")
                    ]
                    if capabilities["is_admin"]
                    else []
                )
                return {
                    "ok": True,
                    "protocol": 2,
                    "capabilities": capabilities,
                    "systems": systems,
                    "factories": factories,
                    "scope_options": scope_options,
                    "workflows": workflows,
                    "runs": runs,
                    "workflow": selected_workflow,
                    "run": selected_run,
                    "workflow_active_runs": workflow_active_runs,
                    "access": access,
                    "people": people,
                    "groups_directory": groups_directory,
                }
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "workspace_unavailable",
                    "message": "업무 저장 상태를 확인하지 못했습니다. 기존 자료를 초기화하지 않았습니다.",
                },
            }

    async def workspace_export(self, user, run_id):
        if not isinstance(run_id, str) or not run_id:
            return {"ok": False, "error": {"code": "run_not_found", "message": "내보낼 진행 건을 선택해 주세요."}}
        state = await self.workspace_state(user, run_id=run_id)
        if not state.get("ok"):
            return state
        run = deepcopy(state["run"])
        return {"ok": True, "format": "ees-work-run", "schema": 1, "exported_at": _now(), "run": run}

    async def _work_validate_people(self, value):
        if isinstance(value, list):
            for child in value:
                await self._work_validate_people(child)
        elif isinstance(value, dict):
            if set(value) == {"kind", "id"} and value.get("kind") in ("user", "group"):
                if value["kind"] == "user":
                    person = await _resolve(self.user_lookup(value["id"]))
                    if (
                        not person
                        or _value(person, "role") not in ("user", "admin")
                        or _value(person, "id") != value["id"]
                    ):
                        _fail("user_required", "현재 승인된 사용자를 선택해 주세요.")
                else:
                    groups = await self._groups_directory()
                    if value["id"] not in {group["id"] for group in groups}:
                        _fail("group_required", "현재 그룹을 선택해 주세요.")
            else:
                for child in value.values():
                    await self._work_validate_people(child)

    def _work_receipt_authorize(self, db, actor, groups, body, response, evidence_access=None):
        if body.get("action") == "initialize_procedures":
            self._work_authorize_scope(db, actor, groups, body.get("system_id"), "", "manager")
        if response.get("run_id"):
            run = self._work_try_gate(
                db, actor, groups, self._work_run(db, actor, groups, response["run_id"]), body
            )
            if response.get("run"):
                response["run"] = views.run(self, db, actor, groups, run, evidence_access)
        if body.get("action") == "delete_workflow":
            # Only replay the deletion receipt, never the old definition.
            removed = db.execute(
                "SELECT d.system_id FROM work_definitions d JOIN work_deleted_workflows x ON x.workflow_id=d.id WHERE d.id=?",
                (response["workflow_id"],),
            ).fetchone()
            if not removed:
                _fail("workflow_not_found", "접근할 수 있는 절차가 없습니다.")
            self._work_authorize_scope(db, actor, groups, removed["system_id"], "", "manager")
        elif response.get("workflow_id"):
            self._work_definition(
                db,
                actor,
                groups,
                response["workflow_id"],
                body.get("action")
                in {
                    "create_workflow",
                    "copy_workflow",
                    "save_draft",
                    "validate_workflow",
                    "publish_workflow",
                    "unpublish_workflow",
                    "try_open",
                    "try_restart",
                },
            )
            if body.get("action") == "save_settings":
                definition = self._work_definition(db, actor, groups, response["workflow_id"])
                self._work_authorize_scope(
                    db, actor, groups, definition["system_id"], body.get("factory_id", ""), "manager"
                )
        if body.get("action") in ("save_access", "save_factory") and _value(actor, "role") != "admin":
            _fail("admin_required", "현재 관리자 권한을 확인해 주세요.")

    async def _work_skill_resources(self, actor, definition):
        errors = [
            node.get("id", "") + ": 이 작업에 연결된 스킬을 해제하고 지시문을 입력해 주세요."
            for node in definition.get("nodes", {}).values()
            if node.get("skills")
        ]
        return {}, errors

    async def _work_try_prepare(self, actor, groups, body):
        """Read the saved draft before the write transaction; skill versions need reads.

        Returns the skill versions, the draft hash they belong to and the id of
        this window's existing try (try_open), whose evidence the reply shows.
        """
        window = self._work_try_window(body)
        existing = None
        with self._db() as db:
            if body.get("action") == "try_restart":
                workflow_id = self._work_run(db, actor, groups, body.get("run_id"))["workflow_id"]
            else:
                workflow_id = body.get("workflow_id")
            row = self._work_definition(db, actor, groups, workflow_id, True)
            draft = json.loads(row["draft"])
            if body.get("action") == "try_open":
                existing = self._work_find_try(db, row["id"], draft, body, window)
        skills, _ = await self._work_skill_resources(actor, draft)
        return skills, _draft_hash(draft), existing["id"] if existing else ""

    async def workspace_command(self, user, body):
        try:
            actor, capabilities, groups = await self._work_actor(user)
            if not isinstance(body, dict):
                _fail("invalid_command", "업무 명령을 확인해 주세요.")
            action, request_id = body.get("action"), body.get("request_id")
            if action in ("save_access", "save_factory") and not capabilities["is_admin"]:
                _fail("admin_required", "관리자 권한이 필요합니다.")
            if action == "save_access" and type(body.get("active", True)) is not bool:
                _fail("invalid_access", "사용 여부를 확인해 주세요.")
            _public(body)
            await self._work_validate_people(body)
            if not _id(request_id):
                _fail("request_id_required", "변경 요청 식별자가 필요합니다.")
            actor_id, fingerprint = _value(actor, "id"), _hash(body)
            if isinstance(body.get("run_id"), str) and body["run_id"]:
                # Before any other read: another window learns nothing of a try.
                with self._db() as db:
                    self._work_try_gate(
                        db,
                        actor,
                        groups,
                        db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(),
                        body,
                    )
            # lookups run outside the write transaction.
            groups_directory = (
                await self._groups_directory() if action in ("save_access", "start_run", "run_start") else []
            )
            if action == "save_access" and body.get("principal_kind") == "user" and body.get("active", True):
                target = await _resolve(self.user_lookup(body.get("principal_id")))
                if (
                    not target
                    or _value(target, "id") != body.get("principal_id")
                    or _value(target, "role") not in ("user", "admin")
                ):
                    _fail("user_required", "현재 승인된 사용자 ID를 선택해 주세요.")
            evidence_access = (
                await self._work_evidence_access(actor, groups, body.get("run_id", ""))
                if body.get("run_id")
                else set()
            )
            if action in (
                "review_job",
                "decide",
                "confirm_verdicts",
                "amend_items",
                "confirm_list",
                "save_review_draft",
            ):
                with self._db() as db:
                    run = self._work_run(db, actor, groups, body.get("run_id"))
                    job = db.execute(
                        "SELECT current_attempt FROM work_jobs WHERE run_id=? AND job_id=?",
                        (run["id"], body.get("job_id")),
                    ).fetchone()
                    attempt = (
                        db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
                        if job
                        else None
                    )
                if attempt and not (action == "review_job" and self._work_manual_handoff(attempt)):
                    await self._work_check_evidence(actor, dict(attempt))
            options_snapshot = (
                await self._work_resolve_job_options(actor, body.get("run_id"), body.get("job_id"))
                if action in ("review_job", "human_confirm", "amend_items", "confirm_list")
                else {}
            )
            publication_errors = []
            publication_resources = {"skills": {}}
            try_basis = None
            if action in ("try_open", "try_restart"):
                # A lost-response retry replays the stored reply before anything
                # reads the try it names: try_restart has deleted that one.
                with self._db() as db:
                    receipt = db.execute(
                        "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                    ).fetchone()
                if receipt:
                    if receipt["payload_hash"] != fingerprint:
                        _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                    previous = json.loads(receipt["response"])
                    # The reply shows the try it made or reopened, with that try's evidence.
                    evidence_access = (
                        await self._work_evidence_access(actor, groups, previous["run_id"])
                        if previous.get("run_id")
                        else set()
                    )
                    actor, capabilities, groups = await self._work_actor(actor)
                    with self._db() as db:
                        self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                    return previous
                publication_resources["skills"], try_basis, existing_try = await self._work_try_prepare(
                    actor, groups, body
                )
                if existing_try:
                    evidence_access = await self._work_evidence_access(actor, groups, existing_try)
            save_publication = action == "save_draft" and "publication_state" in body
            if save_publication and body["publication_state"] not in ("published", "unpublished"):
                _fail("invalid_publication_state", "게시 또는 미게시를 선택해 주세요.")
            if action in ("validate_workflow", "publish_workflow") or (
                save_publication and body["publication_state"] == "published"
            ):
                with self._db() as db:
                    prepared = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
                    receipt = db.execute(
                        "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                    ).fetchone()
                    if receipt:
                        if receipt["payload_hash"] != fingerprint:
                            _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                        previous = json.loads(receipt["response"])
                        self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                        return previous
                    _revision(body, prepared["revision"])
                    definition = body.get("definition") if save_publication else json.loads(prepared["draft"])
                    if save_publication:
                        errors, _ = definition_check(definition, False)
                        if errors:
                            _fail("invalid_definition", "\n".join(errors))
                        if definition["id"] != prepared["id"] or definition["system_id"] != prepared["system_id"]:
                            _fail("immutable_identity", "절차 ID와 관리 시스템은 바꿀 수 없습니다.")
                retired = retired_binding_errors(definition)
                if retired:
                    _fail("invalid_definition", "\n".join(retired))
                publication_resources["skills"], skill_errors = await self._work_skill_resources(
                    actor, definition
                )
                publication_errors.extend(skill_errors)
            actor, capabilities, groups = await self._work_actor(actor)
            with self._db(write=True) as db:
                receipt = db.execute(
                    "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                ).fetchone()
                if receipt:
                    if receipt["payload_hash"] != fingerprint:
                        _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                    # Recheck authorization even for a lost-response retry.
                    previous = json.loads(receipt["response"])
                    self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                    return previous
                result = self._workspace_mutation(
                    db,
                    actor,
                    capabilities,
                    groups,
                    body,
                    groups_directory,
                    publication_errors,
                    publication_resources,
                    options_snapshot,
                    evidence_access,
                    try_basis=try_basis,
                )
                result = {"ok": True, **result}
                db.execute(
                    "INSERT INTO work_receipts VALUES(?,?,?,?)",
                    (actor_id, request_id, fingerprint, _dump(result)),
                )
                db.execute(
                    "INSERT INTO work_audit(actor_id,action,target,before_revision,after_revision,request_id,payload_hash,created_at) VALUES(?,?,?,?,?,?,?,?)",
                    (
                        actor_id,
                        action,
                        result.get("run_id") or result.get("workflow_id") or result.get("factory_id") or actor_id,
                        body.get("expected_revision"),
                        result.get("revision"),
                        request_id,
                        fingerprint,
                        _now(),
                    ),
                )
                return result
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "invalid_command",
                    "message": "업무 변경을 저장하지 못했습니다. 입력과 저장소 상태를 확인해 주세요.",
                },
            }

    def _workspace_mutation(
        self,
        db,
        actor,
        capabilities,
        groups,
        body,
        groups_directory,
        publication_errors=(),
        publication_resources=None,
        options_snapshot=None,
        evidence_access=None,
        *,
        try_basis=None,
    ):
        """Keep authorization, revisions, writes and the response receipt in one transaction."""
        action, now = body["action"], _now()
        if action == "save_factory":
            return workflow_commands.save_factory(db, capabilities, body)
        if action == "save_access":
            return workflow_commands.save_access(db, capabilities, body, groups_directory)
        if action in ("create_workflow", "copy_workflow"):
            return workflow_commands.create_or_copy(self, db, actor, groups, body, now)
        if action in (
            "save_draft",
            "validate_workflow",
            "publish_workflow",
            "unpublish_workflow",
            "delete_workflow",
            "save_settings",
        ):
            return workflow_commands.update(
                self, db, actor, groups, body, now, publication_errors, publication_resources
            )
        if action in ("start_run", "run_start", "start_scope"):
            return run_commands.start(self, db, actor, groups, body, now)
        if action in ("try_open", "try_restart"):
            return self._work_try_command(
                db,
                actor,
                groups,
                body,
                (publication_resources or {}).get("skills", {}),
                try_basis,
                evidence_access,
            )
        if action in (
            "save_inputs",
            "claim_task",
            "human_confirm",
            "review_job",
            "decide",
            "confirm_verdicts",
            "close_run",
            "cancel_run",
            "amend_items",
            "release_task",
            "confirm_list",
            "save_review_draft",
        ):
            return run_commands.RunChange(self, db, actor, groups, options_snapshot, evidence_access).apply(
                body, now
            )
        _fail("unknown_command", "지원하지 않는 업무 명령입니다.")

    # ---- Trying a saved draft before publication ('시험해 보기', mock 21) ----
    # A try is one work_runs row: mode='try', status 'cancelled' with no
    # closed_at, version 0. A try is stored as cancelled so the previous program
    # ignores it (rollback): there it is only a cancelled record and nothing runs
    # in it or is blocked by it. mode='try' is live here, and only the browser
    # window holding its key reads or writes it.

    def _work_clock(self):
        return self.operations.clock() if hasattr(self, "operations") else datetime.now(timezone.utc).timestamp()

    def _work_clock_text(self):
        return datetime.fromtimestamp(self._work_clock(), timezone.utc).isoformat(timespec="milliseconds")

    @staticmethod
    def _work_try_factory(definition, body):
        factory_id = body.get("factory_id") or ""
        if not isinstance(factory_id, str):
            _fail("invalid_factory", "공장 범위를 확인해 주세요.")
        return "" if definition.get("execution_scope") == "system" else factory_id

    @classmethod
    def _work_find_try(cls, db, workflow_id, draft, body, window):
        """This window's newest try of the procedure in the factory the current
        saved draft runs in (none for a system-wide draft).

        A try made before the draft moved between system-wide and per-factory is
        not found; try_open makes a new one and the old one waits for the sweep.
        """
        factory_id = cls._work_try_factory(draft, body)
        if draft.get("execution_scope") == "factory" and not factory_id:
            return None  # try_open answers factory_required
        for row in db.execute(
            "SELECT * FROM work_runs WHERE mode='try' AND workflow_id=? AND factory_id=? ORDER BY created_at DESC,id",
            (workflow_id, factory_id),
        ):
            binding = json.loads(row["snapshot"]).get("try") or {}
            stored = binding.get("window")
            if (
                not binding.get("published")
                and isinstance(stored, str)
                and hmac.compare_digest(stored, window)
                and binding.get("scope") == body.get("trial_scope")
            ):
                return row
        return None

    def _work_try_lookup(self, db, actor, groups, body, window):
        row = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
        if body.get("system_id") not in (None, "", row["system_id"]):
            _fail("target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요.")
        found = self._work_find_try(db, row["id"], json.loads(row["draft"]), body, window)
        return row, (self._work_check_run(db, actor, groups, found) if found else None)

    @staticmethod
    def _work_try_busy(db, run_id):
        """A job still running, holding a lease or queued keeps the try from being deleted."""
        return bool(
            db.execute(
                "SELECT 1 FROM work_jobs WHERE run_id=? AND status='running' LIMIT 1", (run_id,)
            ).fetchone()
            or db.execute(
                "SELECT 1 FROM work_job_claims c JOIN work_attempts a ON a.id=c.attempt_id WHERE a.run_id=? AND c.state='running' LIMIT 1",
                (run_id,),
            ).fetchone()
            or db.execute(
                "SELECT 1 FROM work_scope_runs WHERE run_id=? AND status IN ('queued','running','waiting') LIMIT 1",
                (run_id,),
            ).fetchone()
        )

    def _work_delete_try(self, db, run_id):
        """Delete a try with everything that belongs to it; a real run is refused.

        Children go first: the delete triggers allow a row only while its try exists.
        """
        row = db.execute("SELECT mode FROM work_runs WHERE id=?", (run_id,)).fetchone()
        if not _is_try(row):
            _fail("try_required", "시험만 지울 수 있습니다.")
        attachments.clear_trial(db, run_id)
        attempts = "SELECT id FROM work_attempts WHERE run_id=?"
        db.execute(f"DELETE FROM work_review_revisions WHERE attempt_id IN ({attempts})", (run_id,))
        db.execute("DELETE FROM work_decisions WHERE run_id=?", (run_id,))
        db.execute(f"DELETE FROM work_job_claims WHERE attempt_id IN ({attempts})", (run_id,))
        db.execute("DELETE FROM work_scope_runs WHERE run_id=?", (run_id,))
        if self.has_tool_pins:
            db.execute("DELETE FROM work_shared_tool_pins WHERE run_kind='work' AND run_id=?", (run_id,))
        db.execute("DELETE FROM work_chat_links WHERE run_id=?", (run_id,))
        # Operation events of a try target the run or its attempts (read retries).
        db.execute(
            f"DELETE FROM work_operation_events WHERE target=? OR target IN ({attempts})", (run_id, run_id)
        )
        # Its execution receipts name the run and the attempt inside the stored
        # outcome; either is enough, so an outcome naming only its attempt goes
        # too. The receipts have no run column: one scan per chunk of ids.
        marks = ['"' + key + '"' for key in [run_id, *(item[0] for item in db.execute(attempts, (run_id,)))]]
        for start in range(0, len(marks), TRY_RECEIPT_CHUNK):
            chunk = marks[start : start + TRY_RECEIPT_CHUNK]
            db.execute(
                "DELETE FROM work_operation_receipts WHERE " + " OR ".join(["instr(outcome,?)>0"] * len(chunk)),
                chunk,
            )
        db.execute("DELETE FROM work_attempts WHERE run_id=?", (run_id,))
        db.execute("DELETE FROM work_jobs WHERE run_id=?", (run_id,))
        # Every workspace command stores its receipt with one audit row naming the run.
        db.execute(
            "DELETE FROM work_receipts WHERE (actor_id,request_id) IN (SELECT actor_id,request_id FROM work_audit WHERE target=?)",
            (run_id,),
        )
        db.execute("DELETE FROM work_audit WHERE target=?", (run_id,))
        db.execute("DELETE FROM work_runs WHERE id=? AND mode='try'", (run_id,))

    def _work_sweep_tries_inline(self, db):
        """try_open's share of the cleanup, inside try_open's write transaction.

        Bounded, and behind a savepoint: a failing deletion undoes only the
        sweep and never stops the opening. The background sweep retries.
        """
        db.execute("SAVEPOINT work_try_sweep")
        try:
            self._work_sweep_tries(db, self._work_clock(), TRY_SWEEP_OPEN_LIMIT)
        except Exception as error:
            db.execute("ROLLBACK TO work_try_sweep")
            logging.getLogger(__name__).warning("try_sweep_failed: %s", type(error).__name__)
        db.execute("RELEASE work_try_sweep")

    def _work_sweep_tries(self, db, now_seconds, limit):
        """Delete tries nobody wrote to for 24 hours (decision 10), skipping running ones."""
        removed = []
        for row in db.execute(
            "SELECT id,snapshot,updated_at FROM work_runs WHERE mode='try' ORDER BY created_at,id"
        ).fetchall():
            touched = (json.loads(row["snapshot"]).get("try") or {}).get("touched_at") or row["updated_at"]
            try:
                idle = now_seconds - datetime.fromisoformat(touched).timestamp() > TRY_IDLE_SECONDS
            except (TypeError, ValueError):
                idle = True
            if idle and not self._work_try_busy(db, row["id"]):
                self._work_delete_try(db, row["id"])
                removed.append(row["id"])
                if len(removed) >= limit:
                    break
        return removed

    def _work_touch_try(self, db, run_id):
        row = db.execute("SELECT snapshot FROM work_runs WHERE id=? AND mode='try'", (run_id,)).fetchone()
        if row:
            snapshot = json.loads(row["snapshot"])
            snapshot["try"]["touched_at"] = self._work_clock_text()
            db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), run_id))

    def _work_create_try(
        self,
        db,
        actor,
        groups,
        row,
        factory_id,
        window,
        skills,
        basis,
        previous_nodes=None,
        scope=None,
        editor=None,
    ):
        """A try of the saved draft, checked like start_run minus publication and
        the one-open-run rule: a try and real work never block each other."""
        definition = json.loads(row["draft"])
        if basis is not None and _draft_hash(definition) != basis:
            _fail("revision_conflict", "다른 변경이 있습니다. 최신 내용을 다시 확인해 주세요.")
        if definition.get("execution_scope") == "system":
            factory_id = ""
        if definition.get("execution_scope") == "factory" and not factory_id:
            _fail("factory_required", "시작할 공장을 선택해 주세요.")
        self._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "participant")
        errors, _ = definition_check(definition)
        # A setting of a field only the published version declares does not block the try.
        errors.extend(
            settings_errors(
                definition,
                db.execute(
                    "SELECT factory_id,values_json FROM work_settings WHERE workflow_id=? AND factory_id IN (?,?)",
                    (row["id"], "", factory_id),
                ),
                strict=False,
            )
        )
        if errors:
            _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
        factory = (
            db.execute(
                "SELECT * FROM work_factories WHERE id=? AND system_id=?", (factory_id, row["system_id"])
            ).fetchone()
            if factory_id
            else None
        )
        if factory_id and not factory:
            _fail("factory_not_found", "등록된 공장을 선택해 주세요.")
        attributes = json.loads(factory["attributes"]) if factory else {}
        attributes["factory_id"] = factory_id
        conditions = _factory_condition_results(definition, attributes)
        original_hash = _draft_hash(definition)
        execution_jobs = None
        inputs = {}
        snapshot = {"definition": definition, "condition_results": conditions}
        if editor is not None:
            # Resolve the requested graph against the saved definition under
            # the same write lock. Never take nodes or paths from the browser.
            pick = editor["editor_pick"]
            inputs = editor.get("inputs", {})
            if not isinstance(pick, dict) or not isinstance(inputs, dict):
                _fail("invalid_inputs", "실행 범위와 입력값을 확인하세요.")
            if pick.get("kind") == "all":
                routing.published_trial(snapshot, pick)
            else:
                inputs = routing.published_scope(self, db, groups, snapshot, pick, inputs)
                execution_jobs = frozenset(snapshot["unit84"]["keys"])
            fields = {
                field["id"]: field
                for node in definition["nodes"].values()
                if execution_jobs is None or node["id"] in execution_jobs
                for field in node.get("inputs", [])
                if field.get("scope", "run") == "run"
            }
            if not inputs.keys() <= fields.keys():
                _fail("invalid_inputs", "선택한 범위의 입력값을 확인하세요.")
            errors = self._work_input_errors(db, definition, list(fields.values()), inputs, False)
            if errors:
                _fail("invalid_inputs", "\n".join(errors))
        elif scope is not None:
            execution_jobs = routing.scope_draft(self, db, groups, definition, scope, conditions)
        api_errors = binding_errors(self, db, groups, definition, execution_jobs=execution_jobs)
        if api_errors:
            _fail("execution_not_ready", "\n".join(api_errors))
        active_definition = {
            "nodes": {
                job_id: node
                for job_id, node in definition["nodes"].items()
                if node["type"] == "j" and conditions[job_id] is not False
            }
        }
        # Real work may start before a tool is chosen; such a draft cannot be
        # tried, so no try is made (implementation contract, decision 3).
        unconnected = [
            f"{job_id}: 도구가 연결되지 않았습니다."
            for job_id, node in active_definition["nodes"].items()
            if tool_connection_required(node)
        ]
        if unconnected:
            _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(unconnected))
        if hasattr(self, "operations") and hasattr(self.operations, "validate_publication"):
            errors = self.operations.validate_publication(
                db,
                {**definition, "nodes": active_definition["nodes"]},
                actor,
                groups,
                authoring=False,
                factory_id=factory_id,
            )
            if errors:
                _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
        key, now, draft_hash = str(uuid4()), _now(), original_hash
        # '바뀜' marks the jobs that differ from this window's previous try.
        changed = (
            []
            if previous_nodes is None
            else sorted(
                job_id
                for job_id, node in definition["nodes"].items()
                if node["type"] == "j"
                and (job_id not in previous_nodes or _hash(previous_nodes[job_id]) != _hash(node))
            )
        )
        # Skills are pinned the way publication pins them, or jobs with skills
        # would fail with skill_version_changed.
        snapshot = {
            **snapshot,
            "definition": {**definition, "resource_versions": {"skills": skills}},
            "definition_hash": draft_hash,
            "factory": dict(factory) | {"attributes": attributes} if factory else None,
            "condition_results": conditions,
            "try": {
                "window": window,
                "draft_hash": draft_hash,
                "saved_at": views.draft_saved_at(db, row),
                "changed": changed,
                "touched_at": self._work_clock_text(),
            },
        }
        if scope is not None:
            snapshot["try"]["scope"] = scope
        if editor is None:
            routing.start(snapshot, scope)
        # A try is stored as cancelled so the previous program ignores it
        # (rollback); mode='try' is live here. Version 0 is never published.
        db.execute(
            "INSERT INTO work_runs VALUES(?,?,0,?,?,?,?,'try','cancelled',1,?,?,?,?,NULL)",
            (
                key,
                row["id"],
                row["system_id"],
                factory_id,
                _value(actor, "id"),
                _dump({"group_ids": []}),
                _dump(inputs),
                _dump(snapshot),
                now,
                now,
            ),
        )
        for job_id, node in definition["nodes"].items():
            if node["type"] == "j":
                condition = conditions[job_id]
                status = "excluded" if condition is False else "blocked" if condition is None else "pending"
                db.execute(
                    "INSERT INTO work_jobs VALUES(?,?,?,0,NULL,NULL,?)",
                    (
                        key,
                        job_id,
                        status,
                        routing.OUTSIDE
                        if job_id in snapshot.get("trial_scope", {}).get("outside", [])
                        else "공장 조건 미충족"
                        if condition is False
                        else "공장 속성 확인 필요"
                        if condition is None
                        else "",
                    ),
                )
        return self._work_run(db, actor, groups, key)

    def _work_try_command(self, db, actor, groups, body, skills, basis, evidence_access):
        window = self._work_try_window(body)
        if body["action"] == "try_open":
            row = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
            if body.get("system_id") not in (None, "", row["system_id"]):
                _fail(
                    "target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요."
                )
            self._work_sweep_tries_inline(db)
            draft = json.loads(row["draft"])
            existing = self._work_find_try(db, row["id"], draft, body, window)
            editor = body if "editor_pick" in body else None
            if editor is not None:
                _revision(body, row["revision"])
                if existing or "trial_scope" in body or body.get("draft_hash") != _draft_hash(draft):
                    _fail("revision_conflict", "초안이나 실행 범위가 바뀌었습니다. 다시 열어 주세요.")
            if existing:
                # Opened again in this window: kept as it is even if a newer save
                # exists (the screen offers to start over); only its cleanup waits.
                self._work_check_run(db, actor, groups, existing)
                self._work_touch_try(db, existing["id"])
                run = db.execute("SELECT * FROM work_runs WHERE id=?", (existing["id"],)).fetchone()
            else:
                run = self._work_create_try(
                    db,
                    actor,
                    groups,
                    row,
                    self._work_try_factory(draft, body),
                    window,
                    skills,
                    basis,
                    scope=body.get("trial_scope"),
                    editor=editor,
                )
        else:
            old = self._work_try_gate(
                db, actor, groups, self._work_run(db, actor, groups, body.get("run_id"), write=True), body
            )
            if not _is_try(old) or json.loads(old["snapshot"])["try"].get("published"):
                _run_not_found()
            row = self._work_definition(db, actor, groups, old["workflow_id"], True)
            if body.get("workflow_id") not in (None, "", row["id"]) or body.get("system_id") not in (
                None,
                "",
                row["system_id"],
            ):
                _fail(
                    "target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요."
                )
            if self._work_try_busy(db, old["id"]):
                _fail("try_running", "실행 중인 작업이 끝난 뒤 다시 해 주세요.")
            if json.loads(old["snapshot"])["try"].get("scope") != body.get("trial_scope"):
                _fail("target_mismatch", "다른 실행 범위입니다. 범위를 다시 선택하세요.")
            previous_nodes = json.loads(old["snapshot"])["definition"]["nodes"]
            # The new try runs where the current saved draft runs: a draft that
            # moved between system-wide and per-factory must not inherit the old
            # try's factory. A request without factory_id (earlier screens) keeps it.
            factory_id = self._work_try_factory(
                json.loads(row["draft"]), body if "factory_id" in body else {"factory_id": old["factory_id"]}
            )
            # In one transaction: a draft that cannot be tried keeps the old try.
            self._work_delete_try(db, old["id"])
            run = self._work_create_try(
                db,
                actor,
                groups,
                row,
                factory_id,
                window,
                skills,
                basis,
                previous_nodes,
                scope=body.get("trial_scope"),
            )
        return {
            "run_id": run["id"],
            "workflow_id": row["id"],
            "revision": run["revision"],
            "run": views.run(self, db, actor, groups, run, evidence_access),
        }

    async def try_state(self, user, body):
        """This window's try of a procedure for the editor (POST workspace/try).

        A read: no receipt, audit or touch. Managers only, since the draft is theirs.
        """
        try:
            actor, _, groups = await self._work_actor(user)
            if not isinstance(body, dict):
                _fail("invalid_command", "업무 명령을 확인해 주세요.")
            _public(body)
            window = self._work_try_window(body)
            if body.get("published") is True:
                # Published probes are scoped to the current participant and
                # window. This branch never reads or serializes a draft.
                def probe(db, actor, groups):
                    row = db.execute(
                        "SELECT * FROM work_runs WHERE id=? AND mode='try'", (body.get("run_id"),)
                    ).fetchone()
                    if not row or not json.loads(row["snapshot"])["try"].get("published"):
                        _run_not_found()
                    return self._work_try_gate(db, actor, groups, row, body)

                with self._db() as db:
                    found = probe(db, actor, groups)
                access = await self._work_evidence_access(actor, groups, found["id"])
                actor, _, groups = await self._work_actor(actor)
                with self._db() as db:
                    row = probe(db, actor, groups)
                    return {"ok": True, "try": views.run(self, db, actor, groups, row, access)}
            with self._db() as db:
                _, found = self._work_try_lookup(db, actor, groups, body, window)
            evidence_access = await self._work_evidence_access(actor, groups, found["id"]) if found else set()
            # Access may change during the evidence reads above.
            actor, _, groups = await self._work_actor(actor)
            with self._db() as db:
                row, found = self._work_try_lookup(db, actor, groups, body, window)
                view = views.run(self, db, actor, groups, found, evidence_access) if found else None
                published = db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                    (row["id"], row["published_version"]),
                ).fetchone()
                workflow = {key: row[key] for key in ("id", "revision", "published_version")}
                workflow.update(
                    views.draft_state(
                        db, row, json.loads(row["draft"]), json.loads(published[0]) if published else None
                    )
                )
            operations = await self.operations.state(
                actor, system_id=row["system_id"], run_id=found["id"] if found else "", allow_try=True
            )
            return {"ok": True, "try": view, "operations": operations, "workflow": workflow}
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "workspace_unavailable",
                    "message": "업무 저장 상태를 확인하지 못했습니다. 기존 자료를 초기화하지 않았습니다.",
                },
            }
