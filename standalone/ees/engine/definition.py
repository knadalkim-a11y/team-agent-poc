"""Public workflow vocabulary and serialization."""

import json
import math
import re

from .authoring import _fail, _hash

TERMINAL = {"completed", "cancelled"}
SECRET_KEYS = re.compile(r"(^|_)(pat|password|secret|token|authorization|api_key|credential)(_|$)", re.I)
ROLES = ("viewer", "participant", "manager", "requester", "reviewer")

CATEGORIES = ("setup", "ops", "incident")

SYSTEMS = ("EMS", "APC", "FDC", "EGIS", "EPT")

IDENTIFIER = re.compile(r"^[A-Za-z0-9_.:-]{1,160}$")

MAX_DOCUMENT_BYTES = 750_000

TOOL_CONNECTION_MESSAGE = "도구가 연결되지 않아 실행할 수 없습니다. 워크스페이스에서 도구를 연결해 다시 게시하면 새로 시작하는 진행 건부터 실행할 수 있습니다."


def tool_connection_required(node):
    """Imported references are retained as history. Only a versioned API can drive a tool job here."""
    return (
        isinstance(node, dict)
        and node.get("type", "j") == "j"
        and (node.get("mode") == "tool" or node.get("result_block") == "change_request")
        and not node.get("api_binding")
        and not node.get("api_connections")
    )


def _dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _draft_hash(definition):
    """Content identity of a draft. Publication adds resource_versions, so a
    published definition and its unchanged draft hash alike."""
    return _hash({key: value for key, value in definition.items() if key != "resource_versions"})


def _is_try(row):
    return row is not None and row["mode"] == "try"


def _closed(row):
    # A try is stored as cancelled so the previous program ignores it (rollback);
    # mode='try' is live here.
    return row["status"] in TERMINAL and not _is_try(row)


def _result_bindings(node):
    bindings = list(node.get("argument_bindings", {}).values())
    bindings.extend((node.get("api_binding") or {}).get("inputs", {}).values())
    for link in node.get("api_connections", []):
        bindings.extend(link["inputs"].values())
        for source in link["inputs"].values():
            if isinstance(source, dict):
                refs = source.get("files", source.get("join"))
                if isinstance(refs, list):
                    yield from (ref for ref in refs if isinstance(ref, dict) and "job_id" in ref)
    for binding in bindings:
        result = binding.get("result") if isinstance(binding, dict) else None
        if isinstance(result, dict):
            yield result


def _public(value, depth=0):
    if depth > 24:
        _fail("invalid_data", "입력 구조가 너무 깊습니다.")
    if isinstance(value, dict):
        for key, child in value.items():
            if not isinstance(key, str) or SECRET_KEYS.search(key):
                _fail("secret_forbidden", "인증 정보는 운영 환경의 서비스 연결에 설정해 주세요.")
            _public(child, depth + 1)
    elif isinstance(value, list):
        for child in value:
            _public(child, depth + 1)
    elif isinstance(value, float) and not math.isfinite(value):
        _fail("invalid_data", "유한한 숫자를 입력해 주세요.")
    elif not isinstance(value, (str, int, float, bool, type(None))):
        _fail("invalid_data", "JSON으로 저장할 수 없는 값입니다.")
    try:
        if len(_dump(value).encode()) > MAX_DOCUMENT_BYTES:
            _fail("invalid_data", "저장할 자료의 크기를 줄여 주세요.")
    except (ValueError, TypeError, OverflowError):
        _fail("invalid_data", "JSON 값의 형식을 확인해 주세요.")


def _id(value):
    return (
        isinstance(value, str)
        and value not in {"__proto__", "constructor", "prototype"}
        and bool(IDENTIFIER.fullmatch(value))
    )
