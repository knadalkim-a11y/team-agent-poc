"""A single review in the inspector, bound to the current attempt.

The existing decision ledger remains authoritative. Each final checklist tick is
a real decision. Temporary holds are run events and never count as approvals.
Only the relevant, still visible events are included in a client's timeline.
"""

import json

from .authoring import _fail, _now, _value
from .definition import _dump


def lookup_empty(node, result):
    calls = result.get("connections", [])
    if not calls or node.get("route", {}).get("emptyMode") == "valid":
        return False
    chosen = node.get("route", {}).get("connection_id")
    use = next((c for c in calls if c["id"] == chosen), calls[-1])
    return use.get("status") in ("succeeded", "skipped") and not use.get("items")


def needs_note(db, run, node, allowed):
    ref = node.get("review_source", {})
    if not ref.get("whenMissing") == "note":
        return False
    row = db.execute(
        """SELECT j.current_attempt,a.result FROM work_jobs j
        JOIN work_attempts a ON j.current_attempt=a.id AND a.run_id=j.run_id AND a.job_id=j.job_id
        WHERE j.run_id=? AND j.job_id=? AND j.status='completed' AND a.status='succeeded'""",
        (run["id"], ref["job_id"]),
    ).fetchone()
    if not row or row["current_attempt"] not in (allowed or ()):
        return True
    for call in json.loads(row["result"]).get("connections", []):
        if call["id"] != ref["connection_id"] or call["status"] != "succeeded":
            continue
        if any(not ref.get("field") or item["row"].get(ref["field"]) not in (None, "") for item in call["items"]):
            return False
    return True


def record(service, db, actor, groups, run, job, node, body, options, allowed):
    """Called inside the same revision, scope and assignee checks as decide."""
    key = job["job_id"]
    saved = json.loads(run["snapshot"])
    human = node.get("mode", "human") == "human"
    if (
        node.get("result_block", "human_confirm") not in ("checklist", "human_confirm")
        or node.get("judgments", saved["definition"].get("judgments"))
        or (not human and not node.get("api_connections"))
        or (human and node.get("api_connections"))
        or "path" not in saved
        or node.get("api_binding")
        or (not human and not node.get("human_confirmation", True))
        or (isinstance(node.get("completion"), dict) and node["completion"].get("kind") == "delivery")
        or job["status"] in ("running", "completed", "excluded")
        or ("path" in saved and saved["path"].get("current") != key)
    ):
        _fail("result_unconfirmed", "현재 작업의 판정과 담당자를 확인하세요.")
    verdict = body.get("verdict")
    if verdict not in ("completed", "action_required", "unknown", "unchecked", "failed"):
        _fail("invalid_verdict", "담당자의 판정을 선택하세요.")
    gap = verdict == "unchecked"
    hold = (
        not gap
        and verdict != "completed"
        and not (verdict == "action_required" and node.get("route", {}).get("judge"))
    )
    # A saved whole-job manual confirmation may retain dormant editor items.
    # Only active checks may become required results or per-item decisions.
    checks = node.get("confirmation_items", []) if not human or node.get("result_block") == "checklist" else []
    ids = body.get("check_ids", [])
    wanted = {item["id"] for item in checks}
    if (
        not isinstance(ids, list)
        or any(not isinstance(c, str) or c not in wanted for c in ids)
        or len(ids) != len(set(ids))
        or not (gap or hold)
        and set(ids) != wanted
    ):
        _fail("required_checks", "남은 확인 항목을 먼저 점검하세요.")
    note = body.get("note", "")
    if not isinstance(note, str) or len(note) > 4000:
        _fail("confirmation_note_required", "확인 메모는 4,000자 이내로 입력하세요.")
    # An API review is never allowed to create evidence or to refer to another revision.
    if human and job["status"] != "waiting_confirmation":
        opened = service._work_begin_attempt(
            db, actor, groups, run["id"], key, run["revision"], options_snapshot=options
        )
        service._work_finish_attempt(
            db,
            opened["id"],
            "succeeded",
            {"human_input": opened["inputs"], "items": [{**item, "required": True} for item in checks]},
            require_review=True,
        )
        job = db.execute("SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (run["id"], key)).fetchone()
        if allowed is not None:
            allowed.add(opened["id"])
    attempt = db.execute(
        "SELECT * FROM work_attempts WHERE run_id=? AND job_id=? AND id=?",
        (run["id"], key, job["current_attempt"]),
    ).fetchone()
    if (
        not attempt
        or job["status"] != "waiting_confirmation"
        or attempt["status"] != "succeeded"
        or (
            not human
            and (
                attempt["id"] != body.get("attempt_id")
                or body.get("result_revision") != attempt["number"]
                or attempt["actor_id"] != _value(actor, "id")
                or attempt["id"] not in (allowed or ())
            )
        )
    ):
        _fail("result_revision_conflict", "현재 근거를 다시 조회하고 판정하세요.")
    if db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (attempt["id"],)).fetchone():
        _fail("decision_conflict", "이미 판정한 항목이 있습니다. 남은 항목을 확인하세요.")
    if (
        not service._work_sources_current(db, run, json.loads(attempt["snapshot"]))
        or json.loads(attempt["inputs"]) != service._work_snapshot(db, run, key)["inputs"]
    ):
        _fail("stale_result", "선행 근거가 바뀌었습니다. 다시 실행해 주세요.")
    pending = any(
        r.get("problem") and not r.get("resolved_by") for r in saved.get("path", {}).get("receipts", [])
    )
    if not note.strip() and (
        gap
        or node.get("confirmation_note_required")
        or needs_note(db, run, node, allowed)
        or (not hold and (lookup_empty(node, json.loads(attempt["result"])) or (pending and not checks)))
    ):
        _fail(
            "confirmation_note_required",
            "확인하지 못한 사유를 남겨 주세요." if gap else "현장에서 확인한 근거를 메모로 남겨 주세요.",
        )
    if not hold:
        # Use the existing evidence validation and immutable per-item rows.
        items = ids if human and not gap and ids and node.get("result_block") == "checklist" else ["job"]
        for item in items:
            service._work_decide(
                db,
                actor,
                run,
                job,
                node,
                {"item_id": item, "verdict": verdict, "note": note, "result_revision": attempt["number"]},
                graph_review=True,
            )
    else:
        db.execute(
            "UPDATE work_jobs SET claim_actor=?,revision=revision+1 WHERE run_id=? AND job_id=?",
            (_value(actor, "id"), run["id"], key),
        )
    snapshot = json.loads(db.execute("SELECT snapshot FROM work_runs WHERE id=?", (run["id"],)).fetchone()[0])
    # These IDs are checked against the immutable definition. Do not duplicate
    # API rows or contact information in a workflow summary.
    snapshot.setdefault("review_log", []).append(
        {
            "attempt": attempt["id"],
            "at": _now(),
            "actor": _value(actor, "name") or "담당자",
            "verdict": verdict,
            "held": hold,
            "check_ids": ids,
            "note": note,
        }
    )
    db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), run["id"]))


def present(run, jobs, attempts):
    events = run.pop("review_log", [])
    for event in events:
        attempt = attempts.get(event["attempt"])
        if not attempt or attempt.get("evidence_access"):
            continue
        key = attempt["job_id"]
        node = run["definition"]["nodes"][key]
        event["checks"] = [
            item["name"] for item in node.get("confirmation_items", []) if item["id"] in event["check_ids"]
        ]
        jobs[key].setdefault("timeline", []).append(event)
        attempt.setdefault("verdicts", []).append(event)
    for job in jobs.values():
        for decision in job["decisions"]:
            if attempts.get(decision["attempt_id"], {}).get("evidence_access"):
                decision["note"] = ""
