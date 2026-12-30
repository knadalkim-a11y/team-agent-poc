"""Start and change a published procedure or a scoped run.

All changes use the workspace's existing write transaction. This module never
opens a connection or commits a partial result.
"""

import json
from copy import deepcopy
from uuid import uuid4

from .. import training
from . import reviews, routing, views
from .api_binding import binding_errors
from .authoring import WorkflowError, _fail, _now, _revision, _value
from .definition import _dump, _id, _is_try
from .validation import _factory_condition_results, definition_check, human_check_items, settings_errors

TRY_NOT_SUPPORTED = "게시한 절차에서 수행하세요."


def start(service, db, actor, groups, body, now):
    action = body["action"]
    actor_id = _value(actor, "id")
    row = service._work_definition(db, actor, groups, body.get("workflow_id"))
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
            _fail("publication_changed", "게시된 판이 바뀌었습니다. 화면을 새로 고친 뒤 다시 시작해 주세요.")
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
    service._work_authorize_scope(db, actor, groups, row["system_id"], factory_id, "participant")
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
        inputs = routing.published_scope(service, db, groups, snapshot, pick, inputs)
        execution_jobs = frozenset(snapshot["unit84"]["keys"])
    api_errors = binding_errors(service, db, groups, definition, execution_jobs=execution_jobs)
    if api_errors:
        _fail("execution_not_ready", "\n".join(api_errors))
    if test:
        service._work_sweep_tries_inline(db)
        snapshot["try"] = {
            "window": service._work_try_window(body),
            "published": True,
            "touched_at": service._work_clock_text(),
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
    errors = service._work_input_errors(db, definition, list(fields.values()), inputs, False)
    if errors:
        _fail("invalid_inputs", "\n".join(errors))
    active_definition = {
        "nodes": {
            job_id: node
            for job_id, node in definition["nodes"].items()
            if node["type"] == "j" and conditions[job_id] is not False
        }
    }
    if hasattr(service, "operations") and hasattr(service.operations, "validate_publication"):
        errors = service.operations.validate_publication(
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
    run = views.run(service, db, actor, groups, service._work_run(db, actor, groups, key))
    return {"run_id": key, "workflow_id": row["id"], "revision": 1, "run": run}


class RunChange:
    """One authorized request, including any list amendment before confirmation."""

    def __init__(self, service, db, actor, groups, options_snapshot, evidence_access):
        self.service = service
        self.db = db
        self.actor = actor
        self.actor_id = _value(actor, "id")
        self.groups = groups
        self.options_snapshot = options_snapshot
        self.evidence_access = evidence_access

    def apply(self, body, now):
        action = body["action"]
        row = self.service._work_try_gate(
            self.db,
            self.actor,
            self.groups,
            self.service._work_run(self.db, self.actor, self.groups, body.get("run_id"), write=True),
            body,
        )
        if _is_try(row) and action in ("close_run", "cancel_run"):
            # A try has no start or finish ('처음부터' clears it) and no chat.
            _fail("try_not_supported", TRY_NOT_SUPPORTED)
        _revision(body, row["revision"])
        if action == "save_inputs":
            self._save_inputs(row, body)
        elif action in ("close_run", "cancel_run"):
            self._finish(row, body, now)
        else:
            row = self._update_job(row, body, now)
        if "path" in json.loads(row["snapshot"]) and action not in ("close_run", "cancel_run"):
            routing.refresh(self.db, row["id"])
        self.db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, row["id"]))
        self.service._work_touch_try(self.db, row["id"])
        current = self.service._work_run(self.db, self.actor, self.groups, row["id"])
        return {
            "run_id": row["id"],
            "revision": current["revision"],
            "run": views.run(self.service, self.db, self.actor, self.groups, current, self.evidence_access),
        }

    def _save_inputs(self, row, body):
        inputs = body.get("inputs", {})
        saved = json.loads(row["snapshot"])
        routing.check_idle(self.db, row["id"], saved)
        definition = saved["definition"]
        fields = {
            field["id"]: field
            for node in definition["nodes"].values()
            if node["id"] not in saved.get("trial_scope", {}).get("outside", ())
            for field in node.get("inputs", [])
            if field.get("scope", "run") == "run"
        }
        if not isinstance(inputs, dict) or (saved.get("trial_scope") and not inputs.keys() <= fields.keys()):
            _fail("invalid_inputs", "이번 입력 형식을 확인해 주세요.")
        errors = self.service._work_input_errors(
            self.db, definition, list(fields.values()), inputs, False, run_id=row["id"]
        )
        if errors:
            _fail("invalid_inputs", "\n".join(errors))
        before = json.loads(row["inputs"])
        changed = {
            key
            for key in set(before) | set(inputs)
            if key not in before or key not in inputs or before[key] != inputs[key]
        }
        self.db.execute("UPDATE work_runs SET inputs=? WHERE id=?", (_dump(inputs), row["id"]))
        for key, node in definition["nodes"].items():
            if changed.intersection(
                {field["id"] for field in routing.effective_fields(definition["nodes"], node)}
                | {(node.get("deadline") or {}).get("input")}
            ):
                for affected in {key} | self.service._work_dependent_ids(
                    definition, key, saved.get("condition_results")
                ):
                    self.db.execute(
                        "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='입력 변경 후 재확인 필요' WHERE run_id=? AND job_id=? AND (status IN ('completed','waiting_confirmation','partial','api_pending') OR (status='failed' AND ?))",
                        (row["id"], affected, "path" in saved),
                    )

    def _finish(self, row, body, now):
        action = body["action"]
        unresolved = self.db.execute(
            "SELECT 1 FROM work_external_requests WHERE run_id=? AND state IN ('requested','accepted','running','reported_complete','unknown') LIMIT 1",
            (row["id"],),
        ).fetchone()
        if unresolved:
            _fail(
                "external_request_unresolved",
                "이전 EES 요청의 접수와 효과를 먼저 확인해 주세요. 종료는 요청 취소나 복구를 대신하지 않습니다.",
            )
        jobs = list(self.db.execute("SELECT * FROM work_jobs WHERE run_id=?", (row["id"],)))
        if any(job["status"] == "running" for job in jobs):
            _fail("execution_running", "실행 결과를 확인한 뒤 종료해 주세요.")
        confirmed_partials = [job for job in jobs if self.service._work_partial_confirmed(self.db, row, job)]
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
                "closed_by": self.actor_id,
                "closed_at": now,
            }
            self.db.execute("UPDATE work_runs SET snapshot=? WHERE id=?", (_dump(snapshot), row["id"]))
        self.db.execute(
            "UPDATE work_runs SET status=?,closed_at=? WHERE id=?",
            ("completed" if action == "close_run" else "cancelled", now, row["id"]),
        )

    def _update_job(self, row, body, now):
        action = body["action"]
        job_id = body.get("job_id")
        job = self.db.execute(
            "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
        ).fetchone()
        if not job or job["status"] == "excluded":
            _fail("job_not_found", "처리할 작업을 찾지 못했습니다.")
        if action != "release_task":
            routing.check_active(json.loads(row["snapshot"]), job_id)
        if job["claim_actor"] and job["claim_actor"] != self.actor_id:
            _fail("task_claimed", "다른 담당자가 처리 중입니다.")
        node = json.loads(row["snapshot"])["definition"]["nodes"][job_id]
        assignee = node.get("assignee")
        if assignee and assignee.get("id") not in (
            {self.actor_id} if assignee.get("kind") == "user" else self.groups
        ):
            _fail("assignee_required", "배정된 담당자 또는 그룹만 처리할 수 있습니다.")
        if action == "review_job":
            reviews.record(
                self.service,
                self.db,
                self.actor,
                self.groups,
                row,
                job,
                node,
                body,
                self.options_snapshot,
                self.evidence_access,
            )
        elif action == "confirm_verdicts":
            self._confirm_verdicts(row, job, node, body)
        elif action == "save_review_draft":
            self._save_review_draft(row, job, node, body, now)
        elif action == "confirm_list":
            row = self._confirm_list(row, job, node, body)
        elif action == "release_task":
            if job["claim_actor"] != self.actor_id:
                _fail("claim_owner_required", "현재 담당자 본인만 맡은 작업을 내려놓을 수 있습니다.")
            unresolved = self.db.execute(
                "SELECT 1 FROM work_external_requests WHERE run_id=? AND job_id=? AND state IN ('requested','accepted','running','reported_complete','unknown') LIMIT 1",
                (row["id"], job_id),
            ).fetchone()
            if job["status"] == "running" or unresolved:
                _fail("execution_unresolved", "진행 중인 실행과 EES 요청 결과를 먼저 확인해 주세요.")
            self.db.execute(
                """UPDATE work_jobs SET claim_actor=NULL,revision=revision+1,
                status=CASE WHEN status='api_pending' THEN 'review_required' ELSE status END,
                reason=CASE WHEN status='api_pending' THEN '담당자 변경 후 처음부터 재조회 필요' ELSE reason END
                WHERE run_id=? AND job_id=?""",
                (row["id"], job_id),
            )
        elif action == "amend_items":
            self._amend_items(row, job, node, body, now)
        elif action == "claim_task":
            self.db.execute(
                "UPDATE work_jobs SET claim_actor=?,revision=revision+1 WHERE run_id=? AND job_id=?",
                (self.actor_id, row["id"], job_id),
            )
        else:
            self._decide(row, job, node, body)
        return row

    def _confirm_verdicts(self, row, job, node, body):
        current = self.db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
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
            for item in self.db.execute(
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
            item["item_id"] in existing and existing[item["item_id"]] != item["verdict"] for item in choices
        ):
            _fail("decision_conflict", "이미 확정한 판정입니다. 새 근거 없이 변경할 수 없습니다.")
        for choice in choices:
            if choice["item_id"] not in existing:
                reviews.decide(self.service, self.db, self.actor, row, job, node, {**body, **choice})

    def _save_review_draft(self, row, job, node, body, now):
        job_id = job["job_id"]
        current = self.db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        if (
            node.get("result_block") != "ai_review"
            or not current
            or current["id"] != body.get("attempt_id")
            or current["number"] != body.get("result_revision")
        ):
            _fail("result_revision_conflict", "편집할 현재 초안의 근거를 다시 확인해 주세요.")
        if current["actor_id"] != self.actor_id or current["id"] not in (self.evidence_access or set()):
            _fail("evidence_access_required", "본인 권한으로 생성한 초안과 현재 근거를 확인해 주세요.")
        if current["status"] not in ("succeeded", "waiting_confirmation", "partial"):
            _fail("result_unconfirmed", "편집할 초안이 아직 준비되지 않았습니다.")
        actual_snapshot = self.service._work_snapshot(self.db, row, job_id)
        saved_snapshot = json.loads(current["snapshot"])
        if (
            json.loads(current["inputs"]) != actual_snapshot["inputs"]
            or (saved_snapshot.get("deadline_source") or {}).get("value")
            != (actual_snapshot.get("deadline_source") or {}).get("value")
            or not self.service._work_sources_current(self.db, row, saved_snapshot)
        ):
            _fail(
                "stale_result",
                "입력이나 선행 근거가 바뀌었습니다. 새 근거로 초안을 다시 생성해 주세요.",
            )
        if self.db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (current["id"],)).fetchone():
            _fail(
                "decision_conflict",
                "확정한 본문은 실행 기록으로 보존됩니다. 새 근거로 다시 실행해 주세요.",
            )
        latest = self.db.execute(
            "SELECT * FROM work_review_revisions WHERE attempt_id=? ORDER BY revision DESC LIMIT 1",
            (current["id"],),
        ).fetchone()
        _revision({"expected_revision": body.get("review_revision")}, latest["revision"] if latest else 0)
        text = body.get("text")
        if not isinstance(text, str) or len(text) > 20000:
            _fail("invalid_review_draft", "검토 본문은 20,000자 이내의 글로 입력해 주세요.")
        self.db.execute(
            "INSERT INTO work_review_revisions VALUES(?,?,?,?,?,NULL)",
            (current["id"], (latest["revision"] if latest else 0) + 1, text, self.actor_id, now),
        )

    def _confirm_list(self, row, job, node, body):
        job_id = job["job_id"]
        current = self.db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        if (
            node.get("result_block") != "list_confirm"
            or not current
            or current["id"] != body.get("attempt_id")
            or current["number"] != body.get("result_revision")
        ):
            _fail("result_revision_conflict", "확정할 현재 목록의 근거를 확인해 주세요.")
        if current["actor_id"] != self.actor_id or current["id"] not in (self.evidence_access or set()):
            _fail("evidence_access_required", "본인 권한으로 조회한 목록을 확인해 주세요.")
        if self.db.execute("SELECT 1 FROM work_decisions WHERE attempt_id=?", (current["id"],)).fetchone():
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
        if empty_selection and not self.service._work_allows_empty_list(node, current):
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
            return {key: item.get(key, True if key in ("selected", "required") else None) for key in fields}

        previous_by_id = {item["id"]: item for item in previous if isinstance(item, dict) and "id" in item}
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
            # Recheck the run, permissions and revision as a normal amendment.
            # Only the outer command writes a receipt and audit entry.
            self.apply({**body, "action": "amend_items", "items": items}, _now())
            row = self.service._work_run(self.db, self.actor, self.groups, row["id"], write=True)
            job = self.db.execute(
                "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
            ).fetchone()
            current = self.db.execute(
                "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
            ).fetchone()
        for item in items:
            if item["selected"]:
                reviews.decide(
                    self.service,
                    self.db,
                    self.actor,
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
            reviews.decide(
                self.service,
                self.db,
                self.actor,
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
        return row

    def _amend_items(self, row, job, node, body, now):
        job_id = job["job_id"]
        current = self.db.execute("SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)).fetchone()
        if (
            not current
            or current["number"] != body.get("result_revision")
            or current["status"] not in ("succeeded", "partial", "waiting_confirmation")
        ):
            _fail("result_revision_conflict", "수정할 현재 목록의 근거를 확인해 주세요.")
        if current["actor_id"] != self.actor_id:
            _fail("evidence_access_required", "본인 권한으로 조회한 목록을 수정해 주세요.")
        prior_snapshot = json.loads(current["snapshot"])
        effective_snapshot = self.service._work_snapshot(self.db, row, job_id)
        if (
            json.loads(current["inputs"]) != effective_snapshot["inputs"]
            or (prior_snapshot.get("deadline_source") or {}).get("value")
            != (effective_snapshot.get("deadline_source") or {}).get("value")
            or not self.service._work_sources_current(self.db, row, prior_snapshot)
        ):
            _fail("stale_result", "입력이나 선행 근거가 바뀌었습니다. 다시 조회한 목록을 확인해 주세요.")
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
            item["id"]: item for item in original.get("items", []) if isinstance(item, dict) and "id" in item
        }
        if node.get("api_binding") and (
            {i["id"] for i in items} != set(old_items) or current["id"] not in (self.evidence_access or set())
        ):
            _fail("invalid_amendment", "현재 접근할 수 있는 API 결과에서 포함할 항목을 선택해 주세요.")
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
                allowed["source"] = {"kind": "human_added", "actor_id": self.actor_id, "created_at": now}
            amended.append(allowed)
        attempt = self.service._work_begin_attempt(
            self.db,
            self.actor,
            self.groups,
            row["id"],
            job_id,
            row["revision"],
            options_snapshot=self.options_snapshot,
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
        self.db.execute(
            "UPDATE work_attempts SET snapshot=? WHERE id=? AND status='running'",
            (_dump(attempt["snapshot"]), attempt["id"]),
        )
        result = {
            **original,
            "items": amended,
            "amendment": {
                "previous_attempt": current["id"],
                "reason": reason.strip(),
                "actor_id": self.actor_id,
                "added_ids": [item["id"] for item in items if item["id"] not in old_items],
                "removed_ids": sorted(set(old_items) - {item["id"] for item in items}),
            },
        }
        if self.evidence_access is not None:
            self.evidence_access.add(attempt["id"])
        self.service._work_finish_attempt(
            self.db,
            attempt["id"],
            "partial" if current["status"] == "partial" else "waiting_confirmation",
            result,
        )

    def _decide(self, row, job, node, body):
        action = body["action"]
        job_id = job["job_id"]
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
                    self.db.execute(
                        "SELECT * FROM work_attempts WHERE id=?", (job["current_attempt"],)
                    ).fetchone()
                    if job["current_attempt"]
                    else None
                )
                listed = (
                    [item.get("id") for item in (json.loads(current["result"]) or {}).get("items", [])]
                    if current and current["result"]
                    else []
                )
                if (
                    job["status"] == "waiting_confirmation"
                    and current
                    and listed == [item["id"] for item in check_items]
                    and json.loads(current["inputs"])
                    == self.service._work_snapshot(self.db, row, job_id)["inputs"]
                ):
                    attempt = {"id": current["id"], "number": current["number"]}
                else:
                    attempt = self.service._work_begin_attempt(
                        self.db,
                        self.actor,
                        self.groups,
                        row["id"],
                        job_id,
                        row["revision"],
                        options_snapshot=self.options_snapshot,
                    )
                    self.service._work_finish_attempt(
                        self.db,
                        attempt["id"],
                        "succeeded",
                        {
                            "human_input": attempt["inputs"],
                            "items": [
                                {"id": item["id"], "name": item["name"], "required": True} for item in check_items
                            ],
                        },
                    )
                if self.evidence_access is not None:
                    self.evidence_access.add(attempt["id"])
                job = self.db.execute(
                    "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                ).fetchone()
                body = {**body, "result_revision": attempt["number"], "verdict": "completed"}
            else:
                attempt = self.service._work_begin_attempt(
                    self.db,
                    self.actor,
                    self.groups,
                    row["id"],
                    job_id,
                    row["revision"],
                    options_snapshot=self.options_snapshot,
                )
                self.service._work_finish_attempt(
                    self.db, attempt["id"], "succeeded", {"human_input": attempt["inputs"]}
                )
                if self.evidence_access is not None:
                    self.evidence_access.add(attempt["id"])
                job = self.db.execute(
                    "SELECT * FROM work_jobs WHERE run_id=? AND job_id=?", (row["id"], job_id)
                ).fetchone()
                body = {
                    **body,
                    "result_revision": attempt["number"],
                    "item_id": "job",
                    "verdict": body.get("verdict", "completed"),
                }
        reviews.decide(self.service, self.db, self.actor, row, job, node, body)
