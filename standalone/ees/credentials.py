"""Exact API permissions and credentials. Only administrators can approve new routes."""

from __future__ import annotations

import base64
import ctypes
import json
import os
import re
import threading
import time
from contextlib import ExitStack
from contextvars import ContextVar
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from nacl.exceptions import CryptoError
from nacl.public import Box, PrivateKey, PublicKey

from . import route_grants
from .accounts import _audit, _check_admin
from .engine.authoring import WorkflowError
from .storage import ACCOUNTS, WORK, transaction

current: ContextVar[Vault | None] = ContextVar("api_credentials", default=None)
SERVICE = re.compile(r"svc-route-[0-9a-f]{32}")
HEADER = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}")
UNSAFE = re.compile(r"x-(?:forwarded|original|rewrite|http-method|method-override|user-proof|ees-|proxy)")
TOKEN_PREFIX = re.compile(r"\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[a-z0-9_-]+", re.I)


def reserved_header(name):
    # Some gateways treat underscores as hyphens. Never allow an alias for a control header.
    key = name.lower().replace("_", "-")
    return (
        key
        in {
            "host",
            "connection",
            "content-length",
            "content-type",
            "transfer-encoding",
            "expect",
            "te",
            "trailer",
            "upgrade",
            "forwarded",
            "accept-encoding",
            "keep-alive",
            "cookie",
            "set-cookie",
            "accept",
            "origin",
            "referer",
            "via",
            "x-real-ip",
            "content-encoding",
            "true-client-ip",
            "client-ip",
            "cf-connecting-ip",
            "http2-settings",
            "access-control-request-method",
        }
        or key.startswith(("proxy", "sec-"))
        or bool(UNSAFE.match(key))
    )


def _key_header(name):
    if not isinstance(name, str) or not HEADER.fullmatch(name):
        raise WorkflowError("api_credential_invalid", "인증 헤더 이름에 영문, 숫자, 점, - 또는 _를 사용하세요.")
    if TOKEN_PREFIX.search(name):
        raise WorkflowError("api_credential_invalid", "헤더 이름에서 인증값을 제거하세요.")
    if reserved_header(name) or name.lower() == "authorization":
        raise WorkflowError(
            "api_credential_invalid", "전송 제어 헤더나 예약된 인증 헤더는 API 키로 쓸 수 없습니다."
        )
    return name


def denied():
    raise WorkflowError("api_credential_denied", "이 계정에 허용된 API와 인증 범위를 확인하세요.")


def invalid():
    raise WorkflowError("api_credential_invalid", "토큰 값과 인증 방식, 헤더 이름을 확인하세요.")


class EnrollmentKeys:
    """One-use, in-memory keys for credential submissions on the managed team HTTP listener.

    This protects submitted secrets against passive observation, not an active replacement
    of the HTTP page or key. The usual login, CSRF and vault checks remain authoritative.
    """

    def __init__(self):
        self._pending = {}
        self._lock = threading.Lock()

    def issue(self, session):
        key = PrivateKey.generate()
        public = base64.b64encode(bytes(key.public_key)).decode("ascii")
        with self._lock:
            now = time.monotonic()
            self._pending = {k: v for k, v in self._pending.items() if v[0] > now}
            if len(self._pending) >= 256:
                del self._pending[next(iter(self._pending))]
            self._pending[public] = (now + 60, session, key)
        return {"key": public}

    def open(self, session, packet):
        if set(packet) != {"key", "client_key", "box"} or not all(isinstance(v, str) for v in packet.values()):
            denied()
        with self._lock:
            entry = self._pending.get(packet["key"])
            if not entry or entry[1] != session or entry[0] <= time.monotonic():
                denied()
            del self._pending[packet["key"]]
        try:
            peer = PublicKey(base64.b64decode(packet["client_key"], validate=True))
            plaintext = Box(entry[2], peer).decrypt(base64.b64decode(packet["box"], validate=True))
            body = json.loads(plaintext.decode("utf-8"))
            if not isinstance(body, dict):
                denied()
            json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
            return body
        except (CryptoError, ValueError, RuntimeError, OverflowError, RecursionError):
            denied()


def protect(data: bytes, binding: bytes, *, decrypt=False) -> bytes:
    """DPAPI, current Windows logon, no UI. Never fall back to an unprotected file."""
    from ctypes import wintypes as w

    class Blob(ctypes.Structure):
        _fields_ = [("size", w.DWORD), ("value", ctypes.c_void_p)]

    def blob(value):
        return Blob(len(value), ctypes.cast(ctypes.create_string_buffer(value), ctypes.c_void_p))

    crypt = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    transform = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    transform.argtypes = [
        ctypes.POINTER(Blob),
        ctypes.c_void_p,
        ctypes.POINTER(Blob),
        ctypes.c_void_p,
        ctypes.c_void_p,
        w.DWORD,
        ctypes.POINTER(Blob),
    ]
    transform.restype = w.BOOL
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    out = Blob()
    if not transform(blob(data), None, blob(binding), None, None, 1, ctypes.byref(out)):
        raise OSError("Windows credential store unavailable")
    try:
        return ctypes.string_at(out.value, out.size)
    finally:
        ctypes.memset(out.value, 0, out.size)
        kernel.LocalFree(out.value)


def make_header(body):
    scheme = body.get("scheme")
    value = body.get("token")
    if not isinstance(value, str):
        invalid()
    secret = value.strip()
    if scheme == "bearer":
        secret = re.sub(r"^Bearer(?: +|$)", "", secret, count=1, flags=re.I)
    pattern = r"[ -~]{1,8000}" if scheme in ("apikey", "raw") else r"[!-~]{1,8000}"
    if (
        not re.fullmatch(pattern, secret)
        or secret.startswith(("demo-", "proof-"))
        or re.search(r"[\x00-\x1f\x7f]", value)
    ):
        invalid()
    if scheme == "basic":
        login = body.get("account")
        if not isinstance(login, str) or not re.fullmatch(r"[^:\s\x00-\x1f\x7f]{1,254}", login):
            invalid()
        value = "Basic " + base64.b64encode((login + ":" + secret).encode()).decode("ascii")
    elif scheme == "bearer":
        value = "Bearer " + secret
    elif scheme == "raw":
        value = secret
    elif scheme == "apikey":
        return {"header": _key_header(body.get("header")), "value": secret, "scheme": scheme}
    else:
        invalid()
    return {"header": "Authorization", "value": value, "scheme": scheme}


def _header_id(name):
    return name.lower().replace("_", "-")


def _personal_value(row):
    """A named per-user credential may use a Bearer prefix even on a non-standard header."""
    profile = row.get("profile", "api")
    if profile not in ("api", "portal", "bearer"):
        invalid()
    name = row.get("header")
    if profile != "bearer" or not isinstance(name, str) or name.lower() != "authorization":
        _key_header(name)
    scheme = "bearer" if profile == "bearer" else "apikey"
    return name, make_header(dict(row, scheme=scheme))["value"]


def _extra_headers(rows, primary, service):
    if not isinstance(rows, list) or len(rows) > 8:
        raise WorkflowError("api_credential_invalid", "인증 헤더는 최대 8개까지 추가할 수 있습니다.")
    common, personal, profiles = {}, {}, {}
    names = {_header_id(primary)}
    for row in rows:
        if not isinstance(row, dict) or set(row) - {"header", "token", "personal", "profile"}:
            invalid()
        individual = row.get("personal", False)
        if type(individual) is not bool or ("profile" in row and service and not individual):
            invalid()
        header, value = _personal_value(row)
        key = _header_id(header)
        if key in names:
            raise WorkflowError("api_credential_invalid", "인증 헤더 이름을 중복 없이 입력하세요.")
        names.add(key)
        destination = personal if service and individual else common
        destination[header] = value
        if "profile" in row:
            profiles[header] = row["profile"]
    return common, personal, profiles


def _protected_values(item):
    value = item["value"]
    secrets = [value, *item.get("extra", {}).values()]
    if item["scheme"] == "basic":
        raw = base64.b64decode(value.split()[1]).decode()
        secrets.extend([raw, raw.split(":", 1)[1]])
    return secrets


def _mask_fragments(values):
    # Providers can echo just the part after a custom scheme (e.g. "Token ...").
    pieces = set(values)
    for value in values:
        if " " in value:
            pieces.update((value.split(maxsplit=1)[1], value.split()[-1]))
    return sorted(pieces, key=len, reverse=True)


class Route(dict):
    """A capability from a local file. A JSON object from a browser cannot impersonate it."""

    def __init__(self, vault, sid, spec):
        self.vault = vault
        self.sid = sid
        self.file_read = spec.get("file_read") is True
        self.method, self.path, self.scope, self.read = (spec[k] for k in ("method", "path", "scope", "read"))
        if (
            self.scope not in ("personal", "service", "none")
            or not isinstance(spec["actor_ids"], list)
            or type(self.read) is not bool
            or not isinstance(self.path, str)
            or not self.path.startswith("/")
        ):
            raise ValueError
        super().__init__(
            base_url=spec["base_url"],
            actor_ids=spec["actor_ids"],
            post_read_paths=[self.path] if self.method == "POST" and self.read else [],
            http_credential_routes=[self.method + " " + self.path],
        )

    def slot(self, uid, kind="token"):
        subject = uid if self.scope == "personal" or kind == "proof" else "shared"
        return sha256(
            json.dumps(
                [self.sid, self["base_url"], self.method, self.path, self.read, self.scope, kind, subject]
            ).encode()
        ).hexdigest()

    def auth(self, uid):
        if uid not in self["actor_ids"]:
            denied()
        if self.scope == "none":
            return {}, ()
        with self.vault.lock:
            item = self.vault.get(self.slot(uid))
            if not item:
                raise WorkflowError("api_auth_required", "먼저 이 요청에 사용할 토큰을 등록하세요.")
            values = {item["header"]: item["value"], **item.get("extra", {})}
            mask = _protected_values(item)
            proof = self._current_proof(uid, item)
            if set(item.get("personal_headers", [])) != proof.get("extra", {}).keys():
                raise WorkflowError(
                    "api_auth_required", "내 계정 → 내 API 인증에서 이 요청의 개인 인증 헤더를 등록하세요."
                )
            values.update(proof.get("extra", {}))
            mask.extend(proof.get("extra", {}).values())
            if proof.get("value") and item["scheme"] == "bearer":
                values["X-User-Proof"] = proof["value"]
                mask.append(proof["value"])
            return values, tuple(_mask_fragments(mask))

    def _current_proof(self, uid, info):
        if self.scope == "service" and info:
            proof = self.vault.get(self.slot(uid, "proof"))
            if proof.get("parent") == info.get("proof_revision", info["revision"]):
                return proof
        return {}

    def public(self, actor):
        uid = actor["id"]
        if uid not in self["actor_ids"]:
            denied()
        with self.vault.lock:
            info = self.vault.get(self.slot(uid))
            proof = self._current_proof(uid, info)
            personal = info.get("personal_headers", [])
            private = info if self.scope == "personal" else proof
        return dict(
            id=self.sid,
            origin=self["base_url"],
            path=self.path,
            method=self.method,
            read=self.read,
            file_read=self.file_read,
            kind=self.scope,
            can_edit=self.scope == "personal" or (self.scope == "service" and actor["role"] == "admin"),
            ready=bool(info) or self.scope == "none",
            name=info.get("name", ""),
            scheme=info.get("scheme", "bearer"),
            header=info.get("header", ""),
            extra_headers=[*info.get("extra", {}), *personal],
            personal_headers=personal,
            personal_registered=list(private.get("extra", {})),
            personal_profiles={**info.get("required_profiles", {}), **private.get("profiles", {})},
            personal_ready=set(personal) == proof.get("extra", {}).keys(),
            revision=info.get("revision", ""),
            proof=bool(proof.get("value")),
        )


class Vault:
    def __init__(self, data: Path):
        self.grants = data / "api-routes"
        self.files = data / "api-credentials"
        self.lock = threading.RLock()
        self.memory = {}
        self.persistent = os.name == "nt"

    def routes(self):
        try:
            if self.grants.is_symlink():
                raise ValueError
            entries = {}
            for file in self.grants.glob("svc-*.json"):
                if not SERVICE.fullmatch(file.stem) or file.is_symlink() or file.stat().st_size > 65536:
                    raise ValueError
                entries[file.stem] = Route(self, file.stem, json.loads(file.read_text(encoding="utf-8")))
            return entries
        except (KeyError, TypeError, ValueError, OSError, RecursionError):
            raise WorkflowError(
                "api_service_config_invalid", "운영 PC의 API 요청 허용 파일을 확인하세요."
            ) from None

    def get(self, key):
        if not self.persistent:
            return self.memory.get(key, {})
        path = self.files / key
        try:
            if path.is_symlink() or self.files.is_symlink():
                raise OSError
            if not path.exists():
                return {}
            if path.stat().st_size > 65536:
                raise OSError
            return json.loads(protect(path.read_bytes(), key.encode(), decrypt=True))
        except (ValueError, OSError):
            raise WorkflowError(
                "api_vault_unavailable", "토큰을 등록한 Windows 계정과 저장소를 확인하세요."
            ) from None

    def put(self, key, record):
        if not self.persistent:
            if record:
                self.memory[key] = record
            else:
                self.memory.pop(key, None)
            return
        try:
            if self.files.is_symlink():
                raise OSError
            self.files.mkdir(mode=0o700, exist_ok=True)
            if not record:
                (self.files / key).unlink(missing_ok=True)
                return
            encrypted = protect(json.dumps(record).encode(), key.encode())
            if len(encrypted) > 65536:
                raise WorkflowError("api_credential_invalid", "인증 헤더 값의 전체 길이를 줄여 주세요.")
            tmp = self.files / (uuid4().hex + ".tmp")
            try:
                with tmp.open("xb") as out:
                    out.write(encrypted)
                os.replace(tmp, self.files / key)
            finally:
                tmp.unlink(missing_ok=True)
        except OSError:
            raise WorkflowError("api_vault_unavailable", "Windows 인증 정보 저장소를 확인하세요.") from None

    def _grant(self, actor, body):
        if actor["role"] != "admin":
            denied()
        options = body.get("grant")
        if not isinstance(options, dict) or set(options) - {"method", "url", "scope", "read", "emails"}:
            invalid()
        method, read, scope = (options.get(k) for k in ("method", "read", "scope"))
        emails = options.get("emails", [])
        if (
            method not in ("GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE")
            or type(read) is not bool
            or (method != "POST" and read != (method in ("GET", "HEAD", "OPTIONS")))
            or scope not in ("service", "personal", "none")
            or not isinstance(emails, list)
            or not all(isinstance(key, str) and len(key) <= 254 for key in emails)
        ):
            raise WorkflowError("api_grant_invalid", "요청 방식, 조회 여부와 허용할 사용자를 확인하세요.")
        fields = {"grant", "approve_http"}
        if scope != "none":
            fields.update(("name", "scheme", "token", "header", "account", "userProof", "extraHeaders"))
        if set(body) - fields:
            invalid()
        try:
            root, path = route_grants.endpoint(options.get("url"))
        except ValueError as error:
            raise WorkflowError("api_address_invalid", str(error)) from None
        if method == "POST" and read and "{" in path:
            raise WorkflowError("api_address_invalid", "조회용 POST에는 고정된 경로를 입력하세요.")
        for key in ("token", "userProof"):
            value = body.get(key)
            if isinstance(value, str):
                raw = re.sub(r"^Bearer +", "", value.strip(), count=1, flags=re.I)
                if raw and raw in root + path:
                    raise WorkflowError("api_address_invalid", "주소에서 인증 정보를 제거하세요.")
        sid = "svc-route-" + uuid4().hex
        file = self.grants / (sid + ".json")
        # The CLI takes the same work DB write lock. Never replace a different
        # operator's permission, even when a second form was already open.
        uid = actor["id"]
        data = self.grants.parent
        try:
            with ExitStack() as rollback:
                with transaction(data / ACCOUNTS, write=True, work=data / WORK) as db:
                    _check_admin(db, uid)
                    ids = route_grants.authorized_ids(db, emails, admin_id=uid)
                    if any(
                        (r["base_url"], r.method, r.path) == (root, method, path) for r in self.routes().values()
                    ):
                        raise WorkflowError(
                            "api_grant_duplicate", "이미 허용된 요청입니다. 새로고침 후 허용 계정을 확인하세요."
                        )
                    spec = dict(base_url=root, method=method, path=path, read=read, scope=scope, actor_ids=ids)
                    route = Route(self, sid, spec)
                    route_grants.register(db, sid, spec)
                    _audit(db, uid, "grant_api", sid, scope=scope, method=method, read=read, members=ids)
                    if scope == "none":
                        result = route.public(actor)
                    else:
                        rollback.callback(self.put, route.slot(uid), None)
                        rollback.callback(self.put, route.slot(uid, "proof"), None)
                        result = self._enroll(route, actor, body)
                    # Publish last. If writing or committing fails, remove both
                    # the permission file and the newly allocated secret slots.
                    self.grants.mkdir(mode=0o700, exist_ok=True)
                    rollback.callback(file.unlink, missing_ok=True)
                    route_grants.write_entry(file, spec)
                rollback.pop_all()
            return result
        except ValueError:
            raise WorkflowError(
                "api_grant_invalid", "추가할 사용자의 계정 수와 활성 이메일을 확인하세요."
            ) from None
        except OSError:
            raise WorkflowError(
                "api_grant_failed", "호출 허용을 저장할 수 없습니다. 저장소를 확인하세요."
            ) from None

    def enable_files(self, actor, tested):
        """Extend only the exact read route an administrator just tested. Never recreate a revoked grant."""
        uid = actor["id"]
        if tested.method != "POST" or not tested.read or uid not in tested["actor_ids"]:
            denied()
        data = self.grants.parent
        try:
            with ExitStack() as rollback:
                with transaction(data / ACCOUNTS, write=True, work=data / WORK) as db:
                    _check_admin(db, uid)
                    file = self.grants / (tested.sid + ".json")
                    current = self.routes().get(tested.sid)
                    if not current or current != tested or current.scope != tested.scope or not current.read:
                        raise WorkflowError("api_service_changed", "요청 권한이 변경되었습니다. 다시 확인하세요.")
                    if current.file_read:
                        return
                    spec = json.loads(file.read_text(encoding="utf-8"))
                    _audit(db, uid, "grant_file_read", tested.sid)
                    route_grants.write_entry(file, dict(spec, file_read=True))
                    rollback.callback(route_grants.write_entry, file, spec)
                rollback.pop_all()
        except (OSError, ValueError):
            raise WorkflowError("api_grant_failed", "파일 전송 허용을 저장하지 못했습니다.") from None

    def enroll(self, actor, body):
        if "grant" in body:
            return self._grant(actor, body)
        if set(body) - {
            "id",
            "revision",
            "name",
            "scheme",
            "token",
            "header",
            "account",
            "userProof",
            "approve_http",
            "remove",
            "proof_only",
            "extraHeaders",
            "keepPrimary",
            "keepExtras",
            "personalHeader",
        }:
            invalid()
        uid = actor["id"]
        sid = body.get("id")
        route = self.routes().get(sid) if isinstance(sid, str) else None
        if not route or uid not in route["actor_ids"] or route.scope == "none":
            denied()
        return self._enroll(route, actor, body)

    def _enroll(self, route, actor, body):
        uid = actor["id"]
        with self.lock:
            previous = route.public(actor)
            only_proof = body.get("proof_only") is True
            if not previous["can_edit"] and not only_proof and "personalHeader" not in body:
                denied()
            if previous["revision"] != body.get("revision", ""):
                raise WorkflowError("api_credential_changed", "연결이 바뀌었습니다. 새로고침 후 다시 시도하세요.")
            if "personalHeader" in body:
                if set(body) - {"id", "revision", "approve_http", "personalHeader"}:
                    invalid()
                if route["base_url"].startswith("http:") and body.get("approve_http") is not True:
                    raise WorkflowError("api_http_confirmation", "HTTP 평문 전송 대상과 경로를 확인하세요.")
                return self._personal_header(route, actor, previous, body["personalHeader"])
            if body.get("remove") is True:
                if not only_proof:
                    self.put(route.slot(uid), None)
                self.put(route.slot(uid, "proof"), None)
                return route.public(actor)
            if route["base_url"].startswith("http:") and body.get("approve_http") is not True:
                raise WorkflowError("api_http_confirmation", "HTTP 평문 전송 대상과 경로를 확인하세요.")
            if only_proof:
                if not previous["ready"] or route.scope != "service":
                    denied()
                common, individual, profiles = _extra_headers(
                    body.get("extraHeaders", []), previous["header"], True
                )
                # The administrator defines the names. Members can supply only their own values.
                if common or individual.keys() != set(previous["personal_headers"]):
                    denied()
                record = self.get(route.slot(uid))
            else:
                keep_extras = body.get("keepExtras") is True
                if keep_extras and ("extraHeaders" in body or not previous["ready"] or body.get("keepPrimary")):
                    invalid()
                if previous["extra_headers"] and "extraHeaders" not in body and not keep_extras:
                    raise WorkflowError("api_credential_changed", "기존 인증 헤더를 확인하고 다시 저장하세요.")
                if body.get("keepPrimary") is True:
                    if (
                        not previous["ready"]
                        or body.get("token")
                        or body.get("account")
                        or previous["scheme"] != body.get("scheme")
                        or previous["header"] != body.get("header", "Authorization")
                    ):
                        invalid()
                    stored = self.get(route.slot(uid))
                    record = {key: stored[key] for key in ("scheme", "header", "value")}
                else:
                    record = make_header(body)
                common, individual, profiles = _extra_headers(
                    body.get("extraHeaders", []), record["header"], route.scope == "service"
                )
                required = list(individual)
                if keep_extras:
                    if any(_header_id(record["header"]) == _header_id(n) for n in previous["extra_headers"]):
                        invalid()
                    stored = self.get(route.slot(uid))
                    common = stored.get("extra", {})
                    required = previous["personal_headers"]
                    profiles = stored.get("required_profiles" if route.scope == "service" else "profiles", {})
                record.update(extra=common, personal_headers=required)
                record["required_profiles" if route.scope == "service" else "profiles"] = profiles
                name = body.get("name")
                if (
                    not isinstance(name, str)
                    or not name.strip()
                    or len(name) > 60
                    or TOKEN_PREFIX.search(name)
                    or re.search(r"[\x00-\x1f]|(?:bearer |basic |sdgp_|sdup_|ghp_|github_pat_)", name, re.I)
                ):
                    raise WorkflowError("api_credential_name", "토큰과 구분되는 연결 이름을 입력하세요.")
                record.update(name=name.strip(), revision=uuid4().hex)
            proof = body.get("userProof", "")
            if only_proof and individual and "userProof" not in body:
                proof = route._current_proof(uid, record).get("value", "")
            if not isinstance(proof, str):
                invalid()
            if proof and (
                record["scheme"] != "bearer"
                or route.scope != "service"
                or not re.fullmatch(r"[!-~]{1,8000}", proof)
                or proof in record["name"]
            ):
                invalid()
            if only_proof and not (proof or individual):
                invalid()
            private = dict(value=proof, extra=individual, profiles=profiles)
            return self._save(route, actor, record, private, update_primary=not only_proof)

    def _personal_header(self, route, actor, previous, row):
        """Change one personal value without copying any value between scopes."""
        if (
            not previous["ready"]
            or not isinstance(row, dict)
            or set(row) - {"header", "token", "profile", "remove"}
        ):
            invalid()
        name = row.get("header")
        if not isinstance(name, str):
            invalid()
        uid = actor["id"]
        service = route.scope == "service"
        record = dict(self.get(route.slot(uid)))
        private = dict(route._current_proof(uid, record))
        names = list(previous["personal_headers"] if service else previous["extra_headers"])
        adding = name not in names
        if adding:
            if not previous["can_edit"]:
                denied()
            existing = [record["header"], *previous["extra_headers"]]
            if any(_header_id(name) == _header_id(key) for key in existing):
                raise WorkflowError("api_credential_invalid", "이미 등록된 인증 헤더 이름입니다.")
            if len(previous["extra_headers"]) >= 8:
                raise WorkflowError("api_credential_invalid", "인증 헤더는 최대 8개까지 추가할 수 있습니다.")
            if service:
                # Adding a requirement changes the public revision but not the service identity.
                # Other members keep their original values and must add only this new header.
                record["personal_headers"] = [*names, name]
                record["required_profiles"] = {
                    **record.get("required_profiles", {}),
                    name: row.get("profile", "api"),
                }
                record.setdefault("proof_revision", record["revision"])
        target = private if service else record
        values, profiles = dict(target.get("extra", {})), dict(target.get("profiles", {}))
        if row.get("remove") is True:
            if adding or name not in values or set(row) - {"header", "remove"}:
                invalid()
            # Unlink the caller's token only. The shared requirement stays in force.
            values.pop(name)
            profiles.pop(name, None)
        else:
            _, values[name] = _personal_value(row)
            profiles[name] = row.get("profile", "api")
        target.update(extra=values, profiles=profiles)
        if adding or not service:
            record["revision"] = uuid4().hex
        return self._save(route, actor, record, private, update_primary=adding or not service)

    def _save(self, route, actor, record, private, *, update_primary):
        metadata = [
            route["base_url"] + route.path,
            record["header"],
            *record.get("extra", {}),
            *record.get("personal_headers", []),
        ]
        values = [*_protected_values(record), *private.get("extra", {}).values()]
        if private.get("value"):
            values.append(private["value"])
        if sum(map(len, values)) > 48000:
            raise WorkflowError("api_credential_invalid", "인증 헤더 값의 전체 길이를 줄여 주세요.")
        for value in _mask_fragments(values):
            if value in record["name"]:
                raise WorkflowError("api_credential_name", "토큰과 구분되는 연결 이름을 입력하세요.")
            if any(value in label for label in metadata):
                raise WorkflowError("api_credential_invalid", "주소와 헤더 이름에서 인증값을 제거하세요.")
        uid = actor["id"]
        slot = route.slot(uid, "proof")
        old = self.get(slot)
        private["parent"] = record.get("proof_revision", record["revision"])
        with ExitStack() as rollback:
            self.put(slot, private if private.get("value") or private.get("extra") else None)
            rollback.callback(self.put, slot, old)
            if update_primary:
                self.put(route.slot(uid), record)
            rollback.pop_all()
        return route.public(actor)
