"""The fixed, read-only providers. HTTP routes and workflow calls use the same functions."""

from dataclasses import dataclass
from typing import Annotated, Callable, Literal, get_args

from fastapi import APIRouter, HTTPException
from pydantic import StringConstraints, ValidationError, validate_call

from . import workbooks
from .engine.authoring import WorkflowError

router = APIRouter(prefix="/api/practice")

People = Literal["2", "4", "6", "8", "10", "12"]
Hour = Literal["10", "14", "16"]
Line = Literal["A", "B"]
Shift = Literal["day", "night"]
InspectionId = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9가-힣_][A-Za-z0-9가-힣._:-]{0,79}$")
]

# A single set of allowed values for the HTTP routes, direct calls, editor
# constants, run prompts and API tests. IDs can still come from prior results.
OPTIONS = {
    "device": [
        {"id": "EQ-0007", "name": "이상 · EQ-0007"},
        {"id": "EQ-0001", "name": "정상 · EQ-0001"},
        {"id": "EQ-EMPTY", "name": "결과 없음 · EQ-EMPTY"},
        {"id": "EQ-FAIL", "name": "호출 실패 · EQ-FAIL"},
    ],
    "people": [{"id": k, "name": k + "명"} for k in get_args(People)],
    "hour": [{"id": k, "name": k + "시"} for k in get_args(Hour)],
    "line": [{"id": k, "name": k + "라인"} for k in get_args(Line)],
    "shift": [{"id": k, "name": {"day": "주간", "night": "야간"}[k]} for k in get_args(Shift)],
}

# The list and detail reads deliberately have different shapes. The learner can
# inspect exactly which identifiers were selected and sent to the second read.
ROOMS = {
    "101": (2, (10,)),
    "102": (4, (16,)),
    "201": (6, (10, 16)),
    "202": (6, (14,)),
    "301": (8, (10,)),
    "302": (12, (14,)),
}

LINES = {
    "A": {
        "EQ-01": "가동",
        "EQ-02": "대기",
        "EQ-03": "가동",
        "EQ-04": "가동",
        "EQ-05": "정비 중",
        "EQ-06": "가동",
    },
    "B": {"EQ-07": "가동", "EQ-08": "가동", "EQ-09": "정비 중", "EQ-10": "대기", "EQ-11": "가동"},
}
CHECKS = {
    "day": {"EQ-01": "08:12", "EQ-04": "08:40", "EQ-07": "08:02", "EQ-11": "09:05"},
    "night": {
        "EQ-01": "20:22",
        "EQ-03": "20:12",
        "EQ-06": "20:10",
        "EQ-07": "20:15",
        "EQ-08": "20:29",
        "EQ-11": "20:07",
    },
}
SHEETS = {"day": {"EQ-03": "08:53", "EQ-08": "08:28"}, "night": {}}

# Code A01 occurs on two machines. Looking up the code alone gives the wrong team.
ALARMS = {
    "EQ-01": {"A01": (3, "접점 마모 점검", "설비 1조"), "A12": (1, "예열 설정 확인", "설비 1조")},
    "EQ-02": {"A01": (4, "배선·커넥터 확인", "보전 2조"), "B02": (2, "설정 압력 대조", "보전 2조")},
    "EQ-03": {"C21": (1, "센서 교정 요청", "설비 3조"), "B02": (3, "압력계 교차 확인", "설비 3조")},
    "EQ-04": {"A12": (2, "예열 시간 점검", "보전 1조"), "C30": (4, "가이드 위치 확인", "보전 1조")},
    "EQ-05": {},
}
LOTS = {
    "LOT-101": (203, 200, 210, True),
    "LOT-102": (213, 200, 210, True),
    "LOT-103": (196, 198, 208, True),
    "LOT-104": (225, 210, 220, False),
    "LOT-105": (215, 210, 220, True),
    "LOT-106": (217, 210, 220, True),
    "LOT-107": (200, 200, 210, True),
    "LOT-108": (208, 198, 208, False),
    "LOT-109": (209, 198, 208, True),
}


def _missing():
    raise WorkflowError("practice_target_not_found", "목록 조회 결과에 있는 대상과 입력값을 확인해 주세요.")


class InspectionUnavailable(HTTPException):
    """A deliberate negative response from the fixed provider, never an ambiguous timeout."""

    def __init__(self):
        super().__init__(503, "설비 상태를 조회할 수 없습니다. 현장 담당자에게 확인하세요.")


@router.get("/ems/inspection/state")
def inspection_state(device: InspectionId):
    device = device.upper()
    if device == "EQ-FAIL":
        raise InspectionUnavailable()
    if device == "EQ-EMPTY":
        return []
    abnormal = device not in ("EQ-0001", "EQ-0002")
    return {"state": "이상" if abnormal else "정상", "vibration": 18 if abnormal else 2.6, "eqId": device}


@router.get("/ems/inspection/{eq_id}/alarm")
def inspection_alarm(eq_id: InspectionId):
    return {"code": "E104", "level": "경고", "count": 2}


@router.get("/ems/inspection/action/{code}")
def inspection_action(code: str):
    if code == "E888":
        return {"step": "설비 점검 이력 확인", "team": "설비 운영"}
    if code == "E205":
        return {"step": "전원 연결 확인", "team": "전기 보전"}
    if code != "E104":
        _missing()
    return {"step": "센서 연결 확인", "team": "설비 보전"}


@router.get("/rooms")
def rooms(people: People = "6"):
    return {
        "rooms": [
            {"roomId": key, "capacity": size, "fits": size >= int(people)} for key, (size, _) in ROOMS.items()
        ]
    }


@router.get("/rooms/{room_id}/availability")
def availability(room_id: str, hour: Hour):
    if room_id not in ROOMS:
        _missing()
    return {"roomId": room_id, "hour": int(hour), "available": int(hour) not in ROOMS[room_id][1]}


@router.get("/equipment")
def equipment(line: Line):
    return {"items": [{"eqId": key, "status": status} for key, status in LINES[line].items()]}


@router.get("/equipment/{eq_id}/checks")
def checks(eq_id: str, shift: Shift):
    if not any(eq_id in items for items in LINES.values()):
        _missing()
    time = CHECKS[shift].get(eq_id)
    return {
        "eqId": eq_id,
        "shift": shift,
        "records": [{"time": time}] if time else [],
        "paperTime": SHEETS[shift].get(eq_id),
        "recorded": bool(time),
        "onsite": SHEETS[shift].get(eq_id, "기록 없음"),
    }


@router.get("/ems/equipment/alarms")
def alarms():
    return {
        "result": {
            "equipment": [
                {"eqId": key, "alarms": [{"code": code, "level": info[0]} for code, info in events.items()]}
                for key, events in ALARMS.items()
            ]
        }
    }


@router.get("/ems/equipment/{eq_id}/alarms/{code}")
def response_guide(eq_id: str, code: str):
    event = ALARMS.get(eq_id, {}).get(code)
    if not event:
        _missing()
    return {"eqId": eq_id, "code": code, "action": event[1], "team": event[2]}


@router.get("/apc/production/lots")
def lots():
    return {
        "data": {
            "lots": [
                {"lotId": key, "temp": temp, "limits": {"min": low, "max": high}, "active": active}
                for key, (temp, low, high, active) in LOTS.items()
            ]
        }
    }


@router.get("/apc/lot/{lot_id}/review")
def review(lot_id: str):
    if lot_id not in LOTS:
        _missing()
    temp, low, high, active = LOTS[lot_id]
    return {
        "lotId": lot_id,
        "deviation": temp - min(high, max(low, temp)),
        "step": "재측정 요청" if active else "검토 대기",
    }


# No user URL, host, credentials or generic request dispatch. Bind a fixed operation
# ID to exactly one method and route even when a deployment configures other APIs.
SERVICE = "svc-ees-workflow-v1"
# Earlier releases deliberately reject unknown operations in their own fixed
# service. A new service lets them keep reading the original catalog on recovery.
INSPECTION_SERVICE = "svc-ees-inspection-v1"
SERVICES = {
    SERVICE: "EES Workflow",
    INSPECTION_SERVICE: "EES Workflow · 설비 점검",
    workbooks.SERVICE: "EES Workflow · 점검표",
}


@dataclass(frozen=True)
class Provider:
    name: str
    purpose: str
    read: Callable
    args: dict[str, tuple[str, str]]
    result_path: str
    fields: dict[str, tuple[str, str]]
    service_id: str = SERVICE

    @property
    def path(self):
        return next(route.path for route in router.routes if route.endpoint is self.read)


ALARM = "result.equipment[].alarms[]"
LOT = "data.lots[]"
ORIGINAL = {
    "rooms": Provider(
        "회의실 목록 조회",
        "참석 인원에 맞는 회의실과 좌석 수를 확인합니다. 인원은 2·4·6·8·10·12명 중 선택합니다.",
        rooms,
        {"people": ("참석 인원", "6")},
        "rooms[]",
        {
            "rooms[].roomId": ("회의실 번호", "string"),
            "rooms[].capacity": ("좌석 수", "integer"),
            "rooms[].fits": ("수용 가능", "boolean"),
        },
    ),
    "availability": Provider(
        "회의실 예약 현황 조회",
        "회의실 번호와 시작 시각(10·14·16시)으로 한 시간 동안 사용할 수 있는지 조회합니다.",
        availability,
        {"room_id": ("회의실 번호", "201"), "hour": ("회의 시작 시각", "14")},
        "",
        {
            "roomId": ("회의실 번호", "string"),
            "hour": ("시작 시각", "integer"),
            "available": ("사용 가능", "boolean"),
        },
    ),
    "equipment": Provider(
        "설비 목록 조회",
        "생산 라인(A·B)에 속한 설비와 가동 상태를 조회합니다.",
        equipment,
        {"line": ("생산 라인", "A")},
        "items[]",
        {
            "items[].eqId": ("설비 ID", "string"),
            "items[].status": ("가동 상태", "string"),
        },
    ),
    "checks": Provider(
        "설비 점검 이력 조회",
        "설비 ID와 근무조(day·night)로 전산 등록 여부와 현장 점검표를 대조합니다.",
        checks,
        {"eq_id": ("설비 ID", "EQ-03"), "shift": ("근무조", "day")},
        "",
        {
            "eqId": ("설비 ID", "string"),
            "recorded": ("전산 등록", "boolean"),
            "onsite": ("현장 점검 시각", "string"),
            "records": ("전산 기록", "array"),
        },
    ),
    "alarms": Provider(
        "설비 알람 조회",
        "설비별 알람을 한 행에 한 건씩 펼쳐 설비 ID, 알람 코드와 등급을 함께 표시합니다.",
        alarms,
        {},
        ALARM,
        {
            "result.equipment[].eqId": ("설비 ID", "string"),
            ALARM + ".code": ("알람 코드", "string"),
            ALARM + ".level": ("알람 등급", "integer"),
        },
    ),
    "guide": Provider(
        "알람 조치 지침 조회",
        "같은 알람 코드라도 설비에 따라 다른 조치와 담당 조직을 조회합니다.",
        response_guide,
        {"eq_id": ("설비 ID", "EQ-01"), "code": ("알람 코드", "A01")},
        "",
        {
            "eqId": ("설비 ID", "string"),
            "code": ("알람 코드", "string"),
            "action": ("권장 조치", "string"),
            "team": ("담당 조직", "string"),
        },
    ),
    "lots": Provider(
        "LOT 온도 조회",
        "LOT별 측정 온도와 허용 하한·상한을 조회합니다.",
        lots,
        {},
        LOT,
        {
            LOT + ".lotId": ("LOT ID", "string"),
            LOT + ".temp": ("측정 온도(℃)", "integer"),
            LOT + ".limits.min": ("하한(℃)", "integer"),
            LOT + ".limits.max": ("상한(℃)", "integer"),
            LOT + ".active": ("활성", "boolean"),
        },
    ),
    "review": Provider(
        "LOT 후속 조치 조회",
        "온도 이탈 폭과 LOT 상태에 따른 후속 조치 계획을 확인합니다.",
        review,
        {"lot_id": ("LOT ID", "LOT-102")},
        "",
        {
            "lotId": ("LOT ID", "string"),
            "deviation": ("온도 편차(℃)", "integer"),
            "step": ("후속 조치", "string"),
        },
    ),
}

# A separate receipt lets existing workspaces add the new case without replaying the original catalog.
INSPECTION = {
    "state": Provider(
        "설비 상태 조회",
        "가동 상태와 진동값을 조회합니다. 이상, 정상, 결과 없음, 호출 실패 중 하나를 선택해 경로를 확인합니다.",
        inspection_state,
        {"device": ("설비 ID", "EQ-0007")},
        "",
        {"state": ("가동 상태", "string"), "vibration": ("진동값", "number"), "eqId": ("설비 ID", "string")},
        service_id=INSPECTION_SERVICE,
    ),
    "alarm": Provider(
        "알람 이력 조회",
        "이상 설비의 ID로 최근 알람 코드와 심각도, 발생 횟수를 확인합니다.",
        inspection_alarm,
        {"eq_id": ("설비 ID", "EQ-0007")},
        "",
        {"code": ("알람 코드", "string"), "level": ("심각도", "string"), "count": ("발생 횟수", "integer")},
        service_id=INSPECTION_SERVICE,
    ),
    "action": Provider(
        "조치 방법 조회",
        "알람 코드에 해당하는 표준 조치와 담당 부서를 확인합니다.",
        inspection_action,
        {"code": ("알람 코드", "E104")},
        "",
        {"step": ("조치 방법", "string"), "team": ("담당 부서", "string")},
        service_id=INSPECTION_SERVICE,
    ),
}
PROVIDERS = {**ORIGINAL, **INSPECTION}


def api_id(key):
    return "api-ees-v1-" + key


OPERATIONS = {api_id(key): provider for key, provider in PROVIDERS.items()}
_READS = {key: validate_call(provider.read) for key, provider in OPERATIONS.items()}


def provider_for(operation):
    service = operation.get("service_id")
    provider = OPERATIONS.get(operation.get("id"))
    if service not in SERVICES and provider is None:
        return None
    if (
        not provider
        or service != provider.service_id
        or operation.get("method") != "GET"
        or operation.get("url") != provider.path
    ):
        raise WorkflowError("api_target_forbidden", "등록된 조회 경로와 요청 방식을 확인해 주세요.")
    return provider


def read(operation, arguments):
    provider = provider_for(operation)
    if provider is None or not isinstance(arguments, dict) or arguments.keys() != provider.args.keys():
        raise WorkflowError("api_arguments_invalid", "명세에 표시된 필수 입력을 확인해 주세요.")
    try:
        return _READS[operation["id"]](**arguments)
    except ValidationError:
        raise WorkflowError("api_input_type", "API의 입력 형식과 선택할 수 있는 값을 확인해 주세요.") from None


# Reserved contracts use only deliberately supplied, synthetic data. They
# cannot be redirected into a service holding operator credentials.
PRACTICE_SERVICE = "svc-ees-practice-v1"
PRACTICE_PREFIX = "api-ees-sample-"
LESSONS = {
    "http://ems.example.test:8080/api/equipment/status": ("GET", "status"),
    "http://ems.example.test:8080/api/equipment/{eqId}/alarms": ("GET", "alarms"),
    "http://ems.example.test:8080/api/maintenance/search": ("POST", "history"),
}


def practice(operation):
    return operation.get("service_id") == PRACTICE_SERVICE and operation.get("id", "").startswith(PRACTICE_PREFIX)


def lesson(operation):
    method, title = LESSONS.get(operation["url"], (None, ""))
    return title if operation["method"] == method else ""


def practice_response(operation, arguments):
    kind = lesson(operation)
    if not kind:
        return operation["example"]
    params = {p.get("lessonKey102", p["name"]): arguments.get(p["name"]) for p in operation["inputs"]}
    eq = str(params.get("eqId") or "").upper()
    if eq == "EQ-0000":
        return []
    normal = eq in ("EQ-0001", "EQ-0002")
    if kind == "status":
        if params.get("line") and str(params["line"]).upper() != ("B" if normal else "A"):
            return []
        return {
            "eqId": eq,
            "state": "정상" if normal else "이상",
            "alarmCode": "없음" if normal else "E104",
            "vibration": 2.6 if normal else 18.3,
        }
    if kind == "alarms":
        items = [
            {"date": "2026-04-08", "alarmCode": "E104", "message": "진동 허용치 초과"},
            {"date": "2026-04-07", "alarmCode": "E205", "message": "전원 점검 필요"},
        ]
        return {"items": [] if normal else [x for x in items if x["date"] >= str(params.get("from") or "")]}
    code = str(params.get("alarmCode") or "").upper()
    jobs = [
        {"eqId": eq, "date": "2026-04-08", "alarmCode": "E104", "action": "진동 센서 고정", "team": "설비 보전"},
        {
            "eqId": eq,
            "date": "2026-04-01",
            "alarmCode": "E205",
            "action": "전원 케이블 교체",
            "team": "전기 보전",
        },
    ]
    return {"items": [job for job in jobs if not code or code == job["alarmCode"]]}


def local_operation(operation):
    return practice(operation) or workbooks.registered(operation) or bool(provider_for(operation))


def packaged_operation(operation):
    """Only installer-owned IDs are fixed. User-created local tools have their own IDs."""
    key = operation["id"]
    return key in OPERATIONS or key in (workbooks.PREFIX + "analyze", workbooks.PREFIX + "report")


def data_sources(definition):
    """Classify the actual connections, never a user-supplied workflow flag."""
    sources = set()
    for job in definition.get("nodes", {}).values():
        if not isinstance(job, dict) or job.get("type") != "j":
            continue
        if job.get("mode") == "ai":
            sources.add("external")
        links = job.get("api_connections", [])
        for link in [job.get("api_binding"), *(links if isinstance(links, list) else [])]:
            if isinstance(link, dict) and isinstance(link.get("operation_id"), str):
                sources.add(
                    "local"
                    if link["operation_id"] in OPERATIONS
                    or link["operation_id"].startswith((workbooks.PREFIX, PRACTICE_PREFIX))
                    else "external"
                )
    return sources


def catalog_properties(operation):
    if practice(operation):
        return {"local": True, "lesson101": lesson(operation), "test_values": {}}
    if workbooks.registered(operation):
        return {
            "local": True,
            "test_values": {},
            "customFile99": not packaged_operation(operation),
        }
    provider = provider_for(operation)
    if provider is None:
        return {}
    return {
        "local": True,
        "test_values": {key: value for key, (_, value) in provider.args.items()},
        "inputs": [
            dict(field, options=OPTIONS[field["name"]]) if field["name"] in OPTIONS else field
            for field in operation["inputs"]
        ],
    }
