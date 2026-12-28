"""A single review in the inspector, bound to the current attempt.

The existing decision ledger remains authoritative. Each final checklist tick is
a real decision. Temporary holds are run events and never count as approvals.
Only the relevant, still visible events are included in a client's timeline.
"""

import json
from uuid import uuid4

from .authoring import _fail, _now, _revision, _value
from .definition import _dump, _id, _is_try


def review_sources(job):
    """Iterate the original single reference first. Keep old definitions byte-for-byte intact."""
    ref = job.get("review_source")
    if isinstance(ref, dict):
        yield ref
        if isinstance(ref.get("additional"), list):
            yield from (other for other in ref["additional"] if isinstance(other, dict))


def item_basis(item):
    refs = item.get("basis", [])
    return refs if isinstance(refs, list) else [refs]


def requires_graph_review(job):
    """These settings require a recorded verification, not a legacy approval."""
    return job.get("route", {}).get("judge") or any(
        ref.get("whenMissing") == "note" for ref in review_sources(job)
    )


def review_contract(job, nodes, before, sequential, available):
    """A check may cite only the selected columns of an earlier, deliverable API.

    An optional source may be absent on one arm of a join. It can never come
    from the future, a local-only operation or an unrelated branch.
    """
    message = f"{job['name']} · 담당자가 함께 볼 이전 API 결과를 다시 선택하세요."

    def require(valid):
        if not valid:
            _fail("invalid_route", message)

    require(type(job.get("review_hidden", False)) is bool and type(job.get("review_draft", False)) is bool)
    caption = job.get("review_caption", "")
    require(isinstance(caption, str) and len(caption) <= 180)
    selected = {}
    if "review_source" in job:
        first = job["review_source"]
        require(
            isinstance(first, dict)
            and sequential
            and job.get("human_confirmation", True)
            and (job.get("api_connections") or job.get("mode", "human") == "human")
            and job.get("result_block") != "change_request"
        )
        more = first.get("additional", [])
        require(isinstance(more, list) and len(more) < 100 and all(isinstance(r, dict) for r in more))
        for i, ref in enumerate(review_sources(job)):
            optional = {"label", "field", "columns", "whenMissing"}
            if i == 0:
                optional.add("additional")
            require(
                set(ref) - optional == {"job_id", "connection_id"}
                and ("whenMissing" not in ref or ref["whenMissing"] in ("skip", "note"))
                and ("label" not in ref or isinstance(ref["label"], str) and 0 < len(ref["label"].strip()) <= 220)
                and isinstance(ref["job_id"], str)
                and isinstance(ref["connection_id"], str)
                and not ("field" in ref and "columns" in ref)
            )
            key = (ref["job_id"], ref["connection_id"])
            source = nodes.get(key[0], {})
            require(key not in selected and key[0] in before and not source.get("local_result"))
            outputs = next((c["outputs"] for c in source.get("api_connections", []) if c["id"] == key[1]), [])
            cols = [ref["field"]] if "field" in ref else ref.get("columns", outputs)
            require(
                isinstance(cols, list)
                and cols
                and all(isinstance(k, str) and k in outputs for k in cols)
                and len(set(cols)) == len(cols)
            )
            if available:
                data, done, possible = available
                require(
                    key[0]
                    in (
                        possible
                        if ref.get("whenMissing")
                        else data
                        if "field" in ref or "columns" in ref
                        else done
                    )
                )
            selected[key] = set(cols)
    require(not job.get("review_draft") or selected)
    for item in job.get("confirmation_items", []):
        seen = set()
        for ref in item_basis(item):
            require(
                isinstance(ref, dict)
                and set(ref) == {"job_id", "connection_id", "field"}
                and all(isinstance(v, str) for v in ref.values())
            )
            key = (ref["job_id"], ref["connection_id"], ref["field"])
            require(key not in seen and key[2] in selected.get(key[:2], ()))
            seen.add(key)


def lookup_empty(node, result):
    calls = result.get("connections", [])
    if not calls or node.get("route", {}).get("emptyMode") == "valid":
        return False
    chosen = node.get("route", {}).get("connection_id")
    use = next((c for c in calls if c["id"] == chosen), calls[-1])
    return use.get("status") in ("succeeded", "skipped") and not use.get("items")


def needs_note(db, run, node, allowed):
    if not any(ref.get("whenMissing") == "note" for ref in review_sources(node)):
        return False
    receipts = json.loads(run["snapshot"]).get("path", {}).get("receipts", [])
    loaded = {}
    for ref in review_sources(node):
        if ref.get("whenMissing") != "note":
            continue
        source = ref["job_id"]
        if source not in loaded:
            row = db.execute(
                """SELECT j.current_attempt,a.result FROM work_jobs j
                JOIN work_attempts a ON j.current_attempt=a.id AND a.run_id=j.run_id AND a.job_id=j.job_id
                WHERE j.run_id=? AND j.job_id=? AND j.status='completed' AND a.status='succeeded'""",
                (run["id"], source),
            ).fetchone()
            if not row or row["current_attempt"] not in (allowed or ()):
                return True
            loaded[source] = (row["current_attempt"], json.loads(row["result"]).get("connections", []))
        attempt, calls = loaded[source]
        call = next((c for c in calls if c["id"] == ref["connection_id"] and c["status"] == "succeeded"), None)
        if not call or not call["items"]:
            return True
        rows = [item["row"] for item in call["items"]]
        # The card shows the rows that matched this pinned attempt, even
        # after a hand-off or join. Follow that selection for the note too.
        match = next((r.get("matched_rows") for r in receipts if r["attempt_id"] == attempt), None)
        if match and match["connection_id"] == ref["connection_id"] and match["total"] == len(rows):
            rows = [rows[i] for i in match["indices"]]
        columns = [ref["field"]] if "field" in ref else ref.get("columns", [])
        if not rows:
            return True
        # Same contract as hasResult in domain/reviewRefs.js. Zero and
        # false are valid values. Every explicitly selected cell is required.
        if columns:
            if any(row.get(k) is None or not str(row[k]).strip() for row in rows for k in columns):
                return True
        elif not any(v is not None and str(v).strip() for row in rows for v in row.values()):
            return True
    return False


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
            decide(
                service,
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


def decide(service, db, actor, run, job, node, body, *, graph_review=False):
    if not graph_review and requires_graph_review(node):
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
    current_snapshot = service._work_snapshot(db, run, job["job_id"])
    prior_snapshot = json.loads(attempt["snapshot"])
    if (
        json.loads(attempt["inputs"]) != current_snapshot["inputs"]
        or (prior_snapshot.get("deadline_source") or {}).get("value")
        != (current_snapshot.get("deadline_source") or {}).get("value")
        or not service._work_sources_current(db, run, prior_snapshot)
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
        (node.get("api_binding") or node.get("api_connections")) and node.get("result_block") == "human_confirm"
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
            shared_empty_selection = service._work_allows_empty_list(node, attempt)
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
