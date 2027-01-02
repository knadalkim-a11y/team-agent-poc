"""Read-only, versioned projections for the EES workflow map.

A job is a position in one procedure version, not its API. A configured
binding is not evidence of a call. Only an actual attempt's argument
sources can connect two attempts, within a single authorized run.
"""

import json
import sqlite3
from urllib.parse import urlsplit

from .. import training
from . import response_files, routing, views
from .api_binding import workflow_fields
from .authoring import WorkflowError, _value
from .connections import source_key
from .definition import SYSTEMS, TERMINAL
from .validation import human_check_items


def _pick(obj, *keys):
    return {key: obj[key] for key in keys}


def _operation(op):
    # No base addresses, credentials, query values, examples or group IDs.
    return {
        **_pick(op, "id", "version", "service_id", "name", "purpose", "method", "state"),
        **({"local": True} if training.local_operation(op) else {}),
        "path": urlsplit(op["url"]).path or "/",
        **({"unit": op["unit"]} if op.get("unit") else {}),
        "inputs": [_pick(item, "name", "label", "type", "in", "required") for item in op["inputs"]],
        "fields": [_pick(item, "path", "label", "type") for item in workflow_fields(op)],
        **({"file_outputs": response_files.output_fields(op)} if op.get("response_files") else {}),
    }


def _outcomes(job, following):
    """Public navigation only. Never project rule operands, files or API answers."""
    rule = job.get("route")
    if not rule:
        return [{"via": "next", "to": following}]
    if rule["mode"] == "end":
        return [{"via": "end", "to": ""}]
    choices = [{"via": "match", "rule": i, "to": item["to"]} for i, item in enumerate(rule.get("rules", []), 1)]
    for choice, item in zip(choices, rule.get("rules", []), strict=True):
        if item.get("caption", "").strip():
            choice["caption"] = item["caption"].strip()
    if rule.get("judge"):
        choices[0].update(judge=True, caption=rule["rules"][0]["caption"] or "조치 필요")
    for key in ("next", "otherwise", "empty", "fail"):
        if key in rule:
            if rule.get("judge") and key == "empty" and rule.get("emptyMode") != "jump":
                continue
            choice = {"via": key, "to": rule[key]}
            if key == "otherwise" and rule.get("judge"):
                choice.update(judge=True, caption=rule["otherCaption"] or "정상")
            choices.append(choice)
    return choices


class _Graph:
    """All lookups, including the version cache, live for one SQLite read."""

    def __init__(self, service, db, actor, groups):
        self.service = service
        self.db = db
        self.actor = actor
        self.groups = groups
        self.read = {}
        self.current = {
            op["id"]: _operation(op)
            for op in service.api_catalog._all(db)
            if service.api_catalog._allowed(op, groups)
        }
        self.pins = {}

    def _api(self, job):
        binding = job.get("api_binding")
        if not binding:
            return None
        key = (binding["operation_id"], binding["version"])
        if key not in self.pins:
            try:
                # Current ACL, immutable contract. A withdrawn API can still
                # explain an authorized historical call. This grants no use.
                operation = self.service.api_catalog.resolve(self.db, *key, groups=self.groups, evidence=True)
                self.pins[key] = _operation(operation)
            except WorkflowError:
                self.pins[key] = None
        return self.pins[key]

    def _binding(self, job, nodes, deps):
        binding = job["api_binding"]
        api = self._api(job)
        if not api:
            return {"restricted": True}
        fields = {item["path"] for item in api["fields"]}
        local = {item["id"]: item for item in job.get("inputs", [])}
        inputs = []
        for arg in api["inputs"]:
            name = arg["name"]
            source = binding["inputs"].get(name)
            if source is None:
                continue
            item = {"name": name, "kind": "unavailable"}
            if "constant" in source:
                item["kind"] = "constant"
            elif source.get("context") in ("factory_id", "system_id"):
                item["kind"] = source["context"]
            elif "shared" in source:
                item.update(kind="input", label="처음 입력한 " + source["shared"]["label"])
            elif "input" in source and source["input"] in local:
                field = local[source["input"]]
                item.update(kind="input", label=field.get("name") or field.get("label") or field["id"])
            elif "table" in source:
                field = local.get(source["table"]["input"], {})
                item.update(
                    kind="input",
                    label="엑셀·CSV · " + (field.get("name") or field.get("label") or arg.get("label") or name),
                )
            elif "files" in source or "join" in source:
                # Show only authorized provenance, never literals, filenames or file contents.
                kind = "files" if "files" in source else "join"
                outputs = "file_outputs" if kind == "files" else "outputs"
                refs = []
                for ref in source[kind]:
                    if "constant" in ref:
                        refs.append({"kind": "constant"})
                        continue
                    prior = nodes.get(ref["job_id"]) if ref["job_id"] in deps else None
                    link = next(
                        (
                            link
                            for link in (prior or {}).get("api_connections", [])
                            if link["id"] == ref["connection_id"]
                        ),
                        None,
                    )
                    if not link or ref["field"] not in link.get(outputs, []):
                        break
                    if not self._api(dict(prior, api_binding=link)):
                        break
                    refs.append(_pick(ref, "job_id", "connection_id", "field"))
                else:
                    item.update(kind=kind, **{kind: refs})
                    if kind == "join":
                        item["separator"] = source["separator"]
            elif "result" in source:
                result = source["result"]
                prior = nodes.get(result["job_id"]) if result["job_id"] in deps else None
                if "connection_id" in result:
                    if result["job_id"] == job["id"]:
                        prior = job
                    source = next(
                        (
                            link
                            for link in (prior or {}).get("api_connections", [])
                            if link["id"] == result["connection_id"]
                        ),
                        None,
                    )
                    prior = dict(prior, api_binding=source) if source else None
                    origin = self._api(prior) if prior else None
                else:
                    origin = self._api(prior) if prior and result.get("confirmed") is True else None
                if (
                    origin
                    and result["field"] in prior["api_binding"]["outputs"]
                    and any(field["path"] == result["field"] for field in origin["fields"])
                ):
                    item.update(kind="result", job_id=prior["id"], field=result["field"])
                    if "connection_id" in result:
                        item.update(connection_id=result["connection_id"], mode=result["mode"])
            inputs.append(item)
        return {
            "id": api["id"],
            "version": api["version"],
            "inputs": inputs,
            "outputs": [name for name in binding["outputs"] if name in fields],
            **({"file_outputs": binding["file_outputs"]} if binding.get("file_outputs") else {}),
            **{k: binding[k] for k in ("per", "output_labels") if k in binding},
        }

    def procedure(self, definition, conditions=None):
        nodes = definition["nodes"]
        root = next(node for node in nodes.values() if node["type"] == "p")
        stages = []
        routed = any("route" in node for node in nodes.values())
        order = [key for stage in root["children"] for key in nodes[stage]["children"]]
        following = dict(zip(order, order[1:] + [""]))
        for stage_id in root["children"]:
            stage = nodes[stage_id]
            jobs = []
            for job_id in stage["children"]:
                job = nodes[job_id]
                deps = self.service._work_prerequisite_jobs(definition, job_id, conditions)
                item = {
                    **_pick(job, "id", "name"),
                    **{k: job[k] for k in ("requested_outputs", "manual_outputs") if job.get(k)},
                    "mode": job.get("mode", "human"),
                    "instructions": _guidance(job),
                    "confirmation": _text(job.get("completion"), "rule"),
                    "confirmation_notes": _text(job, "confirmation_notes"),
                    "check_items": [entry["name"] for entry in human_check_items(job)],
                    "deps": sorted(deps),
                    "block": job.get("result_block", "human_confirm"),
                }
                if routed:
                    item["outcomes"] = _outcomes(job, following[job_id])
                if job.get("local_result"):
                    item["local_result"] = True
                if job.get("api_connections"):
                    item["connections"] = [
                        {**self._binding(dict(job, api_binding=link), nodes, deps), "connection_id": link["id"]}
                        for link in job["api_connections"]
                    ]
                    item["human_confirmation"] = job.get("human_confirmation", True)
                    item["confirmation_note_required"] = job.get("confirmation_note_required", False)
                elif job.get("api_binding"):
                    item["api"] = self._binding(job, nodes, deps)
                else:
                    item["inputs"] = [
                        field.get("name") or field.get("label") or field["id"] for field in job.get("inputs", [])
                    ]
                jobs.append(item)
            stages.append(
                {
                    **_pick(stage, "id", "name"),
                    "jobs": jobs,
                    "instructions": _guidance(stage),
                    **{k: stage[k] for k in ("group100", "loose100") if k in stage and "canvas100" in definition},
                }
            )
        return {
            "name": definition["name"],
            "description": _text(definition, "description"),
            "category": definition.get("category", "ops"),
            "mode": definition.get("mode", "on_demand"),
            "scope": definition.get("execution_scope"),
            "graph_execution": routing.graph_execution(definition),
            **({"data_flow": True} if definition.get("canvas100", {}).get("view") == "data" else {}),
            "stages": stages,
        }

    def publications(self, systems):
        rows = self.db.execute(
            "SELECT d.id,d.system_id,d.revision,v.version,v.published_at,v.definition FROM work_definitions d "
            "JOIN work_versions v ON d.id=v.workflow_id AND d.published_version=v.version "
            "ORDER BY v.published_at DESC,d.id"
        )
        return [
            {
                **_pick(row, "id", "system_id", "revision", "version", "published_at"),
                **self.procedure(json.loads(row["definition"])),
            }
            for row in rows
            if row["system_id"] in systems
        ]

    def records(self):
        # The ledger needs counts and the original name, never every result,
        # chat, setting, decision, draft, or attempt snapshot in the database.
        rows = self.db.execute(
            "SELECT r.id,r.workflow_id,r.system_id,r.factory_id,r.version,r.created_at,r.updated_at,"
            "r.status,r.closed_at,f.name AS factory_name,json_extract(r.snapshot,'$.definition.name') AS name,"
            "COALESCE(json_extract(r.snapshot,'$.local'),0) AS local,"
            "count(CASE WHEN j.status!='excluded' THEN 1 END) AS total,"
            "count(CASE WHEN j.status='completed' THEN 1 END) AS completed,"
            "count(CASE WHEN j.status='review_required' THEN 1 END) AS review,"
            "json_extract(r.snapshot,'$.path.current') AS current_job,"
            "json_extract(r.snapshot,'$.unit84') AS selection,"
            "json_extract(r.snapshot,'$.path.receipts[#-1].incomplete') AS incomplete,"
            "CASE WHEN json_extract(r.snapshot,'$.unit84.kind')='api' THEN json_extract(r.snapshot,"
            "'$.definition.nodes.' || json_quote(json_extract(r.snapshot,'$.unit84.key')) || "
            "'.api_connections[0].operation_id') END AS selected_operation,"
            "max(CASE WHEN j.status='waiting_confirmation' AND "
            "j.job_id=json_extract(r.snapshot,'$.path.current') AND "
            "j.current_attempt=json_extract(r.snapshot,'$.review_log[#-1].attempt') "
            "THEN json_extract(r.snapshot,'$.review_log[#-1].held') ELSE 0 END) AS held,"
            "EXISTS(SELECT 1 FROM json_each(r.snapshot,'$.path.receipts') e WHERE json_extract(e.value,'$.problem') IS NOT NULL AND json_extract(e.value,'$.resolved_by') IS NULL) AS unresolved,"
            "EXISTS(SELECT 1 FROM json_each(r.snapshot,'$.path.receipts') e WHERE json_extract(e.value,'$.resolved_by') IS NOT NULL) AS recovered,"
            "json_array_length(r.snapshot,'$.path.handled') AS handled,"
            "json_group_object(j.job_id,j.status) FILTER (WHERE j.job_id IS NOT NULL "
            "AND r.status NOT IN ('completed','cancelled')) AS job_states "
            "FROM work_runs r LEFT JOIN work_jobs j ON j.run_id=r.id "
            "LEFT JOIN work_factories f ON f.id=r.factory_id AND f.system_id=r.system_id "
            "WHERE r.mode!='try' GROUP BY r.id ORDER BY r.created_at DESC,r.id"
        )
        for row in rows:
            try:
                self.service._work_check_run(self.db, self.actor, self.groups, row, read=self.read)
            except WorkflowError:
                continue
            record = dict(row)
            # Only open work needs the outline markers. No job inputs or
            # results are read here, even when the definition was republished.
            states = record.pop("job_states")
            current = record.pop("current_job")
            selection = record.pop("selection")
            selected_operation = record.pop("selected_operation")
            if selection:
                unit = json.loads(selection)
                if unit.get("kind") == "api" and selected_operation not in self.current:
                    # Avoid disclosing hidden API titles in the list of runs.
                    unit["title"] = "API"
                record["unit84"] = unit
            if record.pop("held") and current:
                record["verdict"] = {"held": True, "label": "판정 보류"}
            unresolved, recovered, incomplete = (
                record.pop("unresolved"),
                record.pop("recovered"),
                record.pop("incomplete"),
            )
            if row["status"] == "completed":
                if incomplete or unresolved:
                    label = "미점검" if any(k in record["name"] for k in ("점검", "검사", "설비")) else "미확인"
                    record["outcome"] = {"state": "incomplete", "label": label}
                elif recovered:
                    record["outcome"] = {"state": "recovered", "label": "대체 확인 완료"}
                else:
                    record["outcome"] = {"state": "completed", "label": "완료"}
            elif row["status"] == "cancelled":
                record["outcome"] = {"state": "cancelled", "label": "취소"}
            if not record["handled"]:
                del record["handled"]
            if row["status"] not in TERMINAL:
                record["job_states"] = json.loads(states)
                if current is not None:
                    record["current_job"] = current
                try:
                    self.service._work_check_run(
                        self.db, self.actor, self.groups, row, write=True, read=self.read
                    )
                    record["can_write"] = True
                except WorkflowError:
                    record["can_write"] = False
            if record.pop("local"):
                record["local"] = True
            yield record

    def record(self, run_id, evidence_access):
        row = self.service._work_real_run(self.db, self.actor, self.groups, run_id, read=self.read)
        snapshot = json.loads(row["snapshot"])
        procedure = self.procedure(snapshot["definition"], snapshot.get("condition_results"))
        jobs = {job["id"]: job for stage in procedure["stages"] for job in stage["jobs"]}
        for state in self.db.execute(
            "SELECT job_id,status,current_attempt FROM work_jobs WHERE run_id=?", (run_id,)
        ):
            jobs[state["job_id"]].update(_pick(state, "status", "current_attempt"))
        attempts = views.attempts_by_id(self.service, self.db, self.actor, run_id, evidence_access)
        timeline = []
        for attempt in attempts.values():
            job = jobs[attempt["job_id"]]
            visible = not (attempt.get("evidence_access") or job.get("api", {}).get("restricted"))
            visible = visible and not any(c.get("restricted") for c in job.get("connections", []))
            refs = attempt["snapshot"].get("argument_sources", {}) if visible else {}
            links = []
            # Only calls actually dispatched can witness an inter-task transfer.
            actual = {c["id"] for c in (attempt.get("result") or {}).get("connections", []) if c["requests"]}
            for call in job.get("connections", []):
                target = call["connection_id"]
                if target not in actual:
                    continue
                origins = []
                for field in call.get("inputs", []):
                    if field.get("kind") in ("files", "join"):
                        origins.extend(
                            (dict(ref, name=field["name"]), i)
                            for i, ref in enumerate(field[field["kind"]])
                            if "job_id" in ref
                        )
                    elif field.get("kind") == "result":
                        origins.append((field, None))
                for field, index in origins:
                    if field["job_id"] == job["id"]:
                        continue
                    ref = refs.get(source_key(target, field["name"], index), {})
                    source = attempts.get(ref.get("attempt_id"))
                    if (
                        source
                        and not source.get("evidence_access")
                        and source["job_id"] == ref.get("job_id") == field["job_id"]
                        and ref.get("connection_id") == field["connection_id"]
                        and ref.get("field") == field["field"]
                    ):
                        links.append(
                            {
                                **_pick(field, "name", "job_id", "field", "connection_id"),
                                "target_id": target,
                                "attempt_id": source["id"],
                                "number": source["number"],
                            }
                        )

            for field in job.get("api", {}).get("inputs", []):
                if field["kind"] != "result":
                    continue
                ref = refs.get(field["name"], {})
                source = attempts.get(ref.get("attempt_id"))
                if (
                    source
                    and not source.get("evidence_access")
                    and source["job_id"] == ref.get("job_id") == field["job_id"]
                ):
                    links.append(
                        {
                            **_pick(field, "name", "job_id", "field"),
                            "attempt_id": source["id"],
                            "number": source["number"],
                        }
                    )
            timeline.append(
                {
                    **_pick(attempt, "id", "job_id", "status", "number", "created_at", "finished_at"),
                    "restricted": not visible,
                    "sources": links,
                }
            )
        return {
            **_pick(row, "id", "workflow_id", "system_id", "factory_id", "version", "status"),
            **procedure,
            "attempts": sorted(timeline, key=lambda item: (item["created_at"], item["number"])),
        }

    def project(self, capabilities, run_id, evidence_access):
        systems = [
            system
            for system in (*SYSTEMS, "COMMON")
            if self.service._work_system_visible(self.db, self.actor, self.groups, system, read=self.read)
        ]
        managed = []
        for system in systems:
            try:
                self.service._work_authorize_scope(
                    self.db, self.actor, self.groups, system, "", "manager", read=self.read
                )
                managed.append(system)
            except WorkflowError:
                pass
        visible = {op["service_id"] for op in self.current.values()}
        services = [
            dict(row)
            for row in self.db.execute("SELECT id,name FROM work_api_services ORDER BY name,id")
            if row["id"] in visible
        ]
        workflows = self.publications(systems)
        # Legacy bookmarks resolve only against publications visible to this user.
        aliases = {v: k for k, v in getattr(self.service, "starters", {}).items()}
        for workflow in workflows:
            if workflow["id"] in aliases:
                workflow["alias"] = aliases[workflow["id"]]
        record = self.record(run_id, evidence_access) if run_id else None
        return {
            "ok": True,
            "actor_id": capabilities["actor_id"],
            "name": _value(self.actor, "name", ""),
            "is_admin": capabilities["is_admin"],
            "systems": systems,
            "managed_systems": managed,
            "workflows": workflows,
            "runs": list(self.records()),
            "record": record,
            "services": services,
            "apis": list(self.current.values()),
            "versions": [
                op
                for op in self.pins.values()
                if op and self.current.get(op["id"], {}).get("version") != op["version"]
            ],
        }


def _text(obj, key):
    return obj[key] if isinstance(obj, dict) and isinstance(obj.get(key), str) else ""


def _guidance(node):
    # Match jobGuidance in the existing editor, including older published snapshots.
    instructions = _text(node, "instructions").strip()
    description = _text(node, "description").strip()
    if not instructions:
        return description
    if not description or instructions == description:
        return instructions
    return instructions + "\n\n" + description


async def workspace_graph(service, user, run_id=""):
    try:
        actor, caps, groups = await service._work_actor(user)
        access = set()
        if run_id:
            # Exclude private trial windows before any evidence/source lookups.
            with service._db() as db:
                service._work_real_run(db, actor, groups, run_id)
            access = await service._work_evidence_access(actor, groups, run_id)
            current, current_caps, current_groups = await service._work_actor(actor)
            if caps != current_caps or groups != current_groups:
                access = set()
            actor, caps, groups = current, current_caps, current_groups
        with service._db() as db:
            return _Graph(service, db, actor, groups).project(caps, run_id, access)
    except WorkflowError as error:
        return {"ok": False, "error": {"code": error.code, "message": error.message}}
    except (sqlite3.Error, ValueError, TypeError, KeyError, StopIteration):
        return {
            "ok": False,
            "error": {
                "code": "workspace_unavailable",
                "message": "업무 지도를 불러오지 못했습니다. 기존 자료는 그대로입니다.",
            },
        }
