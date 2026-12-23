"""Transactional workflow definitions, snapshots, trials and human decisions."""

import hashlib
import hmac
import json
import logging
import math
import re
import sqlite3
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .. import training
from . import attachments, connections, reviews, routing, tables
from .api_binding import binding_errors, binding_shape, retired_binding_errors
from .authoring import WorkflowError, _fail, _hash, _now, _resolve, _value
from .definition import (
    CATEGORIES,
    IDENTIFIER,
    MAX_DOCUMENT_BYTES,
    SYSTEMS,
    _dump,
    tool_connection_required,
)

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
TERMINAL = {"completed", "cancelled"}
SECRET_KEYS = re.compile(r"(^|_)(pat|password|secret|token|authorization|api_key|credential)(_|$)", re.I)
ROLES = ("viewer", "participant", "manager", "requester", "reviewer")
# A try ('시험해 보기', mock 21) is a work_runs row with mode='try' that belongs to
# the browser window holding this random key. Only its SHA-256 is stored.
TRY_WINDOW = re.compile(r"[!-~]{16,256}")
TRY_IDLE_SECONDS = 24 * 3600
# try_open sweeps a few idle tries inside its own transaction; the background
# loop sweeps more (operations TRY_SWEEP_LIMIT).
TRY_SWEEP_OPEN_LIMIT = 5
# Ids per receipt-deleting statement, well under SQLite's parameter and expression depth limits.
TRY_RECEIPT_CHUNK = 100
TRY_NOT_SUPPORTED = "시험에서는 할 수 없어요."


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


def _run_not_found():
    _fail("run_not_found", "접근할 수 있는 진행 건이 없습니다.")


def _try_window_hash(body):
    key = body.get("try_window") if isinstance(body, dict) else None
    return hashlib.sha256(key.encode()).hexdigest() if isinstance(key, str) and TRY_WINDOW.fullmatch(key) else ""


def _result_bindings(node):
    bindings = list(node.get("argument_bindings", {}).values())
    bindings.extend((node.get("api_binding") or {}).get("inputs", {}).values())
    for link in node.get("api_connections", []):
        bindings.extend(link["inputs"].values())
    for binding in bindings:
        result = binding.get("result") if isinstance(binding, dict) else None
        if isinstance(result, dict):
            yield result


def _order_edges(definition, job_id, conditions):
    gate = connections.gate_before(definition, job_id, conditions)
    edges = {gate} if gate else set()
    ref = definition["nodes"][job_id].get("review_source")
    origin = ref.get("job_id") if isinstance(ref, dict) else None
    if (
        isinstance(origin, str)
        and origin != job_id
        and origin in definition["nodes"]
        and not ref.get("whenMissing")
    ):
        edges.add(origin)
    if conditions:
        # A valid binding can rely on implicit order without declaring a second
        # edge. Excluding its source must never make its output optional.
        job = definition["nodes"][job_id]
        sources = {ref.get("job_id") for ref in _result_bindings(job)}
        sources.add(job.get("result_source_job_id"))
        edges.update(k for k in sources if k and k != job_id and conditions.get(k) is False)
    return edges


def _copy_definition_nodes(definition):
    """Reissue only definition-owned IDs for a saved procedure or an example."""
    definition = deepcopy(definition)
    mapping = {
        old: ("p-" if node["type"] == "p" else "t-" if node["type"] == "t" else "j-") + uuid4().hex[:12]
        for old, node in definition["nodes"].items()
    }
    definition["nodes"] = {
        mapping[old]: dict(
            node,
            id=mapping[old],
            parent=mapping.get(node.get("parent")),
            children=[mapping[child] for child in node.get("children", [])],
            deps=[mapping[dep] for dep in node.get("deps", [])],
        )
        for old, node in definition["nodes"].items()
    }
    # asset IDs, input IDs, literal arguments and connector evidence
    # stay unchanged even when their string equals an old node ID.
    for node in definition["nodes"].values():
        routing.remap(node, mapping)
        for field in ("result_source_job_id", "effect_job_id"):
            if node.get(field) in mapping:
                node[field] = mapping[node[field]]
        criterion = node.get("effect_criterion")
        if isinstance(criterion, dict) and criterion.get("job_id") in mapping:
            criterion["job_id"] = mapping[criterion["job_id"]]
        if "api_generated_deps" in node:
            node["api_generated_deps"] = [mapping.get(dep, dep) for dep in node["api_generated_deps"]]
        if "connection_deps" in node:
            node["connection_deps"] = [mapping.get(k, k) for k in node["connection_deps"]]
        for result in _result_bindings(node):
            if result.get("job_id") in mapping:
                result["job_id"] = mapping[result["job_id"]]
    if isinstance(definition.get("factory_overrides"), dict):
        definition["factory_overrides"] = {
            mapping.get(node_id, node_id): value for node_id, value in definition["factory_overrides"].items()
        }
    schedule = definition.get("schedule")
    if isinstance(schedule, dict) and isinstance(schedule.get("stage_deadlines"), dict):
        schedule["stage_deadlines"] = {
            mapping.get(stage_id, stage_id): rule for stage_id, rule in schedule["stage_deadlines"].items()
        }
    return definition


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


def _revision(body, current):
    expected = body.get("expected_revision")
    if isinstance(expected, bool) or not isinstance(expected, int) or expected != current:
        _fail("revision_conflict", "다른 변경이 있습니다. 최신 내용을 다시 확인해 주세요.")


def _id(value):
    return (
        isinstance(value, str)
        and value not in {"__proto__", "constructor", "prototype"}
        and bool(IDENTIFIER.fullmatch(value))
    )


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
        if (
            complete
            and node.get("result_block") == "item_verdict"
            and definition.get("unapproved_policy") in (None, "", "hold")
        ):
            warnings.append(
                f"{key}: D-5 이후 미승인 CR 처리 방식이 정해지지 않았습니다. 게시는 가능하며 해당 처리는 확인 필요로 남습니다."
            )
        if complete and isinstance(node.get("completion"), dict) and node["completion"].get("kind") == "delivery":
            warnings.append(
                f"{key}: 송부 방식이 연결되지 않았습니다. 게시는 가능하며 해당 작업의 보내기는 막힙니다."
            )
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
                    or set(item) - {"id", "name"}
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
                    valid_trigger = (
                        datetime.fromisoformat(trigger["at"].replace("Z", "+00:00")).tzinfo is not None
                    )
                except (ValueError, AttributeError, TypeError):
                    valid_trigger = False
            if not valid_trigger:
                errors.append(f"{key}: 명시된 시간대의 예정 시각 또는 초 단위 지연을 입력해 주세요.")
        fields = node.get("inputs", [])
        if not isinstance(fields, list) or len(fields) > 100:
            errors.append(f"{key}: 입력 정의를 확인해 주세요.")
            continue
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
            error = binding_shape(node, WorkspaceMixin._work_prerequisite_jobs(definition, node["id"]))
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
                    and source["job_id"] in WorkspaceMixin._work_prerequisite_jobs(definition, node["id"])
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
        effective = {node["id"]: WorkspaceMixin._work_prerequisite_jobs(definition, node["id"]) for node in jobs}
        if cyclic(effective):
            errors.append(
                "단계나 작업의 선행 조건에 순환 참조가 있습니다. 등록 순서와 담당자 확인 위치를 확인하세요."
            )
    if not errors:
        try:
            routing.validate(definition, connections.ordered_jobs(definition), complete)
        except WorkflowError as exc:
            errors.append(exc.message)
    if jobs and sum(bool(n.get("condition")) for n in jobs) > len(jobs) / 2:
        warnings.append("작업 절반 이상에 공장별 차이가 있습니다. 별도 절차가 더 적합한지 확인해 주세요.")
    for key in definition.get("factory_overrides", {}):
        if key not in nodes:
            errors.append(f"{key}: 삭제된 작업의 공장별 설정이 남아 있습니다.")
    return list(dict.fromkeys(errors)), warnings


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


class WorkspaceMixin:
    def _work_input_errors(
        self, db, definition, fields, values, complete=True, options_snapshot=None, run_id=None
    ):
        errors = input_errors(fields, values, complete, options_snapshot)
        for field in fields:
            k = field["id"]
            if (
                field["type"] == "files"
                and k in values
                and not attachments.verified(db, run_id, field, values[k])
            ):
                errors.append(f"{field.get('label', k)} · 이 회차에 첨부한 파일만 사용할 수 있습니다.")
        return errors

    def _init_workspace(self, db):
        # Called inside the service initialization transaction. A partial schema
        # cannot silently reset to an empty database.
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_schema (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL)"
        )
        marker = db.execute("SELECT version FROM work_schema WHERE id=1").fetchone()
        if marker and marker["version"] not in (1, 2):
            _fail("workspace_upgrade_required", "업무 저장소 버전을 확인해 주세요.")
        definitions = {
            "work_definitions": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, draft TEXT NOT NULL, revision INTEGER NOT NULL, published_version INTEGER, validation TEXT, created_by TEXT NOT NULL, updated_at TEXT NOT NULL",
            "work_versions": "workflow_id TEXT NOT NULL, version INTEGER NOT NULL, definition TEXT NOT NULL, hash TEXT NOT NULL, publisher TEXT NOT NULL, published_at TEXT NOT NULL, PRIMARY KEY(workflow_id,version)",
            "work_factories": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, name TEXT NOT NULL, attributes TEXT NOT NULL, revision INTEGER NOT NULL",
            "work_access": "id TEXT PRIMARY KEY, system_id TEXT NOT NULL, factory_id TEXT NOT NULL, principal_kind TEXT NOT NULL, principal_id TEXT NOT NULL, roles TEXT NOT NULL, active INTEGER NOT NULL, revision INTEGER NOT NULL",
            "work_settings": "workflow_id TEXT NOT NULL, factory_id TEXT NOT NULL, values_json TEXT NOT NULL, revision INTEGER NOT NULL, updated_by TEXT NOT NULL, PRIMARY KEY(workflow_id,factory_id)",
            "work_runs": "id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, version INTEGER NOT NULL, system_id TEXT NOT NULL, factory_id TEXT NOT NULL, owner TEXT NOT NULL, sharing TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL, inputs TEXT NOT NULL, snapshot TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, closed_at TEXT",
            "work_jobs": "run_id TEXT NOT NULL, job_id TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL, current_attempt TEXT, claim_actor TEXT, reason TEXT NOT NULL DEFAULT '', PRIMARY KEY(run_id,job_id)",
            "work_attempts": "id TEXT PRIMARY KEY, run_id TEXT NOT NULL, job_id TEXT NOT NULL, number INTEGER NOT NULL, actor_id TEXT NOT NULL, inputs TEXT NOT NULL, snapshot TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created_at TEXT NOT NULL, finished_at TEXT, UNIQUE(run_id,job_id,number)",
            "work_decisions": "id TEXT PRIMARY KEY, run_id TEXT NOT NULL, job_id TEXT NOT NULL, item_id TEXT NOT NULL, attempt_id TEXT NOT NULL, result_revision INTEGER NOT NULL, verdict TEXT NOT NULL, note TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(run_id,job_id,item_id,attempt_id,result_revision)",
            "work_receipts": "actor_id TEXT NOT NULL, request_id TEXT NOT NULL, payload_hash TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(actor_id,request_id)",
            "work_audit": "id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, before_revision INTEGER, after_revision INTEGER, request_id TEXT NOT NULL, payload_hash TEXT NOT NULL, created_at TEXT NOT NULL",
            "work_ui": "actor_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL",
            "work_chat_links": "actor_id TEXT NOT NULL, chat_id TEXT NOT NULL, run_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(actor_id,chat_id,run_id)",
        }
        if marker:
            present = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not set(definitions) <= present:
                _fail("workspace_corrupt", "업무 저장소 일부가 없습니다. 백업과 복구 상태를 확인해 주세요.")
            if marker["version"] == 2 and "work_review_revisions" not in present:
                _fail("workspace_corrupt", "검토 본문 이력이 없습니다. 백업과 복구 상태를 확인해 주세요.")
        for name, columns in definitions.items():
            db.execute(f"CREATE TABLE IF NOT EXISTS {name} ({columns})")
        # A reviewed draft is editable evidence, never an overwrite of the AI
        # result. The surrounding initialization transaction upgrades v1 in place.
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_review_revisions (attempt_id TEXT NOT NULL, revision INTEGER NOT NULL, text TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL, decision_id TEXT, PRIMARY KEY(attempt_id,revision), UNIQUE(decision_id))"
        )
        columns = [
            (item["name"], item["type"].upper(), item["notnull"], item["pk"])
            for item in db.execute("PRAGMA table_info(work_review_revisions)")
        ]
        expected = [
            ("attempt_id", "TEXT", 1, 1),
            ("revision", "INTEGER", 1, 2),
            ("text", "TEXT", 1, 0),
            ("actor_id", "TEXT", 1, 0),
            ("created_at", "TEXT", 1, 0),
            ("decision_id", "TEXT", 0, 0),
        ]
        decision_unique = any(
            index["unique"]
            and not index["partial"]
            and [
                item["name"]
                for item in db.execute("SELECT name FROM pragma_index_info(?) ORDER BY seqno", (index["name"],))
            ]
            == ["decision_id"]
            for index in db.execute("PRAGMA index_list(work_review_revisions)")
        )
        if columns != expected or not decision_unique:
            _fail(
                "workspace_corrupt", "검토 본문 저장 구조가 완전하지 않습니다. 백업과 복구 상태를 확인해 주세요."
            )
        db.execute("INSERT OR IGNORE INTO work_schema VALUES(1,2)")
        db.execute("UPDATE work_schema SET version=2 WHERE id=1 AND version=1")
        db.execute("CREATE INDEX IF NOT EXISTS work_run_scope ON work_runs(system_id,factory_id,status)")
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_initial_procedures (system_id TEXT PRIMARY KEY, created_by TEXT NOT NULL, created_at TEXT NOT NULL)"
        )
        db.execute("CREATE INDEX IF NOT EXISTS work_attempt_job ON work_attempts(run_id,job_id,number)")
        # Additive indexes: the draft save time and try deletion read the audit by
        # target, and tries are looked up by mode. Older programs ignore both.
        db.execute("CREATE INDEX IF NOT EXISTS work_audit_target ON work_audit(target,action)")
        db.execute("CREATE INDEX IF NOT EXISTS work_run_try ON work_runs(mode,workflow_id)")
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_attempt_finished_immutable BEFORE UPDATE ON work_attempts WHEN OLD.status <> 'running' BEGIN SELECT RAISE(ABORT,'immutable completed attempt'); END"
        )
        # Published evidence and human decisions are append-only, including for
        # a later program version accidentally using an UPDATE.
        for table in ("work_versions", "work_decisions", "work_review_revisions"):
            for action in ("UPDATE", "DELETE"):
                if action == "DELETE" and table != "work_versions":
                    continue  # Replaced below by triggers that let only a try be deleted.
                db.execute(
                    f"CREATE TRIGGER IF NOT EXISTS {table}_{action.lower()}_immutable BEFORE {action} ON {table} BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
                )
        # Real attempts, decisions and review revisions still cannot be deleted.
        # A try's can: '처음부터' and the 24 hour cleanup remove it whole. The
        # relaxed triggers have new names, so a previous program re-creates its
        # strict ones on start; it never deletes, and the next start drops them.
        for name in (
            "work_attempt_delete_immutable",
            "work_decisions_delete_immutable",
            "work_review_revisions_delete_immutable",
        ):
            db.execute(f"DROP TRIGGER IF EXISTS {name}")
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_attempt_delete_keep_work BEFORE DELETE ON work_attempts WHEN NOT EXISTS (SELECT 1 FROM work_runs WHERE id=OLD.run_id AND mode='try') BEGIN SELECT RAISE(ABORT,'immutable attempt history'); END"
        )
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_decisions_delete_keep_work BEFORE DELETE ON work_decisions WHEN NOT EXISTS (SELECT 1 FROM work_runs WHERE id=OLD.run_id AND mode='try') BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
        )
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS work_review_revisions_delete_keep_work BEFORE DELETE ON work_review_revisions WHEN NOT EXISTS (SELECT 1 FROM work_attempts a JOIN work_runs r ON r.id=a.run_id WHERE a.id=OLD.attempt_id AND r.mode='try') BEGIN SELECT RAISE(ABORT,'immutable work evidence'); END"
        )

    async def _work_actor(self, user):
        actor = await self._user(user)
        try:
            rows = await _resolve(self.group_lookup(_value(actor, "id"))) if self.group_lookup else []
            if not isinstance(rows, (list, tuple)):
                raise ValueError("groups")
            groups = {_value(row, "id") for row in rows if isinstance(_value(row, "id"), str)}
        except Exception:
            _fail("authorization_unavailable", "현재 그룹 권한을 확인하지 못했습니다.")
        return actor, {"actor_id": _value(actor, "id"), "is_admin": _value(actor, "role") == "admin"}, groups

    def _work_authorize_scope(
        self, db, actor, groups, system_id, factory_id="", role="participant", *, read=None
    ):
        if system_id not in (*SYSTEMS, "COMMON"):
            _fail("scope_forbidden", "접근할 수 있는 작업 위치를 선택해 주세요.")
        if _value(actor, "role") == "admin":
            return
        actor_id = _value(actor, "id")
        # Only synchronous read transactions opt in. Cache rows, not an
        # actor's grant decision; writes and later requests always read anew.
        key = ("scope", system_id)
        if read is not None and key in read:
            mapping, access = read[key]
        else:
            mapping = (
                db.execute(
                    "SELECT group_id FROM system_groups WHERE system_id=? AND active=1", (system_id,)
                ).fetchone()
                if read is not None or role in ("manager", "viewer", "participant")
                else None
            )
            access = None
            if read is not None:
                access = tuple(
                    db.execute("SELECT * FROM work_access WHERE system_id=? AND active=1", (system_id,))
                )
                read[key] = (mapping, access)
        if role in ("manager", "viewer", "participant"):
            if mapping and mapping["group_id"] in groups:
                return
        for row in (
            access
            if access is not None
            else db.execute("SELECT * FROM work_access WHERE system_id=? AND active=1", (system_id,))
        ):
            if row["principal_id"] not in ({actor_id} if row["principal_kind"] == "user" else groups):
                continue
            if row["factory_id"] not in ("*", factory_id):
                continue
            roles = json.loads(row["roles"])
            if (
                role in roles
                or (role == "viewer" and set(roles) & set(ROLES))
                or (role == "participant" and "manager" in roles)
            ):
                return
        _fail("scope_forbidden", "이 작업 위치의 권한이 없습니다.")

    def _work_system_visible(self, db, actor, groups, system_id, *, read=None):
        try:
            self._work_authorize_scope(db, actor, groups, system_id, "", "viewer", read=read)
            return True
        except WorkflowError:
            for factory in db.execute("SELECT id FROM work_factories WHERE system_id=?", (system_id,)):
                try:
                    self._work_authorize_scope(db, actor, groups, system_id, factory["id"], "viewer", read=read)
                    return True
                except WorkflowError:
                    pass
        return False

    def _work_definition(self, db, actor, groups, workflow_id, manage=False, *, read=None):
        row = db.execute("SELECT * FROM work_definitions WHERE id=?", (workflow_id,)).fetchone()
        if not row:
            _fail("workflow_not_found", "접근할 수 있는 절차가 없습니다.")
        try:
            self._work_authorize_scope(
                db, actor, groups, row["system_id"], "", "manager" if manage else "viewer", read=read
            )
        except WorkflowError:
            if manage:
                raise
            allowed = False
            for factory in db.execute("SELECT id FROM work_factories WHERE system_id=?", (row["system_id"],)):
                try:
                    self._work_authorize_scope(
                        db, actor, groups, row["system_id"], factory["id"], "viewer", read=read
                    )
                    allowed = True
                    break
                except WorkflowError:
                    pass
            if not allowed:
                raise
        return row

    def _work_run(self, db, actor, groups, run_id, write=False, *, read=None):
        row = db.execute("SELECT * FROM work_runs WHERE id=?", (run_id,)).fetchone()
        return self._work_check_run(db, actor, groups, row, write=write, read=read)

    def _work_check_run(self, db, actor, groups, row, write=False, *, read=None):
        if not row:
            _run_not_found()
        # Runs belong to their factory/system, including records created before
        # this policy. Keep owner/sharing as historical data, not an access ACL.
        # The window key of a try is checked at the HTTP entry points instead:
        # background workers call this without one.
        self._work_authorize_scope(
            db,
            actor,
            groups,
            row["system_id"],
            row["factory_id"],
            "participant" if write else "viewer",
            read=read,
        )
        if write and _closed(row):
            _fail("run_closed", "종료된 진행 건은 기록으로 보존됩니다.")
        return row

    def _work_real_run(self, db, actor, groups, run_id, write=False, *, read=None):
        """A run for paths that never see tries: GET routes, exports and chat."""
        row = db.execute("SELECT * FROM work_runs WHERE id=?", (run_id,)).fetchone()
        if _is_try(row):
            _run_not_found()
        return self._work_check_run(db, actor, groups, row, write=write, read=read)

    def _work_try_gate(self, db, actor, groups, row, body):
        """Another window's try, or a try without its key, looks like no run at all.

        A try shows the procedure's draft, so like the draft it is for the
        procedure's managers only.
        """
        if _is_try(row):
            stored = (json.loads(row["snapshot"]).get("try") or {}).get("window")
            supplied = _try_window_hash(body)
            if not isinstance(stored, str) or not supplied or not hmac.compare_digest(stored, supplied):
                _run_not_found()
            if json.loads(row["snapshot"])["try"].get("published"):
                if row["owner"] != _value(actor, "id"):
                    _run_not_found()
                self._work_authorize_scope(db, actor, groups, row["system_id"], row["factory_id"], "participant")
            else:
                self._work_definition(db, actor, groups, row["workflow_id"], True)
        return row

    @staticmethod
    def _work_try_window(body):
        supplied = _try_window_hash(body)
        if not supplied:
            _fail("try_window_required", "이 창의 시험 정보를 확인하지 못했습니다. 화면을 새로 고쳐 주세요.")
        return supplied

    def _work_deadline(self, job, values):
        rule = job.get("deadline")
        if not rule:
            at = job.get("due_at")
            if not at:
                return {"at": None, "calendar_status": "unset", "reason": "deadline_unset"}
            try:
                due = datetime.fromisoformat(at.replace("Z", "+00:00"))
                if due.tzinfo is None:
                    return {"at": None, "calendar_status": "unknown", "reason": "deadline_timezone_required"}
                now = datetime.fromtimestamp(
                    self.operations.clock()
                    if hasattr(self, "operations")
                    else datetime.now(timezone.utc).timestamp(),
                    due.tzinfo,
                )
                return {
                    "at": due.isoformat(),
                    "days_remaining": (due.date() - now.date()).days,
                    "weekday": due.weekday(),
                    "calendar_status": "configured",
                    "timezone": str(due.tzinfo),
                }
            except (ValueError, AttributeError, TypeError):
                return {"at": None, "calendar_status": "unknown", "reason": "deadline_invalid"}
        if rule.get("calendar") == "business":
            return {
                "at": None,
                "calendar_status": "unknown",
                "reason": "business_calendar_unconfigured",
                "timezone": rule.get("timezone"),
                "input": rule.get("input"),
            }
        raw = values.get(rule.get("input"))
        if not raw:
            return {
                "at": None,
                "calendar_status": "unknown",
                "reason": "deadline_input_required",
                "input": rule.get("input"),
            }
        try:
            zone = ZoneInfo(rule["timezone"])
            base = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            local = base.astimezone(zone) if base.tzinfo else base.replace(tzinfo=zone)
            due = local + timedelta(days=rule["offset_days"])
            now = datetime.fromtimestamp(
                self.operations.clock()
                if hasattr(self, "operations")
                else datetime.now(timezone.utc).timestamp(),
                zone,
            )
            return {
                "at": due.isoformat(),
                "days_remaining": (due.date() - now.date()).days,
                "weekday": due.weekday(),
                "calendar_status": "calendar_days",
                "timezone": rule["timezone"],
                "input": rule["input"],
                "offset_days": rule["offset_days"],
                "holidays_checked": False,
            }
        except (ValueError, AttributeError, TypeError, ZoneInfoNotFoundError):
            return {"at": None, "calendar_status": "unknown", "reason": "deadline_invalid"}

    def _work_run_inputs(self, db, run, *, read=None):
        """Resolve common, factory and run values once, in override order."""
        values, sources = {}, {}
        for factory in dict.fromkeys(("", run["factory_id"])):
            key = ("settings", run["workflow_id"], factory)
            if read is not None and key in read:
                setting = read[key]
            else:
                setting = db.execute(
                    "SELECT * FROM work_settings WHERE workflow_id=? AND factory_id=?",
                    (run["workflow_id"], factory),
                ).fetchone()
                if read is not None:
                    read[key] = setting
            if setting:
                for key, value in json.loads(setting["values_json"]).items():
                    values[key] = value
                    sources[key] = {
                        "scope": "factory" if factory else "workflow",
                        "factory_id": factory,
                        "revision": setting["revision"],
                    }
        for key, value in json.loads(run["inputs"]).items():
            values[key] = value
            sources[key] = {"scope": "run", "revision": run["revision"]}
        return values, sources

    def _work_effective_inputs(self, job, values, sources, nodes):
        """Give each displayed or executed job its own inputs, including mutable lists."""
        if not job or job.get("type") != "j":
            _fail("job_not_found", "작업을 찾지 못했습니다.")
        deadline = self._work_deadline(job, values)
        deadline_id = (job.get("deadline") or {}).get("input")
        deadline_source = (
            {"input": deadline_id, "value": deepcopy(values.get(deadline_id)), "source": sources.get(deadline_id)}
            if deadline_id
            else None
        )
        inputs = {
            field["id"]: deepcopy(values[field["id"]])
            for field in routing.effective_fields(nodes, job)
            if field["id"] in values
            and (field.get("scope") != "factory" or sources[field["id"]]["scope"] == "factory")
        }
        return {
            "inputs": inputs,
            "settings_sources": {key: dict(sources[key]) for key in inputs},
            "deadline": deadline,
            "deadline_source": deadline_source,
        }

    def _work_snapshot(self, db, run, job_id, *, read=None):
        saved = json.loads(run["snapshot"])
        definition = saved["definition"]
        job = definition["nodes"].get(job_id)
        effective = self._work_effective_inputs(
            job, *self._work_run_inputs(db, run, read=read), definition["nodes"]
        )
        reference = deepcopy(job.get("tool_reference"))
        if job.get("api_binding"):
            binding = job["api_binding"]
            reference = {"kind": "api", "tool_id": binding["operation_id"], "version": binding["version"]}
        return {
            "job": deepcopy(job),
            "definition": deepcopy(definition),
            "version": run["version"],
            "definition_hash": saved["definition_hash"],
            "factory": saved.get("factory"),
            "condition_results": saved.get("condition_results", {}),
            "inputs": effective["inputs"],
            "settings_sources": effective["settings_sources"],
            "tool_reference": reference,
            "model_id": job.get("model_id"),
            "deadline": effective["deadline"],
            "deadline_source": effective["deadline_source"],
        }

    @staticmethod
    def _work_dependent_ids(definition, job_id, conditions=None):
        nodes = definition["nodes"]
        impacted = {job_id}
        changed = True
        while changed:
            changed = False
            for key, node in nodes.items():
                parents, parent = [], node.get("parent")
                while parent in nodes:
                    parents.append(parent)
                    parent = nodes[parent].get("parent")
                deps = set(node.get("deps", []))
                if node.get("type") == "j":
                    deps.update(_order_edges(definition, key, conditions))
                for parent in parents:
                    deps.update(nodes[parent].get("deps", []))
                expanded = set(deps)
                for dep in deps:
                    stack = [dep]
                    while stack:
                        item = stack.pop()
                        expanded.add(item)
                        stack.extend(nodes.get(item, {}).get("children", []))
                if key not in impacted and expanded & impacted:
                    impacted.add(key)
                    changed = True
        return impacted - {job_id}

    def _work_partial_confirmed(self, db, run, job):
        """A current human-confirmed read may advance without claiming completeness."""
        if job["status"] != "partial" or not job["current_attempt"]:
            return False
        attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        if not attempt or attempt["status"] != "partial":
            return False
        prior = json.loads(attempt["snapshot"])
        node = prior["job"]
        if (
            node.get("mode") != "tool"
            or node.get("result_block") == "change_request"
            or not node.get("api_binding")
        ):
            return False
        if (node.get("completion") or {}).get("kind") == "delivery":
            return False
        current = self._work_snapshot(db, run, job["job_id"])
        if not _closed(run) and (
            json.loads(attempt["inputs"]) != current["inputs"]
            or (prior.get("deadline_source") or {}).get("value")
            != (current.get("deadline_source") or {}).get("value")
            or not self._work_sources_current(db, run, prior)
        ):
            return False
        result = json.loads(attempt["result"] or "{}")
        required = {
            str(item["id"])
            for item in result.get("items", [])
            if isinstance(item, dict)
            and "id" in item
            and item.get("required", True)
            and (node.get("result_block") != "list_confirm" or item.get("selected", True))
        }
        if node.get("result_block") == "list_confirm" and not required:
            return False
        decisions = {
            row["item_id"]: row["verdict"]
            for row in db.execute(
                "SELECT item_id,verdict FROM work_decisions WHERE attempt_id=?", (attempt["id"],)
            )
        }
        return all(decisions.get(item) == "completed" for item in (required or {"job"}))

    def _work_partial_prerequisites(self, db, run, job_id):
        # Capture fresh evidence when starting an attempt, including after retries.
        def confirmed_attempt(key):
            row = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], key)).fetchone()
            if row and self._work_partial_confirmed(db, run, row):
                return row["current_attempt"]

        saved = json.loads(run["snapshot"])
        return self._work_partial_sources(
            saved["definition"], job_id, confirmed_attempt, saved.get("condition_results")
        )

    def _work_partial_sources(self, definition, job_id, confirmed_attempt, conditions=None):
        pending = list(self._work_prerequisite_jobs(definition, job_id, conditions))
        seen = set()
        partials = []
        while pending:
            key = pending.pop()
            if key in seen:
                continue
            seen.add(key)
            attempt_id = confirmed_attempt(key)
            if attempt_id:
                partials.append(
                    {"job_id": key, "name": definition["nodes"][key]["name"], "attempt_id": attempt_id}
                )
            pending.extend(self._work_prerequisite_jobs(definition, key, conditions))
        return sorted(partials, key=lambda item: item["job_id"])

    @staticmethod
    def _work_shared_search(node, attempt):
        snapshot = json.loads(attempt["snapshot"])
        return bool(
            node.get("shared_tool_id")
            and snapshot.get("shared_tool", {}).get("reference", {}).get("function") == "search_pages"
        )

    @staticmethod
    def _work_allows_empty_list(node, attempt):
        if WorkspaceMixin._work_shared_search(node, attempt):
            return True
        if not node.get("api_binding"):
            return False
        result = json.loads(attempt["result"]) if attempt["result"] else {}
        return (
            result.get("source") == "api" and result.get("completeness") == "empty" and result.get("items") == []
        )

    def _work_dependencies_ready(self, db, run_id, definition, job_id):
        node = definition["nodes"][job_id]
        resolved_policy = (
            node.get("dependency_policy") == "all_resolved"
            and node.get("mode") == "ai"
            and node.get("result_block") == "ai_review"
        )
        run = db.execute("SELECT * FROM work_runs WHERE id=?", (run_id,)).fetchone()
        saved = json.loads(run["snapshot"])
        conditions = saved.get("condition_results")
        if not routing.allowed(saved, job_id):
            return False
        handled = saved.get("path", {}).get("handled", [])
        for dependency in self._work_prerequisite_jobs(definition, job_id, conditions):
            job = db.execute(
                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run_id, dependency)
            ).fetchone()
            if not job:
                return False
            if job["reason"] == "delivery_unconfigured":
                return False
            if job["status"] == "completed" or dependency in handled and job["status"] == "failed":
                continue
            if self._work_partial_confirmed(db, run, job):
                continue
            if not resolved_policy or not job["current_attempt"]:
                return False
            attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
            current = self._work_snapshot(db, run, dependency)
            prior = json.loads(attempt["snapshot"]) if attempt else {}
            if (
                not attempt
                or attempt["status"] not in ("succeeded", "partial", "waiting_confirmation")
                or json.loads(attempt["inputs"]) != current["inputs"]
                or (prior.get("deadline_source") or {}).get("value")
                != (current.get("deadline_source") or {}).get("value")
                or not self._work_sources_current(db, run, prior)
            ):
                return False
            result = json.loads(attempt["result"]) if attempt["result"] else {}
            items = result.get("items", []) if isinstance(result, dict) else []
            required = {
                str(item["id"])
                for item in items
                if isinstance(item, dict) and "id" in item and item.get("required", True)
            } or {"job"}
            decisions = {
                row["item_id"]
                for row in db.execute(
                    "SELECT item_id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=?",
                    (run_id, dependency, attempt["id"]),
                )
            }
            if not required <= decisions:
                return False
        return True

    @staticmethod
    def _work_source_record(job, effective, decision_ids):
        return {
            "attempt_id": job["current_attempt"],
            "status": job["status"],
            "decision_ids": decision_ids,
            "input_hash": _hash(
                {
                    "inputs": effective["inputs"],
                    "deadline_value": (effective.get("deadline_source") or {}).get("value"),
                }
            ),
        }

    def _work_prerequisite_sources(self, db, run, job_id):
        """Bind every transitive prerequisite to the evidence used at start.

        A later upstream retry can happen while this job is in flight. Keep
        the actual result, but never let it confirm a newly changed source.
        Claim/release and unrelated run revisions do not change these values.
        """

        def fetch(source_id):
            row = db.execute(
                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], source_id)
            ).fetchone()
            if not row:
                return None
            snapshot = self._work_snapshot(db, run, source_id)
            decisions = [
                item["id"]
                for item in db.execute(
                    "SELECT id FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=? ORDER BY id",
                    (run["id"], source_id, row["current_attempt"]),
                )
            ]
            return self._work_source_record(row, snapshot, decisions)

        saved = json.loads(run["snapshot"])
        return self._work_collect_sources(saved["definition"], job_id, fetch, saved.get("condition_results"))

    def _work_collect_sources(self, definition, job_id, lookup, conditions=None):
        pending = list(self._work_prerequisite_jobs(definition, job_id, conditions))
        sources = {}
        while pending:
            source_id = pending.pop()
            if source_id in sources:
                continue
            record = lookup(source_id)
            if record is None:
                continue
            sources[source_id] = record
            pending.extend(self._work_prerequisite_jobs(definition, source_id, conditions))
        return sources

    def _work_sources_current(self, db, run, snapshot):
        return snapshot.get("prerequisite_sources", {}) == self._work_prerequisite_sources(
            db, run, snapshot["job"]["id"]
        )

    def _work_job_due(self, db, run, job):
        trigger = job.get("trigger", {})
        # A try is for trying a job now; scheduled offsets apply to real work only.
        if not trigger or _is_try(run):
            return None
        if "at" in trigger:
            return datetime.fromisoformat(trigger["at"].replace("Z", "+00:00")).timestamp()
        anchor = datetime.fromisoformat(run["created_at"].replace("Z", "+00:00")).timestamp()
        slot = db.execute(
            "SELECT scheduled_at FROM work_schedule_slots WHERE json_extract(data,'$.run_id')=? ORDER BY scheduled_at LIMIT 1",
            (run["id"],),
        ).fetchone()
        if slot:
            anchor = slot["scheduled_at"]
        return anchor + trigger["offset_seconds"]

    def _work_begin_attempt(
        self, db, actor, groups, run_id, job_id, expected_revision, inputs=None, options_snapshot=None
    ):
        run = self._work_run(db, actor, groups, run_id, write=True)
        _revision({"expected_revision": expected_revision}, run["revision"])
        job_row = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run_id, job_id)).fetchone()
        if not job_row or job_row["status"] == "excluded":
            _fail("job_unavailable", "실행할 수 있는 작업이 아닙니다.")
        if job_row["status"] == "running":
            _fail("execution_overlap", "이 작업의 실행 결과를 먼저 확인해 주세요.")
        if job_row["claim_actor"] and job_row["claim_actor"] != _value(actor, "id"):
            _fail("task_claimed", "다른 담당자가 처리 중입니다.")
        saved = json.loads(run["snapshot"])
        routing.check_idle(db, run_id, saved)
        snapshot = self._work_snapshot(db, run, job_id)
        if snapshot["condition_results"].get(job_id) is None:
            _fail("factory_condition_unknown", "공장 속성을 확인한 뒤 새 진행 건을 시작해 주세요.")
        if inputs is not None:
            _fail("input_save_required", "이번 입력을 먼저 저장한 뒤 실행해 주세요.")
        job = snapshot["job"]
        if not self._work_dependencies_ready(db, run_id, snapshot["definition"], job_id):
            _fail("prerequisite_required", "필수 선행 작업과 필요한 판정을 먼저 해결해 주세요.")
        due = self._work_job_due(db, run, job)
        now_seconds = (
            self.operations.clock() if hasattr(self, "operations") else datetime.now(timezone.utc).timestamp()
        )
        if due is not None and due > now_seconds:
            _fail("scheduled_time_required", "정해진 실행 시각이 되면 진행할 수 있습니다.")
        for field_id, record in (options_snapshot or {}).items():
            context = record.get("context", {})
            if (
                context.get("run_id") != run_id
                or context.get("job_id") != job_id
                or context.get("revision") != run["revision"]
                or context.get("input_hash") != _hash(snapshot["inputs"])
                or context.get("authorization_hash")
                != self._work_options_authority(db, actor, groups, run["system_id"])
            ):
                _fail("options_context_changed", "입력이 바뀌었습니다. 선택지를 다시 확인해 주세요.")
        errors = self._work_input_errors(
            db,
            snapshot["definition"],
            routing.effective_fields(snapshot["definition"]["nodes"], job),
            snapshot["inputs"],
            options_snapshot=options_snapshot,
            run_id=run_id,
        )
        if errors:
            _fail("input_required", "\n".join(errors))
        number = db.execute(
            "SELECT COALESCE(MAX(number),0)+1 FROM work_attempts WHERE run_id=? AND job_id=?", (run_id, job_id)
        ).fetchone()[0]
        attempt_id = str(uuid4())
        actor_id = _value(actor, "id")
        now = _now()
        snapshot["actor_id"] = actor_id
        snapshot["options"] = deepcopy(options_snapshot or {})
        snapshot["prerequisite_sources"] = self._work_prerequisite_sources(db, run, job_id)
        snapshot["partial_prerequisites"] = self._work_partial_prerequisites(db, run, job_id)
        db.execute(
            "INSERT INTO work_attempts VALUES(?,?,?,?,?,?,?,?,NULL,?,NULL)",
            (
                attempt_id,
                run_id,
                job_id,
                number,
                actor_id,
                _dump(snapshot["inputs"]),
                _dump(snapshot),
                "running",
                now,
            ),
        )
        db.execute(
            "UPDATE work_jobs SET status='running',revision=revision+1,current_attempt=?,claim_actor=?,reason='' WHERE run_id=? AND job_id=?",
            (attempt_id, actor_id, run_id, job_id),
        )
        for dependent in self._work_dependent_ids(
            snapshot["definition"], job_id, snapshot.get("condition_results")
        ):
            db.execute(
                "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='선행 작업 재실행' WHERE run_id=? AND job_id=? AND status NOT IN ('excluded','running','pending','blocked')",
                (run_id, dependent),
            )
        db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, run_id))
        if "path" in saved:
            routing.refresh(db, run_id)
        self._work_touch_try(db, run_id)
        return {
            "id": attempt_id,
            "run_id": run_id,
            "job_id": job_id,
            "number": number,
            "actor_id": actor_id,
            "inputs": snapshot["inputs"],
            "snapshot": snapshot,
            "status": "running",
            "revision": run["revision"] + 1,
        }

    @staticmethod
    def _work_prerequisite_jobs(definition, job_id, conditions=None):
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

    def _work_finish_attempt(self, db, attempt_id, status, result, *, require_review=False):
        if status not in (
            "succeeded",
            "failed",
            "partial",
            "api_pending",
            "unknown",
            "blocked",
            "waiting_confirmation",
            "cancelled",
        ):
            _fail("invalid_result", "실행 결과 상태를 확인해 주세요.")
        _public(result)
        row = db.execute("SELECT * FROM work_attempts WHERE id=?", (attempt_id,)).fetchone()
        if not row or row["status"] != "running":
            _fail("attempt_finished", "이미 기록된 실행 결과는 바꿀 수 없습니다.")
        job = json.loads(row["snapshot"])["job"]
        # Only an explicitly configured zero-row jump may bypass an API
        # review. Legacy publications retain their existing confirmation gate.
        skip_review = (
            job.get("route", {}).get("emptyMode") == "jump"
            and status == "succeeded"
            and result.get("status") == "succeeded"
            and result.get("completeness") in ("complete", "empty")
            and reviews.lookup_empty(job, result)
        )
        state = (
            (
                "waiting_confirmation"
                # A human submission is itself a review, including on an
                # older manual job with a disabled post-API confirmation.
                if require_review
                or (job.get("human_confirmation", True) and not skip_review)
                or job.get("result_block") == "item_verdict"
                or (job.get("mode") == "ai" and job.get("result_block") == "ai_review")
                else "completed"
            )
            if status == "succeeded"
            else status
        )
        run = db.execute("SELECT * FROM work_runs WHERE id=?", (row["run_id"],)).fetchone()
        current_snapshot = self._work_snapshot(db, run, row["job_id"])
        current_inputs = current_snapshot["inputs"]
        prior_snapshot = json.loads(row["snapshot"])
        deadline_changed = (prior_snapshot.get("deadline_source") or {}).get("value") != (
            current_snapshot.get("deadline_source") or {}
        ).get("value")
        if (
            state in ("completed", "waiting_confirmation", "api_pending") or state == "failed" and "route" in job
        ) and (
            current_inputs != json.loads(row["inputs"])
            or deadline_changed
            or not self._work_sources_current(db, run, prior_snapshot)
        ):
            state = "review_required"
        now = _now()
        db.execute(
            "UPDATE work_attempts SET status=?,result=?,finished_at=? WHERE id=? AND status='running'",
            (status, _dump(result), now, attempt_id),
        )
        db.execute(
            "UPDATE work_jobs SET status=?,revision=revision+1 WHERE run_id=? AND job_id=? AND current_attempt=?",
            (state, row["run_id"], row["job_id"], attempt_id),
        )
        db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, row["run_id"]))
        if "path" in json.loads(run["snapshot"]):
            routing.refresh(db, row["run_id"])
        return {"attempt_id": attempt_id, "status": state, "result": deepcopy(result)}

    @staticmethod
    def _work_evidence_references(snapshot):
        references = []
        if snapshot.get("tool_reference"):
            references.append(snapshot["tool_reference"])
        references.extend(
            record["source"]["reference"]
            for record in snapshot.get("options", {}).values()
            if record.get("source", {}).get("kind") == "tool"
        )
        references.extend(snapshot.get("source_references", []))
        return references

    def _work_manual_handoff(self, attempt):
        # A held manual checklist belongs to the shared run. External evidence
        # still belongs to the original reader, including option lookups.
        snapshot = json.loads(attempt["snapshot"])
        job = snapshot["job"]
        return (
            job.get("mode") == "human"
            and not job.get("api_binding")
            and not job.get("api_connections")
            and not snapshot.get("shared_tool")
            and not snapshot.get("evidence_attempt_ids")
            and not self._work_evidence_references(snapshot)
        )

    async def _work_check_evidence(self, actor, attempt):
        snapshot = (
            json.loads(attempt["snapshot"]) if isinstance(attempt["snapshot"], str) else attempt["snapshot"]
        )
        if attempt["actor_id"] != _value(actor, "id"):
            _fail("evidence_access_required", "본인 권한으로 근거를 다시 조회해 주세요.")
        if snapshot.get("shared_tool"):
            _fail(
                "evidence_access_required",
                "기존 도구의 권한을 확인할 수 없습니다. 연결된 API로 다시 조회해 주세요.",
            )
        refs = self._work_evidence_references(snapshot)
        if (
            snapshot["job"].get("mode") == "ai"
            and self._work_prerequisite_jobs(
                snapshot["definition"], snapshot["job"]["id"], snapshot.get("condition_results")
            )
            and not snapshot.get("evidence_attempt_ids")
        ):
            _fail("evidence_access_required", "근거의 권한을 다시 조회해 주세요.")
        api_refs = [ref for ref in refs if isinstance(ref, dict) and ref.get("kind") == "api"]
        if api_refs:
            from .api_http import authorize_service

            actor, _, groups = await self._work_actor(actor)
            with self._db() as db:
                for ref in api_refs:
                    operation = self.api_catalog.resolve(
                        db, ref["tool_id"], ref["version"], groups=groups, evidence=True
                    )
                    authorize_service(operation, actor)
        for ref in refs:
            if ref in api_refs:
                continue
            _fail("evidence_access_required", "이전 도구의 근거는 권한을 확인할 수 없어 열 수 없습니다.")

    async def _work_evidence_access(self, actor, groups, run_id=""):
        allowed, records = set(), []
        with self._db() as db:
            read = {}
            # The scan over all runs is for real work. A try is read by its id,
            # after the caller checked its window key.
            for run in db.execute(
                "SELECT * FROM work_runs" + (" WHERE id=?" if run_id else " WHERE mode<>'try'"),
                (run_id,) if run_id else (),
            ):
                try:
                    self._work_check_run(db, actor, groups, run, read=read)
                except WorkflowError:
                    continue
                records.extend(
                    dict(row)
                    for row in db.execute(
                        "SELECT * FROM work_attempts WHERE run_id=? AND actor_id=?",
                        (run["id"], _value(actor, "id")),
                    )
                )
        for attempt in records:
            try:
                await self._work_check_evidence(actor, attempt)
                allowed.add(attempt["id"])
            except Exception:
                pass
        return allowed

    def _work_view_attempts(self, db, actor, run_id, evidence_access):
        # Keep display order and only fetch review text for authorized attempts.
        by_attempt = {}
        visible = []
        allowed = evidence_access or frozenset()
        for attempt in db.execute("SELECT * FROM work_attempts WHERE run_id=? ORDER BY job_id,number", (run_id,)):
            item = dict(attempt)
            item["snapshot"] = json.loads(item["snapshot"])
            item["inputs"] = json.loads(item["inputs"])
            item["result"] = json.loads(item["result"]) if item["result"] else None
            # /external source permission is not inherited from sharing a
            # run. Until re-fetched as this actor, evidence stays actor-private.
            private = item["snapshot"]["job"].get("mode") != "human" or self._work_evidence_references(
                item["snapshot"]
            )
            if private and (item["actor_id"] != _value(actor, "id") or item["id"] not in allowed):
                item["result"] = None
                item["inputs"] = {}
                item["snapshot"] = {"job": item["snapshot"]["job"]}
                item["evidence_access"] = "requires_current_source_access"
            item["review_history"] = []
            by_attempt[item["id"]] = item
            if not item.get("evidence_access"):
                visible.append(item["id"])
        if visible:
            for record in db.execute(
                "SELECT * FROM work_review_revisions WHERE attempt_id IN (SELECT value FROM json_each(?)) "
                "ORDER BY attempt_id,revision",
                (_dump(visible),),
            ):
                by_attempt[record["attempt_id"]]["review_history"].append(dict(record))
        return by_attempt

    def _work_view_inputs(self, db, row, definition, jobs, by_attempt, *, read):
        # Historical inputs take precedence even when the actor's access changed.
        inputs = {}
        live = None
        closed = _closed(row)
        for key, job in jobs.items():
            current = by_attempt.get(job["current_attempt"])
            if closed and current:
                prior = current["snapshot"]
                inputs[key] = {
                    "inputs": current["inputs"],
                    "settings_sources": prior.get("settings_sources", {}),
                    "deadline": prior.get("deadline"),
                }
            else:
                if live is None:
                    live = self._work_run_inputs(db, row, read=read)
                inputs[key] = self._work_effective_inputs(definition["nodes"][key], *live, definition["nodes"])
        return inputs

    def _work_run_view(self, db, actor, groups, row, evidence_access=None, *, read=None):
        value = dict(row)
        value["can_write"], value["permission_reason"] = True, ""
        try:
            if read is None:
                self._work_run(db, actor, groups, row["id"], write=True)
            else:
                self._work_check_run(db, actor, groups, row, write=True, read=read)
        except WorkflowError as error:
            value["can_write"], value["permission_reason"] = False, error.code
        roles = {}
        for role in ("requester", "reviewer", "manager"):
            try:
                self._work_authorize_scope(
                    db, actor, groups, row["system_id"], row["factory_id"], role, read=read
                )
                roles[role] = True
            except WorkflowError:
                roles[role] = False
        value["sharing"] = json.loads(value["sharing"])
        value["inputs"] = json.loads(value["inputs"])
        snapshot = json.loads(value.pop("snapshot"))
        value.update(snapshot)
        if (unit := value.get("unit84", {})).get("kind") == "api":
            connection = value["definition"]["nodes"][unit["key"]]["api_connections"][0]
            try:
                self.api_catalog.resolve(
                    db, connection["operation_id"], connection["version"], groups=groups, evidence=True
                )
            except WorkflowError:
                unit["title"] = "API"
        value.pop("base_conditions", None)
        trying = _is_try(row)
        if trying:
            # A try is stored as cancelled so the previous program ignores it
            # (rollback); mode='try' is live here. The window hash never leaves.
            binding = value.pop("try", None) or {}
            value["status"] = "open"
        jobs = {
            item["job_id"]: dict(item)
            for item in db.execute("SELECT * FROM work_jobs WHERE run_id=?", (row["id"],))
        }
        by_attempt = self._work_view_attempts(db, actor, row["id"], evidence_access)
        attempts = list(by_attempt.values())
        for receipt in value.get("path", {}).get("receipts", []):
            if by_attempt.get(receipt["attempt_id"], {}).get("evidence_access"):
                receipt.pop("rule", None)
                if receipt.pop("problem", None) and not receipt.get("resolved_by"):
                    # Preserve the outcome without disclosing why a lookup needs review.
                    receipt["unresolved"] = True
                receipt["via"] = "private"
        decisions = {}
        for item in db.execute(
            "SELECT * FROM work_decisions WHERE run_id=? ORDER BY job_id,created_at,id", (row["id"],)
        ):
            decisions.setdefault(item["job_id"], []).append(dict(item))
        definition = value["definition"]
        # Compare against the same evidence as a fresh command, without reading
        # each ancestor once per descendant. Closed attempts keep their inputs.
        closed = _closed(row)
        inputs = self._work_view_inputs(db, row, definition, jobs, by_attempt, read=read)
        sources = {}
        if attempts and not closed:
            for key, job in jobs.items():
                ids = sorted(
                    item["id"] for item in decisions.get(key, ()) if item["attempt_id"] == job["current_attempt"]
                )
                sources[key] = self._work_source_record(job, inputs[key], ids)
        for job in jobs.values():
            current = by_attempt.get(job["current_attempt"])
            node = definition["nodes"][job["job_id"]]
            job["can_execute"], job["permission_reason"] = value["can_write"], value["permission_reason"]
            assignee = node.get("assignee")
            assigned = not assignee or assignee.get("id") in (
                {_value(actor, "id")} if assignee.get("kind") == "user" else groups
            )
            if node.get("mode", "human") == "human" and not assigned:
                job["can_execute"], job["permission_reason"] = False, "assignee_required"
            if job["claim_actor"] and job["claim_actor"] != _value(actor, "id"):
                job["can_execute"], job["permission_reason"] = False, "task_claimed"
            if "path" in snapshot:
                job["path_ready"] = routing.allowed(snapshot, job["job_id"])
                job["failure_handled"] = job["job_id"] in snapshot["path"]["handled"]
            job["tool_connection_required"] = tool_connection_required(node)
            if job["tool_connection_required"]:
                job["can_execute"], job["permission_reason"] = False, "tool_connection_required"
            job["can_decide"] = bool(
                job["can_execute"] and assigned and (not current or not current.get("evidence_access"))
            )
            # Request preparation/approval/status lookup have distinct existing
            # server roles; an approver need not be the current job claimant.
            # A try never sends an EES change request.
            job["can_request"] = bool(
                value["can_write"] and roles["requester"] and not trying and not job["tool_connection_required"]
            )
            job["can_review_request"] = bool(value["can_write"] and roles["reviewer"] and not trying)
            job["can_reconcile"] = roles["requester"] and not trying
            job["can_manage_settings"] = roles["manager"]
            job["review_draft"] = (
                deepcopy(current["review_history"][-1]) if current and current.get("review_history") else None
            )
            job["result_revision"] = current["number"] if current else None
            prior = current["snapshot"] if current else {}
            effective = inputs[job["job_id"]]
            job["effective_inputs"] = effective["inputs"]
            job["deadline"] = effective["deadline"]
            job["settings_sources"] = effective["settings_sources"]
            job["missing_inputs"] = input_errors(
                routing.effective_fields(definition["nodes"], node),
                effective["inputs"],
                options_snapshot=prior.get("options"),
            )
            job["result_stale"] = bool(
                not closed
                and current
                and current["actor_id"] == _value(actor, "id")
                and not current.get("evidence_access")
                and (
                    current["inputs"] != effective["inputs"]
                    or (prior.get("deadline_source") or {}).get("value")
                    != (effective.get("deadline_source") or {}).get("value")
                    or prior.get("prerequisite_sources", {})
                    != self._work_collect_sources(
                        definition, prior["job"]["id"], sources.get, snapshot.get("condition_results")
                    )
                )
            )
            job["decisions"] = decisions.get(job["job_id"], [])
            job["partial_confirmed"] = self._work_partial_confirmed(db, row, job)
            job["partial_prerequisites"] = prior.get("partial_prerequisites")

        # A prerequisite may come after its consumer in display order. Preserve
        # any attempt's frozen list (even an empty one) before deriving live data.
        confirmed = {key: job["current_attempt"] for key, job in jobs.items() if job["partial_confirmed"]}
        for job in jobs.values():
            if job["partial_prerequisites"] is None:
                job["partial_prerequisites"] = (
                    self._work_partial_sources(
                        definition, job["job_id"], confirmed.get, snapshot.get("condition_results")
                    )
                    if confirmed
                    else []
                )
            current_decisions = [
                item for item in job["decisions"] if item["attempt_id"] == job["current_attempt"]
            ]
            job["decision_summary"] = {
                "confirmed": len(current_decisions),
                "all_approved": job["status"] == "completed"
                and bool(current_decisions)
                and all(item["verdict"] == "completed" for item in current_decisions),
            }
        reviews.present(value, jobs, by_attempt)
        value["jobs"], value["attempts"] = jobs, attempts
        value["progress"] = {
            "completed": sum(item["status"] == "completed" for item in jobs.values()),
            "total": sum(item["status"] != "excluded" for item in jobs.values()),
            "excluded": sum(item["status"] == "excluded" for item in jobs.values()),
            "confirmed_partial": sum(item["partial_confirmed"] for item in jobs.values()),
        }
        if "path" in snapshot:
            value["progress"]["handled"] = len(snapshot["path"]["handled"])
        value["progress"]["remaining"] = (
            value["progress"]["total"]
            - value["progress"]["completed"]
            - value["progress"]["confirmed_partial"]
            - value["progress"].get("handled", 0)
        )
        if trying:
            value["trial"] = True
            started = bool(attempts or value["inputs"] or any(job["decisions"] for job in jobs.values()))
            value["try"] = {
                "draft_hash": binding.get("draft_hash"),
                "saved_at": binding.get("saved_at"),
                "changed": list(binding.get("changed", [])),
                "started": started,
            }
        return value

    def _work_workflow_view(self, db, actor, groups, row, *, read=None):
        value = {
            key: row[key]
            for key in ("id", "system_id", "revision", "published_version", "created_by", "updated_at")
        }
        try:
            self._work_authorize_scope(db, actor, groups, row["system_id"], "", "manager", read=read)
            value["draft"] = json.loads(row["draft"])
            if training.data_sources(value["draft"]) == {"local"}:
                value["draft_local"] = True
            value["can_manage"] = True
            value["validation"] = json.loads(row["validation"]) if row["validation"] else None
        except WorkflowError:
            value["can_manage"] = False
        versions = list(
            db.execute("SELECT * FROM work_versions WHERE workflow_id=? ORDER BY version DESC", (row["id"],))
        )
        value["versions"] = [
            {
                **{key: version[key] for key in ("version", "hash", "publisher", "published_at")},
                "definition": json.loads(version["definition"]),
            }
            for version in versions
        ]
        value["published"] = next(
            (
                json.loads(version["definition"])
                for version in versions
                if version["version"] == row["published_version"]
            ),
            None,
        )
        if value["can_manage"]:
            value.update(self._work_draft_state(db, row, value["draft"], value["published"]))
        # Saving no longer publishes (mock 21). The team's work list shows what
        # was published; an unpublished draft keeps its own values for managers.
        shown = value["published"] or value.get("draft") or {}
        if training.data_sources(shown) == {"local"}:
            value["local"] = True
        value["name"] = shown.get("name", "")
        value["mode"] = shown.get("mode", "on_demand")
        value["execution_scope"] = shown.get("execution_scope")
        value["category"] = shown.get("category", "ops")
        value["settings"] = []
        for setting in db.execute("SELECT * FROM work_settings WHERE workflow_id=?", (row["id"],)):
            try:
                self._work_authorize_scope(
                    db, actor, groups, row["system_id"], setting["factory_id"], "viewer", read=read
                )
            except WorkflowError:
                continue
            value["settings"].append(
                {
                    "factory_id": setting["factory_id"],
                    "values": json.loads(setting["values_json"]),
                    "revision": setting["revision"],
                }
            )
        return value

    @staticmethod
    def _work_draft_saved_at(db, row):
        # The audit holds one row per successful command, so its newest content
        # write is the draft's save time; updated_at also moves on publication.
        saved = db.execute(
            "SELECT MAX(created_at) FROM work_audit WHERE target=? AND action IN ('save_draft','create_workflow','copy_workflow')",
            (row["id"],),
        ).fetchone()[0]
        return saved or row["updated_at"]

    @classmethod
    def _work_draft_state(cls, db, row, draft, published):
        """Draft content identity for managers. Publishing and unpublishing bump the
        revision without changing content, so tries compare draft_hash instead."""
        draft_hash = _draft_hash(draft)
        return {
            "draft_hash": draft_hash,
            "draft_saved_at": cls._work_draft_saved_at(db, row),
            "unpublished_changes": published is not None and _draft_hash(published) != draft_hash,
        }

    @staticmethod
    def _work_options_authority(db, actor, groups, system_id):
        grants = [
            dict(row)
            for row in db.execute(
                "SELECT * FROM work_access WHERE system_id=? AND active=1 ORDER BY id", (system_id,)
            )
            if row["principal_id"] in ({_value(actor, "id")} if row["principal_kind"] == "user" else groups)
        ]
        owners = [
            dict(row)
            for row in db.execute("SELECT * FROM system_groups WHERE system_id=? AND active=1", (system_id,))
            if row["group_id"] in groups
        ]
        return _hash(
            {
                "actor": _value(actor, "id"),
                "role": _value(actor, "role"),
                "groups": sorted(groups),
                "grants": grants,
                "owners": owners,
            }
        )

    def _work_options_context(self, db, actor, groups, body):
        run_id, workflow_id, job_id, field_id = (
            body.get(key, "") for key in ("run_id", "workflow_id", "job_id", "field_id")
        )
        if run_id:
            run = self._work_run(db, actor, groups, run_id)
            routing.check_active(json.loads(run["snapshot"]), job_id)
            if workflow_id and workflow_id != run["workflow_id"]:
                _fail("options_context_changed", "진행 건과 절차가 다릅니다.")
            snapshot = self._work_snapshot(db, run, job_id)
            definition, values = snapshot["definition"], snapshot["inputs"]
            workflow_id, revision, factory_id = run["workflow_id"], run["revision"], run["factory_id"]
        else:
            row = self._work_definition(db, actor, groups, workflow_id)
            try:
                self._work_authorize_scope(db, actor, groups, row["system_id"], "", "manager")
                definition = json.loads(row["draft"])
            except WorkflowError:
                published = db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                    (workflow_id, row["published_version"]),
                ).fetchone()
                if not published:
                    _fail("publication_required", "게시된 절차를 선택해 주세요.")
                definition = json.loads(published["definition"])
            revision, factory_id, values = row["revision"], body.get("factory_id", ""), {}
            self._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "viewer")
            for scope in ("", factory_id):
                setting = db.execute(
                    "SELECT values_json FROM work_settings WHERE workflow_id=? AND factory_id=?",
                    (workflow_id, scope),
                ).fetchone()
                if setting:
                    values.update(json.loads(setting["values_json"]))
        node = definition["nodes"].get(job_id)
        if not node or node.get("type") != "j":
            _fail("job_not_found", "선택지를 조회할 작업을 확인해 주세요.")
        fields = {field["id"]: field for field in routing.effective_fields(definition["nodes"], node)}
        field = fields.get(field_id)
        if not field or field.get("type") not in ("single", "multi"):
            _fail("field_not_found", "선택 입력을 확인해 주세요.")
        supplied = body.get("inputs", {})
        if not isinstance(supplied, dict) or any(key not in fields for key in supplied):
            _fail("invalid_inputs", "이 작업에 선언된 입력만 조회에 사용할 수 있습니다.")
        values.update(deepcopy(supplied))
        values = {key: value for key, value in values.items() if key in fields}
        errors = self._work_input_errors(
            db, definition, list(fields.values()), values, complete=False, run_id=run_id or None
        )
        if errors:
            _fail("invalid_inputs", "\n".join(errors))
        context = {
            "workflow_id": workflow_id,
            "run_id": run_id,
            "job_id": job_id,
            "field_id": field_id,
            "revision": revision,
            "input_hash": _hash(values),
            "system_id": definition["system_id"],
            "factory_id": factory_id,
            "authorization_hash": self._work_options_authority(db, actor, groups, definition["system_id"]),
        }
        return field, values, context

    async def _work_input_options(self, user, body):
        actor, capabilities, groups = await self._work_actor(user)
        _public(body)
        with self._db() as db:
            field, values, context = self._work_options_context(db, actor, groups, body)
        source = field.get("options_source", "manual")
        query = field.get("options_query", {})
        if source == "manual":
            options = [
                {"id": item.get("id"), "name": item.get("name", str(item.get("id")))}
                if isinstance(item, dict)
                else {"id": item, "name": str(item)}
                for item in field.get("options", [])
            ]
            provenance = {"kind": "manual", "definition_revision": context["revision"]}
        elif not _options_query_valid(field):
            _fail("options_unconfigured", "현재 권한으로 조회하는 선택지 연결이 구성되지 않았습니다.")
        elif source == "common":
            options = []
            if query["kind"] == "groups":
                options = [
                    {"id": group["id"], "name": group["name"]}
                    for group in await self._groups_directory()
                    if capabilities["is_admin"] or group["id"] in groups
                ]
            else:
                with self._db() as db:
                    if query["kind"] == "systems":
                        options = [
                            {"id": system, "name": system}
                            for system in (*SYSTEMS, "COMMON")
                            if self._work_system_visible(db, actor, groups, system)
                        ]
                    else:
                        for row in db.execute(
                            "SELECT id,name,system_id FROM work_factories WHERE system_id=? ORDER BY name,id",
                            (context["system_id"],),
                        ):
                            try:
                                self._work_authorize_scope(
                                    db, actor, groups, row["system_id"], row["id"], "viewer"
                                )
                                options.append({"id": row["id"], "name": row["name"]})
                            except WorkflowError:
                                pass
            provenance = {"kind": "common", "registry": query["kind"]}
        else:
            _fail("options_unconfigured", "입력 선택지는 직접 정의하거나 공통 설정 목록에서 선택해 주세요.")
        # No private data or stale dependency response crosses a scope change.
        actor, capabilities, groups = await self._work_actor(actor)
        with self._db() as db:
            _, _, latest = self._work_options_context(db, actor, groups, body)
            if latest != context:
                _fail("options_context_changed", "작업이나 입력이 바뀌었습니다. 선택지를 다시 조회해 주세요.")
        return {"ok": True, "options": options, "source": provenance, "context": context}

    async def input_options(self, user, body):
        try:
            if not isinstance(body, dict):
                _fail("invalid_inputs", "선택지 조회 대상을 확인해 주세요.")
            if isinstance(body.get("run_id"), str) and body["run_id"]:
                actor, _, groups = await self._work_actor(user)
                with self._db() as db:
                    self._work_try_gate(
                        db,
                        actor,
                        groups,
                        db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(),
                        body,
                    )
            return await self._work_input_options(user, body)
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except Exception:
            return {
                "ok": False,
                "error": {"code": "options_unavailable", "message": "선택지 조회를 완료하지 못했습니다."},
            }

    async def _work_resolve_job_options(self, user, run_id, job_id):
        actor, _, groups = await self._work_actor(user)
        with self._db() as db:
            run = self._work_run(db, actor, groups, run_id)
            routing.check_active(json.loads(run["snapshot"]), job_id)
            snapshot = self._work_snapshot(db, run, job_id)
            fields = routing.effective_fields(snapshot["definition"]["nodes"], snapshot["job"])
        results = {}
        for field in fields:
            if field.get("options_source", "manual") != "manual":
                result = await self._work_input_options(
                    actor, {"run_id": run_id, "job_id": job_id, "field_id": field["id"]}
                )
                results[field["id"]] = {key: result[key] for key in ("options", "source", "context")}
        return results

    def _work_people_user_ids(self, db, actor, groups, *, read=None):
        user_ids = {_value(actor, "id")}
        for row in db.execute(
            "SELECT DISTINCT principal_id,system_id,factory_id FROM work_access WHERE active=1 AND principal_kind='user'"
        ):
            try:
                self._work_authorize_scope(
                    db,
                    actor,
                    groups,
                    row["system_id"],
                    "" if row["factory_id"] == "*" else row["factory_id"],
                    "viewer",
                    read=read,
                )
                user_ids.add(row["principal_id"])
            except WorkflowError:
                pass
        return user_ids

    async def _work_people(self, actor, capabilities, groups):
        groups_directory = await self._groups_directory()
        groups_directory = [
            group for group in groups_directory if capabilities["is_admin"] or group["id"] in groups
        ]
        with self._db() as db:
            user_ids = self._work_people_user_ids(db, actor, groups)
        people = []
        for user_id in sorted(user_ids):
            person = await _resolve(self.user_lookup(user_id))
            if person and _value(person, "role") in ("admin", "user"):
                name = _value(person, "name", user_id)
                people.append(
                    {"id": user_id, "name": name, "label": name, "value": {"kind": "user", "id": user_id}}
                )
        people.extend(
            {
                "id": group["id"],
                "name": group["name"],
                "label": group["name"],
                "value": {"kind": "group", "id": group["id"]},
            }
            for group in groups_directory
        )
        return people, groups_directory

    async def workspace_state(self, user, workflow_id="", run_id="", system_id="", factory_id=""):
        try:
            actor, capabilities, groups = await self._work_actor(user)
            observed_role, observed_groups = _value(actor, "role"), groups
            people, groups_directory = await self._work_people(actor, capabilities, groups)
            evidence_access = await self._work_evidence_access(actor, groups)
            actor, capabilities, groups = await self._work_actor(actor)
            if _value(actor, "role") != observed_role or groups != observed_groups:
                _fail("scope_changed", "권한이 변경되었습니다. 다시 열어 주세요.")
            with self._db() as db:
                # This cache ends with this synchronous SQLite snapshot. Never
                # carry it across awaits, commands or later requests.
                read = {}
                # Directory candidates were fetched before awaits. Scope
                # grants can change even when the actor's role/groups do not.
                # Filter without another await using this final DB snapshot.
                user_ids = self._work_people_user_ids(db, actor, groups, read=read)
                groups_directory = [
                    group for group in groups_directory if capabilities["is_admin"] or group["id"] in groups
                ]
                visible_ids = {"user": user_ids, "group": {group["id"] for group in groups_directory}}
                people = [
                    person for person in people if person["value"]["id"] in visible_ids[person["value"]["kind"]]
                ]
                if system_id:
                    if factory_id:
                        self._work_authorize_scope(db, actor, groups, system_id, factory_id, "viewer", read=read)
                    elif not self._work_system_visible(db, actor, groups, system_id, read=read):
                        _fail("scope_forbidden", "이 작업 위치의 권한이 없습니다.")
                factories, systems, workflows, runs, workflow_active_runs = [], [], [], [], []
                # The scope picker may show denied names, not their settings,
                # grants or work data. Keep these display-only options separate
                # from the authorized collections consumed by other screens.
                scope_options = {"systems": [], "factories": []}
                for system in (*SYSTEMS, "COMMON"):
                    # Switching system clears the current factory. Offer every
                    # system the actor can enter in that target context; work
                    # data below still uses the requested system/factory ACL.
                    allowed, role = self._work_system_visible(db, actor, groups, system, read=read), ""
                    if allowed:
                        systems.append(system)
                        role = "participant"
                        try:
                            self._work_authorize_scope(db, actor, groups, system, "", "manager", read=read)
                            role = "owner"
                        except WorkflowError:
                            pass
                    scope_options["systems"].append(
                        {"id": system, "name": system, "role": role, "allowed": allowed}
                    )
                for row in db.execute("SELECT * FROM work_factories ORDER BY name,id"):
                    if system_id and row["system_id"] != system_id:
                        continue
                    # Without a selected system, keep factory identities within
                    # systems this actor can enter. Denied factories inside a
                    # visible system remain display-only picker options.
                    if not system_id and row["system_id"] not in systems:
                        continue
                    allowed, role = False, ""
                    try:
                        self._work_authorize_scope(
                            db, actor, groups, row["system_id"], row["id"], "viewer", read=read
                        )
                        allowed, role = True, "participant"
                    except WorkflowError:
                        pass
                    # A manager for one factory is not a system-wide manager.
                    if allowed:
                        try:
                            self._work_authorize_scope(
                                db, actor, groups, row["system_id"], row["id"], "manager", read=read
                            )
                            role = "owner"
                        except WorkflowError:
                            pass
                    scope_options["factories"].append(
                        {key: row[key] for key in ("id", "name", "system_id")}
                        | {"role": role, "allowed": allowed}
                    )
                    if not allowed:
                        continue
                    item = dict(row)
                    item["attributes"] = json.loads(item["attributes"])
                    item["role"] = role
                    factories.append(item)
                for row in db.execute("SELECT * FROM work_definitions ORDER BY updated_at DESC,id"):
                    if system_id and row["system_id"] != system_id:
                        continue
                    try:
                        if factory_id:
                            self._work_authorize_scope(
                                db, actor, groups, row["system_id"], factory_id, "viewer", read=read
                            )
                        elif not self._work_system_visible(db, actor, groups, row["system_id"], read=read):
                            continue
                        item = self._work_workflow_view(db, actor, groups, row, read=read)
                        if item["can_manage"] or item["published_version"] is not None:
                            workflows.append(item)
                    except WorkflowError:
                        continue
                # A try is not real work: never a record, ongoing work or last result.
                for row in db.execute("SELECT * FROM work_runs WHERE mode<>'try' ORDER BY created_at DESC,id"):
                    if workflow_id and row["workflow_id"] == workflow_id and row["status"] not in TERMINAL:
                        try:
                            self._work_check_run(db, actor, groups, row, read=read)
                            workflow_active_runs.append(
                                {
                                    key: row[key]
                                    for key in (
                                        "id",
                                        "workflow_id",
                                        "system_id",
                                        "factory_id",
                                        "owner",
                                        "status",
                                        "version",
                                        "revision",
                                        "created_at",
                                    )
                                }
                            )
                        except WorkflowError:
                            pass
                    system_scope = json.loads(row["snapshot"])["definition"].get("execution_scope") == "system"
                    if (
                        system_id
                        and row["system_id"] != system_id
                        or factory_id
                        and row["factory_id"] != factory_id
                        and not system_scope
                    ):
                        continue
                    try:
                        self._work_check_run(db, actor, groups, row, read=read)
                    except WorkflowError:
                        continue
                    runs.append(self._work_run_view(db, actor, groups, row, evidence_access, read=read))
                selected_workflow = None
                historical_run = bool(
                    self.has_archived_definitions
                    and run_id
                    and workflow_id
                    and db.execute(
                        "SELECT 1 FROM work_guide_archive_definitions d JOIN work_runs r ON r.workflow_id=d.id "
                        "WHERE d.id=? AND r.id=? AND r.mode<>'try'",
                        (workflow_id, run_id),
                    ).fetchone()
                )
                if workflow_id and not historical_run:
                    row = self._work_definition(db, actor, groups, workflow_id, read=read)
                    existing = next((item for item in workflows if item["id"] == workflow_id), None)
                    selected_workflow = (
                        deepcopy(existing)
                        if existing is not None
                        else self._work_workflow_view(db, actor, groups, row, read=read)
                    )
                selected_run = None
                if run_id:
                    # GET has no window key: a try is read only through try_state.
                    row = self._work_real_run(db, actor, groups, run_id, read=read)
                    existing = next((item for item in runs if item["id"] == run_id), None)
                    selected_run = (
                        deepcopy(existing)
                        if existing is not None
                        else self._work_run_view(db, actor, groups, row, evidence_access, read=read)
                    )
                if (
                    selected_workflow
                    and system_id
                    and selected_workflow["system_id"] != system_id
                    or selected_run
                    and (
                        workflow_id
                        and selected_run["workflow_id"] != workflow_id
                        or system_id
                        and selected_run["system_id"] != system_id
                        or factory_id
                        and selected_run["factory_id"] != factory_id
                        and selected_run["definition"].get("execution_scope") != "system"
                    )
                ):
                    _fail(
                        "target_mismatch",
                        "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요.",
                    )
                if factory_id and selected_workflow:
                    factory = db.execute(
                        "SELECT system_id FROM work_factories WHERE id=?", (factory_id,)
                    ).fetchone()
                    if not factory or factory["system_id"] != selected_workflow["system_id"]:
                        _fail(
                            "target_mismatch",
                            "선택한 공장과 절차의 시스템이 다릅니다. 작업 위치를 다시 선택해 주세요.",
                        )
                    # The picker includes denied names. Only the authorized factory
                    # collection carries attributes that can contribute to a preview.
                    site = next((item for item in factories if item["id"] == factory_id), None)
                    definition = selected_workflow.get("draft") or selected_workflow["published"]
                    if (
                        site
                        and isinstance(site["attributes"], dict)
                        and isinstance(definition, dict)
                        and definition.get("execution_scope") != "system"
                    ):
                        attributes = {**site["attributes"], "factory_id": factory_id}
                        selected_workflow["factory_preview"] = {
                            "factory_id": factory_id,
                            "revision": selected_workflow["revision"],
                            "conditions": _factory_condition_results(definition, attributes),
                        }
                capabilities["managed_systems"] = []
                for system in systems:
                    try:
                        self._work_authorize_scope(db, actor, groups, system, "", "manager", read=read)
                        capabilities["managed_systems"].append(system)
                    except WorkflowError:
                        pass
                capabilities["can_author"] = bool(capabilities["managed_systems"])
                if selected_workflow:
                    # A visible system or factory is not necessarily writable.
                    # Use the same participant check as start_run, scoped to this
                    # selection. Commands always authorize again in the write.
                    selected_system = selected_workflow["system_id"]

                    def participant_at(site_id):
                        try:
                            self._work_authorize_scope(
                                db, actor, groups, selected_system, site_id, "participant", read=read
                            )
                            return True
                        except WorkflowError as error:
                            if error.code != "scope_forbidden":
                                raise
                            return False

                    capabilities["start_access"] = {
                        "system_id": selected_system,
                        "system": participant_at(""),
                        "factory_ids": [
                            f["id"]
                            for f in factories
                            if f["system_id"] == selected_system and participant_at(f["id"])
                        ],
                    }
                access = (
                    [
                        dict(row) | {"roles": json.loads(row["roles"])}
                        for row in db.execute("SELECT * FROM work_access ORDER BY id")
                    ]
                    if capabilities["is_admin"]
                    else []
                )
                return {
                    "ok": True,
                    "protocol": 2,
                    "capabilities": capabilities,
                    "systems": systems,
                    "factories": factories,
                    "scope_options": scope_options,
                    "workflows": workflows,
                    "runs": runs,
                    "workflow": selected_workflow,
                    "run": selected_run,
                    "workflow_active_runs": workflow_active_runs,
                    "access": access,
                    "people": people,
                    "groups_directory": groups_directory,
                }
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "workspace_unavailable",
                    "message": "업무 저장 상태를 확인하지 못했습니다. 기존 자료를 초기화하지 않았습니다.",
                },
            }

    async def workspace_export(self, user, run_id):
        if not isinstance(run_id, str) or not run_id:
            return {"ok": False, "error": {"code": "run_not_found", "message": "내보낼 진행 건을 선택해 주세요."}}
        state = await self.workspace_state(user, run_id=run_id)
        if not state.get("ok"):
            return state
        run = deepcopy(state["run"])
        return {"ok": True, "format": "ees-work-run", "schema": 1, "exported_at": _now(), "run": run}

    async def _work_validate_people(self, value):
        if isinstance(value, list):
            for child in value:
                await self._work_validate_people(child)
        elif isinstance(value, dict):
            if set(value) == {"kind", "id"} and value.get("kind") in ("user", "group"):
                if value["kind"] == "user":
                    person = await _resolve(self.user_lookup(value["id"]))
                    if (
                        not person
                        or _value(person, "role") not in ("user", "admin")
                        or _value(person, "id") != value["id"]
                    ):
                        _fail("user_required", "현재 승인된 사용자를 선택해 주세요.")
                else:
                    groups = await self._groups_directory()
                    if value["id"] not in {group["id"] for group in groups}:
                        _fail("group_required", "현재 그룹을 선택해 주세요.")
            else:
                for child in value.values():
                    await self._work_validate_people(child)

    def _work_receipt_authorize(self, db, actor, groups, body, response, evidence_access=None):
        if body.get("action") == "initialize_procedures":
            self._work_authorize_scope(db, actor, groups, body.get("system_id"), "", "manager")
        if response.get("run_id"):
            run = self._work_try_gate(
                db, actor, groups, self._work_run(db, actor, groups, response["run_id"]), body
            )
            if response.get("run"):
                response["run"] = self._work_run_view(db, actor, groups, run, evidence_access)
        if response.get("workflow_id"):
            self._work_definition(
                db,
                actor,
                groups,
                response["workflow_id"],
                body.get("action")
                in {
                    "create_workflow",
                    "copy_workflow",
                    "save_draft",
                    "validate_workflow",
                    "publish_workflow",
                    "unpublish_workflow",
                    "try_open",
                    "try_restart",
                },
            )
            if body.get("action") == "save_settings":
                definition = self._work_definition(db, actor, groups, response["workflow_id"])
                self._work_authorize_scope(
                    db, actor, groups, definition["system_id"], body.get("factory_id", ""), "manager"
                )
        if body.get("action") in ("save_access", "save_factory") and _value(actor, "role") != "admin":
            _fail("admin_required", "현재 관리자 권한을 확인해 주세요.")

    async def _work_skill_resources(self, actor, definition):
        errors = [
            node.get("id", "") + ": 이 작업에 연결된 스킬을 해제하고 지시문을 입력해 주세요."
            for node in definition.get("nodes", {}).values()
            if node.get("skills")
        ]
        return {}, errors

    async def _work_try_prepare(self, actor, groups, body):
        """Read the saved draft before the write transaction; skill versions need reads.

        Returns the skill versions, the draft hash they belong to and the id of
        this window's existing try (try_open), whose evidence the reply shows.
        """
        window = self._work_try_window(body)
        existing = None
        with self._db() as db:
            if body.get("action") == "try_restart":
                workflow_id = self._work_run(db, actor, groups, body.get("run_id"))["workflow_id"]
            else:
                workflow_id = body.get("workflow_id")
            row = self._work_definition(db, actor, groups, workflow_id, True)
            draft = json.loads(row["draft"])
            if body.get("action") == "try_open":
                existing = self._work_find_try(db, row["id"], draft, body, window)
        skills, _ = await self._work_skill_resources(actor, draft)
        return skills, _draft_hash(draft), existing["id"] if existing else ""

    async def workspace_command(self, user, body):
        try:
            actor, capabilities, groups = await self._work_actor(user)
            if not isinstance(body, dict):
                _fail("invalid_command", "업무 명령을 확인해 주세요.")
            action, request_id = body.get("action"), body.get("request_id")
            if action in ("save_access", "save_factory") and not capabilities["is_admin"]:
                _fail("admin_required", "관리자 권한이 필요합니다.")
            if action == "save_access" and type(body.get("active", True)) is not bool:
                _fail("invalid_access", "사용 여부를 확인해 주세요.")
            _public(body)
            await self._work_validate_people(body)
            if not _id(request_id):
                _fail("request_id_required", "변경 요청 식별자가 필요합니다.")
            actor_id, fingerprint = _value(actor, "id"), _hash(body)
            if isinstance(body.get("run_id"), str) and body["run_id"]:
                # Before any other read: another window learns nothing of a try.
                with self._db() as db:
                    self._work_try_gate(
                        db,
                        actor,
                        groups,
                        db.execute("SELECT * FROM work_runs WHERE id=?", (body["run_id"],)).fetchone(),
                        body,
                    )
            # lookups run outside the write transaction.
            groups_directory = (
                await self._groups_directory() if action in ("save_access", "start_run", "run_start") else []
            )
            if action == "save_access" and body.get("principal_kind") == "user" and body.get("active", True):
                target = await _resolve(self.user_lookup(body.get("principal_id")))
                if (
                    not target
                    or _value(target, "id") != body.get("principal_id")
                    or _value(target, "role") not in ("user", "admin")
                ):
                    _fail("user_required", "현재 승인된 사용자 ID를 선택해 주세요.")
            evidence_access = (
                await self._work_evidence_access(actor, groups, body.get("run_id", ""))
                if body.get("run_id")
                else set()
            )
            if action in (
                "review_job",
                "decide",
                "confirm_verdicts",
                "amend_items",
                "confirm_list",
                "save_review_draft",
            ):
                with self._db() as db:
                    run = self._work_run(db, actor, groups, body.get("run_id"))
                    job = db.execute(
                        "SELECT current_attempt FROM work_jobs WHERE run_id=? AND job_id=?",
                        (run["id"], body.get("job_id")),
                    ).fetchone()
                    attempt = (
                        db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
                        if job
                        else None
                    )
                if attempt and not (action == "review_job" and self._work_manual_handoff(attempt)):
                    await self._work_check_evidence(actor, dict(attempt))
            options_snapshot = (
                await self._work_resolve_job_options(actor, body.get("run_id"), body.get("job_id"))
                if action in ("review_job", "human_confirm", "amend_items", "confirm_list")
                else {}
            )
            publication_errors = []
            publication_resources = {"skills": {}}
            try_basis = None
            if action in ("try_open", "try_restart"):
                # A lost-response retry replays the stored reply before anything
                # reads the try it names: try_restart has deleted that one.
                with self._db() as db:
                    receipt = db.execute(
                        "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                    ).fetchone()
                if receipt:
                    if receipt["payload_hash"] != fingerprint:
                        _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                    previous = json.loads(receipt["response"])
                    # The reply shows the try it made or reopened, with that try's evidence.
                    evidence_access = (
                        await self._work_evidence_access(actor, groups, previous["run_id"])
                        if previous.get("run_id")
                        else set()
                    )
                    actor, capabilities, groups = await self._work_actor(actor)
                    with self._db() as db:
                        self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                    return previous
                publication_resources["skills"], try_basis, existing_try = await self._work_try_prepare(
                    actor, groups, body
                )
                if existing_try:
                    evidence_access = await self._work_evidence_access(actor, groups, existing_try)
            save_publication = action == "save_draft" and "publication_state" in body
            if save_publication and body["publication_state"] not in ("published", "unpublished"):
                _fail("invalid_publication_state", "게시 또는 미게시를 선택해 주세요.")
            if action in ("validate_workflow", "publish_workflow") or (
                save_publication and body["publication_state"] == "published"
            ):
                with self._db() as db:
                    prepared = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
                    receipt = db.execute(
                        "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                    ).fetchone()
                    if receipt:
                        if receipt["payload_hash"] != fingerprint:
                            _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                        previous = json.loads(receipt["response"])
                        self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                        return previous
                    _revision(body, prepared["revision"])
                    definition = body.get("definition") if save_publication else json.loads(prepared["draft"])
                    if save_publication:
                        errors, _ = definition_check(definition, False)
                        if errors:
                            _fail("invalid_definition", "\n".join(errors))
                        if definition["id"] != prepared["id"] or definition["system_id"] != prepared["system_id"]:
                            _fail("immutable_identity", "절차 ID와 관리 시스템은 바꿀 수 없습니다.")
                retired = retired_binding_errors(definition)
                if retired:
                    _fail("invalid_definition", "\n".join(retired))
                publication_resources["skills"], skill_errors = await self._work_skill_resources(
                    actor, definition
                )
                publication_errors.extend(skill_errors)
            actor, capabilities, groups = await self._work_actor(actor)
            with self._db(write=True) as db:
                receipt = db.execute(
                    "SELECT * FROM work_receipts WHERE actor_id=? AND request_id=?", (actor_id, request_id)
                ).fetchone()
                if receipt:
                    if receipt["payload_hash"] != fingerprint:
                        _fail("request_conflict", "같은 요청 식별자에 다른 내용이 있습니다.")
                    # Recheck authorization even for a lost-response retry.
                    previous = json.loads(receipt["response"])
                    self._work_receipt_authorize(db, actor, groups, body, previous, evidence_access)
                    return previous
                result = self._workspace_mutation(
                    db,
                    actor,
                    capabilities,
                    groups,
                    body,
                    groups_directory,
                    publication_errors,
                    publication_resources,
                    options_snapshot,
                    evidence_access,
                    try_basis=try_basis,
                )
                result = {"ok": True, **result}
                db.execute(
                    "INSERT INTO work_receipts VALUES(?,?,?,?)",
                    (actor_id, request_id, fingerprint, _dump(result)),
                )
                db.execute(
                    "INSERT INTO work_audit(actor_id,action,target,before_revision,after_revision,request_id,payload_hash,created_at) VALUES(?,?,?,?,?,?,?,?)",
                    (
                        actor_id,
                        action,
                        result.get("run_id") or result.get("workflow_id") or result.get("factory_id") or actor_id,
                        body.get("expected_revision"),
                        result.get("revision"),
                        request_id,
                        fingerprint,
                        _now(),
                    ),
                )
                return result
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "invalid_command",
                    "message": "업무 변경을 저장하지 못했습니다. 입력과 저장소 상태를 확인해 주세요.",
                },
            }

    def _workspace_mutation(
        self,
        db,
        actor,
        capabilities,
        groups,
        body,
        groups_directory,
        publication_errors=(),
        publication_resources=None,
        options_snapshot=None,
        evidence_access=None,
        *,
        try_basis=None,
    ):
        action, actor_id, now = body["action"], _value(actor, "id"), _now()
        if action == "save_factory":
            if not capabilities["is_admin"]:
                _fail("admin_required", "관리자만 공장 정보를 변경할 수 있습니다.")
            key = body.get("factory_id") or str(uuid4())
            system = body.get("system_id")
            if (
                not _id(key)
                or system not in (*SYSTEMS, "COMMON")
                or not isinstance(body.get("name"), str)
                or not body["name"].strip()
            ):
                _fail("invalid_factory", "공장 ID·시스템·이름을 확인해 주세요.")
            row = db.execute("SELECT * FROM work_factories WHERE id=?", (key,)).fetchone()
            revision = row["revision"] if row else 0
            _revision(body, revision)
            if row and row["system_id"] != system:
                _fail("factory_system_immutable", "기존 공장의 시스템을 바꿀 수 없습니다.")
            attributes = body.get("attributes", {})
            if not isinstance(attributes, dict):
                _fail("invalid_factory", "공장 속성을 확인해 주세요.")
            db.execute(
                "INSERT INTO work_factories VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,attributes=excluded.attributes,revision=excluded.revision",
                (key, system, body["name"].strip(), _dump(attributes), revision + 1),
            )
            return {"factory_id": key, "revision": revision + 1}
        if action == "save_access":
            if not capabilities["is_admin"]:
                _fail("admin_required", "관리자만 접근 범위를 관리할 수 있습니다.")
            key = body.get("access_id") or str(uuid4())
            system = body.get("system_id")
            factory = body.get("factory_id", "*")
            principal_kind, principal_id, roles = (
                body.get("principal_kind"),
                body.get("principal_id"),
                body.get("roles", []),
            )
            if (
                not _id(key)
                or system not in (*SYSTEMS, "COMMON")
                or principal_kind not in ("user", "group")
                or not _id(principal_id)
                or not isinstance(roles, list)
                or (not roles and body.get("active", True))
                or any(role not in ROLES for role in roles)
            ):
                _fail("invalid_access", "ID와 역할을 확인해 주세요.")
            if (
                body.get("active", True)
                and principal_kind == "group"
                and principal_id not in {group["id"] for group in groups_directory}
            ):
                _fail("group_required", "현재 그룹을 선택해 주세요.")
            if (
                factory != "*"
                and not db.execute(
                    "SELECT 1 FROM work_factories WHERE id=? AND system_id=?", (factory, system)
                ).fetchone()
            ):
                _fail("invalid_factory", "해당 시스템의 공장을 선택해 주세요.")
            row = db.execute("SELECT revision FROM work_access WHERE id=?", (key,)).fetchone()
            revision = row["revision"] if row else 0
            _revision(body, revision)
            db.execute(
                "INSERT INTO work_access VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET system_id=excluded.system_id,factory_id=excluded.factory_id,principal_kind=excluded.principal_kind,principal_id=excluded.principal_id,roles=excluded.roles,active=excluded.active,revision=excluded.revision",
                (
                    key,
                    system,
                    factory,
                    principal_kind,
                    principal_id,
                    _dump(roles),
                    int(body.get("active", True)),
                    revision + 1,
                ),
            )
            return {"access_id": key, "revision": revision + 1}
        if action in ("create_workflow", "copy_workflow"):
            system = body.get("system_id")
            source = None
            if action == "copy_workflow":
                source = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
                _revision(body, source["revision"])
                system = source["system_id"]
            else:
                _revision(body, 0)
            self._work_authorize_scope(db, actor, groups, system, "", "manager")
            key = str(uuid4())
            root = "p-" + uuid4().hex[:12]
            if source:
                original = source["draft"]
                # A copy requested from the published guide must never include
                # unpublished changes, even when the requester can edit them.
                if "version" in body:
                    version = body["version"]
                    if type(version) is not int or version != source["published_version"]:
                        _fail("version_changed", "게시 버전이 바뀌었습니다. 절차를 새로고침해 주세요.")
                    original = db.execute(
                        "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                        (source["id"], version),
                    ).fetchone()["definition"]
                definition = _copy_definition_nodes(json.loads(original))
                definition.pop("resource_versions", None)
                definition["id"] = key
                definition["name"] = body.get("name") or definition["name"] + " 복사"
                for node in definition["nodes"].values():
                    if node["type"] == "p":
                        node["name"] = definition["name"]
            elif "definition" in body:
                # The first save submits the edited draft in one transaction. Keep node
                # references, but assign identity and scope here just as for a blank draft.
                draft = body["definition"]
                if not isinstance(draft, dict) or not isinstance(draft.get("nodes"), dict):
                    _fail("invalid_definition", "절차·단계·작업 구조를 확인해 주세요.")
                if not isinstance(draft.get("description", ""), str):
                    _fail("invalid_definition", "업무 목적은 글로 입력해 주세요.")
                kinds = [node.get("type") for node in draft["nodes"].values() if isinstance(node, dict)]
                if len(kinds) != len(draft["nodes"]) or kinds.count("p") != 1 or "j" not in kinds:
                    _fail("invalid_definition", "절차 하나와 하나 이상의 작업이 필요합니다.")
                definition = dict(draft, id=key, system_id=system)
            else:
                definition = {
                    "id": key,
                    "name": body.get("name", "새 업무 절차"),
                    "system_id": system,
                    "category": body.get("category", "ops"),
                    "nodes": {
                        root: {
                            "id": root,
                            "name": body.get("name", "새 업무 절차"),
                            "type": "p",
                            "parent": None,
                            "children": [],
                            "deps": [],
                        }
                    },
                }
                # Execution modes are no longer authored; an explicit API value
                # is still validated for earlier clients.
                if body.get("mode") is not None:
                    definition["mode"] = body["mode"]
                if body.get("execution_scope") is not None:
                    definition["execution_scope"] = body["execution_scope"]
                # The create form asks for the purpose with the name. Storing it here keeps
                # a new procedure from opening as an unsaved edit.
                description = body.get("description")
                if description is not None and not isinstance(description, str):
                    _fail("invalid_definition", "업무 목적은 글로 입력해 주세요.")
                if description and description.strip():
                    definition["description"] = description
            errors, _ = definition_check(definition, False)
            if not errors:
                errors.extend(binding_errors(self, db, groups, definition, for_new=True))
            if errors:
                _fail("invalid_definition", "\n".join(errors))
            db.execute(
                "INSERT INTO work_definitions VALUES(?,?,?,1,NULL,NULL,?,?)",
                (key, system, _dump(definition), actor_id, now),
            )
            return {
                "workflow_id": key,
                "revision": 1,
                "workflow": self._work_workflow_view(
                    db, actor, groups, self._work_definition(db, actor, groups, key, True)
                ),
            }
        if action in (
            "save_draft",
            "validate_workflow",
            "publish_workflow",
            "unpublish_workflow",
            "save_settings",
        ):
            row = self._work_definition(db, actor, groups, body.get("workflow_id"), action != "save_settings")
            definition = json.loads(row["draft"])
            if action == "save_settings":
                factory = body.get("factory_id", "")
                self._work_authorize_scope(db, actor, groups, row["system_id"], factory, "manager")
                if (
                    factory
                    and not db.execute(
                        "SELECT 1 FROM work_factories WHERE id=? AND system_id=?", (factory, row["system_id"])
                    ).fetchone()
                ):
                    _fail("invalid_factory", "공장 범위를 확인해 주세요.")
                saved = db.execute(
                    "SELECT * FROM work_settings WHERE workflow_id=? AND factory_id=?", (row["id"], factory)
                ).fetchone()
                revision = saved["revision"] if saved else 0
                _revision(body, revision)
                values = body.get("values", {})
                if not isinstance(values, dict):
                    _fail("invalid_inputs", "업무 설정 형식을 확인해 주세요.")

                # Saving no longer publishes (mock 21): runs of the published
                # version and tries of the saved draft both read these settings.
                # A key may be declared by either; it is checked against the
                # declaration it came from, the published version first.
                def settable(source):
                    return {
                        field["id"]: field
                        for node in source["nodes"].values()
                        for field in node.get("inputs", [])
                        if field.get("scope", "run") == "workflow"
                        or (factory and field.get("scope") == "factory")
                    }

                version = db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                    (row["id"], row["published_version"]),
                ).fetchone()
                published = json.loads(version["definition"]) if version else None
                published_fields = settable(published) if published else {}
                errors = (
                    self._work_input_errors(
                        db,
                        published,
                        list(published_fields.values()),
                        {key: value for key, value in values.items() if key in published_fields},
                        False,
                    )
                    if published_fields
                    else []
                )
                # The rest go to the draft, which refuses a key declared in neither.
                errors.extend(
                    self._work_input_errors(
                        db,
                        definition,
                        list(settable(definition).values()),
                        {key: value for key, value in values.items() if key not in published_fields},
                        False,
                    )
                )
                if errors:
                    _fail("invalid_inputs", "\n".join(errors))
                active_runs = list(
                    db.execute(
                        "SELECT * FROM work_runs WHERE workflow_id=? AND status NOT IN ('completed','cancelled') AND mode<>'try'",
                        (row["id"],),
                    )
                )

                def evidence_values(run, job_id):
                    snapshot = self._work_snapshot(db, run, job_id)
                    return snapshot["inputs"], (snapshot.get("deadline_source") or {}).get("value")

                old_effective = {
                    (run["id"], job["job_id"]): evidence_values(run, job["job_id"])
                    for run in active_runs
                    for job in db.execute("SELECT job_id FROM work_jobs WHERE run_id=?", (run["id"],))
                }
                db.execute(
                    "INSERT INTO work_settings VALUES(?,?,?,?,?) ON CONFLICT(workflow_id,factory_id) DO UPDATE SET values_json=excluded.values_json,revision=excluded.revision,updated_by=excluded.updated_by",
                    (row["id"], factory, _dump(values), revision + 1, actor_id),
                )
                for run in active_runs:
                    changed_jobs = {
                        job_id
                        for (run_id, job_id), old in old_effective.items()
                        if run_id == run["id"] and old != evidence_values(run, job_id)
                    }
                    affected = set(changed_jobs)
                    saved = json.loads(run["snapshot"])
                    for job_id in changed_jobs:
                        affected.update(
                            self._work_dependent_ids(saved["definition"], job_id, saved.get("condition_results"))
                        )
                    for job_id in affected:
                        db.execute(
                            "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='업무 설정 변경 후 재확인 필요' WHERE run_id=? AND job_id=? AND (status IN ('completed','waiting_confirmation','api_pending') OR (status='failed' AND ?))",
                            (run["id"], job_id, "path" in saved),
                        )
                    if affected:
                        if "path" in saved:
                            routing.refresh(db, run["id"])
                        db.execute(
                            "UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, run["id"])
                        )
                return {
                    "workflow_id": row["id"],
                    "revision": revision + 1,
                    "settings": {"factory_id": factory, "values": values, "revision": revision + 1},
                }
            _revision(body, row["revision"])
            if action == "save_draft":
                definition = body.get("definition")
                errors, _ = definition_check(definition, False)
                if not errors:
                    errors.extend(
                        binding_errors(
                            self, db, groups, definition, previous=json.loads(row["draft"]), for_new=True
                        )
                    )
                if errors:
                    _fail("invalid_definition", "\n".join(errors))
                if definition["id"] != row["id"] or definition["system_id"] != row["system_id"]:
                    _fail("immutable_identity", "절차 ID와 관리 시스템은 바꿀 수 없습니다.")
                if "publication_state" not in body:
                    # '저장' saves the draft only, even for a published procedure
                    # (mock 21). The draft hash lets this window know its own save.
                    db.execute(
                        "UPDATE work_definitions SET draft=?,revision=revision+1,validation=NULL,updated_at=? WHERE id=?",
                        (_dump(definition), now, row["id"]),
                    )
                    return {
                        "workflow_id": row["id"],
                        "revision": row["revision"] + 1,
                        "draft_hash": _draft_hash(definition),
                    }
                # Kept for browser tabs opened before mock 21, and for '게시' with
                # unsaved edits, which saves and publishes in one transaction.
                if body["publication_state"] == "unpublished":
                    db.execute(
                        "UPDATE work_definitions SET draft=?,published_version=NULL,revision=revision+1,validation=NULL,updated_at=? WHERE id=?",
                        (_dump(definition), now, row["id"]),
                    )
                    return {
                        "workflow_id": row["id"],
                        "revision": row["revision"] + 1,
                        "published_version": None,
                        "draft_hash": _draft_hash(definition),
                    }
                # Save content and the new publication in the same transaction below.
                db.execute("UPDATE work_definitions SET draft=? WHERE id=?", (_dump(definition), row["id"]))
            if action == "unpublish_workflow":
                db.execute(
                    "UPDATE work_definitions SET published_version=NULL,revision=revision+1,validation=NULL,updated_at=? WHERE id=?",
                    (now, row["id"]),
                )
                return {"workflow_id": row["id"], "revision": row["revision"] + 1, "published_version": None}
            errors, warnings = definition_check(definition)
            api_errors = binding_errors(self, db, groups, definition) if not errors else []
            if api_errors and action != "validate_workflow":
                _fail("api_binding_invalid", "\n".join(api_errors))
            errors.extend(api_errors)
            # Strict and advisory here: it names settings this draft would leave unused.
            errors.extend(
                settings_errors(
                    definition,
                    db.execute(
                        "SELECT factory_id,values_json FROM work_settings WHERE workflow_id=?", (row["id"],)
                    ),
                )
            )
            errors.extend(publication_errors)
            if hasattr(self, "operations") and hasattr(self.operations, "validate_publication"):
                errors.extend(self.operations.validate_publication(db, definition, actor, groups))
            validation = {
                "revision": row["revision"],
                "definition_hash": _hash(definition),
                "resource_versions": publication_resources or {"skills": {}},
                "errors": errors,
                "warnings": warnings,
                "checked_at": now,
                "checks": ["절차·단계·작업 구조와 선행 연결·입력 형식", "현재 도구·지침 참조와 게시 권한"]
                if not errors
                else [],
            }
            if action == "validate_workflow":
                db.execute("UPDATE work_definitions SET validation=? WHERE id=?", (_dump(validation), row["id"]))
                return {"workflow_id": row["id"], "revision": row["revision"], "validation": validation}
            # Publication controls visibility; readiness checks are advisory here.
            # History survives unpublishing, so the next version must not use the
            # nullable publication pointer as its counter.
            version = db.execute(
                "SELECT COALESCE(MAX(version),0)+1 FROM work_versions WHERE workflow_id=?", (row["id"],)
            ).fetchone()[0]
            draft_hash = _draft_hash(definition)
            definition = {**definition, "resource_versions": validation["resource_versions"]}
            db.execute(
                "INSERT INTO work_versions VALUES(?,?,?,?,?,?)",
                (row["id"], version, _dump(definition), _hash(definition), actor_id, now),
            )
            db.execute(
                "UPDATE work_definitions SET published_version=?,revision=revision+1,validation=NULL,updated_at=? WHERE id=?",
                (version, now, row["id"]),
            )
            return {
                "workflow_id": row["id"],
                "revision": row["revision"] + 1,
                "version": version,
                "published_version": version,
                "draft_hash": draft_hash,
            }
        if action in ("start_run", "run_start", "start_scope"):
            row = self._work_definition(db, actor, groups, body.get("workflow_id"))
            requested = body.get("version")
            selected = action == "start_scope"
            test = selected and body.get("trial") is True
            pick = body.get("pick")
            whole_trial = test and isinstance(pick, dict) and pick.get("kind") == "all"
            unit = selected and not whole_trial
            if selected and (
                type(requested) is not int
                or requested != row["published_version"]
                or type(body.get("trial", False)) is not bool
            ):
                _fail("publication_changed", "게시된 판이 바뀌었습니다. 절차를 다시 선택하세요.")
            # Saving a draft no longer publishes (mock 21), so a save must not make
            # other screens' starts fail: a start naming the current published
            # version does not depend on the draft revision. Publishing or
            # unpublishing moves published_version, so a stale screen still fails.
            # Without a version (earlier clients), and for an explicitly chosen
            # earlier version such as a schedule's, the revision is checked as before.
            if requested is None:
                _revision(body, row["revision"])
            elif row["published_version"] is not None and requested != row["published_version"]:
                try:
                    _revision(body, row["revision"])
                except WorkflowError:
                    _fail(
                        "publication_changed", "게시된 판이 바뀌었습니다. 화면을 새로 고친 뒤 다시 시작해 주세요."
                    )
            if row["published_version"] is None:
                _fail("publication_required", "미게시 업무절차입니다. 게시한 뒤 새 진행 건을 시작해 주세요.")
            version = row["published_version"] if requested is None else requested
            published = db.execute(
                "SELECT * FROM work_versions WHERE workflow_id=? AND version=?", (row["id"], version)
            ).fetchone()
            if not published:
                _fail("publication_required", "게시된 절차 버전을 선택해 주세요.")
            definition = json.loads(published["definition"])
            factory_id = body.get("factory_id", "")
            if definition.get("execution_scope") == "system":
                factory_id = ""
            if definition.get("execution_scope") == "factory" and not factory_id:
                _fail("factory_required", "시작할 공장을 선택해 주세요.")
            self._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "participant")
            errors, _ = definition_check(definition)
            # A setting of a field only the saved draft declares does not block this version.
            errors.extend(
                settings_errors(
                    definition,
                    db.execute(
                        "SELECT factory_id,values_json FROM work_settings WHERE workflow_id=? AND factory_id IN (?,?)",
                        (row["id"], "", factory_id),
                    ),
                    strict=False,
                )
            )
            if errors:
                _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
            factory = (
                db.execute(
                    "SELECT * FROM work_factories WHERE id=? AND system_id=?", (factory_id, row["system_id"])
                ).fetchone()
                if factory_id
                else None
            )
            if factory_id and not factory:
                _fail("factory_not_found", "등록된 공장을 선택해 주세요.")
            # BEGIN IMMEDIATE covers both this check and INSERT. Retries with the
            # same request ID already returned their receipt. Never expose a run
            # or factory the caller may not be allowed to read.
            if (
                not test
                and db.execute(
                    "SELECT 1 FROM work_runs WHERE workflow_id=? AND mode<>'try' "
                    "AND status NOT IN ('completed','cancelled') LIMIT 1",
                    (row["id"],),
                ).fetchone()
            ):
                _fail(
                    "factory_run_active" if factory_id else "system_run_active",
                    "이미 진행 중인 절차입니다. 업무 절차에서 진행 상황을 확인해 주세요.",
                )
            # Earlier clients may still send sharing. New runs use scope access
            # only, so do not validate, adopt, or persist that obsolete input.
            sharing = {"group_ids": []}
            inputs = body.get("inputs", {})
            attributes = json.loads(factory["attributes"]) if factory else {}
            attributes["factory_id"] = factory_id
            conditions = _factory_condition_results(definition, attributes)
            snapshot = {
                "definition": definition,
                "definition_hash": published["hash"],
                "factory": dict(factory) | {"attributes": attributes} if factory else None,
                "condition_results": conditions,
            }
            key = str(uuid4())
            mode = definition.get("mode", "on_demand")
            if training.data_sources(definition) == {"local"}:
                snapshot["local"] = True
            execution_jobs = None
            if whole_trial:
                routing.published_trial(snapshot, pick)
            elif unit:
                inputs = routing.published_scope(self, db, groups, snapshot, pick, inputs)
                execution_jobs = frozenset(snapshot["unit84"]["keys"])
            api_errors = binding_errors(self, db, groups, definition, execution_jobs=execution_jobs)
            if api_errors:
                _fail("execution_not_ready", "\n".join(api_errors))
            if test:
                self._work_sweep_tries_inline(db)
                snapshot["try"] = {
                    "window": self._work_try_window(body),
                    "published": True,
                    "touched_at": self._work_clock_text(),
                }
            elif not unit:
                if body.get("graph_run") is True:
                    snapshot["graph_run"] = True
                routing.start(snapshot)
            fields = {
                field["id"]: field
                for node in definition["nodes"].values()
                if not unit or node["id"] in snapshot["unit84"]["keys"]
                for field in node.get("inputs", [])
                if field.get("scope", "run") == "run"
            }
            if not isinstance(inputs, dict):
                _fail("invalid_inputs", "이번 입력 형식을 확인해 주세요.")
            errors = self._work_input_errors(db, definition, list(fields.values()), inputs, False)
            if errors:
                _fail("invalid_inputs", "\n".join(errors))
            active_definition = {
                "nodes": {
                    job_id: node
                    for job_id, node in definition["nodes"].items()
                    if node["type"] == "j" and conditions[job_id] is not False
                }
            }
            if hasattr(self, "operations") and hasattr(self.operations, "validate_publication"):
                errors = self.operations.validate_publication(
                    db,
                    {**definition, "nodes": active_definition["nodes"]},
                    actor,
                    groups,
                    authoring=False,
                    factory_id=factory_id,
                )
                if errors:
                    _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
            if body.get("mode", mode) != mode:
                _fail("invalid_mode", "게시된 실행 방식을 사용해 주세요.")
            db.execute(
                "INSERT INTO work_runs VALUES(?,?,?,?,?,?,?,?,?,1,?,?,?,?,NULL)",
                (
                    key,
                    row["id"],
                    version,
                    row["system_id"],
                    factory_id,
                    actor_id,
                    _dump(sharing),
                    "try" if test else mode,
                    "cancelled" if test else "open",
                    _dump(inputs),
                    _dump(snapshot),
                    now,
                    now,
                ),
            )
            for job_id, node in definition["nodes"].items():
                if node["type"] == "j":
                    condition = conditions[job_id]
                    status = "excluded" if condition is False else "blocked" if condition is None else "pending"
                    db.execute(
                        "INSERT INTO work_jobs VALUES(?,?,?,0,NULL,NULL,?)",
                        (
                            key,
                            job_id,
                            status,
                            routing.OUTSIDE
                            if test and unit and job_id not in snapshot["unit84"]["keys"]
                            else "수행 범위 밖"
                            if unit and job_id not in snapshot["unit84"]["keys"]
                            else "공장 조건 미충족"
                            if condition is False
                            else "공장 속성 확인 필요"
                            if condition is None
                            else "",
                        ),
                    )
            # Starting never runs jobs (2026-11-02): earlier emergency versions
            # also wait for an explicit stage or job run.
            run = self._work_run_view(db, actor, groups, self._work_run(db, actor, groups, key))
            return {"run_id": key, "workflow_id": row["id"], "revision": 1, "run": run}
        if action in ("try_open", "try_restart"):
            return self._work_try_command(
                db,
                actor,
                groups,
                body,
                (publication_resources or {}).get("skills", {}),
                try_basis,
                evidence_access,
            )
        if action in (
            "save_inputs",
            "claim_task",
            "human_confirm",
            "review_job",
            "decide",
            "confirm_verdicts",
            "close_run",
            "cancel_run",
            "amend_items",
            "release_task",
            "confirm_list",
            "save_review_draft",
        ):
            row = self._work_try_gate(
                db, actor, groups, self._work_run(db, actor, groups, body.get("run_id"), write=True), body
            )
            if _is_try(row) and action in ("close_run", "cancel_run"):
                # A try has no start or finish ('처음부터' clears it) and no chat.
                _fail("try_not_supported", TRY_NOT_SUPPORTED)
            _revision(body, row["revision"])
            if action == "save_inputs":
                inputs = body.get("inputs", {})
                saved = json.loads(row["snapshot"])
                routing.check_idle(db, row["id"], saved)
                definition = saved["definition"]
                fields = {
                    field["id"]: field
                    for node in definition["nodes"].values()
                    if node["id"] not in saved.get("trial_scope", {}).get("outside", ())
                    for field in node.get("inputs", [])
                    if field.get("scope", "run") == "run"
                }
                if not isinstance(inputs, dict) or (
                    saved.get("trial_scope") and not inputs.keys() <= fields.keys()
                ):
                    _fail("invalid_inputs", "이번 입력 형식을 확인해 주세요.")
                errors = self._work_input_errors(
                    db, definition, list(fields.values()), inputs, False, run_id=row["id"]
                )
                if errors:
                    _fail("invalid_inputs", "\n".join(errors))
                before = json.loads(row["inputs"])
                changed = {
                    key
                    for key in set(before) | set(inputs)
                    if key not in before or key not in inputs or before[key] != inputs[key]
                }
                db.execute("UPDATE work_runs SET inputs=? WHERE id=?", (_dump(inputs), row["id"]))
                for key, node in definition["nodes"].items():
                    if changed.intersection(
                        {field["id"] for field in routing.effective_fields(definition["nodes"], node)}
                        | {(node.get("deadline") or {}).get("input")}
                    ):
                        for affected in {key} | self._work_dependent_ids(
                            definition, key, saved.get("condition_results")
                        ):
                            db.execute(
                                "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='입력 변경 후 재확인 필요' WHERE run_id=? AND job_id=? AND (status IN ('completed','waiting_confirmation','partial','api_pending') OR (status='failed' AND ?))",
                                (row["id"], affected, "path" in saved),
                            )
            elif action in ("close_run", "cancel_run"):
                unresolved = db.execute(
                    "SELECT 1 FROM work_external_requests WHERE run_id=? AND state IN ('requested','accepted','running','reported_complete','unknown') LIMIT 1",
                    (row["id"],),
                ).fetchone()
                if unresolved:
                    _fail(
                        "external_request_unresolved",
                        "이전 EES 요청의 접수와 효과를 먼저 확인해 주세요. 종료는 요청 취소나 복구를 대신하지 않습니다.",
                    )
                jobs = list(db.execute("SELECT * FROM work_jobs WHERE run_id=?", (row["id"],)))
                if any(job["status"] == "running" for job in jobs):
                    _fail("execution_running", "실행 결과를 확인한 뒤 종료해 주세요.")
                confirmed_partials = [job for job in jobs if self._work_partial_confirmed(db, row, job)]
                path = json.loads(row["snapshot"]).get("path", {})
                if action == "close_run" and (path.get("current") or path.get("unavailable")):
                    _fail("completion_required", "선택한 경로의 작업과 공장 조건을 확인하세요.")
                if action == "close_run" and any(
                    job["status"] not in ("completed", "excluded")
                    and job not in confirmed_partials
                    and not (job["status"] == "failed" and job["job_id"] in path.get("handled", []))
                    for job in jobs
                ):
                    _fail("completion_required", "필수 작업의 판정을 먼저 해결해 주세요.")
                if action == "cancel_run" and not str(body.get("reason", "")).strip():
                    _fail("reason_required", "취소 이유를 기록해 주세요.")
                if action == "close_run":
                    snapshot = json.loads(row["snapshot"])
                    snapshot["closure_summary"] = {
                        "partial_jobs": [
                            {
                                "job_id": job["job_id"],
                                "name": snapshot["definition"]["nodes"][job["job_id"]]["name"],
                                "attempt_id": job["current_attempt"],
                            }
                            for job in confirmed_partials
                        ],
                        "closed_by": actor_id,
                        "closed_at": now,
                    }
                    db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), row["id"]))
                db.execute(
                    "UPDATE work_runs SET status=?,closed_at=? WHERE id=?",
                    ("completed" if action == "close_run" else "cancelled", now, row["id"]),
                )
            else:
                job_id = body.get("job_id")
                job = db.execute(
                    "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                ).fetchone()
                if not job or job["status"] == "excluded":
                    _fail("job_not_found", "처리할 작업을 찾지 못했습니다.")
                if action != "release_task":
                    routing.check_active(json.loads(row["snapshot"]), job_id)
                if job["claim_actor"] and job["claim_actor"] != actor_id:
                    _fail("task_claimed", "다른 담당자가 처리 중입니다.")
                node = json.loads(row["snapshot"])["definition"]["nodes"][job_id]
                assignee = node.get("assignee")
                if assignee and assignee.get("id") not in (
                    {actor_id} if assignee.get("kind") == "user" else groups
                ):
                    _fail("assignee_required", "배정된 담당자 또는 그룹만 처리할 수 있습니다.")
                if action == "review_job":
                    reviews.record(
                        self, db, actor, groups, row, job, node, body, options_snapshot, evidence_access
                    )
                elif action == "confirm_verdicts":
                    current = db.execute(
                        "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                    ).fetchone()
                    if (
                        node.get("result_block") != "item_verdict"
                        or not current
                        or current["id"] != body.get("attempt_id")
                        or current["number"] != body.get("result_revision")
                    ):
                        _fail("result_revision_conflict", "확정할 현재 판정 근거를 다시 확인해 주세요.")
                    if job["status"] == "completed":
                        _fail("decision_conflict", "이미 확정한 판정입니다. 새 근거 없이 변경할 수 없습니다.")
                    items = json.loads(current["result"] or "{}").get("items", [])
                    required = {str(item["id"]) for item in items if isinstance(item, dict) and "id" in item}
                    choices = body.get("verdicts")
                    existing = {
                        item["item_id"]: item["verdict"]
                        for item in db.execute(
                            "SELECT item_id,verdict FROM work_decisions WHERE attempt_id=?", (current["id"],)
                        )
                    }
                    if (
                        not required
                        or not isinstance(choices, list)
                        or any(
                            not isinstance(item, dict)
                            or set(item) - {"item_id", "verdict", "note", "judgment_id"}
                            or not isinstance(item.get("item_id"), str)
                            or item.get("verdict") not in ("completed", "failed", "unknown", "action_required")
                            for item in choices
                        )
                        or len(choices) != len({item["item_id"] for item in choices})
                        or not {item["item_id"] for item in choices} <= required
                        or required - existing.keys() - {item["item_id"] for item in choices}
                    ):
                        _fail("verdict_selection_required", "모든 항목의 판정을 선택한 뒤 확정해 주세요.")
                    if required <= existing.keys() or any(
                        item["item_id"] in existing and existing[item["item_id"]] != item["verdict"]
                        for item in choices
                    ):
                        _fail("decision_conflict", "이미 확정한 판정입니다. 새 근거 없이 변경할 수 없습니다.")
                    for choice in choices:
                        if choice["item_id"] not in existing:
                            self._work_decide(db, actor, row, job, node, {**body, **choice})
                elif action == "save_review_draft":
                    current = db.execute(
                        "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                    ).fetchone()
                    if (
                        node.get("result_block") != "ai_review"
                        or not current
                        or current["id"] != body.get("attempt_id")
                        or current["number"] != body.get("result_revision")
                    ):
                        _fail("result_revision_conflict", "편집할 현재 초안의 근거를 다시 확인해 주세요.")
                    if current["actor_id"] != actor_id or current["id"] not in (evidence_access or set()):
                        _fail(
                            "evidence_access_required", "본인 권한으로 생성한 초안과 현재 근거를 확인해 주세요."
                        )
                    if current["status"] not in ("succeeded", "waiting_confirmation", "partial"):
                        _fail("result_unconfirmed", "편집할 초안이 아직 준비되지 않았습니다.")
                    actual_snapshot = self._work_snapshot(db, row, job_id)
                    saved_snapshot = json.loads(current["snapshot"])
                    if (
                        json.loads(current["inputs"]) != actual_snapshot["inputs"]
                        or (saved_snapshot.get("deadline_source") or {}).get("value")
                        != (actual_snapshot.get("deadline_source") or {}).get("value")
                        or not self._work_sources_current(db, row, saved_snapshot)
                    ):
                        _fail(
                            "stale_result",
                            "입력이나 선행 근거가 바뀌었습니다. 새 근거로 초안을 다시 생성해 주세요.",
                        )
                    if db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (current["id"],)).fetchone():
                        _fail(
                            "decision_conflict",
                            "확정한 본문은 실행 기록으로 보존됩니다. 새 근거로 다시 실행해 주세요.",
                        )
                    latest = db.execute(
                        "SELECT * FROM work_review_revisions WHERE attempt_id=? ORDER BY revision DESC LIMIT 1",
                        (current["id"],),
                    ).fetchone()
                    _revision(
                        {"expected_revision": body.get("review_revision")}, latest["revision"] if latest else 0
                    )
                    text = body.get("text")
                    if not isinstance(text, str) or len(text) > 20000:
                        _fail("invalid_review_draft", "검토 본문은 20,000자 이내의 글로 입력해 주세요.")
                    db.execute(
                        "INSERT INTO work_review_revisions VALUES(?,?,?,?,?,NULL)",
                        (current["id"], (latest["revision"] if latest else 0) + 1, text, actor_id, now),
                    )
                elif action == "confirm_list":
                    current = db.execute(
                        "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                    ).fetchone()
                    if (
                        node.get("result_block") != "list_confirm"
                        or not current
                        or current["id"] != body.get("attempt_id")
                        or current["number"] != body.get("result_revision")
                    ):
                        _fail("result_revision_conflict", "확정할 현재 목록의 근거를 확인해 주세요.")
                    if current["actor_id"] != actor_id or current["id"] not in (evidence_access or set()):
                        _fail("evidence_access_required", "본인 권한으로 조회한 목록을 확인해 주세요.")
                    if db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (current["id"],)).fetchone():
                        _fail("decision_conflict", "이미 판정한 목록입니다. 새 근거로 다시 조회해 주세요.")
                    items = deepcopy(body.get("items"))
                    if (
                        not isinstance(items, list)
                        or len(items) > 1000
                        or any(
                            not isinstance(item, dict)
                            or not _id(item.get("id"))
                            or not isinstance(item.get("selected", True), bool)
                            for item in items
                        )
                        or len({item["id"] for item in items}) != len(items)
                    ):
                        _fail("invalid_amendment", "중복 없는 목록과 포함 여부를 확인해 주세요.")
                    for item in items:
                        item["selected"] = item.get("selected", True)
                        item["required"] = item["selected"]
                    empty_selection = not any(item["selected"] for item in items)
                    if empty_selection and not self._work_allows_empty_list(node, current):
                        _fail(
                            "zero_selection_policy_required",
                            "선택 항목이 없는 목록의 완료 정책이 정해지지 않았습니다. 확정을 보류합니다.",
                        )
                    original = json.loads(current["result"]) or {}
                    previous = original.get("items", [])
                    if node.get("api_binding") and {i["id"] for i in items} != {i["id"] for i in previous}:
                        _fail("invalid_amendment", "API에서 실제로 받은 항목의 포함 여부만 변경할 수 있습니다.")
                    fields = ("id", "title", "name", "selected", "required", "note")

                    def comparable(item):
                        return {
                            key: item.get(key, True if key in ("selected", "required") else None)
                            for key in fields
                        }

                    previous_by_id = {
                        item["id"]: item for item in previous if isinstance(item, dict) and "id" in item
                    }
                    desired = [
                        {
                            **previous_by_id.get(item["id"], {}),
                            **{key: item[key] for key in fields if key in item},
                        }
                        for item in items
                    ]
                    if [comparable(item) for item in desired] != [comparable(item) for item in previous]:
                        if not str(body.get("reason", "")).strip():
                            _fail("reason_required", "목록을 바꾼 이유를 기록해 주세요.")
                        self._workspace_mutation(
                            db,
                            actor,
                            capabilities,
                            groups,
                            {**body, "action": "amend_items", "items": items},
                            groups_directory,
                            publication_errors,
                            publication_resources,
                            options_snapshot,
                            evidence_access,
                        )
                        row = self._work_run(db, actor, groups, row["id"], write=True)
                        job = db.execute(
                            "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                        ).fetchone()
                        current = db.execute(
                            "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                        ).fetchone()
                    for item in items:
                        if item["selected"]:
                            self._work_decide(
                                db,
                                actor,
                                row,
                                job,
                                node,
                                {
                                    "result_revision": current["number"],
                                    "item_id": item["id"],
                                    "verdict": "completed",
                                    "note": str(body.get("reason", "")),
                                },
                            )
                    if empty_selection:
                        self._work_decide(
                            db,
                            actor,
                            row,
                            job,
                            node,
                            {
                                "result_revision": current["number"],
                                "item_id": "job",
                                "verdict": "completed",
                                "note": str(body.get("reason", "")),
                            },
                        )
                elif action == "release_task":
                    if job["claim_actor"] != actor_id:
                        _fail("claim_owner_required", "현재 담당자 본인만 맡은 작업을 내려놓을 수 있습니다.")
                    unresolved = db.execute(
                        "SELECT 1 FROM work_external_requests WHERE run_id=? AND job_id=? AND state IN ('requested','accepted','running','reported_complete','unknown') LIMIT 1",
                        (row["id"], job_id),
                    ).fetchone()
                    if job["status"] == "running" or unresolved:
                        _fail("execution_unresolved", "진행 중인 실행과 EES 요청 결과를 먼저 확인해 주세요.")
                    db.execute(
                        """UPDATE work_jobs SET claim_actor=NULL,revision=revision+1,
                        status=CASE WHEN status='api_pending' THEN 'review_required' ELSE status END,
                        reason=CASE WHEN status='api_pending' THEN '담당자 변경 후 처음부터 재조회 필요' ELSE reason END
                        WHERE run_id=? AND job_id=?""",
                        (row["id"], job_id),
                    )
                elif action == "amend_items":
                    current = db.execute(
                        "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                    ).fetchone()
                    if (
                        not current
                        or current["number"] != body.get("result_revision")
                        or current["status"] not in ("succeeded", "partial", "waiting_confirmation")
                    ):
                        _fail("result_revision_conflict", "수정할 현재 목록의 근거를 확인해 주세요.")
                    if current["actor_id"] != actor_id:
                        _fail("evidence_access_required", "본인 권한으로 조회한 목록을 수정해 주세요.")
                    prior_snapshot = json.loads(current["snapshot"])
                    effective_snapshot = self._work_snapshot(db, row, job_id)
                    if (
                        json.loads(current["inputs"]) != effective_snapshot["inputs"]
                        or (prior_snapshot.get("deadline_source") or {}).get("value")
                        != (effective_snapshot.get("deadline_source") or {}).get("value")
                        or not self._work_sources_current(db, row, prior_snapshot)
                    ):
                        _fail(
                            "stale_result", "입력이나 선행 근거가 바뀌었습니다. 다시 조회한 목록을 확인해 주세요."
                        )
                    items, reason = body.get("items"), body.get("reason", "")
                    if (
                        node.get("result_block") not in ("list_confirm", "item_verdict", "checklist")
                        or not isinstance(items, list)
                        or len(items) > 1000
                        or not isinstance(reason, str)
                        or not reason.strip()
                    ):
                        _fail("invalid_amendment", "수정할 목록과 변경 이유를 기록해 주세요.")
                    if any(not isinstance(item, dict) or not _id(item.get("id")) for item in items) or len(
                        {item["id"] for item in items}
                    ) != len(items):
                        _fail("invalid_amendment", "중복 없는 항목 ID를 확인해 주세요.")
                    original = json.loads(current["result"]) or {}
                    old_items = {
                        item["id"]: item
                        for item in original.get("items", [])
                        if isinstance(item, dict) and "id" in item
                    }
                    if node.get("api_binding") and (
                        {i["id"] for i in items} != set(old_items)
                        or current["id"] not in (evidence_access or set())
                    ):
                        _fail(
                            "invalid_amendment", "현재 접근할 수 있는 API 결과에서 포함할 항목을 선택해 주세요."
                        )
                    amended = []
                    for item in items:
                        allowed = {
                            field: item[field]
                            for field in ("id", "title", "name", "selected", "required", "note")
                            if field in item
                        }
                        if item["id"] in old_items:
                            allowed = {**old_items[item["id"]], **allowed}
                        else:
                            allowed["source"] = {"kind": "human_added", "actor_id": actor_id, "created_at": now}
                        amended.append(allowed)
                    attempt = self._work_begin_attempt(
                        db, actor, groups, row["id"], job_id, row["revision"], options_snapshot=options_snapshot
                    )
                    # Manual list edits retain the source/model evidence that
                    # justified the original result, including future ACL checks.
                    for field in (
                        "source_references",
                        "evidence_attempt_ids",
                        "model",
                        "skills",
                        "argument_sources",
                        "arguments",
                        "effective_arguments",
                        "shared_tool",
                        "tool_reference",
                    ):
                        if field in prior_snapshot:
                            attempt["snapshot"][field] = deepcopy(prior_snapshot[field])
                    db.execute(
                        "UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",
                        (_dump(attempt["snapshot"]), attempt["id"]),
                    )
                    result = {
                        **original,
                        "items": amended,
                        "amendment": {
                            "previous_attempt": current["id"],
                            "reason": reason.strip(),
                            "actor_id": actor_id,
                            "added_ids": [item["id"] for item in items if item["id"] not in old_items],
                            "removed_ids": sorted(set(old_items) - {item["id"] for item in items}),
                        },
                    }
                    if evidence_access is not None:
                        evidence_access.add(attempt["id"])
                    self._work_finish_attempt(
                        db,
                        attempt["id"],
                        "partial" if current["status"] == "partial" else "waiting_confirmation",
                        result,
                    )
                elif action == "claim_task":
                    db.execute(
                        "UPDATE work_jobs SET claim_actor=?,revision=revision+1 WHERE run_id=? AND job_id=?",
                        (actor_id, row["id"], job_id),
                    )
                else:
                    if action == "human_confirm":
                        if node.get("result_block") == "change_request":
                            _fail(
                                "request_confirmation_required",
                                "등록된 EES 요청의 승인·확인·효과 확인 경로를 사용해 주세요.",
                            )
                        if node.get("mode", "human") != "human":
                            _fail(
                                "result_confirmation_required",
                                "현재 실행 결과의 revision을 확인해 판정해 주세요.",
                            )
                        check_items = human_check_items(node)
                        if check_items:
                            # Each tick is one decision on one item; the ticks of a round share one attempt.
                            if body.get("item_id") not in {item["id"] for item in check_items}:
                                _fail("item_not_found", "확인할 항목을 선택해 주세요.")
                            current = (
                                db.execute(
                                    "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                                ).fetchone()
                                if job["current_attempt"]
                                else None
                            )
                            listed = (
                                [
                                    item.get("id")
                                    for item in (json.loads(current["result"]) or {}).get("items", [])
                                ]
                                if current and current["result"]
                                else []
                            )
                            if (
                                job["status"] == "waiting_confirmation"
                                and current
                                and listed == [item["id"] for item in check_items]
                                and json.loads(current["inputs"])
                                == self._work_snapshot(db, row, job_id)["inputs"]
                            ):
                                attempt = {"id": current["id"], "number": current["number"]}
                            else:
                                attempt = self._work_begin_attempt(
                                    db,
                                    actor,
                                    groups,
                                    row["id"],
                                    job_id,
                                    row["revision"],
                                    options_snapshot=options_snapshot,
                                )
                                self._work_finish_attempt(
                                    db,
                                    attempt["id"],
                                    "succeeded",
                                    {
                                        "human_input": attempt["inputs"],
                                        "items": [
                                            {"id": item["id"], "name": item["name"], "required": True}
                                            for item in check_items
                                        ],
                                    },
                                )
                            if evidence_access is not None:
                                evidence_access.add(attempt["id"])
                            job = db.execute(
                                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                            ).fetchone()
                            body = {**body, "result_revision": attempt["number"], "verdict": "completed"}
                        else:
                            attempt = self._work_begin_attempt(
                                db,
                                actor,
                                groups,
                                row["id"],
                                job_id,
                                row["revision"],
                                options_snapshot=options_snapshot,
                            )
                            self._work_finish_attempt(
                                db, attempt["id"], "succeeded", {"human_input": attempt["inputs"]}
                            )
                            if evidence_access is not None:
                                evidence_access.add(attempt["id"])
                            job = db.execute(
                                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                            ).fetchone()
                            body = {
                                **body,
                                "result_revision": attempt["number"],
                                "item_id": "job",
                                "verdict": body.get("verdict", "completed"),
                            }
                    self._work_decide(db, actor, row, job, node, body)
            if "path" in json.loads(row["snapshot"]) and action not in ("close_run", "cancel_run"):
                routing.refresh(db, row["id"])
            db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, row["id"]))
            self._work_touch_try(db, row["id"])
            current = self._work_run(db, actor, groups, row["id"])
            return {
                "run_id": row["id"],
                "revision": current["revision"],
                "run": self._work_run_view(db, actor, groups, current, evidence_access),
            }
        _fail("unknown_command", "지원하지 않는 업무 명령입니다.")

    def _work_decide(self, db, actor, run, job, node, body, *, graph_review=False):
        if not graph_review and routing.requires_graph_review(node):
            _fail("review_required", "담당자 확인에서 근거와 판정을 함께 기록하세요.")
        if not job["current_attempt"]:
            _fail("result_revision_conflict", "현재 결과를 다시 확인한 뒤 판정해 주세요.")
        attempt = db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        # Rule 10 of mock 21: a verdict in a try can be changed in place. Real
        # decisions stay append-only evidence.
        trying = _is_try(run)
        if (
            job["status"] == "completed"
            and not trying
            and db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (attempt["id"],)).fetchone()
        ):
            _fail("decision_conflict", "이미 확정한 판정입니다. 새 근거 없이 변경할 수 없습니다.")
        if node.get("result_block") == "change_request":
            external = db.execute(
                "SELECT data FROM work_external_requests WHERE run_id=? AND job_id=? AND state='effect_verified'",
                (run["id"], job["job_id"]),
            ).fetchall()
            verified = any(
                (record := json.loads(item["data"])).get("attempt_id") == attempt["id"]
                and record.get("reported_complete") is True
                and record.get("effect_verified") is True
                for item in external
            )
            if not verified:
                _fail("request_effect_unconfirmed", "EES 완료 보고와 효과 확인을 먼저 받아야 합니다.")
        current_snapshot = self._work_snapshot(db, run, job["job_id"])
        prior_snapshot = json.loads(attempt["snapshot"])
        if (
            json.loads(attempt["inputs"]) != current_snapshot["inputs"]
            or (prior_snapshot.get("deadline_source") or {}).get("value")
            != (current_snapshot.get("deadline_source") or {}).get("value")
            or not self._work_sources_current(db, run, prior_snapshot)
        ):
            _fail("stale_result", "입력이나 선행 근거가 바뀌었습니다. 다시 실행한 근거를 확인해 주세요.")
        if body.get("result_revision") != attempt["number"]:
            _fail("result_revision_conflict", "현재 근거 revision을 확인한 뒤 판정해 주세요.")
        if attempt["status"] not in ("succeeded", "partial", "waiting_confirmation"):
            _fail("result_unconfirmed", "실패하거나 결과가 불명인 실행을 성공으로 확정할 수 없습니다.")
        if node.get("mode") != "human" and attempt["actor_id"] != _value(actor, "id"):
            _fail("evidence_access_required", "본인 권한으로 근거를 다시 조회한 뒤 판정해 주세요.")
        verdict = body.get("verdict")
        item_id = body.get("item_id", "job")
        incomplete = graph_review and verdict == "unchecked"
        if (not incomplete and verdict not in ("completed", "failed", "unknown", "action_required")) or not _id(
            item_id
        ):
            _fail("invalid_verdict", "판정의 업무 의미와 항목 ID를 확인해 주세요.")
        note = str(body.get("note", ""))[:4000]
        if node.get("confirmation_note_required") and (not isinstance(body.get("note"), str) or not note.strip()):
            _fail("confirmation_note_required", "확인한 내용을 메모에 적어 주세요.")
        if body.get("judgment_id") is not None:
            judgments = node.get("judgments", prior_snapshot["definition"].get("judgments", []))
            judgment = next(
                (item for item in judgments if isinstance(item, dict) and item.get("id") == body["judgment_id"]),
                None,
            )
            if (
                not judgment
                or judgment.get("status") != verdict
                or not isinstance(judgment.get("label"), str)
                or len(judgment["label"]) > 160
            ):
                _fail("invalid_judgment", "선택한 판정 문구와 기본 상태를 확인해 주세요.")
            suffix = "\n선택한 판정: " + judgment["label"] + " (" + judgment["id"] + ")"
            note = note[: 4000 - len(suffix)] + suffix
        result = json.loads(attempt["result"]) if attempt["result"] else {}
        items = result.get("items", []) if isinstance(result, dict) else []
        required = {
            str(item["id"])
            for item in items
            if isinstance(item, dict) and "id" in item and item.get("required", True)
        }
        if node.get("result_block") == "change_request" or (
            (node.get("api_binding") or node.get("api_connections"))
            and node.get("result_block") == "human_confirm"
        ):
            # The verified change and its response are one decision. Returned
            # rows are evidence, not independently actionable verdict items.
            required = {"job"}
        shared_empty_selection = False
        if node.get("result_block") == "list_confirm":
            required = {
                str(item["id"])
                for item in items
                if isinstance(item, dict)
                and "id" in item
                and item.get("required", True)
                and item.get("selected", True)
            }
            if not required and verdict == "completed":
                shared_empty_selection = self._work_allows_empty_list(node, attempt)
                if not shared_empty_selection:
                    _fail(
                        "zero_selection_policy_required",
                        "선택 항목이 없는 목록의 완료 정책이 정해지지 않았습니다. 확정을 보류합니다.",
                    )
                # The source classification survives amendments and is never
                # inferred from a user-edited list becoming empty.
                message = "0건 확인" if result.get("completeness") == "empty" else "맞는 문서 없음 · 0개 선택"
                note = message + ("\n" + note[:3900] if note and note != message else "")
        if incomplete:
            required = {"job"}
        if node.get("result_block") == "item_verdict" and items:
            if item_id not in {str(item["id"]) for item in items if isinstance(item, dict) and "id" in item}:
                _fail("item_not_found", "현재 결과의 항목을 선택해 주세요.")
        elif node.get("result_block") in ("checklist", "list_confirm") and required:
            if item_id not in required:
                _fail("item_not_found", "현재 결과의 필수 항목을 선택해 주세요.")
        elif item_id != "job":
            _fail("item_not_found", "현재 작업 결과를 확인해 주세요.")
        # Every decision is evidence-bound. A second click cannot override an
        # earlier verdict; changing evidence requires another attempt.
        if db.execute(
            "SELECT 1 FROM work_decisions WHERE run_id=? AND job_id=? AND item_id=? AND attempt_id=?",
            (run["id"], job["job_id"], item_id, attempt["id"]),
        ).fetchone():
            if not trying:
                _fail("decision_conflict", "이 근거에 대한 판정이 이미 저장되었습니다.")
            db.execute(
                "DELETE FROM work_decisions WHERE run_id=? AND job_id=? AND item_id=? AND attempt_id=?",
                (run["id"], job["job_id"], item_id, attempt["id"]),
            )
        review = None
        if node.get("result_block") == "ai_review":
            review = db.execute(
                "SELECT * FROM work_review_revisions WHERE attempt_id=? ORDER BY revision DESC LIMIT 1",
                (attempt["id"],),
            ).fetchone()
            # A confirmation cannot silently include a later autosave from a
            # second tab. With no edits, the original immutable result is used.
            if review:
                _revision({"expected_revision": body.get("review_revision")}, review["revision"])
        decision_id, decided_at = str(uuid4()), _now()
        db.execute(
            "INSERT INTO work_decisions VALUES(?,?,?,?,?,?,?,?,?,?)",
            (
                decision_id,
                run["id"],
                job["job_id"],
                item_id,
                attempt["id"],
                attempt["number"],
                verdict,
                note,
                _value(actor, "id"),
                decided_at,
            ),
        )
        if node.get("result_block") == "ai_review":
            text = (
                review["text"]
                if review
                else next(
                    (result[key] for key in ("text", "draft", "summary") if isinstance(result.get(key), str)), ""
                )
            )
            db.execute(
                "INSERT INTO work_review_revisions VALUES(?,?,?,?,?,?)",
                (
                    attempt["id"],
                    (review["revision"] if review else 0) + 1,
                    text,
                    _value(actor, "id"),
                    decided_at,
                    decision_id,
                ),
            )
        decisions = list(
            db.execute(
                "SELECT item_id,verdict FROM work_decisions WHERE run_id=? AND job_id=? AND attempt_id=?",
                (run["id"], job["job_id"], attempt["id"]),
            )
        )
        resolved = not required or required <= {item["item_id"] for item in decisions}
        state = "waiting_confirmation"
        if resolved:
            meanings = {item["verdict"] for item in decisions if not required or item["item_id"] in required}
            state = (
                "completed"
                if meanings == {"completed"}
                or (graph_review and node.get("route", {}).get("judge") and meanings == {"action_required"})
                else "failed"
                if "failed" in meanings or incomplete
                else "unknown"
                if "unknown" in meanings
                else "waiting_input"
            )
            if attempt["status"] == "partial" and state == "completed" and not shared_empty_selection:
                state = "partial"
        reason = "unverified" if incomplete else job["reason"]
        if (
            state == "completed"
            and isinstance(node.get("completion"), dict)
            and node["completion"].get("kind") == "delivery"
        ):
            # Reviewing a draft is evidence of review, never evidence of send.
            # No delivery adapter or channel policy is configured by this UI.
            state, reason = "blocked", "delivery_unconfigured"
        db.execute(
            "UPDATE work_jobs SET status=?,reason=?,revision=revision+1,claim_actor=? WHERE run_id=? AND job_id=?",
            (state, reason, _value(actor, "id"), run["id"], job["job_id"]),
        )

    # ---- Trying a saved draft before publication ('시험해 보기', mock 21) ----
    # A try is one work_runs row: mode='try', status 'cancelled' with no
    # closed_at, version 0. A try is stored as cancelled so the previous program
    # ignores it (rollback): there it is only a cancelled record and nothing runs
    # in it or is blocked by it. mode='try' is live here, and only the browser
    # window holding its key reads or writes it.

    def _work_clock(self):
        return self.operations.clock() if hasattr(self, "operations") else datetime.now(timezone.utc).timestamp()

    def _work_clock_text(self):
        return datetime.fromtimestamp(self._work_clock(), timezone.utc).isoformat(timespec="milliseconds")

    @staticmethod
    def _work_try_factory(definition, body):
        factory_id = body.get("factory_id") or ""
        if not isinstance(factory_id, str):
            _fail("invalid_factory", "공장 범위를 확인해 주세요.")
        return "" if definition.get("execution_scope") == "system" else factory_id

    @classmethod
    def _work_find_try(cls, db, workflow_id, draft, body, window):
        """This window's newest try of the procedure in the factory the current
        saved draft runs in (none for a system-wide draft).

        A try made before the draft moved between system-wide and per-factory is
        not found; try_open makes a new one and the old one waits for the sweep.
        """
        factory_id = cls._work_try_factory(draft, body)
        if draft.get("execution_scope") == "factory" and not factory_id:
            return None  # try_open answers factory_required
        for row in db.execute(
            "SELECT * FROM work_runs WHERE mode='try' AND workflow_id=? AND factory_id=? ORDER BY created_at DESC,id",
            (workflow_id, factory_id),
        ):
            binding = json.loads(row["snapshot"]).get("try") or {}
            stored = binding.get("window")
            if (
                not binding.get("published")
                and isinstance(stored, str)
                and hmac.compare_digest(stored, window)
                and binding.get("scope") == body.get("trial_scope")
            ):
                return row
        return None

    def _work_try_lookup(self, db, actor, groups, body, window):
        row = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
        if body.get("system_id") not in (None, "", row["system_id"]):
            _fail("target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요.")
        found = self._work_find_try(db, row["id"], json.loads(row["draft"]), body, window)
        return row, (self._work_check_run(db, actor, groups, found) if found else None)

    @staticmethod
    def _work_try_busy(db, run_id):
        """A job still running, holding a lease or queued keeps the try from being deleted."""
        return bool(
            db.execute(
                "SELECT 1 FROM work_jobs WHERE run_id=? AND status='running' LIMIT 1", (run_id,)
            ).fetchone()
            or db.execute(
                "SELECT 1 FROM work_job_claims c JOIN work_attempts a ON a.id=c.attempt_id WHERE a.run_id=? AND c.state='running' LIMIT 1",
                (run_id,),
            ).fetchone()
            or db.execute(
                "SELECT 1 FROM work_scope_runs WHERE run_id=? AND status IN ('queued','running','waiting') LIMIT 1",
                (run_id,),
            ).fetchone()
        )

    def _work_delete_try(self, db, run_id):
        """Delete a try with everything that belongs to it; a real run is refused.

        Children go first: the delete triggers allow a row only while its try exists.
        """
        row = db.execute("SELECT mode FROM work_runs WHERE id=?", (run_id,)).fetchone()
        if not _is_try(row):
            _fail("try_required", "시험만 지울 수 있습니다.")
        attachments.clear_trial(db, run_id)
        attempts = "SELECT id FROM work_attempts WHERE run_id=?"
        db.execute(f"DELETE FROM work_review_revisions WHERE attempt_id IN ({attempts})", (run_id,))
        db.execute("DELETE FROM work_decisions WHERE run_id=?", (run_id,))
        db.execute(f"DELETE FROM work_job_claims WHERE attempt_id IN ({attempts})", (run_id,))
        db.execute("DELETE FROM work_scope_runs WHERE run_id=?", (run_id,))
        if self.has_tool_pins:
            db.execute("DELETE FROM work_shared_tool_pins WHERE run_kind='work' AND run_id=?", (run_id,))
        db.execute("DELETE FROM work_chat_links WHERE run_id=?", (run_id,))
        # Operation events of a try target the run or its attempts (read retries).
        db.execute(
            f"DELETE FROM work_operation_events WHERE target=? OR target IN ({attempts})", (run_id, run_id)
        )
        # Its execution receipts name the run and the attempt inside the stored
        # outcome; either is enough, so an outcome naming only its attempt goes
        # too. The receipts have no run column: one scan per chunk of ids.
        marks = ['"' + key + '"' for key in [run_id, *(item[0] for item in db.execute(attempts, (run_id,)))]]
        for start in range(0, len(marks), TRY_RECEIPT_CHUNK):
            chunk = marks[start : start + TRY_RECEIPT_CHUNK]
            db.execute(
                "DELETE FROM work_operation_receipts WHERE " + " OR ".join(["instr(outcome,?)>0"] * len(chunk)),
                chunk,
            )
        db.execute("DELETE FROM work_attempts WHERE run_id=?", (run_id,))
        db.execute("DELETE FROM work_jobs WHERE run_id=?", (run_id,))
        # Every workspace command stores its receipt with one audit row naming the run.
        db.execute(
            "DELETE FROM work_receipts WHERE (actor_id,request_id) IN (SELECT actor_id,request_id FROM work_audit WHERE target=?)",
            (run_id,),
        )
        db.execute("DELETE FROM work_audit WHERE target=?", (run_id,))
        db.execute("DELETE FROM work_runs WHERE id=? AND mode='try'", (run_id,))

    def _work_sweep_tries_inline(self, db):
        """try_open's share of the cleanup, inside try_open's write transaction.

        Bounded, and behind a savepoint: a failing deletion undoes only the
        sweep and never stops the opening. The background sweep retries.
        """
        db.execute("SAVEPOINT work_try_sweep")
        try:
            self._work_sweep_tries(db, self._work_clock(), TRY_SWEEP_OPEN_LIMIT)
        except Exception as error:
            db.execute("ROLLBACK TO work_try_sweep")
            logging.getLogger(__name__).warning("try_sweep_failed: %s", type(error).__name__)
        db.execute("RELEASE work_try_sweep")

    def _work_sweep_tries(self, db, now_seconds, limit):
        """Delete tries nobody wrote to for 24 hours (decision 10), skipping running ones."""
        removed = []
        for row in db.execute(
            "SELECT id,snapshot,updated_at FROM work_runs WHERE mode='try' ORDER BY created_at,id"
        ).fetchall():
            touched = (json.loads(row["snapshot"]).get("try") or {}).get("touched_at") or row["updated_at"]
            try:
                idle = now_seconds - datetime.fromisoformat(touched).timestamp() > TRY_IDLE_SECONDS
            except (TypeError, ValueError):
                idle = True
            if idle and not self._work_try_busy(db, row["id"]):
                self._work_delete_try(db, row["id"])
                removed.append(row["id"])
                if len(removed) >= limit:
                    break
        return removed

    def _work_touch_try(self, db, run_id):
        row = db.execute("SELECT snapshot FROM work_runs WHERE id=? AND mode='try'", (run_id,)).fetchone()
        if row:
            snapshot = json.loads(row["snapshot"])
            snapshot["try"]["touched_at"] = self._work_clock_text()
            db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), run_id))

    def _work_create_try(
        self, db, actor, groups, row, factory_id, window, skills, basis, previous_nodes=None, scope=None
    ):
        """A try of the saved draft, checked like start_run minus publication and
        the one-open-run rule: a try and real work never block each other."""
        definition = json.loads(row["draft"])
        if basis is not None and _draft_hash(definition) != basis:
            _fail("revision_conflict", "다른 변경이 있습니다. 최신 내용을 다시 확인해 주세요.")
        if definition.get("execution_scope") == "system":
            factory_id = ""
        if definition.get("execution_scope") == "factory" and not factory_id:
            _fail("factory_required", "시작할 공장을 선택해 주세요.")
        self._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "participant")
        errors, _ = definition_check(definition)
        # A setting of a field only the published version declares does not block the try.
        errors.extend(
            settings_errors(
                definition,
                db.execute(
                    "SELECT factory_id,values_json FROM work_settings WHERE workflow_id=? AND factory_id IN (?,?)",
                    (row["id"], "", factory_id),
                ),
                strict=False,
            )
        )
        if errors:
            _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
        factory = (
            db.execute(
                "SELECT * FROM work_factories WHERE id=? AND system_id=?", (factory_id, row["system_id"])
            ).fetchone()
            if factory_id
            else None
        )
        if factory_id and not factory:
            _fail("factory_not_found", "등록된 공장을 선택해 주세요.")
        attributes = json.loads(factory["attributes"]) if factory else {}
        attributes["factory_id"] = factory_id
        conditions = _factory_condition_results(definition, attributes)
        original_hash = _draft_hash(definition)
        execution_jobs = None
        if scope is not None:
            execution_jobs = routing.scope_draft(self, db, groups, definition, scope, conditions)
        api_errors = binding_errors(self, db, groups, definition, execution_jobs=execution_jobs)
        if api_errors:
            _fail("execution_not_ready", "\n".join(api_errors))
        active_definition = {
            "nodes": {
                job_id: node
                for job_id, node in definition["nodes"].items()
                if node["type"] == "j" and conditions[job_id] is not False
            }
        }
        # Real work may start before a tool is chosen; such a draft cannot be
        # tried, so no try is made (implementation contract, decision 3).
        unconnected = [
            f"{job_id}: 도구가 연결되지 않았습니다."
            for job_id, node in active_definition["nodes"].items()
            if tool_connection_required(node)
        ]
        if unconnected:
            _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(unconnected))
        if hasattr(self, "operations") and hasattr(self.operations, "validate_publication"):
            errors = self.operations.validate_publication(
                db,
                {**definition, "nodes": active_definition["nodes"]},
                actor,
                groups,
                authoring=False,
                factory_id=factory_id,
            )
            if errors:
                _fail("execution_not_ready", "실행 전에 업무절차를 보완해 주세요.\n" + "\n".join(errors))
        key, now, draft_hash = str(uuid4()), _now(), original_hash
        # '바뀜' marks the jobs that differ from this window's previous try.
        changed = (
            []
            if previous_nodes is None
            else sorted(
                job_id
                for job_id, node in definition["nodes"].items()
                if node["type"] == "j"
                and (job_id not in previous_nodes or _hash(previous_nodes[job_id]) != _hash(node))
            )
        )
        # Skills are pinned the way publication pins them, or jobs with skills
        # would fail with skill_version_changed.
        snapshot = {
            "definition": {**definition, "resource_versions": {"skills": skills}},
            "definition_hash": draft_hash,
            "factory": dict(factory) | {"attributes": attributes} if factory else None,
            "condition_results": conditions,
            "try": {
                "window": window,
                "draft_hash": draft_hash,
                "saved_at": self._work_draft_saved_at(db, row),
                "changed": changed,
                "touched_at": self._work_clock_text(),
            },
        }
        if scope is not None:
            snapshot["try"]["scope"] = scope
        routing.start(snapshot, scope)
        # A try is stored as cancelled so the previous program ignores it
        # (rollback); mode='try' is live here. Version 0 is never published.
        db.execute(
            "INSERT INTO work_runs VALUES(?,?,0,?,?,?,?,'try','cancelled',1,?,?,?,?,NULL)",
            (
                key,
                row["id"],
                row["system_id"],
                factory_id,
                _value(actor, "id"),
                _dump({"group_ids": []}),
                _dump({}),
                _dump(snapshot),
                now,
                now,
            ),
        )
        for job_id, node in definition["nodes"].items():
            if node["type"] == "j":
                condition = conditions[job_id]
                status = "excluded" if condition is False else "blocked" if condition is None else "pending"
                db.execute(
                    "INSERT INTO work_jobs VALUES(?,?,?,0,NULL,NULL,?)",
                    (
                        key,
                        job_id,
                        status,
                        routing.OUTSIDE
                        if job_id in snapshot.get("trial_scope", {}).get("outside", [])
                        else "공장 조건 미충족"
                        if condition is False
                        else "공장 속성 확인 필요"
                        if condition is None
                        else "",
                    ),
                )
        return self._work_run(db, actor, groups, key)

    def _work_try_command(self, db, actor, groups, body, skills, basis, evidence_access):
        window = self._work_try_window(body)
        if body["action"] == "try_open":
            row = self._work_definition(db, actor, groups, body.get("workflow_id"), True)
            if body.get("system_id") not in (None, "", row["system_id"]):
                _fail(
                    "target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요."
                )
            self._work_sweep_tries_inline(db)
            draft = json.loads(row["draft"])
            existing = self._work_find_try(db, row["id"], draft, body, window)
            if existing:
                # Opened again in this window: kept as it is even if a newer save
                # exists (the screen offers to start over); only its cleanup waits.
                self._work_check_run(db, actor, groups, existing)
                self._work_touch_try(db, existing["id"])
                run = db.execute("SELECT * FROM work_runs WHERE id=?", (existing["id"],)).fetchone()
            else:
                run = self._work_create_try(
                    db,
                    actor,
                    groups,
                    row,
                    self._work_try_factory(draft, body),
                    window,
                    skills,
                    basis,
                    scope=body.get("trial_scope"),
                )
        else:
            old = self._work_try_gate(
                db, actor, groups, self._work_run(db, actor, groups, body.get("run_id"), write=True), body
            )
            if not _is_try(old) or json.loads(old["snapshot"])["try"].get("published"):
                _run_not_found()
            row = self._work_definition(db, actor, groups, old["workflow_id"], True)
            if body.get("workflow_id") not in (None, "", row["id"]) or body.get("system_id") not in (
                None,
                "",
                row["system_id"],
            ):
                _fail(
                    "target_mismatch", "선택한 절차·진행 건·작업 위치가 서로 다릅니다. 대상을 다시 선택해 주세요."
                )
            if self._work_try_busy(db, old["id"]):
                _fail("try_running", "실행 중인 작업이 끝난 뒤 다시 해 주세요.")
            if json.loads(old["snapshot"])["try"].get("scope") != body.get("trial_scope"):
                _fail("target_mismatch", "다른 시험 범위입니다. 선택한 시험을 새로 여세요.")
            previous_nodes = json.loads(old["snapshot"])["definition"]["nodes"]
            # The new try runs where the current saved draft runs: a draft that
            # moved between system-wide and per-factory must not inherit the old
            # try's factory. A request without factory_id (earlier screens) keeps it.
            factory_id = self._work_try_factory(
                json.loads(row["draft"]), body if "factory_id" in body else {"factory_id": old["factory_id"]}
            )
            # In one transaction: a draft that cannot be tried keeps the old try.
            self._work_delete_try(db, old["id"])
            run = self._work_create_try(
                db,
                actor,
                groups,
                row,
                factory_id,
                window,
                skills,
                basis,
                previous_nodes,
                scope=body.get("trial_scope"),
            )
        return {
            "run_id": run["id"],
            "workflow_id": row["id"],
            "revision": run["revision"],
            "run": self._work_run_view(db, actor, groups, run, evidence_access),
        }

    async def try_state(self, user, body):
        """This window's try of a procedure for the editor (POST workspace/try).

        A read: no receipt, audit or touch. Managers only, since the draft is theirs.
        """
        try:
            actor, _, groups = await self._work_actor(user)
            if not isinstance(body, dict):
                _fail("invalid_command", "업무 명령을 확인해 주세요.")
            _public(body)
            window = self._work_try_window(body)
            if body.get("published") is True:
                # Published probes are scoped to the current participant and
                # window. This branch never reads or serializes a draft.
                def probe(db, actor, groups):
                    row = db.execute(
                        "SELECT * FROM work_runs WHERE id=? AND mode='try'", (body.get("run_id"),)
                    ).fetchone()
                    if not row or not json.loads(row["snapshot"])["try"].get("published"):
                        _run_not_found()
                    return self._work_try_gate(db, actor, groups, row, body)

                with self._db() as db:
                    found = probe(db, actor, groups)
                access = await self._work_evidence_access(actor, groups, found["id"])
                actor, _, groups = await self._work_actor(actor)
                with self._db() as db:
                    row = probe(db, actor, groups)
                    return {"ok": True, "try": self._work_run_view(db, actor, groups, row, access)}
            with self._db() as db:
                _, found = self._work_try_lookup(db, actor, groups, body, window)
            evidence_access = await self._work_evidence_access(actor, groups, found["id"]) if found else set()
            # Access may change during the evidence reads above.
            actor, _, groups = await self._work_actor(actor)
            with self._db() as db:
                row, found = self._work_try_lookup(db, actor, groups, body, window)
                view = self._work_run_view(db, actor, groups, found, evidence_access) if found else None
                published = db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
                    (row["id"], row["published_version"]),
                ).fetchone()
                workflow = {key: row[key] for key in ("id", "revision", "published_version")}
                workflow.update(
                    self._work_draft_state(
                        db, row, json.loads(row["draft"]), json.loads(published[0]) if published else None
                    )
                )
            operations = await self.operations.state(
                actor, system_id=row["system_id"], run_id=found["id"] if found else "", allow_try=True
            )
            return {"ok": True, "try": view, "operations": operations, "workflow": workflow}
        except WorkflowError as error:
            return {"ok": False, "error": {"code": error.code, "message": error.message}}
        except (sqlite3.Error, ValueError, TypeError, KeyError):
            return {
                "ok": False,
                "error": {
                    "code": "workspace_unavailable",
                    "message": "업무 저장 상태를 확인하지 못했습니다. 기존 자료를 초기화하지 않았습니다.",
                },
            }
