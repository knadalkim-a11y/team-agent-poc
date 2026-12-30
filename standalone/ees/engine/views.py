"""Read-only projections shared by the workspace, graph, commands and trial responses.

Use the caller's current database snapshot, actor and evidence access. A read
cache is local to one snapshot and must never be stored across requests.
"""

import json
from copy import deepcopy

from .. import training
from . import reviews, routing
from .authoring import WorkflowError, _value
from .definition import SYSTEMS, TERMINAL, _closed, _draft_hash, _dump, _is_try, tool_connection_required
from .validation import input_errors


def attempts_by_id(service, db, actor, run_id, evidence_access):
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
        private = item["snapshot"]["job"].get("mode") != "human" or service._work_evidence_references(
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


def _inputs(service, db, row, definition, jobs, by_attempt, *, read):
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
                live = service._work_run_inputs(db, row, read=read)
            inputs[key] = service._work_effective_inputs(definition["nodes"][key], *live, definition["nodes"])
    return inputs


def run(service, db, actor, groups, row, evidence_access=None, *, read=None):
    value = dict(row)
    value["can_write"], value["permission_reason"] = True, ""
    try:
        if read is None:
            service._work_run(db, actor, groups, row["id"], write=True)
        else:
            service._work_check_run(db, actor, groups, row, write=True, read=read)
    except WorkflowError as error:
        value["can_write"], value["permission_reason"] = False, error.code
    roles = {}
    for role in ("requester", "reviewer", "manager"):
        try:
            service._work_authorize_scope(db, actor, groups, row["system_id"], row["factory_id"], role, read=read)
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
            service.api_catalog.resolve(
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
        item["job_id"]: dict(item) for item in db.execute("SELECT * FROM work_jobs WHERE run_id=?", (row["id"],))
    }
    by_attempt = attempts_by_id(service, db, actor, row["id"], evidence_access)
    attempts = list(by_attempt.values())
    for receipt in value.get("path", {}).get("receipts", []):
        if by_attempt.get(receipt["attempt_id"], {}).get("evidence_access"):
            receipt.pop("rule", None)
            receipt.pop("matched_rows", None)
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
    inputs = _inputs(service, db, row, definition, jobs, by_attempt, read=read)
    sources = {}
    if attempts and not closed:
        for key, job in jobs.items():
            ids = sorted(
                item["id"] for item in decisions.get(key, ()) if item["attempt_id"] == job["current_attempt"]
            )
            sources[key] = service._work_source_record(job, inputs[key], ids)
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
                != service._work_collect_sources(
                    definition, prior["job"]["id"], sources.get, snapshot.get("condition_results")
                )
            )
        )
        job["decisions"] = decisions.get(job["job_id"], [])
        job["partial_confirmed"] = service._work_partial_confirmed(db, row, job)
        job["partial_prerequisites"] = prior.get("partial_prerequisites")

    # A prerequisite may come after its consumer in display order. Preserve
    # any attempt's frozen list (even an empty one) before deriving live data.
    confirmed = {key: job["current_attempt"] for key, job in jobs.items() if job["partial_confirmed"]}
    for job in jobs.values():
        if job["partial_prerequisites"] is None:
            job["partial_prerequisites"] = (
                service._work_partial_sources(
                    definition, job["job_id"], confirmed.get, snapshot.get("condition_results")
                )
                if confirmed
                else []
            )
        current_decisions = [item for item in job["decisions"] if item["attempt_id"] == job["current_attempt"]]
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


def workflow(service, db, actor, groups, row, *, read=None):
    value = {
        key: row[key] for key in ("id", "system_id", "revision", "published_version", "created_by", "updated_at")
    }
    try:
        service._work_authorize_scope(db, actor, groups, row["system_id"], "", "manager", read=read)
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
        value.update(draft_state(db, row, value["draft"], value["published"]))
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
            service._work_authorize_scope(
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


def draft_saved_at(db, row):
    # The audit holds one row per successful command, so its newest content
    # write is the draft's save time; updated_at also moves on publication.
    saved = db.execute(
        "SELECT MAX(created_at) FROM work_audit WHERE target=? AND action IN ('save_draft','create_workflow','copy_workflow')",
        (row["id"],),
    ).fetchone()[0]
    return saved or row["updated_at"]


def draft_state(db, row, draft, published):
    """Draft content identity for managers. Publishing and unpublishing bump the
    revision without changing content, so tries compare draft_hash instead."""
    draft_hash = _draft_hash(draft)
    return {
        "draft_hash": draft_hash,
        "draft_saved_at": draft_saved_at(db, row),
        "unpublished_changes": published is not None and _draft_hash(published) != draft_hash,
    }


def scopes(service, db, actor, groups, system_id, *, read):
    systems, factories = [], []
    # The scope picker may show denied names, not their settings,
    # grants or work data. Keep these display-only options separate
    # from the authorized collections consumed by other screens.
    scope_options = {"systems": [], "factories": []}
    for system in (*SYSTEMS, "COMMON"):
        # Switching system clears the current factory. Offer every
        # system the actor can enter in that target context; work
        # data below still uses the requested system/factory ACL.
        allowed, role = service._work_system_visible(db, actor, groups, system, read=read), ""
        if allowed:
            systems.append(system)
            role = "participant"
            try:
                service._work_authorize_scope(db, actor, groups, system, "", "manager", read=read)
                role = "owner"
            except WorkflowError:
                pass
        scope_options["systems"].append({"id": system, "name": system, "role": role, "allowed": allowed})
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
            service._work_authorize_scope(db, actor, groups, row["system_id"], row["id"], "viewer", read=read)
            allowed, role = True, "participant"
        except WorkflowError:
            pass
        # A manager for one factory is not a system-wide manager.
        if allowed:
            try:
                service._work_authorize_scope(
                    db, actor, groups, row["system_id"], row["id"], "manager", read=read
                )
                role = "owner"
            except WorkflowError:
                pass
        scope_options["factories"].append(
            {key: row[key] for key in ("id", "name", "system_id")} | {"role": role, "allowed": allowed}
        )
        if not allowed:
            continue
        item = dict(row)
        item["attributes"] = json.loads(item["attributes"])
        item["role"] = role
        factories.append(item)
    return systems, factories, scope_options


def list_workflows(service, db, actor, groups, system_id, factory_id, *, read):
    workflows = []
    for row in db.execute(
        "SELECT * FROM work_definitions WHERE id NOT IN (SELECT workflow_id FROM work_deleted_workflows) "
        "ORDER BY updated_at DESC,id"
    ):
        if system_id and row["system_id"] != system_id:
            continue
        try:
            if factory_id:
                service._work_authorize_scope(
                    db, actor, groups, row["system_id"], factory_id, "viewer", read=read
                )
            elif not service._work_system_visible(db, actor, groups, row["system_id"], read=read):
                continue
            item = workflow(service, db, actor, groups, row, read=read)
            if item["can_manage"] or item["published_version"] is not None:
                workflows.append(item)
        except WorkflowError:
            continue
    return workflows


def list_runs(service, db, actor, groups, workflow_id, system_id, factory_id, evidence_access, *, read):
    runs, workflow_active_runs = [], []
    # A try is not real work: never a record, ongoing work or last result.
    for row in db.execute("SELECT * FROM work_runs WHERE mode<>'try' ORDER BY created_at DESC,id"):
        if workflow_id and row["workflow_id"] == workflow_id and row["status"] not in TERMINAL:
            try:
                service._work_check_run(db, actor, groups, row, read=read)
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
            service._work_check_run(db, actor, groups, row, read=read)
        except WorkflowError:
            continue
        runs.append(run(service, db, actor, groups, row, evidence_access, read=read))
    return runs, workflow_active_runs
