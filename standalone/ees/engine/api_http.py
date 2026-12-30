"""Perform declared HTTP operations against deployment-owned service endpoints."""

import asyncio
import base64
import http.client
import json
import math
import os
import re
import ssl
import time
from copy import deepcopy
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit

from .. import credentials, training, workbooks
from . import attachments, response_files
from .api_constraints import accepts as valid_input
from .api_constraints import matches as _matches
from .authoring import WorkflowError, _value

READ_METHODS = {"GET", "HEAD", "OPTIONS"}
WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
LIMIT = 1024 * 1024  # Request, OpenAPI document and inspection limits stay independent of responses.
RESPONSE_LIMIT = workbooks.MAX_UPLOAD
# Match the existing single-file upload envelope, including a small JSON wrapper.
RESPONSE_WIRE_LIMIT = attachments.UPLOAD_BODY
DISCOVERY_LIMIT = 96_000
RESULT_LIMIT = 256_000
MAX_JSON_ITEMS = 250_000
TIMEOUT = 12
MAX_REQUEST_TIMEOUT = 600
TIMEOUT_MESSAGE = f"응답 대기 시간을 1~{MAX_REQUEST_TIMEOUT}초로 설정하세요."
SECRET_NAME = re.compile(
    r"x[-_]user[-_]proof|authorization|cookie|password|passwd|secret|token|credential|(?:api|private)[-_]?key|(^|_)pat($|_)",
    re.I,
)
HEADER_NAME = credentials.HEADER
TRANSPORT_HEADERS = {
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
    "x-http-method",
    "x-http-method-override",
    "x-method-override",
    "x-http-method-override-original",
}


def fail(code, message):
    raise WorkflowError(code, message)


def valid_timeout(seconds):
    return type(seconds) is int and 1 <= seconds <= MAX_REQUEST_TIMEOUT


def _registry():
    try:
        values = json.loads(os.environ.get("EES_WORK_API_SERVICES", "{}"))
        if isinstance(values, dict) and all(isinstance(config, dict) for config in values.values()):
            store = credentials.current.get()
            if store:
                for key, route in store.routes().items():
                    if key in values:
                        raise ValueError
                    values[key] = route
            return values
    except (ValueError, TypeError):
        pass
    fail("api_service_config_invalid", "서버의 API 서비스 설정을 확인해 주세요.")


def contains_secret(text, *, assignments=False):
    for _ in range(5):
        if assignments and re.search(
            r"""(?:^|[\s"'{:?=&<])(?:x[-_]user[-_]proof|authorization|cookie|password|passwd|"""
            r"""(?:api|private)[-_]?key|(?:access[-_]?)?token|secret|credential)["']?\s*[:=>]""",
            text,
            re.I,
        ):
            return True
        if re.search(
            r"\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[a-z0-9_-]+|\b(?:basic|bearer)[\s+]+\S+",
            text,
            re.I,
        ):
            return True
        decoded = unquote(text)
        if decoded == text:
            return False
        text = decoded
    return True


def body_text(value, maximum):
    # Keep whitespace and line endings intact. A raw text body may contain JSON or key=value pairs.
    if not isinstance(value, str) or len(value) > maximum or "\0" in value:
        fail("api_input_invalid", "본문의 문자와 길이를 확인하세요.")
    if contains_secret(value, assignments=True):
        fail("api_input_invalid", "인증 정보는 본문에서 제거하고 토큰 등록에서 설정하세요.")
    return value


def json_slots(value, path=(), *, omit=None):
    """Enumerate null leaves, and when rendering, object boundaries in document order."""
    if value is None:
        yield path
    elif isinstance(value, (dict, list)):
        if omit is not None and isinstance(value, dict):
            yield path
            if path in omit:
                return
        for key, item in value.items() if isinstance(value, dict) else enumerate(value):
            yield from json_slots(item, (*path, key), omit=omit)


def _optional_objects(value, fields, missing):
    """Drop optional objects only if *all* their leaves are missing inputs."""
    omitted = set(missing)

    def absent(node, path):
        if path in omitted:
            return True
        # A literal null, an empty object or an array is still a value.
        return (
            isinstance(node, dict)
            and bool(node)
            and all(absent(child, (*path, key)) for key, child in node.items())
        )

    checked = set()
    for field in fields:
        path = tuple(field["path"])
        if path not in missing or not field.get("optional_parents"):
            continue
        for depth in field["optional_parents"]:
            parent = path[:depth]
            if parent not in checked and isinstance(parent[-1], str):
                checked.add(parent)
                node = value
                for key in parent:
                    node = node[key]
                if absent(node, parent):
                    omitted.add(parent)
            if parent in omitted:
                break
        else:
            if field["required"]:
                fail("api_input_required", "상위 항목을 보낼 때 필요한 입력이 없습니다: " + str(path[-1]))
    return omitted


def json_segments(text, *, omit=(), fields=()):
    """Pair the original JSON text with the paths of its literal null slots."""
    value = json.loads(text)
    if omit and fields:
        omit = _optional_objects(value, fields, omit)
    slots = json_slots(value, omit=omit)
    # The catalog has already checked the JSON, duplicate keys and each path.
    # Preserve fixed number lexemes, ordering and whitespace. A quoted "null"
    # (including escaped quotes) is never a slot or a substitution instruction.
    start = key_start = 0
    kept = []
    separator = re.compile(r"\s*,")
    for match in re.finditer(r'"(?:[^"\\]|\\.)*"|null|\{', text):
        if match.start() < start:
            continue  # Skipping the contents of an omitted object.
        if match[0].startswith('"'):
            key_start = match.start()
            continue
        path = next(slots)
        if path not in omit:
            if match[0] == "{":
                continue
            kept.append(text[start : match.start()])
            yield "".join(kept), path
            kept.clear()
            start = match.end()
            continue
        if not path or not isinstance(path[-1], str):
            fail("api_input_required", "배열 항목을 지정하세요.")
        # For an object member the preceding string token is its key.
        # Remove the left comma, or the right comma for leading omissions.
        before = text[start:key_start].rstrip()
        start = match.end() if match[0] == "null" else json.JSONDecoder().raw_decode(text, match.start())[1]
        if before.endswith(","):
            kept.append(before[:-1])
        else:
            kept.append(before)
            if comma := separator.match(text, start):
                start = comma.end()
    kept.append(text[start:])
    yield "".join(kept), None


def render_json(template, arguments, maximum):
    text = template["json"]
    if not template.get("bindings"):
        return text
    names = {tuple(link["path"]): link["input"] for link in template["bindings"]}
    # A missing optional property is omitted. Array indexes are never shifted.
    missing = {path for path, name in names.items() if name not in arguments}
    chunks = []
    for prefix, path in json_segments(text, omit=missing, fields=template.get("json_fields", ())):
        chunks.append(prefix)
        if path is not None:
            value = arguments[names[path]] if path in names else None
            chunks.append(json.dumps(value, ensure_ascii=False, allow_nan=False))

    return body_text("".join(chunks), maximum)


def _parts(address, *, allow_query=False):
    if not isinstance(address, str) or not address or re.search(r"[\x00-\x20\x7f\\]", address):
        fail("api_address_invalid", "유효한 서비스 주소를 입력해 주세요.")
    try:
        url = urlsplit(address)
        port = url.port
        if (
            url.scheme not in ("https", "http")
            or not url.hostname
            or url.username is not None
            or url.password is not None
            or url.fragment
            or port == 0
        ):
            raise ValueError()
        if url.query:
            if not allow_query:
                raise ValueError()
            if any(
                SECRET_NAME.search(key)
                for key, _ in parse_qsl(url.query, keep_blank_values=True, max_num_fields=200)
            ):
                raise ValueError()
        path = url.path or "/"
        # Check nested escaping before comparing a URL to the configured prefix.
        for _ in range(8):
            decoded = unquote(path)
            if (
                re.search(r"[\x00-\x1f\x7f\\?#]", decoded)
                or any(s in (".", "..") for s in decoded.split("/"))
                or "//" in decoded
            ):
                raise ValueError()
            if decoded == path:
                return url, (url.scheme, url.hostname.lower(), port or (443 if url.scheme == "https" else 80))
            if decoded.count("/") != path.count("/"):
                raise ValueError()
            path = decoded
    except (ValueError, UnicodeError):
        pass
    fail("api_address_invalid", "서비스 주소, 포트 또는 경로를 확인해 주세요.")


def _allowed(url, base):
    target, origin = _parts(url, allow_query=True)
    configured, allowed_origin = _parts(base)
    prefix = configured.path.rstrip("/")
    return origin == allowed_origin and (
        (target.path or "/") == prefix or (target.path or "/").startswith(prefix + "/")
    )


def _actor_id(actor):
    return actor.get("id") if isinstance(actor, dict) else getattr(actor, "id", None)


def _service(config, actor):
    if not config or not config.get("base_url"):
        fail("api_service_unconfigured", "서버에 이 서비스의 허용 주소를 설정해 주세요.")
    allowed = config.get("actor_ids")
    if allowed is not None and (not isinstance(allowed, list) or _actor_id(actor) not in allowed):
        fail("access_denied", "현재 계정은 이 서비스에 접근할 수 없습니다.")
    return config


def _http_credentials_allowed(config, actor, target, method):
    """Only a named actor and an explicitly configured HTTP operation may opt in."""
    users = config.get("actor_ids")
    routes = config.get("http_credential_routes")
    user = _actor_id(actor)
    if (
        target.scheme != "http"
        or not isinstance(user, str)
        or not user
        or not isinstance(users, list)
        or user not in users
        or not isinstance(routes, list)
        or method not in READ_METHODS | WRITE_METHODS
    ):
        return False
    # Origin and prefix have already been verified by _allowed. Match the exact
    # registered template before filling its single-segment path parameters.
    prefix = urlsplit(config["base_url"]).path.rstrip("/")
    path = target.path.removeprefix(prefix) or "/"
    return (
        len(path) <= 2048
        and re.fullmatch(r"(?:/(?:[A-Za-z0-9_.~-]+|\{[A-Za-z0-9_.-]+\}))*/?", path) is not None
        and f"{method} {path}" in routes
    )


def _headers(config, actor, target, method=None):
    if isinstance(config, credentials.Route):
        if (
            method != config.method
            or (target.path or "/") != config.path
            or not _allowed(target.geturl(), config["base_url"])
        ):
            fail("api_target_forbidden", "운영 PC에서 허용한 요청 방식과 경로를 확인하세요.")
        if target.scheme == "http" and not _http_credentials_allowed(config, actor, target, method):
            fail("api_auth_requires_tls", "이 HTTP 요청에 허용된 사용자와 경로를 확인하세요.")
        private, masked = config.auth(_actor_id(actor))
        return {"Accept": "application/json", "Accept-Encoding": "identity", **private}, masked
    # Credentials are references to environment variables provisioned on the server.
    # A per-user mapping, when configured, must never fall back to another identity.
    references = config.get("credential_headers", {})
    if "user_credential_headers" in config:
        by_user = config["user_credential_headers"]
        if not isinstance(by_user, dict) or _actor_id(actor) not in by_user:
            fail("api_auth_required", "현재 사용자의 서비스 인증 설정을 확인해 주세요.")
        references = by_user[_actor_id(actor)]
    if not isinstance(references, dict):
        fail("api_service_config_invalid", "서비스 인증 헤더 설정을 확인해 주세요.")
    if references and target.scheme != "https" and not _http_credentials_allowed(config, actor, target, method):
        fail(
            "api_auth_requires_tls",
            "HTTP에서는 토큰이 평문으로 전송됩니다. HTTPS를 사용하거나 운영자에게 이 서비스의 사용자와 요청 방식·경로 허용을 요청하세요.",
        )
    headers = {"Accept": "application/json", "Accept-Encoding": "identity"}
    for header, variable in references.items():
        if (
            not isinstance(header, str)
            or not HEADER_NAME.fullmatch(header)
            or header_id(header) in TRANSPORT_HEADERS
            or not isinstance(variable, str)
            or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", variable)
        ):
            fail("api_service_config_invalid", "서비스 인증 헤더 설정을 확인해 주세요.")
        secret = os.environ.get(variable, "")
        if not secret or len(secret) > 12000 or not secret.isascii() or re.search(r"[\x00-\x1f\x7f]", secret):
            fail("api_auth_required", "서비스에서 요구하는 인증 정보를 확인해 주세요.")
        headers[header] = secret
    return headers, tuple(headers[k] for k in references)


def _check_auth(operation, headers):
    options = operation.get("auth_requirements")
    if not options:
        return
    available = {k.lower(): v for k, v in headers.items() if k.lower() not in ("accept", "accept-encoding")}

    def supplied(item):
        value = available.get(item["header"].lower(), "")
        return bool(value) and (
            item["scheme"] == "apiKey" or bool(re.fullmatch(item["scheme"] + r" +\S+", value, re.I))
        )

    if not any(all(supplied(item) for item in option) for option in options):
        fail(
            "api_auth_required",
            "명세에서 요구하는 인증 방식을 연결 서비스에 설정하세요. 입력칸에는 토큰을 넣지 마세요.",
        )


def check_body(fields, arguments):
    """Shared by bindings and wire values. Legacy links can omit the input location."""
    if any(field.get("in") == "body" and name in arguments for name, field in fields.items()):
        for name, field in fields.items():
            if field.get("required_with_body") and name not in arguments:
                fail("api_input_required", "본문을 보낼 때 필요한 값입니다 · " + field.get("label", name))


def _wire(value):
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def _path(value, path, *, optional=False):
    for key in path.split(".") if path else ():
        if not isinstance(value, dict) or key not in value:
            if optional:
                return None
            fail("api_result_mapping_invalid", "실제 응답에서 연결한 결과 경로를 찾지 못했습니다.")
        value = value[key]
    return value


def _project_rows(parsed, result_path):
    """Yield a row and its own ancestor rows. Sibling arrays are never joined."""
    if "[]" not in result_path:
        root = _path(parsed, result_path)
        if isinstance(root, list) and len(root) > 500:
            fail("api_response_too_large", "결과 항목 수가 허용 범위를 초과했습니다.")
        return [(row, {}) for row in (root if isinstance(root, list) else [root])]
    contexts = [(parsed, {})]
    prefix = ""
    for part in result_path.split("."):
        prefix = prefix + "." + part if prefix else part
        if not part.endswith("[]"):
            contexts = [(_path(row, part), lineage) for row, lineage in contexts]
            continue
        expanded = []
        for row, lineage in contexts:
            values = row if prefix == "$[]" else _path(row, part[:-2])
            if not isinstance(values, list):
                fail("api_result_mapping_invalid", "선택한 경로의 응답이 목록이 아닙니다.")
            if len(expanded) + len(values) > 500:
                fail("api_response_too_large", "결과 항목 수가 허용 범위를 초과했습니다.")
            expanded.extend((value, {**lineage, prefix: value}) for value in values)
        contexts = expanded
    return contexts


def _field_in_row(row, lineage, field):
    key = field["path"]
    if key == "$" and field.get("root_value") is True:
        return row
    if "[]" not in key:
        return _path(row, key, optional=field.get("required") is False)
    pos = key.rindex("[]") + 2
    if key[:pos] not in lineage:
        fail("api_result_mapping_invalid", "결과 목록에 없는 항목입니다.")
    return _path(lineage[key[:pos]], key[pos + 1 :], optional=field.get("required") is False)


def _output_budget(limit):
    """Bound work before redaction and encoding, including parent values repeated across rows."""

    def reserve(value):
        nonlocal limit
        limit -= len(value) if isinstance(value, str) else 1
        if limit < 0:
            fail("api_response_too_large", "표시할 결과 크기가 허용 범위를 초과했습니다.")

    return reserve


def _safe_output(value, secrets, depth=0, reserve=None):
    if reserve:
        reserve(value)
    if depth > 12:
        fail("api_response_too_large", "응답 구조나 크기가 허용 범위를 초과했습니다.")
    if isinstance(value, dict):
        return {
            key: _safe_output(child, secrets, depth + 1, reserve)
            for key, child in value.items()
            if not SECRET_NAME.search(key) and _safe_output(key, secrets, depth + 1, reserve) == key
        }
    if isinstance(value, list):
        if len(value) > 500:
            fail("api_response_too_large", "응답 항목 수가 허용 범위를 초과했습니다.")
        return [_safe_output(child, secrets, depth + 1, reserve) for child in value]
    if isinstance(value, str):
        for secret in secrets:
            value = value.replace(secret, "[가림]")
            parts = secret.split()
            if len(parts) > 1:
                value = value.replace(parts[-1], "[가림]")
    if type(value) in (int, float) and any(
        str(value) in (secret, secret.split()[-1]) for secret in secrets if secret.strip()
    ):
        return "[가림]"
    if isinstance(value, float) and not math.isfinite(value):
        fail("api_response_invalid", "응답 숫자 형식을 확인해 주세요.")
    return value


def header_id(name):
    return name.lower().replace("_", "-")


def public_header_name(name):
    return (
        HEADER_NAME.fullmatch(name)
        and (name.lower() == "accept" or not credentials.reserved_header(name))
        and not SECRET_NAME.search(name)
        and not re.search(r"(^|[-_])pat($|[-_])|^key$", name, re.I)
    )


def public_header(name, value):
    return (
        public_header_name(name)
        and re.fullmatch(r"[ -~]{1,2048}", value)
        and value.strip()
        and not contains_secret(value, assignments=True)
    )


class _OutboundHeaders(dict):
    """Keep only the names from the authenticated connection for one-use diagnostics."""

    def __init__(self, initial):
        super().__init__(initial)
        self.auth_names = [name for name in initial if name.lower() not in ("accept", "accept-encoding")]


def _transfer_text(field, value, *, receive=False):
    """Plain UTF-8 in the workflow. Base64 is applied once at the HTTP boundary."""
    if not field.get("base64") or value is None:
        return value

    def transform(item):
        try:
            if isinstance(item, str):
                if receive:
                    text = base64.b64decode(item, validate=True).decode("utf-8")
                    if "\0" not in text:
                        return text
                else:
                    return base64.b64encode(body_text(item, 64000).encode()).decode("ascii")
        except ValueError:
            pass
        if receive:
            fail("api_result_mapping_invalid", "응답의 Base64 문자와 UTF-8 형식을 확인하세요.")
        fail("api_input_type", "Base64 입력은 문자 또는 문자 배열이어야 합니다.")

    return [transform(item) for item in value] if isinstance(value, list) else transform(value)


def _wire_arguments(fields, values):
    return {
        field["name"]: _transfer_text(field, values[field["name"]]) for field in fields if field["name"] in values
    }


def _target(operation, arguments, config, actor):
    base = config["base_url"]
    address = operation.get("url", "")
    if address.startswith("/") and not address.startswith("//"):
        address = base.rstrip("/") + address
    if not _allowed(address, base):
        fail("api_target_forbidden", "이 서비스에 허용된 주소와 경로만 호출할 수 있습니다.")
    target, origin = _parts(address, allow_query=True)
    method = operation["method"]
    if method not in READ_METHODS | WRITE_METHODS:
        fail("api_method_unsupported", "지원하는 HTTP 요청 방식을 선택해 주세요.")
    headers, secrets = _headers(config, actor, target, method)
    _check_auth(operation, headers)
    fields = {field["name"]: field for field in operation["inputs"]}
    if not isinstance(arguments, dict) or set(arguments) - set(fields):
        fail("api_arguments_invalid", "등록한 API 입력 항목을 확인해 주세요.")
    settings = operation.get("request_settings", {})
    headers = _OutboundHeaders(headers)
    used = {header_id(key) for key in headers if key.lower() != "accept"}

    def add_header(key, value):
        identity = header_id(key)
        if identity in used or not public_header(key, value):
            fail("api_header_forbidden", "일반 헤더의 중복, 인증값 또는 전송 제한을 확인하세요.")
        used.add(identity)
        headers["Accept" if identity == "accept" else key] = value

    for entry in settings.get("extra", []):
        add_header(entry["key"], entry["value"])
    path, query, body = target.path or "/", [], deepcopy(settings.get("body", {}))
    form = settings.get("form", [])
    form_inputs = {field["input"] for field in form if "input" in field}
    json_inputs = {link["input"] for part in [settings, *form] for link in part.get("bindings", [])}
    supplied = {
        field.get("wire_name", field["name"])
        for field in fields.values()
        if field["in"] == "query" and field["name"] in arguments
    }
    rendered = set()
    check_body(fields, arguments)
    original = arguments
    arguments = _wire_arguments(operation["inputs"], original)
    body_present = bool(operation.get("body_required")) or "body" in settings
    has_whole_body = any(field.get("whole_body") for field in fields.values())
    if has_whole_body and sum(field["in"] == "body" for field in fields.values()) != 1:
        fail("api_arguments_invalid", "전체 JSON 본문과 개별 본문 필드를 함께 보낼 수 없습니다.")
    for key, val in parse_qsl(target.query, keep_blank_values=True, max_num_fields=200):
        placeholder = re.fullmatch(r"\{([^{}]+)\}", val)
        if placeholder:
            mapped = next(
                (
                    field
                    for field in fields.values()
                    if field["in"] == "query"
                    and (
                        placeholder[1] in (field["name"], field.get("wire_name", field["name"]))
                        or key == field.get("wire_name", field["name"])
                    )
                ),
                None,
            )
            if not mapped:
                fail("api_arguments_invalid", "쿼리 변수 정의를 확인해 주세요.")
            rendered.add(mapped["name"])
            if mapped["name"] in arguments:
                values = arguments[mapped["name"]]
                query.extend((key, _wire(v)) for v in (values if isinstance(values, list) else [values]))
            continue
        if key not in supplied:
            query.append((key, val))
    for name, field in fields.items():
        if name not in arguments:
            if field.get("required"):
                fail("api_input_required", "필수 API 입력이 없습니다: " + name)
            continue
        val, place, wire = arguments[name], field["in"], field.get("wire_name", name)
        if not valid_input(field, original[name]):
            fail("api_input_type", "입력 형식과 선택값을 확인하세요 · " + field.get("label", name))
        if place == "path":
            if (
                "{" + wire + "}" not in path
                or _wire(val) in ("", ".", "..")
                or re.search(r"[/\\%?#\x00-\x1f]", _wire(val))
            ):
                fail("api_path_invalid", "주소 경로 입력을 확인해 주세요.")
            path = path.replace("{" + wire + "}", quote(_wire(val), safe=""))
        elif place == "query":
            if wire in rendered or name in rendered:
                continue
            query.extend((wire, _wire(v)) for v in (val if isinstance(val, list) else [val]))
        elif place == "header":
            add_header(wire, _wire(val))
        elif place == "body" and method in WRITE_METHODS:
            if name in form_inputs or name in json_inputs or name == settings.get("text_input"):
                if isinstance(val, str):
                    body_text(val, 4096 if name in form_inputs else 64000)
                continue
            body_present = True
            if field.get("whole_body"):
                body = val
                continue
            node = body
            segments = field.get("body_path") or wire.split(".")
            for key in segments[:-1]:
                node = node.setdefault(key, {})
                if not isinstance(node, dict):
                    fail("api_arguments_invalid", "요청 본문 필드 경로가 겹칩니다.")
            if segments[-1] in node:
                fail("api_arguments_invalid", "요청 본문 필드 경로가 겹칩니다.")
            node[segments[-1]] = deepcopy(val)
        else:
            fail("api_input_location_unsupported", "이 방식에서는 해당 입력 위치를 전송할 수 없습니다.")
    if "{" in path or "}" in path:
        fail("api_input_required", "주소 경로 입력을 확인해 주세요.")
    path = quote(path, safe="/%:@!$&'()*+,;=-._~")
    if query:
        path += "?" + urlencode(query)
    data = None
    kind = settings.get("body_type")
    if kind == "text":
        text = arguments[settings["text_input"]] if "text_input" in settings else settings["text"]
        data = text.encode()
        headers["Content-Type"] = settings["content_type"]
    elif kind == "urlencoded":
        data = urlencode([(k, v) for k, v, _ in attachments.form_values(settings, arguments)]).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif kind == "multipart":
        # Multipart without any file. For actual files invoke_analysis verifies
        # the sender, destination and attachment count before building parts.
        headers["Content-Type"], data = attachments.multipart(operation, arguments, [])
    elif "json" in settings:
        data = render_json(settings, arguments, 64000).encode()
        headers["Content-Type"] = "application/json"
    elif body_present:
        data = json.dumps(body, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
        headers["Content-Type"] = "application/json"
    if len(path) > 16384 or data and len(data) > LIMIT:
        fail("api_input_too_large", "요청 크기를 줄여 주세요.")
    if settings and (contains_secret(path) or data and contains_secret(data.decode())):
        fail("api_input_invalid", "인증 정보는 토큰 등록에서 설정하세요.")
    return origin, method, path, headers, data, secrets


def _exchange(
    origin,
    method,
    path,
    headers,
    body,
    *,
    timeout=None,
    response_limit=RESPONSE_WIRE_LIMIT,
    response_headers=None,
):
    timeout = TIMEOUT if timeout is None else timeout
    deadline = time.monotonic() + timeout
    scheme, host, port = origin
    conn = (
        http.client.HTTPSConnection(host, port, context=ssl.create_default_context(), timeout=timeout)
        if scheme == "https"
        else http.client.HTTPConnection(host, port, timeout=timeout)
    )
    try:
        conn.request(method, path, body=body, headers=headers)
        response = conn.getresponse()
        if 300 <= response.status < 400:
            fail("api_redirect_refused", "서비스가 다른 주소로 이동을 요청했습니다. 등록된 주소를 확인해 주세요.")
        if not 200 <= response.status < 300:
            response_limit = min(response_limit, LIMIT)
        elif response_headers is not None:
            # Never copy authentication or cookie headers to the registration response.
            for key in ("content-type", "content-disposition"):
                value = response.getheader(key)
                if isinstance(value, str) and len(value) <= 2048:
                    response_headers[key] = value
        size = None
        length = response.getheader("Content-Length")
        # HEAD advertises the size of a GET but returns no body. Always bound actual reads too.
        if method != "HEAD" and response.status != 204 and length is not None:
            try:
                size = int(length)
            except ValueError:
                size = -1
            if size < 0:
                fail("api_response_invalid", "응답 크기 정보를 확인해 주세요.")
            if size > response_limit:
                fail("api_response_too_large", "응답 크기가 허용 범위를 초과했습니다.")
        raw = bytearray()
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                fail("api_io_unknown", "서비스 응답 제한 시간을 초과했습니다.")
            if conn.sock:
                conn.sock.settimeout(remaining)
            chunk = response.read1(min(64 * 1024, response_limit + 1 - len(raw)))
            if not chunk:
                break
            raw.extend(chunk)
            if len(raw) > response_limit:
                fail("api_response_too_large", "응답 크기가 허용 범위를 초과했습니다.")
        if size is not None and len(raw) != size:
            fail("api_io_unknown", "응답 본문 크기가 예상과 다릅니다. 서비스 처리 결과를 확인해 주세요.")
        return response.status, bytes(raw)
    except TimeoutError as error:
        raise WorkflowError(
            "api_io_unknown", "응답 대기 시간이 지났습니다. 서버 처리 결과를 확인한 뒤 대기 시간을 조정하세요."
        ) from error
    except (OSError, http.client.HTTPException) as error:
        raise WorkflowError("api_io_unknown", "서비스 응답을 확인하지 못했습니다.") from error
    finally:
        conn.close()


def _configured_target(service_id, address, actor, operation=None):
    """An explicit service identity always takes precedence, including an unusable one."""
    registry = _registry()
    if not isinstance(address, str) or not address:
        fail("api_address_invalid", "서비스 주소를 확인해 주세요.")
    if (
        isinstance(service_id, str)
        and credentials.SERVICE.fullmatch(service_id)
        and not isinstance(registry.get(service_id), credentials.Route)
    ):
        # Removing an operator grant (including a DB-only restore) cannot switch identities.
        fail("api_target_forbidden", "이 API 요청의 운영 PC 허용이 없거나 취소되었습니다.")
    if service_id in registry:
        config = _service(registry[service_id], actor)
        base = config["base_url"]
        if address.startswith("/") and not address.startswith("//"):
            address = base.rstrip("/") + address
        if not _allowed(address, base):
            fail("api_target_forbidden", "이 서비스의 허용 주소와 등록 주소가 다릅니다.")
    else:
        if operation and operation.get("request_settings"):
            fail("api_target_forbidden", "운영 PC에서 이 도구의 API 요청을 허용하세요.")
        # Relative URLs lack an origin; resolving against every credential set would guess an identity.
        if address.startswith("/"):
            fail("api_target_forbidden", "상대 경로에는 해당 서비스의 허용 주소가 필요합니다.")
        matches = [
            config
            for config in registry.values()
            if not isinstance(config, credentials.Route)
            and config.get("base_url")
            and _allowed(address, config["base_url"])
        ]
        if len(matches) != 1:
            fail("api_target_forbidden", "등록 주소와 일치하는 서버 허용 서비스를 하나 지정해 주세요.")
        config = _service(matches[0], actor)
    # An inferred service match or a document fetch must never opt into sending
    # credentials in clear text. Only the explicitly selected service can do so.
    method = operation.get("method") if operation and service_id in registry else None
    headers, _ = _headers(config, actor, _parts(address, allow_query=True)[0], method)
    if operation:
        _check_auth(operation, headers)
    return config, address


async def fetch_spec(url, service_id=None, actor=None):
    config, address = _configured_target(service_id, url, actor)
    target, origin = _parts(address)
    headers, _ = _headers(config, actor, target)
    status, data = await asyncio.to_thread(
        _exchange, origin, "GET", quote(target.path or "/", safe="/%:@-._~"), headers, None, response_limit=LIMIT
    )
    if not 200 <= status < 300:
        fail("api_spec_fetch_failed", "서비스에서 명세를 읽지 못했습니다.")
    try:
        return data.decode("utf-8-sig")
    except UnicodeError:
        fail("api_spec_encoding_invalid", "UTF-8 명세를 사용해 주세요.")


def is_read(operation):
    # The catalog stores intent. Authorization is repeated against the live
    # registry immediately before every real read, including pinned versions.
    return operation["method"] in READ_METHODS or (
        operation["method"] == "POST" and operation.get("read_only_post") is True
    )


def authorize_service(operation, actor, *, file_trial=False):
    upload = attachments.analysis(operation)
    direct_upload = upload and bool(operation.get("request_settings"))
    if file_trial:
        if _value(actor, "role") != "admin":
            fail("admin_required", "관리자만 파일 전송을 시험할 수 있습니다.")
        if not direct_upload:
            fail("file_invalid", "파일을 보내는 HTTP 도구의 POST 요청을 확인하세요.")
    if training.local_operation(operation):
        # Catalog ACLs and pinned versions have already been checked. Local
        # providers never consult external credentials or a host registry.
        return {}
    config, target = _configured_target(operation["service_id"], operation["url"], actor, operation)
    if isinstance(config, credentials.Route):
        # _configured_target has matched the actor, exact method, origin and
        # fixed path. A normal POST permission cannot authorize file delivery.
        if config.read != (is_read(operation) or upload):
            fail("post_read_forbidden", "등록한 조회·변경 구분이 운영자가 허용한 방식과 다릅니다.")
        if upload and not (direct_upload and (file_trial or config.file_read)):
            fail("file_service_unconfigured", "도구 등록에서 파일을 첨부해 먼저 시험 호출하세요.")
        return config
    if operation.get("read_only_post"):
        paths = config.get("post_read_paths")
        if (
            operation["method"] != "POST"
            or operation["service_id"] not in _registry()
            or not isinstance(paths, list)
            or not any(
                isinstance(path, str)
                and re.fullmatch(r"/[A-Za-z0-9_.~/\-]+", path)
                and target == config["base_url"].rstrip("/") + path
                for path in paths
            )
        ):
            fail("post_read_forbidden", "운영자가 이 서비스의 조회용 POST 경로를 허용해야 합니다.")
    if upload:
        # A name, API editor permission or a generic POST grant cannot turn a
        # change endpoint into a file reader. Operators explicitly list reads.
        paths = config.get("file_read_paths")
        # _configured_target already pins the origin and base path. Match
        # only its exact approved suffix, independently of query arguments.
        endpoint = urlsplit(target).path or "/"
        base = urlsplit(config["base_url"]).path.rstrip("/")
        if (
            not isinstance(paths, list)
            or not any(
                isinstance(path, str) and path.startswith("/") and endpoint == base + path for path in paths
            )
            or operation["service_id"] not in _registry()
        ):
            fail("file_service_unconfigured", "운영자가 조회 전용 파일 전송 경로를 허용해야 합니다.")
    return config


def prepare_request(operation, arguments, actor):
    return _target(operation, arguments, authorize_service(operation, actor), actor)


async def invoke_analysis(
    operation, arguments, actor, files, outputs, *, trial=False, inspection=None, capture=None
):
    # The editor only uses a pinned tool with a pre-existing file grant.
    probe = trial or inspection is not None
    if not attachments.analysis(operation) or not files or len(files) > 3:
        fail("file_invalid", "전송할 파일과 API를 확인하세요.")
    settings = operation.get("request_settings", {})
    binary = settings.get("body_type") == "binary"
    parts = settings.get("file_parts")
    # A saved multipart tool without fixed parts repeats one name in both
    # card and workflow runs. Registration and binary payloads still use one file.
    expected = len(parts) if parts else (1 if trial or binary else None)
    if expected and len(files) != expected:
        fail("file_invalid", f"등록된 순서대로 파일 {expected}개를 첨부하세요.")
    config = authorize_service(operation, actor, file_trial=trial)
    part = attachments.file_field(operation)
    # Only a run has a file reference. A one-use probe gets the actual file
    # separately and never accepts an attachment id in the input arguments.
    if not isinstance(arguments, dict) or (part["name"] in arguments) == probe:
        fail("api_arguments_invalid", "파일 첨부와 API 입력 항목을 확인하세요.")
    other = [f for f in operation["inputs"] if f["in"] != "file"]
    values = {k: v for k, v in arguments.items() if k != part["name"]}
    origin, method, path, headers, data, secrets = _target({**operation, "inputs": other}, values, config, actor)
    if binary:
        headers["Content-Type"] = parts[0]["content_type"] if parts else "application/octet-stream"
        body = files[0][1]
    elif settings.get("json_files"):
        # Ordinary input limits and secret checks apply to the rendered template.
        # Insert only confirmed originals into the wire copy after those checks.
        body = await asyncio.to_thread(attachments.json_body, data, settings["json_files"], files, parts)
    else:
        headers["Content-Type"], body = attachments.multipart(
            operation, _wire_arguments(other, values), files, json_body=data if settings else None
        )
    if inspection is not None:
        _inspect_request(inspection, operation, path, headers, data, secrets, values)
        view = inspection["request"]
        view["files"] = [
            {
                "key": parts[i]["name"] if parts else part["wire_name"],
                "name": _safe_output(name, secrets) if not contains_secret(name) else "[가림]",
                "size": len(raw),
            }
            for i, (name, raw) in enumerate(files)
        ]
        if settings.get("json_files"):
            view["json_files"] = settings["json_files"]
        elif data and settings.get("json_part"):
            view["json_part"] = operation["request_settings"]["json_part"]
        elif "body" in view:
            # Older readers use individual form fields, not a JSON part.
            view["form"] = view.pop("body")
    return await _send(
        operation,
        outputs,
        (origin, method, path, headers, body, secrets),
        {},
        discover=trial,
        trial=probe,
        inspection=inspection,
        capture=capture,
    )


def _trial_error(raw, secrets):
    """Select a short public-facing explanation only for one-use administrator trials."""
    if not raw or len(raw) > 16384:
        return None
    try:
        payload = json.loads(raw.decode("utf-8-sig"))
    except (ValueError, RecursionError):
        return None
    if not isinstance(payload, dict):
        return None

    error = payload.get("error")
    source = error if isinstance(error, dict) else payload
    code = source.get("code", payload.get("code", ""))
    message = source.get("message") or source.get("detail") or error
    if not isinstance(message, str) or not 1 <= len(message) <= 240 or not message.strip():
        return None
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{0,48}", code):
        code = ""

    # Don't let reflected credentials, markup, URLs, logs or encoded data reach the browser.
    text = f"{code} {message}"
    if (
        not text.isprintable()
        or contains_secret(text)
        or _safe_output(text, secrets) != text
        or SECRET_NAME.search(text)
        or re.search(
            r"[<>{}\\@]|://|%[0-9a-f]{2}|(?:\d{1,3}\.){3}\d{1,3}|[a-z0-9_+/=-]{48,}"
            r"|traceback|stacktrace|stack trace|\bbearer\b|비밀번호|인증키|토큰",
            text,
            re.I,
        )
    ):
        return None
    return {"code": code, "message": message.strip()}


def _inspect_json(inspection, key, payload, secrets):
    """A bounded, display-only copy, independent of selected columns and workflow evidence."""

    def mask(value):
        if isinstance(value, dict):
            return {
                k: mask(v)
                for k, v in value.items()
                if not contains_secret(k) and k not in ("__proto__", "constructor", "prototype")
            }
        if isinstance(value, list):
            return [mask(v) for v in value]
        if isinstance(value, str) and contains_secret(value):
            return "[가림]"
        return value

    def mask_columns(safe):
        if isinstance(safe, list):
            for item in safe:
                mask_columns(item)
            return
        if not isinstance(safe, dict):
            return
        for item in safe.values():
            mask_columns(item)
        if isinstance(safe.get("columns"), list) and isinstance(safe.get("rows"), list):
            # Tabular JSON may encode a sensitive property name in the column array.
            private = {
                i
                for i, name in enumerate(safe["columns"])
                if isinstance(name, str) and (SECRET_NAME.search(name) or "[가림]" in name)
            }
            if private:
                for row in safe["rows"]:
                    if isinstance(row, list):
                        for i in private:
                            if i < len(row):
                                row[i] = "[가림]"

    try:
        safe = mask(_safe_output(payload, secrets, reserve=_output_budget(LIMIT)))
        mask_columns(safe)
        if len(json.dumps(safe, ensure_ascii=False, allow_nan=False).encode()) <= LIMIT:
            inspection[key] = safe
            if safe != payload:
                inspection["notice"] = "인증 정보 등 민감한 항목은 가렸습니다."
            return
    except (WorkflowError, UnicodeError, ValueError, RecursionError):
        pass
    inspection["notice"] = "크기 또는 구조 제한으로 원본 JSON을 표시할 수 없습니다."


def _inspect_request(inspection, operation, path, headers, data, secrets, arguments):
    # Only show declared public headers. A deployment can supply a credential
    # under an arbitrary header name, including one that sounds harmless.
    public = {"content-type", "accept", "accept-encoding"}
    public.update(f.get("wire_name", f["name"]).lower() for f in operation["inputs"] if f["in"] == "header")
    public.update(f["key"].lower() for f in operation.get("request_settings", {}).get("extra", ()))
    address = urlsplit(operation["url"])
    url = (f"{address.scheme}://{address.netloc}" if address.netloc else "") + path
    view = {
        "method": operation["method"],
        "url": _safe_output(url, secrets) if not contains_secret(url) else "[가림]",
        "headers": {
            k: (
                v
                if k.lower() in public
                and not SECRET_NAME.search(k)
                and not contains_secret(v)
                and _safe_output(v, secrets) == v
                else "••••••"
            )
            for k, v in headers.items()
        },
    }
    settings = operation.get("request_settings", {})
    if settings.get("form"):
        arguments = _wire_arguments(operation["inputs"], arguments)
        rows = [
            {"key": k, "value": json.loads(v), "part": True} if part else {"key": k, "value": v}
            for k, v, part in attachments.form_values(settings, arguments)
        ]
        _inspect_json(view, "form", rows, secrets)
    if settings.get("body_type") == "text":
        _inspect_json(view, "body", data.decode(), secrets)
    elif data and not settings.get("body_type"):
        _inspect_json(view, "body", json.loads(data), secrets)
    inspection["request"] = view


async def invoke_http(
    operation,
    arguments,
    actor,
    *,
    outputs=None,
    preview=False,
    correlation_id=None,
    discover=False,
    trial=False,
    inspection=None,
    capture=None,
):
    if inspection is not None and (not trial or not is_read(operation) or preview):
        fail("api_discovery_read_only", "편집 중에는 조회 전용 API만 호출할 수 있습니다.")
    if attachments.file_field(operation):
        fail("file_confirmation_required", "작업에 원본 파일을 첨부하고 전송 대상을 확인하세요.")
    if discover and not (operation["method"] == "GET" or operation.get("read_only_post")):
        fail("api_discovery_read_only", "응답 항목 찾기는 GET과 허용된 조회용 POST에서 가능합니다.")
    if training.practice(operation):
        fields = {item["name"]: item for item in operation["inputs"]}
        if not isinstance(arguments, dict) or set(arguments) - fields.keys():
            fail("api_arguments_invalid", "등록한 API 입력 항목을 확인해 주세요.")
        check_body(fields, arguments)
        for name, item in fields.items():
            if name not in arguments and item["required"]:
                fail("api_input_required", "필수 API 입력이 없습니다: " + name)
            if name in arguments and not valid_input(item, arguments[name]):
                fail("api_input_type", "입력 형식과 선택값을 확인하세요 · " + item["label"])
        payload = training.practice_response(operation, arguments)
        if inspection is not None:
            inspection.update(builtin=True, http_status=200)
            _inspect_json(inspection, "response", payload, ())
        return _project_response(
            operation,
            outputs,
            operation["method"],
            200,
            json.dumps(payload, ensure_ascii=False).encode(),
            (),
            {},
            discover=discover,
        )
    if training.provider_for(operation):
        if not preview:
            try:
                payload = training.read(operation, arguments)
            except training.InspectionUnavailable as exc:
                if inspection is not None:
                    inspection.update(builtin=True, http_status=exc.status_code)
                return _project_response(operation, outputs, "GET", exc.status_code, b"", (), {})
            if inspection is not None:
                inspection.update(builtin=True, http_status=200)
                _inspect_json(inspection, "response", payload, ())
            return _project_response(operation, outputs, "GET", 200, _wire(payload).encode(), (), {})
        method = "GET"
    else:
        origin, method, path, headers, data, secrets = prepare_request(operation, arguments, actor)
    if preview:
        return {
            "preview": True,
            "method": method,
            "path": urlsplit(operation["url"]).path,
            "argument_names": list(arguments),
            "status": "preview",
            "items": [],
            "count": 0,
        }
    observation = {}
    if correlation_id and not is_read(operation):
        observation = authorize_service(operation, actor).get("observations", {}).get(operation["id"], {})
        header = observation.get("correlation_header")
        if header:
            if (
                not HEADER_NAME.fullmatch(header)
                or SECRET_NAME.search(header)
                or header_id(header) in TRANSPORT_HEADERS | {key.lower() for key in headers}
            ):
                fail("api_service_config_invalid", "서비스 추적 헤더 설정을 확인해 주세요.")
            headers[header] = correlation_id
    if inspection is not None:
        _inspect_request(inspection, operation, path, headers, data, secrets, arguments)
    return await _send(
        operation,
        outputs,
        (origin, method, path, headers, data, secrets),
        observation,
        discover=discover,
        trial=trial,
        inspection=inspection,
        capture=capture,
    )


async def _send(operation, outputs, request, observation, *, discover, trial, inspection=None, capture=None):
    """Both JSON and multipart requests share transport limits and response redaction."""
    origin, method, path, headers, data, secrets = request
    options = operation.get("request_settings", {})
    timeout = options.get("timeout")
    if "timeout" in options and not valid_timeout(timeout):
        fail("api_timeout_invalid", TIMEOUT_MESSAGE)
    inspect_files = operation.get("response_files") or (
        discover and inspection is not None and operation.get("http101")
    )
    transport = {"timeout": timeout} if timeout else {}
    if inspect_files:
        transport["response_headers"] = {}
    started = time.monotonic()
    status, raw = await asyncio.to_thread(_exchange, origin, method, path, headers, data, **transport)
    if inspection is not None:
        inspection.update(http_status=status, elapsed_ms=round((time.monotonic() - started) * 1000))
    args = (operation, outputs, method, status, raw, secrets, observation)
    if len(raw) > LIMIT or inspect_files:
        result = await asyncio.to_thread(
            _project_response,
            *args,
            discover=discover,
            inspection=inspection,
            response_headers=transport.get("response_headers"),
            capture=capture,
        )
    else:
        result = _project_response(*args, discover=discover, inspection=inspection)
    if trial and 400 <= status < 600:
        if status in (401, 403) and isinstance(headers, _OutboundHeaders):
            result["error"]["sent_auth_names"] = headers.auth_names
        detail = _trial_error(raw, secrets)
        if detail:
            result["error"]["provider"] = detail
            if inspection is not None:
                inspection.update(response=detail, notice="오류 응답에서 안전한 코드와 설명만 표시합니다.")
    return result


def _matrix_rows(parsed, secrets):
    """Interpret tabular JSON by column name on each call, even if column order changes."""
    columns = parsed.get("columns") if isinstance(parsed, dict) else None
    rows = parsed.get("rows") if isinstance(parsed, dict) else None
    if (
        not isinstance(columns, list)
        or not 1 <= len(columns) <= 256
        or not isinstance(rows, list)
        or any(
            not isinstance(k, str)
            or not re.fullmatch(r"[^.\[\]\s/\\]{1,180}", k)
            or k in {"__proto__", "constructor", "prototype"}
            or SECRET_NAME.search(k)
            or _safe_output(k, secrets) != k
            for k in columns
        )
        or len(set(columns)) != len(columns)
        or any(not isinstance(row, list) or len(row) != len(columns) for row in rows)
    ):
        fail("api_result_mapping_invalid", "응답의 열 이름, 중복 또는 행별 값 개수를 확인하세요.")
    if len(rows) > 500:
        fail("api_response_too_large", "조회 결과를 500건 이하로 좁혀 주세요.")
    if "rowCount" in parsed and (type(parsed["rowCount"]) is not int or parsed["rowCount"] != len(rows)):
        fail("api_incomplete", "응답 건수와 받은 행 수가 다릅니다. 조회 범위를 좁혀 주세요.")
    return [dict(zip(columns, row)) for row in rows]


def _file_envelope(value, wire_size, depth=0):
    """Only a single standard Base64 string earns the extra wire allowance."""
    if isinstance(value, str):
        # The decoded size cannot exceed MAX_UPLOAD, even with no final padding.
        return (
            wire_size - len(value) <= 8192
            and len(value) % 4 == 0
            and len(value) <= RESPONSE_LIMIT * 4 // 3
            and re.fullmatch(r"[A-Za-z0-9+/]+={0,2}", value) is not None
        )
    if depth >= 12 or not isinstance(value, (dict, list)):
        return False
    items = value.values() if isinstance(value, dict) else value
    return any(_file_envelope(item, wire_size, depth + 1) for item in items)


def _response_json(raw):
    if len(raw) > RESPONSE_WIRE_LIMIT:
        fail("api_response_too_large", "응답 크기가 허용 범위를 초과했습니다.")
    # Keep a densely packed array or object from multiplying the larger byte budget
    # into millions of Python objects. Ignore delimiters inside quoted strings.
    if len(raw) > LIMIT and sum(raw.count(mark) for mark in (b",", b"[", b"{")) > MAX_JSON_ITEMS:
        quoted = False
        count = 0
        for match in re.finditer(rb'\\.|"|[,\[{]', raw):
            if match[0] == b'"':
                quoted = not quoted
            elif not quoted:
                count += 1
                if count > MAX_JSON_ITEMS:
                    fail("api_response_too_large", "응답 항목 수가 허용 범위를 초과했습니다.")
    try:
        parsed = json.loads(raw)
    except (ValueError, RecursionError):
        fail("api_response_invalid", "서비스 응답을 JSON으로 읽을 수 없습니다.")
    if len(raw) > RESPONSE_LIMIT and not _file_envelope(parsed, len(raw)):
        fail("api_response_too_large", "API 응답은 30 MB까지 받을 수 있습니다.")
    return parsed


def _preview_fields(value, limit, depth=0):
    """Omit oversized string fields only from the transient registration/inspection copy."""
    if depth > 12 or isinstance(value, list) and len(value) > 500:
        return value  # _safe_output enforces the depth limit and redaction.
    if isinstance(value, dict):
        return {
            key: _preview_fields(item, limit, depth + 1)
            for key, item in value.items()
            if not (isinstance(item, str) and len(item) > limit)
        }
    if isinstance(value, list):
        return [_preview_fields(item, limit, depth + 1) for item in value]
    return value


def _read_response(raw, headers, rules, secrets, detect, capture=None):
    """Keep the original file separate from public JSON and the workflow projection."""
    if headers is None:
        return _response_json(raw), []
    parsed = None
    if not response_files.is_file_response(headers, rules):
        try:
            parsed = _response_json(raw)
        except WorkflowError as error:
            if error.code != "api_response_invalid":
                raise
            # The upstream may omit its MIME type. Require actual evidence of a file.
            _, files = response_files.inspect_files(
                None, raw, headers, rules, secrets, detect=detect, capture=capture
            )
            if not files:
                raise
            return None, files
        if parsed is None:
            return None, []
    preview, files = response_files.inspect_files(
        parsed, raw, headers, rules, secrets, detect=detect, capture=capture
    )
    if parsed is None and not files:
        fail("api_response_invalid", "응답 파일의 형식과 내용을 확인하세요.")
    return preview, files


def _project_response(
    operation,
    outputs,
    method,
    status,
    raw,
    secrets,
    observation,
    *,
    discover=False,
    inspection=None,
    response_headers=None,
    capture=None,
):
    result = {"source": "api", "http_status": status, "count": 0, "items": [], "completeness": "unknown"}
    if not 200 <= status < 300:
        # A permitted file analysis uses multipart POST for a read. Transport
        # failures never reach this point and still have an unknown outcome.
        read_only = is_read(operation) or attachments.analysis(operation)
        return {
            **result,
            "status": "failed" if read_only or 400 <= status < 500 else "unknown",
            "error": {"code": "api_http_error"},
        }
    fields = operation.get("fields", [])
    chosen = {field["path"] for field in fields} if outputs is None else set(outputs)
    result["field_labels"] = {
        field["path"]: field.get("label", field["path"]) for field in fields if field["path"] in chosen
    }
    if chosen - {field["path"] for field in fields}:
        fail("api_result_mapping_invalid", "연결한 결과 필드를 확인해 주세요.")
    if status == 204 or method == "HEAD" or not raw and not chosen:
        if capture:
            rules = operation.get("response_files", [])
            if any(rules[int(key.split("/")[1])].get("required") is not False for key in capture):
                fail("api_result_mapping_invalid", "선택한 응답 파일이 없습니다.")
            capture.clear()
        return {**result, "status": "succeeded", "completeness": "empty"}
    rules = operation.get("response_files", [])
    parsed, files = _read_response(
        raw, response_headers, rules, secrets, detect=discover and inspection is not None, capture=capture
    )
    if capture and not all(capture.values()):
        fail("api_result_mapping_invalid", "선택한 응답 파일을 모두 받지 못했습니다.")
    if files:
        # Only the admin's one-use registration probe can return original bytes.
        # They never enter observed, a command receipt, or a workflow result.
        if discover and inspection is not None:
            inspection["files"] = files
        if parsed is None:
            if chosen:
                fail("api_result_mapping_invalid", "파일 응답에 연결한 JSON 결과가 없습니다.")
            return {**result, "status": "succeeded", "completeness": "complete"}
    preview = parsed
    preview_limit = DISCOVERY_LIMIT if discover else LIMIT
    if len(raw) > preview_limit and (discover or inspection is not None):
        preview = _preview_fields(parsed, preview_limit)
    if inspection is not None:
        _inspect_json(inspection, "response", preview, secrets)
        if preview != parsed:
            note = "큰 문자열은 미리보기에서 생략했습니다."
            inspection["notice"] = (inspection.get("notice", "") + " " + note).strip()
    partial = isinstance(parsed, dict) and any(
        parsed.get(key) is True for key in ("has_more", "partial", "truncated")
    )
    settings = operation.get("request_settings", {})
    if settings.get("matrix") or (
        discover
        and settings
        and isinstance(parsed, dict)
        and isinstance(parsed.get("columns"), list)
        and isinstance(parsed.get("rows"), list)
        and (not parsed["rows"] or any(isinstance(row, list) for row in parsed["rows"]))
    ):
        table = _matrix_rows(parsed, secrets)
        if not discover:
            parsed = table
    if discover:
        # A bounded, transient answer for the administrator choosing columns.
        # The caller never puts the response in a saved example or receipt.
        if partial:
            fail("api_incomplete", "일부만 받은 응답입니다. 조회 범위를 좁혀 주세요.")
        if inspection is not None and "response" not in inspection:
            fail("api_response_too_large", "시험 응답의 크기와 구조를 확인하세요.")
        observed = (
            inspection["response"]
            if inspection is not None
            else _safe_output(preview, secrets, reserve=_output_budget(DISCOVERY_LIMIT))
        )
        if len(_wire(observed).encode()) > DISCOVERY_LIMIT:
            fail("api_response_too_large", "항목을 찾을 수 있도록 조회 범위를 96 KB 이내로 좁혀 주세요.")
        return {**result, "observed": observed, "status": "succeeded", "completeness": "complete"}
    if observation.get("job_number_field"):
        number = _path(parsed, observation["job_number_field"])
        if type(number) not in (str, int) or not str(number) or len(str(number)) > 256:
            fail("api_observation_id_required", "서비스 추적 번호를 확인할 수 없습니다.")
        result["job_number"] = _safe_output(str(number), secrets)
    rows = _project_rows(parsed, operation.get("result_path", ""))
    if len(rows) > 500:
        fail("api_response_too_large", "결과 항목 수가 허용 범위를 초과했습니다.")
    items = []
    reserve = _output_budget(RESULT_LIMIT)
    for i, (row, lineage) in enumerate(rows):
        projected = {}
        for field in fields:
            key = field["path"]
            if key not in chosen:
                continue
            if SECRET_NAME.search(key):
                fail("api_result_mapping_invalid", "인증 정보는 결과로 표시할 수 없습니다.")
            val = _transfer_text(field, _field_in_row(row, lineage, field), receive=True)
            allow_empty = field.get("nullable") or field.get("required") is False
            if not (val is None and allow_empty) and not _matches(val, field.get("type", "any")):
                fail("api_result_mapping_invalid", "실제 응답이 연결한 결과 자료형과 다릅니다.")
            projected[key] = _safe_output(val, secrets, reserve=reserve)
        items.append(
            {
                "id": "row-" + str(i + 1),
                "row": projected,
                "title": str(next(iter(projected.values()), "결과 " + str(i + 1)))[:250],
            }
        )
    projection = {
        **result,
        "status": "partial" if partial else "succeeded",
        "completeness": "partial" if partial else "complete" if items else "empty",
        "count": len(items),
        "items": items,
    }
    if len(_wire(projection).encode()) > RESULT_LIMIT:
        fail("api_response_too_large", "표시할 결과 크기가 허용 범위를 초과했습니다.")
    return projection


def observation_config(operation, actor):
    config = authorize_service(operation, actor)
    observations = config.get("observations", {})
    contract = observations.get(operation["id"]) if isinstance(observations, dict) else None
    if not isinstance(contract, dict):
        fail("api_status_unconfigured", "서비스의 상태·효과 조회 계약을 설정해 주세요.")
    return contract


async def observe_http(operation, actor, request, *, effect=False):
    """Read a service's explicitly configured status/effect contract for this request."""
    contract = observation_config(operation, actor)
    spec = contract.get("effect" if effect else "status")
    if (
        not isinstance(spec, dict)
        or not isinstance(spec.get("url"), str)
        or not isinstance(spec.get("field"), str)
        or not spec["field"]
    ):
        fail("api_status_unconfigured", "서비스의 조회 주소와 응답 필드를 설정해 주세요.")
    source = spec.get("identifier", "job_number")
    if source not in ("job_number", "correlation_id") or "{id}" not in spec["url"] or not request.get(source):
        fail("api_observation_id_required", "이 요청의 서비스 추적 번호를 확인해 주세요.")
    if source == "correlation_id" and not contract.get("correlation_header"):
        fail("api_status_unconfigured", "서비스에서 인식하는 추적 번호 계약이 필요합니다.")
    if effect and (
        not isinstance(spec.get("criterion"), dict)
        or not spec["criterion"]
        or spec["criterion"] != request.get("effect_criterion")
    ):
        fail("api_effect_criterion_mismatch", "이 작업의 효과 확인 조건과 서비스 조회 조건이 다릅니다.")
    probe = {
        **operation,
        "method": "GET",
        "url": spec["url"],
        "inputs": [{"name": "id", "in": "path", "required": True, "type": "string"}],
        "result_path": "",
        "fields": [{"path": spec["field"], "type": "any", "label": spec["field"]}],
    }
    response = await invoke_http(probe, {"id": str(request[source])}, actor)
    if response["status"] != "succeeded" or response["count"] != 1:
        fail("api_observation_unknown", "이 요청의 서비스 조회 응답을 확인하지 못했습니다.")
    actual = response["items"][0]["row"][spec["field"]]
    if effect:
        if "equals" not in spec:
            fail("api_status_unconfigured", "효과 확인 기준 값을 설정해 주세요.")
        return {
            "satisfied": type(actual) is type(spec["equals"]) and actual == spec["equals"],
            "evidence": [{"field": spec["field"], "observed": actual, "http_status": response["http_status"]}],
        }
    state = spec.get("states", {}).get(str(actual)) if isinstance(spec.get("states"), dict) else None
    if state not in ("accepted", "running", "reported_complete", "rejected", "failed", "unknown"):
        return {"state": "unknown", "reason": "api_observation_unknown"}
    return {"state": state}
