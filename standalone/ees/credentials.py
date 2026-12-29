"""Operator-owned API routes. Web users can enroll credentials, never grant a destination."""

from __future__ import annotations

import base64
import ctypes
import json
import os
import re
import threading
from contextvars import ContextVar
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from .engine.authoring import WorkflowError

current: ContextVar[Vault | None] = ContextVar("api_credentials", default=None)
SERVICE = re.compile(r"svc-route-[0-9a-f]{32}")
HEADER = re.compile(r"(?:X-[A-Za-z0-9-]{1,60}|Api-Key|Private-Token)", re.I)
UNSAFE = re.compile(r"x-(?:forwarded|original|rewrite|http-method|method-override|user-proof|ees-|proxy)", re.I)


def denied():
    raise WorkflowError("api_credential_denied", "이 계정에 허용된 API와 인증 범위를 확인하세요.")


def invalid():
    raise WorkflowError("api_credential_invalid", "토큰 값과 인증 방식, 헤더 이름을 확인하세요.")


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
        secret = re.sub(r"^Bearer +", "", secret, count=1, flags=re.I)
    if not re.fullmatch(r"[!-~]{1,8000}", secret) or secret.startswith(("demo-", "proof-")):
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
        name = body.get("header")
        if not isinstance(name, str) or not HEADER.fullmatch(name) or UNSAFE.match(name):
            invalid()
        return {"header": name, "value": secret, "scheme": scheme}
    else:
        invalid()
    return {"header": "Authorization", "value": value, "scheme": scheme}


class Route(dict):
    """A capability from a local file. A JSON object from a browser cannot impersonate it."""

    def __init__(self, vault, sid, spec):
        self.vault = vault
        self.sid = sid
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
            values = {item["header"]: item["value"]}
            mask = [item["value"]]
            if item["scheme"] == "basic":
                raw = base64.b64decode(item["value"].split()[1]).decode()
                mask.extend([raw, raw.split(":", 1)[1]])
            proof = (
                self.vault.get(self.slot(uid, "proof"))
                if self.scope == "service" and item["scheme"] == "bearer"
                else {}
            )
            if proof and proof["parent"] == item["revision"]:
                values["X-User-Proof"] = proof["value"]
                mask.append(proof["value"])
            return values, tuple(mask)

    def public(self, actor):
        uid = actor["id"]
        if uid not in self["actor_ids"]:
            denied()
        with self.vault.lock:
            info = self.vault.get(self.slot(uid))
            proof = self.vault.get(self.slot(uid, "proof"))
        return dict(
            id=self.sid,
            origin=self["base_url"],
            path=self.path,
            method=self.method,
            read=self.read,
            kind=self.scope,
            can_edit=self.scope == "personal" or (self.scope == "service" and actor["role"] == "admin"),
            ready=bool(info) or self.scope == "none",
            name=info.get("name", ""),
            scheme=info.get("scheme", "bearer"),
            header=info.get("header", ""),
            revision=info.get("revision", ""),
            proof=bool(proof and info and proof["parent"] == info["revision"]),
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
            tmp = self.files / (uuid4().hex + ".tmp")
            with tmp.open("xb") as out:
                out.write(encrypted)
            os.replace(tmp, self.files / key)
        except OSError:
            raise WorkflowError("api_vault_unavailable", "Windows 인증 정보 저장소를 확인하세요.") from None

    def enroll(self, actor, body):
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
        }:
            invalid()
        uid = actor["id"]
        sid = body.get("id")
        route = self.routes().get(sid) if isinstance(sid, str) else None
        if not route or uid not in route["actor_ids"] or route.scope == "none":
            denied()
        with self.lock:
            previous = route.public(actor)
            only_proof = body.get("proof_only") is True
            if not previous["can_edit"] and not only_proof:
                denied()
            if previous["revision"] != body.get("revision", ""):
                raise WorkflowError("api_credential_changed", "연결이 바뀌었습니다. 새로고침 후 다시 시도하세요.")
            if body.get("remove") is True:
                if not only_proof:
                    self.put(route.slot(uid), None)
                self.put(route.slot(uid, "proof"), None)
                return route.public(actor)
            if route["base_url"].startswith("http:") and body.get("approve_http") is not True:
                raise WorkflowError("api_http_confirmation", "HTTP 평문 전송 대상과 경로를 확인하세요.")
            if only_proof:
                if not previous["ready"] or previous["scheme"] != "bearer" or route.scope != "service":
                    denied()
                record = previous
            else:
                record = make_header(body)
                name = body.get("name")
                if (
                    not isinstance(name, str)
                    or not name.strip()
                    or len(name) > 60
                    or re.sub(r"^Bearer +", "", body["token"].strip(), count=1, flags=re.I) in name
                    or re.search(r"[\x00-\x1f]|(?:bearer |basic |sdgp_|sdup_|ghp_|github_pat_)", name, re.I)
                ):
                    raise WorkflowError("api_credential_name", "토큰과 구분되는 연결 이름을 입력하세요.")
                record.update(name=name.strip(), revision=uuid4().hex)
            proof = body.get("userProof", "")
            if not isinstance(proof, str):
                invalid()
            if proof and (
                record["scheme"] != "bearer"
                or route.scope != "service"
                or not re.fullmatch(r"[!-~]{1,8000}", proof)
                or proof in record["name"]
            ):
                invalid()
            if only_proof and not proof:
                invalid()
            self.put(route.slot(uid, "proof"), {"value": proof, "parent": record["revision"]} if proof else None)
            if not only_proof:
                self.put(route.slot(uid), record)
            return route.public(actor)
