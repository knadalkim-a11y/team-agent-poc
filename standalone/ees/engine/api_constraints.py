"""Small, data-only OpenAPI input rules shared by import, saved tools and execution."""

import math
from datetime import date
from functools import lru_cache

from .authoring import WorkflowError

TYPES = {"string", "number", "integer", "boolean", "object", "array"}
BOUNDS = ("minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum")
SIZES = ("minLength", "maxLength", "minItems", "maxItems")


def invalid(message):
    raise WorkflowError("api_invalid", message)


def matches(value, kind):
    return {
        "string": isinstance(value, str),
        "integer": type(value) is int,
        "number": type(value) in (int, float) and (type(value) is int or math.isfinite(value)),
        "boolean": type(value) is bool,
        "array": isinstance(value, list),
        "object": isinstance(value, dict),
        "null": value is None,
        "any": True,
    }.get(kind, False)


@lru_cache(maxsize=64)
def _pattern(source):
    # Rust's bounded regex engine is already shipped with FastAPI. Never run
    # expressions supplied by a document in Python re or a browser RegExp.
    from pydantic_core import SchemaError, SchemaValidator

    try:
        return SchemaValidator({"type": "str", "pattern": source, "regex_engine": "rust-regex"})
    except SchemaError:
        invalid("이 pattern은 지원하지 않습니다. 단순한 문자·숫자 형식으로 요청하세요.")


def kind_of(schema):
    if not isinstance(schema, dict):
        invalid("입력과 응답의 schema를 확인하세요.")
    kind = schema.get("type", "object" if "properties" in schema else "array" if "items" in schema else "string")
    if isinstance(kind, list):
        options = [k for k in kind if k != "null"]
        kind = options[0] if len(options) == 1 else None
    for option in (
        "oneOf",
        "anyOf",
        "allOf",
        "not",
        "if",
        "then",
        "else",
        "prefixItems",
        "patternProperties",
        "dependentRequired",
        "dependentSchemas",
        "contains",
        "unevaluatedProperties",
        "$dynamicRef",
    ):
        if option in schema:
            invalid(f"{option}은 자동 설정할 수 없습니다. 사용할 구조 하나를 명시해 주세요.")
    if not isinstance(kind, str) or kind not in TYPES:
        invalid("지원하지 않는 자료형입니다. 자료형 하나를 지정하세요.")
    return kind


def nullable(schema):
    return schema.get("nullable") is True or isinstance(schema.get("type"), list) and "null" in schema["type"]


def constraints(schema, kind, *, depth=0):
    """Whitelist validation keywords. Drop all source metadata and examples."""
    if not isinstance(schema, dict) or depth > 8:
        invalid("입력 구조가 너무 깊거나 형식이 올바르지 않습니다.")
    out = {}
    if nullable(schema) and (not schema.get("enum") or None in schema["enum"]):
        out["nullable"] = True
    if schema.get("uniqueItems") or any(
        k in schema for k in ("multipleOf", "minProperties", "maxProperties", "const")
    ):
        invalid("지원하지 않는 입력 제한이 있습니다. 명세의 허용값과 개수 조건을 확인하세요.")
    for key in SIZES:
        if key in schema:
            n = schema[key]
            if type(n) is not int or n < 0 or kind != ("array" if key.endswith("Items") else "string"):
                invalid(f"{key}의 형식과 자료형을 확인하세요.")
            out[key] = n
    for key in BOUNDS:
        if key not in schema:
            continue
        n = schema[key]
        if key.startswith("exclusive") and type(n) is bool:
            base = key[9:].lower()
            if not n:
                continue
            n = schema.get(base)
        if kind not in ("integer", "number") or not matches(n, "number"):
            invalid(f"{key}의 형식과 자료형을 확인하세요.")
        out[key] = n
    for low, high in (("minLength", "maxLength"), ("minItems", "maxItems"), ("minimum", "maximum")):
        if out.get(low, -math.inf) > out.get(high, math.inf):
            invalid("최솟값이 최댓값보다 큽니다.")
    if "pattern" in schema:
        value = schema["pattern"]
        if kind != "string" or not isinstance(value, str) or len(value) > 512:
            invalid("문자 입력의 pattern은 512자 이내로 지정하세요.")
        _pattern(value)
        out["pattern"] = value

    def child(s):
        t = kind_of(s)
        if "type" not in s and not ("properties" in s or "items" in s):
            invalid("목록이나 중첩된 속성에 type을 명시하세요.")
        info = {"type": t, **constraints(s, t, depth=depth + 1)}
        if s.get("format") == "date" and t == "string":
            info["format"] = "date"
        if "enum" in s:
            options = s["enum"]
            if not isinstance(options, list) or not options or len(options) > 256 or t in ("object", "array"):
                invalid("중첩된 선택값의 자료형과 개수를 확인하세요.")
            if not all(accepts(info, v) and (not isinstance(v, str) or len(v) <= 512) for v in options):
                invalid("중첩된 선택값과 입력 형식이 맞지 않습니다.")
            info["enum"] = options
        return info

    if "items" in schema:
        if kind != "array":
            invalid("목록에만 items를 지정하세요.")
        out["items"] = child(schema["items"])
    if kind == "object":
        props = schema.get("properties", {})
        required = schema.get("required", [])
        if not isinstance(props, dict) or len(props) > 256 or not isinstance(required, list):
            invalid("객체의 필수값과 속성을 확인하세요.")
        mapped = {}
        for name, field in props.items():
            if not isinstance(name, str) or not name or len(name) > 120 or not isinstance(field, dict):
                invalid("중첩된 속성 이름과 형식을 확인하세요.")
            if field.get("readOnly") is not True:
                mapped[name] = child(field)
        if not all(isinstance(k, str) and k in props for k in required):
            invalid("필수 속성을 properties에도 정의해 주세요.")
        if mapped:
            out["properties"] = mapped
        if any(k in mapped for k in required):
            out["required"] = [k for k in required if k in mapped]
        more = schema.get("additionalProperties", True)
        if more is False:
            out["additionalProperties"] = False
        elif more is not True:
            out["additionalProperties"] = child(more)
    elif any(key in schema for key in ("properties", "additionalProperties")):
        invalid("객체에만 properties를 지정하세요.")
    return out


def accepts(field, value):
    """Validate without coercion. An absent optional field is handled by the caller."""
    rules = field.get("constraints", field)
    kind = field["type"]
    if value is None and rules.get("nullable"):
        return True
    if not matches(value, kind) or field.get("enum") and value not in field["enum"]:
        return False
    if kind == "string":
        if field.get("format") == "date":
            try:
                if date.fromisoformat(value).isoformat() != value:
                    return False
            except ValueError:
                return False
        if "pattern" in rules and not _pattern(rules["pattern"]).isinstance_python(value):
            return False
        return rules.get("minLength", 0) <= len(value) <= rules.get("maxLength", math.inf)
    if kind in ("integer", "number"):
        return rules.get("minimum", -math.inf) <= value <= rules.get("maximum", math.inf) and rules.get(
            "exclusiveMinimum", -math.inf
        ) < value < rules.get("exclusiveMaximum", math.inf)
    if kind == "array":
        return rules.get("minItems", 0) <= len(value) <= rules.get("maxItems", math.inf) and (
            "items" not in rules or all(accepts(rules["items"], item) for item in value)
        )
    if kind == "object":
        required = rules.get("required", [])
        if isinstance(required, list) and any(key not in value for key in required):
            return False
        for key, item in value.items():
            child = rules.get("properties", {}).get(key, rules.get("additionalProperties", True))
            if child is False or isinstance(child, dict) and not accepts(child, item):
                return False
    return True
