"""Execute a single authorized job or a confirmed API request against pinned inputs."""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import secrets
import time
from copy import deepcopy
from datetime import datetime
from uuid import uuid4

from .. import credentials
from . import api_http, attachments, response_files
from .authoring import WorkflowError
from .connections import ReadGroup, check_read_outputs
from .definition import TOOL_CONNECTION_MESSAGE, tool_connection_required

INTENT_TTL = 120
LEASE_SECONDS = 30
REQUEST_STATES = {
    "prepared",
    "approval_pending",
    "ready",
    "requested",
    "accepted",
    "running",
    "reported_complete",
    "effect_verified",
    "failed",
    "rejected",
    "unknown",
    "blocked",
}
SECRET_KEY = re.compile(r"(^|_)(pat|password|secret|token|cookie|authorization|headers)($|_)", re.I)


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


def validate_read_retry(job):
    """A published, explicit extra-read budget; absence retains one call."""
    policy = job.get("read_retry")
    if policy is None:
        return {"count": 0}
    verified_read = bool(job.get("api_binding"))
    if (
        not isinstance(policy, dict)
        or set(policy) != {"count", "deadline_seconds"}
        or type(policy.get("count")) is not int
        or not 0 <= policy["count"] <= 3
        or type(policy.get("deadline_seconds")) is not int
        or not 1 <= policy["deadline_seconds"] <= 300
        or job.get("mode") != "tool"
        or job.get("result_block") == "change_request"
        or not verified_read
    ):
        fail("read_retry_invalid", "조회 재시도는 검증된 읽기 작업에만 0~3회, 전체 1~300초로 설정해 주세요.")
    return deepcopy(policy)


def init_operations(db):
    required = {
        "work_tool_contracts",
        "work_operation_receipts",
        "work_operation_events",
        "work_external_requests",
        "work_request_intents",
        "work_schedules",
        "work_schedule_slots",
        "work_job_claims",
        "work_scope_runs",
    }
    existing = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    present = existing & required
    if present and present != required:
        fail(
            "workspace_upgrade_required",
            "업무 실행 저장소 구조가 불완전합니다. 백업과 프로그램 버전을 확인해 주세요.",
        )
    if "work_operations_schema" in existing:
        row = db.execute("SELECT version FROM work_operations_schema WHERE id=1").fetchone()
        if not row or row[0] != 1 or present != required:
            fail("workspace_upgrade_required", "지원하는 실행 저장소 버전과 백업을 확인해 주세요.")
    # Only a complete pre-marker development schema may be adopted. Missing
    # existing tables never become empty replacements or silent resets.
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_operations_schema(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL)"
    )
    db.execute("INSERT OR IGNORE INTO work_operations_schema VALUES(1,1)")
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_tool_contracts(id TEXT PRIMARY KEY,system_id TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_operation_receipts(actor TEXT NOT NULL,request_id TEXT NOT NULL,payload_hash TEXT NOT NULL,outcome TEXT NOT NULL,PRIMARY KEY(actor,request_id))"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_operation_events(id INTEGER PRIMARY KEY AUTOINCREMENT,target TEXT NOT NULL,actor TEXT NOT NULL,kind TEXT NOT NULL,created_at REAL NOT NULL,data TEXT NOT NULL)"
    )
    db.execute("CREATE INDEX IF NOT EXISTS work_operation_target ON work_operation_events(target,id)")
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_external_requests(id TEXT PRIMARY KEY,run_id TEXT NOT NULL,job_id TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL)"
    )
    db.execute("CREATE INDEX IF NOT EXISTS work_request_run ON work_external_requests(run_id,id)")
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_request_intents(hash TEXT PRIMARY KEY,request_id TEXT NOT NULL,actor TEXT NOT NULL,binding TEXT NOT NULL,expires REAL NOT NULL,consumed INTEGER NOT NULL DEFAULT 0)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_schedules(id TEXT PRIMARY KEY,workflow_id TEXT NOT NULL,scope TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,enabled INTEGER NOT NULL,next_at REAL NOT NULL,data TEXT NOT NULL)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_schedule_slots(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL,workflow_id TEXT NOT NULL,scope TEXT NOT NULL,scheduled_at REAL NOT NULL,status TEXT NOT NULL,worker TEXT,lease REAL,data TEXT NOT NULL,UNIQUE(workflow_id,scope,scheduled_at))"
    )
    db.execute("CREATE INDEX IF NOT EXISTS work_schedule_due ON work_schedules(enabled,next_at)")
    db.execute("CREATE INDEX IF NOT EXISTS work_schedule_queue ON work_schedule_slots(status,lease)")
    db.execute(
        "CREATE INDEX IF NOT EXISTS work_schedule_history ON work_schedule_slots(schedule_id,scheduled_at)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_scope_runs(id TEXT PRIMARY KEY,run_id TEXT NOT NULL,actor TEXT NOT NULL,status TEXT NOT NULL,worker TEXT,lease REAL,data TEXT NOT NULL)"
    )
    db.execute("CREATE INDEX IF NOT EXISTS work_scope_queue ON work_scope_runs(status,lease)")
    db.execute("CREATE INDEX IF NOT EXISTS work_scope_run ON work_scope_runs(run_id,id)")
    db.execute(
        "CREATE TABLE IF NOT EXISTS work_job_claims(attempt_id TEXT PRIMARY KEY,actor TEXT NOT NULL,worker TEXT,lease REAL,state TEXT NOT NULL)"
    )


class OperationsRuntime:
    def __init__(self, service, model, *, clock=time.time, lease_seconds=LEASE_SECONDS):
        self.service, self.model = service, model
        self.clock, self.lease_seconds = clock, lease_seconds
        self.worker = str(uuid4())

    async def _actor(self, user):
        return await self.service._work_actor(user)

    def _scope(self, db, actor, groups, system, factory="", role="participant"):
        return self.service._work_authorize_scope(
            db, actor, groups, system, factory, role={"owner": "manager", "approver": "reviewer"}.get(role, role)
        )

    def _event(self, db, target, actor, kind, detail):
        db.execute(
            "INSERT INTO work_operation_events(target,actor,kind,created_at,data) VALUES(?,?,?,?,?)",
            (target, value(actor, "id", actor), kind, self.clock(), dump(clean(detail))),
        )

    def _receipt(self, db, actor, body):
        key = identifier(body.get("request_id"))
        row = db.execute(
            "SELECT * FROM work_operation_receipts WHERE actor=? AND request_id=?", (value(actor, "id"), key)
        ).fetchone()
        if row:
            if row["payload_hash"] != digest(body):
                fail("request_conflict", "같은 요청 번호의 내용이 달라졌습니다.")
            return json.loads(row["outcome"])
        return None

    def _remember(self, db, actor, body, outcome):
        # Confirmation tokens are returned once only and are never stored in a
        # generic receipt or exposed through state/history retrieval.
        saved = {key: val for key, val in outcome.items() if key != "intent_token"}
        db.execute(
            "INSERT INTO work_operation_receipts VALUES(?,?,?,?)",
            (value(actor, "id"), body["request_id"], digest(body), dump(saved)),
        )
        return outcome

    @staticmethod
    def _revision(body, current):
        if type(body.get("expected_revision")) is not int or body["expected_revision"] != current:
            fail("revision_conflict", "다른 변경이 저장되었습니다. 최신 내용을 다시 확인해 주세요.")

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
            fail("try_request_blocked", "변경 요청은 게시한 절차에서만 보낼 수 있습니다.")

    def _save_request(self, db, request):
        db.execute(
            "INSERT INTO work_external_requests VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,state=excluded.state,data=excluded.data",
            (
                request["id"],
                request["run_id"],
                request["job_id"],
                request["actor"],
                request["revision"],
                request["state"],
                dump(request),
            ),
        )

    def _api_operation(self, db, reference, groups):
        return self.service.api_catalog.resolve(db, reference["tool_id"], reference["version"], groups=groups)

    @staticmethod
    def _api_reference(binding):
        return {"kind": "api", "tool_id": binding["operation_id"], "version": binding["version"]}

    def _request_contract(self, db, groups, key, reference=None):
        if reference and reference.get("kind") == "api":
            operation = self._api_operation(db, reference, groups)
            if operation["id"] != key or api_http.is_read(operation):
                fail("request_job_mismatch")
            return {
                "id": key,
                "state": "approved",
                "revision": operation["version"],
                "kind": "request",
                "operation": operation,
                "reference": reference,
            }
        fail("api_binding_required", "기존 도구를 등록된 API로 연결하고 새 회차에서 실행해 주세요.")

    async def probe_file(self, user, body, *, may_grant):
        actor, caps, groups = await self._actor(user)
        if not caps["is_admin"]:
            fail("admin_required", "관리자만 파일 시험 전송을 할 수 있습니다.")
        if body.get("confirm_file") is not True:
            fail("file_confirmation_required", "보낼 파일과 수신 주소를 확인하세요.")
        files = attachments.probe_files(body)
        # Hash originals for replay protection. Never include their bytes in a command or receipt.
        if len(files) == 1:
            name, content = files[0]
            fingerprint = dict(file_name=name, file_digest=hashlib.sha256(content).hexdigest())
        else:
            fingerprint = {"files": [(name, hashlib.sha256(raw).hexdigest()) for name, raw in files]}
        probe = {
            **fingerprint,
            "arguments": body.get("arguments", {}),
            "request_id": body.get("request_id"),
        }
        if "api_id" in body:
            if "api" in body:
                fail("api_binding_required", "등록한 파일 API 하나를 선택하세요.")
            # A saved tool can use an existing file grant, never create one.
            return await self._api_test(
                actor,
                groups,
                {
                    **probe,
                    "action": "api_test",
                    "transient": True,
                    "inspect": True,
                    "api_id": body["api_id"],
                    "version": body.get("version"),
                    "outputs": body.get("outputs"),
                    "file_outputs": body.get("file_outputs", []),
                },
                upload=files,
            )
        probe.update(action="file_probe", api=body.get("api"), discover=True)
        if body.get("inspect") is True:
            probe["inspect"] = True
        return await self._api_probe(actor, groups, probe, upload=files, may_grant=may_grant)

    async def _api_probe(self, actor, groups, body, *, upload=None, may_grant=False):
        """Test an unsaved contract once, under an explicit service identity."""
        from .api_catalog import normalize

        if value(actor, "role") != "admin":
            fail("admin_required", "관리자만 등록 전 조회를 실행할 수 있습니다.")
        raw = body.get("api")
        if not isinstance(raw, dict) or not raw.get("service_id"):
            fail("api_service_unconfigured", "관리 설정에서 허용한 서비스를 선택하세요.")
        service_id = identifier(raw["service_id"])
        catalog = self.service.api_catalog
        operation = normalize(raw, service_id)
        catalog._check_provider(None, operation)
        if not catalog._allowed(operation, groups):
            fail("api_forbidden", "이 API를 사용할 그룹 권한을 확인하세요.")
        arguments = clean(body.get("arguments", {}))
        discover = body.get("discover") is True
        inspection = {} if discover and body.get("inspect") is True else None
        if service_id not in api_http._registry():
            fail("api_service_unconfigured", "관리 설정에서 이 서비스의 허용 주소를 먼저 연결하세요.")
        if upload and not (attachments.analysis(operation) and operation.get("request_settings")):
            fail("file_invalid", "파일을 받을 POST 요청을 확인하세요.")
        config = api_http.authorize_service(operation, actor, file_trial=bool(upload))
        grant = upload and isinstance(config, credentials.Route) and not config.file_read
        if grant and not may_grant:
            fail("api_credential_denied", "최초 파일 전송 허용은 서버 PC 또는 HTTPS에서 진행하세요.")
        with self.service._db(write=True) as db:
            service = catalog._service(db, service_id)
            if self._receipt(db, actor, body) is not None:
                fail("api_probe_conflict", "이미 요청한 시험입니다. 다시 조회하려면 시험 조회를 다시 누르세요.")
            self._remember(db, actor, body, {"ok": True})
            self._event(
                db, service_id, actor, body["action"], {"method": operation["method"], "discover": discover}
            )
        if upload:
            reply = await api_http.invoke_analysis(
                operation, arguments, actor, upload, [], trial=True, inspection=inspection
            )
        else:
            reply = await api_http.invoke_http(
                operation,
                arguments,
                actor,
                discover=discover,
                trial=True,
                preview=not api_http.is_read(operation),
                inspection=inspection,
            )
        reply = clean(reply)
        actor, caps, groups = await self._actor(actor)
        if not caps["is_admin"] or not catalog._allowed(operation, groups):
            fail("api_forbidden", "시험 권한이 변경되었습니다.")
        with self.service._db() as db:
            if service != catalog._service(db, service_id):
                fail("api_service_changed", "서비스가 바뀌었습니다. 다시 선택하세요.")
        api_http.authorize_service(operation, actor, file_trial=bool(upload))
        if grant and reply["status"] == "succeeded":
            config.vault.enable_files(actor, config)
        outcome = self._test_outcome(reply, token_scope=getattr(config, "scope", None), file=bool(upload))
        if inspection and outcome["ok"]:
            # Discovery already carries the redacted JSON as result.observed.
            inspection.pop("response", None)
            outcome["inspection"] = inspection
        return outcome

    @staticmethod
    def _test_outcome(result, *, token_scope=None, file=False):
        if result["status"] in ("succeeded", "partial", "preview"):
            return {"ok": True, "result": result}
        status = result.get("http_status")
        message = "조회에 실패했습니다. 서비스와 조회 조건을 확인하세요."
        if status == 401 and token_scope in ("personal", "service"):
            kind = "서비스 토큰" if token_scope == "service" else "개인 토큰"
            message = (
                f"API에서 인증을 거부했습니다. 연결 관리에서 인증 방식과 {kind}을 확인한 뒤 다시 호출하세요."
            )
        elif status in (401, 403):
            message = "서버의 사용자 인증과 서비스 접근 권한을 확인하세요."
        elif status in (400, 422):
            message = "명세의 요청 예시와 조회 조건, 본문의 항목 이름과 자료형을 비교하세요."
        elif status == 405:
            message = "명세에 표시된 요청 방식과 주소를 확인하세요. GET과 POST는 서로 다른 요청입니다."
        elif status == 415:
            message = (
                "API 명세의 파일 전송 형식, 항목 이름과 Content-Type을 확인하세요."
                if file
                else "API 명세의 본문 형식과 요청 설정의 Content-Type을 비교하세요."
            )
        elif status == 404:
            message = "요청 경로와 대상 이름, 호출 계정의 접근 권한을 확인하세요."
        provider = result.get("error", {}).get("provider")
        if provider:
            title = "API 응답" + (f" · {provider['code']}" if provider["code"] else "")
            guidance = f"\n{message}" if status in (401, 403) else ""
            message = f"{title}\n{provider['message']}{guidance}"
        names = result.get("error", {}).get("sent_auth_names")
        if status in (401, 403) and names is not None:
            message += "\n전송한 인증 헤더 · " + (", ".join(names) or "없음")
            if status == 401:
                message += "\n명세에 인증 헤더가 여러 개라면 고급 설정에서 함께 등록하세요."
        if status:
            message = f"HTTP {status} · {message}"
        return {
            "ok": False,
            "error": {"code": (result.get("error") or {}).get("code", "api_read_failed"), "message": message},
            "result": result,
        }

    async def _api_test(self, actor, groups, body, *, upload=None):
        if value(actor, "role") != "admin":
            fail("admin_required", "관리자만 API 시험을 실행할 수 있습니다.")
        ref = {"tool_id": identifier(body.get("api_id")), "version": body.get("version")}
        if type(ref["version"]) is not int:
            fail("api_version_invalid")
        arguments = clean(body.get("arguments", {}))
        inspection = {} if body.get("inspect") is True else None
        if inspection is not None and body.get("transient") is not True:
            fail("command_invalid", "요청과 응답은 일회성 호출에서만 볼 수 있습니다.")
        with self.service._db(write=True) as db:
            operation = self._api_operation(db, ref, groups)
            if upload and (not attachments.analysis(operation) or operation.get("fileMode99")):
                fail("file_invalid", "원본 파일을 받을 API를 확인하세요.")
            existing = self._receipt(db, actor, body)
            if existing is not None:
                api_http.authorize_service(operation, actor)
                return existing
            # Persist intent before crossing the HTTP boundary. An interrupted trial never repeats.
            self._remember(
                db,
                actor,
                body,
                {
                    "ok": False,
                    "error": {"code": "api_trial_in_progress", "message": "시험 응답을 기다리고 있습니다."},
                },
            )
        try:
            chosen = body.get("outputs")
            fields = {item["path"] for item in operation["fields"]}
            if chosen is not None and (
                not isinstance(chosen, list)
                or len(chosen) > len(fields)
                or not all(isinstance(key, str) and key in fields for key in chosen)
                or len(chosen) != len(set(chosen))
            ):
                fail("api_result_mapping_invalid", "조회할 항목을 확인하세요.")
            # An administrator's transient tool test can inspect all declared files.
            capture = response_files.capture_for(operation, body.get("file_outputs", []), include_hidden=True)
            if capture and inspection is None:
                fail("command_invalid", "응답 파일은 일회성 조회에서만 확인할 수 있습니다.")
            receiving = {"capture": capture} if capture else {}
            if upload:
                result = await api_http.invoke_analysis(
                    operation, arguments, actor, upload, chosen, inspection=inspection, **receiving
                )
            else:
                result = await api_http.invoke_http(
                    operation,
                    arguments,
                    actor,
                    preview=not api_http.is_read(operation),
                    trial=body.get("transient") is True,
                    outputs=chosen,
                    inspection=inspection,
                    **receiving,
                )
            outcome = self._test_outcome(clean(result), file=bool(upload))
            if capture and outcome.get("ok") and result.get("status") == "succeeded":
                inspection["files"] = [dict(file, path=path) for path, files in capture.items() for file in files]
        except WorkflowError as error:
            outcome = {"ok": False, "error": {"code": error.code, "message": error.message}}
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            if value(actor, "role") != "admin":
                fail("admin_required")
            self._api_operation(db, ref, groups)
            if outcome.get("result") or inspection:
                api_http.authorize_service(operation, actor)
            self._event(
                db,
                ref["tool_id"],
                actor,
                "api_test",
                {"version": ref["version"], "status": outcome.get("result", {}).get("status", "failed")},
            )
            # A workbench trial is a one-use view. Keep the receipt for replay protection,
            # but never cache its rows, arguments or failure details. Older clients retain
            # the original idempotent reply contract.
            receipt = outcome
            if body.get("transient") is True:
                receipt = {
                    "ok": False,
                    "error": {
                        "code": "api_probe_conflict",
                        "message": "이미 완료한 시험입니다. 다시 조회하세요.",
                    },
                }
            db.execute(
                "UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?",
                (dump(receipt), value(actor, "id"), body["request_id"], digest(body)),
            )
        # Attach the private, redacted view only after the recheck and receipt commit.
        if inspection:
            outcome["inspection"] = inspection
        return outcome

    async def _inspect_reference(self, actor, reference, kind):
        if reference.get("kind") == "api":
            _, _, groups = await self._actor(actor)
            with self.service._db() as db:
                operation = self._api_operation(db, reference, groups)
                api_http.authorize_service(operation, actor)
                return operation
        fail("api_binding_required", "이전 도구의 요청은 연결된 API를 확인해 주세요.")

    async def command(self, user, body):
        if not isinstance(body, dict):
            fail("command_invalid")
        actor, caps, groups = await self._actor(user)
        action = body.get("action")
        if isinstance(body.get("run_id"), str) and body["run_id"]:
            # A try answers only the window holding its key; to any other caller
            # it does not exist. Background workers do not come through here.
            with self.service._db() as db:
                run = self.service._work_try_gate(
                    db,
                    actor,
                    groups,
                    db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(),
                    body,
                )
            if run is not None and run["mode"] == "try":
                if action == "request_prepare":
                    self._refuse_try_request(run)
                if action.startswith("request_"):
                    fail("try_not_supported", "게시한 절차에서 수행하세요.")
        if action == "api_probe":
            return await self._api_probe(actor, groups, body)
        if action == "api_test":
            return await self._api_test(actor, groups, body)
        if str(action).startswith("api_"):
            return await self.service.api_catalog.command(actor, body)
        if action == "execute_job":
            return await self.execute(actor, body)
        if action == "request_dispatch":
            return await self._dispatch(actor, groups, body)
        if action == "request_reconcile":
            return await self._reconcile(actor, groups, body)
        if action not in {"request_prepare", "request_approve", "request_intent", "request_cancel"}:
            fail("command_invalid")
        # Read current contract outside the write transaction, then
        # compare its stored revision again inside the atomic command.
        with self.service._db() as db:
            if action == "request_prepare":
                run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
                self._refuse_try_request(run)
                snapshot = self.service._work_snapshot(db, run, identifier(body.get("job_id")))
                binding = snapshot["job"].get("api_binding")
                reference = self._api_reference(binding) if binding else None
                tool = self._request_contract(
                    db, groups, body.get("tool_contract_id") or (binding or {}).get("operation_id"), reference
                )
            else:
                request = self._request(db, actor, groups, body.get("external_request_id"), write=True)
                tool = self._request_contract(db, groups, request["tool_contract_id"], request["reference"])
                run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
                if action != "request_cancel":
                    self._refuse_try_request(run)
            self._scope(
                db,
                actor,
                groups,
                run["system_id"],
                run["factory_id"],
                "requester" if action != "request_approve" else "approver",
            )
        await self._inspect_reference(actor, tool["reference"], tool["kind"])
        if "operation" in tool:
            with self.service._db() as db:
                source_job = self.service._work_snapshot(
                    db, run, body["job_id"] if action == "request_prepare" else request["job_id"]
                )
                _, _, records = self._api_arguments(
                    db, run, source_job["job"], source_job["inputs"], tool["operation"]
                )
            for record in records:
                await self.service._work_check_evidence(actor, record)
        actor, caps, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            current_run = self.service._work_run(db, actor, groups, run["id"], write=True)
            self._scope(
                db,
                actor,
                groups,
                current_run["system_id"],
                current_run["factory_id"],
                "approver" if action == "request_approve" else "requester",
            )
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                return receipt
            current_tool = self._request_contract(db, groups, tool["id"], tool["reference"])
            if (
                current_tool["revision"] != tool["revision"]
                or current_tool["state"] != "approved"
                or current_tool["kind"] != "request"
            ):
                fail("tool_review_required")
            run = self.service._work_run(db, actor, groups, run["id"], write=True)
            self._scope(
                db,
                actor,
                groups,
                run["system_id"],
                run["factory_id"],
                "approver" if action == "request_approve" else "requester",
            )
            if action != "request_cancel":
                self._refuse_try_request(run)
            if action == "request_prepare":
                self._revision(body, run["revision"])
                job_id = identifier(body.get("job_id"))
                snapshot = self.service._work_snapshot(db, run, job_id)
                job = snapshot["job"]
                binding = job.get("api_binding") or {}
                if (
                    binding.get("operation_id")
                    or job.get("tool_contract_id")
                    or (job.get("tool_reference") or {}).get("contract_id")
                ) != tool["id"] or self._job_kind(job) != "request":
                    fail("request_job_mismatch")
                if binding.get("version", job.get("tool_contract_revision")) != tool["revision"]:
                    fail(
                        "tool_contract_changed",
                        "게시된 도구 계약이 바뀌었습니다. 절차를 다시 검사·게시해 주세요.",
                    )
                required = job.get("approval_count", 0)
                if type(required) is not int or required not in (0, 1, 2):
                    fail("approval_count_invalid")
                source_hash = self._request_source_hash(db, run, snapshot, tool)
                inputs, _, _ = self._api_arguments(db, run, job, snapshot["inputs"], tool["operation"])
                if "inputs" in body and clean(body["inputs"]) != inputs:
                    fail("request_input_mismatch")
                # Validate the actual address/credentials before asking for confirmation.
                api_http.prepare_request(tool["operation"], inputs, actor)
                request_reason = body.get("request_reason", "")
                if not isinstance(request_reason, str) or len(request_reason) > 4000:
                    fail("request_reason_invalid", "요청 사유는 4,000자 이내의 글로 입력해 주세요.")
                previous = db.execute(
                    "SELECT data FROM work_external_requests WHERE run_id=? AND job_id=?", (run["id"], job_id)
                ).fetchall()
                if any(
                    json.loads(row[0])["state"]
                    in {"requested", "accepted", "running", "reported_complete", "unknown"}
                    for row in previous
                ):
                    fail(
                        "previous_request_unresolved",
                        "이전 요청의 접수·효과를 먼저 확인해 주세요. 자동 재요청하지 않습니다.",
                    )
                request = {
                    "id": str(uuid4()),
                    "run_id": run["id"],
                    "job_id": job_id,
                    "actor": value(actor, "id"),
                    "revision": 1,
                    "run_revision": run["revision"],
                    "tool_contract_id": tool["id"],
                    "tool_revision": tool["revision"],
                    "reference": deepcopy(tool["reference"]),
                    "input_hash": digest(inputs),
                    "input_source_hash": source_hash,
                    "inputs": inputs,
                    "approval_count": required,
                    "approvals": [],
                    "state": "approval_pending" if required else "ready",
                    "created_at": self.clock(),
                    "effect_criterion": deepcopy(job.get("effect_criterion", {})),
                    "correlation_id": str(uuid4()),
                    "job_number": None,
                    "reported_complete": False,
                    "effect_verified": False,
                    "connector_configured": True,
                }
                request.update(request_reason=request_reason, execution_actor="EES")
            else:
                request = self._request(db, actor, groups, request["id"], write=True)
                self._revision(body, request["revision"])
                current_snapshot = self.service._work_snapshot(db, run, request["job_id"])
                if (
                    request["input_source_hash"] != self._request_source_hash(db, run, current_snapshot, tool)
                    or request["tool_revision"] != tool["revision"]
                    or request["run_revision"] != run["revision"]
                ):
                    fail("request_stale", "입력·작업·도구가 바뀌었습니다. 요청과 승인을 다시 준비해 주세요.")
                if action == "request_cancel":
                    if request["actor"] != value(actor, "id") or request["state"] not in {
                        "ready",
                        "approval_pending",
                        "prepared",
                    }:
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
                    request["approvals"].append(
                        {
                            "actor": value(actor, "id"),
                            "at": self.clock(),
                            "input_hash": request["input_hash"],
                            "tool_revision": tool["revision"],
                        }
                    )
                    request["state"] = (
                        "ready" if len(request["approvals"]) >= request["approval_count"] else "approval_pending"
                    )
                    request["revision"] += 1
                else:
                    if request["actor"] != value(actor, "id") or request["state"] != "ready":
                        fail("request_confirmation_not_ready")
                    token = secrets.token_urlsafe(32)
                    binding = self._binding(request)
                    db.execute(
                        "INSERT INTO work_request_intents(hash,request_id,actor,binding,expires) VALUES(?,?,?,?,?)",
                        (
                            digest(token),
                            request["id"],
                            value(actor, "id"),
                            digest(binding),
                            self.clock() + INTENT_TTL,
                        ),
                    )
                    outcome = {
                        "ok": True,
                        "request": {**self._public_request(request), "inputs": deepcopy(request["inputs"])},
                        "intent_token": token,
                        "expires_at": self.clock() + INTENT_TTL,
                    }
                    return self._remember(db, actor, body, outcome)
            self._save_request(db, request)
            self._event(
                db, request["id"], actor, action, {"revision": request["revision"], "state": request["state"]}
            )
            return self._remember(db, actor, body, {"ok": True, "request": self._public_request(request)})

    @staticmethod
    def _binding(request):
        return {
            "action": "request_dispatch",
            "request_reason": request.get("request_reason", ""),
            **{
                key: request[key]
                for key in (
                    "id",
                    "actor",
                    "revision",
                    "run_revision",
                    "tool_revision",
                    "input_hash",
                    "input_source_hash",
                    "approvals",
                    "state",
                )
            },
        }

    @staticmethod
    def _public_request(request):
        return {key: deepcopy(val) for key, val in request.items() if key not in {"inputs", "reference"}}

    async def _approved_request(self, actor, groups, request_id):
        with self.service._db() as db:
            request = self._request(db, actor, groups, request_id, write=True)
            run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            tool = self._request_contract(db, groups, request["tool_contract_id"], request["reference"])
            snapshot = self.service._work_snapshot(db, run, request["job_id"])
            source_hash = self._request_source_hash(db, run, snapshot, tool)
            records = (
                self._api_arguments(db, run, snapshot["job"], snapshot["inputs"], tool["operation"])[2]
                if "operation" in tool
                else []
            )
        for record in records:
            await self.service._work_check_evidence(actor, record)
        if (
            request["input_source_hash"] != source_hash
            or tool["state"] != "approved"
            or tool["revision"] != request["tool_revision"]
            or request["run_revision"] != run["revision"]
        ):
            fail("request_stale")
        await self._inspect_reference(actor, request["reference"], "request")
        # Every approval must still be held by a distinct current approver.
        approvers = {}
        for approval in request["approvals"]:
            approver, _, members = await self._actor({"id": approval["actor"]})
            with self.service._db() as db:
                self._scope(db, approver, members, run["system_id"], run["factory_id"], "approver")
            if (
                approval["actor"] == request["actor"]
                or approval["input_hash"] != request["input_hash"]
                or approval["tool_revision"] != request["tool_revision"]
            ):
                fail("approval_stale")
            approvers[approval["actor"]] = approver, members
        if len(approvers) < request["approval_count"]:
            fail("approval_required")
        return request, tool, list(approvers.values())

    async def _check_api_request_evidence(self, actor, request):
        if request["reference"].get("kind") != "api" or not request.get("attempt_id"):
            return
        with self.service._db() as db:
            attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (request["attempt_id"],)).fetchone()
        if not attempt:
            fail("evidence_access_required")
        await self.service._work_check_evidence(actor, dict(attempt))

    async def _dispatch(self, actor, groups, body):
        # Lost-response retry after dispatch returns the stored state without re-sending.
        with self.service._db() as db:
            prior = self._request(db, actor, groups, body.get("external_request_id"), write=True)
            self._refuse_try_request(
                db.execute("SELECT mode FROM work_runs WHERE id=?", (prior["run_id"],)).fetchone()
            )
            cached = self._receipt(db, actor, body)
            if cached is not None and prior["reference"].get("kind") == "api":
                api_http.authorize_service(self._api_operation(db, prior["reference"], groups), actor)
                run = self.service._work_run(db, actor, groups, prior["run_id"], write=True)
                self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
                if prior["actor"] != value(actor, "id"):
                    fail("request_actor_mismatch")
        if cached is not None and prior["reference"].get("kind") == "api":
            await self._check_api_request_evidence(actor, prior)
            return {
                "ok": prior["state"] not in ("failed", "rejected", "unknown"),
                "request": self._public_request(prior),
            }
        if prior["actor"] != value(actor, "id"):
            fail("request_actor_mismatch")
        options_snapshot = await self.service._work_resolve_job_options(actor, prior["run_id"], prior["job_id"])
        actor, _, groups = await self._actor(actor)
        request, tool, approvers = await self._approved_request(actor, groups, prior["id"])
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
                self._scope(
                    db, reviewer, membership, current_run["system_id"], current_run["factory_id"], "approver"
                )
            self._revision(body, current["revision"])
            latest_snapshot = self.service._work_snapshot(db, current_run, request["job_id"])
            if (
                request["input_source_hash"] != self._request_source_hash(db, current_run, latest_snapshot, tool)
                or latest_tool["state"] != "approved"
                or latest_tool["revision"] != request["tool_revision"]
                or current_run["revision"] != request["run_revision"]
                or current != request
                or current["state"] != "ready"
            ):
                fail("request_stale")
            intent = db.execute(
                "SELECT * FROM work_request_intents WHERE hash=?", (digest(body.get("intent_token", "")),)
            ).fetchone()
            if (
                not intent
                or intent["consumed"]
                or intent["expires"] <= self.clock()
                or intent["request_id"] != request["id"]
                or intent["actor"] != value(actor, "id")
                or intent["binding"] != digest(self._binding(request))
            ):
                fail("confirmation_expired", "요청 내용을 다시 확인해 주세요.")
            db.execute("UPDATE work_request_intents SET consumed=1 WHERE hash=?", (intent["hash"],))
            api_http.prepare_request(tool["operation"], request["inputs"], actor)
            unresolved = db.execute(
                "SELECT id FROM work_external_requests WHERE run_id=? AND job_id=? AND id<>? AND state IN ('requested','accepted','running','reported_complete','unknown')",
                (request["run_id"], request["job_id"], request["id"]),
            ).fetchone()
            if unresolved:
                fail("previous_request_unresolved")
            attempt = self.service._work_begin_attempt(
                db,
                actor,
                groups,
                request["run_id"],
                request["job_id"],
                request["run_revision"],
                options_snapshot=options_snapshot,
            )
            inputs, sources, records = self._api_arguments(
                db, current_run, latest_snapshot["job"], latest_snapshot["inputs"], tool["operation"]
            )
            attempt["snapshot"].update(
                arguments=inputs,
                argument_sources=sources,
                tool_reference=tool["reference"],
                evidence_attempt_ids=[row["id"] for row in records],
                source_references=[
                    ref
                    for row in records
                    for ref in self.service._work_evidence_references(json.loads(row["snapshot"]))
                ],
            )
            db.execute(
                "UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",
                (dump(attempt["snapshot"]), attempt["id"]),
            )
            request["attempt_id"] = attempt["id"]
            request.update(state="requested", requested_at=self.clock(), revision=request["revision"] + 1)
            self._save_request(db, request)
            self._event(
                db,
                request["id"],
                actor,
                "request_dispatch",
                {"state": "requested", "correlation_id": request["correlation_id"]},
            )
            outcome = {"ok": True, "request": self._public_request(request)}
            self._remember(db, actor, body, outcome)
        # Durable request exists before network I/O. A timeout is UNKNOWN and
        # cannot enter this path again, even after a worker or browser restart.
        try:
            await self._check_api_request_evidence(actor, request)
            response = await api_http.invoke_http(
                tool["operation"],
                request["inputs"],
                actor,
                outputs=latest_snapshot["job"]["api_binding"]["outputs"],
                correlation_id=request["correlation_id"],
            )
            await self._check_api_request_evidence(actor, request)
            actor, _, groups = await self._actor(actor)
            with self.service._db() as db:
                run = self.service._work_run(db, actor, groups, request["run_id"], write=True)
                self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
                api_http.authorize_service(self._api_operation(db, request["reference"], groups), actor)
            result = {
                "state": "accepted"
                if response["status"] in ("succeeded", "partial")
                else "rejected"
                if response["status"] == "failed"
                else "unknown",
                "api_result": clean(response),
            }
            if response.get("job_number"):
                result["job_number"] = response["job_number"]
        except BaseException as error:
            self._observe(request["id"], "unknown", {"reason": "request_result_unknown"})
            if isinstance(error, asyncio.CancelledError):
                raise
        else:
            self._record_external(request["id"], result)
        with self.service._db() as db:
            result = self._request(db, actor, groups, request["id"])
        return {
            "ok": result["state"] not in {"failed", "rejected", "unknown"},
            "request": self._public_request(result),
        }

    def _observe(self, request_id, state, details):
        if state not in REQUEST_STATES:
            fail("external_state_invalid")
        with self.service._db(write=True) as db:
            row = db.execute("SELECT data FROM work_external_requests WHERE id=?", (request_id,)).fetchone()
            request = json.loads(row[0])
            if request["state"] == "effect_verified" or (
                request["state"] == "failed" and request.get("reason") == "effect_criterion_not_met"
            ):
                return  # A later poll cannot rewrite a settled effect observation/attempt.
            request.update(clean(details))
            request["state"] = state
            request["revision"] += 1
            request["observed_at"] = self.clock()
            self._save_request(db, request)
            if request.get("attempt_id") and state in {"effect_verified", "failed", "rejected"}:
                attempt = db.execute(
                    "SELECT status FROM work_attempts WHERE id=?", (request["attempt_id"],)
                ).fetchone()
                if attempt and attempt[0] == "running":
                    status = "succeeded" if state == "effect_verified" else "failed"
                    result = {
                        "status": status,
                        "completeness": "complete",
                        "external_request_id": request_id,
                        "reported_complete": request.get("reported_complete", False),
                        "effect_verified": request.get("effect_verified", False),
                        "effect_evidence": request.get("effect_evidence", []),
                        "reason": request.get("reason", ""),
                    }
                    if request["reference"].get("kind") == "api":
                        projection = request.get("api_result", {})
                        for key in ("items", "count", "field_labels", "http_status", "source"):
                            if key in projection:
                                result[key] = deepcopy(projection[key])
                        if projection.get("completeness"):
                            result["completeness"] = projection["completeness"]
                    self.service._work_finish_attempt(db, request["attempt_id"], status, result)
            if request.get("attempt_id") and state == "unknown":
                db.execute(
                    "UPDATE work_jobs SET status='unknown',revision=revision+1,reason='EES 요청 결과 확인 필요' WHERE run_id=? AND job_id=? AND current_attempt=?",
                    (request["run_id"], request["job_id"], request["attempt_id"]),
                )
            self._event(
                db,
                request_id,
                "EES",
                "request_observed",
                {
                    "state": state,
                    "revision": request["revision"],
                    "observation": clean(details),
                    "correlation_id": request["correlation_id"],
                },
            )

    def _record_external(self, request_id, result):
        # The connector may report completion; effect verification is a second
        # server observation and never inferred from a transport 200/success.
        if not isinstance(result, dict) or result.get("state") not in {
            "accepted",
            "running",
            "reported_complete",
            "failed",
            "rejected",
            "unknown",
        }:
            self._observe(request_id, "unknown", {"reason": "ees_response_invalid"})
            return
        details = {
            key: clean(result[key]) for key in ("job_number", "external_reference", "reason") if key in result
        }
        if "api_result" in result:
            details["api_result"] = clean(result["api_result"])
        if result["state"] == "reported_complete":
            details["reported_complete"] = True
        self._observe(request_id, result["state"], details)

    async def _reconcile(self, actor, groups, body):
        # Reconciliation never calls connector.request and never claims rollback.
        with self.service._db() as db:
            request = self._request(db, actor, groups, body.get("external_request_id"))
            tool = self._request_contract(db, groups, request["tool_contract_id"], request["reference"])
            run = self.service._work_run(db, actor, groups, request["run_id"])
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            if "operation" in tool:
                if request["actor"] != value(actor, "id"):
                    fail("request_actor_mismatch")
                if request["state"] not in (
                    "requested",
                    "accepted",
                    "running",
                    "reported_complete",
                    "unknown",
                    "effect_verified",
                ):
                    fail("api_request_not_dispatched", "접수한 요청의 상태를 확인할 수 있습니다.")
                api_http.observation_config(tool["operation"], actor)
        await self._inspect_reference(actor, request["reference"], "request")
        await self._check_api_request_evidence(actor, request)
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
        try:
            actor, groups = await self._reconcile_access(actor, request, tool)
            result = await api_http.observe_http(tool["operation"], actor, request)
            await self._reconcile_access(actor, request, tool)
            self._record_external(request["id"], result)
            if isinstance(result, dict) and result.get("state") == "reported_complete":
                if not request.get("effect_criterion"):
                    self._observe(request["id"], "reported_complete", {"reason": "effect_criterion_required"})
                else:
                    actor, groups = await self._reconcile_access(actor, request, tool)
                    observed = await api_http.observe_http(tool["operation"], actor, request, effect=True)
                    await self._reconcile_access(actor, request, tool)
                    if (
                        isinstance(observed, dict)
                        and observed.get("satisfied") is True
                        and observed.get("evidence")
                    ):
                        self._observe(
                            request["id"],
                            "effect_verified",
                            {
                                "reported_complete": True,
                                "effect_verified": True,
                                "effect_evidence": clean(observed["evidence"]),
                            },
                        )
                    elif (
                        isinstance(observed, dict)
                        and observed.get("satisfied") is False
                        and observed.get("evidence")
                    ):
                        self._observe(
                            request["id"],
                            "failed",
                            {
                                "reported_complete": True,
                                "effect_verified": False,
                                "effect_evidence": clean(observed["evidence"]),
                                "reason": "effect_criterion_not_met",
                            },
                        )
                    else:
                        self._observe(
                            request["id"],
                            "unknown",
                            {
                                "reported_complete": True,
                                "effect_verified": False,
                                "reason": "effect_observation_unknown",
                            },
                        )
        except asyncio.CancelledError:
            raise
        except WorkflowError:
            raise
        except Exception:
            self._observe(request["id"], "unknown", {"reason": "ees_status_unavailable"})
        with self.service._db() as db:
            return {"ok": True, "request": self._public_request(self._request(db, actor, groups, request["id"]))}

    async def _heartbeat(self, table, key_name, key):
        while True:
            await asyncio.sleep(max(0.02, self.lease_seconds / 3))
            with self.service._db(write=True) as db:
                db.execute(
                    f"UPDATE {table} SET lease=? WHERE {key_name}=? AND worker=?",
                    (self.clock() + self.lease_seconds, key, self.worker),
                )

    async def execute(self, user, body):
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
            return await self._execute_once(actor, body)
        started = time.monotonic()
        deadline = started + policy["deadline_seconds"]
        current_body, guard, outcome = body, None, None
        for number in range(policy["count"] + 1):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            context = {
                "root_request_id": body.get("request_id"),
                "number": number,
                "count": policy["count"],
                "deadline_seconds": policy["deadline_seconds"],
            }
            try:
                outcome = await asyncio.wait_for(
                    self._execute_once(actor, current_body, retry_guard=guard, retry_context=context),
                    timeout=remaining,
                )
            except TimeoutError:
                # Cancellation records UNKNOWN in _execute_once's finally. No
                # further read is allowed after a missing/timed-out response.
                with self.service._db(write=True) as db:
                    receipt = self._receipt(db, actor, current_body)
                    if receipt is None:
                        fail("read_retry_deadline", "조회 제한 시간 안에 실행 준비를 마치지 못했습니다.")
                    attempt = db.execute(
                        "SELECT status,result FROM work_attempts WHERE id=?", (receipt["attempt"]["id"],)
                    ).fetchone()
                    # run_id as in every other execution outcome: deleting a try
                    # finds its receipts by it.
                    outcome = {
                        "ok": False,
                        "attempt": {
                            "id": receipt["attempt"]["id"],
                            "run_id": run["id"],
                            "number": receipt["attempt"]["number"],
                            "status": "unknown",
                            "result": {"error": {"code": "read_retry_deadline"}},
                        },
                    }
                    self._event(
                        db,
                        receipt["attempt"]["id"],
                        actor,
                        "read_retry_timeout",
                        {"recorded_status": attempt["status"], "deadline_seconds": policy["deadline_seconds"]},
                    )
                    db.execute(
                        "UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?",
                        (dump(outcome), value(actor, "id"), current_body["request_id"], digest(current_body)),
                    )
            # Keep the original idempotency receipt tied to the latest recorded
            # attempt, including an unknown timeout; every attempt stays intact.
            with self.service._db(write=True) as db:
                db.execute(
                    "UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?",
                    (dump(outcome), value(actor, "id"), body["request_id"], digest(body)),
                )
            attempt = outcome["attempt"]
            result = attempt.get("result", {})
            confirmed = (
                attempt["status"] == "failed"
                and result.get("status") == "failed"
                and result.get("transport") == "failed"
                and result.get("failure_confirmed") is True
            )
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
                # Business deadlines
                # stop further retries without changing the first call policy.
                due = current.get("deadline", {}).get("at")
                if due and datetime.fromisoformat(due.replace("Z", "+00:00")).timestamp() <= self.clock():
                    break
                guard = {"snapshot": deepcopy(attempt["snapshot"]), "attempt_id": attempt["id"]}
                current_body = {
                    **body,
                    "expected_revision": run["revision"],
                    "request_id": "read-retry-" + digest([value(actor, "id"), body["request_id"], number + 1]),
                }
        if outcome is None:
            fail("read_retry_deadline", "조회 제한 시간 안에 실행 준비를 마치지 못했습니다.")
        return outcome

    def _retry_sources_match(self, db, run, current, prior, previous_attempt_id):
        active = db.execute(
            "SELECT current_attempt FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], current["job"]["id"])
        ).fetchone()
        if not active or active[0] != previous_attempt_id:
            return False

        def sources(snapshot):
            # A run's revision increments for this attempt itself. Compare its
            # actual input bytes; keep shared-setting revisions exact.
            return {
                key: {
                    field: value
                    for field, value in source.items()
                    if field != "revision" or source.get("scope") != "run"
                }
                for key, source in snapshot.get("settings_sources", {}).items()
            }

        return (
            all(
                current.get(key) == prior.get(key)
                for key in (
                    "definition",
                    "job",
                    "inputs",
                    "deadline",
                    "tool_reference",
                    "factory",
                    "condition_results",
                    "version",
                    "definition_hash",
                )
            )
            and sources(current) == sources(prior)
            and self.service._work_sources_current(db, run, prior)
        )

    async def _execute_once(self, user, body, *, retry_guard=None, retry_context=None):
        actor, caps, groups = await self._actor(user)
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, identifier(body.get("run_id")), write=True)
            snapshot = self.service._work_snapshot(db, run, identifier(body.get("job_id")))
            job = snapshot["job"]
            if "connection_id" in body:
                identifier(body["connection_id"])
                if not job.get("api_connections"):
                    fail("api_connection_invalid", "조회 API를 연결한 작업만 API 단위로 수행할 수 있습니다.")
            if tool_connection_required(job):
                fail("tool_connection_required", TOOL_CONNECTION_MESSAGE)
            if (
                not job.get("api_connections")
                and any(f["type"] == "files" and f.get("purpose") == "analysis" for f in job.get("inputs", []))
                and body.get("confirm_file_send") is not True
            ):
                fail("file_confirmation_required", "분석에 보낼 원본 파일과 받는 API를 먼저 확인하세요.")
        options_snapshot = await self.service._work_resolve_job_options(actor, run["id"], job["id"])
        kind = self._job_kind(job)
        if job.get("skills"):
            fail("skill_unavailable", "이전 스킬이 연결된 작업입니다. 지시문을 검토한 뒤 다시 게시해 주세요.")
        skill_snapshots = []
        if kind in {"human", "request"}:
            fail(
                "human_command_required", "사람 작업은 직접 확인하고, EES 요청은 요청 확인 창에서 진행해 주세요."
            )
        reference = None
        api_operation = None
        group = ReadGroup(self, job) if job.get("api_connections") else None
        if job.get("api_binding"):
            reference = self._api_reference(job["api_binding"])
            with self.service._db() as db:
                api_operation = self._api_operation(db, reference, groups)
            if not api_http.is_read(api_operation):
                fail("request_confirmation_required", "상태 변경 API는 요청 확인 후 실행해 주세요.")
        if group:
            with self.service._db() as db:
                group.resolve(db, actor, groups)
                group.collect(db, run)
            arguments, argument_sources, argument_records = {}, group.sources, group.records
            for record in argument_records:
                await self.service._work_check_evidence(actor, record)
        elif kind == "tool":
            if not api_operation:
                fail("api_binding_required", "기존 도구 대신 등록한 API를 연결하고 새 회차에서 실행해 주세요.")
            with self.service._db() as db:
                arguments, argument_sources, argument_records = self._api_arguments(
                    db, run, job, snapshot["inputs"], api_operation
                )
            for record in argument_records:
                await self.service._work_check_evidence(actor, record)
        elif kind == "ai":
            stored_results, evidence, records = {}, [], []
            source_references, source_decisions = [], {}
            with self.service._db() as db:
                # Include transitive declared prerequisites, never arbitrary
                # private jobs or another run's evidence.
                dependency_ids, todo = (
                    set(),
                    list(
                        self.service._work_prerequisite_jobs(
                            snapshot["definition"], job["id"], snapshot.get("condition_results")
                        )
                    ),
                )
                while todo:
                    dependency = todo.pop()
                    if dependency in dependency_ids:
                        continue
                    dependency_ids.add(dependency)
                    todo.extend(
                        self.service._work_prerequisite_jobs(
                            snapshot["definition"], dependency, snapshot.get("condition_results")
                        )
                    )
                for dependency in sorted(dependency_ids):
                    row = db.execute(
                        "SELECT a.* FROM work_jobs j JOIN work_attempts a ON a.id=j.current_attempt WHERE j.run_id=? AND j.job_id=?",
                        (run["id"], dependency),
                    ).fetchone()
                    if row:
                        records.append(dict(row))
                        source_decisions[dependency] = [
                            dict(item)
                            for item in db.execute(
                                "SELECT item_id,verdict,note,actor_id,result_revision FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=?",
                                (run["id"], dependency, row["id"]),
                            )
                        ]
            for record in records:
                await self.service._work_check_evidence(actor, record)
                source_snapshot = json.loads(record["snapshot"])
                source_references.extend(self.service._work_evidence_references(source_snapshot))
                saved_result = json.loads(record["result"])
                with self.service._db() as db:
                    source_job = db.execute(
                        "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], record["job_id"])
                    ).fetchone()
                    confirmed_partial = bool(
                        source_job and self.service._work_partial_confirmed(db, run, source_job)
                    )
                if (
                    record["status"] != "succeeded"
                    and not (record["status"] == "waiting_confirmation" and saved_result.get("amendment"))
                    and not confirmed_partial
                    and not (
                        record["status"] == "partial"
                        and job.get("result_block") == "ai_review"
                        and job.get("dependency_policy") == "all_resolved"
                    )
                ):
                    fail("evidence_required")
                stored_results.setdefault(record["job_id"], {})[record["id"]] = saved_result
                evidence.append({"job_id": record["job_id"], "call_id": record["id"]})
            if self.model is None:
                fail("model_unavailable")
            model_id = str(body.get("model_id") or snapshot.get("model_id") or "")
            model_identity = await self.model.resolve(actor, model_id)
            if not model_identity["id"]:
                fail("model_required")
        else:
            fail("execution_kind_invalid")
        actor, _, groups = await self._actor(actor)
        with self.service._db(write=True) as db:
            run = self.service._work_run(db, actor, groups, run["id"], write=True)
            if group:
                group.resolve(db, actor, groups)
            if api_operation:
                api_http.authorize_service(self._api_operation(db, reference, groups), actor)
            receipt = self._receipt(db, actor, body)
            if receipt is not None:
                if kind in {"tool", "ai"}:
                    # A client disconnect or revoked access can stop the final
                    # response after the immutable attempt was persisted. Read
                    # that outcome; never replay a stale "running" receipt.
                    previous = db.execute(
                        "SELECT status,result FROM work_attempts WHERE id=? AND actor_id=?",
                        (receipt.get("attempt", {}).get("id"), value(actor, "id")),
                    ).fetchone()
                    if previous and previous["status"] != "running":
                        receipt = {
                            **receipt,
                            "ok": previous["status"] in {"succeeded", "partial", "api_pending"},
                            "attempt": {
                                **receipt["attempt"],
                                "status": previous["status"],
                                "result": json.loads(previous["result"] or "{}"),
                            },
                        }
                return receipt
            if group:
                current_group = ReadGroup(self, job)
                current_group.collect(db, run)
                if current_group.sources != argument_sources:
                    fail("result_source_changed")
                group.prepare(db, run, value(actor, "id"), body.get("connection_id"), options_snapshot)
                if group.sends_file() and body.get("confirm_file_send") is not True:
                    fail("file_confirmation_required", "분석에 보낼 원본 파일과 받는 API를 먼저 확인하세요.")
            elif kind == "tool":
                current_arguments, current_sources, _ = self._api_arguments(
                    db, run, job, snapshot["inputs"], api_operation
                )
                if current_arguments != arguments or current_sources != argument_sources:
                    fail("result_source_changed")
            if retry_guard is not None:
                current = self.service._work_snapshot(db, run, job["id"])
                if not self._retry_sources_match(
                    db, run, current, retry_guard["snapshot"], retry_guard["attempt_id"]
                ):
                    fail("read_retry_source_changed", "입력이나 근거가 바뀌어 자동 재조회를 중단했습니다.")
            attempt = self.service._work_begin_attempt(
                db,
                actor,
                groups,
                run["id"],
                job["id"],
                body.get("expected_revision"),
                inputs=body.get("inputs"),
                options_snapshot=options_snapshot,
            )
            if retry_context is not None:
                attempt["snapshot"]["read_retry"] = deepcopy(retry_context)
            attempt["snapshot"]["skills"] = skill_snapshots
            if api_operation:
                attempt["snapshot"]["tool_reference"] = reference
            if kind == "tool":
                attempt["snapshot"]["arguments"] = arguments
                attempt["snapshot"]["argument_sources"] = argument_sources
                attempt["snapshot"]["source_references"] = [
                    ref
                    for record in argument_records
                    for ref in self.service._work_evidence_references(json.loads(record["snapshot"]))
                ]
                if group:
                    attempt["snapshot"]["source_references"].extend(group.references)
                attempt["snapshot"]["evidence_attempt_ids"] = [record["id"] for record in argument_records]
            db.execute(
                "UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",
                (dump(attempt["snapshot"]), attempt["id"]),
            )
            if kind == "ai":
                # Model identity is immutable per attempt. A restarted worker
                # cannot choose a newly available model in place of this one.
                attempt["snapshot"]["model"] = model_identity
                attempt["snapshot"]["source_references"] = source_references
                attempt["snapshot"]["evidence_attempt_ids"] = [record["id"] for record in records]
                db.execute(
                    "UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",
                    (dump(attempt["snapshot"]), attempt["id"]),
                )
            db.execute(
                "INSERT INTO work_job_claims VALUES(?,?,?,?,?)",
                (attempt["id"], value(actor, "id"), self.worker, self.clock() + self.lease_seconds, "running"),
            )
            outcome = {"ok": True, "attempt": deepcopy(attempt)}
            self._remember(db, actor, body, outcome)
        heartbeat = asyncio.create_task(self._heartbeat("work_job_claims", "attempt_id", attempt["id"]))
        status, result = "unknown", {"error": {"code": "execution_result_unknown"}}

        try:
            for record in argument_records if kind == "tool" else records:
                await self.service._work_check_evidence(actor, record)
            if group:
                result = await group.invoke(actor, attempt)
            elif kind == "tool":
                actor, _, groups = await self._actor(actor)
                with self.service._db() as db:
                    self._api_guard(db, actor, groups, attempt, arguments, argument_sources)
                result = await api_http.invoke_http(
                    api_operation, arguments, actor, outputs=job["api_binding"]["outputs"]
                )
                result = clean(
                    check_read_outputs(job, result, [(job["api_binding"], api_operation, result["items"])])
                )
                if job.get("result_block") == "human_confirm":
                    for item in result["items"]:
                        item["required"] = False

            elif job.get("result_block") in {"item_verdict", "ai_review"}:
                proposal_kind = "verdicts" if job["result_block"] == "item_verdict" else "report"
                principal = job.get("result_source_job_id")
                if proposal_kind == "verdicts" and principal not in stored_results:
                    fail("result_source_required")
                source_items = []
                if principal in stored_results:
                    source_items = next(iter(stored_results[principal].values())).get("items", [])
                if not isinstance(source_items, list) or any(
                    not isinstance(item, dict) or "id" not in item for item in source_items
                ):
                    fail("result_source_invalid")
                context = {
                    "context_id": attempt["id"],
                    "target_id": job["id"],
                    "revision": attempt["number"],
                    "kind": proposal_kind,
                    "model_identity": model_identity,
                    "item_ids": [str(item["id"]) for item in source_items],
                    "source": {
                        "results": stored_results,
                        "human_decisions": source_decisions,
                        "inputs": attempt["inputs"],
                        "skills": skill_snapshots,
                        "judgment_rules": {
                            "judgments": deepcopy(
                                job.get("judgments", snapshot["definition"].get("judgments", []))
                            ),
                            "suggestion_rules": deepcopy(job.get("suggestion_rules", {})),
                            "confirmation_notes": job.get("confirmation_notes", ""),
                        },
                        "limitations": [
                            "Attachment presence and access metadata do not prove document content or adequacy.",
                            "This is an AI suggestion, not a human decision or a sent report.",
                        ],
                    },
                }
                proposed = await self.model.propose(
                    actor,
                    model_identity["id"],
                    context,
                    job.get("instructions")
                    or "Review only the supplied current evidence; preserve unknowns and human decisions. Do not infer document adequacy from metadata.",
                )
                expected_context = {key: context[key] for key in ("context_id", "target_id", "revision", "kind")}
                if (
                    not isinstance(proposed, dict)
                    or proposed.get("ok") is not True
                    or proposed.get("context") != expected_context
                ):
                    fail("model_result_invalid")
                proposal = proposed.get("proposal")
                result = {
                    "status": "succeeded",
                    "completeness": "complete",
                    "actor": "AI",
                    "model": deepcopy(model_identity),
                    "context": expected_context,
                    "proposal": clean(proposal),
                    "is_proposal": True,
                    "saved_decision": False,
                    "sent": False,
                    "evidence": evidence,
                }
                if proposal_kind == "verdicts":
                    if not isinstance(proposal, list) or len(proposal) != len(source_items):
                        fail("model_result_invalid")
                    suggestions = {}
                    for item in proposal:
                        if (
                            not isinstance(item, dict)
                            or set(item) != {"item_id", "verdict", "reason"}
                            or item["item_id"] not in context["item_ids"]
                            or item["item_id"] in suggestions
                            or item["verdict"] not in {"approved", "failed", "unknown", "action_required"}
                            or not isinstance(item["reason"], str)
                        ):
                            fail("model_result_invalid")
                        suggestions[item["item_id"]] = item
                    result["items"] = [
                        {
                            **deepcopy(item),
                            "ai_suggestion": suggestions[str(item["id"])]["reason"],
                            "ai_proposal": deepcopy(suggestions[str(item["id"])]),
                        }
                        for item in source_items
                    ]
                elif not isinstance(proposal, str) or len(proposal) > 100_000:
                    fail("model_result_invalid")
                else:
                    result["summary"] = proposal
            else:
                node = {
                    "id": job["id"],
                    "execution": {
                        **job.get("execution", {}),
                        "kind": "ai",
                        "model_id": model_identity["id"],
                        "evidence": evidence,
                    },
                }
                results = stored_results
                result = await self.model.invoke(
                    actor,
                    node,
                    {
                        "run_id": run["id"],
                        "model_identity": model_identity,
                        "instructions": [job.get("instructions", "")],
                        "skills": skill_snapshots,
                    },
                    results,
                    attempt["inputs"],
                )
                from .contract import _evaluate_summary

                validation = _evaluate_summary(node["execution"], result, results)
                if validation["status"] != "succeeded":
                    result = {
                        "status": "unknown",
                        "completeness": "unknown",
                        "error": {"code": "model_result_ungrounded"},
                    }
            if not isinstance(result, dict):
                result = {"status": "unknown", "error": {"code": "result_invalid"}}
            status = result.get("status", "unknown")
            if status == "succeeded" and result.get("completeness") not in {"complete", "empty"}:
                status = "partial"
            if status not in {"succeeded", "failed", "partial", "unknown"} and not (
                group and group.single and status == "api_pending" and result.get("next_connection_id")
            ):
                status = "unknown"
        except asyncio.CancelledError:
            raise
        except WorkflowError as error:
            status, result = (
                (
                    "unknown"
                    if error.code == "api_io_unknown"
                    else "failed"
                    if api_operation
                    and error.code
                    in ("api_result_mapping_invalid", "api_response_invalid", "api_response_too_large")
                    else "blocked"
                ),
                {"error": {"code": error.code}},
            )
        except Exception:
            status, result = "unknown", {"error": {"code": "execution_result_unknown"}}
        finally:
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
            if api_operation or group:
                try:
                    actor, _, groups = await self._actor(actor)
                    for record in argument_records:
                        await self.service._work_check_evidence(actor, record)
                except WorkflowError as error:
                    status, result = "unknown", {"error": {"code": error.code}}
            with self.service._db(write=True) as db:
                if api_operation or group:
                    try:
                        if group:
                            group.guard(db, actor, groups, attempt)
                        else:
                            self._api_guard(db, actor, groups, attempt, arguments, argument_sources)
                    except WorkflowError as error:
                        status, result = "unknown", {"error": {"code": error.code}}
                claim = db.execute(
                    "SELECT * FROM work_job_claims WHERE attempt_id=?", (attempt["id"],)
                ).fetchone()
                if (
                    claim["state"] == "running"
                    and claim["worker"] == self.worker
                    and claim["lease"] >= self.clock()
                ):
                    if group and group.received and status in ("succeeded", "api_pending"):
                        db.execute("SAVEPOINT response_files")
                        try:
                            group.save_received(db, actor, attempt["run_id"], result)
                        except WorkflowError as error:
                            db.execute("ROLLBACK TO response_files")
                            status, result = "failed", {"status": "failed", "error": {"code": error.code}}
                        finally:
                            db.execute("RELEASE response_files")
                    self.service._work_finish_attempt(db, attempt["id"], status, clean(result))
                    db.execute(
                        "UPDATE work_job_claims SET state=?,worker=NULL,lease=NULL WHERE attempt_id=?",
                        (status, attempt["id"]),
                    )
                else:
                    status = "unknown"
        actor, _, groups = await self._actor(actor)
        await self.service._work_check_evidence(actor, {**attempt, "actor_id": value(actor, "id")})
        with self.service._db() as db:
            self.service._work_run(db, actor, groups, run["id"])
        # A valid partial read is a processed command, not a transport failure.
        # Its evidence/job status remains partial and still needs confirmation.
        outcome = {
            "ok": status in {"succeeded", "partial", "api_pending"},
            "attempt": {**attempt, "status": status, "result": result},
        }
        with self.service._db(write=True) as db:
            db.execute(
                "UPDATE work_operation_receipts SET outcome=? WHERE actor=? AND request_id=? AND payload_hash=?",
                (dump(outcome), value(actor, "id"), body["request_id"], digest(body)),
            )
        return outcome

    def _api_arguments(self, db, run, job, inputs, operation):
        binding = job["api_binding"]
        arguments, sources, records = {}, {}, []
        snapshot = json.loads(run["snapshot"])
        definition = snapshot["definition"]
        prerequisites = self.service._work_prerequisite_jobs(
            definition, job["id"], snapshot.get("condition_results")
        )
        fields = {field["name"]: field for field in operation["inputs"]}
        for name, source in binding["inputs"].items():
            if name not in fields:
                fail("api_arguments_invalid")
            if "constant" in source:
                arguments[name] = deepcopy(source["constant"])
            elif "input" in source:
                if source["input"] in inputs:
                    arguments[name] = inputs[source["input"]]
            elif source.get("context") in ("system_id", "factory_id"):
                arguments[name] = run[source["context"]]
            else:
                spec = source.get("result") or {}
                if spec.get("job_id") not in prerequisites or spec.get("confirmed") is not True:
                    fail("result_binding_invalid")
                row = db.execute(
                    "SELECT a.*,j.status AS business_status FROM work_jobs j JOIN work_attempts a ON a.id=j.current_attempt WHERE j.run_id=? AND j.job_id=?",
                    (run["id"], spec["job_id"]),
                ).fetchone()
                if (
                    not row
                    or row["business_status"] != "completed"
                    or row["status"] not in ("succeeded", "waiting_confirmation")
                ):
                    fail("confirmed_result_required")
                previous = json.loads(row["result"])
                if previous.get("completeness") not in ("complete", "empty"):
                    fail("complete_result_required")
                if json.loads(row["inputs"]) != self.service._work_snapshot(db, run, spec["job_id"])["inputs"]:
                    fail("result_source_changed")
                chosen = [item for item in previous.get("items", []) if item.get("selected", True) is not False]
                if row["status"] == "waiting_confirmation":
                    # A list edit keeps the attempt in waiting_confirmation. The job and
                    # decisions for this exact revision record the user's confirmation.
                    if (
                        not previous.get("amendment")
                        or definition["nodes"][spec["job_id"]].get("result_block") != "list_confirm"
                    ):
                        fail("confirmed_result_required")
                    confirmed = {
                        decision["item_id"]
                        for decision in db.execute(
                            "SELECT item_id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=? AND result_revision=? AND verdict='completed'",
                            (run["id"], row["job_id"], row["id"], row["number"]),
                        )
                    }
                    if not chosen or confirmed != {item["id"] for item in chosen}:
                        fail("confirmed_result_required")
                if any(spec.get("field") not in item.get("row", {}) for item in chosen):
                    fail("result_binding_invalid")
                values = [item["row"][spec["field"]] for item in chosen]
                if len(values) == 1 and api_http._matches(values[0], fields[name]["type"]):
                    arguments[name] = values[0]
                elif fields[name]["type"] == "array":
                    arguments[name] = values
                else:
                    fail("api_result_cardinality", "다음 작업의 입력으로 사용할 결과 한 건을 확정해 주세요.")
                sources[name] = {
                    "job_id": row["job_id"],
                    "attempt_id": row["id"],
                    "result_hash": digest(previous),
                }
                records.append(dict(row))
        if any(field.get("required") and field["name"] not in arguments for field in fields.values()):
            fail("api_input_required")
        if any(not api_http._matches(val, fields[name]["type"]) for name, val in arguments.items()):
            fail("api_input_type")
        return clean(arguments), sources, records

    def _request_source_hash(self, db, run, snapshot, tool):
        metadata = {"inputs": snapshot["inputs"], "sources": snapshot["settings_sources"]}
        if "operation" in tool:
            values, sources, _ = self._api_arguments(
                db, run, snapshot["job"], snapshot["inputs"], tool["operation"]
            )
            metadata.update(resolved=values, evidence=sources)
        return digest(metadata)

    def _api_guard(self, db, actor, groups, attempt, arguments, sources):
        run = self.service._work_run(db, actor, groups, attempt["run_id"], write=True)
        snapshot = self.service._work_snapshot(db, run, attempt["job_id"])
        previous = attempt["snapshot"]
        operation = self._api_operation(db, previous["tool_reference"], groups)
        api_http.authorize_service(operation, actor)
        current, current_sources, records = self._api_arguments(
            db, run, snapshot["job"], snapshot["inputs"], operation
        )
        for record in records:
            source_ref = json.loads(record["snapshot"]).get("tool_reference") or {}
            if source_ref.get("kind") == "api":
                api_http.authorize_service(self._api_operation(db, source_ref, groups), actor)
        deadline = (snapshot.get("deadline_source") or {}).get("value")
        prior_deadline = (previous.get("deadline_source") or {}).get("value")
        # digest, not ==: Python treats [1] and [True] as equal, and a result read with the old value must not pass.
        if (
            digest(current) != digest(arguments)
            or current_sources != sources
            or snapshot["inputs"] != previous["inputs"]
            or deadline != prior_deadline
            or not self.service._work_sources_current(db, run, previous)
        ):
            fail("result_source_changed")
        self._guard_claim(db, actor, attempt)
        return operation

    def _guard_claim(self, db, actor, attempt):
        claim = db.execute(
            "SELECT c.*, a.status AS attempt_state, j.status AS job_state, j.current_attempt FROM work_job_claims c JOIN work_attempts a ON c.attempt_id=a.id JOIN work_jobs j ON j.run_id=a.run_id AND j.job_id=a.job_id WHERE c.attempt_id=?",
            (attempt["id"],),
        ).fetchone()
        if (
            not claim
            or claim["state"] != "running"
            or claim["worker"] != self.worker
            or claim["lease"] < self.clock()
            or claim["actor"] != value(actor, "id")
            or claim["attempt_state"] != "running"
            or claim["job_state"] != "running"
            or claim["current_attempt"] != attempt["id"]
        ):
            fail("scope_claim_lost")

    async def state(self, user, system_id="", run_id="", *, allow_try=False):
        # allow_try: only try_state, which checked the window key, reads a try here.
        actor, caps, groups = await self._actor(user)
        requests, request_records = [], []
        with self.service._db() as db:
            if run_id:
                (self.service._work_run if allow_try else self.service._work_real_run)(db, actor, groups, run_id)
                for row in db.execute(
                    "SELECT data FROM work_external_requests WHERE run_id=? ORDER BY id", (run_id,)
                ):
                    record = json.loads(row[0])
                    public = self._public_request(record)
                    public["events"] = [
                        {
                            "state": json.loads(event["data"]).get("state", event["kind"]),
                            "kind": event["kind"],
                            "actor": event["actor"],
                            "created_at": event["created_at"],
                        }
                        for event in db.execute(
                            "SELECT * FROM work_operation_events WHERE target=? ORDER BY id", (record["id"],)
                        )
                    ]
                    request_records.append((record, public))
        for record, public in request_records:
            try:
                if record["reference"].get("kind") == "api":
                    if record["actor"] != value(actor, "id"):
                        fail("evidence_access_required")
                    await self._check_api_request_evidence(actor, record)
                await self._inspect_reference(actor, record["reference"], "request")
                public["inputs"] = deepcopy(record["inputs"])
            except WorkflowError:
                public.pop("effect_evidence", None)
                public.pop("api_result", None)
                public["evidence_access_required"] = True
            requests.append(public)
        models = await self.model.available(actor)
        return {"ok": True, "requests": requests, "models": models}

    @staticmethod
    def _job_kind(job):
        return (
            "request"
            if job.get("result_block") == "change_request"
            else job.get("mode", job.get("kind", job.get("execution", {}).get("kind", "human")))
        )

    def validate_publication(self, db, definition, actor, groups, *, authoring=True, factory_id=""):
        from .api_binding import retired_binding_errors

        errors = retired_binding_errors(definition)
        for job in definition.get("nodes", {}).values():
            if job.get("skills"):
                errors.append(job["id"] + ": 이전 스킬을 해제하고 지시문을 입력해 주세요.")
        return errors

    async def _reconcile_access(self, actor, request, tool):
        actor, _, groups = await self._actor(actor)
        await self._inspect_reference(actor, request["reference"], "request")
        with self.service._db() as db:
            run = self.service._work_run(db, actor, groups, request["run_id"])
            self._scope(db, actor, groups, run["system_id"], run["factory_id"], "requester")
            current = self._request_contract(db, groups, tool["id"], tool["reference"])
            if current["state"] != "approved" or current["revision"] != request["tool_revision"]:
                fail("tool_review_required")
        return actor, groups
