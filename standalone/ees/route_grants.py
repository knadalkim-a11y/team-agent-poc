"""Exact API permissions shared by the offline operator and the running app (stdlib only)."""

import json
import os
import re
from ipaddress import IPv4Address
from urllib.parse import urlsplit
from uuid import uuid4


def endpoint(text, *, revoke=False):
    # Only a fixed authority and path. Query inputs belong to the tool, never to this file.
    if not isinstance(text, str) or not text or len(text) > 2048:
        raise ValueError("API 주소를 확인하세요.")
    text = text.strip()
    try:
        url = urlsplit(text)
        if (
            not re.fullmatch(
                r"https?://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:/[a-zA-Z0-9._~-]+|/\{[A-Za-z0-9_~-]+\})*/?",
                text,
            )
            or re.search(
                r"/(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)",
                url.path,
                re.IGNORECASE,
            )
            or not url.hostname
            or url.port == 0
            or any(s in (".", "..") for s in url.path.split("/"))
        ):
            raise ValueError
        # Old permissions must remain revocable even for a host which is
        # no longer accepted for a new connection.
        if not revoke:
            host = url.hostname
            if not all(
                re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", s) for s in host.split(".")
            ):
                raise ValueError
            if re.fullmatch(r"(?:0x[0-9a-f]+|[0-9]+)(?:\.(?:0x[0-9a-f]+|[0-9]+))*", host):
                ip = IPv4Address(host)
                if ip.is_unspecified or ip.is_link_local or ip.is_multicast or ip.is_reserved:
                    raise ValueError
        root = url.scheme + "://" + url.hostname
        if url.port and url.port != (443 if url.scheme == "https" else 80):
            root += f":{url.port}"
        return root, url.path or "/"
    except ValueError:
        raise ValueError("쿼리·토큰·공백 없이 HTTP(S) 주소와 경로만 입력하세요.") from None


def lookup(parent, root, method, path):
    for file in parent.glob("svc-*.json"):
        if file.is_symlink() or file.stat().st_size > 65536:
            raise ValueError("등록 파일 위치와 내용을 확인하세요.")
        entry = json.loads(file.read_text(encoding="utf-8"))
        if (entry["base_url"], entry["method"], entry["path"]) == (root, method, path):
            return file, entry
    return None, None


def authorized_ids(db, emails, *, admin_id=None):
    active = {
        row["email"].casefold(): row
        for row in db.execute("SELECT id,email,role FROM account WHERE enabled=1 AND role IN ('admin','user')")
    }
    admins = [u["id"] for u in active.values() if u["role"] == "admin"]
    if admin_id is None and not emails and len(admins) == 1:
        return admins
    keys = list(dict.fromkeys(s.strip().casefold() for s in emails))
    if not all(k in active for k in keys) or (
        admin_id not in admins if admin_id is not None else not any(active[k]["role"] == "admin" for k in keys)
    ):
        raise ValueError("허용할 활성 계정 이메일을 확인하세요. 도구 등록 관리자 한 명 이상을 포함하세요.")
    ids = [active[k]["id"] for k in keys]
    if admin_id is not None and admin_id not in ids:
        ids.insert(0, admin_id)
    return ids


def register(db, service, entry):
    root = entry["base_url"]
    label = (urlsplit(root).hostname + " · " + entry["method"] + " " + entry["path"])[:155]
    if db.execute("SELECT 1 FROM work_api_services WHERE name=? COLLATE NOCASE", (label,)).fetchone():
        label += " · " + service[-8:]
    db.execute(
        "INSERT INTO work_api_services(id,name,revision) VALUES(?,?,1)",
        (service, label),
    )


def write_entry(file, entry):
    raw = json.dumps(entry)
    if len(raw) > 65536:
        raise ValueError("한 번에 허용할 사용자 수를 줄이세요.")
    tmp = file.with_suffix("." + uuid4().hex + ".tmp")
    try:
        with tmp.open("x", encoding="utf-8") as handle:
            handle.write(raw)
        os.replace(tmp, file)
    finally:
        tmp.unlink(missing_ok=True)
