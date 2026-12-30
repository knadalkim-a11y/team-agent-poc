"""Workflow authoring, publication, access and settings in the caller's transaction."""

import json
from copy import deepcopy
from uuid import uuid4

from . import routing, views
from .api_binding import binding_errors
from .authoring import _fail, _hash, _revision, _value
from .definition import ROLES, SYSTEMS, _draft_hash, _dump, _id, _result_bindings
from .validation import definition_check, settings_errors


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
    if canvas := definition.get("canvas100"):
        canvas["entry"] = mapping.get(canvas["entry"], canvas["entry"])
        canvas["xy"] = {mapping[key]: point for key, point in canvas["xy"].items()}
    # asset IDs, input IDs, literal arguments and connector evidence
    # stay unchanged even when their string equals an old node ID.
    for node in definition["nodes"].values():
        routing.remap(node, mapping)
        if "group100" in node:
            node["group100"] = mapping.get(node["group100"], node["group100"])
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
            if backup := result.get("fallback98"):
                backup["job"] = mapping.get(backup["job"], backup["job"])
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


def save_factory(db, capabilities, body):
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


def save_access(db, capabilities, body, groups_directory):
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


def _check_api_changes(definition, previous=None):
    """Only a saved job can retain a chain. Never infer this from a client flag or a published version."""
    before = previous["nodes"] if previous else {}
    for key, job in definition["nodes"].items():
        if job["type"] != "j":
            if "api_connections" in job or "api_binding" in job:
                _fail("invalid_definition", "API는 작업에만 연결할 수 있습니다.")
            continue
        links = job.get("api_connections", [])
        # Structural validation already rejects mixing these with a single api_binding.
        if len(links) <= 1:
            continue
        prior = before.get(key, {})
        allowed = (
            {(link["id"], link["operation_id"]) for link in prior.get("api_connections", [])}
            if prior.get("type") == "j"
            else set()
        )
        # Versions may advance. binding_errors still checks the new contract and access.
        if any((link["id"], link["operation_id"]) not in allowed for link in links):
            _fail(
                "invalid_definition",
                f"{job['name']} · 한 작업에는 API를 하나만 연결할 수 있습니다. 다른 API는 새 작업에 연결하세요.",
            )


def create_or_copy(service, db, actor, groups, body, now, *, legacy_starter=False):
    action = body["action"]
    actor_id = _value(actor, "id")
    system = body.get("system_id")
    source = None
    if action == "copy_workflow":
        source = service._work_definition(db, actor, groups, body.get("workflow_id"), True)
        _revision(body, source["revision"])
        system = source["system_id"]
    else:
        _revision(body, 0)
    service._work_authorize_scope(db, actor, groups, system, "", "manager")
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
        if not legacy_starter:
            _check_api_changes(definition)
        errors.extend(binding_errors(service, db, groups, definition, for_new=True))
    if errors:
        _fail("invalid_definition", "\n".join(errors))
    db.execute(
        "INSERT INTO work_definitions VALUES(?,?,?,1,NULL,NULL,?,?)",
        (key, system, _dump(definition), actor_id, now),
    )
    return {
        "workflow_id": key,
        "revision": 1,
        "workflow": views.workflow(
            service, db, actor, groups, service._work_definition(db, actor, groups, key, True)
        ),
    }


def _delete(service, db, body, row, actor_id, now):
    # Check the exact publication (including an explicitly unpublished draft)
    # and its revision in the same write transaction as starts and saves.
    version = body.get("version")
    if (
        "version" not in body
        or (version is not None and type(version) is not int)
        or version != row["published_version"]
    ):
        _fail("publication_changed", "게시 상태가 바뀌었습니다. 절차를 다시 확인해 주세요.")
    key = row["id"]
    if db.execute(
        "SELECT 1 FROM work_runs WHERE workflow_id=? AND mode<>'try' AND status NOT IN ('completed','cancelled') LIMIT 1",
        (key,),
    ).fetchone() or any(
        service._work_try_busy(db, trial["id"])
        for trial in db.execute("SELECT id FROM work_runs WHERE workflow_id=? AND mode='try'", (key,))
    ):
        _fail("workflow_running_conflict", "진행 중인 절차입니다. 실행을 마치거나 중단한 뒤 삭제하세요.")
    if db.execute(
        "SELECT 1 FROM work_schedules WHERE workflow_id=? AND enabled=1 "
        "UNION ALL SELECT 1 FROM work_schedule_slots WHERE workflow_id=? AND status IN ('queued','running','waiting') LIMIT 1",
        (key, key),
    ).fetchone():
        _fail(
            "workflow_schedule_conflict",
            "예약된 실행이 있습니다. 예약을 해제하고 대기 중인 실행을 마친 뒤 삭제하세요.",
        )
    db.execute(
        "INSERT INTO work_deleted_workflows(workflow_id,deleted_at,deleted_by) VALUES(?,?,?)",
        (key, now, actor_id),
    )
    db.execute(
        "UPDATE work_definitions SET published_version=NULL,revision=revision+1,validation=NULL,updated_at=? WHERE id=?",
        (now, key),
    )
    return {"workflow_id": key, "revision": row["revision"] + 1}


def update(service, db, actor, groups, body, now, publication_errors, publication_resources):
    action = body["action"]
    actor_id = _value(actor, "id")
    row = service._work_definition(db, actor, groups, body.get("workflow_id"), action != "save_settings")
    if action == "save_settings":
        return _save_settings(service, db, actor, groups, body, row, json.loads(row["draft"]), now)
    _revision(body, row["revision"])
    if action == "delete_workflow":
        return _delete(service, db, body, row, actor_id, now)
    definition = json.loads(row["draft"])
    if action == "save_draft":
        previous = definition
        definition = body.get("definition")
        errors, _ = definition_check(definition, False)
        if not errors:
            _check_api_changes(definition, previous)
            errors.extend(binding_errors(service, db, groups, definition, previous=previous, for_new=True))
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
    api_errors = binding_errors(service, db, groups, definition) if not errors else []
    if api_errors and action != "validate_workflow":
        _fail("api_binding_invalid", "\n".join(api_errors))
    errors.extend(api_errors)
    # Strict and advisory here: it names settings this draft would leave unused.
    errors.extend(
        settings_errors(
            definition,
            db.execute("SELECT factory_id,values_json FROM work_settings WHERE workflow_id=?", (row["id"],)),
        )
    )
    errors.extend(publication_errors)
    if hasattr(service, "operations") and hasattr(service.operations, "validate_publication"):
        errors.extend(service.operations.validate_publication(db, definition, actor, groups))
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


def _save_settings(service, db, actor, groups, body, row, definition, now):
    actor_id = _value(actor, "id")
    factory = body.get("factory_id", "")
    service._work_authorize_scope(db, actor, groups, row["system_id"], factory, "manager")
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
            if field.get("scope", "run") == "workflow" or (factory and field.get("scope") == "factory")
        }

    version = db.execute(
        "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?",
        (row["id"], row["published_version"]),
    ).fetchone()
    published = json.loads(version["definition"]) if version else None
    published_fields = settable(published) if published else {}
    errors = (
        service._work_input_errors(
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
        service._work_input_errors(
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
        snapshot = service._work_snapshot(db, run, job_id)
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
                service._work_dependent_ids(saved["definition"], job_id, saved.get("condition_results"))
            )
        for job_id in affected:
            db.execute(
                "UPDATE work_jobs SET status='review_required',revision=revision+1,reason='업무 설정 변경 후 재확인 필요' WHERE run_id=? AND job_id=? AND (status IN ('completed','waiting_confirmation','api_pending') OR (status='failed' AND ?))",
                (run["id"], job_id, "path" in saved),
            )
        if affected:
            if "path" in saved:
                routing.refresh(db, run["id"])
            db.execute("UPDATE work_runs SET revision=revision+1,updated_at=? WHERE id=?", (now, run["id"]))
    return {
        "workflow_id": row["id"],
        "revision": revision + 1,
        "settings": {"factory_id": factory, "values": values, "revision": revision + 1},
    }
