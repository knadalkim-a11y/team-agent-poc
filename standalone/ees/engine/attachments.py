"""Bounded run attachments. Only references enter commands, evidence or retries."""

import base64
import hashlib
import json
import re
import secrets
from uuid import uuid4

from .authoring import _fail, _now, _value

LIMIT = 3 * 1024 * 1024
UPLOAD_BODY = LIMIT * 4 // 3 + 8192
EXTENSIONS = ("txt", "log", "csv", "xlsx")
NAME = re.compile(r'[^/\\:\x00-\x1f\x7f<>*?"|]{1,160}')


def valid_field(field, job):
    types = field.get("extensions")
    purpose = field.get("purpose")
    return (
        set(field)
        <= {
            "id",
            "type",
            "label",
            "name",
            "scope",
            "description",
            "source",
            "extensions",
            "max_files",
            "purpose",
            "required",
        }
        and field.get("scope", "run") == "run"
        and field.get("required") is True
        and type(field.get("max_files")) is int
        and 1 <= field["max_files"] <= 3
        and isinstance(types, list)
        and 1 <= len(types) <= len(EXTENSIONS)
        and all(t in EXTENSIONS for t in types)
        and len(set(types)) == len(types)
        and (
            purpose == "evidence"
            and job.get("mode", "human") == "human"
            or purpose == "analysis"
            and isinstance(job.get("api_connections"), list)
            and sum(
                1
                for link in job["api_connections"]
                if isinstance(link, dict) and isinstance(link.get("inputs"), dict)
                for s in link["inputs"].values()
                if isinstance(s, dict) and s.get("input") == field["id"]
            )
            == 1
        )
    )


def _exists(db):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='work_attachments'").fetchone()


def clear_trial(db, run_id):
    if _exists(db):
        db.execute("DELETE FROM work_attachments WHERE run_id=?", (run_id,))


def _metadata(row):
    return {key: row[key] for key in ("id", "name", "size", "sha256")}


def _find(db, run_id, field_id, file_id):
    if not run_id or not isinstance(file_id, str) or not _exists(db):
        return None
    return db.execute(
        """SELECT id,name,size,sha256,actor_id FROM work_attachments
           WHERE run_id=? AND field_id=? AND id=?""",
        (run_id, field_id, file_id),
    ).fetchone()


def valid_list(field, items):
    return (
        isinstance(items, list)
        and 1 <= len(items) <= field["max_files"]
        and all(
            isinstance(item, dict)
            and set(item) == {"id", "name", "size", "sha256"}
            and isinstance(item["id"], str)
            and type(item["size"]) is int
            for item in items
        )
        and len({item["id"] for item in items}) == len(items)
    )


def verified(db, run_id, field, items):
    if not valid_list(field, items):
        return False
    for item in items:
        row = _find(db, run_id, field["id"], item["id"])
        if not row or _metadata(row) != item:
            return False
    return True


def _content(db, row):
    raw = db.execute("SELECT content FROM work_attachments WHERE id=?", (row["id"],)).fetchone()[0]
    if hashlib.sha256(raw).hexdigest() != row["sha256"]:
        _fail("file_changed", "원본 파일을 확인하지 못했습니다. 다시 첨부하세요.")
    return raw


def for_send(db, actor, run_id, field, items):
    if field.get("purpose") != "analysis" or not verified(db, run_id, field, items):
        _fail("file_invalid", "분석용으로 첨부한 원본을 확인하세요.")
    files = []
    for item in items:
        row = _find(db, run_id, field["id"], item["id"])
        if row["actor_id"] != _value(actor, "id"):
            _fail("access_denied", "직접 첨부한 분석용 파일만 전송할 수 있습니다.")
        files.append((row["name"], _content(db, row)))
    return files


async def exchange(service, user, body):
    """No URL, path, workflow ID, operation or destination comes from this upload."""
    from .workspace import _revision

    actor, _, groups = await service._work_actor(user)
    actor_id = _value(actor, "id")
    upload = body.get("action") == "upload"
    if not (upload or body.get("action") == "download") or not isinstance(body.get("run_id"), str):
        _fail("file_invalid", "진행 중인 작업의 파일을 선택하세요.")
    with service._db(write=upload) as db:
        run = service._work_try_gate(
            db, actor, groups, service._work_run(db, actor, groups, body["run_id"], write=upload), body
        )
        snapshot = json.loads(run["snapshot"])
        field_id = body.get("field_id")
        pair = next(
            (
                (n, f)
                for n in snapshot["definition"]["nodes"].values()
                for f in n.get("inputs", [])
                if f["id"] == field_id and f["type"] == "files"
            ),
            None,
        )
        if pair is None:
            _fail("file_invalid", "이 작업에는 해당 파일 입력이 없습니다.")
        node, field = pair
        if not upload:
            row = _find(db, run["id"], field_id, body.get("id"))
            attached = json.loads(run["inputs"]).get(field_id, [])
            if not row or (
                row["actor_id"] != actor_id and (field["purpose"] != "evidence" or _metadata(row) not in attached)
            ):
                _fail("access_denied", "파일을 조회할 수 없습니다.")
            return {**_metadata(row), "content": base64.b64encode(_content(db, row)).decode("ascii")}
        _revision(body, run["revision"])
        from . import routing

        routing.check_active(snapshot, node["id"])
        routing.check_idle(db, run["id"], snapshot)
        if snapshot["condition_results"].get(node["id"]) is not True:
            _fail("job_unavailable", "이 실행 범위에 포함된 작업에 첨부하세요.")
        name, data = body.get("name"), body.get("content")
        if (
            not isinstance(name, str)
            or not NAME.fullmatch(name)
            or "." not in name
            or name.startswith(".")
            or name.rsplit(".", 1)[1].lower() not in field["extensions"]
            or not isinstance(data, str)
        ):
            _fail("file_type", "파일 이름과 허용 형식을 확인하세요.")
        try:
            raw = base64.b64decode(data, validate=True)
        except ValueError:
            _fail("file_invalid", "파일을 읽지 못했습니다. 다시 선택하세요.")
        if not 0 < len(raw) <= LIMIT:
            _fail("file_size", "파일 한 개의 크기는 3 MB 이하입니다. 빈 파일은 제외하세요.")
        if name.lower().endswith(".xlsx"):
            if not raw.startswith(b"PK\x03\x04"):
                _fail("file_type", "XLSX 형식을 확인하세요.")
        elif b"\0" in raw:
            _fail("file_type", "텍스트 형식의 파일을 선택하세요.")
        # The optional table is created only on the first upload. Existing
        # accounts, definitions, versions and backup inventories are unchanged.
        db.execute("""CREATE TABLE IF NOT EXISTS work_attachments (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL, field_id TEXT NOT NULL, actor_id TEXT NOT NULL,
            name TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, created_at TEXT NOT NULL,
            content BLOB NOT NULL, UNIQUE (run_id, field_id, actor_id, name, sha256))""")
        digest = hashlib.sha256(raw).hexdigest()
        existing = db.execute(
            """SELECT id,name,size,sha256 FROM work_attachments WHERE run_id=? AND field_id=?
               AND actor_id=? AND name=? AND sha256=?""",
            (run["id"], field_id, actor_id, name, digest),
        ).fetchone()
        if existing:
            return _metadata(existing)
        count, size = db.execute(
            "SELECT COUNT(*), COALESCE(SUM(size),0) FROM work_attachments WHERE run_id=?", (run["id"],)
        ).fetchone()
        if count >= 100 or size + len(raw) > 20 * LIMIT:
            _fail("file_limit", "한 회차에서 첨부 가능한 파일 수나 크기를 초과했습니다.")
        key = str(uuid4())
        db.execute(
            "INSERT INTO work_attachments VALUES(?,?,?,?,?,?,?,?,?)",
            (key, run["id"], field_id, actor_id, name, len(raw), digest, _now(), raw),
        )
        service._work_touch_try(db, run["id"])
        return {"id": key, "name": name, "size": len(raw), "sha256": digest}


def file_field(op):
    return next((f for f in op.get("inputs", []) if f.get("in") == "file"), None)


def analysis(op):
    return op.get("method") == "POST" and file_field(op) is not None


def multipart(op, arguments, files):
    """Names are validated at registration and file upload. Never forward a path."""
    from .api_http import _wire

    boundary = "ees-" + secrets.token_hex(24)
    data = bytearray()
    for field in op["inputs"]:
        if field["name"] not in arguments:
            continue
        name = field["wire_name"]
        prefix = f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"'
        if field["in"] == "file":
            for filename, raw in files:
                data.extend(
                    f'{prefix}; filename="{filename}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()
                )
                data.extend(raw)
                data.extend(b"\r\n")
        else:
            data.extend(f"{prefix}\r\n\r\n".encode())
            data.extend(_wire(arguments[field["name"]]).encode())
            data.extend(b"\r\n")
    data.extend(f"--{boundary}--\r\n".encode())
    return f"multipart/form-data; boundary={boundary}", bytes(data)
