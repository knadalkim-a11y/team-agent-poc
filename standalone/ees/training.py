"""Read-only lesson data. Never load a work database, a service URL or an API credential here."""

from typing import Literal

from fastapi import APIRouter

from .engine.authoring import WorkflowError

router = APIRouter(prefix="/api/practice")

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
    raise WorkflowError("practice_target_not_found", "예시 목록에서 대상을 다시 선택해 주세요.")


@router.get("/rooms")
def rooms():
    return {"rooms": [{"roomId": key, "capacity": size} for key, (size, _) in ROOMS.items()]}


@router.get("/rooms/{room_id}/availability")
def availability(room_id: str, hour: Literal["10", "14", "16"]):
    if room_id not in ROOMS:
        _missing()
    return {"roomId": room_id, "hour": int(hour), "available": int(hour) not in ROOMS[room_id][1]}


@router.get("/equipment")
def equipment(line: Literal["A", "B"]):
    return {"items": [{"eqId": key, "status": status} for key, status in LINES[line].items()]}


@router.get("/equipment/{eq_id}/checks")
def checks(eq_id: str, shift: Literal["day", "night"]):
    if not any(eq_id in items for items in LINES.values()):
        _missing()
    time = CHECKS[shift].get(eq_id)
    return {
        "eqId": eq_id,
        "shift": shift,
        "records": [{"time": time}] if time else [],
        "paperTime": SHEETS[shift].get(eq_id),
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
