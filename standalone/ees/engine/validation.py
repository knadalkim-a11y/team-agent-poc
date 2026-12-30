"""Procedure, prerequisite and input rules shared by drafts, publishing and execution.

These checks only inspect supplied values. Authorization, current API versions
and changes to the database are handled by the calling service.
"""

import json
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from . import api_http, attachments, connections, reviews, routing, tables
from .api_binding import binding_shape
from .authoring import WorkflowError
from .definition import CATEGORIES, SECRET_KEYS, SYSTEMS, _id, _result_bindings, tool_connection_required

INPUT_TYPES = (
    "text",
    "number",
    "datetime",
    "single",
    "multi",
    "list",
    "person",
    "boolean",
    "json_object",
    "files",
)
BLOCKS = (
    "values",
    "schedule",
    "checklist",
    "list_confirm",
    "item_verdict",
    "ai_review",
    "human_confirm",
    "change_request",
)


def _order_edges(definition, job_id, conditions):
    gate = connections.gate_before(definition, job_id, conditions)
    edges = {gate} if gate else set()
    node = definition["nodes"][job_id]
    for ref in reviews.review_sources(node):
        origin = ref.get("job_id")
        if (
            isinstance(origin, str)
            and origin != job_id
            and origin in definition["nodes"]
            and not ref.get("whenMissing")
        ):
            edges.add(origin)
    for ref in routing.operands(node):
        origin = ref.get("job_id")
        if isinstance(origin, str) and origin != job_id and origin in definition["nodes"]:
            edges.add(origin)
    if conditions:
        # A valid binding can rely on implicit order without declaring a second
        # edge. Excluding its source must never make its output optional.
        job = definition["nodes"][job_id]
        sources = {ref.get("job_id") for ref in _result_bindings(job)}
        sources.add(job.get("result_source_job_id"))
        edges.update(k for k in sources if k and k != job_id and conditions.get(k) is False)
    return edges


def prerequisite_jobs(definition, job_id, conditions=None):
    nodes = definition["nodes"]
    deps = _order_edges(definition, job_id, conditions)
    current = job_id
    parents = set()
    while current in nodes and current not in parents:
        parents.add(current)
        deps.update(nodes[current].get("deps", []))
        current = nodes[current].get("parent")
    jobs, seen = set(), set()
    while deps:
        key = deps.pop()
        if key in seen:
            continue
        seen.add(key)
        node = nodes.get(key, {})
        if node.get("type") == "j":
            jobs.add(key)
        else:
            deps.update(node.get("children", []))
    return jobs


def _condition(condition, attributes):
    """Three-valued, data-only factory predicate: None means needs checking."""
    if not condition:
        return True
    if "all" in condition:
        values = [_condition(item, attributes) for item in condition["all"]]
        return False if False in values else None if None in values else True
    if "any" in condition:
        values = [_condition(item, attributes) for item in condition["any"]]
        return True if True in values else None if None in values else False
    field = condition["field"]
    if field not in attributes:
        return None
    left, right, op = attributes[field], condition["value"], condition["op"]
    try:
        return {
            "eq": lambda: left == right,
            "ne": lambda: left != right,
            "in": lambda: left in right,
            "not_in": lambda: left not in right,
            "gt": lambda: left > right,
            "gte": lambda: left >= right,
            "lt": lambda: left < right,
            "lte": lambda: left <= right,
        }[op]()
    except (TypeError, ValueError):
        return None


def _factory_condition_results(definition, attributes):
    """A job inherits every ancestor predicate; an unreadable chain stays unknown."""
    nodes = definition.get("nodes") if isinstance(definition, dict) else None
    if not isinstance(nodes, dict):
        return {}
    results = {}
    for key, node in nodes.items():
        results[key] = None
        values = []
        seen = {key}
        while isinstance(node, dict):
            condition = node.get("condition")
            if not _condition_valid(condition):
                break
            values.append(_condition(condition, attributes))
            parent = node.get("parent")
            if parent is None:
                if node.get("type") == "p":
                    results[key] = False if False in values else None if None in values else True
                break
            if not isinstance(parent, str) or parent in seen:
                break
            seen.add(parent)
            node = nodes.get(parent)
    return results


def _condition_valid(value, depth=0):
    if not value:
        return value in (None, {})
    if not isinstance(value, dict) or depth > 5:
        return False
    if set(value) in ({"all"}, {"any"}):
        items = next(iter(value.values()))
        return (
            isinstance(items, list)
            and 0 < len(items) <= 20
            and all(_condition_valid(item, depth + 1) for item in items)
        )
    return (
        set(value) == {"field", "op", "value"}
        and _id(value["field"])
        and value["op"] in ("eq", "ne", "in", "not_in", "gt", "gte", "lt", "lte")
        and (value["op"] not in ("in", "not_in") or isinstance(value["value"], list))
    )


def human_check_items(node):
    """Items a person ticks one by one in a human job (2026-11-18).

    Only a human job whose confirmation kind is the checklist has them. A tool job's
    checklist still comes from its tool result, and a human checklist without items
    keeps its earlier single confirmation.
    """
    items = node.get("confirmation_items")
    if (
        node.get("mode", "human") != "human"
        or node.get("result_block") != "checklist"
        or not isinstance(items, list)
    ):
        return []
    return [
        {"id": item["id"], "name": item["name"]}
        for item in items
        if isinstance(item, dict)
        and _id(item.get("id"))
        and isinstance(item.get("name"), str)
        and item["name"].strip()
    ]


def _valid_flow_inputs(nodes, node):
    """A card may stage literals or references. Staging never authorizes execution."""
    refs = node["flow_inputs"]
    if node["type"] != "j" or not isinstance(refs, list) or len(refs) > 50:
        return False
    for ref in refs:
        if isinstance(ref, dict) and set(ref) == {"label", "constant"}:
            label, value = ref["label"], ref["constant"]
            if (
                not isinstance(label, str)
                or not 1 <= len(label.strip()) <= 64
                or len(label) > 64
                or SECRET_KEYS.search(label)
                or not isinstance(value, str)
                or not value.strip()
                or len(value) > 1000
                or api_http.contains_secret(value, assignments=True)
            ):
                return False
            continue
        if not isinstance(ref, dict) or not _id(ref.get("job_id")) or ref["job_id"] == node["id"]:
            return False
        source = nodes.get(ref["job_id"])
        links = source.get("api_connections") if isinstance(source, dict) else None
        if not isinstance(links, list):
            return False
        link = next((c for c in links if isinstance(c, dict) and c.get("id") == ref.get("connection_id")), None)
        if not link:
            return False
        if connections.valid_file_ref(ref):
            values = link.get("file_outputs")
        elif set(ref) == {"job_id", "connection_id", "field"} and isinstance(ref["field"], str):
            values = link.get("outputs")
        else:
            return False
        if not isinstance(values, list) or ref["field"] not in values:
            return False
    return True


def _valid_layout(nodes, layout):
    """Presentation only. A moved card never changes control flow or execution order."""
    if not isinstance(layout, dict) or set(layout) - {"entry", "xy", "flat", "bends", "view"}:
        return False
    xy, start = layout.get("xy"), layout.get("entry")
    jobs = {k for k, n in nodes.items() if isinstance(n, dict) and n.get("type") == "j"}
    if (
        layout.get("view", "data") != "data"
        or not isinstance(xy, dict)
        or not xy.keys() <= jobs
        or not isinstance(start, str)
        or (start not in jobs if jobs else start != "")
        or type(layout.get("flat", False)) is not bool
        or layout.get("bends", {}) != {}
    ):
        return False
    if not all(
        isinstance(pt, dict)
        and set(pt) in ({"x", "y"}, {"x", "y", "w"})
        and type(pt.get("w", 248)) in (int, float)
        and 152 <= pt.get("w", 248) <= 700
        and all(type(v) in (int, float) and -10_000_000 <= v <= 10_000_000 for v in pt.values())
        for pt in xy.values()
    ):
        return False
    return all(
        isinstance(n, dict)
        and (
            not ({"group100", "loose100"} & n.keys())
            or n.get("type") == "t"
            and type(n.get("loose100", False)) is bool
            and ("group100" not in n or _id(n["group100"]))
        )
        for n in nodes.values()
    )


def definition_check(definition, complete=True):
    """Validation is independent of the editor and never evaluates expressions."""
    errors, warnings = [], []
    if not isinstance(definition, dict):
        return ["절차는 객체여야 합니다."], warnings
    if (
        not _id(definition.get("id"))
        or not isinstance(definition.get("name"), str)
        or not definition["name"].strip()
    ):
        errors.append("절차 ID와 이름이 필요합니다.")
    if definition.get("system_id") not in (*SYSTEMS, "COMMON"):
        errors.append("관리 시스템을 선택해 주세요.")
    if definition.get("category", "ops") not in CATEGORIES or definition.get("mode", "on_demand") not in (
        "periodic",
        "on_demand",
        "emergency",
    ):
        errors.append("업무 분류와 실행 방식을 확인해 주세요.")
    if definition.get("job_order") not in (None, "sequential", "dependencies"):
        errors.append("작업 진행 순서를 확인하세요.")
    if definition.get("execution_scope") not in (None, "factory", "system"):
        errors.append("업무 범위는 공장 단위 또는 시스템 단위로 선택해 주세요.")
    for field, supported in (
        ("completion_policy", "all_required_approved"),
        ("unapproved_policy", "hold"),
        ("delivery_policy", "draft_only"),
    ):
        if definition.get(field) not in (None, "", supported):
            errors.append(f"{field}: 지원하는 정책을 선택하고 설명은 별도 메모에 기록해 주세요.")
    for judgment in definition.get("judgments", []):
        if (
            not isinstance(judgment, dict)
            or not _id(judgment.get("id"))
            or not isinstance(judgment.get("label"), str)
            or judgment.get("status") not in ("completed", "failed", "unknown", "action_required")
        ):
            errors.append("판정 문구는 완료·실패·미확인·사람 조치 필요의 의미에 연결해 주세요.")
    nodes = definition.get("nodes")
    if not isinstance(nodes, dict) or len(nodes) > 250:
        return errors + ["절차·단계·작업 구조를 확인해 주세요."], warnings
    if "canvas100" in definition and not _valid_layout(nodes, definition["canvas100"]):
        errors.append("작업의 시작 위치, 그룹과 좌표를 확인해 주세요.")
    # 2026-11-02: schedules are no longer authored with the procedure. A rule
    # left in an earlier draft is kept as data but cannot be edited on screen,
    # so it no longer blocks publication. Reservations validate their own rule.
    field_ids, jobs = {}, []
    for key, node in nodes.items():
        if (
            not _id(key)
            or not isinstance(node, dict)
            or node.get("id") != key
            or node.get("type") not in ("p", "t", "j")
        ):
            errors.append(f"{key}: 작업 ID와 종류를 확인해 주세요.")
            continue
        if "flow_inputs" in node and not _valid_flow_inputs(nodes, node):
            errors.append(f"{key}: 작업 입력에 담은 앞 작업의 산출물을 다시 선택하세요.")
        if not isinstance(node.get("name"), str) or not node["name"].strip():
            errors.append(f"{key}: 이름이 필요합니다.")
        if not _condition_valid(node.get("condition")):
            errors.append(f"{key}: 지원하지 않는 공장 조건입니다.")
        for field in ("children", "deps"):
            refs = node.get(field, [])
            if (
                not isinstance(refs, list)
                or any(not _id(ref) or ref not in nodes for ref in refs)
                or len(refs) != len(set(refs))
            ):
                errors.append(f"{key}: 삭제되거나 중복된 {field} 참조입니다.")
        parent = node.get("parent")
        if node["type"] == "p":
            if parent is not None:
                errors.append(f"{key}: 절차는 최상위여야 합니다.")
        elif (
            parent not in nodes
            or nodes[parent].get("type") != ("p" if node["type"] == "t" else "t")
            or key not in nodes[parent].get("children", [])
        ):
            errors.append(f"{key}: 상위 구조와 연결을 확인해 주세요.")
        for child in node.get("children", []):
            if child in nodes and nodes[child].get("parent") != key:
                errors.append(f"{key}: 하위 구조가 일치하지 않습니다.")
        if node["type"] != "j":
            if complete and not node.get("children"):
                errors.append(f"{key}: 하위 작업을 추가해 주세요.")
            continue
        jobs.append(node)
        _check_outputs(definition, key, node, complete, errors, warnings)
        _check_job_policy(definition, key, node, complete, errors, warnings)
        fields = node.get("inputs", [])
        if not isinstance(fields, list) or len(fields) > 100:
            errors.append(f"{key}: 입력 정의를 확인해 주세요.")
            continue
        _check_fields(key, node, fields, field_ids, complete, errors)
        _check_tools(definition, key, node, complete, errors, warnings)
    if complete and (len([n for n in nodes.values() if n.get("type") == "p"]) != 1 or not jobs):
        errors.append("절차 하나와 하나 이상의 작업이 필요합니다.")
    for field_id, field in field_ids.items():
        dependencies = field.get("depends_on", [])
        if isinstance(dependencies, str):
            dependencies = [dependencies] if dependencies else []
        if not isinstance(dependencies, list) or any(
            dependency not in field_ids or dependency == field_id for dependency in dependencies
        ):
            errors.append(f"{field_id}: 선택지의 선행 입력을 확인해 주세요.")
    for node in jobs:
        local_definitions = (
            [field for field in node.get("inputs", []) if isinstance(field, dict) and "id" in field]
            if isinstance(node.get("inputs", []), list)
            else []
        )
        local_fields = {field["id"] for field in local_definitions}
        for field in local_definitions:
            dependencies = field.get("depends_on", [])
            dependencies = [dependencies] if isinstance(dependencies, str) and dependencies else dependencies
            if isinstance(dependencies, list) and any(
                dependency not in local_fields for dependency in dependencies
            ):
                errors.append(f"{field['id']}: 선택지 조회에 쓰는 선행 입력을 같은 작업에 선언해 주세요.")
        deadline = node.get("deadline")
        if (
            deadline
            and isinstance(deadline, dict)
            and (
                deadline.get("input") not in field_ids
                or field_ids.get(deadline.get("input"), {}).get("type") != "datetime"
            )
        ):
            errors.append(f"{node['id']}: 기한의 기준은 선언된 날짜/시각 입력이어야 합니다.")
        for argument, binding in node.get("argument_bindings", {}).items():
            valid = _id(argument) and isinstance(binding, dict)
            if valid and set(binding) == {"input"}:
                valid = binding["input"] in local_fields
            elif valid and set(binding) == {"constant"}:
                valid = isinstance(binding["constant"], (str, int, float, bool, list, dict, type(None)))
            elif valid and set(binding) == {"result"}:
                source = binding["result"]
                valid = (
                    isinstance(source, dict)
                    and set(source) == {"job_id", "path", "value_field", "confirmed"}
                    and source["confirmed"] is True
                    and source["job_id"] in prerequisite_jobs(definition, node["id"])
                    and isinstance(source["path"], list)
                    and 0 < len(source["path"]) <= 8
                    and all(_id(key) for key in source["path"])
                    and _id(source["value_field"])
                )
            else:
                valid = False
            if not valid:
                errors.append(
                    f"{node['id']}: 선언된 입력 또는 확정된 선행 작업 목록만 도구 인자에 연결할 수 있습니다."
                )

    def cyclic(graph):
        # A shared prerequisite may be reachable through many paths in a long
        # GSOP. Traverse each node once, including implicit confirmation gates.
        active, done = set(), set()

        def visit(key):
            if key in active:
                return True
            if key in done:
                return False
            active.add(key)
            if any(visit(ref) for ref in graph.get(key, ())):
                return True
            active.remove(key)
            done.add(key)
            return False

        return any(visit(key) for key in graph)

    if not errors and cyclic({key: node.get("deps", []) for key, node in nodes.items()}):
        errors.append("선행조건의 순환 참조를 제거해 주세요.")
    if not errors:
        effective = {node["id"]: prerequisite_jobs(definition, node["id"]) for node in jobs}
        if cyclic(effective):
            errors.append(
                "단계나 작업의 선행 조건에 순환 참조가 있습니다. 등록 순서와 담당자 확인 위치를 확인하세요."
            )
    if not errors:
        try:
            order = connections.ordered_jobs(definition)
            if order and "canvas100" in definition and definition["canvas100"]["entry"] != order[0]:
                errors.append("시작 작업과 실제 수행 순서가 일치하지 않습니다.")
            routing.validate(definition, order, complete)
        except WorkflowError as exc:
            errors.append(exc.message)
    if jobs and sum(bool(n.get("condition")) for n in jobs) > len(jobs) / 2:
        warnings.append("작업 절반 이상에 공장별 차이가 있습니다. 별도 절차가 더 적합한지 확인해 주세요.")
    for key in definition.get("factory_overrides", {}):
        if key not in nodes:
            errors.append(f"{key}: 삭제된 작업의 공장별 설정이 남아 있습니다.")
    return list(dict.fromkeys(errors)), warnings


def _check_outputs(definition, key, node, complete, errors, warnings):
    wanted = node.get("requested_outputs", [])
    if (
        not isinstance(wanted, list)
        or len(wanted) > 100
        or any(not isinstance(label, str) or not label.strip() or len(label) > 64 for label in wanted)
    ):
        errors.append(f"{key}: 필요한 결과 이름은 64자 이내로 100개까지 적어 주세요.")
    manual = node.get("manual_outputs", [])
    if (
        not isinstance(manual, list)
        or manual
        and (
            not isinstance(wanted, list)
            or len(manual) > len(wanted)
            or any(not isinstance(label, str) or label not in wanted for label in manual)
            or node.get("human_confirmation") is not True
        )
    ):
        errors.append(f"{key}: 직접 확인할 항목을 선택하고 담당자 확인을 켜 주세요.")
    judgments = node.get("judgments", definition.get("judgments", []))
    if (
        not isinstance(judgments, list)
        or len(judgments) > 30
        or any(
            not isinstance(item, dict)
            or not _id(item.get("id"))
            or not isinstance(item.get("label"), str)
            or not item["label"].strip()
            or item.get("status") not in ("completed", "failed", "unknown", "action_required")
            or not isinstance(item.get("consequence", ""), str)
            for item in judgments
        )
    ):
        errors.append(f"{key}: 판정 문구와 기본 상태 연결을 확인해 주세요.")
        judgments = []
    judgment_ids = {item["id"] for item in judgments}
    if len(judgment_ids) != len(judgments):
        errors.append(f"{key}: 판정 ID는 중복될 수 없습니다.")
    if not isinstance(node.get("confirmation_notes", ""), str):
        errors.append(f"{key}: 사람 확인 안내는 글로 입력해 주세요.")
    suggestions = node.get("suggestion_rules")
    if suggestions is not None:
        valid = (
            isinstance(suggestions, dict)
            and type(suggestions.get("provisional", False)) is bool
            and isinstance(suggestions.get("description", ""), str)
        )
        rules = suggestions.get("rules", []) if isinstance(suggestions, dict) else None
        human_only = suggestions.get("human_only_judgment_ids", []) if isinstance(suggestions, dict) else None
        valid = (
            valid
            and isinstance(rules, list)
            and len(rules) <= 50
            and isinstance(human_only, list)
            and all(isinstance(item, str) and item in judgment_ids for item in human_only)
        )
        if valid:
            valid = all(
                isinstance(rule, dict)
                and _id(rule.get("id"))
                and isinstance(rule.get("condition"), str)
                and rule.get("outcome") in ("none", "judgment")
                and (
                    rule.get("outcome") != "judgment"
                    or isinstance(rule.get("judgment_id"), str)
                    and rule["judgment_id"] in judgment_ids
                    and rule["judgment_id"] not in human_only
                )
                for rule in rules
            )
            valid = valid and len({rule["id"] for rule in rules}) == len(rules)
        if not valid:
            errors.append(f"{key}: AI 제안 규칙과 연결한 판정을 확인해 주세요.")
        elif complete and suggestions.get("provisional"):
            warnings.append(f"{key}: AI 판정 제안 규칙이 임시값입니다. 확인을 권장합니다.")


def _check_job_policy(definition, key, node, complete, errors, warnings):
    if (
        complete
        and node.get("result_block") == "item_verdict"
        and definition.get("unapproved_policy") in (None, "", "hold")
    ):
        warnings.append(
            f"{key}: D-5 이후 미승인 CR 처리 방식이 정해지지 않았습니다. 게시는 가능하며 해당 처리는 확인 필요로 남습니다."
        )
    if complete and isinstance(node.get("completion"), dict) and node["completion"].get("kind") == "delivery":
        warnings.append(f"{key}: 송부 방식이 연결되지 않았습니다. 게시는 가능하며 해당 작업의 보내기는 막힙니다.")
    if node.get("children"):
        errors.append(f"{key}: 작업에 하위 항목을 둘 수 없습니다.")
    dependency_policy = node.get("dependency_policy", "all_completed")
    if dependency_policy not in ("all_completed", "all_resolved") or (
        dependency_policy == "all_resolved"
        and not (node.get("mode") == "ai" and node.get("result_block") == "ai_review")
    ):
        errors.append(f"{key}: 판정 완료 근거의 사용은 AI 결과 초안에만 허용됩니다.")
    if (
        node.get("mode", "human") not in ("human", "tool", "ai")
        or node.get("result_block", "human_confirm") not in BLOCKS
    ):
        errors.append(f"{key}: 실행 방법과 주 결과 블록을 확인해 주세요.")
    if "confirmation_items" in node:
        # 'job' is the item ID of a whole-job confirmation and stays reserved.
        items = node["confirmation_items"]
        if (
            not isinstance(items, list)
            or len(items) > 100
            or any(
                not isinstance(item, dict)
                or set(item) - {"id", "name", "basis"}
                or not _id(item.get("id"))
                or item.get("id") == "job"
                or not isinstance(item.get("name"), str)
                or not item["name"].strip()
                or len(item["name"]) > 160
                for item in items
            )
            or len({item["id"] for item in items}) != len(items)
        ):
            errors.append(f"{key}: 확인 항목의 이름과 개수를 확인해 주세요.")
    if (
        node.get("result_block") == "item_verdict"
        or node.get("mode") == "ai"
        and node.get("result_block") == "ai_review"
    ) and node.get("human_confirmation", True) is not True:
        errors.append(f"{key}: AI 제안과 항목 판정은 사람 확인이 필요합니다.")
    if not isinstance(node.get("human_confirmation", True), bool):
        errors.append(f"{key}: 사람 확인 조건을 확인해 주세요.")
    # A retry budget is checked against its read tool once one is connected.
    if complete and "read_retry" in node and not tool_connection_required(node):
        from .operations import validate_read_retry

        try:
            validate_read_retry(node)
        except WorkflowError as error:
            errors.append(f"{key}: {error.message}")
    if complete:
        completion = node.get("completion", {})
        if not isinstance(completion, dict) or completion.get("kind") not in (None, "review", "delivery"):
            errors.append(f"{key}: 지원하는 완료 의미를 선택해 주세요.")
        elif completion.get("kind") == "delivery" and (
            node.get("mode") != "ai" or node.get("result_block") != "ai_review"
        ):
            errors.append(f"{key}: 송부 완료는 AI 결과 초안의 실제 송부 작업에만 사용할 수 있습니다.")
    if type(node.get("approval_count", 0)) is not int or node.get("approval_count", 0) not in (0, 1, 2):
        errors.append(f"{key}: 요청 승인 인원은 0, 1, 2명입니다.")
    deadline = node.get("deadline")
    if deadline:
        valid_deadline = (
            isinstance(deadline, dict)
            and set(deadline) == {"input", "offset_days", "timezone", "calendar"}
            and _id(deadline.get("input"))
            and type(deadline.get("offset_days")) is int
            and -366 <= deadline["offset_days"] <= 366
            and deadline.get("calendar") in ("calendar", "business")
        )
        if valid_deadline:
            try:
                ZoneInfo(deadline["timezone"])
            except (ZoneInfoNotFoundError, TypeError, ValueError):
                valid_deadline = False
        if not valid_deadline:
            errors.append(f"{key}: 기준 날짜 입력·일수·시간대·달력 방식을 확인해 주세요.")
    trigger = node.get("trigger", {})
    if trigger:
        valid_trigger = isinstance(trigger, dict) and set(trigger) in ({"at"}, {"offset_seconds"})
        if valid_trigger and "offset_seconds" in trigger:
            valid_trigger = (
                type(trigger["offset_seconds"]) is int and 0 <= trigger["offset_seconds"] <= 366 * 86400
            )
        elif valid_trigger:
            try:
                valid_trigger = datetime.fromisoformat(trigger["at"].replace("Z", "+00:00")).tzinfo is not None
            except (ValueError, AttributeError, TypeError):
                valid_trigger = False
        if not valid_trigger:
            errors.append(f"{key}: 명시된 시간대의 예정 시각 또는 초 단위 지연을 입력해 주세요.")


def _check_fields(key, node, fields, field_ids, complete, errors):
    for field in fields:
        if not isinstance(field, dict) or not _id(field.get("id")) or field.get("type") not in INPUT_TYPES:
            errors.append(f"{key}: 입력 ID와 형식을 확인해 주세요.")
            continue
        field_id = field["id"]
        if "trial_source" in field:
            errors.append(f"{field_id}: 시험 입력은 시험 범위를 선택할 때만 생성됩니다.")
        if field["type"] == "files" and not attachments.valid_field(field, node):
            errors.append(f"{field_id}: 분석용 또는 확인용 파일의 형식과 개수를 확인하세요.")
        if "columns" in field and not tables.valid_field(field):
            errors.append(f"{field_id}: 표에서 읽을 열 이름과 자료형을 확인하세요.")
        if SECRET_KEYS.search(field_id):
            errors.append(f"{field_id}: 비밀정보 입력은 업무에 저장할 수 없습니다.")
        if field_id in field_ids and (
            field_ids[field_id] != field or field["type"] == "files" or "columns" in field
        ):
            errors.append(f"{field_id}: 같은 입력 ID의 정의가 다릅니다.")
        field_ids[field_id] = field
        if field.get("scope", "run") not in ("run", "workflow", "factory") or not isinstance(
            field.get("required", False), bool
        ):
            errors.append(f"{field_id}: 저장 범위와 필수 여부를 확인해 주세요.")
        if field.get("options_source", "manual") not in ("manual", "tool", "common"):
            errors.append(f"{field_id}: 선택지 원본 종류를 확인해 주세요.")
        # A short sample shown inside the empty field ("예: 123456789"). Optional; older programs ignore it.
        example = field.get("example")
        if example is not None and (
            not isinstance(example, str)
            or not example.strip()
            or len(example) > 80
            or any(ord(char) < 32 for char in example)
        ):
            errors.append(f"{field_id}: 예시는 한 줄 80자 이내로 적어 주세요.")
        if complete and field.get("options_source", "manual") != "manual" and not _options_query_valid(field):
            errors.append(f"{field_id}: 현재 권한으로 조회하는 선택지 연결이 아직 구성되지 않았습니다.")
        if field["type"] in ("single", "multi") and not isinstance(field.get("options", []), list):
            errors.append(f"{field_id}: 선택지 목록을 확인해 주세요.")


def _check_tools(definition, key, node, complete, errors, warnings):
    if node.get("shared_tool_id"):
        if (
            not _id(node["shared_tool_id"])
            or node.get("tool_reference")
            or node.get("tool_contract_id")
            or node.get("tool_contract_revision")
            or node.get("mode") != "tool"
        ):
            errors.append(f"{key}: 공용 도구 ID와 이전 방식 도구를 함께 저장할 수 없습니다.")
    if "api_connections" in node:
        error = connections.shape_error(node)
        if error:
            errors.append(f"{key}: {error}")
    if type(node.get("confirmation_note_required", False)) is not bool:
        errors.append(f"{key}: 담당자 메모 설정을 확인해 주세요.")
    if "api_binding" in node:
        error = binding_shape(node, prerequisite_jobs(definition, node["id"]))
        if error:
            errors.append(f"{key}: {error}")
    if (
        node.get("mode") == "tool"
        and complete
        and not node.get("shared_tool_id")
        and "api_binding" not in node
        and "api_connections" not in node
    ):
        ref = node.get("tool_reference")
        if node.get("result_block") == "change_request":
            errors.append(f"{key}: 변경 요청은 검토한 변경용 API를 연결한 뒤 게시해 주세요.")
        elif tool_connection_required(node):
            warnings.append(
                f"{key}: 도구가 연결되지 않았습니다. 게시는 되지만, 도구를 연결해 다시 게시하기 전까지 이 작업과 이 작업이 있는 단계는 실행할 수 없습니다."
            )
        elif not isinstance(ref, dict) or any(
            not isinstance(ref.get(f), str) or not ref[f] for f in ("tool_id", "function")
        ):
            errors.append(f"{key}: 검증된 도구 참조가 필요합니다.")
        elif not (ref.get("content_hash") or ref.get("code_hash")):
            errors.append(f"{key}: 코드 지문이 필요합니다.")
        if not isinstance(node.get("argument_bindings", {}), dict):
            errors.append(f"{key}: 입력과 도구 인자 연결을 확인해 주세요.")
    for dep in node.get("deps", []):
        if dep == key:
            errors.append(f"{key}: 자기 자신을 선행 작업으로 지정할 수 없습니다.")


def _options_query_valid(field):
    source, query = field.get("options_source", "manual"), field.get("options_query")
    if source == "manual":
        return True
    if not isinstance(query, dict) or field.get("type") not in ("single", "multi"):
        return False
    if source == "common":
        return set(query) == {"kind"} and query["kind"] in ("factories", "systems", "groups")
    if source != "tool" or not isinstance(query.get("reference"), dict):
        return False
    if not all(
        isinstance(query["reference"].get(key), str) and query["reference"][key]
        for key in ("tool_id", "function", "content_hash")
    ):
        return False
    if not isinstance(query.get("argument_bindings", {}), dict):
        return False
    dependencies = field.get("depends_on", [])
    dependencies = [dependencies] if isinstance(dependencies, str) and dependencies else dependencies
    for key, binding in query.get("argument_bindings", {}).items():
        if not _id(key) or not isinstance(binding, dict) or set(binding) not in ({"input"}, {"constant"}):
            return False
        if "input" in binding and binding["input"] not in dependencies:
            return False
    path = query.get("result_path", [])
    return (
        isinstance(path, list)
        and len(path) <= 8
        and all(_id(key) for key in path)
        and _id(query.get("value_field"))
        and _id(query.get("label_field"))
    )


def settings_errors(definition, settings, strict=True):
    """Stored work settings that conflict with a definition.

    strict=False is for starting a run or a try: saving no longer publishes
    (mock 21), so a stored key may belong to the saved draft or to another
    version. A key this definition does not declare is never read by its run
    (_work_snapshot keeps declared inputs only); a key it declares with another
    scope still blocks the start.
    """
    declared = {field["id"]: field for node in definition["nodes"].values() for field in node.get("inputs", [])}
    errors = []
    for setting in settings:
        for key in json.loads(setting["values_json"]):
            field = declared.get(key)
            if not field and not strict:
                continue
            if (
                not field
                or field.get("scope", "run") == "run"
                or (field.get("scope") == "factory" and not setting["factory_id"])
            ):
                errors.append(f"{key}: 삭제되거나 저장 범위가 바뀐 업무 설정을 먼저 정리해 주세요.")
    return errors


def input_errors(fields, values, complete=True, options_snapshot=None):
    errors = []
    by_id = {field["id"]: field for field in fields}
    for key in values:
        if key not in by_id:
            errors.append(f"{key}: 선언되지 않은 입력입니다.")
    for key, field in by_id.items():
        if key not in values or values[key] is None:
            if complete and field.get("required"):
                errors.append(f"{key}: 필수값을 입력해 주세요.")
            continue
        options_record = (options_snapshot or {}).get(key)
        if field.get("options_source", "manual") != "manual" and not options_record:
            if complete:
                errors.append(f"{key}: 현재 권한으로 조회한 선택지가 필요합니다.")
                continue
        value, kind = values[key], field["type"]
        valid = True
        if kind == "text":
            valid = isinstance(value, str)
        elif kind == "number":
            valid = isinstance(value, (int, float)) and not isinstance(value, bool)
        elif kind == "datetime":
            try:
                datetime.fromisoformat(value.replace("Z", "+00:00"))
                valid = isinstance(value, str)
            except (ValueError, TypeError, AttributeError):
                valid = False
        elif kind == "boolean":
            valid = isinstance(value, bool)
        elif kind == "person":
            valid = (
                isinstance(value, dict)
                and set(value) == {"kind", "id"}
                and value["kind"] in ("user", "group")
                and _id(value["id"])
            )
        elif kind == "list":
            valid = (
                tables.valid_rows(field, value)
                if "columns" in field
                else isinstance(value, list) and len(value) <= 1000
            )
        elif kind == "files":
            valid = attachments.valid_list(field, value)
        elif kind == "json_object":
            valid = isinstance(value, dict)
        elif kind in ("single", "multi"):
            options = [
                entry.get("id") if isinstance(entry, dict) else entry
                for entry in (options_record["options"] if options_record else field.get("options", []))
            ]
            if field.get("options_source", "manual") != "manual" and not options_record and not complete:
                options = value if isinstance(value, list) else [value]
            valid = (
                isinstance(value, (str, int)) and not isinstance(value, bool) and value in options
                if kind == "single"
                else isinstance(value, list)
                and len(value) == len(set(map(str, value)))
                and all(
                    isinstance(item, (str, int)) and not isinstance(item, bool) and item in options
                    for item in value
                )
            )
        if not valid:
            errors.append(f"{key}: {kind} 입력 형식과 선택지를 확인해 주세요.")
        if complete and field.get("required") and value in ("", []):
            errors.append(f"{key}: 필수값을 입력해 주세요.")
    return errors
