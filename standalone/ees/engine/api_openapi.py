"""Read an OpenAPI document as data; local JSON pointers never perform I/O."""

import hashlib
import json
import math
import re
from collections import Counter
from urllib.parse import unquote, urljoin, urlsplit

from .api_constraints import constraints, kind_of, nullable
from .authoring import WorkflowError

VERBS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}
SENSITIVE = re.compile(
    r"(^|[-_])(authorization|cookie|token|pat|secret|password|credential|api[-_]?key)([-_]|$)", re.I
)


EXAMPLE_SECRET = re.compile(
    r"authorization|cookie|password|passwd|secret|token|credential|(?:private|api)[-_]?key|비밀번호|인증값",
    re.I,
)


def invalid(message, code="api_invalid"):
    raise WorkflowError(code, message)


def string(value, limit=1024, *, required=False):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        invalid("필수 항목과 문자열 길이를 확인하세요.")
    return value.strip()


def http_url(raw, *, relative=False, query=False):
    raw = string(raw, 4096, required=True)
    if re.search(r"[\x00-\x20\\]", raw):
        invalid("공백과 계정 정보가 없는 HTTP(S) 주소를 입력하세요.")
    try:
        url = urlsplit(raw)
        _ = url.port
    except ValueError:
        invalid("서비스 주소와 포트를 확인하세요.")
    if url.fragment or url.username is not None or url.password is not None or (url.query and not query):
        invalid("주소의 계정 정보와 고정 쿼리를 제거하고 파라미터를 명세에서 지정하세요.")
    if url.query and any(SENSITIVE.search(key) for key in re.split(r"[&=]", unquote(url.query))):
        invalid("인증값이 포함된 URL을 명세에 저장할 수 없습니다.")
    if url.scheme in ("http", "https") and url.hostname and not re.search("[{}]", url.netloc):
        return raw
    if relative and not url.scheme and not url.netloc and raw.startswith("/") and not raw.startswith("//"):
        return raw
    invalid("HTTP(S) 서비스 주소를 확인하세요.")


def validate_json(value, *, maximum=100000, scrub=False):
    """Bound depth/expanded nodes and reject cycles, aliases and non-JSON data."""
    count = 0
    seen = set()

    def check(item, depth):
        nonlocal count
        count += 1
        if count > maximum or depth > 48:
            invalid("자료가 너무 크거나 중첩 단계가 깊습니다.")
        if type(item) in (dict, list):
            if id(item) in seen:
                invalid("순환 참조 또는 중복 YAML 별칭은 하나의 JSON 구조로 풀어 주세요.")
            seen.add(id(item))
            if isinstance(item, list):
                for val in item:
                    check(val, depth + 1)
            else:
                for key, val in item.items():
                    if not isinstance(key, str):
                        invalid("문서 속성 이름은 문자열이어야 합니다.")
                    if (
                        scrub
                        and (SENSITIVE.search(key) or EXAMPLE_SECRET.search(key))
                        and val not in (None, "", "[redacted]")
                    ):
                        invalid("비밀값을 제거한 예시만 저장하세요.")
                    check(val, depth + 1)
        elif type(item) is float and not math.isfinite(item):
            invalid("유한한 JSON 숫자로 입력하세요.")
        elif item is not None and type(item) not in (str, int, float, bool):
            invalid("JSON 호환 입력을 사용하세요.")

    check(value, 0)


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if not isinstance(key, (str, int)) or key in result:
            invalid("명세에 중복되거나 올바르지 않은 이름이 있습니다. 같은 이름은 한 번만 정의하세요.")
        result[key] = value
    return result


def _yaml_doc(text):
    import yaml

    class Loader(yaml.SafeLoader):
        # OpenAPI follows YAML 1.2. Keep unquoted dates and names like "on"
        # as strings without changing the process-wide loader.
        yaml_implicit_resolvers = {
            key: [(tag, rex) for tag, rex in options if not tag.endswith((":bool", ":timestamp"))]
            for key, options in yaml.SafeLoader.yaml_implicit_resolvers.items()
        }

        def construct_mapping(self, node, deep=False):
            return _unique(self.construct_pairs(node, deep=deep))

    Loader.add_implicit_resolver("tag:yaml.org,2002:bool", re.compile(r"^(?:true|false)$", re.I), list("tTfF"))
    try:
        return yaml.load(text, Loader=Loader)
    except (ValueError, yaml.YAMLError, RecursionError):
        invalid("OpenAPI JSON 또는 YAML 문법을 확인하세요.")


def read_doc(text):
    if not isinstance(text, str) or not text.strip() or len(text.encode("utf-8")) > 2_000_000:
        invalid("2 MB 이내의 OpenAPI JSON 또는 YAML 문서가 필요합니다.")
    try:
        doc = json.loads(text.lstrip("\ufeff"), object_pairs_hook=_unique)
    except (ValueError, RecursionError):
        doc = _yaml_doc(text)
    if not isinstance(doc, dict) or not re.fullmatch(r"3\.[012]\.\d+", str(doc.get("openapi", ""))):
        invalid("OpenAPI 3.0.x, 3.1.x 또는 3.2.x 문서를 입력하세요. 표준 JSON 요청을 우선 지원합니다.")

    # OpenAPI response status codes are frequently unquoted in YAML.
    def yaml_keys(x, visited):
        if type(x) not in (dict, list) or id(x) in visited:
            return
        visited.add(id(x))
        if len(visited) > 100000:
            invalid("명세가 너무 큽니다.")
        if isinstance(x, dict):
            for key in list(x):
                if type(key) is int and 100 <= key <= 599:
                    if str(key) in x:
                        invalid("응답 코드가 중복되었습니다.")
                    x[str(key)] = x.pop(key)
            children = x.values()
        else:
            children = x
        for val in children:
            yaml_keys(val, visited)

    try:
        yaml_keys(doc, set())
    except RecursionError:
        invalid("명세의 중첩 단계가 너무 깊습니다.")
    validate_json(doc)
    if re.search(
        r"(?i)\b(?:bearer|basic)[ \t]+(?!(?:authentication|authorization|information|credentials|parameters|description)\b)[a-z0-9_+./=-]{10,}|\b[a-z]{3,6}_[a-z0-9]{25,}\b",
        text,
    ):
        invalid("인증값이 포함된 것으로 보입니다. 실제 키를 제거하고 securitySchemes만 남겨 주세요.")
    if not isinstance(doc.get("info"), dict) or not isinstance(doc.get("paths"), dict):
        invalid("명세의 info와 paths를 확인하세요.")
    string(doc["info"].get("title"), 180, required=True)
    string(doc["info"].get("version"), 160, required=True)
    return doc


def _expand(value, doc, budget, trail=(), depth=0):
    budget[0] -= 1
    if depth > 40 or budget[0] < 0:
        invalid("명세의 참조 단계가 너무 많습니다.")
    if isinstance(value, list):
        return [_expand(v, doc, budget, trail, depth + 1) for v in value]
    if not isinstance(value, dict):
        if isinstance(value, str):
            budget[1] -= len(value)
            if budget[1] < 0:
                invalid("참조를 펼친 문서가 너무 큽니다. 필요한 API만 남겨 주세요.")
        return value
    ref = value.get("$ref")
    result = {}
    if ref is not None:
        if any(
            key not in ("$ref", "description", "summary", "title") and not key.startswith("x-") for key in value
        ):
            invalid("$ref 옆에 입력 조건을 덧붙이지 말고 하나의 schema로 묶어 주세요.")
        if not isinstance(ref, str) or not ref.startswith("#/") or ref in trail:
            invalid("순환 참조와 외부 참조는 먼저 한 문서로 정리하세요.")
        node = doc
        for part in unquote(ref[2:]).split("/"):
            part = part.replace("~1", "/").replace("~0", "~")
            if isinstance(node, list) and len(part) < 10 and part.isdecimal() and int(part) < len(node):
                node = node[int(part)]
            elif isinstance(node, dict) and part in node:
                node = node[part]
            else:
                invalid("찾을 수 없는 문서 내부 참조입니다.")
        result = _expand(node, doc, budget, trail + (ref,), depth + 1)
        if not isinstance(result, dict):
            invalid("참조가 객체를 가리켜야 합니다.")
    for key, child in value.items():
        budget[1] -= len(key)
        if budget[1] < 0:
            invalid("참조를 펼친 문서가 너무 큽니다. 필요한 API만 남겨 주세요.")
        if key != "$ref":
            result[key] = _expand(child, doc, budget, trail, depth + 1)
    return result


def _json_media(content, *, request=False):
    if not isinstance(content, dict):
        invalid("요청·응답 content를 확인하세요.")
    fallback = None
    for key, item in content.items():
        media = key.split(";")[0].lower().strip()
        if media == "application/json":
            return item
        if not request and media.endswith("+json") and fallback is None:
            fallback = item
    return fallback


def _schema(value):
    """Normalize a common 3.1 nullable union, only at schema positions.

    FastAPI emits anyOf [T, null]. Do not guess which member of a general
    union applies, or reinterpret an example object that happens to say anyOf.
    """
    if not isinstance(value, dict):
        invalid("입력과 응답의 schema를 확인하세요.")
    schema = dict(value)
    choices = schema.get("anyOf")
    if isinstance(choices, list) and len(choices) == 2 and {"type": "null"} in choices:
        other = choices[1] if choices[0] == {"type": "null"} else choices[0]
        annotations = {
            "anyOf",
            "title",
            "description",
            "default",
            "example",
            "examples",
            "readOnly",
            "writeOnly",
            "deprecated",
        }
        if isinstance(other, dict) and all(k in annotations or k.startswith("x-") for k in schema):
            schema.pop("anyOf")
            schema = {**other, **schema, "nullable": True}
            if isinstance(schema.get("enum"), list) and schema["enum"] and None not in schema["enum"]:
                schema["enum"] = [*schema["enum"], None]
    if isinstance(schema.get("properties"), dict):
        schema["properties"] = {k: _schema(child) for k, child in schema["properties"].items()}
    for key in ("items", "additionalProperties"):
        if isinstance(schema.get(key), dict):
            schema[key] = _schema(schema[key])
    return schema


def _input_details(schema, param):
    details = {}
    kind = kind_of(schema)
    rule = constraints(schema, kind)
    if rule:
        details["constraints"] = rule
    if schema.get("format") == "date":
        details["format"] = "date"
    hint = param.get("description") or schema.get("description")
    if hint:
        details["hint"] = string(hint, 1024)
    if "enum" in schema:
        if not isinstance(schema["enum"], list) or not schema["enum"]:
            invalid("enum에는 허용할 값을 하나 이상 지정하세요.")
        options = [v for v in schema["enum"] if v is not None]
        if not options:
            invalid("사용할 수 있는 선택값이 없습니다.")
        details["enum"] = options
        # OpenAPI 3.1 Schema.examples is an array of sample values. Only
        # Parameter.examples maps example names to labeled Example Objects.
        examples = param.get("examples")
        if schema is param or not isinstance(examples, dict):
            return details
        meanings = {}
        for entry in examples.values():
            if (
                isinstance(entry, dict)
                and entry.get("summary")
                and "value" in entry
                and entry["value"] in options
            ):
                meanings.setdefault(entry["value"], set()).add(string(entry["summary"], 180))
        aliases = [
            {"value": v, "text": next(iter(names))}
            for v, names in meanings.items()
            if len(names) == 1 and "" not in names
        ]
        if aliases:
            details["aliases"] = aliases
    return details


def _fields(schema, prefix=""):
    fields = []
    for key, prop in schema.get("properties", {}).items():
        if not isinstance(prop, dict):
            invalid("응답 필드 정의를 확인하세요.")
        if prop.get("writeOnly") is True:
            continue
        path = prefix + key
        kind = kind_of(prop)
        if kind == "object" and prop.get("properties"):
            fields.extend(_fields(prop, path + "."))
        else:
            fields.append({"path": path, "label": prop.get("title") or key, "type": kind})
            if nullable(prop):
                fields[-1]["nullable"] = True
    return fields


def _examples(container, schema):
    """OpenAPI Media Type / Parameter Objects and JSON Schema use different examples."""
    choices = []
    if "example" in container:
        choices.append(("", container["example"]))
    elif container.get("examples"):
        for name, sample in container["examples"].items():
            if not isinstance(sample, dict) or "value" not in sample:
                invalid("예시는 외부 주소 대신 examples 안의 value에 넣어 주세요.")
            choices.append((sample.get("summary") or name, sample["value"]))
    elif "example" in schema:
        choices.append(("", schema["example"]))
    elif isinstance(schema.get("examples"), list):
        choices.extend(("", sample) for sample in schema["examples"])
    if len(choices) > 32:
        invalid("요청 또는 응답의 예시를 32개 이내로 줄여 주세요.")
    for name, value in choices:
        string(name, 256)
        validate_json(value, maximum=6000, scrub=True)
    return choices


def _security(doc, op, budget):
    """Retain header *requirements*, never a credential or an account selection."""
    requirements = op.get("security", doc.get("security"))
    if requirements is None:
        return None
    if not isinstance(requirements, list):
        invalid("security를 목록으로 지정하세요.")
    schemes = doc.get("components", {}).get("securitySchemes", {})
    alternatives = []
    for requirement in requirements:
        if not isinstance(requirement, dict):
            invalid("security 항목을 확인하세요.")
        combined = []
        for name in requirement:
            rule = _expand(schemes.get(name), doc, budget)
            if not isinstance(rule, dict):
                invalid("security에 쓴 인증 방식을 components.securitySchemes에 정의하세요.")
            scheme = str(rule.get("scheme", "")).lower()
            if rule.get("type") == "http" and scheme in ("bearer", "basic"):
                combined.append({"header": "Authorization", "scheme": scheme})
            elif rule.get("type") == "apiKey" and rule.get("in") == "header":
                combined.append({"header": string(rule.get("name"), 100, required=True), "scheme": "apiKey"})
            else:
                invalid("이 인증 방식은 자동 설정할 수 없습니다. Bearer, Basic 또는 헤더 API 키를 확인하세요.")
        alternatives.append(combined)
    return alternatives


def _field(schema, where, wire, param, required):
    try:
        kind = kind_of(schema)
        if kind == "array" and "items" not in schema:
            invalid("목록에 들어갈 값의 자료형을 items에 지정하세요.")
        if where != "body" and (
            kind == "object"
            or kind == "array"
            and (
                where != "query"
                or param.get("explode") is False
                or kind_of(schema.get("items", {})) in ("object", "array")
                or nullable(schema.get("items", {}))
            )
        ):
            invalid("주소에는 단일 값 또는 반복 쿼리 목록(form, explode=true)만 사용할 수 있습니다.")
        if (
            SENSITIVE.search(wire)
            or EXAMPLE_SECRET.search(wire)
            or wire in ("__proto__", "prototype", "constructor")
        ):
            invalid("인증 정보나 예약된 이름은 보낼 값에 넣지 마세요.")
        if not schema or schema.get("format") in ("binary", "byte", "password") and kind == "string":
            invalid("schema에 전송할 값의 자료형을 명시하세요. 파일은 파일 API에서 설정하세요.")
        if schema.get("type") is None and not ("properties" in schema or "items" in schema):
            invalid("schema에 type을 지정해 주세요.")
        if not isinstance(required, bool):
            invalid("필수 여부는 true 또는 false로 지정하세요.")
        if where == "body" and "." in wire:
            invalid("점이 든 본문 이름은 중첩 경로와 구분할 수 없습니다.")
        details = _input_details(schema, param)
        if where != "body":
            # A missing query/header is omitted. JSON null cannot be encoded
            # as a distinct path/query/header value.
            rules = details.get("constraints", {})
            rules.pop("nullable", None)
            if kind == "array":
                rules["minItems"] = max(1, rules.get("minItems", 0))
            if not rules:
                details.pop("constraints", None)
        return {
            "name": wire,
            "wire_name": wire,
            "in": where,
            "type": kind,
            "label": schema.get("title") or (param.get("description") if param is not schema else None) or wire,
            "required": required,
            **details,
        }
    except WorkflowError as exc:
        invalid(f"{wire[:120]} · {exc.message}")


def _request(op, params, endpoint, security):
    inputs = []
    samples = {}
    for (where, wire), p in params.items():
        if where not in ("path", "query", "header"):
            invalid("이 입력 위치는 직접 등록에서 확인하세요.")
        # OpenAPI reserves content negotiation for the media types. The
        # transport owns these two headers and must never ask a user for them.
        if where == "header" and wire.lower() in ("content-type", "accept"):
            continue
        if where == "header" and (
            SENSITIVE.search(wire)
            or any(rule["header"].lower() == wire.lower() for option in security or [] for rule in option)
        ):
            invalid("인증 헤더는 parameters에서 빼고 securitySchemes에 전송 방식만 정의하세요.")
        if (
            p.get("style", {"query": "form", "path": "simple", "header": "simple"}[where])
            != {"query": "form", "path": "simple", "header": "simple"}[where]
            or p.get("allowReserved")
            or "content" in p
        ):
            invalid("지원하지 않는 파라미터 직렬화 방식입니다.")
        if where == "path" and (not p.get("required") or "{" + wire + "}" not in endpoint):
            invalid("필수 경로 변수 정의를 확인하세요.")
        schema = _schema(p.get("schema", {}))
        inputs.append(_field(schema, where, wire, p, p.get("required", False)))
        sample = _examples(p, schema)
        if sample:
            samples[where, wire] = sample[0][1]
    if set(re.findall(r"\{([^{}]+)\}", endpoint)) != {i["wire_name"] for i in inputs if i["in"] == "path"}:
        invalid("경로 변수의 파라미터 정의가 없습니다.")
    body = op.get("requestBody")
    examples = []
    options = {}
    if body is not None:
        content = _json_media(body["content"], request=True)
        if not content:
            invalid("요청 본문에 application/json 형식이 필요합니다. 다른 형식은 직접 등록에서 확인하세요.")
        schema = _schema(content.get("schema", {}))
        required = body.get("required", False)
        if not isinstance(required, bool):
            invalid("requestBody.required는 true 또는 false로 지정하세요.")
        examples = _examples(content, schema)
        if kind_of(schema) == "object" and schema.get("properties") and not nullable(schema):
            members = schema["properties"]
            keys = schema.get("required", [])
            if not isinstance(keys, list) or not all(isinstance(k, str) and k in members for k in keys):
                invalid("본문의 필수 항목을 properties에도 정의하세요.")
            if any(k in schema for k in ("minProperties", "maxProperties", "dependentRequired")):
                invalid("본문 전체의 속성 개수나 조건을 자동 설정할 수 없습니다.")
            if isinstance(schema.get("additionalProperties"), dict):
                invalid("가변 속성과 고정 속성이 있는 본문은 직접 설정해 주세요.")
            for key, prop in members.items():
                if prop.get("readOnly") is True:
                    continue
                field = _field(prop, "body", key, prop, required and key in keys)
                if not required and key in keys:
                    field["required_with_body"] = True
                inputs.append(field)
                sample = _examples({}, prop)
                if sample:
                    samples["body", key] = sample[0][1]
            for _, value in examples:
                if not isinstance(value, dict) or any(k not in members for k in value):
                    invalid("요청 예시의 이름과 본문 properties가 다릅니다. 전송할 항목을 모두 정의하세요.")
            if required:
                options["body_required"] = True
        else:
            field = _field(schema, "body", "body", body, required)
            field.update(whole_body=True, label=schema.get("title") or body.get("description") or "요청 본문")
            inputs.append(field)

    frequency = Counter(i["name"] for i in inputs)
    for inp in inputs:
        if frequency[inp["name"]] > 1:
            inp["name"] = inp["in"] + "_" + inp["name"]
    variants = []
    for title, obj in examples or [("", {})]:
        values = {}
        for inp in inputs:
            place, wire = inp["in"], inp["wire_name"]
            if place == "body" and examples:
                if inp.get("whole_body"):
                    values[inp["name"]] = obj
                elif wire in obj:
                    values[inp["name"]] = obj[wire]
            elif (place, wire) in samples:
                values[inp["name"]] = samples[place, wire]
        if values or examples:
            variants.append({"title": title, "values": values})
    return inputs, variants, options


def _responses(responses):
    if not isinstance(responses, dict) or not responses:
        invalid("응답 명세가 없습니다.")
    selected, examples, cases, statuses = None, [], [], []
    for code in sorted(responses):
        response = responses[code]
        if not isinstance(response, dict) or not re.fullmatch(r"[1-5](?:[0-9][0-9]|XX)|default", code):
            if code.startswith("x-"):
                continue
            invalid("응답 코드와 형식을 확인하세요.")
        media = _json_media(response.get("content", {}))
        success = code.startswith("2")
        choices = _examples(media, media.get("schema", {})) if media else []
        if success and media is not None and selected is None:
            selected, examples = media, choices
        status = {"code": code, "description": string(response.get("description", ""), 2048)}
        if not success and media and choices:
            props = media.get("schema", {}).get("properties", {})
            labels = {
                key: spec["title"]
                for key, spec in props.items()
                if isinstance(spec, dict) and isinstance(spec.get("title"), str)
            }
            if labels:
                status["labels"] = labels
        statuses.append(status)
        for name, value in choices:
            cases.append({"code": code, "title": name, "value": value})
    if len(cases) > 64:
        invalid("응답 예시를 64개 이내로 줄여 주세요.")
    schema = _schema((selected or {}).get("schema", {}))
    example = examples[0][1] if examples else None
    root = ""
    if kind_of(schema) == "array":
        schema = schema.get("items", {})
    elif isinstance(schema.get("properties"), dict):
        # One list inside an envelope (including data.items) defines rows.
        # Multiple sibling lists must be chosen by the author after the trial.
        arrays = [field["path"] for field in _fields(schema) if field["type"] == "array"]
        if len(arrays) == 1:
            array = schema
            for name in arrays[0].split("."):
                array = array["properties"][name]
            if array.get("items"):
                root, schema = arrays[0], array["items"]
    fields = _fields(schema)
    if schema and not fields and kind_of(schema) != "object":
        fields = [
            {"path": "$", "type": kind_of(schema), "root_value": True, "label": schema.get("title") or "결과"}
        ]
    return root, fields, example, cases, statuses


def _compile(doc, endpoint, method, item, op, source_url, budget):
    op = _expand(op, doc, budget)
    if (
        not isinstance(op, dict)
        or not endpoint.startswith("/")
        or endpoint.startswith("//")
        or re.search(r"[?#]", endpoint)
    ):
        invalid("호출 경로를 확인하세요.")
    servers = op.get("servers") or item.get("servers") or doc.get("servers") or []
    server = servers[0] if servers else {"url": "/"}
    base = string(server["url"], 4096)
    for param in re.findall(r"\{([^{}]+)\}", base):
        base = base.replace("{" + param + "}", string(server["variables"][param]["default"], required=True))
    if base.startswith("//"):
        invalid("서버 주소에 프로토콜을 명시하세요.")
    if source_url:
        base = urljoin(source_url, base)
    url = http_url(base.rstrip("/") + endpoint, relative=True)
    params = {}
    for pool in [item.get("parameters", []), op.get("parameters", [])]:
        local = set()
        for p in pool:
            p = _expand(p, doc, budget)
            key = (p["in"], p["name"])
            if key in local:
                invalid("중복된 요청 파라미터가 있습니다.")
            local.add(key)
            params[key] = p
    security = _security(doc, op, budget)
    inputs, variants, options = _request(op, params, endpoint, security)
    root, output_fields, example, cases, statuses = _responses(op.get("responses"))
    if security is not None:
        options["auth_requirements"] = security
    preview = {"request_examples": variants, "response_examples": cases, "statuses": statuses}
    if len(json.dumps(preview, ensure_ascii=False).encode()) > 384_000:
        invalid("예시가 너무 큽니다. 필요한 요청과 응답만 남겨 주세요.")
    return {
        "name": op.get("summary") or op.get("operationId") or method + " " + endpoint,
        "purpose": op.get("description") or op.get("summary") or method + " " + endpoint,
        "method": method,
        "url": url,
        **options,
        "preview": preview,
        "inputs": inputs,
        "result_path": root,
        "fields": output_fields,
        "example": example,
        "state": "deprecated" if op.get("deprecated") else "active",
        "operation_key": op.get("operationId") or "",
        "source_path": endpoint,
    }


def parse_document(text, source_url=""):
    doc = read_doc(text)
    operations = []
    ids = {}
    budget = [140000, 8_000_000]
    for endpoint, item in doc["paths"].items():
        if endpoint.startswith("x-"):
            continue
        if not isinstance(item, dict):
            invalid("paths의 경로 항목을 확인하세요.")
        if "$ref" in item:
            item = _expand(item, doc, budget)
        for method, op in item.items():
            method = method.upper()
            if method not in VERBS | {"TRACE", "QUERY"}:
                continue
            key = method + " " + endpoint
            try:
                if method not in VERBS:
                    invalid("지원하지 않는 요청 방식입니다.")
                result = _compile(doc, endpoint, method, item, op, source_url, budget)
                if result["operation_key"]:
                    op_id = result["operation_key"]
                    if not isinstance(op_id, str):
                        invalid("operationId를 확인하세요.")
                    if op_id in ids:
                        ids[op_id]["error"] = "중복된 operationId입니다."
                        invalid("중복된 operationId입니다.")
                    ids[op_id] = result
            except WorkflowError as exc:
                result = {"error": str(exc), "method": method, "source_path": endpoint, "name": key}
            except (AttributeError, TypeError, ValueError, KeyError, IndexError, RecursionError):
                result = {
                    "error": "이 기능의 파라미터·서버·응답 정의를 확인하세요.",
                    "method": method,
                    "source_path": endpoint,
                    "name": key,
                }
            result["key"] = key
            operations.append(result)
            if len(operations) > 1000:
                invalid("한 번에 1000개 이하의 API를 확인할 수 있습니다.")
    return {
        "openapi": doc["openapi"],
        "service_name": doc["info"]["title"],
        "service_version": doc["info"]["version"],
        "document_hash": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        "operations": operations,
    }
