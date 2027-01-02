"""Workspace service directory and versioned API contracts in workflow SQLite."""

import json
import os
import re
import sqlite3
from datetime import date
from urllib.parse import parse_qsl, urlsplit
from uuid import uuid4

from .. import credentials, training, workbooks
from . import api_http, attachments, response_files
from .api_constraints import TYPES, constraints
from .api_openapi import SENSITIVE, VERBS, _unique, http_url, invalid, parse_document, string, validate_json
from .authoring import WorkflowError
from .operations import dump

CORE = (
    "name",
    "purpose",
    "service_id",
    "method",
    "url",
    "inputs",
    "result_path",
    "unit",
    "fields",
    "example",
    "state",
    "group_ids",
    "fileMode99",
    "http101",
    "read_only_post",
    "auth_requirements",
    "body_required",
    "request_settings",
    "response_files",
    "omitted_inputs",
)
ORIGIN = (
    "source_url",
    "source_name",
    "source_version",
    "operation_key",
    "source_path",
    "provider_name",
    "provider_purpose",
)
RESERVED_HEADERS = {
    "host",
    "content-length",
    "connection",
    "transfer-encoding",
    "proxy-authorization",
    "accept-encoding",
    "set-cookie",
}
WIRE_NAME = re.compile(r"^[^\s{}?&#=/\\\x00-\x1f]{1,120}$")
PART_NAME = re.compile(r"(?=.{1,80}$)[A-Za-z_][A-Za-z0-9_.-]*(?:\[\])?")
MEDIA_TYPE = re.compile(r"[A-Za-z0-9][A-Za-z0-9.+_-]*/[A-Za-z0-9][A-Za-z0-9.+_-]*")
SEGMENT = r"[^\s.\[\]/\\\x00-\x1f]+(?:\[\])?"
FIELD_PATH = re.compile(rf"^{SEGMENT}(?:\.{SEGMENT})*$")


def list_of(value_, maximum=256):
    if not isinstance(value_, list) or len(value_) > maximum:
        invalid("목록 항목과 크기를 확인하세요.")
    return value_


def path(value_, empty=False):
    raw = string(value_, 256, required=not empty)
    if raw and (not FIELD_PATH.fullmatch(raw) or raw.count("[]") > 6):
        invalid("필드 경로는 점으로 구분한 속성 이름으로 입력하세요.")
    return raw


def _text_encoding(field, kind):
    if "base64" not in field:
        return {}
    if (
        type(field["base64"]) is not bool
        or field["base64"]
        and (kind not in ("string", "array") or field.get("in") in ("file", "path"))
    ):
        invalid("문자 또는 문자 배열에만 Base64를 지정하세요. 파일은 파일 항목에서 설정하세요.")
    return {"base64": True} if field["base64"] else {}


def _omitted_inputs(raw):
    """Editor hints for omitted and fixed rows. Never accept trial values or change the HTTP contract."""
    rows = []
    seen = set()
    flags = {"array", "required", "fixed"}
    allowed = {"location", "key", "label", "type", "position", *flags}
    for row in list_of(raw):
        if (
            not isinstance(row, dict)
            or row.keys() - allowed
            or row.get("location") not in ("query", "form", "json")
            or row.get("type") not in ("string", "integer", "number", "boolean")
            or any(type(row[k]) is not bool for k in row.keys() & flags)
            or ("position" in row and (type(row["position"]) is not int or not 0 <= row["position"] <= 1000))
            or row.get("required")
            and not row.get("fixed")
        ):
            invalid("작업 입력에서 제외한 항목의 형식과 사용 방식을 확인하세요.")
        key = string(row.get("key"), 120, required=True)
        label = string(row.get("label"), 180, required=True)
        identity = row["location"], key
        if (
            not WIRE_NAME.fullmatch(key)
            or key in ("__proto__", "prototype", "constructor")
            or SENSITIVE.search(key)
            or api_http.SECRET_NAME.search(key)
            or api_http.contains_secret(label, assignments=True)
            or not label.isprintable()
            or identity in seen
        ):
            invalid("작업 입력에서 제외한 항목의 이름과 중복 여부를 확인하세요.")
        seen.add(identity)
        rows.append(dict(row, key=key, label=label))
    return rows


def _input_details(item, kind):
    """Only store a field's contract. Never copy example or trial arguments into defaults."""
    extra = _text_encoding(item, kind)
    if item.get("constraints"):
        extra["constraints"] = constraints(item["constraints"], kind)
    if item.get("required_with_body"):
        if item.get("in") != "body" or item.get("required") or item.get("whole_body"):
            invalid("본문이 있을 때만 필수인 항목의 위치를 확인하세요.")
        extra["required_with_body"] = True
    if item.get("hint"):
        extra["hint"] = string(item["hint"], 1024)
    if item.get("format") == "date":
        if kind != "string":
            invalid("날짜는 문자 입력으로 등록하세요.")
        extra["format"] = "date"
    options = list_of(item.get("enum", []))
    if options:
        if (
            kind not in ("string", "integer", "number", "boolean")
            or any(
                not api_http.valid_input({"type": kind, **extra}, option)
                or isinstance(option, str)
                and (len(option) > 512 or not option.strip())
                for option in options
            )
            or len(set(options)) != len(options)
        ):
            invalid("선택값의 형식과 중복을 확인하세요.")
        extra["enum"] = options
    aliases = []
    for alias in list_of(item.get("aliases", [])):
        if (
            not isinstance(alias, dict)
            or not api_http._matches(alias.get("value"), kind)
            or alias["value"] not in options
            or any(a["value"] == alias["value"] for a in aliases)
        ):
            invalid("등록한 선택값마다 표시 이름을 하나씩 지정하세요.")
        aliases.append({"value": alias["value"], "text": string(alias.get("text"), 180, required=True)})
    if aliases:
        extra["aliases"] = aliases
    return extra


def _auth_requirements(requirements):
    options = []
    for option in list_of(requirements, 16):
        rules = []
        for item in list_of(option, 12):
            if not isinstance(item, dict) or set(item) != {"header", "scheme"}:
                invalid("인증 방식과 헤더 이름만 지정하세요. 인증값은 서비스 연결에서 관리합니다.")
            header = string(item["header"], 100, required=True)
            scheme = item["scheme"]
            if (
                not api_http.HEADER_NAME.fullmatch(header)
                or api_http.header_id(header) in api_http.TRANSPORT_HEADERS | {"accept"}
                or scheme not in ("basic", "bearer", "apiKey")
                or (scheme != "apiKey" and header.lower() != "authorization")
                or any(api_http.header_id(r["header"]) == api_http.header_id(header) for r in rules)
            ):
                invalid("연결 서비스의 인증 헤더 형식을 확인하세요.")
            rules.append({"header": header, "scheme": scheme})
        options.append(rules)
    return options


def _part_name(name):
    if (
        not isinstance(name, str)
        or not PART_NAME.fullmatch(name)
        or SENSITIVE.search(name)
        or api_http.SECRET_NAME.search(name)
        or name.lower() == "key"
    ):
        invalid("파일·폼 항목 이름을 확인하세요. 인증 정보는 연결에서 관리하세요.")
    return name


def _media_type(value, *, text=False):
    if not isinstance(value, str) or len(value) > 128 or not MEDIA_TYPE.fullmatch(value):
        invalid("전송 형식은 매개변수 없이 text/plain처럼 입력하세요.")
    kind = value.lower()
    if kind.startswith("multipart/"):
        invalid("파일과 폼은 묶기 전의 개별 전송 형식을 지정하세요.")
    if text and not (
        kind.startswith("text/")
        or kind in ("application/xml", "application/graphql", "application/yaml", "application/x-yaml")
        or kind.startswith("application/")
        and kind.endswith("+xml")
    ):
        invalid("문자 본문은 텍스트, XML, GraphQL 또는 YAML 형식을 사용하세요.")
    return kind


def _check_json(data, depth=0):
    if depth > 12:
        invalid("요청 본문이 너무 깊습니다.")
    if isinstance(data, list):
        for v in data:
            _check_json(v, depth + 1)
    elif isinstance(data, dict):
        for k, v in data.items():
            if (
                k in ("__proto__", "constructor", "prototype")
                or api_http.SECRET_NAME.search(k)
                or k.casefold() == "key"
            ):
                invalid("인증 정보와 예약된 항목 이름은 요청 본문에 저장할 수 없습니다.")
            _check_json(v, depth + 1)
    elif isinstance(data, str) and api_http.contains_secret(data, assignments=True):
        invalid("인증 정보는 본문에서 제거하고 토큰 등록에서 설정하세요.")


def _check_initial(field, source):
    """A declared starting value is a UI hint, never a request fallback."""
    value = field["initial"]
    kind = field.get("schema_type", field.get("nullable_type"))
    if (
        kind not in ("string", "boolean", "integer", "number")
        or kind != source["type"]
        or source.get("prior")
        or source.get("base64")
        or not api_http.valid_input(source, value)
        or (type(value) in (int, float) and abs(value) > 9007199254740991)
    ):
        invalid("작업 입력의 기본값과 자료형을 확인하세요.")
    if isinstance(value, str):
        if not value.strip() or len(value) > 4096 or re.search(r"[\0\ud800-\udfff]", value):
            invalid("작업 입력의 기본 문자열을 확인하세요.")
        _check_json(value)
    validate_json({k: value for k in field["path"] if isinstance(k, str)}, scrub=True)


def _json_template(raw, use_input, maximum):
    """Only declared null leaves can be filled. Never store a trial argument as a fallback."""
    text = api_http.body_text(raw["json"], maximum)
    try:
        value = json.loads(text, object_pairs_hook=_unique)
        # The surrounding JSON can be valid even when its inner text has an unpaired Unicode escape.
        dump(value).encode()
    except (ValueError, RecursionError):
        invalid("요청 JSON의 형식과 숫자, 문자를 확인하세요.")
    if not isinstance(value, (list, dict)) and not (value is None and raw.get("json_files")):
        invalid("요청 JSON은 객체 또는 배열로 입력하세요.")
    validate_json(value, maximum=6000, scrub=True)
    _check_json(value)
    # Only typed, connected inputs can carry an initial value from the specification.
    marked = set()
    initials = {}
    parent_keys = ("optional_parents", "nullable_parents")
    allowed = {"path", "required", "nullable_type", "schema_type", "initial", *parent_keys}
    for field in list_of(raw.get("json_fields", []), 6000):
        if (
            not isinstance(field, dict)
            or field.keys() - allowed
            or "path" not in field
            or type(field.get("required")) is not bool
            or ("nullable_type" in field and "schema_type" in field)
            or (
                "nullable_type" in field
                and field["nullable_type"] not in ("integer", "number", "boolean", "string")
            )
            or (
                "schema_type" in field
                and field["schema_type"] not in ("integer", "number", "boolean", "string", "null", "array")
            )
        ):
            invalid("JSON 항목의 위치, 필수 여부와 자료형을 확인하세요.")
        target = tuple(list_of(field["path"], 12))
        # A parent may be both optional and nullable. Each list names strict path prefixes.
        for name in parent_keys:
            previous = 0
            for depth in list_of(field.get(name, []), 11):
                if type(depth) is not int or not previous < depth < len(target):
                    invalid("JSON 항목의 상위 경로를 짧은 순서로 한 번씩 지정하세요.")
                previous = depth
        leaf = value
        for key in target:
            if isinstance(leaf, dict) and isinstance(key, str) and key in leaf:
                leaf = leaf[key]
            elif isinstance(leaf, list) and type(key) is int and 0 <= key < len(leaf):
                leaf = leaf[key]
            else:
                invalid("필수 여부를 표시할 JSON 항목의 위치를 확인하세요.")
        if isinstance(leaf, (dict, list)) or target in marked:
            invalid("JSON의 개별 값마다 필수 여부를 한 번만 지정하세요.")
        marked.add(target)
        if "initial" in field:
            initials[target] = field
    available = set(api_http.json_slots(value))

    def reserve_slot(link):
        target = list_of(link["path"], 12)
        if any(type(k) not in (str, int) for k in target) or tuple(target) not in available:
            invalid("JSON 연결 위치에는 고정값 없이 null을 한 번만 지정하세요.")
        available.remove(tuple(target))

    for link in list_of(raw.get("bindings", [])):
        if not isinstance(link, dict) or set(link) != {"path", "input"}:
            invalid("JSON 값에 연결할 입력과 위치를 확인하세요.")
        reserve_slot(link)
        source = use_input(
            link["input"], scalar=True, property_slot=bool(link["path"] and isinstance(link["path"][-1], str))
        )
        if initial := initials.pop(tuple(link["path"]), None):
            _check_initial(initial, source)
    if initials:
        invalid("작업 입력에 연결한 JSON 항목에만 기본값을 지정하세요.")
    for link in list_of(raw.get("json_files", []), 3):
        if not isinstance(link, dict) or "path" not in link or link.keys() - {"path", "name_path", "type_path"}:
            invalid("Base64 파일과 파일명, 미디어 형식을 넣을 JSON 위치를 확인하세요.")
        for target in link.values():
            reserve_slot({"path": target})
    return {k: raw[k] for k in ("json", "bindings", "json_fields", "json_files") if k in raw}


def _form_fields(raw, use_input):
    fields = []
    for field in list_of(raw.get("form", []), 40):
        if not isinstance(field, dict):
            invalid("폼 항목마다 이름과 값 또는 작업 입력을 지정하세요.")
        key = _part_name(field.get("key"))
        if "json" in field:
            extra = field.keys() - {"key", "json", "bindings", "json_fields", "part"}
            if extra or type(field.get("part", False)) is not bool:
                invalid("폼의 JSON 항목과 전송 형식을 확인하세요.")
            if field.get("part") and raw.get("body_type") == "urlencoded":
                invalid("JSON 파트는 multipart에서만 보낼 수 있습니다.")
            _json_template(field, use_input, 4096)
            fields.append(dict(field))
        elif set(field) == {"key", "input"}:
            use_input(field["input"])
            fields.append({"key": key, "input": field["input"]})
        elif set(field) == {"key", "value"}:
            fields.append({"key": key, "value": api_http.body_text(field["value"], 4096)})
        else:
            invalid("폼 항목마다 이름과 값 또는 작업 입력을 지정하세요.")
    return fields


def _body_settings(raw, method, inputs):
    """Validate the exact mapping from the single workflow attachment list to HTTP parts."""
    values = {}
    file = next((f for f in inputs if f["in"] == "file"), None)
    by_name = {item["name"]: item for item in inputs if item["in"] == "body"}
    variables = set()

    def use_input(name, *, scalar=False, property_slot=False):
        if not isinstance(name, str) or not re.fullmatch("form109_[A-Za-z0-9_-]+", name):
            invalid("본문 항목의 작업 입력 이름을 확인하세요.")
        source = by_name.get(name)
        if (
            not source
            or name in variables
            or source["type"]
            not in (("string", "integer", "number", "boolean", "array") if scalar else ("string",))
            or source["wire_name"] != name
            or (not property_slot and not source["required"])
            or source.get("whole_body")
            or source.get("constraints", {}).get("nullable")
        ):
            invalid("본문 항목마다 자료형에 맞는 서로 다른 필수 입력을 연결하세요.")
        variables.add(name)
        return source

    kind = raw.get("body_type")
    fields = _form_fields(raw, use_input)
    if "text_input" in raw:
        if kind != "text" or "text" in raw:
            invalid("문자 본문은 고정값 또는 작업 입력 중 하나만 선택하세요.")
        use_input(raw["text_input"])
        values["text_input"] = raw["text_input"]
    if "json" in raw:
        values.update(_json_template(raw, use_input, 64000))
        if method not in api_http.WRITE_METHODS or "body" in raw or by_name.keys() - variables:
            invalid("JSON 원문과 별도의 본문 설정을 함께 사용할 수 없습니다.")
    elif "bindings" in raw or "json_fields" in raw:
        invalid("JSON 원문과 연결 위치를 함께 지정하세요.")
    has_json = "body" in raw or "json" in raw or bool(by_name.keys() - variables)
    if "body_type" in raw:
        if (
            kind not in ("urlencoded", "multipart", "text", "binary")
            or method not in api_http.WRITE_METHODS
            or has_json
        ):
            invalid("요청 방식과 본문 형식을 확인하세요. JSON과 다른 본문 형식은 함께 쓸 수 없습니다.")
        if (kind == "binary") != bool(file):
            invalid("바이너리 전송에는 POST의 파일 한 개가 필요합니다.")
        values["body_type"] = kind
    if kind == "text":
        if "text_input" not in raw:
            values["text"] = api_http.body_text(raw.get("text"), 64000)
        values["content_type"] = _media_type(raw.get("content_type", "text/plain"), text=True)
    elif "text" in raw or "content_type" in raw:
        invalid("문자 본문을 선택한 뒤 텍스트와 전송 형식을 지정하세요.")
    names = {file["wire_name"].lower()} if file else set()
    if "file_parts" in raw:
        parts = list_of(raw["file_parts"], 3)
        if not file or not parts or kind == "binary" and len(parts) != 1:
            invalid("전송할 파일 수와 전송 방식을 확인하세요.")
        for entry in parts:
            if not isinstance(entry, dict) or entry.keys() - {"name", "content_type"}:
                invalid("파일 전송 이름과 형식을 확인하세요.")
            name = _part_name(entry.get("name"))
            media = _media_type(entry.get("content_type", "application/octet-stream"))
            values.setdefault("file_parts", []).append({"name": name, "content_type": media})
            names.add(name.lower())
        if file["wire_name"] != values["file_parts"][0]["name"]:
            invalid("첨부 입력과 첫 번째 파일의 전송 이름이 일치해야 합니다.")
    if "json_files" in raw:
        if (
            "json" not in raw
            or not values.get("json_files")
            or len(values["json_files"]) != len(values.get("file_parts", []))
            or "form" in raw
            or "json_part" in raw
        ):
            invalid("JSON으로 보낼 파일마다 서로 다른 Base64 위치를 지정하세요.")
    elif file and has_json:
        part = _part_name(raw.get("json_part"))
        if part.lower() in names:
            invalid("JSON 전송 이름은 파일과 다른 영문 항목 이름으로 지정하세요.")
        values["json_part"] = part
        names.add(part.lower())
    elif "json_part" in raw:
        invalid("파일과 JSON 본문을 함께 보낼 때만 JSON 전송 이름을 지정하세요.")
    is_form = kind in ("urlencoded", "multipart")
    if "form" in raw or is_form:
        if not fields or not (is_form or file and kind is None):
            invalid("폼 항목은 URL 인코딩 폼이나 multipart에서 사용하세요.")
        if any(field["key"].lower() in names for field in fields):
            invalid("폼 항목은 파일과 JSON 전송 이름과 다르게 지정하세요.")
        values["form"] = fields
    return values, variables


def _settings(raw, method, inputs, auth):
    """Fixed, non-secret values are a versioned part of the HTTP contract."""
    allowed = {"timeout", "extra", "body", "matrix", "json_part", "json", "bindings", "json_fields"}
    allowed.update({"body_type", "text", "text_input", "content_type", "file_parts", "form", "json_files"})
    if not isinstance(raw, dict) or raw.keys() - allowed or type(raw.get("matrix", False)) is not bool:
        invalid("요청 설정 항목을 확인하세요.")
    timeout = raw.get("timeout", 75)
    if not api_http.valid_timeout(timeout):
        invalid(api_http.TIMEOUT_MESSAGE)
    values, variables = _body_settings(raw, method, inputs)
    values["timeout"] = timeout
    if raw.get("matrix"):
        values["matrix"] = True
    if "body" in raw:
        value = raw["body"]
        if method not in api_http.WRITE_METHODS or any(f.get("whole_body") for f in inputs):
            invalid("이 요청에는 고정 JSON 본문을 사용할 수 없습니다.")
        validate_json(value, maximum=6000, scrub=True)
        _check_json(value)
        # A variable has exactly one owner. The trial value may never mask a fixed default.
        from copy import deepcopy

        layout = deepcopy(value)
        for f in inputs:
            if f["in"] != "body" or f["name"] in variables:
                continue
            obj = layout
            keys = f["wire_name"].split(".")
            if any(not k or k in ("__proto__", "constructor", "prototype") for k in keys):
                invalid("요청 본문 입력 경로를 확인하세요.")
            for key in keys[:-1]:
                if not isinstance(obj, dict):
                    invalid("고정값과 작업 입력 경로가 겹칩니다.")
                obj = obj.setdefault(key, {})
            if not isinstance(obj, dict) or keys[-1] in obj:
                invalid("고정값과 작업 입력 경로가 겹칩니다.")
            obj[keys[-1]] = None
        values["body"] = value
    protected = {api_http.header_id(item["header"]) for option in auth for item in option}
    protected.update(api_http.header_id(i["wire_name"]) for i in inputs if i["in"] == "header")
    for pair in list_of(raw.get("extra", []), 20):
        if not isinstance(pair, dict) or set(pair) != {"key", "value"}:
            invalid("일반 헤더 이름과 값을 확인하세요.")
        key = string(pair["key"], 100, required=True)
        val = string(pair["value"], 2048, required=True)
        if api_http.header_id(key) in protected:
            invalid("일반 헤더 이름이 인증 헤더나 다른 입력과 중복됩니다.")
        if not api_http.public_header(pair["key"].strip(" "), pair["value"]):
            invalid("인증 및 전송 제어 헤더를 제외하고 일반 헤더만 지정하세요.")
        protected.add(api_http.header_id(key))
        values.setdefault("extra", []).append({"key": key, "value": val})
    encoded = dump(values)
    if len(encoded.encode("utf-8")) > 96000 or api_http.contains_secret(encoded):
        invalid("요청 설정은 인증 정보 없이 96 KB 이내로 입력하세요.")
    return values


def _file_contract(method, url, inputs, files, *, direct):
    if (
        method != "POST"
        or len(files) != 1
        or not files[0]["required"]
        or files[0]["type"] != "array"
        or not PART_NAME.fullmatch(files[0]["wire_name"])
    ):
        invalid("파일 전송은 POST와 필수 파일 항목 하나를 사용하세요. 파일 전송 이름을 확인하세요.")
    # Direct tools declare ordered parts in their settings. Existing
    # service-relative readers send scalar inputs as named form fields.
    endpoint = (urlsplit(url).path or "/") if direct else url
    if (
        not re.fullmatch(r"/[A-Za-z0-9_.~/-]*", endpoint)
        or "//" in endpoint
        or any(segment in (".", "..") for segment in endpoint.split("/"))
        or any(i.get("whole_body") or i.get("body_path") for i in inputs)
    ):
        invalid("파일을 전송할 고정 요청 경로와 본문 입력을 확인하세요.")
    if direct:
        if any(i["in"] not in ("file", "body", "query", "header") for i in inputs):
            invalid("파일과 함께 보낼 값은 조회 조건, 헤더나 본문에서 지정하세요.")
    elif (
        endpoint == "/"
        or len({i["wire_name"] for i in inputs}) != len(inputs)
        or any(
            i["in"] not in ("file", "body")
            or not PART_NAME.fullmatch(i["wire_name"])
            or i["in"] == "body"
            and i["type"] not in ("string", "integer", "number", "boolean")
            for i in inputs
        )
    ):
        invalid("파일 전송은 서비스 상대 경로와 일반 본문 값을 사용하세요.")


def normalize(api, service_id, old=None):
    if not isinstance(api, dict):
        invalid("API 명세를 입력하세요.")
    values = {**(old or {}), **api}
    method = string(values.get("method", "GET"), 10).upper()
    if method not in VERBS:
        invalid("지원하는 HTTP 요청 방식을 선택하세요.")
    url = http_url(values.get("url"), relative=bool(service_id or values.get("source_path")), query=True)
    inputs = []
    for item in list_of(values.get("inputs", [])):
        if not isinstance(item, dict):
            invalid("입력 정의를 확인하세요.")
        name = string(item.get("name"), 120, required=True)
        wire = string(item.get("wire_name", name), 120, required=True)
        loc = item.get("in", "query")
        kind = item.get("type", "string")
        required = item.get("required", loc == "path")
        if (
            not WIRE_NAME.fullmatch(name)
            or not WIRE_NAME.fullmatch(wire)
            or loc not in ("query", "path", "header", "body", "file")
            or not isinstance(kind, str)
            or kind not in TYPES
            or type(required) is not bool
            or loc == "path"
            and not required
        ):
            invalid("입력 이름, 위치, 필수 여부와 자료형을 확인하세요.")
        if loc == "header" and "request_settings" in values and not api_http.public_header_name(wire):
            invalid("인증 및 전송 제어 헤더는 작업 입력으로 지정할 수 없습니다.")
        if loc == "header" and (
            not re.fullmatch(r"[A-Za-z0-9!#$%&'*+.^_`|~-]+", wire) or wire.lower() in RESERVED_HEADERS
        ):
            invalid("서버 관리 헤더는 작업 입력으로 지정할 수 없습니다.")
        if SENSITIVE.search(wire) or api_http.SECRET_NAME.search(wire) or api_http.SECRET_NAME.search(name):
            invalid("인증 정보는 서비스 연결 설정에서 관리하세요.")
        inputs.append(
            {
                "name": name,
                "wire_name": wire,
                "in": loc,
                "label": string(item.get("label") or name, 1024),
                "type": kind,
                "required": required,
                **_input_details(item, kind),
            }
        )
        if item.get("prior") is True and "request_settings" in values and loc != "file":
            # A preferred source for the editor. The workflow still validates the actual result binding.
            inputs[-1]["prior"] = True
        if item.get("whole_body"):
            if loc != "body" or item["whole_body"] is not True:
                invalid("전체 JSON 본문은 하나의 본문 입력으로 지정하세요.")
            inputs[-1]["whole_body"] = True
    file_parts = [item for item in inputs if item["in"] == "file"]
    if file_parts:
        _file_contract(method, url, inputs, file_parts, direct="request_settings" in values)
    body_inputs = [item for item in inputs if item["in"] == "body"]
    if (
        body_inputs
        and method in ("GET", "HEAD", "OPTIONS")
        or any(item.get("whole_body") for item in body_inputs)
        and len(body_inputs) != 1
    ):
        invalid("요청 방식과 JSON 본문 입력 구성을 확인하세요.")
    if len({i["name"] for i in inputs}) != len(inputs) or len(
        {(i["in"], api_http.header_id(i["wire_name"]) if i["in"] == "header" else i["wire_name"]) for i in inputs}
    ) != len(inputs):
        invalid("입력 이름과 요청 위치가 중복되었습니다.")
    template = urlsplit(url).path
    if re.sub(r"\{[^{}]+\}", "", template).count("{") or "}" in re.sub(r"\{[^{}]+\}", "", template):
        invalid("경로 변수 중괄호를 확인하세요.")
    if {i["wire_name"] for i in inputs if i["in"] == "path"} != set(re.findall(r"\{([^{}]+)\}", template)):
        invalid("주소의 각 경로 변수에 필수 입력을 지정하세요.")
    by_wire = {(i["in"], i["wire_name"]): i for i in inputs}
    for wire, qvalue in parse_qsl(urlsplit(url).query, keep_blank_values=True):
        if api_http.SECRET_NAME.search(wire):
            invalid("인증 정보는 서비스 연결 설정에서 관리하세요.")
        if "{" in qvalue or "}" in qvalue:
            if not re.fullmatch(r"\{[^{}]+\}", qvalue) or not by_wire.get(("query", wire), {}).get("required"):
                invalid("주소의 쿼리 변수마다 필수 쿼리 입력을 지정하세요.")
    result_path = path(values.get("result_path", ""), True)
    if "[]" in result_path and not result_path.endswith("[]"):
        invalid("목록을 펼칠 때는 한 건의 기준이 되는 마지막 목록까지 []를 붙여 주세요.")
    fields = []
    for f in list_of(values.get("fields", [])):
        if (
            not isinstance(f, dict)
            or not isinstance(f.get("type", "string"), str)
            or f.get("type", "string") not in TYPES
        ):
            invalid("결과 필드 자료형을 확인하세요.")
        key = path(f.get("path"))
        if "[]" in key:
            owner = key[: key.rindex("[]") + 2]
            if (result_path != owner and not result_path.startswith(owner + ".")) or (
                key == owner and owner != result_path
            ):
                invalid("선택한 결과 목록과 해당 목록의 상위 항목만 함께 사용할 수 있습니다.")
        fields.append({"path": key, "label": string(f.get("label") or key, 180), "type": f.get("type", "string")})
        fields[-1].update(_text_encoding(f, fields[-1]["type"]))
        if "workflow_hidden" in f:
            if type(f["workflow_hidden"]) is not bool:
                invalid("응답 항목의 업무 절차 표시 여부를 확인하세요.")
            fields[-1]["workflow_hidden"] = f["workflow_hidden"]
        if "required" in f:
            if type(f["required"]) is not bool:
                invalid("응답 필수 여부를 확인하세요.")
            fields[-1]["required"] = f["required"]
        if f.get("nullable") is True:
            fields[-1]["nullable"] = True
        if f.get("root_value"):
            if key != "$" or f["root_value"] is not True:
                invalid("응답 값 전체는 필드 경로 $로 지정하세요.")
            fields[-1]["root_value"] = True
    if len({f["path"] for f in fields}) != len(fields):
        invalid("결과 필드 경로를 중복으로 등록할 수 없습니다.")
    # Preview mappings affect a saved example only. The HTTP adapter consumes
    # the versioned argument bindings and never trusts a client preview.
    for item, wire_input in zip(inputs, values.get("inputs", [])):
        rule = wire_input.get("sample_match")
        if not rule:
            continue
        if not isinstance(rule, dict) or rule.get("field") not in [f["path"] for f in fields]:
            invalid("예시 응답에서 입력과 대조할 항목을 확인하세요.")
        item["sample_match"] = {"field": rule["field"]}
        if "as_of" in rule:
            if item["type"] not in ("integer", "number"):
                invalid("예시 응답의 최근 일수에는 숫자 입력이 필요합니다.")
            try:
                item["sample_match"]["as_of"] = date.fromisoformat(rule["as_of"]).isoformat()
            except (ValueError, TypeError):
                invalid("예시의 기준일을 YYYY-MM-DD 형식으로 입력하세요.")
    group_ids = sorted({string(g, 200, required=True) for g in list_of(values.get("group_ids", []))})
    example = values.get("example")
    validate_json(example, maximum=6000, scrub=True)
    if len(dump(example).encode("utf-8")) > 96_000:
        invalid("96 KB 이내의 응답 예시를 입력하세요.")
    state = values.get("state", "active")
    if state not in ("active", "withdrawn", "deprecated"):
        invalid("API의 사용 상태를 확인하세요.")
    options = {}
    if "auth_requirements" in values:
        options["auth_requirements"] = _auth_requirements(values["auth_requirements"])
        protected = {
            api_http.header_id(rule["header"]) for option in options["auth_requirements"] for rule in option
        }
        if any(i["in"] == "header" and api_http.header_id(i["wire_name"]) in protected for i in inputs):
            invalid("인증 헤더는 보낼 값에 넣지 말고 서비스 연결에서 설정하세요.")
    if values.get("body_required"):
        if method not in api_http.WRITE_METHODS or file_parts or any(i.get("whole_body") for i in body_inputs):
            invalid("JSON 본문의 전송 방식을 확인하세요.")
        options["body_required"] = True
    if values.get("http101") is True and urlsplit(url).hostname:
        options["http101"] = True
        for item in inputs:
            item["httpInput101"] = True
            if item["in"] == "body" and "." in item["wire_name"]:
                item["nested105"] = True
    if "request_settings" in values:
        if (
            not service_id
            or service_id in (*training.SERVICES, training.PRACTICE_SERVICE, workbooks.SERVICE)
            or not options.get("http101")
            or api_http.contains_secret(url)
            or example is not None
        ):
            invalid("실제 HTTP 도구의 주소와 요청 설정을 확인하세요.")
        options["request_settings"] = _settings(
            values["request_settings"], method, inputs, options.get("auth_requirements", [])
        )
        if options.get("body_required") and options["request_settings"].get("body_type"):
            invalid("필수 JSON 본문과 다른 본문 형식을 함께 쓸 수 없습니다.")
        if options["request_settings"].get("matrix") and result_path != "$[]":
            invalid("열 이름과 행으로 구성된 응답은 표 전체를 사용하세요.")
    if "response_files" in values and values["response_files"] != []:
        if "request_settings" not in options or method == "HEAD":
            invalid("본문을 받는 HTTP 도구에서만 응답 파일을 설정하세요.")
        options["response_files"] = response_files.normalize_files(values["response_files"])
    if "omitted_inputs" in values and values["omitted_inputs"] != []:
        if "request_settings" not in options:
            invalid("HTTP 도구의 작업 입력 설정을 확인하세요.")
        options["omitted_inputs"] = _omitted_inputs(values["omitted_inputs"])
    if values.get("read_only_post"):
        if values["read_only_post"] is not True or method != "POST" or file_parts:
            invalid("조회용 POST는 파일이 없는 POST 요청에만 적용하세요.")
        options["read_only_post"] = True
    if service_id == training.PRACTICE_SERVICE:
        host = urlsplit(url).hostname or ""
        if (
            not options.get("http101")
            or not (host == "example.test" or host.endswith(".example.test"))
            or not (method == "GET" or options.get("read_only_post"))
            or example is None
            or not fields
            or any(p["in"] in ("file", "header") for p in inputs)
        ):
            invalid("연습용 API에는 example.test 주소와 직접 만든 조회 응답이 필요합니다.")
        if url in training.LESSONS:
            for item, original in zip(inputs, values["inputs"]):
                if original.get("lessonKey102") in ("eqId", "line", "from", "alarmCode"):
                    item["lessonKey102"] = original["lessonKey102"]
                if (
                    training.LESSONS[url] == (method, "status")
                    and item.get("lessonKey102", item["name"]) == "eqId"
                ):
                    item["sampleSet101"] = [["EQ-0007", "이상"], ["EQ-0001", "정상"], ["EQ-0000", "결과 없음"]]
    workbook_fields = {}
    if service_id == workbooks.SERVICE:
        mode = values.get("fileMode99")
        expected = {"rows": "integer", "issueCount": "integer"}
        if mode != "values":
            expected["report"] = "array"
        if any(p["name"] == "eqId" for p in inputs):
            expected["eqId"] = "string"
        if (
            mode not in workbooks.MODES
            or method != "POST"
            or result_path
            or not file_parts
            or file_parts[0]["name"] != "files"
            or len(url) > 140
            or len(fields) != len(expected)
            or {f["path"]: f["type"] for f in fields} != expected
            or any(
                p["name"] != p["wire_name"]
                or not p["required"]
                or (p["in"] != "file" and (p["name"] != "eqId" or p["type"] != "string"))
                for p in inputs
            )
        ):
            invalid("점검표 API의 파일과 설비 ID, 결과 구성을 확인하세요.")
        file_parts[0]["extensions"] = ["xlsx", "csv"]
        for field in fields:
            if field["path"] == "report":
                field["file99"] = True
        workbook_fields = {"fileMode99": mode}
    elif values.get("fileMode99"):
        invalid("점검표 처리는 내장 점검표 서비스에 등록하세요.")
    return {
        **options,
        **workbook_fields,
        "name": string(values.get("name"), 180, required=True),
        "purpose": string(values.get("purpose"), 8192, required=True),
        "service_id": service_id,
        "method": method,
        "url": url,
        "inputs": inputs,
        "result_path": result_path,
        **({"unit": string(values["unit"], 40)} if values.get("unit") else {}),
        "fields": fields,
        "example": example,
        "state": state,
        "group_ids": group_ids,
    }


def changes(old, new):
    if not old:
        return []
    result = []

    def difference(kind, key, before, after):
        if before != after:
            change = "added" if before is None else "removed" if after is None else "changed"
            result.append({"kind": kind, "path": key, "change": change, "before": before, "after": after})

    for field, kind, key in (("fields", "field", "path"), ("inputs", "input", "name")):
        before = {a[key]: a for a in old.get(field, [])}
        after = {a[key]: a for a in new.get(field, [])}
        for prop in sorted(before.keys() | after.keys()):
            difference(kind, prop, before.get(prop), after.get(prop))
    for k in (
        "state",
        "method",
        "url",
        "result_path",
        "unit",
        "name",
        "purpose",
        "service_id",
        "group_ids",
        "example",
        "source_version",
        "operation_key",
        "source_path",
        "read_only_post",
        "auth_requirements",
        "body_required",
        "request_settings",
        "response_files",
        "omitted_inputs",
    ):
        difference("state" if k == "state" else "operation", k, old.get(k), new.get(k))
    return result


class ApiCatalog:
    def __init__(self, service):
        self.service = service

    @staticmethod
    def init(db):
        # Individual statements retain the enclosing workflow startup transaction.
        for ddl in (
            "CREATE TABLE IF NOT EXISTS work_api_services(id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, revision INTEGER NOT NULL)",
            "CREATE TABLE IF NOT EXISTS work_api_versions(api_id TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(api_id,version))",
            "CREATE TRIGGER IF NOT EXISTS work_api_versions_immutable BEFORE UPDATE ON work_api_versions BEGIN SELECT RAISE(ABORT,'immutable API version'); END",
            "CREATE TRIGGER IF NOT EXISTS work_api_versions_retained BEFORE DELETE ON work_api_versions BEGIN SELECT RAISE(ABORT,'immutable API version'); END",
        ):
            db.execute(ddl)
        ApiCatalog.prepare_operations(db)

    @staticmethod
    def prepare_operations(db):
        columns = """(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, service_id TEXT NOT NULL,
                      method TEXT NOT NULL, url TEXT NOT NULL, data TEXT NOT NULL)"""
        db.execute(f"CREATE TABLE IF NOT EXISTS work_api_operations {columns}")
        # SQLite cannot drop a UNIQUE constraint declared in CREATE TABLE.
        # Rebuild only the old catalog, in the caller's startup transaction.
        constraints = db.execute(
            "SELECT name FROM pragma_index_list('work_api_operations') WHERE origin='u'"
        ).fetchall()
        for (index,) in constraints:
            keys = db.execute("SELECT name FROM pragma_index_info(?) ORDER BY seqno", (index,))
            if [key for (key,) in keys] != ["service_id", "method", "url"]:
                continue
            db.execute(f"CREATE TABLE work_api_operations_new {columns}")
            db.execute("INSERT INTO work_api_operations_new SELECT * FROM work_api_operations ORDER BY rowid")
            db.execute("DROP TABLE work_api_operations")
            db.execute("ALTER TABLE work_api_operations_new RENAME TO work_api_operations")
            break
        db.execute("CREATE INDEX IF NOT EXISTS work_api_by_service ON work_api_operations(service_id,id)")

    @staticmethod
    def _all(db):
        return [
            json.loads(row[0])
            for row in db.execute("SELECT data FROM work_api_operations ORDER BY service_id,id")
        ]

    def _get(self, db, key, *, pinned=False, evidence=False):
        key = string(key, 160, required=True)
        row = db.execute("SELECT data FROM work_api_operations WHERE id=?", (key,)).fetchone()
        if not row and pinned:
            deleted = db.execute(
                "SELECT data FROM work_operation_events WHERE target=? AND kind='api_delete' ORDER BY id DESC LIMIT 1",
                (key,),
            ).fetchone()
            if deleted:
                # Only evidence may consult a deleted contract. Check access against
                # the final ACL, never the potentially broader one on the run's pin.
                if evidence:
                    row = db.execute(
                        "SELECT data FROM work_api_versions WHERE api_id=? AND version=?",
                        (key, json.loads(deleted[0])["version"]),
                    ).fetchone()
            elif self.service.has_archived_apis:
                row = db.execute(
                    "SELECT data FROM work_guide_archive_api_operations WHERE id=?", (key,)
                ).fetchone()
        if not row:
            invalid("API를 찾을 수 없습니다.", "api_not_found")
        return json.loads(row[0])

    @staticmethod
    def _allowed(op, groups):
        return not op["group_ids"] or bool(set(op["group_ids"]).intersection(groups))

    def resolve(self, db, api_id, version=None, *, groups, for_new=False, evidence=False):
        current = self._get(db, api_id, pinned=version is not None and not for_new, evidence=evidence)
        if not self._allowed(current, groups):
            invalid("이 API를 사용할 권한이 없습니다.", "api_forbidden")
        if not evidence and (current["state"] == "withdrawn" or for_new and current["state"] != "active"):
            invalid("현재 연결할 수 없는 API입니다.", "api_unavailable")
        if version is None:
            return current
        if type(version) is not int or version < 1 or (for_new and version != current["version"]):
            invalid("API 버전을 다시 확인하세요.", "api_version_changed")
        row = db.execute(
            "SELECT data FROM work_api_versions WHERE api_id=? AND version=?", (api_id, version)
        ).fetchone()
        if not row:
            invalid("해당 버전의 API 명세를 찾을 수 없습니다.", "api_version_changed")
        return json.loads(row[0])

    async def state(self, user):
        actor, caps, groups = await self.service._work_actor(user)
        admin = caps["is_admin"]
        with self.service._db() as db:
            apis = [
                dict(
                    op,
                    can_use=self._allowed(op, groups),
                    can_delete=admin and not training.packaged_operation(op),
                    **({"file_outputs": response_files.output_fields(op)} if op.get("response_files") else {}),
                    **training.catalog_properties(op),
                )
                for op in self._all(db)
                if admin or self._allowed(op, groups)
            ]
            visible_services = {a["service_id"] for a in apis}
            services = [
                dict(s, local=True) if s["id"] in (*training.SERVICES, training.PRACTICE_SERVICE) else dict(s)
                for s in db.execute(
                    "SELECT id,name,revision FROM work_api_services ORDER BY name COLLATE NOCASE,id"
                )
                if admin or s["id"] in visible_services
            ]
        if admin:
            try:
                registry = api_http._registry()
            except WorkflowError:
                registry = {}
            for entry in services:
                if not entry.get("local") and registry.get(entry["id"], {}).get("base_url"):
                    entry["configured"] = True
                    config = registry[entry["id"]]
                    if isinstance(config, credentials.Route):
                        entry["managed_route"] = True
                        if actor["id"] not in config["actor_ids"]:
                            entry["configured"] = False
                        else:
                            entry["credential_scope"] = config.scope
                    elif "user_credential_headers" in config:
                        entry["credential_scope"] = "personal"
                    elif config.get("credential_headers"):
                        entry["credential_scope"] = "service"
        result = {"services": services, "apis": apis, "can_manage": admin}
        result["ai_review"] = self.service.operations.model.allowed(actor)
        request_url = os.environ.get("EES_WORK_API_REQUEST_URL", "")
        if request_url:
            try:
                result["development_url"] = http_url(request_url, query=True)
            except WorkflowError:
                pass
        return result

    @staticmethod
    def _service(db, key):
        row = db.execute(
            "SELECT id,name,revision FROM work_api_services WHERE id=?", (string(key, 160, required=True),)
        ).fetchone()
        if not row:
            invalid("등록할 서비스를 확인하세요.", "api_service_not_found")
        return dict(row)

    def _destination(self, db, key, name="", *, create=False):
        if key:
            return self._service(db, key)["id"]
        if not name:
            return ""
        name = string(name, 180, required=True)
        row = db.execute("SELECT id FROM work_api_services WHERE name=? COLLATE NOCASE", (name,)).fetchone()
        if row:
            return row[0]
        if not create:
            return ""
        key = "svc-" + uuid4().hex
        db.execute("INSERT INTO work_api_services VALUES(?,?,1)", (key, name))
        return key

    def _service_command(self, db, body):
        runtime = self.service.operations
        if body["action"] == "api_service_delete":
            rec = self._service(db, body.get("service_id"))
            runtime._revision(body, rec["revision"])
            if db.execute("SELECT 1 FROM work_api_operations WHERE service_id=?", (rec["id"],)).fetchone():
                invalid("서비스에 등록된 API를 먼저 이동하세요.", "api_service_in_use")
            db.execute("DELETE FROM work_api_services WHERE id=?", (rec["id"],))
            return {"ok": True, "service": rec}
        service = body.get("service")
        if not isinstance(service, dict):
            invalid("서비스 이름을 입력하세요.")
        name = string(service.get("name"), 180, required=True)
        key = service.get("id")
        old = self._service(db, key) if key else None
        revision = old["revision"] if old else 0
        runtime._revision(body, revision)
        key = key or "svc-" + uuid4().hex
        try:
            db.execute(
                "INSERT INTO work_api_services VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,revision=excluded.revision",
                (key, name, revision + 1),
            )
        except sqlite3.IntegrityError:
            invalid("같은 이름의 서비스가 있습니다.", "api_service_duplicate")
        return {"ok": True, "service": self._service(db, key)}

    def _delete_blockers(self, db, actor, groups, api_id):
        # api_uses is scoped to the caller. Deletion must also protect hidden
        # workflows, older scheduled versions and unfinished runs. A draft try
        # is stored as cancelled for compatibility but can still execute.
        definitions = db.execute("""
            SELECT 'draft', id, draft FROM work_definitions
              WHERE id NOT IN (SELECT workflow_id FROM work_deleted_workflows)
            UNION ALL
            SELECT 'published', d.id, v.definition FROM work_definitions d JOIN work_versions v
              ON v.workflow_id=d.id AND v.version=d.published_version
            UNION ALL
            SELECT 'schedule', NULL, v.definition FROM work_schedules s JOIN work_versions v
              ON v.workflow_id=s.workflow_id AND v.version=json_extract(s.data,'$.version')
              WHERE s.enabled=1
            UNION ALL
            SELECT 'slot', NULL, v.definition FROM work_schedule_slots slot JOIN work_versions v
              ON v.workflow_id=slot.workflow_id AND v.version=json_extract(slot.data,'$.schedule.version')
              WHERE slot.status IN ('queued','running','waiting')
            UNION ALL
            SELECT CASE WHEN mode='try' THEN 'trial' ELSE 'run' END, NULL,
                   json_extract(snapshot,'$.definition') FROM work_runs
              WHERE (mode='try' AND workflow_id NOT IN (SELECT workflow_id FROM work_deleted_workflows))
                 OR status NOT IN ('completed','cancelled')
        """)

        def label(name):
            text = " ".join(name.split())
            if api_http.contains_secret(text, assignments=True):
                return "이름 숨김"
            return text if len(text) <= 64 else text[:63] + "…"

        locations = {"draft": [], "published": []}
        reasons = set()
        for kind, key, raw in definitions:
            if kind in reasons:
                continue
            definition = json.loads(raw)
            jobs = [
                node
                for node in definition["nodes"].values()
                if (node.get("api_binding") or {}).get("operation_id") == api_id
                or any(link["operation_id"] == api_id for link in node.get("api_connections", []))
            ]
            if not jobs:
                continue
            # Never return a name from a private trial, an older pin or a hidden
            # definition. Only the currently readable procedure can be named.
            if kind not in locations:
                reasons.add(kind)
                continue
            try:
                row = self.service._work_definition(db, actor, groups, key, manage=kind == "draft")
            except WorkflowError:
                reasons.add("hidden")
                continue
            procedure = f"{row['system_id']} · {label(definition['name'])}"
            for job in jobs:
                locations[kind].append(f"{procedure} → {label(job['name'])}")

        def examples(items):
            return ", ".join(items[:3]) + (f" 외 {len(items) - 3}곳" if len(items) > 3 else "")

        hints = []
        if locations["draft"]:
            hints.append(f"업무 절차 → 저장한 초안에서 연결을 해제하세요. ({examples(locations['draft'])})")
        if locations["published"]:
            hints.append(
                f"현재 게시본은 도구 연결을 해제한 뒤 다시 게시하세요. ({examples(locations['published'])})"
            )
        if "hidden" in reasons:
            hints.append("볼 수 없는 업무에 연결돼 있습니다. 담당자에게 확인하세요.")
        if "schedule" in reasons:
            hints.append("활성 예약에 연결돼 있습니다. 운영자에게 예약 해제를 요청하세요.")
        if "slot" in reasons:
            hints.append("대기 중이거나 처리 중인 예약 작업이 끝난 뒤 다시 시도하세요.")
        if "run" in reasons:
            hints.append("업무 절차에서 진행 중인 업무를 확인하고 수행을 마쳐 주세요.")
        if "trial" in reasons:
            hints.append(
                "팀 실행 기록에는 보이지 않는 시험 실행이 남아 있습니다. "
                "마지막 활동 후 24시간이 지나고 처리 중인 작업이 없으면 다음 시험 실행 때 정리 대상이 됩니다."
            )
        return hints

    def _delete(self, db, actor, groups, body, *, preview=False):
        op = self._get(db, body.get("api_id"))
        runtime = self.service.operations
        runtime._revision(body, op["revision"])
        if type(body.get("version")) is not int or body["version"] != op["version"]:
            invalid("API 버전이 변경되었습니다. 최신 내용을 다시 확인해 주세요.", "api_version_changed")
        if training.packaged_operation(op):
            invalid("기본 제공 도구는 삭제할 수 없습니다.", "api_provider_managed")
        blockers = self._delete_blockers(db, actor, groups, op["id"])
        if preview:
            return {"ok": True, "blockers": blockers}
        if blockers:
            invalid("사용 중인 도구는 삭제할 수 없습니다. " + "\n".join(blockers), "api_in_use")
        # Remove just the catalog entry. A subsequent import gets a fresh ID,
        # while the immutable pins, credentials and past executions stay intact.
        db.execute("DELETE FROM work_api_operations WHERE id=?", (op["id"],))
        runtime._event(db, op["id"], actor, "api_delete", {"version": op["version"]})
        return {"ok": True, "api_id": op["id"], "version": op["version"]}

    @staticmethod
    def _check_provider(old, data, new_id=None):
        # A normal catalog edit/import cannot attach a provider, redirect a
        # packaged operation, or send its prepared inputs to an external URL.
        if data["service_id"] == training.PRACTICE_SERVICE or old and training.practice(old):
            if data["service_id"] != training.PRACTICE_SERVICE or (old and not training.practice(old)) or new_id:
                invalid("연습용 API와 실제 API는 따로 등록하세요.", "api_provider_managed")
        elif data["service_id"] == workbooks.SERVICE or old and workbooks.registered(old):
            if not old and not new_id:
                invalid("새 파일 API는 원본 파일을 받을 서비스에 등록하세요.", "api_provider_managed")
            if not data.get("fileMode99") or (old and not workbooks.registered(old)):
                invalid("내장 점검표와 일반 API 간 변경은 지원하지 않습니다.", "api_provider_managed")
            if (
                old
                and training.packaged_operation(old)
                and any(
                    old[k] != data[k] for k in ("method", "url", "inputs", "result_path", "fields", "fileMode99")
                )
            ):
                invalid("기본 점검표 API의 호출 방식과 입출력은 고정되어 있습니다.", "api_provider_managed")
        elif new_id in training.OPERATIONS and not old:
            training.provider_for(dict(data, id=new_id))
        elif old and training.provider_for(old):
            if any(old[k] != data[k] for k in ("service_id", "method", "url", "inputs", "result_path", "fields")):
                invalid("이 API의 호출 경로와 입출력은 서비스에서 관리합니다.", "api_provider_managed")
        elif old and bool(attachments.file_field(old)) != bool(attachments.file_field(data)):
            # An explicitly saved new version can add a file to a direct POST.
            # Existing workflows stay pinned to their original request format.
            if not (
                attachments.file_field(data)
                and old.get("request_settings")
                and data.get("request_settings")
                and old["method"] == "POST"
                and old["service_id"] == data["service_id"]
                and old["url"].partition("?")[0] == data["url"].partition("?")[0]
            ):
                invalid("일반 API와 파일 전송 API는 따로 등록하세요.")
        elif data["service_id"] in training.SERVICES:
            invalid("등록할 API의 서비스 연결을 선택하세요.", "api_provider_managed")

    def _persist(self, db, actor, old, data, *, new_id=None):
        self._check_provider(old, data, new_id)
        if old and all(old.get(k) == data.get(k) for k in (*CORE, *ORIGIN)):
            return old
        version = old["version"] + 1 if old else 1
        if data["service_id"] == training.PRACTICE_SERVICE and not old:
            new_id = training.PRACTICE_PREFIX + uuid4().hex
            if not db.execute(
                "SELECT 1 FROM work_api_services WHERE id=?", (training.PRACTICE_SERVICE,)
            ).fetchone():
                name = "연습용 HTTP"
                if db.execute("SELECT 1 FROM work_api_services WHERE name=? COLLATE NOCASE", (name,)).fetchone():
                    name += " " + uuid4().hex[:8]
                db.execute("INSERT INTO work_api_services VALUES(?,?,1)", (training.PRACTICE_SERVICE, name))
        record = dict(
            data, id=old["id"] if old else (new_id or "api-" + uuid4().hex), version=version, revision=version
        )
        encoded = dump(record)
        db.execute(
            """INSERT INTO work_api_operations VALUES(?,?,?,?,?,?)
               ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, service_id=excluded.service_id,
               method=excluded.method, url=excluded.url, data=excluded.data""",
            (record["id"], version, data["service_id"], data["method"], data["url"], encoded),
        )
        db.execute("INSERT INTO work_api_versions VALUES(?,?,?)", (record["id"], version, encoded))
        self.service.operations._event(db, record["id"], actor, "api_save", {"version": version})
        return record

    def _preview(self, db, actor, groups, old, data, key):
        from .api_binding import api_uses

        delta = changes(old, data)
        mode = (
            "new"
            if not old
            else "removed"
            if old["state"] != "withdrawn" and data["state"] == "withdrawn"
            else "changed"
            if delta
            else "same"
        )
        uses = api_uses(self.service, db, actor, groups, old["id"]) if old and delta else []
        return {
            **data,
            **({"id": old["id"], "version": old["version"]} if old else {}),
            "key": key,
            "expected_revision": old["revision"] if old else 0,
            "mode": mode,
            "changes": delta,
            "uses": uses,
        }

    def _direct(self, db, actor, groups, body, preview):
        raw = body.get("api")
        if not isinstance(raw, dict):
            invalid("등록할 API를 입력하세요.")
        old = self._get(db, raw["id"]) if raw.get("id") else None
        selected = raw.get("service_id", (old or {}).get("service_id"))
        service_id = (
            selected
            if selected == training.PRACTICE_SERVICE
            else self._destination(
                db,
                selected,
                body.get("service_name", ""),
                create=not preview,
            )
        )
        data = normalize(raw, service_id, old)
        if old:
            data.update({k: old[k] for k in ORIGIN if k in old})
        self._check_provider(old, data)
        if (data.get("read_only_post") or data.get("request_settings")) and data[
            "service_id"
        ] != training.PRACTICE_SERVICE:
            api_http.authorize_service(data, actor)
        if preview:
            return {
                "ok": True,
                "operation": self._preview(db, actor, groups, old, data, data["method"] + " " + data["url"]),
            }
        self.service.operations._revision(body, old["revision"] if old else 0)
        record = self._persist(db, actor, old, data)
        if old and old["version"] != record["version"]:
            self._repair(db, actor, groups, old, record, body.get("repairs", []))
        return {
            "ok": True,
            "api": dict(
                record, can_delete=not training.packaged_operation(record), **training.catalog_properties(record)
            ),
        }

    @staticmethod
    def _source_id(op):
        return op.get("source_url") or op.get("source_name")

    def _candidates(self, db, actor, groups, parsed, source_url, service_id):
        # Only re-imports of this document own an existing operation. A shared
        # endpoint must never pick a manual tool or another document's tool.
        identity = source_url or parsed["service_name"]
        owned = [op for op in self._all(db) if op["service_id"] == service_id and self._source_id(op) == identity]
        rows, present = [], set()
        for item in parsed["operations"]:
            key = item["key"]
            by_id = [
                op
                for op in owned
                if item.get("operation_key") and op.get("operation_key") == item["operation_key"]
            ]
            by_path = [
                op
                for op in owned
                if op.get("source_path") == item["source_path"] and op["method"] == item["method"]
            ]
            match = {op["id"]: op for op in by_id + by_path}
            present.update(match)
            if item.get("error") or len(match) > 1:
                rows.append(
                    dict(
                        item, mode="blocked", error=item.get("error") or "기존 기능의 경로와 식별자가 충돌합니다."
                    )
                )
                continue
            old = next(iter(match.values()), None)
            try:
                data = normalize(item, service_id, old)
                data.update(
                    source_url=source_url,
                    source_name=parsed["service_name"],
                    source_version=parsed["service_version"],
                    source_path=item["source_path"],
                    operation_key=item["operation_key"],
                    provider_name=data["name"],
                    provider_purpose=data["purpose"],
                )
                if old:
                    present.add(old["id"])
                    for k in ("name", "purpose"):
                        if old.get("provider_" + k) and old[k] != old["provider_" + k]:
                            data[k] = old[k]
                row = self._preview(db, actor, groups, old, data, key)
                # Import-only data is deliberately outside CORE and every saved version.
                row["preview"] = item["preview"]
                rows.append(row)
            except WorkflowError as exc:
                rows.append(
                    {
                        "method": item["method"],
                        "key": key,
                        "source_path": item["source_path"],
                        "name": key,
                        "mode": "blocked",
                        "error": exc.message,
                    }
                )
        for op in owned:
            if op["id"] not in present and op["state"] != "withdrawn":
                data = {k: op[k] for k in (*CORE, *ORIGIN) if k in op}
                data.update(state="withdrawn", source_version=parsed["service_version"])
                rows.append(self._preview(db, actor, groups, op, data, "removed:" + op["id"]))
        return rows

    def _repair(self, db, actor, groups, old, new, repairs):
        if new["state"] != "withdrawn":
            from .api_binding import apply_api_repairs

            apply_api_repairs(self.service, db, actor, groups, old, new, repairs)

    def _import(self, db, actor, groups, body, parsed, url, preview):
        service_id = self._destination(
            db, body.get("service_id"), body.get("service_name") or parsed["service_name"], create=not preview
        )
        rows = self._candidates(db, actor, groups, parsed, url, service_id)
        if preview:
            return {**parsed, "ok": True, "operations": rows}
        if body.get("document_hash") != parsed["document_hash"] and (url or "document_hash" in body):
            invalid("서비스 명세가 바뀌었습니다. 다시 확인하세요.", "api_import_changed")
        selections = list_of(body.get("selections"), 1000)
        if not selections:
            invalid("등록할 기능을 선택하세요.")
        chosen = set()
        lookup = {row["key"]: row for row in rows}
        result = []
        # Validate the selection before persisting any operation.
        for sel in selections:
            if not isinstance(sel, dict) or not isinstance(sel.get("key"), str) or sel["key"] in chosen:
                invalid("중복되지 않는 기능을 선택하세요.")
            row = lookup.get(sel["key"])
            if not row or row.get("error") or row["mode"] == "blocked":
                invalid("선택한 기능 또는 원본이 변경되었습니다.", "api_import_changed")
            self.service.operations._revision(sel, row["expected_revision"])
            chosen.add(sel["key"])
        repairs = list_of(body.get("repairs", []))
        revision_cursors = {}
        selected_ids = {lookup[sel["key"]].get("id") for sel in selections}
        for repair in repairs:
            if (
                not isinstance(repair, dict)
                or not isinstance(repair.get("workflow_id"), str)
                or "api_id" in repair
                and not isinstance(repair["api_id"], str)
            ):
                invalid("다시 연결할 작업을 확인하세요.")
            if (len(selections) > 1 and not repair.get("api_id")) or (
                repair.get("api_id") and repair["api_id"] not in selected_ids
            ):
                invalid("재연결할 API를 선택하세요.")
            workflow = self.service._work_definition(db, actor, groups, repair["workflow_id"], True)
            self.service.operations._revision(repair, workflow["revision"])
            revision_cursors[repair["workflow_id"]] = workflow["revision"]
        for sel in selections:
            row = lookup[sel["key"]]
            old = self._get(db, row["id"]) if row.get("id") else None
            data = {k: row[k] for k in (*CORE, *ORIGIN) if k in row}
            record = self._persist(db, actor, old, data)
            if old and old["version"] != record["version"]:
                selected = [
                    dict(r, expected_revision=revision_cursors[r["workflow_id"]])
                    for r in repairs
                    if r.get("api_id", record["id"]) == record["id"]
                ]
                self._repair(db, actor, groups, old, record, selected)
                for repair in selected:
                    workflow = self.service._work_definition(db, actor, groups, repair["workflow_id"], True)
                    revision_cursors[repair["workflow_id"]] = workflow["revision"]
            result.append(record)
        return {"ok": True, "apis": result}

    async def command(self, user, body):
        actor, caps, groups = await self.service._work_actor(user)
        action = body.get("action")
        if action == "api_detail":
            from .api_binding import api_uses

            with self.service._db() as db:
                item = self._get(db, body.get("api_id"))
                allowed = self._allowed(item, groups)
                if not allowed and not caps["is_admin"]:
                    invalid("이 API를 볼 권한이 없습니다.", "api_forbidden")
                return {
                    "ok": True,
                    "api": dict(
                        item,
                        can_use=allowed,
                        can_delete=caps["is_admin"] and not training.packaged_operation(item),
                    ),
                    "uses": api_uses(self.service, db, actor, groups, item["id"], include_sources=True),
                }
        if not caps["is_admin"]:
            invalid("관리자만 API 명세를 관리할 수 있습니다.", "admin_required")
        actions = {
            "api_service_save",
            "api_service_delete",
            "api_save",
            "api_delete",
            "api_delete_preview",
            "api_change_preview",
            "api_import_preview",
            "api_import_apply",
        }
        if action not in actions:
            invalid("지원하지 않는 API 명세 작업입니다.")
        preview = action.endswith("_preview")
        runtime = self.service.operations
        if not preview:
            with self.service._db() as db:
                cached = runtime._receipt(db, actor, body)
                if cached is not None:
                    return cached
        if (
            action in ("api_save", "api_change_preview")
            and isinstance(body.get("api"), dict)
            and body["api"].get("group_ids")
        ):
            known = {g["id"] for g in await self.service._groups_directory()}
            if any(
                not isinstance(group, str) or group not in known for group in list_of(body["api"]["group_ids"])
            ):
                invalid("현재 존재하는 사용자 그룹을 선택하세요.", "api_groups_invalid")
            actor, caps, groups = await self.service._work_actor(user)
            if not caps["is_admin"]:
                invalid("API 등록 권한이 변경됐습니다.", "admin_required")
        parsed = None
        url = ""
        if action.startswith("api_import_"):
            if body.get("source_url") and body.get("source_text"):
                invalid("서비스 명세 URL과 붙여넣은 문서 중 하나를 선택하세요.")
            if body.get("source_url"):
                url = http_url(body["source_url"])
            if body.get("source_text") is not None and body.get("source_text") != "":
                source = body["source_text"]
            elif url:
                from .api_http import fetch_spec

                source = await fetch_spec(url, body.get("service_id"), actor)
            else:
                invalid("명세 URL 또는 명세 문서가 필요합니다.")
            parsed = parse_document(source, url)
            actor, caps, groups = await self.service._work_actor(user)
            if not caps["is_admin"]:
                invalid("API 등록 권한이 변경됐습니다.", "admin_required")
        with self.service._db(write=not preview) as db:
            if not preview:
                cached = runtime._receipt(db, actor, body)
                if cached is not None:
                    return cached
            if action in ("api_service_save", "api_service_delete"):
                result = self._service_command(db, body)
            elif action in ("api_delete", "api_delete_preview"):
                result = self._delete(db, actor, groups, body, preview=preview)
            elif parsed is not None:
                result = self._import(db, actor, groups, body, parsed, url, preview)
            else:
                result = self._direct(db, actor, groups, body, preview)
            return result if preview else runtime._remember(db, actor, body, result)
