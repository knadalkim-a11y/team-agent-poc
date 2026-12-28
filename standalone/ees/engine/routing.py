"""Forward-only control flow. Read values still travel through pinned API bindings.

The server owns both the decision and the exclusions. A client cannot skip a job
by reporting an outcome. The original factory mask and trial boundary survive
input edits, retries and process restarts.
"""

import json
from copy import deepcopy

from .. import workbooks
from . import api_http, attachments
from .authoring import _fail
from .definition import _dump
from .reviews import lookup_empty, requires_graph_review

SKIP = "선택한 실행 경로 밖"
OUTSIDE = "시험 범위 밖"
NUMERIC = ("integer", "number")
ORDER = ("gt", "gte", "lt", "lte")
TEXT = ("contains", "notContains")


def remap(node, mapping):
    references = [node.get("review_source"), node.get("context_input")]
    for link in node.get("api_connections", []):
        references.extend(src.get("shared") for src in link["inputs"].values())
    for source in references:
        if source:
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
    judge = rule.get("judge") is True
    if "emptyMode" in rule:
        keys.add("emptyMode")
        _check(
            api and (rule["emptyMode"] == "valid" or judge and rule["emptyMode"] in ("verify", "jump")),
            "결과가 없을 때의 동작을 선택하세요.",
        )
    if mode == "next":
        keys.add("next")
        targets.append(rule.get("next"))
    if api and mode != "end":
        keys.update(("empty", "fail", "connection_id"))
        targets.extend((rule.get("empty"), rule.get("fail")))
        link = next((x for x in job["api_connections"] if x["id"] == rule.get("connection_id")), None)
        _check(link, "결과를 판단할 API를 선택하세요.")
    if judge:
        keys.update(("judge", "rules", "otherwise", "otherCaption"))
        rules = rule.get("rules")
        _check(
            mode == "branch"
            and job.get("human_confirmation", True) is True
            and job.get("result_block", "human_confirm") in ("human_confirm", "checklist")
            and isinstance(rules, list)
            and len(rules) == 1
            and isinstance(rules[0], dict),
            "담당자가 판정할 작업과 두 경로를 설정하세요.",
        )
        item = rules[0]
        _check(
            set(item) == {"field", "op", "value", "match", "caption", "to"}
            and item["field"] == "@verdict"
            and item["value"] == "action_required"
            and item["match"] == "any"
            and item["op"] == "eq"
            and all(isinstance(c, str) and len(c) <= 160 for c in (item["caption"], rule.get("otherCaption")))
            and (item["caption"].strip() or "조치 필요") != (rule["otherCaption"].strip() or "정상")
            and item["to"] != rule.get("otherwise"),
            "두 판정 이름과 도착 작업을 구별하세요.",
        )
        targets.extend((item["to"], rule["otherwise"]))
    elif mode == "branch":
        _check(api, "조회 API를 연결한 작업에서 결과값을 비교할 수 있습니다.")
        keys.update(("rules", "otherwise"))
        targets.append(rule.get("otherwise"))
        rules = rule.get("rules")
        _check(isinstance(rules, list) and 1 <= len(rules) <= 6, "실행 조건은 1~6개까지 설정하세요.")
        seen = set()
        for item in rules:
            _check(
                isinstance(item, dict)
                and set(item) - {"onlyMatches", "caption"} == {"field", "op", "value", "match", "to"}
                and isinstance(item.get("caption", ""), str)
                and len(item.get("caption", "")) <= 48
                and type(item.get("onlyMatches", False)) is bool
                and (not item.get("onlyMatches") or item.get("field"))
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
    if rule.get("judge"):
        return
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
            if not policy.get("judge") or policy.get("emptyMode") == "jump":
                yield policy["empty"], False, True
            yield policy["fail"], False, False
        if policy["mode"] == "next":
            yield policy["next"], True, True
        else:
            # An API reviewed at zero rows can pass a judgment but supplies no required fields.
            supplies = not (
                policy.get("judge") and "connection_id" in policy and policy.get("emptyMode") != "jump"
            )
            yield policy["otherwise"], supplies, True
            for item in policy["rules"]:
                yield item["to"], supplies, True


def shared_sources(node):
    for link in node.get("api_connections", []):
        for source in link["inputs"].values():
            if "shared" in source:
                yield {**source["shared"], "input": source["input"]}, link["id"]
    if "context_input" in node:
        yield node["context_input"], None


def _backups(job):
    for link in job.get("api_connections", []):
        for name, src in link["inputs"].items():
            ref = src.get("result", {})
            if backup := ref.get("fallback98"):
                yield name, ref, backup


def shared_fields(nodes, job):
    """Only validated run inputs. Never lift defaults, protected files or prior results."""
    seen = {f["id"] for f in job.get("inputs", [])}
    refs = [ref for ref, _ in shared_sources(job)]
    refs.extend({"job_id": back["job"], "input": back["input"]} for _, _, back in _backups(job))
    for ref in refs:
        if ref["input"] not in seen:
            for field in nodes[ref["job_id"]].get("inputs", []):
                if field["id"] == ref["input"]:
                    seen.add(field["id"])
                    yield field


def effective_fields(nodes, job):
    """Use one contract for effective input values, option snapshots and validation."""
    return [*job.get("inputs", []), *shared_fields(nodes, job)]


def _validate_shared(nodes, job, before, asked):
    for ref, target in shared_sources(job):
        msg = f"{job['name']} · 같은 회차에 처음 입력할 항목과 출처를 다시 선택하세요."
        _check(
            isinstance(ref, dict)
            and (target or set(ref) == {"input", "job_id"})
            and isinstance(ref.get("input"), str)
            and isinstance(ref.get("job_id"), str),
            msg,
        )
        origin = ref["job_id"]
        _check(origin in before or target and origin == job["id"], msg)
        source = nodes[origin]
        field = next((v for v in source.get("inputs", []) if v["id"] == ref["input"]), None)
        _check(
            field
            and field.get("scope", "run") == "run"
            and not field.get("columns")
            and field["type"] not in ("files", "password")
            and (origin == job["id"] or asked is None or origin in asked),
            msg,
        )
        if target:
            for link in source.get("api_connections", []):
                if origin == job["id"] and link["id"] == target:
                    _check(False, msg)
                if link["id"] == ref["connection_id"]:
                    src = link["inputs"].get(ref["name"], {})
                    _check(src.get("input") == ref["input"] and "shared" not in src, msg)
                    break
            else:
                _check(False, msg)


def _fallback_sources(nodes, job, before, asked):
    """Allow only a named, required scalar the operator entered on every incoming path."""
    for _, ref, back in _backups(job):
        msg = f"{job['name']} · 대체할 첫 입력의 출처와 실행 경로를 확인하세요."
        source = back["job"]
        _check(source in before and source == ref["job_id"] and (asked is None or source in asked), msg)
        node = nodes[source]
        field = next((f for f in node.get("inputs", []) if f["id"] == back["input"]), None)
        _check(
            field
            and field.get("scope", "run") == "run"
            and field.get("required")
            and field["type"] in ("text", "single", "number", "boolean")
            and any(
                src.get("input") == back["input"] and "shared" not in src
                for link in node.get("api_connections", [])
                for src in link["inputs"].values()
            ),
            msg,
        )


def _empty_allowed(job, ref):
    # An empty input list is a valid zero-iteration loop. A trusted workbook
    # operation either produces its one file or fails. Never invent a scalar.
    route = job.get("route", {})
    if not (
        route.get("mode") == "next"
        and route.get("next")
        and route["next"] == route.get("empty")
        and ref["connection_id"] == route.get("connection_id")
    ):
        return False
    if ref["mode"] == "each":
        return True
    return (
        ref["mode"] == "one"
        and ref["field"] == "report"
        and any(
            c["id"] == ref["connection_id"] and c["operation_id"].startswith(workbooks.PREFIX)
            for c in job["api_connections"]
        )
    )


def validate(definition, ids, complete):
    """Reject paths where a required source could be skipped or failed.

    Intersect incoming guarantees once in display order. No enumeration of
    paths, even for a long procedure with repeated joins.
    """
    nodes = definition["nodes"]
    extra = {"route", "local_result", "review_source", "context_input"}
    if not any(extra.intersection(n) or any(shared_sources(n)) for n in nodes.values()):
        return
    routed = any("route" in n for n in nodes.values())
    _check(
        not routed or definition.get("job_order") == "sequential",
        "실행 조건에는 등록 순서로 진행하는 절차를 사용하세요.",
    )
    _check(
        all(n["type"] == "j" or not extra.intersection(n) for n in nodes.values()),
        "작업에서 실행 조건을 설정하세요.",
    )
    data, done, asked, possible = {}, {}, {}, {}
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
        _validate_shared(nodes, job, ids[:i], asked.get(key) if complete else None)
        _fallback_sources(nodes, job, ids[:i], asked.get(key) if complete else None)
        if "review_source" in job:
            ref = job["review_source"]
            message = f"{job['name']} · 담당자가 함께 볼 이전 API 결과를 다시 선택하세요."
            _check(
                isinstance(ref, dict)
                and set(ref) - {"field", "label", "whenMissing"} == {"job_id", "connection_id"}
                and ("whenMissing" not in ref or ref["whenMissing"] in ("skip", "note"))
                and ("label" not in ref or isinstance(ref["label"], str) and 0 < len(ref["label"].strip()) <= 180)
                and ("field" not in ref or isinstance(ref["field"], str))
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
                    c["id"] == ref["connection_id"]
                    and c.get("outputs")
                    and ("field" not in ref or ref["field"] in c["outputs"])
                    for c in source.get("api_connections", [])
                )
                and (
                    not complete
                    or not routed
                    or key not in done
                    or origin
                    in (possible[key] if ref.get("whenMissing") else data[key] if "field" in ref else done[key])
                ),
                message,
            )
        if complete and requires_graph_review(job):
            _check(
                not job.get("judgments", definition.get("judgments")),
                f"{job['name']} · 사용자 정의 판정을 사용하는 작업입니다. 담당자 판정 분기나 결과가 없을 때 메모를 필수로 하는 설정을 변경하세요.",
            )
            _check(
                sequential(definition)
                and job.get("result_block", "human_confirm") in ("human_confirm", "checklist")
                and not (isinstance(job.get("completion"), dict) and job["completion"].get("kind") == "delivery"),
                f"{job['name']} · 판정 분기와 대체 확인은 조회와 담당자 확인으로 구성된 절차에서 사용할 수 있습니다.",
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
                and (nodes.get(origin, {}).get("route") or {}).get("mode") != "end",
                f"{job['name']} · 앞 작업에서만 확인하는 결과입니다. 별도 입력으로 변경하세요.",
            )
        if complete and routed and key in data:
            required = set()
            for link in job.get("api_connections", []):
                for src in link["inputs"].values():
                    ref = src.get("result")
                    if not ref or (origin := ref["job_id"]) == key or ref.get("fallback98"):
                        continue
                    if origin not in done[key] or not _empty_allowed(nodes[origin], ref):
                        required.add(origin)
            _check(
                required <= data[key],
                f"{job['name']} · 앞 작업의 결과가 없는 경로가 있습니다. 입력 출처를 확인하세요.",
            )
            deps = set(job.get("deps", [])) | set(nodes[job["parent"]].get("deps", []))
            expanded = {j for dep in deps for j in (nodes[dep].get("children", []) if dep not in ids else [dep])}
            backups = {back["job"] for _, _, back in _backups(job)}
            optional = backups.intersection(job.get("connection_deps", [])) - required
            _check(
                expanded - optional <= done[key], f"{job['name']} · 필수 선행 작업을 건너뛰는 경로가 있습니다."
            )
        if not routed or i and key not in data:
            continue
        for dest, supplies, completed in _edges(job, ids[i + 1] if i + 1 < len(ids) else ""):
            if not dest:
                continue
            # Optional display is a union. Required data and input origins
            # must exist on every path, including the failure branch.
            # A verdict may follow a populated or an empty read. An empty-only
            # edge, in contrast, cannot supply a field to a human recipient.
            maybe = supplies or (
                completed and job.get("route", {}).get("judge") and job["route"].get("emptyMode") != "jump"
            )
            possible.setdefault(dest, set()).update(possible.get(key, set()) | ({key} if maybe else set()))
            for pool, add in ((data, supplies), (done, completed), (asked, True)):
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


def selected(snapshot, origin, link_id, target, data):
    """Filter only the matching edge to its direct consumer. Preserve original evidence."""
    route = snapshot["definition"]["nodes"][origin].get("route", {})
    if route.get("mode") != "branch" or route.get("judge") or link_id != route.get("connection_id"):
        return data
    choice = next(
        (
            r
            for r in snapshot.get("path", {}).get("receipts", [])
            if r["job_id"] == origin and r["to"] == target and r["via"] == "match"
        ),
        None,
    )
    if choice and (rule := route["rules"][choice["rule"] - 1]).get("onlyMatches"):
        items = [r for r in data["items"] if _matches(r["row"].get(rule["field"]), rule)]
        return {**data, "items": items, "count": len(items)}
    return data


def decide(job, state, result, verdict=None):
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
        if not rows and (not policy.get("judge") or policy.get("emptyMode") == "jump"):
            return {"via": "empty", "to": policy["empty"]}
        for i, rule in enumerate([] if policy.get("judge") else policy.get("rules", []), 1):
            values = (r["row"].get(rule["field"]) for r in rows) if rule["field"] else [len(rows)]
            compare = any if rule["match"] == "any" else all
            if compare(_matches(value, rule) for value in values):
                return {"via": "match", "rule": i, "to": rule["to"]}
    if policy.get("judge"):
        if verdict == "action_required":
            return {"via": "match", "rule": 1, "to": policy["rules"][0]["to"]}
        if verdict != "completed":
            return None
    if policy["mode"] == "branch":
        return {"via": "otherwise", "to": policy["otherwise"]}
    return {"via": "next", "to": policy["next"]}


def sequential(definition):
    """Only the visual read/check subset can be advanced by graph commands."""
    return definition.get("job_order") == "sequential" and all(
        (job.get("api_connections") or job.get("mode", "human") == "human")
        and not job.get("api_binding")
        and job.get("result_block") != "change_request"
        for job in definition["nodes"].values()
        if job["type"] == "j"
    )


def start(snapshot, scope=None):
    from .connections import ordered_jobs

    definition = snapshot["definition"]
    if (
        not scope
        and not any("route" in node or requires_graph_review(node) for node in definition["nodes"].values())
        and not (snapshot.get("graph_run") and sequential(definition))
    ):
        return
    ids = ordered_jobs(definition)
    if scope:
        node = definition["nodes"].get(scope["id"], {})
        inside = set(node.get("children", [])) if scope["kind"] == "stage" else {scope["id"]}
        if unit := snapshot.get("unit84"):
            inside = set(unit["keys"])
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
    events = {e["attempt"]: e for e in snapshot.get("review_log", []) if not e["held"]}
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
        event = events.get(job["current_attempt"], {})
        verdict = event.get("verdict")
        if (
            prior
            and prior.get("attempt_id") == job["current_attempt"]
            and (state == "failed") == (prior["via"] in ("fail", "incomplete"))
        ):
            choice = {k: v for k, v in prior.items() if k != "resolved_by"}
        elif verdict == "unchecked" and state == "failed":
            choice = {"via": "incomplete", "incomplete": True, "to": ""}
        else:
            result = {}
            if node.get("api_connections"):
                row = db.execute(
                    "SELECT result FROM work_attempts WHERE id=?", (job["current_attempt"],)
                ).fetchone()
                result = json.loads(row[0] or "{}") if row else {}
            if "route" in node:
                choice = decide(node, state, result, verdict)
            else:
                following = next((j for j in ids[i + 1 :] if j in outside or base.get(j) is not False), "")
                choice = {"via": "next", "to": following} if state == "completed" else None
            if choice and snapshot.get("unit84", {}).get("kind") == "api" and state == "completed":
                # A receipt for one API must never be mistaken for a job verdict.
                choice = {"via": "api", "to": ""}
            if choice and choice["via"] == "fail":
                choice["problem"] = "조회 실패"
            elif choice and choice["via"] != "api" and lookup_empty(node, result):
                choice["problem"] = "조회 0건"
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
        if (
            choice["via"] == "incomplete"
            or choice["via"] == "fail"
            and (to and to not in outside and base.get(to) is True or snapshot.get("unit84"))
        ):
            path["handled"].append(key)
    # Never store free text or result rows in routing receipts. Resolution
    # refers to the first verified human event on this attempt's actual path.
    proof = None
    for receipt in reversed(path["receipts"]):
        event = events.get(receipt["attempt_id"])
        if event and not receipt.get("incomplete") and (event["check_ids"] or event["note"].strip()):
            proof = receipt["attempt_id"]
        if proof and receipt.get("problem"):
            receipt["resolved_by"] = proof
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


def scope_draft(service, db, groups, definition, scope, conditions, *, unit=None, replacements=None):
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
    inside = unit["keys"] if unit else stage.get("children", []) if scope["kind"] == "stage" else [stage["id"]]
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
        if single or (
            node.get("review_source", {}).get("job_id") not in inside
            and not node.get("review_source", {}).get("whenMissing")
        ):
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
            node.pop("context_input", None)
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
        # An isolated target needs the original input contract, never a
        # silent copy from another run. Keep shared IDs unique in this form.
        for field in list(shared_fields(nodes, node)):
            if any(
                single or ref["job_id"] not in inside
                for ref, _ in shared_sources(node)
                if ref["input"] == field["id"]
            ):
                node.setdefault("inputs", []).append(deepcopy(field))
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
                    if replacements is not None:
                        token = _dump([key, link["id"], *origin])
                        replacements.setdefault(token, (table["id"], {}))[1][name] = column
                else:
                    entry["type"] = {
                        "string": "text",
                        "number": "number",
                        "integer": "number",
                        "boolean": "boolean",
                        "array": "list",
                        "object": "json_object",
                    }[field["type"]]
                    if field.get("in") == "file":
                        entry.update(
                            type="files",
                            purpose="analysis",
                            extensions=field["extensions"],
                            max_files=1,
                            source={"api_connection_id": link["id"], "api_operation_id": link["operation_id"]},
                        )
                    if field.get("enum") and field["type"] == "string":
                        entry.update(type="single", options=field["enum"])
                    node.setdefault("inputs", []).append(entry)
                    link["inputs"][name] = {"input": input_id}
                    if replacements is not None:
                        replacements[_dump([key, link["id"], name])] = (input_id, {})
    return frozenset(inside)


def _inline_job(definition, n):
    return (
        n.get("result_block", "human_confirm") in ("checklist", "human_confirm")
        and not n.get("judgments", definition.get("judgments"))
        and not n.get("schedule")
        and not n.get("trigger")
        and not (isinstance(n.get("completion"), dict) and n["completion"].get("kind") == "delivery")
    )


def graph_execution(definition):
    """Old approvals and scheduled tasks keep their own controls."""
    return (
        definition.get("mode", "on_demand") == "on_demand"
        and sequential(definition)
        and all(_inline_job(definition, n) for n in definition["nodes"].values() if n["type"] == "j")
    )


def published_trial(snapshot, pick):
    """Start at the published entry, with full binding checks and no substitute inputs."""
    from .connections import ordered_jobs

    definition = snapshot["definition"]
    ids = ordered_jobs(definition)
    _check(
        ids and pick == {"kind": "all", "key": ids[0]} and graph_execution(definition),
        "게시된 절차를 처음부터 시험하세요.",
    )
    snapshot["graph_run"] = True
    start(snapshot)


def published_scope(service, db, groups, snapshot, pick, values):
    """Resolve a selection against one publication, not against client links.

    A stage may have several legitimate entrances. Keep only the subgraph
    reachable from the chosen entrance without crossing the stage boundary.
    """
    from .connections import ordered_jobs

    definition = snapshot["definition"]
    conditions = snapshot["condition_results"]
    nodes = definition["nodes"]
    message = "게시된 단계, 작업 또는 API를 다시 선택하세요."
    _check(
        isinstance(pick, dict)
        and pick.get("kind") in ("api", "job", "stage")
        and isinstance(pick.get("key"), str)
        and isinstance(values, dict)
        and sequential(definition)
        and definition.get("mode", "on_demand") == "on_demand",
        message,
    )
    key = pick["key"]
    kind = pick["kind"]
    ids = ordered_jobs(definition)
    _check(key in ids, message)
    node = nodes[key]
    stage = nodes[node["parent"]]
    siblings = stage["children"]
    parent = nodes[stage["parent"]]
    position = parent["children"].index(stage["id"]) + 1
    entrance = key
    keys = [key]
    title = node["name"]
    unit = {
        "kind": kind,
        "label": {"stage": "단계", "job": "작업", "api": "API"}[kind] + " 단독",
        "key": key,
        "stage": stage["id"],
        "no": f"{position}.{siblings.index(key) + 1}",
    }
    scope = {"kind": kind, "id": stage["id"] if kind == "stage" else key}
    if kind == "stage":
        _check(set(pick) <= {"key", "kind", "entry"}, message)
        allowed = {ids[0]}
        reachable = set()
        for i, k in enumerate(ids):
            following = ids[i + 1] if i + 1 < len(ids) else ""
            for dest, _, _ in _edges(nodes[k], following):
                if dest and nodes[dest]["parent"] != nodes[k]["parent"]:
                    allowed.add(dest)
        entries = [k for k in siblings if k in allowed] or [siblings[0]]
        entrance = pick.get("entry") or entries[0]
        _check(entrance in entries, message)
        reachable.add(entrance)
        for k in siblings:
            if k in reachable:
                i = ids.index(k)
                for dest, _, _ in _edges(nodes[k], ids[i + 1] if i + 1 < len(ids) else ""):
                    if dest in siblings:
                        reachable.add(dest)
        keys = [k for k in siblings if k in reachable]
        unit.update(key=siblings[0], no=f"{position:02d}")
        title = stage["name"]
    elif kind == "api":
        _check(
            set(pick) == {"kind", "key", "connectionId"} and isinstance(pick.get("connectionId"), str), message
        )
        use = next((c for c in node.get("api_connections", []) if c["id"] == pick["connectionId"]), None)
        _check(use, message)
        course = service.api_catalog.resolve(db, use["operation_id"], use["version"], groups=groups)
        title = use.get("label") or course["name"]
        unit["connectionId"] = scope["connection_id"] = use["id"]
    else:
        _check(set(pick) == {"kind", "key"}, message)
    _check(conditions.get(entrance) is True, "이 공장의 실행 조건과 시작 작업을 확인하세요.")
    for k in keys:
        n = nodes[k]
        _check(
            _inline_job(definition, n),
            "이 작업은 전체 수행에서 승인 또는 예약 조건을 확인하세요.",
        )
    unit.update(entry=entrance, keys=keys, title=title)
    replacements = {}
    scope_draft(service, db, groups, definition, scope, conditions, unit=unit, replacements=replacements)
    snapshot["unit84"] = unit
    start(snapshot, scope)
    inputs = {}
    for name, v in values.items():
        if name in replacements:
            name, columns = replacements[name]
            if columns:
                _check(
                    isinstance(v, list)
                    and 0 < len(v) <= 100
                    and all(
                        isinstance(item, dict)
                        and isinstance(item.get("values"), dict)
                        and item["values"].keys() == columns.keys()
                        for item in v
                    ),
                    "반복할 입력 행과 열을 확인하세요.",
                )
                v = [
                    {"line": i + 1, "values": {columns[k]: val for k, val in row["values"].items()}}
                    for i, row in enumerate(v)
                ]
        inputs[name] = v
    return inputs
