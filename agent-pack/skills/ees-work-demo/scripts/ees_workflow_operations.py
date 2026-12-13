"""Schedules and reviewed requests inside the existing workflow SQLite service.

This module does not contain an EES connector. A reviewed Native function is a
contract, never an arbitrary URL/program. Without a configured server adapter,
requests are explicitly blocked. Test transports are injected only by tests.
"""
from __future__ import annotations

import asyncio
from calendar import monthrange
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import hashlib
import inspect
import json
from pathlib import Path
import re
import secrets
import time
from urllib.parse import urlsplit
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .ees_workflow_authoring import WorkflowError
from . import ees_workflow_api_http as api_http
from .ees_workflow_definition import TOOL_CONNECTION_MESSAGE, tool_connection_required

INTENT_TTL = 120
LEASE_SECONDS = 30
TRY_SWEEP_SECONDS = 600
# Tries deleted per background sweep; each sweep runs in one write transaction.
TRY_SWEEP_LIMIT = 20
REQUEST_STATES = {"prepared", "approval_pending", "ready", "requested", "accepted", "running", "reported_complete", "effect_verified", "failed", "rejected", "unknown", "blocked"}
SECRET_KEY = re.compile(r"(^|_)(pat|password|secret|token|cookie|authorization|headers)($|_)", re.I)


def tool_examples():
    """Read-only authoring suggestions; never register or connect a tool."""
    return json.loads(Path(__file__).with_name("workflow_tool_examples.json").read_text(encoding="utf-8"))


def value(obj, key, default=None):
    return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(obj):
    return hashlib.sha256(dump(obj).encode()).hexdigest()


def fail(code, message="현재 권한·입력·버전을 다시 확인해 주세요."):
    raise WorkflowError(code, message)


def clean(value_, depth=0):
    """Reject secret fields, non-JSON numbers and unbounded input before storage."""
    if depth > 12:
        fail("input_too_deep")
    if isinstance(value_, dict):
        if any(not isinstance(key, str) or SECRET_KEY.search(key) for key in value_):
            fail("secret_input_forbidden", "인증 정보는 운영 환경의 서비스 연결에 설정해 주세요.")
        return {key: clean(item, depth + 1) for key, item in value_.items()}
    if isinstance(value_, list):
        if len(value_) > 1000:
            fail("input_too_large")
        return [clean(item, depth + 1) for item in value_]
    if value_ is None or type(value_) in (str, bool, int, float):
        try:
            if len(dump(value_)) > 100_000:
                fail("input_too_large")
        except (ValueError, TypeError):
            fail("input_invalid")
        return value_
    fail("input_invalid")


def identifier(raw):
    if not isinstance(raw, str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,200}", raw):
        fail("identifier_invalid")
    return raw


def schema_check(schema, inputs):
    """Bounded contract subset; no remote refs, executable predicates or coercion."""
    if not isinstance(schema, dict) or schema.get("type", "object") != "object" or not isinstance(inputs, dict):
        fail("request_schema_invalid")
    props = schema.get("properties", {})
    if not isinstance(props, dict) or set(inputs) - set(props):
        fail("request_arguments_invalid")
    if any(key not in inputs for key in schema.get("required", [])):
        fail("required_input", "필수 입력을 확인해 주세요.")
    types = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "array": list, "object": dict}
    for key, item in inputs.items():
        spec = props[key]
        kind = spec.get("type")
        if kind not in types or not isinstance(item, types[kind]) or (kind in ("integer", "number") and type(item) is bool):
            fail("request_arguments_invalid")
        if "enum" in spec and item not in spec["enum"]:
            fail("request_arguments_invalid")
        if isinstance(item, str) and (len(item) > spec.get("maxLength", 20000) or len(item) < spec.get("minLength", 0)):
            fail("request_arguments_invalid")
        if kind in ("integer", "number") and (item < spec.get("minimum", float("-inf")) or item > spec.get("maximum", float("inf"))):
            fail("request_arguments_invalid")
        if kind == "object":
            schema_check(spec, item)
        if kind == "array":
            if len(item) > spec.get("maxItems", 1000):
                fail("request_arguments_invalid")
            for element in item:
                schema_check({"properties": {"item": spec.get("items", {})}}, {"item": element})
    clean(inputs)


def validate_output_schema(schema, depth=0):
    """Validate the bounded JSON contract accepted by reviewed request tools."""
    allowed = {"type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "title", "description", "default"}
    kinds = {"object", "array", "string", "integer", "number", "boolean", "null"}
    if not isinstance(schema, dict) or depth > 12 or set(schema) - allowed or schema.get("type") not in kinds or depth == 0 and schema.get("type") != "object":
        fail("request_output_schema_invalid", "결과 형식은 지원하는 기본 JSON 객체 schema로 작성해 주세요.")
    clean(schema)
    kind = schema["type"]
    if any(key in schema and not isinstance(schema[key], str) for key in ("title", "description")):
        fail("request_output_schema_invalid")
    if "enum" in schema and (not isinstance(schema["enum"], list) or not schema["enum"]):
        fail("request_output_schema_invalid")
    for low, high in (("minimum", "maximum"), ("minLength", "maxLength"), ("minItems", "maxItems")):
        for key in (low, high):
            if key in schema and (type(schema[key]) not in (int, float) or key not in ("minimum", "maximum") and (type(schema[key]) is not int or schema[key] < 0)):
                fail("request_output_schema_invalid")
        if low in schema and high in schema and schema[low] > schema[high]:
            fail("request_output_schema_invalid")
    if kind == "object":
        props, required = schema.get("properties", {}), schema.get("required", [])
        if not isinstance(props, dict) or len(props) > 100 or not isinstance(required, list) or any(not isinstance(key, str) or key not in props for key in required) or len(set(required)) != len(required) or "additionalProperties" in schema and type(schema["additionalProperties"]) is not bool:
            fail("request_output_schema_invalid")
        for child in props.values():
            validate_output_schema(child, depth + 1)
    elif any(key in schema for key in ("properties", "required", "additionalProperties")):
        fail("request_output_schema_invalid")
    if kind == "array":
        validate_output_schema(schema.get("items"), depth + 1)
    elif "items" in schema:
        fail("request_output_schema_invalid")


def next_slot(rule, after):
    """Return the first local calendar slot strictly after a UTC timestamp.

    Ambiguous fall-back times use fold=0; nonexistent spring-forward local times
    are skipped. The time zone and calendar rule are explicit persisted values.
    """
    try:
        zone = ZoneInfo(rule["timezone"])
        anchor = datetime.fromisoformat(rule["anchor"])
        if anchor.tzinfo is not None:
            anchor = anchor.astimezone(zone).replace(tzinfo=None)
        frequency = rule["frequency"]
        interval = rule.get("interval", 1)
        if type(interval) is not int or not 1 <= interval <= 366:
            raise ValueError()
        if frequency not in ("daily", "weekly", "monthly"):
            raise ValueError()
        local_after = datetime.fromtimestamp(after, zone).replace(tzinfo=None)
        if frequency == "monthly":
            distance = (local_after.year - anchor.year) * 12 + local_after.month - anchor.month
            step = max(0, distance // interval - 1)
        else:
            days = interval * (7 if frequency == "weekly" else 1)
            step = max(0, (local_after - anchor).days // days - 1)
        for index in range(step, step + 400):
            if frequency == "monthly":
                month = anchor.year * 12 + anchor.month - 1 + interval * index
                year, month = divmod(month, 12)
                month += 1
                candidate = anchor.replace(year=year, month=month, day=min(anchor.day, monthrange(year, month)[1]))
            else:
                candidate = anchor + timedelta(days=days * index)
            aware = candidate.replace(tzinfo=zone, fold=0)
            stamp = aware.timestamp()
            if datetime.fromtimestamp(stamp, zone).replace(tzinfo=None) != candidate:
                continue
            if stamp > after:
                return stamp
    except (KeyError, TypeError, ValueError, OverflowError, ZoneInfoNotFoundError):
        fail("schedule_rule_invalid", "시간대·기준일·반복 주기를 확인해 주세요.")
    fail("schedule_rule_invalid")


def validate_schedule_definition(schedule, nodes):
    """Validate persisted authoring values without creating a reservation."""
    allowed = {"frequency", "interval", "timezone", "anchor", "weekday", "name_template", "stage_deadlines", "opening", "closing", "non_working_days", "catch_up"}
    if not isinstance(schedule, dict) or not isinstance(nodes, dict) or set(schedule) - allowed:
        fail("schedule_rule_invalid")
    data = clean(deepcopy(schedule))
    next_slot(data, 0)
    zone = ZoneInfo(data["timezone"])
    anchor = datetime.fromisoformat(data["anchor"])
    if anchor.tzinfo is not None:
        anchor = anchor.astimezone(zone)
    if "weekday" in data and (data["frequency"] != "weekly" or type(data["weekday"]) is not int or data["weekday"] != anchor.weekday()):
        fail("schedule_weekday_mismatch", "기준일과 반복 요일이 같아야 합니다.")
    template = data.get("name_template", "")
    if not isinstance(template, str) or len(template) > 160 or "{" in template.replace("{date}", "") or "}" in template.replace("{date}", ""):
        fail("schedule_name_invalid", "회차 이름의 {date}는 일정 기준일입니다. 업무 입력 날짜와 자동 연결되지 않습니다.")
    for key, supported in (("opening", ("on_schedule", "after_previous_closed")), ("closing", ("after_last_stage",)), ("non_working_days", ("notify_no_shift",)), ("catch_up", ("miss",))):
        if key in data and data[key] not in supported:
            fail("schedule_rule_invalid")
    deadlines = data.get("stage_deadlines", {})
    if not isinstance(deadlines, dict) or len(deadlines) > 100:
        fail("schedule_stage_deadlines_invalid")
    for stage, rule in deadlines.items():
        if stage not in nodes or not isinstance(nodes[stage], dict) or nodes[stage].get("type") != "t" or not isinstance(rule, dict) or set(rule) - {"offset_days", "end_offset_days"} or "offset_days" not in rule:
            fail("schedule_stage_deadlines_invalid")
        start, end = rule["offset_days"], rule.get("end_offset_days", rule["offset_days"])
        if type(start) is not int or type(end) is not int or not -366 <= start <= end <= 366:
            fail("schedule_stage_deadlines_invalid")
    return data


def validate_read_retry(job):
    """A published, explicit extra-read budget; absence retains one call."""
    policy = job.get("read_retry")
    if policy is None:
        return {"count": 0}
    from .ees_workflow_native import FUNCTIONS
    from .ees_workflow_shared_tools import PILOT_FUNCTIONS
    reference = job.get("tool_reference", job.get("execution", {}).get("reference", {}))
    verified_read = ((isinstance(reference, dict) and reference.get("function") in FUNCTIONS)
                     or job.get("shared_tool_id") in {'managed-' + name for name in PILOT_FUNCTIONS})
    if (not isinstance(policy, dict) or set(policy) != {"count", "deadline_seconds"}
            or type(policy.get("count")) is not int or not 0 <= policy["count"] <= 3
            or type(policy.get("deadline_seconds")) is not int or not 1 <= policy["deadline_seconds"] <= 300
            or job.get("mode") != "tool" or job.get("result_block") == "change_request"
            or not verified_read):
        fail("read_retry_invalid", "조회 재시도는 검증된 읽기 작업에만 0~3회, 전체 1~300초로 설정해 주세요.")
    return deepcopy(policy)


def schedule_cycle(schedule, stamp):
    """Calendar-date preview/snapshot; no holiday provider or date shifting."""
    rule = schedule.get("rule", schedule)
    local = datetime.fromtimestamp(stamp, ZoneInfo(rule["timezone"]))
    date = local.date().isoformat()
    template = rule.get("name_template", "")
    name = template or date
    name = name.replace("{date}", date)
    warnings = [{"code": "holiday_calendar_unconfigured", "message": "공휴일 달력 미연결 · 기한은 자동으로 옮기지 않습니다."}]
    deadlines = {}
    for key, offsets in rule.get("stage_deadlines", {}).items():
        start = local.date() + timedelta(days=offsets["offset_days"])
        end = local.date() + timedelta(days=offsets.get("end_offset_days", offsets["offset_days"]))
        deadlines[key] = {"start": start.isoformat(), "end": end.isoformat()}
        if start.weekday() >= 5 or end.weekday() >= 5:
            warnings.append({"code": "stage_deadline_weekend", "message": "단계 기한이 주말입니다. 담당자가 확인해 주세요. 날짜는 옮기지 않았습니다.", "stage_id": key, "start": start.isoformat(), "end": end.isoformat()})
    return {"date": date, "scheduled_at": stamp, "name": name, "stage_deadlines": deadlines, "warnings": warnings, "timezone": rule["timezone"], "holidays_checked": False}


def init_operations(db):
    required = {"work_tool_contracts", "work_operation_receipts", "work_operation_events", "work_external_requests", "work_request_intents", "work_schedules", "work_schedule_slots", "work_job_claims", "work_scope_runs"}
    existing = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    present = existing & required
    if present and present != required:
        fail("workspace_upgrade_required", "업무 실행 저장소 구조가 불완전합니다. 백업과 프로그램 버전을 확인해 주세요.")
    if "work_operations_schema" in existing:
        row = db.execute("SELECT version FROM work_operations_schema WHERE id=1").fetchone()
        if not row or row[0] != 1 or present != required:
            fail("workspace_upgrade_required", "지원하는 실행 저장소 버전과 백업을 확인해 주세요.")
    # Only a complete pre-marker development schema may be adopted. Missing
    # existing tables never become empty replacements or silent resets.
    db.execute("CREATE TABLE IF NOT EXISTS work_operations_schema(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL)")
    db.execute("INSERT OR IGNORE INTO work_operations_schema VALUES(1,1)")
    db.execute("CREATE TABLE IF NOT EXISTS work_tool_contracts(id TEXT PRIMARY KEY,system_id TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS work_operation_receipts(actor TEXT NOT NULL,request_id TEXT NOT NULL,payload_hash TEXT NOT NULL,outcome TEXT NOT NULL,PRIMARY KEY(actor,request_id))")
    db.execute("CREATE TABLE IF NOT EXISTS work_operation_events(id INTEGER PRIMARY KEY AUTOINCREMENT,target TEXT NOT NULL,actor TEXT NOT NULL,kind TEXT NOT NULL,created_at REAL NOT NULL,data TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS work_operation_target ON work_operation_events(target,id)")
    db.execute("CREATE TABLE IF NOT EXISTS work_external_requests(id TEXT PRIMARY KEY,run_id TEXT NOT NULL,job_id TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS work_request_run ON work_external_requests(run_id,id)")
    db.execute("CREATE TABLE IF NOT EXISTS work_request_intents(hash TEXT PRIMARY KEY,request_id TEXT NOT NULL,actor TEXT NOT NULL,binding TEXT NOT NULL,expires REAL NOT NULL,consumed INTEGER NOT NULL DEFAULT 0)")
    db.execute("CREATE TABLE IF NOT EXISTS work_schedules(id TEXT PRIMARY KEY,workflow_id TEXT NOT NULL,scope TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,enabled INTEGER NOT NULL,next_at REAL NOT NULL,data TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS work_schedule_slots(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL,workflow_id TEXT NOT NULL,scope TEXT NOT NULL,scheduled_at REAL NOT NULL,status TEXT NOT NULL,worker TEXT,lease REAL,data TEXT NOT NULL,UNIQUE(workflow_id,scope,scheduled_at))")
    db.execute("CREATE INDEX IF NOT EXISTS work_schedule_due ON work_schedules(enabled,next_at)")
    db.execute("CREATE INDEX IF NOT EXISTS work_schedule_queue ON work_schedule_slots(status,lease)")
    db.execute("CREATE INDEX IF NOT EXISTS work_schedule_history ON work_schedule_slots(schedule_id,scheduled_at)")
    db.execute("CREATE TABLE IF NOT EXISTS work_scope_runs(id TEXT PRIMARY KEY,run_id TEXT NOT NULL,actor TEXT NOT NULL,status TEXT NOT NULL,worker TEXT,lease REAL,data TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS work_scope_queue ON work_scope_runs(status,lease)")
    db.execute("CREATE INDEX IF NOT EXISTS work_scope_run ON work_scope_runs(run_id,id)")
    db.execute("CREATE TABLE IF NOT EXISTS work_job_claims(attempt_id TEXT PRIMARY KEY,actor TEXT NOT NULL,worker TEXT,lease REAL,state TEXT NOT NULL)")


class OperationsRuntime:
    def __init__(self, service, bridge=None, model=None, *, connector=None, clock=time.time, lease_seconds=LEASE_SECONDS):
        self.service, self.bridge, self.model, self.connector = service, bridge, model, connector
        self.clock, self.lease_seconds = clock, lease_seconds
        self.worker = str(uuid4())
        self.task = None
        self._closing = False
        self._try_swept_at = None
        with service._db(write=True) as db:
            init_operations(db)

    def configure(self, app=None):
        if self.bridge is None:
            from .ees_workflow_native import NativeBridge
            self.bridge = NativeBridge(self.service, app)
        elif app is not None and hasattr(self.bridge, "app"):
            self.bridge.app = app
        if self.model is None and app is not None:
            from .ees_workflow_model import NativeModelAdapter
            self.model = NativeModelAdapter(self.service, app)

    async def _actor(self, user):
        return await self.service._work_actor(user)

    def _scope(self, db, actor, groups, system, factory="", role="participant"):
        return self.service._work_authorize_scope(db, actor, groups, system, factory, role={"owner": "manager", "approver": "reviewer"}.get(role, role))

    def _event(self, db, target, actor, kind, detail):
        db.execute("INSERT INTO work_operation_events(target,actor,kind,created_at,data) VALUES(?,?,?,?,?)", (target, value(actor, "id", actor), kind, self.clock(), dump(clean(detail))))

    def _receipt(self, db, actor, body):
        key = identifier(body.get("request_id"))
        row = db.execute("SELECT * FROM work_operation_receipts WHERE actor=? AND request_id=?", (value(actor, "id"), key)).fetchone()
        if row:
            if row["payload_hash"] != digest(body):
                fail("request_conflict", "같은 요청 번호의 내용이 달라졌습니다.")
            return json.loads(row["outcome"])
        return None

    def _remember(self, db, actor, body, outcome):
        # Confirmation tokens are returned once only and are never stored in a
        # generic receipt or exposed through state/history retrieval.
        saved = {key: val for key, val in outcome.items() if key != "intent_token"}
        db.execute("INSERT INTO work_operation_receipts VALUES(?,?,?,?)", (value(actor, "id"), body["request_id"], digest(body), dump(saved)))
        return outcome

    @staticmethod
    def _revision(body, current):
        if type(body.get("expected_revision")) is not int or body["expected_revision"] != current:
            fail("revision_conflict", "다른 변경이 저장되었습니다. 최신 내용을 다시 확인해 주세요.")

    def _tool(self, db, tool_id):
        row = db.execute("SELECT data FROM work_tool_contracts WHERE id=?", (identifier(tool_id),)).fetchone()
        if not row:
            fail("tool_not_found")
        return json.loads(row[0])

    def _request(self, db, actor, groups, key, *, write=False):
        row = db.execute("SELECT data FROM work_external_requests WHERE id=?", (identifier(key),)).fetchone()
        if not row:
            fail("request_not_found")
        request = json.loads(row[0])
        self.service._work_run(db, actor, groups, request["run_id"], write=write)
        return request

    @staticmethod
    def _refuse_try_request(run):
        # A try never sends an EES change request: the shared account cannot
        # approve its own request, and a sent one would leave a try nobody can clear.
        if run is not None and run["mode"] == "try":
            fail("try_request_blocked", "시험에서는 변경 요청을 보내지 않아요.")

    def _save_request(self, db, request):
        db.execute("INSERT INTO work_external_requests VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,state=excluded.state,data=excluded.data", (request["id"], request["run_id"], request["job_id"], request["actor"], request["revision"], request["state"], dump(request)))

    def _api_operation(self, db, reference, groups):
        return self.service.api_catalog.resolve(db, reference['tool_id'], reference['version'], groups=groups)

    @staticmethod
    def _api_reference(binding):
        return {'kind': 'api', 'tool_id': binding['operation_id'], 'version': binding['version']}

    def _request_contract(self, db, groups, key, reference=None):
        if reference and reference.get('kind') == 'api':
            operation = self._api_operation(db, reference, groups)
            if operation['id'] != key or operation['method'] in api_http.READ_METHODS:
                fail('request_job_mismatch')
            return {'id': key, 'state': 'approved', 'revision': operation['version'], 'kind': 'request',
                    'operation': operation, 'reference': reference}
        return self._tool(db, key)

    async def _api_test(self, actor, groups, body):
        if value(actor, 'role') != 'admin': fail('admin_required', '관리자만 API 시험을 실행할 수 있습니다.')
        ref = {'tool_id': identifier(body.get('api_id')), 'version': body.get('version')}
        if type(ref['version']) is not int: fail('api_version_invalid')
        arguments = clean(body.get('arguments', {}))
        with self.service._db(write=True) as db:
            operation = self._api_operation(db, ref, groups)
            existing = self._receipt(db, actor, body)
            if existing is not None:
                api_http.authorize_service(operation, actor)
                return existing
            # Persist intent before crossing the HTTP boundary. An interrupted trial never repeats.
            self._remember(db, actor, body, {'ok':False, 'error':{'code':'api_trial_in_progress','message':'시험 응답을 기다리고 있습니다.'}})
        try:
            result = await api_http.invoke_http(operation, arguments, actor, preview=operation['method'] not in api_http.READ_METHODS)
            result = clean(result)
            outcome = {'ok':result['status'] in ('succeeded','partial','preview'), 'result':result}
        except WorkflowError as error:
            outcome = {'ok':False, 'error':{'code':error.code,'message':error.message}}
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            if value(actor, 'role') != 'admin': fail('admin_required')
            self._api_operation(db, ref, groups)
            if outcome.get("result"):
                api_http.authorize_service(operation,actor)
            self._event(db, ref['tool_id'], actor, 'api_test', {'version':ref['version'], 'status':outcome.get('result',{}).get('status','failed')})
            db.execute('UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?',
                       (dump(outcome), value(actor,'id'),body['request_id'],digest(body)))
        return outcome

    async def _inspect_reference(self, actor, reference, kind):
        if reference.get('kind') == 'api':
            _, _, groups = await self._actor(actor)
            with self.service._db() as db:
                operation = self._api_operation(db, reference, groups)
                api_http.authorize_service(operation,actor)
                return operation
        self.configure()
        if kind == "read":
            result = await self.bridge.inspect(actor, reference.get("tool_id", ""), reference.get("function", ""))
        else:
            result = await self.bridge.inspect_registered(actor, reference.get("tool_id", ""), reference.get("function", ""))
        if result["reference"] != reference:
            fail("native_version_changed")
        return result

    async def command(self, user, body):
        if not isinstance(body, dict):
            fail("command_invalid")
        actor, caps, groups = await self._actor(user)
        action = body.get("action")
        if isinstance(body.get("run_id"), str) and body["run_id"]:
            # A try answers only the window holding its key; to any other caller
            # it does not exist. Background workers do not come through here.
            with self.service._db() as db:
                run = self.service._work_try_gate(db, actor, groups, db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(), body)
            if run is not None and run["mode"] == "try":
                if action == "request_prepare":
                    self._refuse_try_request(run)
                if action in {"execute_scope", "shared_tool_accept_version"}:
                    fail("try_not_supported", "시험에서는 할 수 없어요.")
        if action == 'api_test':
            return await self._api_test(actor, groups, body)
        if str(action).startswith('api_'):
            return await self.service.api_catalog.command(actor, body)
        if self.service.confluence_guide and (str(action).startswith("tool_draft_")
                or action in {"tool_save", "tool_submit", "tool_review", "shared_tool_review",
                              "shared_tool_disable", "shared_tool_enable", "shared_tool_access"}):
            fail("tool_authoring_retired", "워크스페이스의 도구에서 사용할 API를 등록해 주세요.")
        if str(action).startswith("tool_draft_"):
            return await self.service.tool_drafts.command(actor, body)
        if action == "shared_tool_accept_version":
            return await self.service.shared_tools.accept_version(actor, body)
        if str(action).startswith("shared_tool_"):
            return await self.service.shared_tools.command(actor, body)
        if action == "schedule_preview":
            return self._schedule_preview(actor, groups, body)
        if action == "execute_scope":
            return await self._scope_command(actor, groups, body)
        if action == "execute_job":
            return await self.execute(actor, body)
        if action == "request_dispatch":
            return await self._dispatch(actor, groups, body)
        if action == "request_reconcile":
            return await self._reconcile(actor, groups, body)
        if action in {"tool_save", "tool_submit", "tool_review"}:
            return await self._tool_command(actor, groups, body)
        if action in {"schedule_save", "schedule_disable", "schedule_check"}:
            return await self._schedule_command(actor, groups, body)
        if action not in {"request_prepare", "request_approve", "request_intent", "request_cancel"}:
            fail("command_invalid")
        # Read current Native contract outside the write transaction, then
        # compare its stored revision again inside the atomic command.
        with self.service._db() as db:
            if action == "request_prepare":
                run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
                self._refuse_try_request(run)
                snapshot = self.service._work_snapshot(db, run, identifier(body.get('job_id')))
                binding = snapshot['job'].get('api_binding')
                reference = self._api_reference(binding) if binding else None
                tool = self._request_contract(db, groups, body.get('tool_contract_id') or (binding or {}).get('operation_id'), reference)
            else:
                request = self._request(db, actor, groups, body.get("external_request_id"), write=True)
                tool = self._request_contract(db, groups, request["tool_contract_id"], request["reference"])
                run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
                if action != "request_cancel":
                    self._refuse_try_request(run)
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester" if action != "request_approve" else "approver")
        await self._inspect_reference(actor, tool["reference"], tool["kind"])
        if 'operation' in tool:
            with self.service._db() as db:
                source_job = self.service._work_snapshot(db, run, body['job_id'] if action == 'request_prepare' else request['job_id'])
                _, _, records = self._api_arguments(db, run, source_job['job'], source_job['inputs'], tool['operation'])
            for record in records:
                await self.service._work_check_evidence(actor, record)
        actor, caps, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            current_run = self.service._work_run(db, actor, groups, run["id"], write=True)
            self._scope(db, actor, groups, current_run["system_id"], current_run["factory_id"], "approver" if action == "request_approve" else "requester")
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            current_tool = self._request_contract(db, groups, tool["id"], tool["reference"])
            if current_tool["revision"] != tool["revision"] or current_tool["state"] != "approved" or current_tool["kind"] not in {"request", "direct"}:
                fail("tool_review_required")
            run = self.service._work_run(db, actor, groups, run["id"], write=True)
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "approver" if action == "request_approve" else "requester")
            if action != "request_cancel":
                self._refuse_try_request(run)
            if action == "request_prepare":
                self._revision(body, run["revision"])
                job_id = identifier(body.get("job_id"))
                snapshot = self.service._work_snapshot(db, run, job_id)
                job = snapshot["job"]
                binding = job.get('api_binding') or {}
                if (binding.get('operation_id') or job.get("tool_contract_id") or (job.get("tool_reference") or {}).get("contract_id")) != tool["id"] or self._job_kind(job) != "request":
                    fail("request_job_mismatch")
                if binding.get("version",job.get("tool_contract_revision")) != tool["revision"]:
                    fail("tool_contract_changed", "게시된 도구 계약이 바뀌었습니다. 절차를 다시 검사·게시해 주세요.")
                required = job.get("approval_count", 0)
                if type(required) is not int or required not in (0, 1, 2):
                    fail("approval_count_invalid")
                inputs = self._arguments(job, snapshot.get("inputs", {})) if job.get("argument_bindings") else deepcopy(snapshot.get("inputs", {}))
                if "operation" not in tool and "inputs" in body and digest(clean(body["inputs"])) != digest(inputs):
                    fail("request_input_mismatch", "저장된 이번 입력과 요청 대상이 다릅니다. 값을 먼저 저장해 주세요.")
                source_hash = self._request_source_hash(db, run, snapshot, tool)
                if 'operation' in tool:
                    inputs, _, _ = self._api_arguments(db, run, job, snapshot['inputs'], tool['operation'])
                    if 'inputs' in body and clean(body['inputs']) != inputs: fail('request_input_mismatch')
                    # Validate the actual address/credentials before asking for confirmation.
                    api_http.prepare_request(tool['operation'], inputs, actor)
                else:
                    schema_check(tool["input_schema"], inputs)
                request_reason = body.get("request_reason", "")
                if not isinstance(request_reason, str) or len(request_reason) > 4000:
                    fail("request_reason_invalid", "요청 사유는 4,000자 이내의 글로 입력해 주세요.")
                previous = db.execute("SELECT data FROM work_external_requests WHERE run_id=? AND job_id=?", (run["id"], job_id)).fetchall()
                if any(json.loads(row[0])["state"] in {"requested", "accepted", "running", "reported_complete", "unknown"} for row in previous):
                    fail("previous_request_unresolved", "이전 요청의 접수·효과를 먼저 확인해 주세요. 자동 재요청하지 않습니다.")
                request = {"id": str(uuid4()), "run_id": run["id"], "job_id": job_id, "actor": value(actor, "id"), "revision": 1, "run_revision": run["revision"], "tool_contract_id": tool["id"], "tool_revision": tool["revision"], "reference": deepcopy(tool["reference"]), "input_hash": digest(inputs), "input_source_hash": source_hash, "inputs": inputs, "approval_count": required, "approvals": [], "state": "approval_pending" if required else "ready", "created_at": self.clock(), "effect_criterion": deepcopy(job.get("effect_criterion", {})), "correlation_id": str(uuid4()), "job_number": None, "reported_complete": False, "effect_verified": False, "connector_configured": self.connector is not None}
                request.update(request_reason=request_reason, execution_actor="EES Work" if tool["kind"] == "direct" else "EES")
                if 'operation' in tool: request['connector_configured'] = True
                if tool["kind"] == "direct": request["connector_configured"] = False
            else:
                request = self._request(db, actor, groups, request["id"], write=True)
                self._revision(body, request["revision"])
                current_snapshot = self.service._work_snapshot(db, run, request["job_id"])
                if request["input_source_hash"] != self._request_source_hash(db, run, current_snapshot, tool) or request["tool_revision"] != tool["revision"] or request["run_revision"] != run["revision"]:
                    fail("request_stale", "입력·작업·도구가 바뀌었습니다. 요청과 승인을 다시 준비해 주세요.")
                if action == "request_cancel":
                    if request["actor"] != value(actor, "id") or request["state"] not in {"ready", "approval_pending", "prepared"}:
                        fail("request_not_cancellable")
                    request["state"] = "rejected"
                    request["revision"] += 1
                elif action == "request_approve":
                    if request["actor"] == value(actor, "id"):
                        fail("self_approval_forbidden")
                    if request["state"] not in {"approval_pending", "ready"}:
                        fail("request_not_approvable")
                    if len(request["approvals"]) >= request["approval_count"]:
                        fail("approval_already_satisfied")
                    if value(actor, "id") in {row["actor"] for row in request["approvals"]}:
                        fail("approval_duplicate")
                    request["approvals"].append({"actor": value(actor, "id"), "at": self.clock(), "input_hash": request["input_hash"], "tool_revision": tool["revision"]})
                    request["state"] = "ready" if len(request["approvals"]) >= request["approval_count"] else "approval_pending"
                    request["revision"] += 1
                else:
                    if request["actor"] != value(actor, "id") or request["state"] != "ready":
                        fail("request_confirmation_not_ready")
                    token = secrets.token_urlsafe(32)
                    binding = self._binding(request)
                    db.execute("INSERT INTO work_request_intents(hash,request_id,actor,binding,expires) VALUES(?,?,?,?,?)", (digest(token), request["id"], value(actor, "id"), digest(binding), self.clock() + INTENT_TTL))
                    outcome = {"ok": True, "request": {**self._public_request(request), "inputs": deepcopy(request["inputs"])}, "intent_token": token, "expires_at": self.clock() + INTENT_TTL}
                    return self._remember(db, actor, body, outcome)
            self._save_request(db, request)
            self._event(db, request["id"], actor, action, {"revision": request["revision"], "state": request["state"]})
            return self._remember(db, actor, body, {"ok": True, "request": self._public_request(request)})

    @staticmethod
    def _binding(request):
        return {"action": "request_dispatch", "request_reason": request.get("request_reason", ""), **{key: request[key] for key in ("id", "actor", "revision", "run_revision", "tool_revision", "input_hash", "input_source_hash", "approvals", "state")}}

    @staticmethod
    def _public_request(request):
        return {key: deepcopy(val) for key, val in request.items() if key not in {"inputs", "reference"}}

    async def _tool_command(self, actor, groups, body):
        action = body["action"]
        if action == "tool_save":
            data = clean(body.get("tool", {}))
            kind = data.get("kind", "read")
            if kind not in {"read", "request", "direct"}:
                fail("tool_kind_invalid")
            system = identifier(data.get("system_id"))
            with self.service._db() as db:
                self._scope(db, actor, groups, system, role="owner")
            reference = data.get("reference", {})
            data["reference"] = reference
            checked = await self._inspect_reference(actor, reference, kind) if reference else {"schema": {"type": "object", "properties": {}, "required": []}}
            # Input declarations always come from the registered function. The
            # editor cannot add an arbitrary URL/shell argument to the schema.
            schema = checked["schema"]
            if data.get("input_schema", schema) != schema:
                fail("native_schema_mismatch")
            data["input_schema"] = schema
        else:
            with self.service._db() as db:
                data = self._tool(db, body.get("tool_contract_id"))
                self._scope(db, actor, groups, data["system_id"], role="owner")
            if not data.get("reference"):
                fail("tool_function_unconnected", "필요한 기능이 아직 연결되지 않았습니다. 연결된 기능을 고른 뒤 확인을 요청해 주세요.")
            checked = await self._inspect_reference(actor, data["reference"], data["kind"])
            if data["kind"] in {"request", "direct"} and data.get("status_function"):
                status_contract = await self.bridge.inspect_registered(actor, data["reference"]["tool_id"], data["status_function"])
                if action == "tool_review" and data.get("status_reference") != status_contract["reference"]:
                    fail("native_version_changed")
                data["status_reference"] = status_contract["reference"]
        actor, caps, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            self._scope(db, actor, groups, data["system_id"], role="owner")
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            key = identifier(data.get("id", body.get("tool_contract_id", str(uuid4()))))
            row = db.execute("SELECT data FROM work_tool_contracts WHERE id=?", (key,)).fetchone()
            previous = json.loads(row[0]) if row else None
            self._revision(body, previous["revision"] if previous else 0)
            if action != "tool_save" and (not previous or previous["revision"] != data["revision"]):
                fail("revision_conflict")
            if action == "tool_save":
                if previous and previous["system_id"] != data["system_id"]:
                    fail("tool_system_immutable")
                # These legacy values are no longer editable in the simple
                # form. Omission must not erase stored user data; neither
                # value configures execution or automatic reconciliation.
                for field in ("timeout_seconds", "completion_wait_seconds"):
                    if previous and field not in data and field in previous:
                        data[field] = deepcopy(previous[field])
                data = {**data, "id": key, "revision": (previous["revision"] if previous else 0) + 1, "state": "draft", "editor": value(actor, "id"), "updated_at": self.clock(), "reviewer": None}
            elif action == "tool_submit":
                data = previous
                guide_url = data.get("guide_url")
                if guide_url is None:
                    guide_url = ""
                if not isinstance(guide_url, str):
                    fail("guide_required", "가이드 문서는 http 또는 https 주소로 입력해 주세요.")
                if data["kind"] != "read" or guide_url.strip():
                    try:
                        guide = urlsplit(guide_url.strip())
                        valid_guide = guide.scheme in {"https", "http"} and bool(guide.netloc) and not guide.username and not guide.password
                    except ValueError:
                        valid_guide = False
                    if not valid_guide:
                        fail("guide_required", "담당자가 확인할 가이드 문서의 http 또는 https 주소를 입력해 주세요.")
                if data["kind"] in {"request", "direct"} and (not data.get("status_function") or not data.get("output_schema") or not data.get("responsible_user_id")):
                    fail("request_contract_incomplete", "EES 기능·상태 조회·결과 형식·담당자를 확인해 주세요.")
                if data["kind"] in {"request", "direct"}:
                    validate_output_schema(data["output_schema"])
                if data["kind"] == "direct": self._validate_direct_contract(data)
                if data["state"] not in {"draft", "rejected"}:
                    fail("tool_state_conflict")
                data["state"] = "review_requested"
                if data["kind"] in {"request", "direct"}:
                    data["status_reference"] = status_contract["reference"]
                data["revision"] += 1
            else:
                data = previous
                if data["state"] != "review_requested" or body.get("decision") not in {"approve", "reject"}:
                    fail("tool_state_conflict")
                if data["kind"] in {"request", "direct"} and data.get("responsible_user_id") != value(actor, "id"):
                    fail("responsible_reviewer_required")
                if data["kind"] in {"request", "direct"} and body["decision"] == "approve":
                    validate_output_schema(data.get("output_schema"))
                    if data["kind"] == "direct": self._validate_direct_contract(data)
                if data["kind"] == "read" and body["decision"] == "approve" and checked.get("state") != "allowed":
                    data["reference"] = self.bridge.store_approval(db, actor, data["reference"], body.get("evidence", ""))["reference"]
                data["state"] = "approved" if body["decision"] == "approve" else "rejected"
                data["reviewer"] = value(actor, "id")
                data["reviewed_at"] = self.clock()
                data["revision"] += 1
            db.execute("INSERT INTO work_tool_contracts VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,state=excluded.state,data=excluded.data", (key, data["system_id"], data["revision"], data["state"], dump(data)))
            self._event(db, key, actor, action, {"revision": data["revision"], "state": data["state"]})
            return self._remember(db, actor, body, {"ok": True, "tool": data})

    @staticmethod
    def _validate_direct_contract(tool):
        contract = tool.get("exception_contract")
        if (not isinstance(contract, dict) or not isinstance(contract.get("api_unavailable_reason"), str)
                or not contract["api_unavailable_reason"].strip() or contract.get("owner_user_id") != tool.get("responsible_user_id")
                or not isinstance(contract.get("account_reference"), str) or not contract["account_reference"].strip()
                or contract.get("least_privilege") is not True or not isinstance(contract.get("allowed_commands"), list)
                or not contract["allowed_commands"] or len(contract["allowed_commands"]) > 30):
            fail("direct_contract_incomplete", "API 미제공 사유·담당자 소유·허용 명령 ID·최소 권한 전용 계정 참조를 확인해 주세요.")
        for command in contract["allowed_commands"]:
            identifier(command)

    async def _approved_request(self, actor, groups, request_id):
        with self.service._db() as db:
            request = self._request(db, actor, groups, request_id, write=True)
            run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            tool = self._request_contract(db, groups, request["tool_contract_id"], request['reference'])
            snapshot = self.service._work_snapshot(db, run, request["job_id"])
            source_hash = self._request_source_hash(db, run, snapshot, tool)
            records = self._api_arguments(db, run, snapshot['job'], snapshot['inputs'], tool['operation'])[2] if 'operation' in tool else []
        for record in records:
            await self.service._work_check_evidence(actor, record)
        if request["input_source_hash"] != source_hash or tool["state"] != "approved" or tool["revision"] != request["tool_revision"] or request["run_revision"] != run["revision"]:
            fail("request_stale")
        await self._inspect_reference(actor, request["reference"], "request")
        if 'operation' not in tool:
            status_contract = await self.bridge.inspect_registered(actor, tool["reference"]["tool_id"], tool["status_function"])
            if status_contract["reference"] != tool.get("status_reference"):
                fail("native_version_changed")
        # Every approval must still be held by a distinct current approver.
        approvers = {}
        for approval in request["approvals"]:
            approver, _, members = await self._actor({"id": approval["actor"]})
            with self.service._db() as db:
                self._scope(db, approver, members, run["system_id"], run["factory_id"], "approver")
            if approval["actor"] == request["actor"] or approval["input_hash"] != request["input_hash"] or approval["tool_revision"] != request["tool_revision"]:
                fail("approval_stale")
            approvers[approval["actor"]] = approver, members
        if len(approvers) < request["approval_count"]:
            fail("approval_required")
        return request, tool, list(approvers.values())

    async def _check_api_request_evidence(self, actor, request):
        if request['reference'].get('kind') != 'api' or not request.get('attempt_id'):
            return
        with self.service._db() as db:
            attempt = db.execute('SELECT * FROM work_attempts WHERE id=?',(request['attempt_id'],)).fetchone()
        if not attempt: fail('evidence_access_required')
        await self.service._work_check_evidence(actor,dict(attempt))

    async def _dispatch(self, actor, groups, body):
        # Lost-response retry after dispatch returns the stored state without re-sending.
        with self.service._db() as db:
            prior = self._request(db, actor, groups, body.get('external_request_id'), write=True)
            self._refuse_try_request(db.execute("SELECT mode FROM work_runs WHERE id=?", (prior["run_id"],)).fetchone())
            cached = self._receipt(db, actor, body)
            if cached is not None and prior['reference'].get('kind') == 'api':
                api_http.authorize_service(self._api_operation(db, prior['reference'], groups),actor)
                run = self.service._work_run(db, actor, groups, prior['run_id'], write=True)
                self._scope(db, actor, groups, run['system_id'], run['factory_id'], 'requester')
                if prior['actor'] != value(actor,'id'): fail('request_actor_mismatch')
        if cached is not None and prior['reference'].get('kind') == 'api':
            await self._check_api_request_evidence(actor,prior)
            return {'ok':prior['state'] not in ('failed','rejected','unknown'),'request':self._public_request(prior)}
        if prior["actor"] != value(actor, "id"):
            fail("request_actor_mismatch")
        options_snapshot = await self.service._work_resolve_job_options(actor, prior["run_id"], prior["job_id"])
        actor, _, groups = await self._actor(actor)
        request, tool, approvers = await self._approved_request(actor, groups, prior['id'])
        with self.service._db(write=True) as db:
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            current = self._request(db, actor, groups, request["id"], write=True)
            latest_tool = self._request_contract(db, groups, request["tool_contract_id"], request["reference"])
            current_run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
            # Again before the attempt and the network I/O below (defense in depth).
            self._refuse_try_request(current_run)
            self._scope(db, actor, groups, current_run["system_id"], current_run["factory_id"], "requester")
            for reviewer, membership in approvers:
                self._scope(db, reviewer, membership, current_run["system_id"], current_run["factory_id"], "approver")
            self._revision(body, current["revision"])
            latest_snapshot = self.service._work_snapshot(db, current_run, request["job_id"])
            if request["input_source_hash"] != self._request_source_hash(db, current_run, latest_snapshot, tool) or latest_tool["state"] != "approved" or latest_tool["revision"] != request["tool_revision"] or current_run["revision"] != request["run_revision"] or current != request or current["state"] != "ready":
                fail("request_stale")
            intent = db.execute("SELECT * FROM work_request_intents WHERE hash=?", (digest(body.get("intent_token", "")),)).fetchone()
            if not intent or intent["consumed"] or intent["expires"] <= self.clock() or intent["request_id"] != request["id"] or intent["actor"] != value(actor, "id") or intent["binding"] != digest(self._binding(request)):
                fail("confirmation_expired", "요청 내용을 다시 확인해 주세요.")
            db.execute("UPDATE work_request_intents SET consumed=1 WHERE hash=?", (intent["hash"],))
            if tool["kind"] == "direct":
                request.update(state="blocked", reason="direct_executor_unconfigured", execution_actor="EES Work", revision=request["revision"] + 1)
                self._save_request(db, request)
                return self._remember(db, actor, body, {"ok": False, "request": self._public_request(request), "error": {"code": "direct_executor_unconfigured", "message": "담당자 소유의 허용 명령·전용 계정·효과 조회 연결을 확인해야 합니다. 직접 실행 연결은 아직 구성되지 않았습니다."}})
            if 'operation' in tool:
                api_http.prepare_request(tool['operation'], request['inputs'], actor)
            if self.connector is None and 'operation' not in tool:
                request.update(state="blocked", reason="ees_connector_unconfigured", revision=request["revision"] + 1)
                self._save_request(db, request)
                return self._remember(db, actor, body, {"ok": False, "request": self._public_request(request), "error": {"code": "ees_connector_unconfigured", "message": "실제 EES 기능·인증·상태 조회 연결을 설정한 뒤 요청할 수 있습니다."}})
            unresolved = db.execute("SELECT id FROM work_external_requests WHERE run_id=? AND job_id=? AND id<>? AND state IN ('requested','accepted','running','reported_complete','unknown')", (request["run_id"], request["job_id"], request["id"])).fetchone()
            if unresolved:
                fail("previous_request_unresolved")
            attempt = self.service._work_begin_attempt(db, actor, groups, request["run_id"], request["job_id"], request["run_revision"], options_snapshot=options_snapshot)
            if 'operation' in tool:
                inputs, sources, records = self._api_arguments(db,current_run,latest_snapshot['job'],latest_snapshot['inputs'],tool['operation'])
                attempt['snapshot'].update(arguments=inputs, argument_sources=sources, tool_reference=tool['reference'],
                    evidence_attempt_ids=[row['id'] for row in records],
                    source_references=[ref for row in records for ref in self.service._work_evidence_references(json.loads(row['snapshot']))])
                db.execute("UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",(dump(attempt['snapshot']),attempt['id']))
            request["attempt_id"] = attempt["id"]
            request.update(state="requested", requested_at=self.clock(), revision=request["revision"] + 1)
            self._save_request(db, request)
            self._event(db, request["id"], actor, "request_dispatch", {"state": "requested", "correlation_id": request["correlation_id"]})
            outcome = {"ok": True, "request": self._public_request(request)}
            self._remember(db, actor, body, outcome)
        # Durable request exists before network I/O. A timeout is UNKNOWN and
        # cannot enter this path again, even after a worker or browser restart.
        try:
            if 'operation' in tool:
                await self._check_api_request_evidence(actor,request)
                response = await api_http.invoke_http(tool['operation'], request['inputs'], actor, outputs=latest_snapshot['job']['api_binding']['outputs'], correlation_id=request['correlation_id'])
                await self._check_api_request_evidence(actor,request)
                actor, _, groups = await self._actor(actor)
                with self.service._db() as db:
                    run = self.service._work_run(db, actor, groups, request['run_id'], write=True)
                    self._scope(db, actor, groups, run['system_id'], run['factory_id'], 'requester')
                    api_http.authorize_service(self._api_operation(db, request['reference'], groups),actor)
                result = {'state': 'accepted' if response['status'] in ('succeeded','partial') else 'rejected' if response['status'] == 'failed' else 'unknown', 'api_result': clean(response)}
                if response.get('job_number'):
                    result['job_number'] = response['job_number']
            else:
                result = await self.connector.request(actor, deepcopy(tool), deepcopy(request["inputs"]), request["correlation_id"])
        except BaseException as error:
            self._observe(request["id"], "unknown", {"reason": "request_result_unknown"})
            if isinstance(error, asyncio.CancelledError):
                raise
        else:
            self._record_external(request["id"], result)
        with self.service._db() as db:
            result = self._request(db, actor, groups, request["id"])
        return {"ok": result["state"] not in {"failed", "rejected", "unknown"}, "request": self._public_request(result)}

    def _observe(self, request_id, state, details):
        if state not in REQUEST_STATES:
            fail("external_state_invalid")
        with self.service._db(write=True) as db:
            row = db.execute("SELECT data FROM work_external_requests WHERE id=?", (request_id,)).fetchone()
            request = json.loads(row[0])
            if request["state"] == "effect_verified" or (request["state"] == "failed" and request.get("reason") == "effect_criterion_not_met"):
                return  # A later poll cannot rewrite a settled effect observation/attempt.
            request.update(clean(details))
            request["state"] = state
            request["revision"] += 1
            request["observed_at"] = self.clock()
            self._save_request(db, request)
            if request.get("attempt_id") and state in {"effect_verified", "failed", "rejected"}:
                attempt = db.execute("SELECT status FROM work_attempts WHERE id=?", (request["attempt_id"],)).fetchone()
                if attempt and attempt[0] == "running":
                    status = "succeeded" if state == "effect_verified" else "failed"
                    result = {"status":status, "completeness":"complete", "external_request_id":request_id,
                              "reported_complete":request.get("reported_complete", False), "effect_verified":request.get("effect_verified", False),
                              "effect_evidence":request.get("effect_evidence", []), "reason":request.get("reason", "")}
                    if request['reference'].get('kind') == 'api':
                        projection = request.get('api_result',{})
                        for key in ('items','count','field_labels','http_status','source'):
                            if key in projection: result[key] = deepcopy(projection[key])
                        if projection.get('completeness'): result['completeness'] = projection['completeness']
                    self.service._work_finish_attempt(db,request['attempt_id'],status,result)
            if request.get("attempt_id") and state == "unknown":
                db.execute("UPDATE work_jobs SET status='unknown',revision=revision+1,reason='EES 요청 결과 확인 필요' WHERE run_id=? AND job_id=? AND current_attempt=?", (request["run_id"], request["job_id"], request["attempt_id"]))
            self._event(db, request_id, "EES", "request_observed", {"state": state, "revision": request["revision"], "observation": clean(details), "correlation_id": request["correlation_id"]})

    def _record_external(self, request_id, result):
        # The connector may report completion; effect verification is a second
        # server observation and never inferred from a transport 200/success.
        if not isinstance(result, dict) or result.get("state") not in {"accepted", "running", "reported_complete", "failed", "rejected", "unknown"}:
            self._observe(request_id, "unknown", {"reason": "ees_response_invalid"})
            return
        details = {key: clean(result[key]) for key in ("job_number", "external_reference", "reason") if key in result}
        if 'api_result' in result:
            details['api_result'] = clean(result['api_result'])
        if result["state"] == "reported_complete":
            details["reported_complete"] = True
        self._observe(request_id, result["state"], details)

    async def _reconcile(self, actor, groups, body):
        # Reconciliation never calls connector.request and never claims rollback.
        with self.service._db() as db:
            request = self._request(db, actor, groups, body.get("external_request_id"))
            tool = self._request_contract(db, groups, request["tool_contract_id"], request['reference'])
            run = self.service._work_run(db, actor, groups, request["run_id"])
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            if 'operation' in tool:
                if request['actor'] != value(actor,'id'): fail('request_actor_mismatch')
                if request['state'] not in ('requested','accepted','running','reported_complete','unknown','effect_verified'):
                    fail('api_request_not_dispatched', '접수한 요청의 상태를 확인할 수 있습니다.')
                api_http.observation_config(tool['operation'], actor)
            if tool["kind"] == "direct":
                fail("direct_executor_unconfigured", "직접 실행과 효과 조회 연결이 아직 구성되지 않았습니다.")
        await self._inspect_reference(actor, request["reference"], "request")
        await self._check_api_request_evidence(actor,request)
        with self.service._db(write=True) as db:
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            current = self._request(db, actor, groups, request["id"])
            self._revision(body, current["revision"])
            if current != request:
                fail("request_stale")
            self._remember(db, actor, body, {"ok": True, "request": self._public_request(request)})
        if tool["state"] != "approved" or tool["revision"] != request["tool_revision"]:
            fail("tool_review_required")
        if self.connector is None and "operation" not in tool:
            fail("ees_connector_unconfigured")
        try:
            actor, groups = await self._reconcile_access(actor, request, tool)
            if 'operation' in tool:
                result = await api_http.observe_http(tool['operation'],actor,request)
                await self._reconcile_access(actor,request,tool)
            else:
                result = await self.connector.status(actor, deepcopy(tool), request["correlation_id"], request.get("job_number"))
            self._record_external(request["id"], result)
            if isinstance(result, dict) and result.get("state") == "reported_complete":
                if not request.get("effect_criterion"):
                    self._observe(request["id"], "reported_complete", {"reason": "effect_criterion_required"})
                else:
                    actor, groups = await self._reconcile_access(actor, request, tool)
                    if 'operation' in tool:
                        observed = await api_http.observe_http(tool['operation'],actor,request,effect=True)
                        await self._reconcile_access(actor,request,tool)
                    else:
                        observed = await self.connector.effect(actor, deepcopy(tool), deepcopy(request["effect_criterion"]), request["correlation_id"])
                    if isinstance(observed, dict) and observed.get("satisfied") is True and observed.get("evidence"):
                        self._observe(request["id"], "effect_verified", {"reported_complete": True, "effect_verified": True, "effect_evidence": clean(observed["evidence"])})
                    elif isinstance(observed, dict) and observed.get("satisfied") is False and observed.get("evidence"):
                        self._observe(request["id"], "failed", {"reported_complete": True, "effect_verified": False, "effect_evidence": clean(observed["evidence"]), "reason": "effect_criterion_not_met"})
                    else:
                        self._observe(request["id"], "unknown", {"reported_complete": True, "effect_verified": False, "reason": "effect_observation_unknown"})
        except asyncio.CancelledError:
            raise
        except WorkflowError:
            raise
        except Exception:
            self._observe(request["id"], "unknown", {"reason": "ees_status_unavailable"})
        with self.service._db() as db:
            return {"ok": True, "request": self._public_request(self._request(db, actor, groups, request["id"]))}

    def _schedule_preview(self, actor, groups, body):
        with self.service._db() as db:
            row = self.service._work_definition(db, actor, groups, identifier(body.get("workflow_id")), manage=True)
            definition = clean(body.get("definition", json.loads(row["draft"])))
            if not isinstance(definition, dict) or definition.get("mode") != "periodic":
                fail("periodic_workflow_required")
            rule = validate_schedule_definition(definition.get("schedule", {}), definition.get("nodes", {}))
        after = body.get("after", self.clock())
        if isinstance(after, str):
            try:
                parsed = datetime.fromisoformat(after.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    fail("schedule_preview_time_invalid")
                after = parsed.timestamp()
            except (ValueError, TypeError):
                fail("schedule_preview_time_invalid")
        if type(after) not in (int, float):
            fail("schedule_preview_time_invalid")
        clean(after)
        preview = []
        for _ in range(2):
            after = next_slot(rule, after)
            preview.append(schedule_cycle(rule, after))
        return {"ok": True, "preview": preview, "warnings": preview[0]["warnings"], "activation": {"reservation_created": False, "requires_published_version": True, "requires_explicit_delegation": True}}

    async def _schedule_command(self, actor, groups, body):
        action = body["action"]
        if action == "schedule_save":
            supplied = clean(body.get("schedule", {}))
            key = identifier(supplied.get("id", str(uuid4())))
            workflow_id = identifier(supplied.get("workflow_id"))
            factory_id = str(supplied.get("factory_id", ""))
            rule = supplied.get("rule", {})
            first = next_slot(rule, self.clock() - 1)
            grace = supplied.get("grace_seconds", 300)
            if type(grace) is not int or not 0 <= grace <= 86400 or supplied.get("catch_up", "miss") != "miss":
                fail("schedule_rule_invalid")
            # A creator can authorize their own current Native identity only.
            # There is no administrator/shared credential fallback.
            if supplied.get("identity_user_id", value(actor, "id")) != value(actor, "id"):
                fail("schedule_identity_invalid")
            if type(supplied.get("delegated", False)) is not bool:
                fail("schedule_delegation_invalid")
            with self.service._db() as db:
                definition = db.execute("SELECT * FROM work_definitions WHERE id=?", (workflow_id,)).fetchone()
                if definition is None:
                    fail("workflow_not_found")
                system = definition["system_id"]
                self._scope(db, actor, groups, system, factory_id, "owner")
                version = supplied.get("version", definition["published_version"])
                version_row = db.execute("SELECT definition FROM work_versions WHERE workflow_id=? AND version=?", (workflow_id, version)).fetchone()
                if not version_row:
                    fail("published_version_required")
                definition_data = json.loads(version_row[0])
                if definition_data.get("mode") != "periodic":
                    fail("periodic_workflow_required")
                if definition_data.get("execution_scope") == "system": factory_id = ""
                if definition_data.get("execution_scope") == "factory" and not factory_id:
                    fail("factory_required", "예약할 공장을 선택해 주세요.")
                self._scope(db, actor, groups, system, factory_id, "owner")
            rule = validate_schedule_definition(rule, definition_data.get("nodes", {}))
            if type(supplied.get("lifecycle_enabled", False)) is not bool:
                fail("schedule_lifecycle_invalid")
            lifecycle = supplied.get("lifecycle_enabled", False)
            if lifecycle:
                published_rule = validate_schedule_definition(definition_data.get("schedule", {}), definition_data.get("nodes", {}))
                if rule != published_rule or not supplied.get("delegated") or not (published_rule.get("opening") or published_rule.get("closing")):
                    fail("schedule_lifecycle_invalid", "자동 회차 관리는 선택한 게시본의 일정과 명시적 실행 위임이 필요합니다.")
            jobs = supplied.get("job_ids", [])
            if not isinstance(jobs, list) or len(jobs) > 100 or any(not isinstance(key, str) or key not in definition_data.get("nodes", {}) or definition_data["nodes"][key].get("type") != "j" for key in jobs) or len(set(jobs)) != len(jobs):
                fail("schedule_jobs_invalid")
            model_identity, model_reason = None, ""
            if any(self._job_kind(definition_data["nodes"][key]) == "ai" for key in jobs):
                self.configure()
                try:
                    if self.model is None or not hasattr(self.model, "resolve"):
                        fail("model_required")
                    model_identity = await self.model.resolve(actor, str(supplied.get("model_id", "")))
                except WorkflowError as error:
                    model_reason = error.code
            # Requests always need a fresh human intent. A schedule can create
            # the cycle and notify the person; it cannot confirm an EES change.
            data = {"id": key, "workflow_id": workflow_id, "version": version, "system_id": system, "factory_id": factory_id, "scope": digest({"system_id": system, "factory_id": factory_id}), "identity_user_id": value(actor, "id"), "delegated": supplied.get("delegated", False), "authorized_by": value(actor, "id"), "authorized_at": self.clock(), "rule": deepcopy(rule), "catch_up": "miss", "grace_seconds": grace, "inputs": clean(supplied.get("inputs", {})), "sharing": clean(supplied.get("sharing", {"group_ids": []})), "job_ids": jobs, "model_id": model_identity["id"] if model_identity else str(supplied.get("model_id", "")), "model_identity": model_identity, "model_reason": model_reason, "next_at": first, "enabled": True}
            data["lifecycle_enabled"] = lifecycle
        else:
            key = identifier(body.get("schedule_id"))
            with self.service._db() as db:
                row = db.execute("SELECT data FROM work_schedules WHERE id=?", (key,)).fetchone()
                if not row:
                    fail("schedule_not_found")
                data = json.loads(row[0])
                self._scope(db, actor, groups, data["system_id"], data["factory_id"], "participant" if action == "schedule_check" else "owner")
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            self._scope(db, actor, groups, data["system_id"], data["factory_id"], "participant" if action == "schedule_check" else "owner")
            if action == "schedule_check" and data["identity_user_id"] != value(actor, "id") and not set(groups).intersection(data.get("sharing", {}).get("group_ids", [])):
                fail("schedule_not_found")
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            row = db.execute("SELECT data FROM work_schedules WHERE id=?", (key,)).fetchone()
            previous = json.loads(row[0]) if row else None
            self._revision(body, previous["revision"] if previous else 0)
            if action == "schedule_save":
                if not db.execute("SELECT 1 FROM work_definitions WHERE id=?", (data["workflow_id"],)).fetchone():
                    fail("workflow_not_found")
                if previous and (previous["workflow_id"] != data["workflow_id"] or previous["scope"] != data["scope"]):
                    fail("schedule_scope_immutable")
                # Editing a rule cannot alter already materialized slots.
                data["revision"] = (previous["revision"] if previous else 0) + 1
            else:
                data = previous
                data["revision"] += 1
                if action == "schedule_disable":
                    data["enabled"] = False
                else:
                    slot_id = identifier(body.get("slot_id"))
                    slot = db.execute("SELECT data,status FROM work_schedule_slots WHERE id=? AND schedule_id=?", (slot_id, key)).fetchone()
                    if not slot or slot["status"] not in {"missed", "blocked", "failed", "unknown"}:
                        fail("schedule_check_unavailable")
                    if json.loads(slot["data"]).get("acknowledged_by"):
                        fail("task_claimed")
                    db.execute("UPDATE work_schedule_slots SET data=json_set(data,'$.acknowledged_by',?,'$.acknowledged_at',?) WHERE id=?", (value(actor, "id"), self.clock(), slot_id))
                    self._event(db, slot_id, actor, "schedule_checked", {"schedule_id": key})
            db.execute("INSERT INTO work_schedules VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,enabled=excluded.enabled,next_at=excluded.next_at,data=excluded.data", (key, data["workflow_id"], data["scope"], data["identity_user_id"], data["revision"], int(data["enabled"]), data["next_at"], dump(data)))
            self._event(db, key, actor, action, {"revision": data["revision"]})
            return self._remember(db, actor, body, {"ok": True, "schedule": data})

    def _materialize(self):
        now = self.clock()
        count = 0
        with self.service._db(write=True) as db:
            # C12: scheduled time alone opens a cycle. The accepted legacy
            # opening label is no longer a gate, and saved snapshots stay intact.
            rows = db.execute("SELECT * FROM work_schedules WHERE enabled=1 AND next_at<=? ORDER BY next_at,id LIMIT 100", (now,)).fetchall()
            for row in rows:
                schedule = json.loads(row["data"])
                stamp = row["next_at"]
                # Bound one worker tick. A long outage is recorded in batches,
                # never silently collapsed into a new normal/success marker.
                for _ in range(100):
                    if stamp > now:
                        break
                    key = digest({"workflow": row["workflow_id"], "scope": row["scope"], "at": stamp})
                    status = "missed" if now - stamp > schedule["grace_seconds"] else "queued"
                    data = {"id": key, "schedule": deepcopy(schedule), "scheduled_at": stamp, "state": status, "run_id": None, "created_at": now, "workflow_id": row["workflow_id"], "schedule_id": row["id"], "reason": "scheduled_slot_missed" if status == "missed" else ""}
                    inserted = db.execute("INSERT OR IGNORE INTO work_schedule_slots VALUES(?,?,?,?,?,?,NULL,NULL,?)", (key, row["id"], row["workflow_id"], row["scope"], stamp, status, dump(data))).rowcount
                    count += inserted
                    if inserted:
                        self._event(db, key, "EES Work", "schedule_materialized", {"state": status, "scheduled_at": stamp, "schedule_id": row["id"]})
                    stamp = next_slot(schedule["rule"], stamp)
                schedule["next_at"] = stamp
                db.execute("UPDATE work_schedules SET next_at=?,data=? WHERE id=?", (stamp, dump(schedule), row["id"]))
        return count

    async def _close_cycles(self):
        """Opted-in lifecycle uses the existing human/unknown completion guard."""
        cursor = getattr(self, "_close_cursor", None)
        with self.service._db() as db:
            rows = db.execute("SELECT s.data AS schedule,l.data AS slot,l.id AS slot_id,l.scheduled_at,r.id AS run_id,r.revision FROM work_schedules s JOIN work_schedule_slots l ON l.schedule_id=s.id JOIN work_runs r ON r.id=json_extract(l.data,'$.run_id') WHERE s.enabled=1 AND json_extract(s.data,'$.lifecycle_enabled')=1 AND json_extract(s.data,'$.delegated')=1 AND json_extract(l.data,'$.schedule.rule.closing')='after_last_stage' AND r.status='open' AND r.mode<>'try' AND json_extract(l.data,'$.schedule.lifecycle_enabled')=1 AND NOT EXISTS (SELECT 1 FROM work_jobs j WHERE j.run_id=r.id AND j.status NOT IN ('completed','excluded','partial')) AND NOT EXISTS (SELECT 1 FROM work_external_requests e WHERE e.run_id=r.id AND e.state IN ('requested','accepted','running','reported_complete','unknown')) AND (? IS NULL OR (l.scheduled_at,l.id)>(?,?)) ORDER BY l.scheduled_at,l.id LIMIT 100", (cursor[0] if cursor else None, cursor[0] if cursor else 0, cursor[1] if cursor else '')).fetchall()
        # Native permission failures cannot be filtered in SQL. Advance this
        # bounded scanner too, then wrap; a revoked actor cannot starve others.
        self._close_cursor = (rows[-1]['scheduled_at'], rows[-1]['slot_id']) if rows else None
        for row in rows:
            schedule, slot = json.loads(row["schedule"]), json.loads(row["slot"])
            original = slot["schedule"]
            if not schedule.get("lifecycle_enabled") or not schedule.get("delegated") or original["rule"].get("closing") != "after_last_stage":
                continue
            try:
                actor, _, groups = await self._actor({"id": original["identity_user_id"]})
                with self.service._db() as db:
                    self._current_schedule(db, original)
                    self.service._work_run(db, actor, groups, row["run_id"], write=True)
                # The existing command checks every job, mandatory human
                # confirmation and unresolved external request atomically.
                await self.service.workspace_command(actor, {"action": "close_run", "run_id": row["run_id"], "expected_revision": row["revision"], "request_id": "cycle-close-" + digest([row["run_id"], row["revision"]])})
            except WorkflowError:
                continue

    def _claim_slot(self):
        now = self.clock()
        with self.service._db(write=True) as db:
            # An interrupted running read may have reached the external system.
            # Keep the attempt unknown; never convert lease expiry into success
            # or automatic duplicate dispatch.
            for row in db.execute("SELECT * FROM work_schedule_slots WHERE status='running' AND lease<?", (now,)).fetchall():
                data = json.loads(row["data"])
                data.update(state="unknown", reason="worker_lease_expired")
                db.execute("UPDATE work_schedule_slots SET status='unknown',worker=NULL,lease=NULL,data=? WHERE id=?", (dump(data), row["id"]))
                self._event(db, row["id"], "EES Work", "schedule_recovery", {"state": "unknown", "reason": "worker_lease_expired"})
            for row in db.execute("SELECT * FROM work_job_claims WHERE state='running' AND lease<?", (now,)).fetchall():
                self.service._work_finish_attempt(db, row["attempt_id"], "unknown", {"error": {"code": "worker_lease_expired"}})
                db.execute("UPDATE work_job_claims SET state='unknown',worker=NULL,lease=NULL WHERE attempt_id=?", (row["attempt_id"],))
            row = db.execute("SELECT * FROM work_schedule_slots WHERE status='queued' OR (status='waiting' AND json_extract(data,'$.next_due')<=?) ORDER BY scheduled_at,id LIMIT 1", (now,)).fetchone()
            if not row:
                return None
            data = json.loads(row["data"])
            data["state"] = "running"
            db.execute("UPDATE work_schedule_slots SET status='running',worker=?,lease=?,data=? WHERE id=?", (self.worker, now + self.lease_seconds, dump(data), row["id"]))
            self._event(db, row["id"], "EES Work", "schedule_claimed", {"state": "running"})
            return data

    def _finish_slot(self, key, status, **detail):
        with self.service._db(write=True) as db:
            row = db.execute("SELECT * FROM work_schedule_slots WHERE id=?", (key,)).fetchone()
            if not row or row["worker"] != self.worker or row["status"] != "running":
                return
            data = json.loads(row["data"])
            data.update(clean(detail))
            data.update(state=status, finished_at=self.clock())
            db.execute("UPDATE work_schedule_slots SET status=?,worker=NULL,lease=NULL,data=? WHERE id=?", (status, dump(data), key))
            self._event(db, key, "EES Work", "schedule_observed", {"state": status, "run_id": data.get("run_id"), "reason": data.get("reason", "")})

    async def _heartbeat(self, table, key_name, key):
        while True:
            await asyncio.sleep(max(.02, self.lease_seconds / 3))
            with self.service._db(write=True) as db:
                db.execute(f"UPDATE {table} SET lease=? WHERE {key_name}=? AND worker=?", (self.clock() + self.lease_seconds, key, self.worker))

    def enqueue_scope(self, db, actor, groups, run_id, node_id=None, expected_revision=None, request_id=None, model_identity=None, emergency=False):
        """Persist coordination only. All external calls reuse the J executor."""
        run = self.service._work_run(db, actor, groups, run_id, write=True)
        if run["mode"] == "try":
            # Stage and procedure runs go to the background worker, which has no window key.
            fail("try_not_supported", "시험에서는 할 수 없어요.")
        if not db.execute("SELECT 1 FROM work_definitions WHERE id=?", (run["workflow_id"],)).fetchone():
            fail("workflow_archived", "보관한 절차는 기존 회차의 작업을 개별 확인해 주세요.")
        if expected_revision is not None and run["revision"] != expected_revision:
            fail("revision_conflict")
        definition = json.loads(run["snapshot"])["definition"]
        nodes = definition["nodes"]
        if node_id is None:
            roots = [key for key, node in nodes.items() if node.get("type") == "p" and not node.get("parent")]
            if len(roots) != 1:
                fail("scope_invalid")
            node_id = roots[0]
        if node_id not in nodes or nodes[node_id].get("type") not in {"p", "t"}:
            fail("scope_invalid")
        jobs, pending = [], [node_id]
        while pending:
            key = pending.pop(0)
            if nodes[key].get("type") == "j":
                jobs.append(key)
            else:
                pending[0:0] = nodes[key].get("children", [])
        if not jobs or len(jobs) > 200:
            fail("scope_invalid")
        # 2026-11-02: a stage or procedure with a published-but-unconnected
        # tool job is not run at all, not even its other jobs.
        statuses = {row[0]: row[1] for row in db.execute("SELECT job_id,status FROM work_jobs WHERE run_id=?", (run_id,))}
        unconnected = [nodes[key].get("name") or key for key in jobs if statuses.get(key) not in {"completed", "excluded"} and tool_connection_required(nodes[key])]
        if unconnected:
            fail("tool_connection_required", "도구가 연결되지 않은 작업이 있어 실행할 수 없습니다: " + ", ".join(unconnected) + ". 워크스페이스에서 도구를 연결해 다시 게시하면 새로 시작하는 진행 건부터 실행할 수 있습니다.")
        for row in db.execute("SELECT data FROM work_scope_runs WHERE run_id=? AND status IN ('queued','running','waiting')", (run_id,)):
            existing = json.loads(row[0])
            if set(jobs).intersection(existing["job_ids"]):
                fail("scope_already_active", "같은 작업의 실행 조정이 이미 진행 중입니다.")
        key = "scope-" + str(uuid4())
        data = {"id": key, "run_id": run_id, "node_id": node_id, "actor_id": value(actor, "id"), "status": "queued", "job_ids": jobs, "emergency": bool(emergency), "model_identity": deepcopy(model_identity), "created_at": self.clock(), "observed_revision": run["revision"], "job_states": {}, "reason": ""}
        db.execute("INSERT INTO work_scope_runs VALUES(?,?,?,'queued',NULL,NULL,?)", (key, run_id, value(actor, "id"), dump(data)))
        self._event(db, key, actor, "scope_queued", {"run_id": run_id, "node_id": node_id, "emergency": bool(emergency)})
        return data

    async def _scope_command(self, actor, groups, body):
        self.configure()
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
        model_identity = None
        # Explicit model choice/default is resolved now, never selected silently
        # by a later worker. No model does not block independent read jobs.
        if self.model is not None and hasattr(self.model, "resolve"):
            try:
                model_identity = await self.model.resolve(actor, str(body.get("model_id") or ""))
            except WorkflowError:
                if body.get("model_id"):
                    raise
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            self.service._work_run(db, actor, groups, run["id"], write=True)
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            self._revision(body, run["revision"])
            scope = self.enqueue_scope(db, actor, groups, run["id"], body.get("node_id"), body.get("expected_revision"), body["request_id"], model_identity)
            return self._remember(db, actor, body, {"ok": True, "scope": scope})

    def _claim_scope(self):
        now = self.clock()
        with self.service._db(write=True) as db:
            for row in db.execute("SELECT * FROM work_scope_runs WHERE status='running' AND lease<?", (now,)).fetchall():
                data = json.loads(row["data"])
                data.update(status="unknown", reason="worker_lease_expired")
                db.execute("UPDATE work_scope_runs SET status='unknown',worker=NULL,lease=NULL,data=? WHERE id=?", (dump(data), row["id"]))
                self._event(db, row["id"], "EES Work", "scope_recovery", {"state": "unknown", "reason": "worker_lease_expired"})
            row = db.execute("SELECT s.* FROM work_scope_runs s JOIN work_runs r ON r.id=s.run_id WHERE s.status='queued' OR (s.status='waiting' AND (r.revision!=json_extract(s.data,'$.observed_revision') OR json_extract(s.data,'$.next_due')<=?)) ORDER BY json_extract(s.data,'$.created_at'),s.id LIMIT 1", (now,)).fetchone()
            if not row:
                return None
            data = json.loads(row["data"])
            data["status"] = "running"
            db.execute("UPDATE work_scope_runs SET status='running',worker=?,lease=?,data=? WHERE id=?", (self.worker, now+self.lease_seconds, dump(data), row["id"]))
            return data

    def _finish_scope(self, key, status, **detail):
        with self.service._db(write=True) as db:
            row = db.execute("SELECT * FROM work_scope_runs WHERE id=?", (key,)).fetchone()
            if not row or row["worker"] != self.worker or row["status"] != "running":
                return
            data = json.loads(row["data"])
            data.update(clean(detail))
            data.update(status=status, updated_at=self.clock())
            run = db.execute("SELECT revision FROM work_runs WHERE id=?", (row["run_id"],)).fetchone()
            data["observed_revision"] = run[0] if run else -1
            db.execute("UPDATE work_scope_runs SET status=?,worker=NULL,lease=NULL,data=? WHERE id=?", (status, dump(data), key))
            self._event(db, key, "EES Work", "scope_observed", {"state": status, "reason": data.get("reason", ""), "job_id": data.get("current_job_id")})

    async def _process_scope(self):
        scope = self._claim_scope()
        if scope is None:
            return False
        heartbeat = asyncio.create_task(self._heartbeat("work_scope_runs", "id", scope["id"]))
        try:
            actor, _, groups = await self._actor({"id": scope["actor_id"]})
            selected = None
            waiting, due_times, all_done = [], [], True
            with self.service._db() as db:
                run = self.service._work_run(db, actor, groups, scope["run_id"], write=True)
                for job_id in scope["job_ids"]:
                    row = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], job_id)).fetchone()
                    if row["status"] in {"completed", "excluded"} or self.service._work_partial_confirmed(db, run, row):
                        continue
                    all_done = False
                    snapshot = self.service._work_snapshot(db, run, job_id)
                    job = snapshot["job"]
                    if row["status"] in {"failed", "partial", "unknown", "blocked"} or row["current_attempt"]:
                        waiting.append("human_result_required")
                        continue
                    kind = self._job_kind(job)
                    if kind in {"human", "request"} or (scope["emergency"] and kind == "ai"):
                        waiting.append("human_command_required")
                        continue
                    if not self.service._work_dependencies_ready(db, run["id"], snapshot["definition"], job_id):
                        waiting.append("prerequisite_required")
                        continue
                    due = self.service._work_job_due(db, run, job) or self.clock()
                    if due > self.clock():
                        due_times.append(due)
                        continue
                    if kind == "ai" and not scope.get("model_identity"):
                        waiting.append("model_required")
                        continue
                    selected = job_id
                    break
            if all_done:
                self._finish_scope(scope["id"], "completed", reason="", next_due=None)
            elif selected is None:
                self._finish_scope(scope["id"], "waiting", reason=waiting[0] if waiting else "scheduled_time_required", next_due=min(due_times) if due_times else None)
            else:
                model_id = (scope.get("model_identity") or {}).get("id", "")
                outcome = await self.execute(actor, {"action": "execute_job", "run_id": run["id"], "job_id": selected, "expected_revision": run["revision"], "request_id": "scope-job-" + digest([scope["id"], selected]), "model_id": model_id}, scope_guard=scope)
                states = {**scope.get("job_states", {}), selected: outcome["attempt"]["status"]}
                self._finish_scope(scope["id"], "queued", job_states=states, current_job_id=selected, reason="", next_due=None)
        except asyncio.CancelledError:
            self._finish_scope(scope["id"], "unknown", reason="worker_stopped")
            raise
        except WorkflowError as error:
            self._finish_scope(scope["id"], "blocked", reason=error.code)
        except Exception:
            self._finish_scope(scope["id"], "unknown", reason="scope_execution_unknown")
        finally:
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
        return True

    def _sweep_tries(self):
        """At most every ten minutes, delete up to TRY_SWEEP_LIMIT tries untouched for 24 hours."""
        now = self.clock()
        if self._try_swept_at is not None and now - self._try_swept_at < TRY_SWEEP_SECONDS:
            return []
        self._try_swept_at = now
        with self.service._db() as db:
            if not db.execute("SELECT 1 FROM work_runs WHERE mode='try' LIMIT 1").fetchone():
                return []
        with self.service._db(write=True) as db:
            return self.service._work_sweep_tries(db, now, TRY_SWEEP_LIMIT)

    async def process_once(self):
        try:
            self._sweep_tries()
        except Exception as error:
            # Cleanup must never stop schedules; the next sweep retries.
            import logging
            logging.getLogger(__name__).warning("try_sweep_failed: %s", type(error).__name__)
        await self._close_cycles()
        scope_worked = await self._process_scope()
        materialized = self._materialize()
        slot = self._claim_slot()
        if not slot:
            return bool(materialized) or scope_worked
        heartbeat = asyncio.create_task(self._heartbeat("work_schedule_slots", "id", slot["id"]))
        try:
            schedule = slot["schedule"]
            if not schedule["delegated"]:
                self._finish_slot(slot["id"], "blocked", reason="schedule_delegation_required")
                return True
            actor, _, groups = await self._actor({"id": schedule["identity_user_id"]})
            with self.service._db() as db:
                self._scope(db, actor, groups, schedule["system_id"], schedule["factory_id"], "participant")
                self._current_schedule(db, schedule)
                definition = db.execute("SELECT revision FROM work_definitions WHERE id=?", (schedule["workflow_id"],)).fetchone()
            run_id = slot.get("run_id")
            if not run_id:
                result = await self.service.workspace_command(actor, {"action": "start_run", "workflow_id": schedule["workflow_id"], "version": schedule["version"], "factory_id": schedule["factory_id"], "inputs": schedule["inputs"], "sharing": schedule["sharing"], "mode": "periodic", "expected_revision": definition[0], "request_id": "slot-" + slot["id"]})
                if not result.get("ok"):
                    fail(result.get("error", {}).get("code", "schedule_start_failed"))
                run_id = result.get("run_id") or result["run"]["id"]
                # Persist the association before the first job. Existing slots
                # always keep this cycle and its immutable published version.
                with self.service._db(write=True) as db:
                    db.execute("UPDATE work_schedule_slots SET data=json_set(data,'$.run_id',?) WHERE id=? AND worker=?", (run_id, slot["id"], self.worker))
                    if schedule.get("lifecycle_enabled"):
                        row = db.execute("SELECT snapshot FROM work_runs WHERE id=?", (run_id,)).fetchone()
                        snapshot = json.loads(row[0])
                        if "cycle" not in snapshot:
                            snapshot["cycle"] = {**schedule_cycle(schedule, slot["scheduled_at"]), "schedule_id": schedule["id"], "schedule_revision": schedule["revision"], "version": schedule["version"], "rule": deepcopy(schedule["rule"])}
                            db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (dump(snapshot), run_id))
            states = deepcopy(slot.get("job_states", {}))
            pending_times = []
            for job_id in schedule["job_ids"]:
                if job_id in states:
                    continue
                actor, _, groups = await self._actor(actor)
                with self.service._db() as db:
                    self._current_schedule(db, schedule)
                    run = self.service._work_run(db, actor, groups, run_id, write=True)
                    snap = self.service._work_snapshot(db, run, job_id)
                    job = snap["job"]
                    due = self._job_due(slot["scheduled_at"], job.get("trigger", {}))
                    if due > self.clock():
                        pending_times.append(due)
                        continue
                    if self.clock() - due > schedule["grace_seconds"]:
                        states[job_id] = "missed"
                        continue
                    if self._job_kind(job) in {"human", "request"}:
                        states[job_id] = "blocked"
                        continue
                    ready = self.service._work_dependencies_ready(db, run_id, snap["definition"], job_id)
                    if not ready:
                        pending_times.append(min(due + schedule["grace_seconds"] + .001, self.clock() + 5))
                        continue
                outcome = await self.execute(actor, {"action": "execute_job", "run_id": run_id, "job_id": job_id, "expected_revision": run["revision"], "model_id": schedule["model_id"], "request_id": "slot-job-" + digest([slot["id"], job_id])}, schedule_guard=schedule)
                states[job_id] = outcome["attempt"]["status"]
            if pending_times:
                self._finish_slot(slot["id"], "waiting", run_id=run_id, job_states=states, next_due=min(pending_times))
            else:
                statuses = list(states.values())
                status = "failed" if any(item in {"failed", "partial", "unknown"} for item in statuses) else "missed" if "missed" in statuses else "blocked" if "blocked" in statuses else "succeeded"
                if not statuses:
                    status = "cycle_started"
                self._finish_slot(slot["id"], status, run_id=run_id, job_states=states)
        except asyncio.CancelledError:
            self._finish_slot(slot["id"], "unknown", reason="worker_stopped")
            raise
        except WorkflowError as error:
            self._finish_slot(slot["id"], "blocked", reason=error.code)
        except Exception:
            self._finish_slot(slot["id"], "unknown", reason="schedule_execution_unknown")
        finally:
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
        return True

    async def execute(self, user, body, *, schedule_guard=None, scope_guard=None):
        actor, _, groups = await self._actor(user)
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
            snapshot = self.service._work_snapshot(db, run, identifier(body.get("job_id")))
            # A retry budget cannot be checked before a tool is connected.
            if tool_connection_required(snapshot["job"]):
                fail("tool_connection_required", TOOL_CONNECTION_MESSAGE)
            policy = validate_read_retry(snapshot["job"])
            existing = self._receipt(db, actor, body)
        if not policy["count"] or existing is not None:
            # A repeated HTTP request/restart never restarts a retry budget.
            # _execute_once still checks current access before reading receipts.
            return await self._execute_once(actor, body, schedule_guard=schedule_guard, scope_guard=scope_guard)
        started = time.monotonic()
        deadline = started + policy["deadline_seconds"]
        current_body, guard, outcome = body, None, None
        for number in range(policy["count"] + 1):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            context = {"root_request_id": body.get("request_id"), "number": number,
                       "count": policy["count"], "deadline_seconds": policy["deadline_seconds"]}
            try:
                outcome = await asyncio.wait_for(self._execute_once(actor, current_body,
                    schedule_guard=schedule_guard, scope_guard=scope_guard,
                    retry_guard=guard, retry_context=context), timeout=remaining)
            except TimeoutError:
                # Cancellation records UNKNOWN in _execute_once's finally. No
                # further read is allowed after a missing/timed-out response.
                with self.service._db(write=True) as db:
                    receipt = self._receipt(db, actor, current_body)
                    if receipt is None:
                        fail("read_retry_deadline", "조회 제한 시간 안에 실행 준비를 마치지 못했습니다.")
                    attempt = db.execute("SELECT status,result FROM work_attempts WHERE id=?", (receipt["attempt"]["id"],)).fetchone()
                    # run_id as in every other execution outcome: deleting a try
                    # finds its receipts by it.
                    outcome = {"ok": False, "attempt": {"id": receipt["attempt"]["id"], "run_id": run["id"], "number": receipt["attempt"]["number"], "status": "unknown", "result": {"error": {"code": "read_retry_deadline"}}}}
                    self._event(db, receipt["attempt"]["id"], actor, "read_retry_timeout", {"recorded_status": attempt["status"], "deadline_seconds": policy["deadline_seconds"]})
                    db.execute("UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?", (dump(outcome), value(actor, "id"), current_body["request_id"], digest(current_body)))
            # Keep the original idempotency receipt tied to the latest recorded
            # attempt, including an unknown timeout; every attempt stays intact.
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?", (dump(outcome), value(actor, "id"), body["request_id"], digest(body)))
            attempt = outcome["attempt"]
            result = attempt.get("result", {})
            confirmed = (attempt["status"] == "failed" and result.get("status") == "failed"
                         and result.get("transport") == "failed" and result.get("failure_confirmed") is True)
            if not confirmed or number == policy["count"] or time.monotonic() >= deadline:
                break
            actor, _, groups = await self._actor(actor)
            with self.service._db() as db:
                run = self.service._work_run(db, actor, groups, run["id"], write=True)
                current = self.service._work_snapshot(db, run, snapshot["job"]["id"])
                # An amended input/setting/source starts a separate human
                # execution request, never the old automatic retry chain.
                if not self._retry_sources_match(db, run, current, attempt["snapshot"], attempt["id"]):
                    break
                # Already-defined business and scheduled grace deadlines also
                # stop further retries without changing the first call policy.
                due = current.get("deadline", {}).get("at")
                if due and datetime.fromisoformat(due.replace("Z", "+00:00")).timestamp() <= self.clock():
                    break
                if schedule_guard is not None:
                    slot = db.execute("SELECT scheduled_at FROM work_schedule_slots WHERE json_extract(data,'$.run_id')=? ORDER BY scheduled_at LIMIT 1", (run["id"],)).fetchone()
                    if slot and self.clock() > self._job_due(slot[0], current["job"].get("trigger", {})) + schedule_guard["grace_seconds"]:
                        break
                guard = {"snapshot": deepcopy(attempt["snapshot"]), "attempt_id": attempt["id"]}
                current_body = {**body, "expected_revision": run["revision"],
                    "request_id": "read-retry-" + digest([value(actor, "id"), body["request_id"], number + 1])}
        if outcome is None:
            fail("read_retry_deadline", "조회 제한 시간 안에 실행 준비를 마치지 못했습니다.")
        return outcome

    def _retry_sources_match(self, db, run, current, prior, previous_attempt_id):
        active = db.execute("SELECT current_attempt FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], current["job"]["id"])).fetchone()
        if not active or active[0] != previous_attempt_id:
            return False
        def sources(snapshot):
            # A run's revision increments for this attempt itself. Compare its
            # actual input bytes; keep shared-setting revisions exact.
            return {key: {field: value for field, value in source.items() if field != "revision" or source.get("scope") != "run"}
                    for key, source in snapshot.get("settings_sources", {}).items()}
        return (all(current.get(key) == prior.get(key) for key in ("definition", "job", "inputs", "deadline", "tool_reference", "factory", "condition_results", "version", "definition_hash"))
                and sources(current) == sources(prior)
                and self.service._work_sources_current(db, run, prior))

    async def _execute_once(self, user, body, *, schedule_guard=None, scope_guard=None, retry_guard=None, retry_context=None):
        actor, caps, groups = await self._actor(user)
        self.configure()
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
            snapshot = self.service._work_snapshot(db, run, identifier(body.get("job_id")))
            job = snapshot["job"]
            if tool_connection_required(job):
                fail("tool_connection_required", TOOL_CONNECTION_MESSAGE)
            self._check_read_contract(db, job)
        shared_pin = None
        if job.get("shared_tool_id"):
            shared_pin = await self.service.shared_tools.resolve(actor, job["shared_tool_id"], kind="work", run_id=run["id"])
        options_snapshot = await self.service._work_resolve_job_options(actor, run["id"], job["id"])
        kind = self._job_kind(job)
        skill_snapshots = await self._skills(actor, job, snapshot["definition"])
        if kind in {"human", "request"}:
            fail("human_command_required", "사람 작업은 직접 확인하고, EES 요청은 요청 확인 창에서 진행해 주세요.")
        reference = deepcopy(job.get("tool_reference", job.get("execution", {}).get("reference", snapshot.get("tool_reference"))))
        api_operation = None
        if job.get('api_binding'):
            reference = self._api_reference(job['api_binding'])
            with self.service._db() as db:
                api_operation = self._api_operation(db, reference, groups)
            if api_operation['method'] not in api_http.READ_METHODS:
                fail('request_confirmation_required', '상태 변경 API는 요청 확인 후 실행해 주세요.')
        if shared_pin:
            reference = deepcopy(shared_pin["reference"])
        if reference:
            reference.pop("contract_id", None)
        if kind == "tool":
            if not reference:
                fail("native_tool_required", "연결된 도구 정보를 찾지 못해 실행할 수 없습니다. 워크스페이스에서 이 작업의 도구 연결을 확인해 주세요.")
            if not api_operation and not self.service.shared_tools.authored.is_authored_reference(reference):
                await self.bridge.check(actor, reference)
            with self.service._db() as db:
                arguments, argument_sources, argument_records = (self._api_arguments(db, run, job, snapshot['inputs'], api_operation) if api_operation else self._resolve_arguments(db, run, job, snapshot["inputs"]))
            effective_arguments = (self.service.shared_tools.authored.validate_arguments(reference, arguments)
                if self.service.shared_tools.authored.is_authored_reference(reference) else None)
            for record in argument_records:
                await self.service._work_check_evidence(actor, record)
        elif kind == "ai":
            stored_results, evidence, records = {}, [], []
            source_references, source_decisions = [], {}
            with self.service._db() as db:
                # Include transitive declared prerequisites, never arbitrary
                # private jobs or another run's evidence.
                dependency_ids, todo = set(), list(self.service._work_prerequisite_jobs(snapshot["definition"], job["id"]))
                while todo:
                    dependency = todo.pop()
                    if dependency in dependency_ids:
                        continue
                    dependency_ids.add(dependency)
                    todo.extend(self.service._work_prerequisite_jobs(snapshot["definition"], dependency))
                for dependency in sorted(dependency_ids):
                    row = db.execute("SELECT a.* FROM work_jobs j JOIN work_attempts a ON a.id=j.current_attempt WHERE j.run_id=? AND j.job_id=?", (run["id"], dependency)).fetchone()
                    if row:
                        records.append(dict(row))
                        source_decisions[dependency] = [dict(item) for item in db.execute("SELECT item_id,verdict,note,actor_id,result_revision FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=?", (run["id"], dependency, row["id"]))]
            for record in records:
                await self.service._work_check_evidence(actor, record)
                source_snapshot = json.loads(record["snapshot"])
                source_references.extend(self.service._work_evidence_references(source_snapshot))
                saved_result = json.loads(record["result"])
                with self.service._db() as db:
                    source_job = db.execute('SELECT * FROM work_jobs WHERE run_id=? AND job_id=?', (run['id'], record['job_id'])).fetchone()
                    confirmed_partial = bool(source_job and self.service._work_partial_confirmed(db, run, source_job))
                if record["status"] != "succeeded" and not (record["status"] == "waiting_confirmation" and saved_result.get("amendment")) and not confirmed_partial and not (record["status"] == "partial" and job.get("result_block") == "ai_review" and job.get("dependency_policy") == "all_resolved"):
                    fail("evidence_required")
                stored_results.setdefault(record["job_id"], {})[record["id"]] = saved_result
                evidence.append({"job_id": record["job_id"], "call_id": record["id"]})
            if self.model is None:
                fail("model_unavailable")
            if schedule_guard is not None and not schedule_guard.get("model_identity"):
                fail("schedule_model_required", "예약 당시 선택한 실행 모델을 확인해 주세요.")
            model_id = str(body.get("model_id") or snapshot.get("model_id") or "")
            if hasattr(self.model, "resolve"):
                model_identity = await self.model.resolve(actor, model_id)
            else:
                model_identity = {"id": model_id}
            if not model_identity["id"]:
                fail("model_required")
            if schedule_guard is not None and model_identity != schedule_guard["model_identity"]:
                fail("model_configuration_changed")
            if scope_guard is not None and model_identity != scope_guard.get("model_identity"):
                fail("model_configuration_changed")
        else:
            fail("execution_kind_invalid")
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            self.service._work_run(db, actor, groups, run["id"], write=True)
            if api_operation:
                api_http.authorize_service(self._api_operation(db, reference, groups),actor)
            self._check_automatic_dispatch(db, actor, schedule_guard, scope_guard)
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                if api_operation or (shared_pin and self.service.shared_tools.authored.is_authored_reference(shared_pin['reference'])):
                    # A client disconnect or revoked access can stop the final
                    # response after the immutable attempt was persisted. Read
                    # that outcome; never replay a stale "running" receipt.
                    previous = db.execute('SELECT status,result FROM work_attempts WHERE id=? AND actor_id=?',
                        (receipt.get('attempt', {}).get('id'), value(actor, 'id'))).fetchone()
                    if previous and previous['status'] != 'running':
                        receipt = {**receipt, 'ok': previous['status'] in {'succeeded', 'partial'},
                            'attempt': {**receipt['attempt'], 'status': previous['status'], 'result': json.loads(previous['result'] or '{}')}}
                return receipt
            self._check_read_contract(db, job)
            if kind == "tool":
                current_arguments, current_sources, _ = (self._api_arguments(db, run, job, snapshot['inputs'], api_operation) if api_operation else self._resolve_arguments(db, run, job, snapshot["inputs"]))
                if current_arguments != arguments or current_sources != argument_sources:
                    fail("result_source_changed")
            if retry_guard is not None:
                current = self.service._work_snapshot(db, run, job["id"])
                if not self._retry_sources_match(db, run, current, retry_guard["snapshot"], retry_guard["attempt_id"]):
                    fail("read_retry_source_changed", "입력이나 근거가 바뀌어 자동 재조회를 중단했습니다.")
            attempt = self.service._work_begin_attempt(db, actor, groups, run["id"], job["id"], body.get("expected_revision"), inputs=body.get("inputs"), options_snapshot=options_snapshot)
            if retry_context is not None:
                attempt["snapshot"]["read_retry"] = deepcopy(retry_context)
            attempt["snapshot"]["skills"] = skill_snapshots
            if shared_pin:
                attempt["snapshot"]["shared_tool"] = (self.service.shared_tools.authored.describe_pin(db, shared_pin)
                    if self.service.shared_tools.authored.is_authored_reference(shared_pin["reference"]) else deepcopy(shared_pin))
                attempt["snapshot"]["tool_reference"] = deepcopy(shared_pin["reference"])
            if api_operation: attempt['snapshot']['tool_reference'] = reference
            if kind == "tool":
                attempt["snapshot"]["arguments"] = arguments
                if effective_arguments is not None:
                    attempt['snapshot']['effective_arguments'] = effective_arguments
                attempt["snapshot"]["argument_sources"] = argument_sources
                attempt["snapshot"]["source_references"] = [ref for record in argument_records for ref in self.service._work_evidence_references(json.loads(record["snapshot"]))]
                attempt["snapshot"]["evidence_attempt_ids"] = [record["id"] for record in argument_records]
            db.execute("UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'", (dump(attempt["snapshot"]), attempt["id"]))
            if kind == "ai":
                # Model identity is immutable per attempt. A restarted worker
                # cannot choose a newly available model in place of this one.
                attempt["snapshot"]["model"] = model_identity
                attempt["snapshot"]["source_references"] = source_references
                attempt["snapshot"]["evidence_attempt_ids"] = [record["id"] for record in records]
                db.execute("UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'", (dump(attempt["snapshot"]), attempt["id"]))
            db.execute("INSERT INTO work_job_claims VALUES(?,?,?,?,?)", (attempt["id"], value(actor, "id"), self.worker, self.clock() + self.lease_seconds, "running"))
            outcome = {"ok": True, "attempt": deepcopy(attempt)}
            self._remember(db, actor, body, outcome)
        heartbeat = asyncio.create_task(self._heartbeat("work_job_claims", "attempt_id", attempt["id"]))
        status, result = "unknown", {"error": {"code": "execution_result_unknown"}}

        def check_dispatch():
            if scope_guard is not None or schedule_guard is not None:
                with self.service._db() as db:
                    self._check_automatic_dispatch(db, actor, schedule_guard, scope_guard)

        try:
            if await self._skills(actor, job, snapshot["definition"]) != skill_snapshots:
                fail("skill_changed", "연결된 Native 지침의 권한·내용이 바뀌었습니다.")
            for record in (argument_records if kind == "tool" else records):
                await self.service._work_check_evidence(actor, record)
            if kind == "tool":
                with self.service._db() as db:
                    self._check_read_contract(db, job)
                if shared_pin:
                    await self.service.shared_tools.resolve(actor, job["shared_tool_id"], kind="work", run_id=run["id"])
                invoke = self.service.shared_tools.authored.invoke if self.service.shared_tools.authored.is_authored_reference(reference) else self.bridge.invoke
                if api_operation:
                    actor, _, groups = await self._actor(actor)
                    with self.service._db() as db:
                        self._api_guard(db, actor, groups, attempt, arguments, argument_sources)
                    check_dispatch()
                    result = await api_http.invoke_http(api_operation, arguments, actor, outputs=job['api_binding']['outputs'])
                    result = clean(result)
                    if job.get('result_block') == 'human_confirm':
                        for item in result['items']:
                            item['required'] = False
                else:
                    check_dispatch()
                    result = await invoke(actor, reference, arguments, {"run_id": run["id"], "job_id": job["id"], "call_id": attempt["id"], **({"shared_tool_id": job["shared_tool_id"], "shared_run_kind": "work"} if shared_pin else {})})

            elif job.get("result_block") in {"item_verdict", "ai_review"}:
                proposal_kind = "verdicts" if job["result_block"] == "item_verdict" else "report"
                principal = job.get("result_source_job_id")
                if proposal_kind == "verdicts" and principal not in stored_results:
                    fail("result_source_required")
                source_items = []
                if principal in stored_results:
                    source_items = next(iter(stored_results[principal].values())).get("items", [])
                if not isinstance(source_items, list) or any(not isinstance(item, dict) or "id" not in item for item in source_items):
                    fail("result_source_invalid")
                context = {"context_id": attempt["id"], "target_id": job["id"], "revision": attempt["number"], "kind": proposal_kind,
                           "model_identity": model_identity, "item_ids": [str(item["id"]) for item in source_items],
                           "source": {"results": stored_results, "human_decisions": source_decisions, "inputs": attempt["inputs"], "skills": skill_snapshots,
                                      "judgment_rules": {"judgments": deepcopy(job.get("judgments", snapshot["definition"].get("judgments", []))), "suggestion_rules": deepcopy(job.get("suggestion_rules", {})), "confirmation_notes": job.get("confirmation_notes", "")},
                                      "limitations": ["Attachment presence and access metadata do not prove document content or adequacy.", "This is an AI suggestion, not a human decision or a sent report."]}}
                check_dispatch()
                proposed = await self.model.propose(actor, model_identity["id"], context, job.get("instructions") or "Review only the supplied current evidence; preserve unknowns and human decisions. Do not infer document adequacy from metadata.")
                expected_context = {key: context[key] for key in ("context_id", "target_id", "revision", "kind")}
                if not isinstance(proposed, dict) or proposed.get("ok") is not True or proposed.get("context") != expected_context:
                    fail("model_result_invalid")
                proposal = proposed.get("proposal")
                result = {"status": "succeeded", "completeness": "complete", "actor": "AI", "model": deepcopy(model_identity), "context": expected_context, "proposal": clean(proposal), "is_proposal": True, "saved_decision": False, "sent": False, "evidence": evidence}
                if proposal_kind == "verdicts":
                    if not isinstance(proposal, list) or len(proposal) != len(source_items):
                        fail("model_result_invalid")
                    suggestions = {}
                    for item in proposal:
                        if (not isinstance(item, dict) or set(item) != {"item_id", "verdict", "reason"} or item["item_id"] not in context["item_ids"] or item["item_id"] in suggestions or item["verdict"] not in {"approved", "failed", "unknown", "action_required"} or not isinstance(item["reason"], str)):
                            fail("model_result_invalid")
                        suggestions[item["item_id"]] = item
                    result["items"] = [{**deepcopy(item), "ai_suggestion": suggestions[str(item["id"])]["reason"], "ai_proposal": deepcopy(suggestions[str(item["id"])])} for item in source_items]
                elif not isinstance(proposal, str) or len(proposal) > 100_000:
                    fail("model_result_invalid")
                else:
                    result["summary"] = proposal
            else:
                node = {"id": job["id"], "execution": {**job.get("execution", {}), "kind": "ai", "model_id": model_identity["id"], "evidence": evidence}}
                results = stored_results
                check_dispatch()
                result = await self.model.invoke(actor, node, {"run_id": run["id"], "model_identity": model_identity, "instructions": [job.get("instructions", "")], "skills": skill_snapshots}, results, attempt["inputs"])
                from .ees_workflow_contract import _evaluate_summary
                validation = _evaluate_summary(node["execution"], result, results)
                if validation["status"] != "succeeded":
                    result = {"status": "unknown", "completeness": "unknown", "error": {"code": "model_result_ungrounded"}}
            if not isinstance(result, dict):
                result = {"status": "unknown", "error": {"code": "result_invalid"}}
            status = result.get("status", "unknown")
            if status == "succeeded" and result.get("completeness") not in {"complete", "empty"}:
                status = "partial"
            if status not in {"succeeded", "failed", "partial", "unknown"}:
                status = "unknown"
        except asyncio.CancelledError:
            raise
        except WorkflowError as error:
            status, result = ('unknown' if error.code == 'api_io_unknown' else 'failed' if api_operation and error.code in ('api_result_mapping_invalid','api_response_invalid','api_response_too_large') else 'blocked'), {"error": {"code": error.code}}
        except Exception:
            status, result = "unknown", {"error": {"code": "execution_result_unknown"}}
        finally:
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
            # No await separates this Work CAS from persistence. Native already
            # rechecked the execution account after the worker returned.
            if api_operation:
                try:
                    actor, _, groups = await self._actor(actor)
                    for record in argument_records: await self.service._work_check_evidence(actor, record)
                except WorkflowError as error:
                    status, result = 'unknown', {'error':{'code':error.code}}
            final_check = getattr(result, 'check_current', None)
            if final_check:
                try:
                    await result.seal()
                except WorkflowError as error:
                    status, result = 'unknown', {'source': 'authored', 'status': 'unknown', 'completeness': 'unknown', 'items': [], 'count': 0, 'raw_result': None, 'error': {'code': error.code}}
            with self.service._db(write=True) as db:
                if api_operation:
                    try:
                        self._api_guard(db, actor, groups, attempt, arguments, argument_sources)
                    except WorkflowError as error:
                        status, result = 'unknown', {'error':{'code':error.code}}
                final_check = getattr(result, 'check_current', None)
                if final_check:
                    try:
                        final_check(db)
                    except WorkflowError as error:
                        status, result = 'unknown', {'source': 'authored', 'status': 'unknown', 'completeness': 'unknown', 'items': [], 'count': 0, 'raw_result': None, 'error': {'code': error.code}}
                claim = db.execute("SELECT * FROM work_job_claims WHERE attempt_id=?", (attempt["id"],)).fetchone()
                if claim["state"] == "running" and claim["worker"] == self.worker and claim["lease"] >= self.clock():
                    self.service._work_finish_attempt(db, attempt["id"], status, clean(result))
                    db.execute("UPDATE work_job_claims SET state=?,worker=NULL,lease=NULL WHERE attempt_id=?", (status, attempt["id"]))
                else:
                    status = "unknown"
        actor, _, groups = await self._actor(actor)
        await self.service._work_check_evidence(actor, {**attempt, "actor_id": value(actor, "id")})
        with self.service._db() as db:
            self.service._work_run(db, actor, groups, run["id"])
        # A valid partial read is a processed command, not a transport failure.
        # Its evidence/job status remains partial and still needs confirmation.
        outcome = {"ok": status in {"succeeded", "partial"}, "attempt": {**attempt, "status": status, "result": result}}
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?", (dump(outcome), value(actor, "id"), body["request_id"], digest(body)))
        return outcome

    def _api_arguments(self, db, run, job, inputs, operation):
        binding = job['api_binding']
        arguments, sources, records = {}, {}, []
        definition = json.loads(run['snapshot'])['definition']
        prerequisites = self.service._work_prerequisite_jobs(definition, job['id'])
        fields = {field['name']:field for field in operation['inputs']}
        for name, source in binding['inputs'].items():
            if name not in fields: fail('api_arguments_invalid')
            if 'constant' in source:
                arguments[name] = deepcopy(source['constant'])
            elif 'input' in source:
                if source['input'] in inputs: arguments[name] = inputs[source['input']]
            elif source.get('context') in ('system_id','factory_id'):
                arguments[name] = run[source['context']]
            else:
                spec = source.get('result') or {}
                if spec.get('job_id') not in prerequisites or spec.get('confirmed') is not True: fail('result_binding_invalid')
                row = db.execute('SELECT a.*,j.status AS business_status FROM work_jobs j JOIN work_attempts a ON a.id=j.current_attempt WHERE j.run_id=? AND j.job_id=?', (run['id'],spec['job_id'])).fetchone()
                if not row or row['business_status'] != 'completed' or row['status'] not in ('succeeded', 'waiting_confirmation'):
                    fail('confirmed_result_required')
                previous = json.loads(row['result'])
                if previous.get('completeness') not in ('complete','empty'): fail('complete_result_required')
                if json.loads(row['inputs']) != self.service._work_snapshot(db,run,spec['job_id'])['inputs']: fail('result_source_changed')
                chosen = [item for item in previous.get('items',[]) if item.get('selected',True) is not False]
                if row['status'] == 'waiting_confirmation':
                    # A list edit keeps the attempt in waiting_confirmation. The job and
                    # decisions for this exact revision record the user's confirmation.
                    if not previous.get('amendment') or definition['nodes'][spec['job_id']].get('result_block') != 'list_confirm':
                        fail('confirmed_result_required')
                    confirmed = {decision['item_id'] for decision in db.execute(
                        "SELECT item_id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=? AND result_revision=? AND verdict='completed'",
                        (run['id'], row['job_id'], row['id'], row['number']))}
                    if not chosen or confirmed != {item['id'] for item in chosen}:
                        fail('confirmed_result_required')
                if any(spec.get('field') not in item.get('row',{}) for item in chosen): fail('result_binding_invalid')
                values = [item['row'][spec['field']] for item in chosen]
                if len(values) == 1 and api_http._matches(values[0], fields[name]['type']): arguments[name] = values[0]
                elif fields[name]['type'] == 'array': arguments[name] = values
                else: fail('api_result_cardinality', '다음 작업의 입력으로 사용할 결과 한 건을 확정해 주세요.')
                sources[name] = {'job_id':row['job_id'], 'attempt_id':row['id'], 'result_hash':digest(previous)}
                records.append(dict(row))
        if any(field.get('required') and field['name'] not in arguments for field in fields.values()): fail('api_input_required')
        if any(not api_http._matches(val, fields[name]['type']) for name,val in arguments.items()): fail('api_input_type')
        return clean(arguments), sources, records

    def _request_source_hash(self, db, run, snapshot, tool):
        metadata = {'inputs':snapshot['inputs'], 'sources':snapshot['settings_sources']}
        if 'operation' in tool:
            values, sources, _ = self._api_arguments(db,run,snapshot['job'],snapshot['inputs'],tool['operation'])
            metadata.update(resolved=values, evidence=sources)
        return digest(metadata)

    def _api_guard(self, db, actor, groups, attempt, arguments, sources):
        run = self.service._work_run(db, actor, groups, attempt['run_id'], write=True)
        snapshot = self.service._work_snapshot(db, run, attempt['job_id'])
        previous = attempt['snapshot']
        operation = self._api_operation(db,previous['tool_reference'],groups)
        api_http.authorize_service(operation,actor)
        current, current_sources, records = self._api_arguments(db,run,snapshot['job'],snapshot['inputs'],operation)
        for record in records:
            source_ref = json.loads(record['snapshot']).get('tool_reference') or {}
            if source_ref.get('kind') == 'api':
                api_http.authorize_service(self._api_operation(db,source_ref,groups),actor)
        deadline = (snapshot.get('deadline_source') or {}).get('value')
        prior_deadline = (previous.get('deadline_source') or {}).get('value')
        # digest, not ==: Python treats [1] and [True] as equal, and a result read with the old value must not pass.
        if (digest(current) != digest(arguments) or current_sources != sources or snapshot['inputs'] != previous['inputs']
                or deadline != prior_deadline or not self.service._work_sources_current(db, run, previous)):
            fail('result_source_changed')
        claim = db.execute('SELECT c.*, a.status AS attempt_state, j.status AS job_state, j.current_attempt FROM work_job_claims c JOIN work_attempts a ON c.attempt_id=a.id JOIN work_jobs j ON j.run_id=a.run_id AND j.job_id=a.job_id WHERE c.attempt_id=?', (attempt['id'],)).fetchone()
        if (not claim or claim['state'] != 'running' or claim['worker'] != self.worker or claim['lease'] < self.clock()
                or claim['actor'] != value(actor,'id') or claim['attempt_state'] != 'running'
                or claim['job_state'] != 'running' or claim['current_attempt'] != attempt['id']):
            fail('scope_claim_lost')
        return operation

    def _resolve_arguments(self, db, run, job, inputs):
        bindings = job.get("argument_bindings", job.get("execution", {}).get("argument_bindings", {}))
        normal, sources, records = {}, {}, []
        definition = json.loads(run["snapshot"])["definition"]
        prerequisites = set(self.service._work_prerequisite_jobs(definition, job["id"]))
        for name, binding in bindings.items():
            if not isinstance(binding, dict) or set(binding) != {"result"}:
                normal[name] = binding
                continue
            spec = binding["result"]
            if (not isinstance(spec, dict) or set(spec) != {"job_id", "path", "value_field", "confirmed"} or spec["confirmed"] is not True or spec["job_id"] not in prerequisites or spec["path"] != ["items"] or spec["value_field"] != "id"):
                fail("result_binding_invalid")
            row = db.execute("SELECT a.*,j.status AS business_status FROM work_jobs j JOIN work_attempts a ON a.id=j.current_attempt WHERE j.run_id=? AND j.job_id=?", (run["id"], spec["job_id"])).fetchone()
            source_job = db.execute('SELECT * FROM work_jobs WHERE run_id=? AND job_id=?', (run['id'], spec['job_id'])).fetchone()
            confirmed_partial = bool(source_job and self.service._work_partial_confirmed(db, run, source_job))
            if not row or (row["business_status"] != "completed" and not confirmed_partial):
                fail("confirmed_result_required")
            result = json.loads(row["result"])
            if row["status"] != "succeeded" and not (row["status"] == "waiting_confirmation" and result.get("amendment")) and not confirmed_partial:
                fail("confirmed_result_required")
            items = result.get("items")
            if (result.get("completeness") not in {"complete", "empty"} and not confirmed_partial) or not isinstance(items, list):
                fail("complete_result_required")
            if json.loads(row["inputs"]) != self.service._work_snapshot(db, run, spec["job_id"])["inputs"]:
                fail("result_source_changed")
            selected = [item for item in items if isinstance(item, dict) and item.get("selected", True) is not False]
            ids = [str(item["id"]) for item in selected if "id" in item]
            if len(selected) != len([item for item in items if not isinstance(item, dict) or item.get("selected", True) is not False]) or len(ids) != len(selected) or len(set(ids)) != len(ids) or len(ids) > 50:
                fail("result_binding_invalid")
            normal[name] = {"constant": ids}
            decisions = [dict(item) for item in db.execute("SELECT item_id,verdict,result_revision FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=? ORDER BY item_id", (run["id"], spec["job_id"], row["id"]))]
            sources[name] = {"job_id": spec["job_id"], "attempt_id": row["id"], "result_revision": row["number"], "result_hash": digest(result), "ids": ids, "decisions_hash": digest(decisions)}
            records.append(dict(row))
        if job.get("shared_tool_id"):
            schema = self.service.shared_tools.get(db, job["shared_tool_id"])["input_schema"]
            if self.service.shared_tools.authored.is_key(job["shared_tool_id"]):
                pinned = db.execute("SELECT data FROM work_shared_tool_pins WHERE run_kind='work' AND run_id=? AND tool_id=?", (run['id'], job['shared_tool_id'])).fetchone()
                if not pinned:
                    fail('shared_tool_review_required')
                schema = self.service.shared_tools.authored.snapshot(db, json.loads(pinned[0])['reference'])['input_schema']
            normal = {name: binding for name, binding in normal.items() if not (isinstance(binding, dict) and set(binding) == {"input"} and binding["input"] not in inputs and name not in schema.get("required", []))}
        return self._arguments({"argument_bindings": normal}, inputs), sources, records

    @staticmethod
    def _arguments(job, inputs):
        bindings = job.get("argument_bindings", job.get("execution", {}).get("argument_bindings", {}))
        if not isinstance(bindings, dict):
            fail("argument_bindings_invalid")
        arguments = {}
        for name, field in bindings.items():
            if isinstance(field, str) and field in inputs:
                arguments[name] = deepcopy(inputs[field])
            elif isinstance(field, dict) and set(field) == {"input"} and field["input"] in inputs:
                arguments[name] = deepcopy(inputs[field["input"]])
            elif isinstance(field, dict) and set(field) == {"constant"}:
                arguments[name] = deepcopy(field["constant"])
            else:
                fail("argument_input_missing")
        return arguments

    async def state(self, user, system_id="", run_id="", *, allow_try=False):
        # allow_try: only try_state, which checked the window key, reads a try here.
        actor, caps, groups = await self._actor(user)
        tools, all_tools, schedules, slots, requests, scopes = [], [], [], [], [], []
        request_records = []
        reviewer_ids = {value(actor, "id")} if value(actor, "role") == "admin" else set()
        with self.service._db() as db:
            for row in db.execute("SELECT principal_id,roles FROM work_access WHERE principal_kind='user' AND active=1 AND (?='' OR system_id=?)", (system_id, system_id)):
                if "manager" in json.loads(row["roles"]):
                    reviewer_ids.add(row["principal_id"])
            contracts = () if self.service.confluence_guide else db.execute("SELECT data FROM work_tool_contracts ORDER BY id")
            for row in contracts:
                item = json.loads(row[0])
                try:
                    self._scope(db, actor, groups, item["system_id"])
                except WorkflowError:
                    continue
                # Keep authorized contracts available for scope switching;
                # catalog filtering and procedure pickers use their own scope.
                all_tools.append(item)
                if not system_id or item["system_id"] == system_id:
                    tools.append(item)
            active_schedules = "SELECT data FROM work_schedules"
            if self.service.confluence_guide:
                active_schedules += " WHERE workflow_id IN (SELECT id FROM work_definitions)"
            for row in db.execute(active_schedules + " ORDER BY next_at,id"):
                item = json.loads(row[0])
                if system_id and item["system_id"] != system_id:
                    continue
                if item["identity_user_id"] != value(actor, "id") and not set(groups).intersection(item.get("sharing", {}).get("group_ids", [])):
                    continue
                try:
                    self._scope(db, actor, groups, item["system_id"], item["factory_id"])
                except WorkflowError:
                    continue
                schedules.append(item)
                for slot in db.execute("SELECT data FROM work_schedule_slots WHERE schedule_id=? ORDER BY scheduled_at DESC LIMIT 100", (item["id"],)):
                    data = json.loads(slot[0])
                    slots.append({**{key: val for key, val in data.items() if key != "schedule"}, "factory_id": item["factory_id"], "workflow_id": item["workflow_id"]})
            if run_id:
                (self.service._work_run if allow_try else self.service._work_real_run)(db, actor, groups, run_id)
                scopes = [json.loads(row[0]) for row in db.execute("SELECT data FROM work_scope_runs WHERE run_id=? ORDER BY id", (run_id,))]
                for scope in scopes:
                    scope.pop("model_identity", None)
                for row in db.execute("SELECT data FROM work_external_requests WHERE run_id=? ORDER BY id", (run_id,)):
                    record = json.loads(row[0])
                    public = self._public_request(record)
                    public["events"] = [{"state": json.loads(event["data"]).get("state", event["kind"]), "kind": event["kind"], "actor": event["actor"], "created_at": event["created_at"]} for event in db.execute("SELECT * FROM work_operation_events WHERE target=? ORDER BY id", (record["id"],))]
                    request_records.append((record, public))
        self.configure()
        for record, public in request_records:
            try:
                if record['reference'].get('kind') == 'api':
                    if record['actor'] != value(actor,'id'):
                        fail('evidence_access_required')
                    await self._check_api_request_evidence(actor,record)
                await self._inspect_reference(actor, record["reference"], "request")
                public["inputs"] = deepcopy(record["inputs"])
            except WorkflowError:
                public.pop("effect_evidence", None)
                public.pop("api_result", None)
                public["evidence_access_required"] = True
            requests.append(public)
        reviewers = []
        for reviewer_id in sorted(reviewer_ids):
            try:
                reviewer, _, reviewer_groups = await self._actor({"id": reviewer_id})
                with self.service._db() as db:
                    if system_id:
                        self._scope(db, reviewer, reviewer_groups, system_id, role="owner")
                reviewers.append({"id": reviewer_id, "name": value(reviewer, "name", reviewer_id)})
            except WorkflowError:
                continue
        native_functions = []
        self.configure()
        if not self.service.confluence_guide and hasattr(self.bridge, "registered_capabilities"):
            native_functions = await self.bridge.registered_capabilities(actor)
        models = []
        if self.model is not None and hasattr(self.model, "available"):
            models = await self.model.available(actor)
        actionable = [{"id": item["id"], "kind": "schedule_attention", "state": item["state"], "run_id": item.get("run_id"), "scheduled_at": item["scheduled_at"], "reason": item.get("reason", ""), "schedule_id": item.get("schedule_id")} for item in slots if item["state"] in {"failed", "missed", "blocked", "unknown"} and not item.get("acknowledged_by")]
        automatic = {}
        for slot in sorted(slots, key=lambda row: row["scheduled_at"]):
            state = slot["state"]
            if state in {"cycle_started", "waiting"} and not slot.get("job_states"):
                continue
            state = "failed" if state in {"failed", "blocked", "unknown"} else "missed" if state == "missed" else "running" if state in {"queued", "running"} else "succeeded" if state == "succeeded" else None
            if state is not None:
                automatic[(slot["workflow_id"], slot["factory_id"])] = {"workflow_id": slot["workflow_id"], "factory_id": slot["factory_id"], "status": state, "scheduled_at": slot["scheduled_at"]}
        can_author_direct = value(actor, "role") == "admin" or any(item["id"] == value(actor, "id") for item in reviewers)
        shared_tool_access = await self.service.shared_tools.run_access(actor, run_id) if run_id else {}
        legacy = {"tools": tools, "all_tools": all_tools, "native_functions": native_functions,
                  "tool_drafts": [], "tool_import_sources": [], "tool_examples": [], "shared_tools": []}
        if not self.service.confluence_guide:
            legacy.update(await self._legacy_authoring_state(actor))
        if shared_tool_access or not self.service.confluence_guide:
            from .ees_workflow_shared_tools import MESSAGES
            legacy["shared_tool_messages"] = deepcopy(MESSAGES)
        catalog = await self.service.api_catalog.state(actor)
        return {"confluence_guide": self.service.confluence_guide, "api_catalog": catalog, **legacy, "shared_tool_access": shared_tool_access, "ok": True, "scope_runs": scopes, "can_author_direct": can_author_direct, "reviewers": reviewers, "schedules": schedules, "slots": slots, "automatic_statuses": list(automatic.values()), "actionable": actionable, "requests": requests, "models": models, "show_model_selector": len(models) > 1, "model_configured": bool(models), "ees_connector_configured": self.connector is not None}

    async def _legacy_authoring_state(self, actor):
        shared_notice = ""
        try:
            shared_tools = await self.service.shared_tools.list(actor)
        except Exception as error:
            import logging
            import traceback
            locations = [f"{frame.name}:{frame.lineno}" for frame in traceback.extract_tb(error.__traceback__)]
            logging.getLogger(__name__).warning("shared_tool_state_unavailable: %s at %s", type(error).__name__, " > ".join(locations))
            shared_tools, shared_notice = [], "공용 도구 목록을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."
        tool_drafts = await self.service.tool_drafts.summaries(actor)
        tool_import_sources = await self.service.tool_drafts.sources(actor)
        tool_scope_factories = []
        if value(await self.service._user(actor), "role") != "admin":
            tool_drafts, tool_import_sources = [], []
        else:
            with self.service._db() as db:
                tool_scope_factories = [dict(row) for row in db.execute("SELECT id,name,system_id FROM work_factories ORDER BY name,id")]
        return {"legacy_tool_authoring": True, "tool_draft_phase": 3, "tool_drafts": tool_drafts,
                "tool_scope_factories": tool_scope_factories, "tool_import_sources": tool_import_sources,
                "shared_tools": shared_tools, "shared_tools_notice": shared_notice, "tool_examples": tool_examples()}

    def start(self):
        self._closing = False
        if self.task is None or self.task.done():
            self.task = asyncio.create_task(self._loop(), name="ees-work-schedules")

    async def _loop(self):
        while not self._closing:
            try:
                worked = await self.process_once()
            except asyncio.CancelledError:
                raise
            except Exception:
                worked = False
            if not worked:
                await asyncio.sleep(.25)

    async def stop(self):
        self._closing = True
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
            self.task = None
        with self.service._db(write=True) as db:
            for row in db.execute("SELECT * FROM work_schedule_slots WHERE worker=? AND status='running'", (self.worker,)).fetchall():
                data = json.loads(row["data"])
                data.update(state="unknown", reason="worker_stopped")
                db.execute("UPDATE work_schedule_slots SET status='unknown',worker=NULL,lease=NULL,data=? WHERE id=?", (dump(data), row["id"]))

    @staticmethod
    def _job_kind(job):
        return "request" if job.get("result_block") == "change_request" else job.get("mode", job.get("kind", job.get("execution", {}).get("kind", "human")))

    def _check_read_contract(self, db, job):
        key = job.get("tool_contract_id") or (job.get("tool_reference") or {}).get("contract_id")
        if not key: return
        tool = self._tool(db, key)
        if tool["kind"] in {"request", "direct"}:
            fail("request_confirmation_required", "상태 변경 도구는 요청 확인 창에서만 진행할 수 있습니다.")
        reference = deepcopy(job.get("tool_reference") or {}); reference.pop("contract_id", None)
        if tool["state"] != "approved" or tool["revision"] != job.get("tool_contract_revision") or reference != tool["reference"]:
            fail("tool_contract_changed")

    def validate_publication(self, db, definition, actor, groups, *, authoring=True, factory_id=""):
        errors = []
        for job in definition.get("nodes", {}).values():
            if job.get("type") != "j":
                continue
            if job.get('api_binding'):
                continue  # Workspace validates API bindings and pinned schemas together.
            if job.get("shared_tool_id"):
                key = job["shared_tool_id"]
                if self.service.confluence_guide and (not self.service.shared_tools.authored.is_key(key) or
                        db.execute("SELECT 1 FROM work_guide_retired_tools WHERE kind='authored' AND id=?", (key,)).fetchone()):
                    errors.append(job["id"] + ": 이전 도구를 새 작업에 연결할 수 없습니다.")
                    continue
                # Manual publication may retain an incomplete authored-tool
                # setup. Readiness is checked against the pinned use at I/O.
                if self.service.shared_tools.authored.is_key(job['shared_tool_id']):
                    continue
                try:
                    tool = self.service.shared_tools.get(db, job["shared_tool_id"])
                    self.service.shared_tools.authorize(tool, actor, groups)
                    if job.get("result_block") == "list_confirm" and tool["output_schema"].get("kind") != "list":
                        errors.append(job["id"] + ": 목록 결과를 돌려주는 도구에만 목록 확정을 사용할 수 있습니다.")
                    properties = tool["input_schema"].get("properties", {})
                    bindings = job.get("argument_bindings", job.get("execution", {}).get("argument_bindings", {}))
                    if not isinstance(bindings, dict):
                        fail("argument_bindings_invalid", "입력과 도구 인자 연결을 확인해 주세요.")
                    for required in tool["input_schema"].get("required", []):
                        if required not in bindings:
                            errors.append(job["id"] + ": 공용 도구의 필수 입력을 연결해 주세요: " + required)
                    fields = {field["id"]: field for field in job.get("inputs", [])}
                    compatible = {"string": {"text", "datetime", "single", "person"}, "integer": {"number"}, "array": {"multi"}}
                    constants = {}
                    for argument, binding in bindings.items():
                        if argument not in properties:
                            errors.append(job["id"] + ": 공용 도구 입력에 없는 인자 연결을 지워 주세요: " + argument)
                            continue
                        if isinstance(binding, dict) and "result" in binding:
                            errors.append(job["id"] + ": 공용 도구로 목록 이어 붙이기는 다음 단계에서 지원합니다.")
                            continue
                        if isinstance(binding, dict) and set(binding) == {"constant"}:
                            constants[argument] = binding["constant"]
                            continue
                        field_id = binding if isinstance(binding, str) else binding.get("input") if isinstance(binding, dict) and set(binding) == {"input"} else None
                        field = fields.get(field_id) if isinstance(field_id, str) else None
                        if not field or field.get("type") not in compatible.get(properties[argument].get("type"), set()):
                            errors.append(job["id"] + ": 공용 도구에 연결할 입력과 자료형을 확인해 주세요: " + argument)
                    from .ees_workflow_native import validate_arguments
                    validate_arguments(tool["function"], {**tool["input_schema"], "required": []}, constants)
                except WorkflowError as error:
                    errors.append(job.get("id", "") + ": " + error.message)
                continue
            key = job.get("tool_contract_id") or (job.get("tool_reference") or {}).get("contract_id")
            if self._job_kind(job) != "request" and not key:
                continue
            try:
                if self.service.confluence_guide and db.execute(
                        "SELECT 1 FROM work_guide_retired_tools WHERE kind='contract' AND id=?", (key,)).fetchone():
                    fail("tool_unavailable", "이전 도구를 새 작업에 연결할 수 없습니다.")
                tool = self._tool(db, key)
                self._scope(db, actor, groups, tool["system_id"],
                            factory="" if authoring else factory_id,
                            role="manager" if authoring else "participant")
                if tool["system_id"] != definition["system_id"] or tool["state"] != "approved":
                    fail("tool_review_required")
                if type(job.get("tool_contract_revision")) is not int or job["tool_contract_revision"] != tool["revision"]:
                    fail("tool_contract_changed")
                if self._job_kind(job) == "request" and tool["kind"] not in {"request", "direct"}:
                    fail("request_contract_required")
                if tool["kind"] in {"request", "direct"} and self._job_kind(job) != "request":
                    fail("request_contract_required")
                reference = deepcopy(job.get("tool_reference") or {}); reference.pop("contract_id", None)
                if reference and reference != tool["reference"]:
                    fail("tool_contract_reference_mismatch")
                if self._job_kind(job) == "request" and not job.get("effect_criterion"):
                    fail("effect_criterion_required")
                if tool["kind"] == "direct": self._validate_direct_contract(tool)
            except WorkflowError as error:
                errors.append(job.get("id", "") + ": " + error.code)
        return errors

    def publication_warnings(self, db, definition):
        warnings = []
        for job in definition.get("nodes", {}).values():
            key = job.get("tool_contract_id") or (job.get("tool_reference") or {}).get("contract_id")
            if not key: continue
            row = db.execute("SELECT data FROM work_tool_contracts WHERE id=?", (key,)).fetchone()
            if row and json.loads(row[0]).get("kind") == "direct":
                warnings.append(job.get("id", "") + ": 직접 실행 · 예외 도구입니다. API 미제공 사유·담당자 소유·허용 명령·전용 계정과 효과 확인을 권장합니다. 실행 주체는 EES Workflow입니다.")
        return warnings

    async def _skills(self, actor, job, definition=None):
        refs = job.get("skills", [])
        if not refs:
            return []
        if not isinstance(refs, list) or any(not isinstance(key, str) for key in refs):
            fail("skill_reference_invalid")
        assets = await self.service._assets(actor)
        if not assets.get("available", True):
            fail("skill_unavailable")
        bodies, versions = assets.get("skill_bodies", {}), assets.get("skill_versions", {})
        result = []
        for key in refs:
            if key not in bodies:
                fail("skill_unavailable", "현재 계정으로 연결된 Native 지침을 읽을 수 없습니다.")
            observed = {"revision": versions.get(key), "content_hash": hashlib.sha256(str(bodies[key]).encode()).hexdigest()}
            expected = (definition or {}).get("resource_versions", {}).get("skills", {}).get(key)
            if expected != observed:
                fail("skill_version_changed", "게시된 Native 지침 버전이 바뀌었습니다. 다시 검사·게시해 주세요.")
            result.append({"id": key, "body": bodies[key], **observed})
        return result

    @staticmethod
    def _job_due(slot_time, trigger):
        if not trigger:
            return slot_time
        if not isinstance(trigger, dict) or set(trigger) - {"offset_seconds", "at"}:
            fail("job_trigger_invalid")
        if "at" in trigger:
            try:
                parsed = datetime.fromisoformat(trigger["at"])
                if parsed.tzinfo is None:
                    fail("job_trigger_timezone_required")
                return parsed.timestamp()
            except (ValueError, TypeError):
                fail("job_trigger_invalid")
        offset = trigger.get("offset_seconds", 0)
        if type(offset) is not int or not 0 <= offset <= 366 * 86400:
            fail("job_trigger_invalid")
        return slot_time + offset

    def _check_automatic_dispatch(self, db, actor, schedule, scope):
        if schedule is not None:
            self._current_schedule(db, schedule)
        if scope is not None:
            claim = db.execute("SELECT * FROM work_scope_runs WHERE id=?", (scope["id"],)).fetchone()
            if (not claim or claim["status"] != "running" or claim["worker"] != self.worker
                    or claim["lease"] < self.clock() or claim["actor"] != value(actor, "id")):
                fail("scope_claim_lost")

    def _current_schedule(self, db, schedule):
        row = db.execute("SELECT enabled,data FROM work_schedules WHERE id=?", (schedule["id"],)).fetchone()
        if not row or not row["enabled"]:
            fail("schedule_disabled")
        current = json.loads(row["data"])
        if not current.get("delegated") or current["identity_user_id"] != schedule["identity_user_id"]:
            fail("schedule_delegation_revoked")
        return current

    async def _reconcile_access(self, actor, request, tool):
        actor, _, groups = await self._actor(actor)
        await self._inspect_reference(actor, request["reference"], "request")
        if 'operation' not in tool:
            status_contract = await self.bridge.inspect_registered(actor, tool["reference"]["tool_id"], tool["status_function"])
            if status_contract["reference"] != tool.get("status_reference"):
                fail("native_version_changed")
        actor, _, groups = await self._actor(actor)
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, request["run_id"])
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            current = self._request_contract(db, groups, tool["id"], tool['reference'])
            if current["state"] != "approved" or current["revision"] != request["tool_revision"]:
                fail("tool_review_required")
        return actor, groups
