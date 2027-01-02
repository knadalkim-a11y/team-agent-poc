"""Ordered, versioned read calls inside one GSOP task.

Each result belongs to (run, attempt, connection). Field references cross tasks
only through completed prerequisites. A fan-out zips fields of one source row,
never a Cartesian product or an implicit pick of the first row.
"""

import json
import unicodedata
from copy import deepcopy
from decimal import Decimal

from .. import workbooks
from . import api_http, attachments, response_files, routing, tables
from .api_binding import workflow_fields
from .authoring import WorkflowError, _fail
from .definition import IDENTIFIER, _dump

MAX_CONNECTIONS = 16
MAX_REQUESTS = 100
MAX_ITEMS = 1000
MAX_EVIDENCE = 480_000
FILE_PATHS = frozenset(f"@file/{i}" for i in range(response_files.MAX_FILES))


def _tuple_value(value):
    # JS previews use JSON numbers and compare objects independent of key order.
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, list):
        return [_tuple_value(v) for v in value]
    if isinstance(value, dict):
        return {k: _tuple_value(v) for k, v in sorted(value.items())}
    return value


def _text(value, size=240):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= size


def _id(key):
    return _text(key, 160) and bool(IDENTIFIER.fullmatch(key))


def _require(value, message, code="api_connection_invalid"):
    if not value:
        _fail(code, message)


def _compatible(origin, target):
    return origin == target or (origin == "integer" and target == "number")


def ordered_jobs(definition):
    nodes = definition["nodes"]
    root = next((n for n in nodes.values() if n.get("type") == "p"), {})
    return [
        job
        for stage in root.get("children", [])
        for job in nodes.get(stage, {}).get("children", [])
        if job in nodes
    ]


def gate_before(definition, job_id, conditions=None):
    """A requested human stop is enforced even for an unrelated next read."""
    sequential = definition.get("job_order") == "sequential"
    if not sequential and not any(
        j.get("api_connections") and j.get("human_confirmation", True)
        for j in definition["nodes"].values()
        if isinstance(j, dict)
    ):
        return None
    prior = None
    for key in ordered_jobs(definition):
        if key == job_id:
            return prior
        # Only the frozen factory decision False is excluded. Unknown still blocks.
        if conditions and conditions.get(key) is False:
            continue
        job = definition["nodes"][key]
        if sequential or job.get("api_connections") and job.get("human_confirmation", True):
            prior = key
    return None


def valid_file_ref(ref):
    if not (
        isinstance(ref, dict)
        and ref.keys() - {"selection"} == {"job_id", "connection_id", "field"}
        and _id(ref["job_id"])
        and _id(ref["connection_id"])
        and _text(ref["field"])
        and ref["field"] in FILE_PATHS
    ):
        return False
    if "selection" not in ref:
        return True
    choice = ref["selection"]
    if not isinstance(choice, dict):
        return False
    if choice.get("by") == "position":
        return (
            set(choice) == {"by", "index"}
            and type(choice["index"]) is int
            and 0 <= choice["index"] < response_files.MAX_FILES
        )
    return (
        choice.get("by") == "name"
        and set(choice) == {"by", "name"}
        and bool(response_files._filename(choice["name"]))
        and not api_http.contains_secret(choice["name"], assignments=True)
    )


def _public_text(text):
    return "\0" not in text and "[가림]" not in text and not api_http.contains_secret(text, assignments=True)


def _valid_join(source):
    parts = source["join"]
    if (
        set(source) != {"join", "separator"}
        or source["separator"] not in (" · ", ", ", " ", "\n", "")
        or not isinstance(parts, list)
        or not 1 <= len(parts) <= 8
    ):
        return False
    for part in parts:
        if not isinstance(part, dict):
            return False
        if set(part) == {"constant"}:
            if not _text(part["constant"], 1000) or not _public_text(part["constant"]):
                return False
        elif not (
            set(part) == {"job_id", "connection_id", "field"}
            and _id(part["job_id"])
            and _id(part["connection_id"])
            and _text(part["field"])
            and not part["field"].startswith("@file/")
            and not api_http.SECRET_NAME.search(part["field"])
        ):
            return False
    # Catch credentials split across adjacent literal fragments before saving a draft.
    text = source["separator"].join(part.get("constant", "…") for part in parts)
    return len({frozenset(part.items()) for part in parts}) == len(parts) and _public_text(text)


def _join_text(value):
    # The browser preview uses String(number), with ordinary decimal notation
    # between 1e-6 (inclusive) and 1e21 (exclusive). Do not round source values.
    if isinstance(value, float):
        if not value:
            return "0"
        if 1e-6 <= abs(value) < 1e21:
            return format(Decimal(str(value)), "f").removesuffix(".0")
        return str(value).replace("e-0", "e-")
    return api_http._wire(value)


def _joined(source, available):
    texts, rows = [], []
    for part in source["join"]:
        if "constant" in part:
            texts.append(part["constant"])
            continue
        data = available.get((part["job_id"], part["connection_id"]))
        _require(
            data and data["status"] == "succeeded" and len(data["items"]) == 1,
            "텍스트로 합칠 앞 작업의 결과는 한 건이어야 합니다.",
            "api_result_cardinality",
        )
        item = data["items"][0]
        value = item["row"].get(part["field"])
        _require(
            (
                type(value) is bool
                or api_http._matches(value, "number")
                or isinstance(value, str)
                and value.strip()
            ),
            "텍스트로 합칠 값이 없거나 형식이 다릅니다.",
            "api_result_missing",
        )
        text = _join_text(value)
        _require(_public_text(text), "가려진 값이나 인증 정보는 합칠 수 없습니다.", "secret_input_forbidden")
        texts.append(text)
        rows.append(item["id"])
    value = source["separator"].join(texts)
    _require(_public_text(value), "인증 정보를 입력에 사용할 수 없습니다.", "secret_input_forbidden")
    return value, rows


def _shape(job):
    links = job.get("api_connections")
    _require(
        job.get("type") == "j"
        and job.get("mode") == "tool"
        and job.get("result_block") == "human_confirm"
        and isinstance(links, list)
        and 1 <= len(links) <= MAX_CONNECTIONS,
        "조회 작업의 API 연결 형식을 확인하세요.",
    )
    _require(
        not any(
            k in job
            for k in (
                "api_binding",
                "tool_reference",
                "tool_contract_id",
                "shared_tool_id",
                "read_retry",
                "execution",
                "argument_bindings",
                "skills",
                "effect_criterion",
                "effect_job_id",
            )
        ),
        "기존 수행 방식과 API 연결을 동시에 지정할 수 없습니다.",
    )
    generated = job.get("connection_deps", [])
    _require(
        isinstance(generated, list) and all(_id(d) and d in job.get("deps", []) for d in generated),
        "연결한 선행 작업을 확인하세요.",
    )
    seen = set()
    for link in links:
        _require(
            isinstance(link, dict)
            and not set(link)
            - {
                "id",
                "operation_id",
                "version",
                "inputs",
                "outputs",
                "file_outputs",
                "filters",
                "match",
                "label",
                "per",
                "output_labels",
            }
            and _id(link.get("id"))
            and link["id"] not in seen
            and _id(link.get("operation_id"))
            and type(link.get("version")) is int
            and 0 < link["version"] <= 2147483647
            and isinstance(link.get("label", ""), str)
            and len(link.get("label", "")) <= 80,
            "연결 식별자와 API 판을 확인하세요.",
        )
        seen.add(link["id"])
        outputs = link.get("outputs")
        files = link.get("file_outputs", [])
        inputs = link.get("inputs")
        rules = link.get("filters", [])
        _require(
            isinstance(outputs, list)
            and len(outputs) <= 100
            and all(_text(p) for p in outputs)
            and len(outputs) == len(set(outputs))
            and isinstance(files, list)
            and len(files) <= response_files.MAX_FILES
            and all(_text(path) and path in FILE_PATHS for path in files)
            and len(files) == len(set(files))
            and isinstance(inputs, dict)
            and len(inputs) <= 100
            and isinstance(rules, list)
            and len(rules) <= 12
            and link.get("match", "all") in ("any", "all"),
            "입력, 결과와 선별 조건을 확인하세요.",
        )
        labels = link.get("output_labels", {})
        _require(
            isinstance(labels, dict)
            and set(labels) <= set(outputs) | set(files)
            and all(_text(label, 180) for label in labels.values()),
            "사용할 결과의 표시 이름을 확인하세요.",
        )
        for name, source in inputs.items():
            if isinstance(source, dict) and "join" in source:
                _require(_text(name) and _valid_join(source), "합칠 값 1~8개와 구분자를 확인하세요.")
                continue
            _require(
                _text(name)
                and isinstance(source, dict)
                and (
                    len(source) == 1
                    or (
                        "input" in source
                        and set(source) <= {"input", "inputStyle", "initialExample"}
                        and source.get("inputStyle", "text") in ("text", "single")
                        and type(source.get("initialExample", False)) is bool
                    )
                    or (
                        set(source) == {"input", "shared"}
                        and isinstance(source["shared"], dict)
                        and set(source["shared"]) == {"job_id", "connection_id", "name", "label"}
                        and all(_id(source["shared"][k]) for k in ("job_id", "connection_id"))
                        and all(_text(source["shared"][k]) for k in ("name", "label"))
                    )
                )
                and (
                    "constant" in source
                    or _id(source.get("input"))
                    or "result" in source
                    or "table" in source
                    or "files" in source
                ),
                "입력별로 사용할 값을 하나씩 설정하세요.",
            )
            if "files" in source:
                refs = source["files"]
                _require(
                    isinstance(refs, list)
                    and 1 <= len(refs) <= 3
                    and all(valid_file_ref(ref) for ref in refs)
                    and len({_dump(ref) for ref in refs}) == len(refs),
                    "앞 작업에서 보낼 파일을 순서대로 1~3개 선택하세요.",
                )
            if "table" in source:
                ref = source["table"]
                _require(
                    isinstance(ref, dict)
                    and set(ref) == {"input", "field", "mode"}
                    and _id(ref["input"])
                    and _id(ref["field"])
                    and ref["mode"] in ("one", "each", "batch"),
                    "표의 입력, 열과 전달 방법을 선택하세요.",
                )
            if "result" not in source:
                continue
            ref = source["result"]
            _require(
                isinstance(ref, dict)
                and set(ref) - {"fallback98"} == {"job_id", "connection_id", "field", "mode"}
                and (
                    "fallback98" not in ref
                    or (
                        isinstance(ref["fallback98"], dict)
                        and set(ref["fallback98"]) == {"job", "input", "label"}
                        and ref["fallback98"]["job"] == ref.get("job_id")
                        and _id(ref["fallback98"]["input"])
                        and _text(ref["fallback98"]["label"], 180)
                        and ref.get("mode") in ("each", "one")
                    )
                )
                and _id(ref["job_id"])
                and _id(ref["connection_id"])
                and _text(ref["field"])
                and ref["mode"] in ("one", "each", "batch"),
                "결과 출처와 전달 방식을 확인하세요.",
            )
        if "per" in link:
            _require(
                link["per"] in ("row", "unique")
                and any(
                    (src.get("result") or src.get("table", {})).get("mode") == "each" for src in inputs.values()
                ),
                "각 행을 반복할 때만 조회 단위를 선택할 수 있습니다.",
            )
        for rule in rules:
            _require(
                isinstance(rule, dict)
                and _text(rule.get("field"))
                and _text(rule.get("op"))
                and (
                    set(rule) == {"field", "op"}
                    if rule["op"] in ("empty", "exists")
                    else set(rule) == {"field", "op", "value"}
                    or (set(rule) == {"field", "op", "other"} and _text(rule["other"]))
                ),
                "선별할 항목과 비교할 값을 확인하세요.",
            )


def shape_error(job):
    try:
        _shape(job)
    except WorkflowError as exc:
        return exc.message
    return ""


def _validate_fields(job, link, op, ports, eligible):
    _require(
        api_http.is_read(op) or attachments.analysis(op),
        "변경 API는 별도 변경 요청 작업에 연결해 주세요.",
    )
    output = {f["path"]: f["type"] for f in workflow_fields(op) if f["path"] in link["outputs"]}
    _require(len(output) == len(link["outputs"]), "API 버전에 없는 결과 항목입니다.")
    requested = link.get("file_outputs", [])
    for field in response_files.output_fields(op):
        if field["path"] in requested:
            ports[(job["id"], link["id"], field["path"])] = field
    _require(
        all((job["id"], link["id"], path) in ports for path in requested),
        "API 버전에 없는 파일입니다. 응답 파일 설정을 확인하세요.",
    )
    fields = {p["name"]: p for p in op["inputs"]}
    _require(
        set(link["inputs"]) <= set(fields)
        and all(not f["required"] or name in link["inputs"] for name, f in fields.items()),
        "API 필수 입력과 버전을 확인하세요.",
    )
    api_http.check_body(fields, link["inputs"])
    local = {v["id"]: v["type"] for v in job.get("inputs", []) if "columns" not in v}
    repeat = None
    for name, src in link["inputs"].items():
        target = fields[name]["type"]
        if "join" in src:
            ok = (
                target == "string"
                and fields[name].get("in") != "file"
                and all(
                    part["job_id"] in eligible
                    and part["job_id"] != job["id"]
                    and ports.get((part["job_id"], part["connection_id"]), {}).get(part["field"])
                    in ("string", "integer", "number", "boolean")
                    for part in src["join"]
                    if "job_id" in part
                )
            )
        elif "files" in src:
            _require(
                fields[name].get("in") == "file" and attachments.analysis(op) and not workbooks.registered(op),
                "앞 작업의 응답 파일은 파일 분석 API의 첨부 항목에만 연결할 수 있습니다.",
            )
            variable = False
            for ref in src["files"]:
                field = ports.get((ref["job_id"], ref["connection_id"], ref["field"]))
                _require(
                    ref["job_id"] in eligible and ref["job_id"] != job["id"] and field,
                    "앞 작업에서 받을 응답 파일을 먼저 선택하세요.",
                )
                if selection := ref.get("selection"):
                    _require(
                        field["array"] and (selection["by"] != "name" or field["has_name"]),
                        "파일 목록에서 선택할 이름 또는 순서를 확인하세요.",
                    )
                else:
                    variable |= field["array"]
            parts = op.get("request_settings", {}).get("file_parts", [])
            ok = not parts or len(parts) == len(src["files"]) or variable and len(parts) > len(src["files"])
        elif fields[name].get("in") == "file":
            ok = any(
                f.get("type") == "files" and f.get("purpose") == "analysis" and src.get("input") == f["id"]
                for f in job.get("inputs", [])
            )
            if ref := src.get("result"):
                ok = (
                    workbooks.registered(op)
                    and ref["mode"] == "one"
                    and not ref.get("fallback98")
                    and (ref["job_id"] == job["id"] or ref["job_id"] in eligible)
                    and ports.get((ref["job_id"], ref["connection_id"]), {}).get(ref["field"]) == "file"
                )
            elif ok and workbooks.registered(op):
                match = next(f for f in job["inputs"] if f["id"] == src["input"])
                ok = match.get("max_files") == 1 and set(match.get("extensions", [])) <= {"csv", "xlsx"}
        elif "constant" in src:
            value = src["constant"]
            ok = api_http.valid_input(fields[name], value) and (not isinstance(value, str) or bool(value.strip()))
        elif "input" in src:
            ok = local.get(src["input"]) in {
                "string": ("text", "single", "datetime"),
                "number": ("number",),
                "integer": ("number",),
                "array": ("list", "multi"),
                "boolean": ("boolean",),
                "object": ("json_object",),
            }.get(target, ())
        elif "table" in src:
            ref = src["table"]
            column = next(
                (
                    c
                    for f in job.get("inputs", [])
                    if f["id"] == ref["input"]
                    for c in f.get("columns", [])
                    if c["key"] == ref["field"]
                ),
                None,
            )
            ok = column and (target == "array" if ref["mode"] == "batch" else _compatible(column["type"], target))
            if ref["mode"] == "each":
                key = (None, ref["input"])
                _require(repeat in (None, key), "반복할 입력은 같은 표의 열을 선택하세요.")
                repeat = key
        else:
            ref = src["result"]
            key = (ref["job_id"], ref["connection_id"])
            source = ports.get(key, {}).get(ref["field"])
            _require(
                (ref["job_id"] == job["id"] or ref["job_id"] in eligible) and source and source != "file",
                "앞선 작업 또는 현재 작업의 앞쪽 API에서 사용할 결과를 선택하세요.",
            )
            ok = (
                target == "array" and source not in ("array", "object")
                if ref["mode"] == "batch"
                else _compatible(source, target)
            )
            if back := ref.get("fallback98"):
                ok = ok and local.get(back["input"]) in {
                    "string": ("text", "single"),
                    "integer": ("number",),
                    "number": ("number",),
                    "boolean": ("boolean",),
                }.get(target, ())
            if ref["mode"] == "each":
                _require(repeat in (None, key), "반복할 입력은 같은 목록에서 선택하세요.")
                repeat = key
        _require(ok, "입력과 결과의 자료형을 확인하세요.")
    if attachments.analysis(op):
        _require(repeat is None, "원본 파일은 분석 한 번에만 전달하세요.")
    if requested:
        _require(repeat is None and not link.get("filters"), "응답 파일은 한 번의 조회에서 선별 없이 받으세요.")
    for rule in link.get("filters", []):
        kind = output.get(rule["field"])
        op_name = rule["op"]
        _require(
            kind
            and kind not in ("array", "object")
            and (
                op_name in ("empty", "exists", "eq", "neq")
                or kind == "string"
                and op_name == "contains"
                or kind in ("integer", "number")
                and op_name in ("gt", "gte", "lt", "lte")
            ),
            "선별할 결과의 자료형과 비교 방법을 확인하세요.",
        )
        if "other" in rule:
            _require(_compatible(output.get(rule["other"]), kind), "비교할 두 항목의 자료형을 확인하세요.")
        if "value" in rule:
            _require(api_http._matches(rule["value"], kind), "비교 기준의 자료형을 확인하세요.")
    if workbooks.registered(op) and "report" in output:
        output["report"] = "file"
    ports[(job["id"], link["id"])] = output


def _label(text):
    return "".join(unicodedata.normalize("NFKC", text).lower().split())


def _provided(link, operation):
    for field in workflow_fields(operation):
        path = field["path"]
        if path in link["outputs"]:
            yield path, {_label(field["label"]), _label(link.get("output_labels", {}).get(path, field["label"]))}
    for field in response_files.output_fields(operation):
        path = field["path"]
        if path in link.get("file_outputs", []):
            yield path, {_label(field["label"]), _label(link.get("output_labels", {}).get(path, field["label"]))}


def _needed(job):
    manual = {_label(v) for v in job.get("manual_outputs", [])} if job.get("human_confirmation") else set()
    return {_label(v): v for v in job.get("requested_outputs", []) if _label(v) not in manual}


def required_output_error(job, resolved):
    """Only selected fields on resolved, authorized versions can cover a requirement."""
    needed = _needed(job)
    if not needed:
        return None
    supplied = {k for link, op in resolved for _, labels in _provided(link, op) for k in labels}
    missing = [v for key, v in needed.items() if key not in supplied]
    if missing:
        return f"{job['name']} · 필요한 결과를 연결하거나 직접 확인으로 지정하세요 · {', '.join(missing)}"
    return None


def check_read_outputs(job, result, responses):
    """Keep a genuine zero-row read distinct from rows with missing required values."""
    needed = _needed(job)
    if not needed or result.get("status") != "succeeded":
        return result
    incomplete = set()
    provided = set()
    for link, op, items in responses:
        if not items:
            continue
        for key, labels in _provided(link, op):
            if not needed.keys() & labels:
                continue
            if key in link.get("file_outputs", []):
                # Selected originals are required on every successful HTTP capture.
                provided.update(labels)
                continue
            if any(item["row"].get(key) is None or not str(item["row"][key]).strip() for item in items):
                incomplete.update(labels)
            else:
                provided.update(labels)
    gaps = [label for k, label in needed.items() if k in incomplete and k not in provided]
    if gaps:
        return {
            **result,
            "status": "failed",
            "completeness": "unknown",
            "error": {"code": "api_result_missing", "message": "비어 있는 필수 결과 · " + ", ".join(gaps)},
        }
    return result


def _list_result(op):
    """Mirror the list shapes in api_http._project_rows. A dotted path can select one record."""
    path = op.get("result_path") or ""
    if "[]" in path:
        return True
    # Legacy operations can point at a list without an explicit [] segment.
    # Without a sample, the live comparison still requires exactly one row.
    value = op.get("example")
    for key in path.split(".") if path else ():
        if not isinstance(value, dict):
            return False
        value = value.get(key)
    return isinstance(value, list)


def errors(service, db, groups, definition, *, previous=None, for_new=False, overrides=None, execution_jobs=None):
    """Pin, authorize and type-check both endpoints on save, publish and run."""
    result = []
    ports = {}
    multiple = set()
    for job_id in ordered_jobs(definition):
        if execution_jobs is not None and job_id not in execution_jobs:
            continue
        job = definition["nodes"][job_id]
        # Unresolved requirements belong in drafts. A publication needs selected
        # fields from pinned operations or an explicit hand-off to a person.
        if "api_connections" not in job:
            # The detailed editor resolves single API bindings in binding_errors.
            if not for_new and "api_binding" not in job and (issue := required_output_error(job, [])):
                result.append(issue)
            continue
        resolved = []
        try:
            _shape(job)
            eligible = service._work_prerequisite_jobs(definition, job_id)
            earlier = (previous or {}).get("nodes", {}).get(job_id, {}).get("api_connections", [])
            old = {(c["id"], c["operation_id"], c["version"]) for c in earlier}
            for link in job["api_connections"]:
                key = (link["operation_id"], link["version"])
                op = (overrides or {}).get(key)
                if op is None:
                    op = service.api_catalog.resolve(
                        db, *key, groups=groups, for_new=for_new and (link["id"], *key) not in old
                    )
                shared = list(routing.shared_fields(definition["nodes"], job))
                effective = {**job, "inputs": [*job.get("inputs", []), *shared]} if shared else job
                _validate_fields(effective, link, op, ports, eligible)
                if _list_result(op) or any(
                    (src.get("result") or src.get("table") or {}).get("mode") == "each"
                    for src in link["inputs"].values()
                ):
                    multiple.add((job_id, link["id"]))
                resolved.append((link, op))
            routing.validate_types(job, ports, definition["nodes"], multiple)
            if not for_new and (issue := required_output_error(job, resolved)):
                result.append(issue)
        except WorkflowError as exc:
            result.append(f"{job['name']} · {exc.message}")
    return result


def _compare(rule, row):
    value = row.get(rule["field"])
    op = rule["op"]
    if op == "empty":
        return value is None or value == ""
    if op == "exists":
        return value is not None and value != ""
    other = row.get(rule["other"]) if "other" in rule else rule["value"]
    if value is None or other is None:
        return False
    if op == "contains":
        return other.lower() in value.lower()
    if op == "eq":
        return value == other
    if op == "neq":
        return value != other
    if op == "gt":
        return value > other
    if op == "gte":
        return value >= other
    if op == "lt":
        return value < other
    if op == "lte":
        return value <= other
    _fail("api_connection_invalid", "선별 조건을 확인하세요.")


def _keep(link, row):
    rules = link.get("filters")
    return not rules or (any if link.get("match") == "any" else all)(_compare(rule, row) for rule in rules)


def source_key(connection_id, name, index=None):
    return _dump([connection_id, name] if index is None else [connection_id, name, index])


class ReadGroup:
    def __init__(self, runtime, job):
        self.runtime = runtime
        self.service = runtime.service
        self.job = job
        self.links = job["api_connections"]
        self.references = [runtime._api_reference(link) for link in self.links]
        self.records = []
        self.sources = {}
        self.previous = {}
        self.received = {}
        self.criteria = {}
        self.criteria_inputs = {}
        self.prefix = []
        self.resume_id = None
        self.single = False

    def resolve(self, db, actor, groups):
        operations = []
        for ref in self.references:
            op = self.runtime._api_operation(db, ref, groups)
            _require(
                api_http.is_read(op) or attachments.analysis(op),
                "변경 요청은 별도로 승인해 주세요.",
                "request_confirmation_required",
            )
            api_http.authorize_service(op, actor)
            operations.append(op)
        return operations

    def collect(self, db, run):
        """Capture each authorized predecessor once. Caller checks its current ACL before any send."""
        from .authoring import _hash

        snapshot = json.loads(run["snapshot"])
        deps = self.service._work_prerequisite_jobs(
            snapshot["definition"], self.job["id"], snapshot.get("condition_results")
        )
        records = {}
        self.criteria_inputs = json.loads(run["inputs"])
        sources = [
            (link, name, src["result"], None)
            for link in self.links
            for name, src in link["inputs"].items()
            if "result" in src and src["result"]["job_id"] != self.job["id"]
        ]
        sources.extend(
            (link, name, ref, index)
            for link in self.links
            for name, src in link["inputs"].items()
            for index, ref in enumerate(src.get("files", src.get("join", [])))
            if "job_id" in ref
        )
        sources.extend((None, None, ref, None) for ref in routing.operands(self.job) if ref["kind"] == "previous")
        for link, name, ref, index in sources:
            job = ref["job_id"]
            _require(job in deps, "입력 출처가 선행 작업이 아닙니다.", "result_binding_invalid")
            if ref.get("fallback98") and job in snapshot.get("path", {}).get("handled", []):
                # Only the server-recorded failure edge authorizes this fallback.
                continue
            if job not in records:
                row = db.execute(
                    """SELECT a.*, j.status AS business_status FROM work_jobs j JOIN work_attempts a
                    ON a.id=j.current_attempt AND a.run_id=j.run_id AND a.job_id=j.job_id
                    WHERE j.run_id=? AND j.job_id=?""",
                    (run["id"], job),
                ).fetchone()
                _require(
                    row and row["business_status"] == "completed" and row["status"] == "succeeded",
                    "앞선 작업의 결과를 먼저 확인하세요.",
                    "confirmed_result_required",
                )
                previous = json.loads(row["result"])
                _require(
                    previous.get("completeness") in ("complete", "empty"),
                    "조회가 끝난 결과만 전달할 수 있습니다.",
                    "complete_result_required",
                )
                _require(
                    json.loads(row["inputs"]) == self.service._work_snapshot(db, run, job)["inputs"]
                    and self.service._work_sources_current(db, run, json.loads(row["snapshot"])),
                    "앞선 작업의 입력이 변경되었습니다.",
                    "result_source_changed",
                )
                records[job] = (
                    dict(row),
                    _hash(previous),
                    {v["id"]: v for v in previous.get("connections", [])},
                )
            record, fingerprint, items = records[job]
            link_id = ref["connection_id"]
            data = items.get(link_id)
            _require(
                data
                and data["status"] in ("succeeded", "skipped")
                and ref["field"]
                in (data.get("files", {}) if ref["field"] in FILE_PATHS else data["field_labels"]),
                "입력으로 사용할 결과를 찾을 수 없습니다.",
                "result_binding_invalid",
            )
            if link is None:
                # Compare against the prior lookup without sending it to this API.
                self.criteria[(job, link_id)] = data
                continue
            self.previous[(job, link_id)] = routing.selected(
                json.loads(run["snapshot"]), job, link_id, self.job["id"], data
            )
            self.sources[source_key(link["id"], name, index)] = {
                **ref,
                "name": name,
                "target_id": link["id"],
                "attempt_id": record["id"],
                "result_hash": fingerprint,
            }
        self.records = [row for row, _, _ in records.values()]

    def prepare(self, db, run, actor_id, requested, options):
        """Pin one eligible use, or resume the remaining reads of this job.

        Called inside the attempt transaction, after request-id replay. The
        client supplies an id only, never cached rows, a cursor or arguments.
        """
        prior = db.execute(
            """SELECT a.* FROM work_jobs j JOIN work_attempts a
            ON a.id=j.current_attempt AND a.run_id=j.run_id AND a.job_id=j.job_id
            WHERE j.run_id=? AND j.job_id=? AND j.status='api_pending'""",
            (run["id"], self.job["id"]),
        ).fetchone()
        if prior:
            before = json.loads(prior["snapshot"])
            current = self.service._work_snapshot(db, run, self.job["id"])
            saved = json.loads(prior["result"])
            prefix = saved.get("connections", [])
            _require(
                prior["actor_id"] == actor_id,
                "앞 API를 수행한 담당자만 계속할 수 있습니다.",
                "evidence_access_required",
            )
            _require(
                prior["status"] == "api_pending"
                and saved.get("status") == "api_pending"
                and self.runtime._retry_sources_match(db, run, current, before, prior["id"])
                and before.get("argument_sources") == self.sources
                and {k: x.get("source") for k, x in before.get("options", {}).items()}
                == {k: x.get("source") for k, x in (options or {}).items()}
                and 0 < len(prefix) < len(self.links)
                and saved.get("next_connection_id") == self.links[len(prefix)]["id"]
                and all(
                    row.get("status") in ("succeeded", "skipped")
                    and all(row.get(key) == link[key] for key in ("id", "operation_id", "version"))
                    for row, link in zip(prefix, self.links)
                ),
                "앞 API의 입력이나 결과가 변경되었습니다. 작업을 다시 확인하세요.",
                "result_source_changed",
            )
            self.prefix = prefix
            self.resume_id = prior["id"]
        if requested is not None:
            _require(
                self.links[len(self.prefix)]["id"] == requested,
                "현재 순서의 API만 수행할 수 있습니다. 작업 흐름에서 다음 API를 선택하세요.",
                "api_order_required",
            )
            self.single = True

    def sends_file(self):
        files = {
            f["id"] for f in self.job.get("inputs", []) if f["type"] == "files" and f.get("purpose") == "analysis"
        }
        pending = self.links[len(self.prefix) :]
        return any(
            "files" in source or source.get("input") in files
            for link in (pending[:1] if self.single else pending)
            for source in link["inputs"].values()
        )

    def guard(self, db, actor, groups, attempt):
        run = self.service._work_run(db, actor, groups, attempt["run_id"], write=True)
        before = attempt["snapshot"]
        now = self.service._work_snapshot(db, run, self.job["id"])
        _require(
            now["inputs"] == before["inputs"]
            and now.get("deadline_source") == before.get("deadline_source")
            and self.service._work_sources_current(db, run, before),
            "입력이나 선행 판정이 변경되어 조회를 멈췄습니다.",
            "result_source_changed",
        )
        self.runtime._guard_claim(db, actor, attempt)
        for ref in before.get("source_references", []):
            if ref in self.references:
                continue
            op = self.service.api_catalog.resolve(
                db, ref["tool_id"], ref["version"], groups=groups, evidence=True
            )
            api_http.authorize_service(op, actor)
        return self.resolve(db, actor, groups)

    def arguments(self, link, op, available, inputs, remaining):
        fixed = {}
        repeat = {}
        origins = {}
        fields = {p["name"]: p for p in op["inputs"]}
        empty = False
        for name, src in link["inputs"].items():
            if "constant" in src:
                fixed[name] = deepcopy(src["constant"])
            elif "join" in src:
                fixed[name], origins[name] = _joined(src, available)
            elif "files" in src:
                selected = []
                for ref in src["files"]:
                    source = available[(ref["job_id"], ref["connection_id"])]
                    items = attachments.selected_response(ref, source["files"][ref["field"]])
                    expected = attachments._response_field(ref["job_id"], ref["connection_id"], ref["field"])
                    _require(
                        all(item["field_id"] == expected for item in items),
                        "응답 파일의 출처를 확인하세요.",
                        "file_invalid",
                    )
                    selected.extend(items)
                # Fail before recording a request when distinct selectors resolve to the same file.
                attachments.check_response_selection(selected)
                fixed[name] = selected
            elif "input" in src:
                value = inputs.get(src["input"])
                field = fields[name]
                explicit_null = (
                    value is None
                    and src["input"] in inputs
                    and field.get("in") == "body"
                    and field.get("constraints", {}).get("nullable") is True
                )
                if (
                    field.get("required") is False
                    and not explicit_null
                    and (value is None or isinstance(value, str) and not value.strip())
                ):
                    # An omitted field differs from explicit JSON null, false and zero.
                    continue
                _require(src["input"] in inputs, "실행할 때 사용할 값을 입력하세요.", "api_input_required")
                fixed[name] = value
            else:
                if "table" in src:
                    ref = src["table"]
                    field = next(v for v in self.job["inputs"] if v["id"] == ref["input"])
                    source = tables.source(field, inputs.get(field["id"]))
                    _require(source, "표의 행과 입력 형식을 다시 확인하세요.", "table_input_required")
                else:
                    ref = src["result"]
                    source = available.get((ref["job_id"], ref["connection_id"]))
                    if (back := ref.get("fallback98")) and (not source or not source.get("items")):
                        _require(back["input"] in inputs, "대체 입력을 확인하세요.", "api_input_required")
                        fixed[name] = inputs[back["input"]]
                        origins[name] = []
                        continue
                _require(
                    source and source["status"] in ("succeeded", "skipped"),
                    "먼저 조회에 성공한 결과를 선택하세요.",
                )
                rows = source["items"]
                if not rows:
                    empty = True
                    continue
                vals = [r["row"].get(ref["field"]) for r in rows]
                _require(
                    all(v is not None and v != "" for v in vals),
                    "사용할 결과가 비어 있습니다. 조건을 확인하세요.",
                    "api_result_missing",
                )
                origins[name] = [r["id"] for r in rows]
                if ref["mode"] == "batch":
                    fixed[name] = vals
                elif ref["mode"] == "each":
                    repeat[name] = vals
                else:
                    _require(
                        len(vals) == 1,
                        "한 건씩 반복하거나 결과를 한 건으로 좁혀 주세요.",
                        "api_result_cardinality",
                    )
                    fixed[name] = vals[0]
        if empty:
            return []
        count = len(next(iter(repeat.values()))) if repeat else 1
        _require(
            all(len(r) == count for r in repeat.values()),
            "한 작업에서 100회까지 조회할 수 있습니다. 선별 조건을 좁혀 주세요.",
            "api_call_limit",
        )
        # The whole tuple is one request. Retain every contributing row ID, including
        # duplicates, in first-seen order. Older links always keep row semantics.
        batches = {}
        for index in range(count):
            key = (
                _dump([_tuple_value(vs[index]) for vs in repeat.values()])
                if link.get("per") == "unique"
                else index
            )
            batches.setdefault(key, []).append(index)
            _require(
                len(batches) <= remaining,
                "한 작업에서 100회까지 조회할 수 있습니다. 선별 조건을 좁혀 주세요.",
                "api_call_limit",
            )
        calls = []
        for indexes in batches.values():
            i = indexes[0]
            values = {**fixed, **{k: vs[i] for k, vs in repeat.items()}}
            api_http.check_body(fields, values)
            _require(
                all(api_http.valid_input(fields[k], v) for k, v in values.items()),
                "연결한 값의 자료형을 확인하세요.",
                "api_input_type",
            )
            calls.append(
                (values, {k: ([ids[j] for j in indexes] if k in repeat else ids) for k, ids in origins.items()})
            )
        return calls

    def save_received(self, db, actor, run_id, result):
        """Called only under the final claim, ACL and source checks in the completion transaction."""
        for data in result["connections"]:
            if capture := self.received.get(data["id"]):
                data["files"] = attachments.save_response(db, actor, run_id, self.job["id"], data["id"], capture)
        _require(
            len(_dump(result).encode()) <= MAX_EVIDENCE,
            "결과가 너무 많습니다. 조회 범위를 좁혀 주세요.",
            "api_response_too_large",
        )

    async def invoke(self, actor, attempt):
        from .operations import clean

        available = dict(self.previous)
        history = []
        result = {
            "source": "api_connections",
            "status": "succeeded",
            "completeness": "empty",
            "connections": history,
            "items": [],
            "count": 0,
            "call_count": 0,
        }
        if self.prefix:
            result.update(continued_from=self.resume_id, reused_connections=len(self.prefix))
        responses = []
        for pos, link in enumerate(self.links):
            actor, _, groups = await self.runtime._actor(actor)
            with self.service._db() as db:
                op = self.guard(db, actor, groups, attempt)[pos]
            if pos < len(self.prefix):
                data = self.prefix[pos]
                history.append(data)
                result["call_count"] += len(data["requests"])
                result["count"] += data["count"]
                if data["count"]:
                    result["completeness"] = "complete"
                available[(self.job["id"], link["id"])] = data
                responses.append((link, op, data["items"]))
                continue
            data = {
                "id": link["id"],
                "operation_id": op["id"],
                "version": op["version"],
                "name": link.get("label") or op["name"],
                "status": "succeeded",
                "count": 0,
                "received": 0,
                "requests": [],
                "items": [],
                "field_labels": {
                    key: link.get("output_labels", {}).get(
                        key, next(f["label"] for f in op["fields"] if f["path"] == key)
                    )
                    for key in link["outputs"]
                },
                **({"per": link["per"]} if "per" in link else {}),
                **({"unit": op["unit"]} if op.get("unit") else {}),
                "input_labels": {f["name"]: f["label"] for f in op["inputs"]},
            }
            history.append(data)
            if paths := link.get("file_outputs"):
                data["file_labels"] = {
                    field["path"]: link.get("output_labels", {}).get(field["path"], field["label"])
                    for field in response_files.output_fields(op)
                    if field["path"] in paths
                }
            try:
                calls = self.arguments(
                    link, op, available, attempt["snapshot"]["inputs"], MAX_REQUESTS - result["call_count"]
                )
            except WorkflowError as exc:
                # No HTTP request was sent for this connection. Preserve the earlier,
                # authorized calls. The final ACL and source checks still apply.
                data["status"] = "failed"
                return {**result, "status": "failed", "completeness": "unknown", "error": {"code": exc.code}}
            if not calls:
                data["status"] = "skipped"
            for index, (values, origins) in enumerate(calls, 1):
                if index > 1:
                    actor, _, groups = await self.runtime._actor(actor)
                    with self.service._db() as db:
                        op = self.guard(db, actor, groups, attempt)[pos]
                request_id = f"{pos + 1}.{index}"
                meta = {
                    "id": request_id,
                    "values": clean(values),
                    "source_rows": origins,
                    "received": 0,
                    "count": 0,
                }
                if "per" in link:
                    # All repeating inputs share the same row axis. A batch or scalar
                    # input may have a different origin and must not affect the count.
                    first = next(
                        k
                        for k, src in link["inputs"].items()
                        if (src.get("result") or src.get("table", {})).get("mode") == "each"
                    )
                    meta["source_count"] = len(origins[first])
                result["call_count"] += 1
                data["requests"].append(meta)
                try:
                    capture = response_files.capture_for(op, link.get("file_outputs", []))
                    receiving = {"capture": capture} if capture else {}
                    if workbooks.registered(op):
                        reply = clean(
                            await attachments.checklist(
                                self.service, actor, attempt["run_id"], self.job, link, op, values
                            )
                        )
                        meta["transfer99"] = reply.pop("transfer99")
                    elif file := attachments.file_field(op):
                        source = link["inputs"][file["name"]]
                        with self.service._db() as db:
                            if "files" in source:
                                parts = attachments.response_parts(
                                    db, actor, attempt["run_id"], values[file["name"]]
                                )
                            else:
                                field = next(f for f in self.job["inputs"] if f["id"] == source["input"])
                                parts = attachments.for_send(
                                    db, actor, attempt["run_id"], field, values[file["name"]]
                                )
                        reply = clean(
                            await api_http.invoke_analysis(op, values, actor, parts, link["outputs"], **receiving)
                        )
                    else:
                        reply = clean(
                            await api_http.invoke_http(op, values, actor, outputs=link["outputs"], **receiving)
                        )
                except WorkflowError as exc:
                    reply = {
                        "status": "unknown" if exc.code == "api_io_unknown" else "failed",
                        "error": {"code": exc.code},
                    }
                meta["status"] = reply.get("status", "unknown")
                if "http_status" in reply:
                    meta["http_status"] = reply["http_status"]
                if meta["status"] != "succeeded" or reply.get("completeness") not in ("complete", "empty"):
                    state = "unknown" if meta["status"] == "unknown" else "failed"
                    error = reply.get("error") or {}
                    code = error.get("code") if isinstance(error, dict) else None
                    meta["status"] = data["status"] = state
                    return {
                        **result,
                        "status": state,
                        "completeness": "unknown",
                        "error": {
                            "code": code
                            or ("api_incomplete" if reply.get("status") == "partial" else "api_read_failed")
                        },
                    }
                if capture:
                    _require(all(capture.values()), "요청한 응답 파일을 받지 못했습니다.", "file_invalid")
                    self.received[link["id"]] = capture
                    # A binary response is a successful read even without a JSON row.
                    if not reply["items"] and not link["outputs"]:
                        reply["items"] = [{"id": "row-1", "row": {}}]
                    result["completeness"] = "complete"
                meta["received"] = len(reply["items"])
                data["received"] += meta["received"]
                for original in reply["items"]:
                    row = original["row"]
                    if not _keep(link, row):
                        continue
                    meta["count"] += 1
                    data["count"] += 1
                    result["count"] += 1
                    result["completeness"] = "complete"
                    data["items"].append(
                        {"id": request_id + "." + original["id"], "request_id": request_id, "row": row}
                    )
                _require(
                    result["count"] <= MAX_ITEMS and len(_dump(result).encode()) <= MAX_EVIDENCE,
                    "결과가 너무 많습니다. 조회 범위를 좁혀 주세요.",
                    "api_response_too_large",
                )
            available[(self.job["id"], link["id"])] = data
            responses.append((link, op, data["items"]))
            if self.single and pos + 1 < len(self.links):
                result.update(
                    status="api_pending",
                    completeness="incomplete",
                    next_connection_id=self.links[pos + 1]["id"],
                )
                return clean(result)
        result = check_read_outputs(self.job, result, responses)
        if self.job.get("route", {}).get("mode") == "branch" and result["status"] == "succeeded":
            try:
                routing.decide(self.job, "completed", result, inputs=self.criteria_inputs, previous=self.criteria)
            except WorkflowError as exc:
                # Missing criteria are not HTTP failures and must never trigger
                # the failure or catch-all edge. Retain the authorized evidence.
                result.update(
                    status="failed", completeness="unknown", error={"code": exc.code, "message": exc.message}
                )
        return clean(result)
