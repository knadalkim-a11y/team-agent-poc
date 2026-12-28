"""Install the first catalog as normal, versioned API contracts and published procedures.

This runs once under the same transaction as its receipt. Names, permissions and
catalog counts are never used as the installation flag. Startup does not restore
items that an owner has since changed or unpublished.
"""

from __future__ import annotations

import json

from . import training, workbooks
from .engine.api_catalog import normalize
from .engine.authoring import WorkflowError, _hash, _now
from .engine.definition import _dump, _public
from .storage import SetupError

# A non-login author for the fixed installation data. No account or grant is created.
AUTHOR = "EES Workflow"
PACK = "workflows-v1"
INSPECTION_PACK = "inspection-v1"
SHIFT_PACK = "shift-v1"
WORKBOOK_PACK = "workbooks-v1"


def _available(name, names):
    candidate, suffix = name, 2
    while candidate.casefold() in names:
        candidate = f"{name} ({suffix})"
        suffix += 1
    names.add(candidate.casefold())
    return candidate


def _api(provider, name):
    args = {key: value for key, (_, value) in provider.args.items()}
    spec = normalize(
        {
            "name": name,
            "purpose": provider.purpose,
            "method": "GET",
            "url": provider.path,
            "source_path": provider.path,
            "inputs": [
                {
                    "name": key,
                    "label": label,
                    "in": "path" if "{" + key + "}" in provider.path else "query",
                    "required": True,
                }
                for key, (label, _) in provider.args.items()
            ],
            "result_path": provider.result_path,
            "fields": [
                {"path": path, "label": label, "type": kind} for path, (label, kind) in provider.fields.items()
            ],
            "example": provider.read(**args),
        },
        provider.service_id,
    )
    return dict(spec, source_path=provider.path)


def _link(key, inputs=None, filters=(), match="all", outputs=None):
    return {
        "id": key,
        "operation_id": training.api_id(key),
        "version": 1,
        "inputs": inputs or {},
        "outputs": outputs or list(training.PROVIDERS[key].fields),
        "filters": list(filters),
        "match": match,
    }


def _each(source, field):
    return {"result": {"job_id": "find", "connection_id": source, "field": field, "mode": "each"}}


def _choice(link, key):
    return {
        "id": key,
        "name": training.PROVIDERS[link].args[key][0],
        "type": "single",
        "scope": "run",
        "required": True,
        "options": training.OPTIONS[key],
        "source": {"api_operation_id": training.api_id(link), "api_connection_id": link},
    }


def _procedure(name, system, description, first, last, note, criterion, *, incident=False):
    nodes = {}

    def add(key, title, kind, parent, children, **fields):
        nodes[key] = dict(id=key, name=title, type=kind, parent=parent, children=children, deps=[], **fields)

    add("root", name, "p", None, ["select", "review"])
    for stage, job, block in (("select", "find", first), ("review", "check", last)):
        title, task, instructions, links, inputs = block
        add(stage, title, "t", "root", [job])
        add(
            job,
            task,
            "j",
            stage,
            [],
            mode="tool" if links else "human",
            result_block="human_confirm",
            instructions=instructions,
            inputs=inputs,
            human_confirmation=job == "check",
        )
        if links:
            nodes[job]["api_connections"] = links
    nodes["check"].update(deps=["find"], confirmation_notes=note, completion={"rule": criterion})
    if nodes["check"].get("api_connections"):
        nodes["check"]["connection_deps"] = ["find"]
    return dict(
        name=name,
        system_id=system,
        category="incident" if incident else "ops",
        description=description,
        execution_scope="system",
        job_order="sequential",
        nodes=nodes,
    )


def _procedures():
    yield (
        "rooms",
        _procedure(
            "빈 회의실 찾기",
            "COMMON",
            "참석 인원과 시작 시각에 맞는 회의실을 골라 안내할 장소를 정합니다.",
            (
                "인원 확인",
                "인원에 맞는 회의실 선별",
                "참석 인원을 선택해 좌석이 충분한 회의실을 찾습니다.",
                [
                    _link(
                        "rooms",
                        {"people": {"input": "people"}},
                        [{"field": "rooms[].fits", "op": "eq", "value": True}],
                    )
                ],
                [_choice("rooms", "people")],
            ),
            (
                "예약 현황 확인",
                "회의실별 사용 가능 여부 조회",
                "시작 시각부터 한 시간 동안 비어 있는 곳만 남깁니다.",
                [
                    _link(
                        "availability",
                        {"room_id": _each("rooms", "rooms[].roomId"), "hour": {"input": "hour"}},
                        [{"field": "available", "op": "eq", "value": True}],
                    )
                ],
                [_choice("availability", "hour")],
            ),
            "사용할 회의실을 확인하고 메모에 남기세요. 빈 방이 없으면 시간을 바꿔 다시 조회하세요. 예약이나 발송은 하지 않습니다.",
            "선택한 회의실 또는 다른 시각으로 변경할 필요가 있는지 기록합니다.",
        ),
    )
    yield (
        "equipment",
        _procedure(
            "설비 일상 점검",
            "EMS",
            "가동 설비의 전산 점검 기록을 현장 점검표와 대조합니다.",
            (
                "점검 대상 선정",
                "가동 설비 선별",
                "생산 라인을 고르면 가동 중인 설비만 다음 작업에 전달합니다.",
                [
                    _link(
                        "equipment",
                        {"line": {"input": "line"}},
                        [{"field": "items[].status", "op": "eq", "value": "가동"}],
                    )
                ],
                [_choice("equipment", "line")],
            ),
            (
                "점검 기록 대조",
                "설비별 미등록 기록 확인",
                "전산 기록이 없는 설비만 골라 현장 점검 시각을 확인합니다.",
                [
                    _link(
                        "checks",
                        {"eq_id": _each("equipment", "items[].eqId"), "shift": {"input": "shift"}},
                        [{"field": "recorded", "op": "eq", "value": False}],
                        outputs=["eqId", "recorded", "onsite"],
                    )
                ],
                [_choice("checks", "shift")],
            ),
            "현장 점검 시각이 있으면 전산 등록을, 둘 다 없으면 실제 점검 여부를 확인하세요. 미등록 건이 없으면 확인을 마치세요.",
            "현장 점검표와 전산 기록을 대조하고 추가 확인이 필요한 설비를 구분합니다.",
        ),
    )
    yield (
        "alarms",
        _procedure(
            "설비 알람 대응",
            "EMS",
            "높은 등급의 알람을 선별하고 설비마다 필요한 조치와 담당 조직을 확인합니다.",
            (
                "알람 분석",
                "등급 3 이상 알람과 조치 지침 조회",
                "설비 ID와 알람 코드를 같은 행에서 함께 전달합니다.",
                [
                    _link("alarms", filters=[{"field": training.ALARM + ".level", "op": "gte", "value": 3}]),
                    _link(
                        "guide",
                        {
                            "eq_id": _each("alarms", "result.equipment[].eqId"),
                            "code": _each("alarms", training.ALARM + ".code"),
                        },
                    ),
                ],
                [],
            ),
            (
                "조치 검토",
                "설비별 조치와 담당 조직 확인",
                "같은 알람 코드라도 설비에 따라 조치가 다릅니다. 앞 작업에서 찾은 지침을 대조하세요.",
                [],
                [],
            ),
            "설비별 조치와 담당 조직을 메모에 남기세요. 별도 조치 요청은 전송하지 않습니다.",
            "등급 3 이상인 알람별로 설비와 조치 지침이 일치하는지 확인합니다.",
            incident=True,
        ),
    )
    lot = training.LOT
    yield (
        "lots",
        _procedure(
            "LOT 온도 검증",
            "APC",
            "LOT별 허용 범위에서 벗어난 온도를 찾아 재측정과 검토 대상을 구분합니다.",
            (
                "온도 검증",
                "허용 범위를 벗어난 LOT 선별",
                "하한 미만이거나 상한을 초과한 LOT를 찾습니다. 경계값은 정상입니다.",
                [
                    _link(
                        "lots",
                        filters=[
                            {"field": lot + ".temp", "op": op, "other": lot + ".limits." + bound}
                            for op, bound in (("lt", "min"), ("gt", "max"))
                        ],
                        match="any",
                    )
                ],
                [],
            ),
            (
                "후속 조치",
                "LOT별 온도 편차와 조치 확인",
                "이탈한 LOT별로 온도 편차와 활성 상태에 따른 조치 계획을 조회합니다.",
                [_link("review", {"lot_id": _each("lots", lot + ".lotId")})],
                [],
            ),
            "재측정 대상과 검토 대기 대상을 구분하세요. 실제 재측정 요청은 보내지 않습니다.",
            "허용 범위를 벗어난 모든 LOT에 후속 조치가 지정되었는지 확인합니다.",
        ),
    )


def _inspection():
    """A real sequential GSOP with three exclusive paths and one shared final job."""
    name = "설비 이상 점검"
    nodes = {}

    def add(key, title, kind, parent=None, **props):
        nodes[key] = dict(id=key, name=title, type=kind, parent=parent, children=[], deps=[], **props)
        if parent:
            nodes[parent]["children"].append(key)

    def task(key, title, stage, instructions, **props):
        manual = "api_connections" not in props
        add(
            key,
            title,
            "j",
            stage,
            instructions=instructions,
            mode="human" if manual else "tool",
            human_confirmation=manual,
            result_block="human_confirm",
            **props,
        )

    def result(job, connection, field):
        return {"result": {"job_id": job, "connection_id": connection, "field": field, "mode": "one"}}

    add("root", name, "p")
    add("initial", "가동 상태 확인", "t", "root")
    task(
        "lookup",
        "설비 상태 조회",
        "initial",
        "설비의 가동 상태와 진동값을 확인합니다.",
        inputs=[
            {
                "id": "device",
                "name": "설비 ID",
                "type": "text",
                "scope": "run",
                "required": True,
                "quick99": True,
                "source": {"api_operation_id": training.api_id("state"), "api_connection_id": "state"},
            }
        ],
        api_connections=[_link("state", {"device": {"input": "device"}})],
        route={
            "mode": "branch",
            "connection_id": "state",
            "rules": [{"field": "state", "op": "eq", "value": "이상", "match": "any", "to": "collect"}],
            "otherwise": "normal",
            "empty": "review",
            "fail": "review",
        },
    )
    add("response", "상태별 대응", "t", "root")
    task(
        "collect",
        "알람 원인과 조치 방법 조회",
        "response",
        "발생한 알람 코드로 표준 조치 방법을 찾습니다.",
        api_connections=[
            _link("alarm", {"eq_id": result("lookup", "state", "eqId")}),
            _link("action", {"code": result("collect", "alarm", "code")}),
        ],
        route={"mode": "next", "next": "record", "connection_id": "action", "empty": "", "fail": ""},
    )
    nodes["collect"].update(deps=["lookup"], connection_deps=["lookup"])
    task(
        "normal",
        "정상 가동 확인",
        "response",
        "설비가 정상 상태인지 확인합니다.",
        route={"mode": "next", "next": "record"},
    )
    task(
        "review",
        "현장 담당자 확인",
        "response",
        "설비 상태를 직접 확인합니다.",
        route={"mode": "next", "next": "record"},
    )
    add("finish", "점검 마감", "t", "root")
    task(
        "record",
        "점검 결과 기록",
        "finish",
        "점검 결과와 후속 조치 내용을 남기세요.",
        confirmation_note_required=True,
    )
    return dict(
        name=name,
        system_id="EMS",
        category="incident",
        execution_scope="system",
        job_order="sequential",
        description="설비 상태에 따라 알람 원인 조회, 정상 가동 확인, 현장 확인 중 한 경로를 거쳐 점검 결과를 기록합니다.",
        nodes=nodes,
    )


def _shift():
    """The approved handoff, using the original three pinned, read-only local APIs."""
    definition = _inspection()
    nodes = definition["nodes"]
    del nodes["normal"]
    name = "교대 전 설비 점검"
    definition.update(
        name=name,
        category="ops",
        description="상태를 확인하고 이상이 있으면 알람을 조회합니다. 조회가 어렵다면 현장에서 확인한 뒤 결과를 한 번 인계합니다.",
    )
    nodes["root"]["name"] = name
    nodes["initial"]["name"] = "상태 확인"
    nodes["response"]["children"] = ["review", "collect"]
    nodes["finish"]["name"] = "결과 인계"
    nodes["lookup"].update(
        name="설비 상태 확인",
        instructions="설비 ID로 가동 상태를 조회하세요. 결과가 없거나 실패하면 현장에서 확인합니다.",
        inputs=[{"id": "eq", "label": "설비 ID", "type": "text", "required": True, "example": "EQ-0007"}],
        api_connections=[_link("state", {"device": {"input": "eq"}})],
        completion={"rule": "가동 상태에 따라 다음 작업을 결정함"},
    )
    lookup = nodes["lookup"]["route"]
    lookup["rules"].append({"field": "state", "op": "eq", "value": "정상", "match": "any", "to": "record"})
    lookup["otherwise"] = "review"
    target = {"job_id": "lookup", "input": "eq"}
    nodes["review"].update(
        name="현장 확인",
        context_input=target,
        instructions="명판의 설비 ID와 경광등을 직접 확인하세요. 확인할 수 없다면 사유를 남기세요.",
        result_block="checklist",
        confirmation_items=[
            {"id": "plate", "name": "설비 명판과 점검 대상이 일치함"},
            {"id": "lamp", "name": "경광등과 가동 상태를 직접 확인함"},
        ],
        route={
            "mode": "branch",
            "judge": True,
            "rules": [
                {
                    "field": "@verdict",
                    "op": "eq",
                    "value": "action_required",
                    "match": "any",
                    "caption": "이상",
                    "to": "collect",
                }
            ],
            "otherwise": "record",
            "otherCaption": "정상",
        },
        completion={"rule": "현장에서 두 항목을 확인하고 상태를 판정함"},
    )
    collect = nodes["collect"]
    collect.update(
        name="알람 원인 확인",
        instructions="같은 설비의 알람과 조치 방법을 확인하세요.",
        deps=[],
        completion={"rule": "알람과 조치 방법을 확인함"},
    )
    del collect["connection_deps"]
    alarm, guide = collect["api_connections"]
    alarm["inputs"]["eq_id"] = {
        "input": "eq",
        "shared": {"job_id": "lookup", "connection_id": "state", "name": "device", "label": "설비 ID"},
    }
    guide["id"] = collect["route"]["connection_id"] = "guide"
    nodes["record"].update(
        name="교대자에게 결과 인계",
        context_input=dict(target),
        result_block="checklist",
        instructions="설비 상태와 확인한 내용, 남은 조치를 교대자에게 전달하세요.",
        completion={"rule": "점검 결과와 다음 조치를 인계 메모에 기록함"},
        confirmation_items=[{"id": "told", "name": "다음 교대자에게 점검 결과를 전달함"}],
        review_source={
            "job_id": "collect",
            "connection_id": "guide",
            "field": "step",
            "label": "조치 방법",
            "whenMissing": "skip",
        },
    )
    return definition


def _register(work, db, pack, providers, procedures):
    actor = {"id": AUTHOR, "role": "admin"}
    (service_id,) = {provider.service_id for provider in providers.values()}
    names = {row[0].casefold() for row in db.execute("SELECT name FROM work_api_services")}
    service_name = _available(training.SERVICES[service_id], names)
    db.execute("INSERT INTO work_api_services VALUES (?,?,1)", (service_id, service_name))
    current = work.api_catalog._all(db)
    names = {api["name"].casefold() for api in current}
    reserved = {training.api_id(key) for key in providers}
    if any(api["id"] in reserved for api in current):
        raise SetupError("기본 API 식별자가 이미 사용 중입니다. 기존 등록 내용을 확인해 주세요.")
    for key, provider in providers.items():
        spec = _api(provider, _available(provider.name, names))
        work.api_catalog._persist(db, actor, None, spec, new_id=training.api_id(key))

    return _publish(work, db, pack, procedures)


def _publish(work, db, pack, procedures):
    actor = {"id": AUTHOR, "role": "admin"}

    def command(action, revision, **params):
        body = dict(action=action, expected_revision=revision, **params)
        _public(body)
        return work._workspace_mutation(db, actor, {"is_admin": True}, set(), body, [])

    names = {
        row[0].casefold()
        for row in db.execute(
            "SELECT json_extract(draft, '$.name') FROM work_definitions UNION "
            "SELECT json_extract(definition, '$.name') FROM work_versions"
        )
        if isinstance(row[0], str)
    }
    ids = {}
    for key, procedure in procedures:
        procedure["name"] = procedure["nodes"]["root"]["name"] = _available(procedure["name"], names)
        created = command("create_workflow", 0, system_id=procedure["system_id"], definition=procedure)
        target = created["workflow_id"]
        rev = created["revision"]
        checked = command("validate_workflow", rev, workflow_id=target)
        if checked["validation"]["errors"]:
            raise SetupError("기본 절차의 API 연결을 확인해 주세요.")
        published = command("publish_workflow", rev, workflow_id=target)
        db.execute(
            "INSERT INTO work_audit(actor_id,action,target,before_revision,after_revision,request_id,payload_hash,created_at) VALUES(?,?,?,?,?,?,?,?)",
            (
                AUTHOR,
                "install_workflow",
                target,
                0,
                published["revision"],
                pack + "-" + key,
                _hash(procedure),
                _now(),
            ),
        )
        ids[key] = target
    return ids


def _checklist():
    return {
        "name": "설비 점검표 검토",
        "system_id": "EMS",
        "category": "ops",
        "execution_scope": "system",
        "job_order": "sequential",
        "description": "설비 ID와 점검표를 입력하면 점검표 분석 API의 응답 파일이 보고서 생성 API로 전달됩니다.",
        "nodes": {
            "root": {
                "id": "root",
                "name": "설비 점검표 검토",
                "type": "p",
                "parent": None,
                "children": ["verify", "results"],
                "deps": [],
            },
            "verify": {
                "id": "verify",
                "name": "설비 점검",
                "type": "t",
                "parent": "root",
                "children": ["check"],
                "deps": [],
            },
            "check": {
                "id": "check",
                "name": "설비 확인과 점검표 분석",
                "type": "j",
                "parent": "verify",
                "children": [],
                "deps": [],
                "instructions": "설비를 조회한 뒤 점검표 원본을 분석합니다.",
                "mode": "tool",
                "human_confirmation": False,
                "result_block": "human_confirm",
                "api_connections": [
                    {
                        "id": "state",
                        "operation_id": "api-ees-v1-state",
                        "version": 1,
                        "inputs": {"device": {"input": "machine"}},
                        "outputs": ["state", "vibration", "eqId"],
                        "filters": [],
                        "match": "all",
                    },
                    {
                        "id": "analyze",
                        "operation_id": "api-ees-99-analyze",
                        "version": 1,
                        "inputs": {
                            "eqId": {
                                "result": {
                                    "job_id": "check",
                                    "connection_id": "state",
                                    "field": "eqId",
                                    "mode": "one",
                                }
                            },
                            "files": {"input": "sheet_input"},
                        },
                        "outputs": ["report", "rows", "issueCount", "eqId"],
                        "filters": [],
                        "match": "all",
                    },
                ],
                "inputs": [
                    {
                        "id": "machine",
                        "name": "설비 ID",
                        "type": "text",
                        "required": True,
                        "scope": "run",
                        "blank99": True,
                        "source": {"api_operation_id": "api-ees-v1-state", "api_connection_id": "state"},
                    },
                    {
                        "id": "sheet_input",
                        "name": "설비 점검표",
                        "type": "files",
                        "required": True,
                        "scope": "run",
                        "purpose": "analysis",
                        "extensions": ["xlsx", "csv"],
                        "max_files": 1,
                        "source": {"api_operation_id": "api-ees-99-analyze", "api_connection_id": "analyze"},
                    },
                ],
                "connection_deps": [],
                "completion": {"rule": "결과 파일이 생성됨"},
                "route": {
                    "mode": "next",
                    "next": "makeReport",
                    "connection_id": "analyze",
                    "empty": "",
                    "fail": "",
                },
            },
            "results": {
                "id": "results",
                "name": "결과 정리",
                "type": "t",
                "parent": "root",
                "children": ["makeReport"],
                "deps": [],
            },
            "makeReport": {
                "id": "makeReport",
                "name": "점검 보고서 작성",
                "type": "j",
                "parent": "results",
                "children": [],
                "deps": ["check"],
                "instructions": "앞에서 받은 분석표로 최종 보고서를 만듭니다. 다시 첨부할 필요가 없습니다.",
                "mode": "tool",
                "human_confirmation": False,
                "result_block": "human_confirm",
                "api_connections": [
                    {
                        "id": "report",
                        "operation_id": "api-ees-99-report",
                        "version": 1,
                        "inputs": {
                            "files": {
                                "result": {
                                    "job_id": "check",
                                    "connection_id": "analyze",
                                    "field": "report",
                                    "mode": "one",
                                }
                            }
                        },
                        "outputs": ["report", "rows", "issueCount"],
                        "filters": [],
                        "match": "all",
                    }
                ],
                "inputs": [],
                "connection_deps": ["check"],
                "completion": {"rule": "결과 파일이 생성됨"},
                "route": {"mode": "end"},
            },
        },
    }


def _checklist_apis():
    return [
        {
            "name": "점검표 분석",
            "purpose": "엑셀 또는 CSV 원본을 받아 첫 시트의 점검 항목과 이상 건수를 정리한 분석표를 돌려줍니다.",
            "method": "POST",
            "url": "/api/practice/ems/checklists/analyze",
            "inputs": [
                {
                    "name": "eqId",
                    "wire_name": "eqId",
                    "label": "설비 ID",
                    "type": "string",
                    "required": True,
                    "in": "body",
                },
                {
                    "name": "files",
                    "wire_name": "files",
                    "label": "설비 점검표",
                    "type": "array",
                    "required": True,
                    "extensions": ["xlsx", "csv"],
                    "in": "file",
                },
            ],
            "result_path": "",
            "fields": [
                {"path": "report", "label": "분석표", "type": "array", "file99": True},
                {"path": "rows", "type": "integer", "label": "점검 건수"},
                {"path": "issueCount", "type": "integer", "label": "이상 건수"},
                {"path": "eqId", "type": "string", "label": "설비 ID"},
            ],
            "example": {"rows": 6, "issueCount": 2, "report": ["분석표.xlsx"], "eqId": "EQ-0001"},
            "fileMode99": "analyze",
        },
        {
            "name": "점검 보고서 생성",
            "purpose": "분석표를 받아 점검 결과와 이상 항목을 나눈 엑셀 보고서를 돌려줍니다.",
            "method": "POST",
            "url": "/api/practice/ems/checklists/report",
            "inputs": [
                {
                    "name": "files",
                    "wire_name": "files",
                    "label": "분석표",
                    "type": "array",
                    "required": True,
                    "extensions": ["xlsx", "csv"],
                    "in": "file",
                }
            ],
            "result_path": "",
            "fields": [
                {"path": "report", "label": "점검 보고서", "type": "array", "file99": True},
                {"path": "rows", "type": "integer", "label": "점검 건수"},
                {"path": "issueCount", "type": "integer", "label": "이상 건수"},
            ],
            "example": {"rows": 6, "issueCount": 2, "report": ["점검 보고서.xlsx"]},
            "fileMode99": "report",
        },
    ]


def _register_workbooks(work, db):
    service_id = workbooks.SERVICE
    current = work.api_catalog._all(db)
    if db.execute("SELECT 1 FROM work_api_services WHERE id=?", (service_id,)).fetchone() or any(
        op["id"].startswith(workbooks.PREFIX) for op in current
    ):
        # A pre-existing store always wins over the optional starter.
        return None
    names = {row[0].casefold() for row in db.execute("SELECT name FROM work_api_services")}
    service_name = _available(training.SERVICES[service_id], names)
    db.execute("INSERT INTO work_api_services VALUES (?,?,1)", (service_id, service_name))
    names = {api["name"].casefold() for api in current}
    for api in _checklist_apis():
        api["name"] = _available(api["name"], names)
        spec = normalize(api, service_id)
        work.api_catalog._persist(
            db, {"id": AUTHOR, "role": "admin"}, None, spec, new_id=workbooks.PREFIX + api["fileMode99"]
        )
    return _publish(work, db, WORKBOOK_PACK, [("sheet", _checklist())])


def register(work):
    """One transaction including the receipt. Never modify an existing publication on startup."""
    with work._db(write=True) as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS work_catalog_installations (pack TEXT PRIMARY KEY, workflows TEXT NOT NULL, installed_at TEXT NOT NULL)"
        )
        ids = {}
        for pack in (PACK, INSPECTION_PACK, SHIFT_PACK, WORKBOOK_PACK):
            row = db.execute("SELECT workflows FROM work_catalog_installations WHERE pack=?", (pack,)).fetchone()
            if row:
                ids.update(json.loads(row["workflows"]))
                continue
            if pack == PACK:
                installed = _register(work, db, pack, training.ORIGINAL, _procedures())
            elif pack == INSPECTION_PACK:
                installed = _register(work, db, pack, training.INSPECTION, [("inspection", _inspection())])
            else:
                # Respect an administrator's restrictions or retirement. Do
                # not modify the API catalog to make the new example available.
                try:
                    for alias in training.INSPECTION:
                        work.api_catalog.resolve(db, training.api_id(alias), 1, groups=set(), for_new=True)
                except WorkflowError:
                    continue
                if pack == WORKBOOK_PACK:
                    installed = _register_workbooks(work, db)
                    if installed is None:
                        continue
                else:
                    installed = _publish(work, db, pack, [("shift", _shift())])
            db.execute("INSERT INTO work_catalog_installations VALUES(?,?,?)", (pack, _dump(installed), _now()))
            ids.update(installed)
        return ids
