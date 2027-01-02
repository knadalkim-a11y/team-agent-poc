"""Allowlisted response mappings and transient file inspection. Never fetch URLs or unpack archives."""

import base64
import re
from email.message import Message

from .. import workbooks
from .api_openapi import invalid
from .attachments import NAME

MAX_FILES = 12
_OCTETS = "application/octet-stream"
_OFFICE = "application/vnd.openxmlformats-officedocument."
_TYPES = {
    "xlsx": _OFFICE + "spreadsheetml.sheet",
    "pptx": _OFFICE + "presentationml.presentation",
    "docx": _OFFICE + "wordprocessingml.document",
    "xls": "application/vnd.ms-excel",
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "gif": "image/gif",
    "zip": "application/zip",
    "csv": "text/csv",
    "txt": "text/plain",
    "log": "text/plain",
    "tsv": "text/tab-separated-values",
    "json": "application/json",
    "gz": "application/gzip",
    "bin": _OCTETS,
}
_MAGIC = {
    b"%PDF-": "pdf",
    b"\x89PNG\r\n\x1a\n": "png",
    b"\xff\xd8\xff": "jpg",
    b"\x1f\x8b\x08": "gz",
    b"GIF87a": "gif",
    b"GIF89a": "gif",
    b"PK\x03\x04": "zip",
    b"PK\x05\x06": "zip",
}
_PREFIXES = tuple(base64.b64encode(v[:3]).decode() for v in _MAGIC)
_HIDDEN = object()


def _public(key):
    from .api_http import SECRET_NAME, contains_secret

    return (
        isinstance(key, str)
        and 0 < len(key) <= 180
        and key.isprintable()
        and key not in ("__proto__", "constructor", "prototype", ".", "..")
        and not re.search(r"[\\/]", key)
        and not SECRET_NAME.search(key)
        and not contains_secret(key, assignments=True)
    )


def _media(value):
    if (
        isinstance(value, str)
        and len(value) <= 127
        and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9+._-]*/[a-zA-Z0-9][a-zA-Z0-9+._-]*", value)
    ):
        return value.lower()
    return ""


def _path(path):
    return (
        isinstance(path, list)
        and len(path) <= 12
        and all(0 <= k < 500 if type(k) is int else _public(k) for k in path)
    )


def normalize_files(raw):
    """Save only bounded field references and media types, never examples or payloads."""
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_FILES:
        invalid("응답 파일 항목을 1~12개로 설정하세요.")
    rules = []
    for item in raw:
        if not isinstance(item, dict) or item.get("kind") not in ("base64", "binary", "multipart"):
            invalid("응답 파일의 형식을 확인하세요.")
        rule = {"kind": item["kind"]}
        if item["kind"] == "base64":
            path = item.get("path")
            if not _path(path):
                invalid("응답의 파일 데이터 위치를 확인하세요.")
            rule["path"] = path.copy()
            if "name_path" in item:
                name = item["name_path"]
                if (
                    not name
                    or not _path(name)
                    or name == path
                    or any(key == "*" and path[: i + 1] != name[: i + 1] for i, key in enumerate(name))
                ):
                    invalid("응답의 파일 이름 위치를 확인하세요.")
                rule["name_path"] = name.copy()
        if "media_type" in item:
            mime = _media(item["media_type"])
            if not mime or (mime.startswith("multipart/") != (item["kind"] == "multipart")):
                invalid("응답 파일의 미디어 형식을 확인하세요.")
            rule["media_type"] = mime
        if "label" in item:
            if not _public(item["label"]) or not item["label"].strip():
                invalid("응답 파일의 산출물 이름을 확인하세요.")
            rule["label"] = item["label"]
        if "required" in item:
            if type(item["required"]) is not bool:
                invalid("응답 파일 필수 여부를 확인하세요.")
            rule["required"] = item["required"]

        if "workflow_hidden" in item:
            if type(item["workflow_hidden"]) is not bool:
                invalid("응답 파일의 업무 절차 표시 여부를 확인하세요.")
            rule["workflow_hidden"] = item["workflow_hidden"]

        # Presentation settings and requiredness cannot distinguish duplicate declarations.
        def identity(entry):
            return {k: v for k, v in entry.items() if k not in ("label", "required", "workflow_hidden")}

        if set(item) != set(rule) or any(identity(r) == identity(rule) for r in rules):
            invalid("응답 파일 설정의 항목과 중복 여부를 확인하세요.")
        rules.append(rule)
    return rules


def output_fields(operation, *, include_hidden=False):
    """File ports are version-local and disjoint from ordinary JSON paths."""
    outputs = []
    for index, rule in enumerate(operation.get("response_files", [])):
        # Capture resolves @file/N against the complete, pinned rule list.
        if rule.get("workflow_hidden") and not include_hidden:
            continue
        path = rule.get("path", [])
        keys = [s for s in path if isinstance(s, str) and s != "*"]
        if len(keys) > 1 and keys[-1].lower() in ("contentbase64", "base64", "data", "filedata"):
            keys.pop()
        outputs.append(
            {
                "path": f"@file/{index}",
                "type": "file",
                "label": rule.get("label") or ".".join(keys)[:180] or f"응답 파일 {index + 1}",
                **({"required": rule["required"]} if "required" in rule else {}),
                "array": "*" in path or rule["kind"] == "multipart",
                "media_type": rule.get("media_type", _OCTETS),
                "has_name": "name_path" in rule or rule["kind"] != "base64",
            }
        )
    return outputs


def capture_for(operation, paths, *, include_hidden=False):
    """A per-call channel. Only explicit, pinned response slots may receive originals."""
    available = {field["path"] for field in output_fields(operation, include_hidden=include_hidden)}
    if (
        not isinstance(paths, list)
        or len(paths) > len(available)
        or not all(isinstance(path, str) and path in available for path in paths)
        or len(set(paths)) != len(paths)
    ):
        invalid("등록한 응답 파일 항목을 확인하세요.", "api_result_mapping_invalid")
    return {path: [] for path in paths}


def _expected(value, path, *, optional=False):
    # A hidden or malformed element must never shift the position of a later file.
    if not path:
        return 1
    key, *tail = path
    if key == "*" and isinstance(value, list) and len(value) <= MAX_FILES:
        return sum(_expected(item, tail) for item in value)
    if isinstance(value, dict) and key in value:
        return _expected(value[key], tail, optional=optional)
    if optional and isinstance(value, dict) and key not in value:
        return 0
    if isinstance(value, list) and type(key) is int and key < len(value):
        return _expected(value[key], tail)
    invalid("응답 파일의 위치와 개수를 확인하세요.", "api_result_mapping_invalid")


def _capture(capture, hints, files, root=None):
    for path in list(capture):
        hint = hints[int(path.split("/")[1])]
        selected = [f for f in files if f["declared"] and f["rule"] == hint]
        optional = hint.get("required") is False
        expected = _expected(root, hint["path"], optional=optional) if hint["kind"] == "base64" else len(selected)
        if optional and not expected and not selected:
            del capture[path]
            continue
        if not selected or len(selected) != expected:
            invalid("선택한 응답 파일을 모두 받지 못했습니다.", "api_result_mapping_invalid")
        capture[path] = selected


def _headers(headers):
    message = Message()
    for key in ("content-type", "content-disposition"):
        value = headers.get(key)
        if isinstance(value, str) and len(value) <= 2048 and not re.search(r"[\x00-\x1f\x7f]", value):
            message[key] = value
    return message


def is_file_response(headers, hints=()):
    message = _headers(headers)
    mime = message.get_content_type()
    if message.get_content_disposition() == "attachment" or message.get_filename():
        return True
    if mime in ("application/json", "text/json") or mime.endswith("+json"):
        return False
    if any(h["kind"] != "base64" and h.get("media_type") in (None, mime) for h in hints):
        return True
    if hints and not message.get("content-type") and not any(h["kind"] == "base64" for h in hints):
        return True
    return mime.startswith(
        ("image/", "video/", "audio/", "multipart/", "application/vnd.openxmlformats-", "application/vnd.ms-")
    ) or mime in (
        _OCTETS,
        "text/csv",
        "text/tab-separated-values",
        "application/zip",
        "application/pdf",
        "application/gzip",
        "application/msword",
    )


def _signature(data):
    for magic, ext in _MAGIC.items():
        if data.startswith(magic):
            if ext == "zip":
                # Look only at the first local headers and the tail of the directory; no extraction.
                for marker, office in ((b"xl/", "xlsx"), (b"word/", "docx"), (b"ppt/", "pptx")):
                    if data.find(marker, 0, 65536) >= 0 or data.find(marker, -65536) >= 0:
                        return office
            return ext
    return ""


def _filename(value):
    if (
        not isinstance(value, str)
        or not NAME.fullmatch(value)
        or not value.isprintable()
        or value.startswith((".", " "))
        or value.endswith((".", " "))
        or re.match(r"(?i)(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)", value)
    ):
        return ""
    return value


def _private(data, secrets):
    if any(secret.encode() in data for secret in secrets):
        return True
    # The decoded payload can be a reflected header or authentication error, even with a file name.
    return (
        re.search(
            rb"(?i)\b(?:bearer|basic)\s+\S+|\b(?:authorization|cookie|password|passwd|(?:api|private)[-_]?key|"
            rb'(?:access[-_]?)?token|secret|credential)["\']?\s*[:=]|\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|'
            rb"xox[baprs]-|ATATT|sk-)[a-z0-9_-]{8,}",
            data,
        )
        is not None
    )


def _match(pattern, path):
    return len(pattern) == len(path) and all(
        key == "*" and type(actual) is int or key == actual for key, actual in zip(pattern, path)
    )


def _read(root, pattern, path):
    for i, key in enumerate(pattern):
        if key == "*":
            key = path[i]
        if isinstance(root, dict) and key in root:
            if key in ("columns", "rows") and isinstance(root.get("columns"), list):
                return None
            root = root[key]
        elif isinstance(root, list) and type(key) is int and key < len(root):
            root = root[key]
        else:
            return None
    return root


def _rule_path(path):
    return ["*" if type(k) is int else k for k in path]


def _append(files, data, rule, hint, name, mime, secrets, encoded=None, *, capture=False):
    if not data:
        return
    if len(data) > workbooks.MAX_UPLOAD or len(files) >= MAX_FILES:
        invalid("응답 파일은 파일당 30 MB, 최대 12개까지 받을 수 있습니다.", "api_response_too_large")
    if _private(data, secrets) or encoded and any(s in encoded for s in secrets):
        return
    if any(s in str(rule) or s in str(hint) or s in mime for s in secrets):
        return
    if _private(name.encode(), secrets):
        name = ""
    suffix = next((ext for ext, value in _TYPES.items() if value == mime), "bin")
    # Do not rely on an untrusted attachment extension to select a local application.
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext in {"exe", "cmd", "bat", "com", "scr", "lnk", "url", "pif", "msi", "ps1", "js", "vbs", "hta"}:
        name = ""
    if suffix != "bin" and ext and ext != suffix and not (suffix == "jpg" and ext == "jpeg"):
        name = ""
    files.append(
        {
            "rule": hint or rule,
            "name": name or "download." + suffix,
            "media_type": mime or _OCTETS,
            "size": len(data),
            "base64": encoded or base64.b64encode(data).decode("ascii"),
            "declared": bool(hint),
            **({"named": bool(name)} if capture else {}),
        }
    )


def _json_files(root, hints, secrets, files, detect, capture):
    declared = [h for h in hints if h["kind"] == "base64"]

    def decode(value, path, name_key, name):
        matching = [h for h in declared if _match(h["path"], path)]
        hint = matching[0] if matching else None
        if name_key and name_key == path[-1]:
            name_key, name = None, ""
        if not detect and not hint:
            return value
        name_path = _rule_path(path[:-1]) + [name_key] if name_key else None
        if hint and "name_path" in hint:
            name_path = hint["name_path"]
            name = _filename(_read(root, name_path, path))
        key = re.sub("[-_]", "", str(path[-1])).lower() if path else ""
        suffix = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        corroborated = suffix and re.search(
            r"(?:file|filedata|bytes|data|content|base64|attachment|payload|blob)$", key
        )
        if not hint and not corroborated and not value.startswith(_PREFIXES):
            return value
        if not value or len(value) % 4:
            return value
        if len(value) > workbooks.MAX_UPLOAD * 4 // 3:
            invalid("응답 파일의 크기를 확인하세요.", "api_response_too_large")
        try:
            data = base64.b64decode(value, validate=True)
        except ValueError:
            return value
        signature = _signature(data)
        # Short, ordinary string fields can also be syntactically valid Base64.
        if not hint and not signature:
            if not corroborated or suffix not in ("txt", "csv", "json", "tsv", "log") or b"\0" in data:
                return value
            try:
                data.decode("utf-8")
            except UnicodeDecodeError:
                return value
        if signature == "zip" and suffix in ("xlsx", "docx", "pptx"):
            signature = suffix
        if signature and suffix and signature != suffix and not (signature == "jpg" and suffix == "jpeg"):
            name = ""
        mime = _TYPES.get(signature) or (hint or {}).get("media_type") or _TYPES.get(suffix, _OCTETS)
        if hint and signature and hint.get("media_type") not in (None, _OCTETS, mime):
            hint = next((h for h in matching if h.get("media_type") in (None, _OCTETS, mime)), None)
            if not detect and not hint:
                invalid("응답 파일의 형식이 등록한 설정과 다릅니다.", "api_response_invalid")
        # One wildcard maps an entire file list, which can contain multiple media types.
        rule = {"kind": "base64", "path": _rule_path(path)}
        if "*" not in rule["path"]:
            rule["media_type"] = mime
        if name_path and name:
            rule["name_path"] = name_path
        _append(files, data, rule, hint, name, mime, secrets, value, capture=bool(capture))
        return _HIDDEN

    def visit(value, path=(), name_key=None, name=""):
        if isinstance(value, str):
            return decode(value, path, name_key, name)
        if len(path) >= 12:
            return value
        if isinstance(value, list) and len(value) <= 500:
            out = []
            for i, item in enumerate(value):
                cleaned = visit(item, (*path, i))
                out.append(None if cleaned is _HIDDEN else cleaned)
            return out
        if isinstance(value, dict):
            # Never discover files through sensitive keys or tabular data with masked columns.
            names = {
                re.sub("[._-]", "", k.lower()): k for k in value if len(k) <= 16 and isinstance(value[k], str)
            }
            key = names.get("filename") or names.get("name")
            name = _filename(value.get(key))
            out = {}
            for k, item in value.items():
                if (
                    k == "*"
                    or not _public(k)
                    or k in ("columns", "rows")
                    and isinstance(value.get("columns"), list)
                ):
                    out[k] = item
                    continue
                cleaned = visit(item, (*path, k), key, name)
                if cleaned is not _HIDDEN:
                    out[k] = cleaned
            return out
        return value

    result = visit(root)
    return {} if result is _HIDDEN else result


def _parts(raw, message):
    boundary = message.get_boundary()
    if not boundary or not re.fullmatch(r"[0-9A-Za-z'()+_,./:=? -]{1,70}", boundary):
        invalid("응답 파일의 구분자를 확인하세요.", "api_response_invalid")
    # Split only at actual delimiter lines, with bounded headers and no recursive MIME parsing.
    delimiter = re.compile(rb"(?:\A|\r\n)--" + re.escape(boundary.encode()) + rb"(--)?[ \t]*(?:\r\n|\Z)")
    start = None
    for i, match in enumerate(delimiter.finditer(raw)):
        if i > 32:
            invalid("응답 본문의 항목이 너무 많습니다.", "api_response_too_large")
        if start is not None:
            separator = raw.find(b"\r\n\r\n", start, min(match.start(), start + 8192))
            if separator < 0:
                invalid("응답 파일의 헤더를 확인하세요.", "api_response_invalid")
            headers = {}
            for line in raw[start:separator].decode("latin1").split("\r\n"):
                key, _, value = line.partition(":")
                headers[key.lower()] = value.strip()
            data = raw[separator + 4 : match.start()]
            coding = headers.get("content-transfer-encoding", "binary").lower()
            if coding == "base64":
                try:
                    data = base64.b64decode(data.translate(None, b" \r\n\t"), validate=True)
                except ValueError:
                    invalid("응답 파일 인코딩을 확인하세요.", "api_response_invalid")
            elif coding not in ("7bit", "8bit", "binary"):
                invalid("지원하지 않는 응답 파일 인코딩입니다.", "api_response_invalid")
            yield data, _headers(headers)
        if match[1]:
            return
        start = match.end()
    invalid("응답 파일을 끝까지 받지 못했습니다.", "api_response_invalid")


def inspect_files(parsed, raw, headers, hints, secrets, *, detect=True, capture=None):
    """Keep downloadable bytes out of JSON discovery, selected fields and stored tool definitions."""
    files = []
    secrets = {v for secret in secrets if secret.strip() for v in (secret, secret.split()[-1])}
    if parsed is not None:
        if not detect and not any(h["kind"] == "base64" for h in hints):
            return parsed, []
        preview = _json_files(parsed, hints, secrets, files, detect, capture)
        if capture:
            _capture(capture, hints, files, parsed)
        return preview, files
    message = _headers(headers)
    declared_type = _media(message.get_content_type()) if message.get("content-type") else ""
    multi = declared_type.startswith("multipart/")
    if not declared_type and any(h["kind"] == "multipart" for h in hints) and raw.startswith(b"--"):
        # Some providers omit the entire Content-Type, including the delimiter.
        boundary = raw[2:74].split(b"\r\n", 1)[0].decode("latin1")
        if not re.fullmatch(r"[0-9A-Za-z'()+_,./:=? -]{1,70}", boundary):
            invalid("응답 파일의 구분자를 확인하세요.", "api_response_invalid")
        message = Message()
        message.add_header("Content-Type", "multipart/mixed", boundary=boundary)
        multi = True
    kind = "multipart" if multi else "binary"
    expected = [h for h in hints if h["kind"] == kind]
    for data, part in _parts(raw, message) if multi else [(raw, message)]:
        name = _filename(part.get_filename())
        field = part.get_param("name", header="content-disposition")
        if field and not _public(field):
            if capture and (name or is_file_response(part) or _signature(data)):
                invalid("응답 파일의 항목을 확인할 수 없습니다.", "api_response_invalid")
            continue
        detected = _TYPES.get(_signature(data))
        if not name and not detected and not is_file_response(part) and (multi or not expected):
            continue
        actual = declared_type if multi else detected or declared_type
        hint = next((h for h in expected if not actual or h.get("media_type") in (None, _OCTETS, actual)), None)
        if not detect and not hint:
            continue
        part_type = _media(part.get_content_type()) if part.get("content-type") else ""
        mime = detected or part_type or (not multi and hint and hint.get("media_type")) or _OCTETS
        rule = {"kind": kind, "media_type": declared_type if multi else mime}
        before = len(files)
        _append(files, data, rule, hint, name, mime, secrets, capture=bool(capture))
        if capture and len(files) == before:
            invalid("응답 파일을 확인할 수 없습니다.", "api_response_invalid")
    if capture:
        _capture(capture, hints, files)
    return None, files
