"""Bounded run attachments. Only references enter commands, evidence or retries."""

import asyncio
import base64
import hashlib
import io
import json
import re
import secrets
from uuid import uuid4

from .. import workbooks
from .authoring import _fail, _now, _revision, _value

RUN_LIMIT = 60 * 1024 * 1024
# One Base64-encoded upload plus JSON metadata. All other endpoints keep their own limit.
UPLOAD_BODY = workbooks.MAX_UPLOAD * 4 // 3 + 8192
# Three padded Base64 strings together can occupy a few bytes more than encoding their concatenation.
PROBE_BODY = RUN_LIMIT * 4 // 3 + 8192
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
        and (all(t in EXTENSIONS for t in types) or purpose == "analysis" and types == ["*"])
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
        _fail("file_invalid", "API에 보낼 원본 파일을 확인하세요.")
    files = []
    for item in items:
        row = _find(db, run_id, field["id"], item["id"])
        if row["actor_id"] != _value(actor, "id"):
            _fail("access_denied", "직접 첨부한 파일만 전송할 수 있습니다.")
        files.append((row["name"], _content(db, row)))
    return files


def _external_file(service, db, groups, node, field):
    """The pinned destination, never an upload flag or file suffix, decides who parses the bytes."""
    if field["purpose"] != "analysis":
        return False
    for link in node.get("api_connections", []):
        for name, source in link["inputs"].items():
            if source.get("input") != field["id"]:
                continue
            op = service.api_catalog.resolve(db, link["operation_id"], link["version"], groups=groups)
            part = file_field(op)
            return bool(part and part["name"] == name and op["method"] == "POST" and not workbooks.registered(op))
    return False


def _decode(body, extensions, *, original=False):
    name, data = body.get("name"), body.get("content")
    if (
        not isinstance(name, str)
        or not NAME.fullmatch(name)
        or name.startswith(".")
        or name.endswith((".", " "))
        or not (original and extensions == ["*"])
        and ("." not in name or name.rsplit(".", 1)[1].lower() not in extensions)
        or not isinstance(data, str)
    ):
        _fail("file_type", "파일 이름과 허용 형식을 확인하세요.")
    limit = workbooks.MAX_UPLOAD
    if not data or len(data) > limit * 4 // 3:
        _fail("file_size", f"빈 파일은 제외하고 {limit // (1024 * 1024)} MB 이하인 파일을 선택하세요.")
    try:
        raw = base64.b64decode(data, validate=True)
    except ValueError:
        _fail("file_invalid", "파일을 읽지 못했습니다. 다시 선택하세요.")
    if not 0 < len(raw) <= limit:
        _fail("file_size", "파일 크기를 확인하세요.")
    if original:
        return name, raw
    if name.lower().endswith(".xlsx"):
        if not raw.startswith(b"PK\x03\x04"):
            _fail("file_type", "XLSX 형식을 확인하세요.")
    elif b"\0" in raw:
        _fail("file_type", "텍스트 형식의 파일을 선택하세요.")
    return name, raw


def probe_files(body):
    if "files" not in body:
        return [_decode(body, ["*"], original=True)]
    entries = body["files"]
    if (
        "content" in body
        or "name" in body
        or not isinstance(entries, list)
        or not 1 <= len(entries) <= 3
        or not all(isinstance(e, dict) and set(e) == {"name", "content"} for e in entries)
    ):
        _fail("file_invalid", "시험할 원본 파일을 1~3개 선택하세요.")
    files = [_decode(entry, ["*"], original=True) for entry in entries]
    if sum(len(raw) for _, raw in files) > RUN_LIMIT:
        _fail("file_limit", "한 번에 전송할 파일의 합계는 60 MB 이하여야 합니다.")
    return files


def _store(db, run_id, field_id, actor_id, name, raw):
    if not 0 < len(raw) <= workbooks.MAX_UPLOAD or not NAME.fullmatch(name):
        _fail("file_invalid", "파일 크기와 이름을 확인하세요.")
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
        (run_id, field_id, actor_id, name, digest),
    ).fetchone()
    if existing:
        return _metadata(existing)
    count, size = db.execute(
        "SELECT COUNT(*), COALESCE(SUM(size),0) FROM work_attachments WHERE run_id=?", (run_id,)
    ).fetchone()
    if count >= 100 or size + len(raw) > RUN_LIMIT:
        _fail("file_limit", "한 회차에 첨부한 파일은 총 100개, 60 MB 이하여야 합니다.")
    key = str(uuid4())
    db.execute(
        "INSERT INTO work_attachments VALUES(?,?,?,?,?,?,?,?,?)",
        (key, run_id, field_id, actor_id, name, len(raw), digest, _now(), raw),
    )
    return {"id": key, "name": name, "size": len(raw), "sha256": digest}


def _result_field(job, link):
    # "/" and "@" are outside the allowed alphabet for user-authored input IDs.
    return f"@result/{job}/{link}"


def _owned_result(db, actor, run_id, field_id, file_id):
    row = _find(db, run_id, field_id, file_id)
    if not row or row["actor_id"] != _value(actor, "id"):
        _fail("access_denied", "이 회차에서 본인이 생성한 파일만 사용할 수 있습니다.")
    return row


def _response_field(job_id, link_id, path):
    return f"@response/{job_id}/{link_id}/{path}"


def save_response(db, actor, run_id, job_id, link_id, capture):
    """Persist only declared, selected originals in the run's existing bounded store."""
    results = {}
    for path, files in capture.items():
        field_id = _response_field(job_id, link_id, path)
        results[path] = []
        for file in files:
            raw = base64.b64decode(file["base64"], validate=True)
            meta = _store(db, run_id, field_id, _value(actor, "id"), file["name"], raw)
            results[path].append(
                {
                    **meta,
                    "run_id": run_id,
                    "field_id": field_id,
                    "media_type": file["media_type"],
                    "named": file["named"],
                    "received": True,
                }
            )
    return results


def selected_response(ref, items):
    if not items:
        _fail("file_invalid", "앞 작업의 응답 파일을 찾지 못했습니다.")
    choice = ref.get("selection")
    if not choice:
        return items
    if choice["by"] == "name":
        selected = [item for item in items if item["named"] and item["name"] == choice["name"]]
    else:
        index = choice["index"]
        selected = items[index : index + 1]
    if len(selected) != 1:
        _fail("file_invalid", "파일 이름이 중복되거나 선택한 파일이 없습니다. 이름 또는 순서를 확인하세요.")
    return selected


def check_response_selection(items):
    if not 1 <= len(items) <= 3 or len({item["id"] for item in items}) != len(items):
        _fail("file_invalid", "중복 없이 1~3개 파일을 선택하세요.")


def response_parts(db, actor, run_id, items):
    # Items come exclusively from the confirmed predecessor, never from client input.
    check_response_selection(items)
    parts = []
    for item in items:
        row = _owned_result(db, actor, run_id, item["field_id"], item["id"])
        if item["run_id"] != run_id or any(item[k] != v for k, v in _metadata(row).items()):
            _fail("file_changed", "앞 작업의 파일이 변경되었습니다.")
        parts.append((row["name"], _content(db, row)))
    return parts


def _download_response(service, db, actor, groups, run, field_id, file_id):
    from .api_http import authorize_service

    row = _owned_result(db, actor, run["id"], field_id, file_id)
    job_id = field_id.split("/")[1]
    attempt = db.execute(
        """SELECT a.snapshot, a.result FROM work_jobs j JOIN work_attempts a
           ON a.id=j.current_attempt AND a.run_id=j.run_id AND a.job_id=j.job_id
           WHERE j.run_id=? AND j.job_id=? AND a.actor_id=? AND a.status='succeeded'""",
        (run["id"], job_id, _value(actor, "id")),
    ).fetchone()
    if not attempt:
        _fail("file_invalid", "현재 작업의 응답 파일을 선택하세요.")
    snapshot = json.loads(attempt["snapshot"])
    for reference in service._work_evidence_references(snapshot):
        op = service.api_catalog.resolve(
            db,
            reference["tool_id"],
            reference["version"],
            groups=groups,
            evidence=True,
        )
        authorize_service(op, actor)
    for link in json.loads(attempt["result"]).get("connections", []):
        for path, files in link.get("files", {}).items():
            if field_id != _response_field(job_id, link["id"], path):
                continue
            for file in files:
                if all(file[k] == v for k, v in _metadata(row).items()):
                    return {**file, "content": base64.b64encode(_content(db, row)).decode("ascii")}
    _fail("file_invalid", "현재 작업의 응답 파일을 선택하세요.")


def _download_result(service, db, actor, groups, run, snapshot, field_id, file_id):
    source = next(
        (
            link
            for node in snapshot["definition"]["nodes"].values()
            for link in node.get("api_connections", [])
            if "report" in link["outputs"] and field_id == _result_field(node["id"], link["id"])
        ),
        None,
    )
    if not source:
        _fail("file_invalid", "이 회차의 파일 결과를 선택하세요.")
    op = service.api_catalog.resolve(db, source["operation_id"], source["version"], groups=groups, evidence=True)
    if not workbooks.registered(op):
        _fail("file_invalid", "점검표 API를 확인하세요.")
    row = _owned_result(db, actor, run["id"], field_id, file_id)
    return {**_metadata(row), "content": base64.b64encode(_content(db, row)).decode("ascii")}


def _reply(stats, sent, received, outputs):
    row = {name: stats[name] for name in outputs if name in stats}
    if received:
        row["report"] = [received]
    return {
        "status": "succeeded",
        "completeness": "complete",
        "http_status": 200,
        "items": [{"id": "row-1", "row": row}],
        "transfer99": {
            "received": received,
            "sent": sent,
            "status": 200,
            **{k: stats[k] for k in ("rows", "issueCount", "unread")},
        },
    }


async def checklist(service, actor, run_id, job, link, op, values):
    """Receive either this job's upload or an authenticated predecessor's exact output."""
    src, items = link["inputs"]["files"], values["files"]
    if not isinstance(items, list) or len(items) != 1:
        _fail("file_invalid", "점검표 한 개를 첨부하세요.")
    with service._db() as db:
        if ref := src.get("result"):
            field_id = _result_field(ref["job_id"], ref["connection_id"])
            item = items[0]
            if not isinstance(item, dict) or item.get("run_id") != run_id or item.get("field_id") != field_id:
                _fail("file_invalid", "받은 파일의 출처를 확인하세요.")
            row = _owned_result(db, actor, run_id, field_id, item.get("id"))
            if any(item.get(k) != v for k, v in _metadata(row).items()):
                _fail("file_changed", "파일이 변경되었습니다.")
            name, raw = row["name"], _content(db, row)
        else:
            field = next(f for f in job["inputs"] if f["id"] == src["input"])
            (part,) = for_send(db, actor, run_id, field, items)
            name, raw = part
    stats, filename, content = await asyncio.to_thread(
        workbooks.process, op["fileMode99"], values.get("eqId"), name, raw
    )
    received = None
    if content and "report" in link["outputs"]:
        field_id = _result_field(job["id"], link["id"])
        with service._db(write=True) as db:
            if not db.execute(
                "SELECT 1 FROM work_runs WHERE id=? AND (status='open' OR mode='try')", (run_id,)
            ).fetchone():
                _fail("file_invalid", "진행 중인 회차를 확인하세요.")
            meta = _store(db, run_id, field_id, _value(actor, "id"), filename, content)
        received = {**meta, "run_id": run_id, "field_id": field_id, "file99": True, "received": True}
    return _reply(stats, items, received, link["outputs"])


async def _preview(service, actor, groups, body):
    """Explicit administrator test. No command log, receipt, run or attachment is written."""
    from .api_catalog import normalize

    if _value(actor, "role") != "admin":
        _fail("admin_required", "관리자만 도구를 시험 조회할 수 있습니다.")
    with service._db() as db:
        if "api_id" in body:
            if not isinstance(body["api_id"], str) or not body["api_id"] or type(body.get("version")) is not int:
                _fail("file_invalid", "점검표 API와 버전을 확인하세요.")
            op = service.api_catalog.resolve(db, body["api_id"], body.get("version"), groups=groups)
            if not workbooks.registered(op) or op["version"] != body.get("version"):
                _fail("file_invalid", "점검표 API의 버전을 확인하세요.")
        else:
            # Probes may choose only a preset processor. The path is a catalog label.
            op = normalize(body.get("api"), workbooks.SERVICE)
    outputs = {f["path"] for f in op["fields"]}
    chosen = body.get("outputs", list(outputs))
    if (
        not isinstance(chosen, list)
        or not 0 < len(chosen) <= len(outputs)
        or not all(isinstance(x, str) and x in outputs for x in chosen)
        or len(set(chosen)) != len(chosen)
    ):
        _fail("api_output_invalid", "점검표의 반환 항목을 확인하세요.")
    eq = body.get("eqId", "")
    needs_eq = any(p["name"] == "eqId" for p in op["inputs"])
    if not isinstance(eq, str) or needs_eq != bool(eq.strip()):
        _fail("api_input_required", "설비 ID 입력 항목을 확인하세요.")
    name, raw = _decode(body, ("csv", "xlsx"))
    stats, filename, content = await asyncio.to_thread(workbooks.process, op["fileMode99"], eq, name, raw)
    received = {"name": filename, "size": len(content)} if content and "report" in chosen else None
    return {
        "result": _reply(stats, [{"name": name, "size": len(raw)}], received, chosen),
        "content": base64.b64encode(content).decode("ascii") if received else "",
    }


async def exchange(service, user, body):
    """No URL, path, workflow ID, operation or destination comes from this upload."""
    actor, _, groups = await service._work_actor(user)
    if body.get("action") == "preview_checklist":
        return await _preview(service, actor, groups, body)
    return await asyncio.to_thread(_exchange_file, service, actor, groups, body)


def _exchange_file(service, actor, groups, body):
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
        if not upload and isinstance(field_id, str) and field_id.startswith("@result/"):
            return _download_result(service, db, actor, groups, run, snapshot, field_id, body.get("id"))
        if not upload and isinstance(field_id, str) and field_id.startswith("@response/"):
            return _download_response(service, db, actor, groups, run, field_id, body.get("id"))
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
        original = _external_file(service, db, groups, node, field)
        name, raw = _decode(body, field["extensions"], original=original)
        if not original and name.lower().endswith(".xlsx"):
            workbooks.check_original(raw)
        result = _store(db, run["id"], field_id, actor_id, name, raw)
        service._work_touch_try(db, run["id"])
        return result


def file_field(op):
    return next((f for f in op.get("inputs", []) if f.get("in") == "file"), None)


def analysis(op):
    return op.get("method") == "POST" and file_field(op) is not None


def form_values(settings, arguments):
    """Keep part order, repeated names and empty literal values as declared."""
    from .api_http import render_json

    for pair in settings.get("form", []):
        if "json" in pair:
            value = render_json(pair, arguments, 4096)
        else:
            value = arguments[pair["input"]] if "input" in pair else pair["value"]
        yield pair["key"], value, pair.get("part", False)


def json_body(template, links, files, parts=None):
    """Write file bytes only to their declared Base64 slots, never into the saved template."""
    from .api_http import json_segments

    if len(links) != len(files) or sum(len(raw) for _, raw in files) > RUN_LIMIT:
        _fail("file_invalid", "전송할 파일의 수와 크기를 확인하세요.")
    pending = {}
    for index, (link, (name, raw)) in enumerate(zip(links, files, strict=True)):
        if not NAME.fullmatch(name) or not 0 < len(raw) <= workbooks.MAX_UPLOAD:
            _fail("file_invalid", "파일 크기와 이름을 확인하세요.")
        pending[tuple(link["path"])] = raw
        if "name_path" in link:
            pending[tuple(link["name_path"])] = name
        if "type_path" in link:
            pending[tuple(link["type_path"])] = parts[index]["content_type"]
    # Keep other JSON tokens intact. Stream in multiples of three to avoid
    # intermediate padding or a second, full Base64 copy of large attachments.
    output = io.BytesIO()
    block = 3 * 64 * 1024
    for prefix, path in json_segments(template.decode()):
        output.write(prefix.encode())
        if path is None:
            break
        if path not in pending:
            output.write(b"null")
            continue
        item = pending.pop(path)
        if isinstance(item, str):
            output.write(json.dumps(item, ensure_ascii=False).encode())
            continue
        raw = memoryview(item)
        output.write(b'"')
        for start in range(0, len(raw), block):
            output.write(base64.b64encode(raw[start : start + block]))
        output.write(b'"')
    if pending:
        _fail("file_invalid", "파일을 전송할 JSON 위치를 확인하세요.")
    return output.getvalue()


def multipart(op, arguments, files, *, json_body=None):
    """Build a single multipart body for probes and pinned workflow versions."""
    from .api_http import _wire

    settings = op.get("request_settings", {})
    parts = settings.get("file_parts")
    boundary = "ees-" + secrets.token_hex(24)
    data = bytearray()

    def prefix(name):
        return f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"'

    for field in op["inputs"]:
        if field["in"] != "file" and (
            "request_settings" in op or field["in"] != "body" or field["name"] not in arguments
        ):
            continue
        name = field["wire_name"]
        if field["in"] == "file":
            for index, (filename, raw) in enumerate(files):
                if not NAME.fullmatch(filename) or not 0 < len(raw) <= workbooks.MAX_UPLOAD:
                    _fail("file_invalid", "파일 크기와 이름을 확인하세요.")
                key = parts[index]["name"] if parts else name
                media = parts[index]["content_type"] if parts else "application/octet-stream"
                data.extend(f'{prefix(key)}; filename="{filename}"\r\nContent-Type: {media}\r\n\r\n'.encode())
                data.extend(raw)
                data.extend(b"\r\n")
        else:
            data.extend(f"{prefix(name)}\r\n\r\n".encode())
            data.extend(_wire(arguments[field["name"]]).encode())
            data.extend(b"\r\n")
    for key, value, part in form_values(settings, arguments):
        media = "\r\nContent-Type: application/json" if part else ""
        data.extend(f"{prefix(key)}{media}\r\n\r\n{value}\r\n".encode())
    if json_body is not None:
        data.extend(f"{prefix(settings['json_part'])}\r\nContent-Type: application/json\r\n\r\n".encode())
        data.extend(json_body)
        data.extend(b"\r\n")
    data.extend(f"--{boundary}--\r\n".encode())
    return f"multipart/form-data; boundary={boundary}", bytes(data)
