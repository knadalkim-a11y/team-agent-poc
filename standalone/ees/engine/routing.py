"""Forward-only control flow. Read values still travel through pinned API bindings.

The server owns both the decision and the exclusions. A client cannot skip a job
by reporting an outcome. The original factory mask and trial boundary survive
input edits, retries and process restarts.
"""

import json
from copy import deepcopy

from . import api_http, attachments
from .authoring import _fail
from .definition import _dump

SKIP = "선택한 실행 경로 밖"
OUTSIDE = "시험 범위 밖"
NUMERIC = ("integer", "number")
ORDER = ("gt", "gte", "lt", "lte")
TEXT = ("contains", "notContains")


def remap(node, mapping):
    if source := node.get("review_source"):
        source["job_id"] = mapping.get(source["job_id"], source["job_id"])
    policy = node.get("route")
    if not policy:
        return
    for key in ("next", "otherwise", "empty", "fail"):
        if policy.get(key) in mapping:
            policy[key] = mapping[policy[key]]
    for rule in policy.get("rules", []):
        rule["to"] = mapping.get(rule["to"], rule["to"])


def _check(test, message):
    if not test:
        _fail("invalid_route", message)


def _validate(job, later):
    rule = job["route"]
    _check(isinstance(rule, dict), "실행 조건을 다시 설정하세요.")
    mode = rule.get("mode")
    api = bool(job.get("api_connections"))
    _check(mode in ("next", "end", "branch"), "이 작업이 끝나면 무엇을 할지 선택하세요.")
    keys = {"mode"}
    targets = []
    if mode == "next":
        keys.add("next")
        targets.append(rule.get("next"))
    if api and mode != "end":
        keys.update(("empty", "fail", "connection_id"))
        targets.extend((rule.get("empty"), rule.get("fail")))
        link = next((x for x in job["api_connections"] if x["id"] == rule.get("connection_id")), None)
        _check(link, "결과를 판단할 API를 선택하세요.")
    if mode == "branch":
        _check(api, "조회 API를 연결한 작업에서 결과값을 비교할 수 있습니다.")
        keys.update(("rules", "otherwise"))
        targets.append(rule.get("otherwise"))
        rules = rule.get("rules")
        _check(isinstance(rules, list) and 1 <= len(rules) <= 6, "실행 조건은 1~6개까지 설정하세요.")
        seen = set()
        for item in rules:
            _check(
                isinstance(item, dict)
                and set(item) == {"field", "op", "value", "match", "to"}
                and item["match"] in ("any", "all")
                and (item["field"] == "" or item["field"] in link["outputs"])
                and item["op"] in ("eq", "neq", *TEXT, *ORDER)
                and type(item["value"]) in (str, int, float, bool)
                and (not isinstance(item["value"], str) or 0 < len(item["value"].strip()) <= 240),
                "선택한 결과 항목, 비교 방법과 값을 확인하세요.",
            )
            value = item["value"]
            key = (
                item["field"],
                item["op"],
                value.strip() if isinstance(value, str) else value,
                item["match"] if item["field"] else "any",
            )
            _check(key not in seen, "같은 조건이 이미 있습니다. 위에서 처음 맞는 한 경로만 실행합니다.")
            seen.add(key)
            targets.append(item["to"])
    _check(set(rule) == keys, "실행 조건의 항목을 확인하세요.")
    _check(
        all(isinstance(key, str) and (not key or key in later) for key in targets),
        "다음 작업은 뒤에 있는 작업 또는 종료로 선택하세요.",
    )


def validate_types(job, ports):
    """A comparison is valid only for the registered version and selected output."""
    rule = job.get("route", {})
    for item in rule.get("rules", []):
        kind = ports[(job["id"], rule["connection_id"])].get(item["field"]) if item["field"] else "integer"
        _check(
            kind in (*NUMERIC, "string", "boolean")
            and api_http._matches(item["value"], kind)
            and (
                item["op"] in ("eq", "neq")
                or kind in NUMERIC
                and item["op"] in ORDER
                or kind == "string"
                and item["op"] in TEXT
            )
            and (item["field"] or 0 <= item["value"] <= 1000),
            "실행 조건의 결과 자료형과 비교 기준을 확인하세요. 건수는 0~1,000 사이의 정수입니다.",
        )


def _edges(job, following):
    """(destination, can supply data, satisfied as an explicit dependency)."""
    policy = job.get("route")
    if not policy:
        yield following, True, True
    elif policy["mode"] != "end":
        if "connection_id" in policy:
            yield policy["empty"], False, True
            yield policy["fail"], False, False
        if policy["mode"] == "next":
            yield policy["next"], True, True
        else:
            yield policy["otherwise"], True, True
            for item in policy["rules"]:
                yield item["to"], True, True


def validate(definition, ids, complete):
    """Reject paths where a required source could be skipped or failed.

    Intersect incoming guarantees once in display order. No enumeration of
    paths, even for a long procedure with repeated joins.
    """
    nodes = definition["nodes"]
    if not any("route" in n or "local_result" in n or "review_source" in n for n in nodes.values()):
        return
    routed = any("route" in n for n in nodes.values())
    _check(
        not routed or definition.get("job_order") == "sequential",
        "실행 조건에는 등록 순서로 진행하는 절차를 사용하세요.",
    )
    _check(
        all(
            n["type"] == "j" or not {"route", "local_result", "review_source"}.intersection(n)
            for n in nodes.values()
        ),
        "작업에서 실행 조건을 설정하세요.",
    )
    data, done = {}, {}
    for i, key in enumerate(ids):
        job = nodes[key]
        if routed:
            _check(
                (job.get("api_connections") or job.get("mode", "human") == "human")
                and not job.get("api_binding")
                and job.get("result_block", "human_confirm") != "change_request",
                "실행 조건은 조회와 담당자 확인으로 구성한 절차에서 사용할 수 있습니다.",
            )
        if "local_result" in job:
            _check(
                type(job["local_result"]) is bool and job.get("api_connections"),
                "조회 API의 결과 전달 방식을 확인하세요.",
            )
        if "route" in job:
            _validate(job, ids[i + 1 :])
        if "review_source" in job:
            ref = job["review_source"]
            message = f"{job['name']} · 담당자가 함께 볼 이전 API 결과를 다시 선택하세요."
            _check(
                isinstance(ref, dict)
                and set(ref) == {"job_id", "connection_id"}
                and isinstance(ref["job_id"], str)
                and isinstance(ref["connection_id"], str)
                and definition.get("job_order") == "sequential"
                and job.get("human_confirmation", True)
                and (job.get("api_connections") or job.get("mode", "human") == "human")
                and job.get("result_block") != "change_request",
                message,
            )
            origin = ref["job_id"]
            source = nodes.get(origin, {})
            _check(
                origin in ids[:i]
                and not source.get("local_result")
                and any(
                    c["id"] == ref["connection_id"] and c.get("outputs")
                    for c in source.get("api_connections", [])
                )
                and (not complete or not routed or key not in done or origin in done[key]),
                message,
            )
        refs = {
            src["result"]["job_id"]
            for link in job.get("api_connections", [])
            for src in link["inputs"].values()
            if "result" in src and src["result"]["job_id"] != key
        }
        for origin in refs:
            _check(
                not nodes.get(origin, {}).get("local_result")
                and (nodes.get(origin, {}).get("route") or {}) != {"mode": "end"},
                f"{job['name']} · 앞 작업에서만 확인하는 결과입니다. 별도 입력으로 변경하세요.",
            )
        if complete and routed and key in data:
            _check(
                refs <= data[key],
                f"{job['name']} · 앞 작업의 결과가 없는 경로가 있습니다. 입력 출처를 확인하세요.",
            )
            deps = set(job.get("deps", [])) | set(nodes[job["parent"]].get("deps", []))
            expanded = {j for dep in deps for j in (nodes[dep].get("children", []) if dep not in ids else [dep])}
            _check(expanded <= done[key], f"{job['name']} · 필수 선행 작업을 건너뛰는 경로가 있습니다.")
        if not routed or i and key not in data:
            continue
        for dest, supplies, completed in _edges(job, ids[i + 1] if i + 1 < len(ids) else ""):
            if not dest:
                continue
            for pool, add in ((data, supplies), (done, completed)):
                facts = pool.get(key, set()) | ({key} if add else set())
                pool[dest] = pool.get(dest, facts) & facts


def _matches(value, rule):
    if value is None or isinstance(value, str) and not value.strip():
        return False
    other = rule["value"]
    if isinstance(value, str) and isinstance(other, str):
        value, other = value.strip(), other.strip()
    op = rule["op"]
    if op in TEXT:
        return isinstance(value, str) and (other in value) == (op == "contains")
    if op in ORDER:
        if type(value) not in (float, int):
            return False
        return {"gt": value > other, "gte": value >= other, "lt": value < other, "lte": value <= other}[op]
    return (value == other) == (op == "eq")


def decide(job, state, result):
    """Return a small, non-payload receipt. A timeout is never a known failure."""
    policy = job["route"]
    if state == "failed":
        # Only a definite negative response to an attempted read. Never allow
        # permission, validation, stale evidence or incomplete reads to advance.
        if result.get("status") != "failed" or not any(
            r.get("status") == "failed" and 400 <= (r.get("http_status") or 0) < 600
            for c in result.get("connections", [])
            for r in c.get("requests", [])
        ):
            return None
        return {"via": "fail", "to": policy.get("fail", "")}
    if state != "completed":
        return None
    if policy["mode"] == "end":
        return {"via": "end", "to": ""}
    if "connection_id" in policy:
        if result.get("status") != "succeeded" or result.get("completeness") not in ("complete", "empty"):
            return None
        data = next((c for c in result.get("connections", []) if c["id"] == policy["connection_id"]), None)
        if not data or data["status"] not in ("succeeded", "skipped"):
            return None
        rows = data["items"]
        if not rows:
            return {"via": "empty", "to": policy["empty"]}
        for i, rule in enumerate(policy.get("rules", []), 1):
            values = (r["row"].get(rule["field"]) for r in rows) if rule["field"] else [len(rows)]
            compare = any if rule["match"] == "any" else all
            if compare(_matches(value, rule) for value in values):
                return {"via": "match", "rule": i, "to": rule["to"]}
    if policy["mode"] == "branch":
        return {"via": "otherwise", "to": policy["otherwise"]}
    return {"via": "next", "to": policy["next"]}


def start(snapshot, scope=None):
    from .connections import ordered_jobs

    definition = snapshot["definition"]
    if not scope and not any("route" in node for node in definition["nodes"].values()):
        return
    ids = ordered_jobs(definition)
    if scope:
        node = definition["nodes"].get(scope["id"], {})
        inside = set(node.get("children", [])) if scope["kind"] == "stage" else {scope["id"]}
        outside = [k for k in ids if k not in inside]
        snapshot["condition_results"].update(dict.fromkeys(outside, False))
        snapshot["trial_scope"] = {**scope, "outside": outside}
    if definition.get("job_order") == "sequential":
        active = [k for k in ids if snapshot["condition_results"].get(k) is not False]
        snapshot["path"] = {"receipts": [], "skipped": [], "current": active[0] if active else "", "handled": []}
        snapshot["base_conditions"] = deepcopy(snapshot["condition_results"])


def allowed(snapshot, job_id):
    # Check scope before any dynamic option read, not only before a job request.
    if job_id in snapshot.get("trial_scope", {}).get("outside", ()):
        return False
    path = snapshot.get("path")
    if not path:
        return True
    return job_id == path["current"] or any(r["job_id"] == job_id for r in path["receipts"])


def check_active(snapshot, job_id):
    if "path" in snapshot or "trial_scope" in snapshot:
        if snapshot["condition_results"].get(job_id) is not True or not allowed(snapshot, job_id):
            _fail("job_unavailable", "지금 실행할 수 있는 경로와 시험 범위를 확인하세요.")


def check_idle(db, run_id, snapshot):
    if (
        "path" in snapshot
        and db.execute(
            "SELECT 1 FROM work_jobs WHERE run_id=? AND status='running' LIMIT 1", (run_id,)
        ).fetchone()
    ):
        _fail("execution_overlap", "현재 경로에서 실행 중인 작업을 먼저 확인해 주세요.")


def refresh(db, run_id):
    """Called in the same write transaction as a result, decision or input change."""
    from .connections import ordered_jobs

    snapshot = json.loads(db.execute("SELECT snapshot FROM work_runs WHERE id=?", (run_id,)).fetchone()[0])
    if "path" not in snapshot:
        return
    definition = snapshot["definition"]
    base = snapshot["base_conditions"]
    ids = ordered_jobs(definition)
    outside = set(snapshot.get("trial_scope", {}).get("outside", []))
    jobs = {row["job_id"]: row for row in db.execute("SELECT * FROM work_jobs WHERE run_id=?", (run_id,))}
    previous = {r["job_id"]: r for r in snapshot["path"]["receipts"]}
    path = {"receipts": [], "skipped": [], "current": "", "handled": []}
    jump = 0
    for i, key in enumerate(ids):
        if base.get(key) is False:
            continue
        if i < jump:
            path["skipped"].append(key)
            continue
        job = jobs[key]
        node = definition["nodes"][key]
        prior = previous.get(key)
        state = job["status"]
        if state not in ("completed", "failed"):
            path["current"] = key
            break
        if (
            prior
            and prior.get("attempt_id") == job["current_attempt"]
            and (state == "failed") == (prior["via"] == "fail")
        ):
            choice = prior
        elif "route" in node:
            row = db.execute("SELECT result FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
            choice = decide(node, state, json.loads(row[0] or "{}")) if row else None
        else:
            following = next((j for j in ids[i + 1 :] if j in outside or base.get(j) is not False), "")
            choice = {"via": "next", "to": following} if state == "completed" else None
        if not choice:
            path["current"] = key
            break
        to = choice["to"]
        path["receipts"].append({"job_id": key, "attempt_id": job["current_attempt"], **choice})
        jump = ids.index(to) if to else len(ids)
        if to in outside:
            path["boundary"] = to
            jump = len(ids)
        elif to and base.get(to) is False:
            # A factory exclusion cannot be undone by a workflow branch.
            path["unavailable"] = to
            jump = len(ids)
        if choice["via"] == "fail" and to and to not in outside and base.get(to) is True:
            path["handled"].append(key)
    old = set(snapshot["path"]["skipped"])
    new = set(path["skipped"])
    for key in new - old:
        db.execute(
            "UPDATE work_jobs SET status='excluded',reason=?,revision=revision+1 WHERE run_id=? AND job_id=?",
            (SKIP, run_id, key),
        )
    for key in old - new:
        db.execute(
            """UPDATE work_jobs SET status=CASE WHEN current_attempt IS NOT NULL THEN 'review_required'
            WHEN ? THEN 'pending' ELSE 'blocked' END,reason='',revision=revision+1 WHERE run_id=? AND job_id=?""",
            (base.get(key), run_id, key),
        )
    snapshot["condition_results"] = {**base, **dict.fromkeys(new, False)}
    snapshot["path"] = path
    db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), run_id))


def _trial_inputs(fields, selected):
    """Keep choice prerequisites in the form, never add them to the API request."""
    by_id = {field["id"]: field for field in fields}
    pending = [src.get("input") or src.get("table", {}).get("input") for src in selected["inputs"].values()]
    included = set()
    while pending:
        key = pending.pop()
        if key in included or key not in by_id:
            continue
        included.add(key)
        parents = by_id[key].get("depends_on", [])
        pending.extend([parents] if isinstance(parents, str) else parents)
    return [field for field in fields if field["id"] in included]


def scope_draft(service, db, groups, definition, scope, conditions):
    """Project external result ports to typed trial inputs on this snapshot only.

    The author cannot inject operation IDs, results, defaults or dependency
    overrides. Resolve the operations from the saved draft and preserve all
    bindings within the boundary, including multiple calls in the same job.
    """
    from uuid import uuid4

    nodes = definition["nodes"]
    _check(
        isinstance(scope, dict)
        and scope.get("kind") in ("api", "job", "stage")
        and set(scope) == ({"kind", "id", "connection_id"} if scope["kind"] == "api" else {"kind", "id"})
        and isinstance(scope.get("id"), str)
        and nodes.get(scope["id"], {}).get("type") == ("t" if scope["kind"] == "stage" else "j"),
        "시험할 단계, 작업 또는 API 연결을 선택하세요.",
    )
    stage = nodes[scope["id"]]
    single = scope["kind"] == "api"
    inside = stage.get("children", []) if scope["kind"] == "stage" else [stage["id"]]
    _check(
        any(conditions.get(k) is True for k in inside),
        "이 범위에 선택한 공장에서 실행할 수 있는 작업이 없습니다.",
    )
    for key in inside:
        node = nodes[key]
        _check(
            (node.get("api_connections") or node.get("mode", "human") == "human")
            and node.get("result_block") != "change_request"
            and not node.get("api_binding"),
            "단계·작업 시험은 조회 API와 담당자 확인에서 사용할 수 있습니다.",
        )
        if single or node.get("review_source", {}).get("job_id") not in inside:
            node.pop("review_source", None)
        if single:
            # Only an existing use of a pinned read is selectable. This copy is
            # never returned to the authoring layer or attached to a live run.
            chosen = scope["connection_id"]
            selected = next((link for link in node.get("api_connections", []) if link["id"] == chosen), None)
            _check(isinstance(chosen, str) and selected, "이 작업에서 시험할 API를 선택하세요.")
            op = service.api_catalog.resolve(db, selected["operation_id"], selected["version"], groups=groups)
            _check(
                op["method"] in api_http.READ_METHODS or attachments.analysis(op),
                "조회 API만 시험할 수 있습니다.",
            )
            node["api_connections"] = [selected]
            node["inputs"] = _trial_inputs(node.get("inputs", []), selected)
            # Terminate the probe on this API, even if its parent job is a
            # branch. Whole-job checks and delivery rules belong to that job.
            node.update(route={"mode": "end"}, human_confirmation=False, local_result=True)
            for key_name in (
                "requested_outputs",
                "manual_outputs",
                "confirmation_items",
                "confirmation_note_required",
            ):
                node.pop(key_name, None)
        for name in ("deps", "connection_deps"):
            if name in node:
                node[name] = [dep for dep in node[name] if dep in inside]
        parent = nodes[node["parent"]]
        parent["deps"] = [dep for dep in parent.get("deps", []) if dep in inside]
        for link in node.get("api_connections", []):
            groups_of_rows = {}
            op = service.api_catalog.resolve(db, link["operation_id"], link["version"], groups=groups)
            for name, source in link["inputs"].items():
                ref = source.get("result")
                if not ref or (not single and ref["job_id"] in inside):
                    continue
                field = next(f for f in op["inputs"] if f["name"] == name)
                input_id = "trial-" + uuid4().hex
                label = field.get("label") or name
                entry = {
                    "id": input_id,
                    "scope": "run",
                    "label": label,
                    "required": True,
                    "trial_source": {**ref, "name": nodes[ref["job_id"]]["name"]},
                }
                if ref["mode"] == "each":
                    origin = (ref["job_id"], ref["connection_id"])
                    _check(
                        field["type"] in (*NUMERIC, "string", "boolean"),
                        "반복할 입력이 목록 또는 개체입니다. 전체 절차에서 시험하세요.",
                    )
                    if origin not in groups_of_rows:
                        groups_of_rows[origin] = {
                            **entry,
                            "label": "앞 작업 대신 넣을 값",
                            "type": "list",
                            "columns": [],
                        }
                        node.setdefault("inputs", []).append(groups_of_rows[origin])
                    table = groups_of_rows[origin]
                    column = f"c{len(table['columns']) + 1}"
                    table["columns"].append({"key": column, "label": label, "type": field["type"]})
                    link["inputs"][name] = {"table": {"input": table["id"], "field": column, "mode": "each"}}
                else:
                    entry["type"] = {
                        "string": "text",
                        "number": "number",
                        "integer": "number",
                        "boolean": "boolean",
                        "array": "list",
                        "object": "json_object",
                    }[field["type"]]
                    if field.get("enum") and field["type"] == "string":
                        entry.update(type="single", options=field["enum"])
                    node.setdefault("inputs", []).append(entry)
                    link["inputs"][name] = {"input": input_id}
