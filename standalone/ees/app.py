"""One browser origin, one React entry point and an explicit EES-only HTTP API."""

from __future__ import annotations

import json
import os
import secrets
import sqlite3
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from starlette.middleware.gzip import GZipMiddleware

from . import credentials, criteria, signup, starters, training
from .accounts import SESSION_SECONDS, AccountError, csrf
from .engine import attachments
from .engine.authoring import WorkflowError
from .engine.definition import SYSTEMS
from .lan import team_origin
from .models import loopback
from .service import Work
from .storage import WEB_ROOT, SetupError, check_location

WORK_COMMANDS = {
    "create_workflow",
    "copy_workflow",
    "save_draft",
    "validate_workflow",
    "publish_workflow",
    "unpublish_workflow",
    "delete_workflow",
    "start_run",
    "start_scope",
    "try_open",
    "try_restart",
    "save_inputs",
    "save_settings",
    "claim_task",
    "release_task",
    "human_confirm",
    "review_job",
    "confirm_list",
    "confirm_verdicts",
    "save_review_draft",
    "decide",
    "close_run",
    "cancel_run",
    "save_access",
    "save_factory",
}
OPERATIONS = {
    "api_service_save",
    "api_change_preview",
    "api_import_preview",
    "api_probe",
    "api_save",
    "api_delete",
    "api_delete_preview",
    "api_test",
    "execute_job",
    "request_prepare",
    "request_intent",
    "request_dispatch",
    "request_cancel",
    "request_approve",
    "request_reconcile",
}
MAX_BODY = 2_000_000
WEB = WEB_ROOT / "dist"


class StrictBody(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Credentials(StrictBody):
    email: str = Field(min_length=1, max_length=254)
    password: SecretStr = Field(min_length=1)


class PasswordChange(StrictBody):
    current: SecretStr = Field(min_length=1)
    password: SecretStr


class Signup(Credentials):
    name: str = Field(min_length=1, max_length=120)
    systems: list[str] = Field(min_length=1, max_length=len(signup.AVAILABLE))


class SignupGroup(StrictBody):
    id: str = Field(min_length=1, max_length=200)
    version: str = Field(min_length=1, max_length=64)


class SignupGrant(StrictBody):
    system_id: str = Field(min_length=1, max_length=64)
    factory_id: str = Field(default="*", max_length=200)
    roles: list[str] = Field(min_length=1, max_length=5)


class SignupDecision(StrictBody):
    id: str = Field(min_length=1, max_length=64)
    decision: Literal["approve", "reject"]
    groups: list[SignupGroup] = Field(default_factory=list, max_length=100)
    grants: list[SignupGrant] = Field(default_factory=list, max_length=len(signup.AVAILABLE))


class Edit(StrictBody):
    id: str = Field(default="", max_length=200)
    name: str = Field(min_length=1, max_length=120)
    expected_revision: int = Field(ge=0)


class EditUser(Edit):
    email: str = Field(min_length=1, max_length=254)
    role: Literal["admin", "user"]
    enabled: bool
    reset: bool = False


class EditGroup(Edit):
    members: list[str] = Field(max_length=10000)


def _error(code: str, message: str, status: int):
    return JSONResponse({"ok": False, "error": {"code": code, "message": message}}, status_code=status)


def _status(code: str) -> int:
    if code == "unauthorized":
        return 401
    if code.endswith(("_forbidden", "_denied")) or code in {
        "admin_required",
        "access_denied",
        "evidence_access_required",
    }:
        return 403
    if code.endswith("_not_found"):
        return 404
    if code.endswith(("_conflict", "_changed", "_duplicate", "_expired")) or code in {
        "validation_required",
        "already_claimed",
        "run_completed",
        "execution_overlap",
        "try_running",
        "api_in_use",
    }:
        return 409
    if code in {"workspace_unavailable", "authorization_unavailable", "api_catalog_unavailable"}:
        return 503
    return 400


def result(data: dict) -> JSONResponse:
    if data.get("ok", True):
        return JSONResponse(data)
    error = data.get("error", {})
    if not error:
        inner = data.get("attempt", {}).get("result") or data.get("result") or {}
        error = inner.get("error", {}) if isinstance(inner, dict) else {}
        data["error"] = {
            "code": error.get("code", "execution_unknown"),
            "message": error.get(
                "message", "실행 결과를 확인해 주세요. 결과가 불명확하면 먼저 실행 기록을 확인하세요."
            ),
        }
    return JSONResponse(data, status_code=_status(data["error"]["code"]))


def _origins(origin: str, *, team: bool = False, registered: bool = False) -> set[str]:
    if registered and not team:
        raise SetupError("등록된 사내 주소는 관리 명령으로만 전환할 수 있습니다.")
    if team:
        # Explicit managed cutover only. Never derive the trusted origin from request headers.
        try:
            parts = urlsplit(origin)
            port = 80 if parts.port is None else parts.port
            if parts.hostname and team_origin(parts.hostname, port, registered=registered) == origin:
                return {origin}
        except ValueError:
            pass
        raise SetupError("기존 PC의 사내 IPv4 주소와 등록된 포트를 확인해 주세요.")
    parts = urlsplit(origin)
    if (
        not parts.hostname
        or parts.username is not None
        or parts.password is not None
        or parts.path
        or parts.query
        or parts.fragment
        or origin != f"{parts.scheme}://{parts.netloc}"
        or (parts.scheme != "https" and not (parts.scheme == "http" and loopback(parts.hostname)))
    ):
        raise SetupError("외부 주소는 https://호스트 형식으로 지정해 주세요. 로컬 주소만 HTTP를 지원합니다.")
    allowed = {origin}
    if loopback(parts.hostname):
        suffix = f":{parts.port}" if parts.port else ""
        allowed.update(f"{parts.scheme}://{host}{suffix}" for host in ("localhost", "127.0.0.1", "[::1]"))
    return allowed


async def validate_body(request: Request):
    if request.method == "POST":
        try:
            # Starlette caches the parsed body. Reject out-of-range numbers and invalid Unicode
            # before dispatch (including external actions with a result to persist).
            body = await request.json()
            if (
                request.url.path in ("/api/files", "/api/file-probe")
                and isinstance(body, dict)
                and "content" in body
            ):
                # Avoid serializing another 40 MiB just to check UTF-8. _decode
                # checks the exact Base64 payload and per-file byte limit.
                if not isinstance(body["content"], str) or not body["content"].isascii():
                    raise ValueError
                body = {k: v for k, v in body.items() if k != "content"}
            if request.url.path == "/api/file-probe" and isinstance(body, dict) and "files" in body:
                entries = body["files"]
                if not isinstance(entries, list) or not 1 <= len(entries) <= 3:
                    raise ValueError
                names = []
                for entry in entries:
                    if (
                        not isinstance(entry, dict)
                        or set(entry) != {"name", "content"}
                        or not isinstance(entry["content"], str)
                        or not entry["content"].isascii()
                    ):
                        raise ValueError
                    names.append(entry["name"])
                body = {**body, "files": names}
            metadata = json.dumps(body, ensure_ascii=False, allow_nan=False).encode()
            if request.url.path == "/api/file-probe" and len(metadata) > MAX_BODY:
                raise AccountError("request_size", "시험 요청 설정의 크기를 줄여 주세요.", 413)
        except (ValueError, OverflowError, RecursionError):
            raise AccountError("invalid_json", "JSON 값과 문자 인코딩을 확인해 주세요.", 422) from None


def create_app(
    data: Path,
    origin: str = "http://127.0.0.1:8080",
    *,
    web: Path | None = WEB,
    team: bool = False,
    registered: bool = False,
) -> FastAPI:
    if web is not None:
        check_location(data, web)
    origins = _origins(origin, team=team, registered=registered)
    secure = origin.startswith("https://")
    scheme = urlsplit(origin).scheme
    cookie = "__Host-ees_session" if secure else "ees_session"
    work = Work(data)
    work.starters = starters.register(work)
    criteria.initialize(work)
    accounts = work.accounts
    app = FastAPI(
        title="EES Work", docs_url=None, redoc_url=None, openapi_url=None, dependencies=[Depends(validate_body)]
    )
    app.state.work = work
    vault = credentials.Vault(data)
    enrollment_keys = credentials.EnrollmentKeys()

    @app.middleware("http")
    async def guard(request: Request, call_next):
        current = f"{scheme}://{request.headers.get('host', '')}"
        if (
            len(request.headers.getlist("host")) != 1
            or len(request.headers.getlist("origin")) > 1
            or current not in origins
            or request.headers.get("origin", current) != current
        ):
            return _error("origin_denied", "접속 주소를 확인해 주세요.", 403)
        path = request.url.path
        if path.startswith("/api/") and path != "/api/health":
            if request.headers.get("x-ees-request") != "workspace":
                return _error("request_invalid", "업무 화면에서 다시 시도해 주세요.", 403)
            if request.method == "POST":
                if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
                    return _error("json_required", "JSON 요청이 필요합니다.", 415)
                size = request.headers.get("content-length", "")
                limit = attachments.UPLOAD_BODY if path == "/api/files" else MAX_BODY
                if path == "/api/file-probe":
                    limit += attachments.PROBE_BODY
                if not size.isdecimal() or len(size) > 8 or int(size) > limit:
                    return _error("request_size", "요청 크기를 확인해 주세요.", 413)
            public = (request.method, path) in {
                ("GET", "/api/session"),
                ("POST", "/api/login"),
                ("GET", "/api/signup"),
                ("POST", "/api/signup"),
            }
            if not public:
                token = request.cookies.get(cookie, "")
                if not token:
                    return _error("session_expired", "다시 로그인해 주세요.", 401)
                if not secrets.compare_digest(
                    csrf(token).encode(), request.headers.get("x-ees-csrf", "").encode()
                ):
                    return _error("session_changed", "다른 창에서 로그인 정보가 변경되었습니다.", 401)
        context = credentials.current.set(vault)
        try:
            response = await call_next(request)
        finally:
            credentials.current.reset(context)
        response.headers.update(
            {
                "Cache-Control": "public, max-age=31536000, immutable"
                if (path.startswith("/assets/") and response.status_code == 200)
                else "no-store",
                "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
                "object-src 'none'; base-uri 'none'; form-action 'self'",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
                "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            }
        )
        return response

    @app.exception_handler(AccountError)
    async def account_error(_request, exc):
        return _error(exc.code, exc.message, exc.status)

    @app.exception_handler(WorkflowError)
    async def business_error(_request, exc):
        return _error(exc.code, exc.message, _status(exc.code))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request, _exc):
        # No request bodies or password values in responses or logs.
        return _error("invalid_input", "입력한 항목의 형식과 길이를 확인해 주세요.", 422)

    @app.exception_handler(sqlite3.Error)
    async def storage_error(_request, _exc):
        return _error("storage_unavailable", "저장소를 확인할 수 없습니다. 관리자에게 문의해 주세요.", 503)

    def signed_in(request: Request):
        return accounts.session(request.cookies.get(cookie, ""))

    def current(account=Depends(signed_in)):
        if account["must_change"]:
            raise AccountError("password_change_required", "임시 비밀번호를 변경해 주세요.", 403)
        return account

    def administrator(account=Depends(current)):
        if account["role"] != "admin":
            raise AccountError("admin_required", "관리자 권한이 필요합니다.", 403)
        return account

    def session_response(token):
        response = JSONResponse({"user": accounts.session(token), "csrf": csrf(token)})
        response.set_cookie(
            cookie, token, httponly=True, secure=secure, samesite="strict", path="/", max_age=SESSION_SECONDS
        )
        return response

    @app.get("/api/health")
    def health(response: Response):
        deployment_time = getattr(app.state, "deployment_time", None)
        if deployment_time and (stamp := deployment_time()):
            response.headers["x-ees-deployed-at"] = stamp
        return {"ok": True}

    @app.get("/api/session")
    def session(request: Request):
        token = request.cookies.get(cookie, "")
        try:
            return {"user": accounts.session(token), "csrf": csrf(token)}
        except AccountError:
            return {"user": None}

    @app.get("/api/signup")
    def signup_options():
        return {"systems": signup.AVAILABLE}

    @app.post("/api/signup", status_code=202)
    def submit_signup(request: Request, body: Signup):
        signup.submit(
            accounts,
            name=body.name,
            email=body.email,
            password=body.password.get_secret_value(),
            systems=body.systems,
            address=request.client.host if request.client else "local",
        )
        return {"ok": True}

    @app.post("/api/login")
    def login(request: Request, body: Credentials):
        address = request.client.host if request.client else "local"
        token = accounts.login(body.email, body.password.get_secret_value(), address)
        previous = request.cookies.get(cookie)
        if previous:
            accounts.logout(previous)
        return session_response(token)

    @app.post("/api/logout")
    def logout(request: Request):
        accounts.logout(request.cookies.get(cookie, ""))
        response = JSONResponse({"ok": True})
        response.delete_cookie(cookie, path="/", secure=secure, httponly=True, samesite="strict")
        return response

    @app.post("/api/password")
    def password(request: Request, body: PasswordChange, _=Depends(signed_in)):
        token = accounts.change_password(
            request.cookies[cookie], body.current.get_secret_value(), body.password.get_secret_value()
        )
        return session_response(token)

    @app.get("/api/admin")
    def admin(user=Depends(administrator)):
        directory = accounts.directory(user["id"])
        try:
            registry = json.loads(os.getenv("EES_WORK_API_SERVICES", "{}"))
        except ValueError:
            registry = {}
        with work._db() as db:
            factories = [
                {**dict(row), "attributes": json.loads(row["attributes"])}
                for row in db.execute("SELECT * FROM work_factories ORDER BY system_id,name")
            ]
            access = [
                {**dict(row), "roles": json.loads(row["roles"]), "active": bool(row["active"])}
                for row in db.execute("SELECT * FROM work_access ORDER BY system_id,factory_id")
            ]
            mappings = [dict(row) for row in db.execute("SELECT * FROM system_groups WHERE active=1")]
            services = [
                {
                    **dict(row),
                    "configured": row["id"] in (*training.SERVICES, training.PRACTICE_SERVICE)
                    or isinstance(registry, dict)
                    and isinstance(registry.get(row["id"]), dict)
                    and bool(registry[row["id"]].get("base_url")),
                }
                for row in db.execute("SELECT * FROM work_api_services ORDER BY name")
            ]
        return {
            **directory,
            "systems": [*SYSTEMS, "COMMON"],
            "approval_groups": signup.group_options(directory["groups"], access, mappings),
            "factories": factories,
            "access": access,
            "mappings": mappings,
            "services": services,
            "model_configured": bool(work.operations.model.model),
        }

    @app.post("/api/admin/signup")
    def decide_signup(body: SignupDecision, user=Depends(administrator)):
        return signup.review(work, user, **body.model_dump())

    @app.post("/api/admin/user")
    def save_user(body: EditUser, user=Depends(administrator)):
        return accounts.save_user(user["id"], **body.model_dump())

    @app.post("/api/admin/group")
    def save_group(body: EditGroup, user=Depends(administrator)):
        return accounts.save_group(user["id"], **body.model_dump())

    by_endpoint = {provider.read: key for key, provider in training.OPERATIONS.items()}

    async def provider_access(request: Request, user=Depends(current)):
        # A saved HTTP bookmark is subject to the same current group and
        # withdrawal checks as a workflow or a catalog test.
        _, _, groups = await work._work_actor(user)
        with work._db() as db:
            op = work.api_catalog.resolve(db, by_endpoint[request.scope["endpoint"]], groups=groups)
            training.provider_for(op)

    app.include_router(training.router, dependencies=[Depends(provider_access)])

    @app.get("/api/graph")
    async def graph(run_id: str = "", user=Depends(current)):
        return result(await work.graph(user, run_id))

    @app.get("/api/workspace")
    async def workspace(
        workflow_id: str = "", run_id: str = "", system_id: str = "", factory_id: str = "", user=Depends(current)
    ):
        return result(await work.workspace_state(user, workflow_id, run_id, system_id, factory_id))

    @app.get("/api/criteria")
    async def list_criteria(workflow_id: str, user=Depends(current)):
        return await criteria.read(work, user, workflow_id)

    @app.post("/api/criteria")
    async def change_criterion(body: criteria.Change, user=Depends(current)):
        return await criteria.change(work, user, body)

    def local_enrollment(request):
        # The managed listener has one exact host and disables proxy headers.
        # Other team PCs use a one-time encrypted submission for credentials.
        return secure or (
            request.client is not None
            and (
                request.client.host in ("127.0.0.1", "::1")
                or team
                and request.client.host == urlsplit(origin).hostname
            )
        )

    @app.get("/api/connections")
    def connections(request: Request, user=Depends(current)):
        local = local_enrollment(request)
        return {
            "can_grant": (local or team) and user["role"] == "admin",
            "local": local,
            "sealed_required": team and not local,
            "persistent": vault.persistent,
            "routes": [
                route.public(user) for route in vault.routes().values() if user["id"] in route["actor_ids"]
            ],
        }

    @app.post("/api/connections")
    def enroll(request: Request, body: dict, user=Depends(current)):
        if not local_enrollment(request):
            if not team:
                credentials.denied()
            session = csrf(request.cookies[cookie])
            if body == {"begin_enrollment": True}:
                return enrollment_keys.issue(session)
            # The vault validates the exact grant fields and administrator role again.
            no_auth = (
                set(body) <= {"grant", "approve_http"}
                and isinstance(body.get("grant"), dict)
                and body["grant"].get("scope") == "none"
            )
            if not no_auth:
                body = enrollment_keys.open(session, body)
        # This separate channel has no retry fingerprints, request receipts or command audit bodies.
        return {"route": vault.enroll(user, body)}

    @app.get("/api/catalog")
    async def catalog(user=Depends(current)):
        return {"ok": True, "api_catalog": await work.api_catalog.state(user)}

    @app.get("/api/operations")
    async def operations(system_id: str = "", run_id: str = "", user=Depends(current)):
        return result(await work.operations.state(user, system_id, run_id))

    @app.post("/api/files")
    async def run_files(body: dict, user=Depends(current)):
        return await attachments.exchange(work, user, body)

    @app.post("/api/file-probe")
    async def file_probe(request: Request, body: dict, user=Depends(current)):
        # The file is transient. Keep it out of run attachments and command payloads.
        try:
            return result(
                await work.operations.probe_file(user, body, may_grant=team or local_enrollment(request))
            )
        except (TypeError, KeyError, ValueError, OverflowError, RecursionError):
            return _error("invalid_command", "파일과 시험 요청 설정을 확인하세요.", 400)

    @app.post("/api/trial")
    async def trial(body: dict, user=Depends(current)):
        return result(await work.try_state(user, body))

    @app.post("/api/options")
    async def options(body: dict, user=Depends(current)):
        return result(await work.input_options(user, body))

    @app.post("/api/command")
    async def command(body: dict, user=Depends(current)):
        action = body.get("action")
        if (
            not isinstance(action, str)
            or action not in WORK_COMMANDS | OPERATIONS
            or (action == "api_import_preview" and (body.get("source_url") or not body.get("source_text")))
            or type(body.get("expected_revision")) is not int
            or not isinstance(body.get("request_id"), str)
        ):
            return _error("command_invalid", "변경 작업과 버전을 확인해 주세요.", 400)
        try:
            if action in OPERATIONS:
                return result(await work.operations.command(user, body))
            return result(await work.workspace_command(user, body))
        except (TypeError, KeyError, ValueError, OverflowError, RecursionError):
            return _error("invalid_command", "저장할 항목과 연결 정보를 확인해 주세요.", 400)

    if web is None:
        return app
    if (web / "assets").is_dir():
        # Compress only immutable, public bundles. Sessions, API responses and
        # the HTML entry point stay outside the compression boundary.
        assets = GZipMiddleware(StaticFiles(directory=web / "assets"), minimum_size=1024, compresslevel=4)
        app.mount("/assets", assets, name="assets")

    @app.get("/{path:path}")
    def index(path: str):
        if path.startswith(("api/", "assets/")) or path == "api":
            return _error("not_found", "항목을 찾을 수 없습니다.", 404)
        if not (web / "index.html").is_file():
            return _error("build_required", "웹 앱을 먼저 빌드해 주세요.", 503)
        return FileResponse(web / "index.html", media_type="text/html")

    return app
