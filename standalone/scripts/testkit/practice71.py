"""Optional local training kit. Only start_test creates a fresh, marked store."""

from __future__ import annotations

import copy
import json
import re
from contextlib import contextmanager
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, unquote, urlsplit
from uuid import uuid4

SAMPLES = json.loads(Path(__file__).with_name("practice.json").read_text(encoding="utf-8"))
EMAIL = "tester@example.test"
HOST = "127.0.0.1"
PORT = 18771


def response(path, query):
    def sample(key):
        return SAMPLES["apis"][key]["example"]

    def matches(row, fields):
        return all(key not in query or row[key] in query[key] for key in fields)

    if path == "/ems/jigs":
        return {"data": [r for r in sample("jigs")["data"] if matches(r, ("plant", "line", "eqId"))]}
    if hit := re.fullmatch(r"/ems/jigs/([^/]+)/maintenance", path):
        days = float(query.get("days", ["36500"])[0])
        now = date.fromisoformat(SAMPLES["date"])
        return {
            "items": [
                r
                for r in sample("history")["items"]
                if r["jigId"] == hit[1]
                and matches(r, ("task",))
                and (now - date.fromisoformat(r["worked"])).days <= days
            ]
        }
    if path == "/ems/equipment/alarms":
        return {
            "result": {
                "equipment": [eq for eq in sample("alarms")["result"]["equipment"] if matches(eq, ("line",))]
            }
        }
    if hit := re.fullmatch(r"/ems/equipment/([^/]+)/alarms/([^/]+)", path):
        return {"data": [r for r in sample("guide")["data"] if (r["eqId"], r["code"]) == hit.groups()]}
    if path == "/ems/status":
        return sample("status")
    if path == "/apc/production/lots":
        return {"data": {"lots": [r for r in sample("lots")["data"]["lots"] if matches(r, ("recipe",))]}}
    if hit := re.fullmatch(r"/apc/lot/([^/]+)/review", path):
        return {"data": [r for r in sample("review-one")["data"] if r["lotId"] == hit[1]]}
    return None


class ExampleReads(BaseHTTPRequestHandler):
    def do_GET(self):
        target = urlsplit(self.path)
        try:
            obj = response(unquote(target.path), parse_qs(target.query, max_num_fields=32))
        except (ValueError, OverflowError):
            self.send_error(400)
            return
        if obj is None:
            self.send_error(404)
            return
        wire = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(wire)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(wire)

    def log_message(self, *args):
        pass


@contextmanager
def examples(port=PORT):
    with ThreadingHTTPServer((HOST, port), ExampleReads) as server:
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thread.start()
        try:
            yield f"http://{HOST}:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def procedures(apis):
    def call(key, cid, inputs, filters=None):
        op = apis[key]
        return dict(
            id=cid,
            operation_id=op["id"],
            version=op["version"],
            inputs=inputs,
            outputs=[f["path"] for f in op["fields"]],
            filters=filters or [],
        )

    def each(field):
        return {"result": dict(job_id="investigate", connection_id="source", field=field, mode="each")}

    def criterion(field, value):
        return dict(field=field, op="gte", value=value)

    source = call("jigs", "source", {"plant": {"constant": "1공장"}}, [criterion("data[].usage", 500)])
    history = call("history", "history", {"jigId": each("data[].jigId"), "days": {"constant": 90}})
    precision = call(
        "history",
        "calibration",
        {"jigId": each("data[].jigId"), "days": {"constant": 180}, "task": {"constant": "정밀 교정"}},
    )
    precision["label"] = "정밀 교정 이력 조회"
    yield (
        "EMS",
        "ops",
        "검사 지그 예방 점검",
        "예방 점검",
        "점검 대상 지그와 보전 이력 확인",
        [source, history],
        "보전 이력이 없는 지그를 현장 기록과 대조해 주세요.",
        "보전 계획 기록",
        "확인한 이력과 점검 결과를 바탕으로 보전 계획을 기록해 주세요.",
        precision,
    )
    alarms = "result.equipment[].alarms[]"
    yield (
        "EMS",
        "incident",
        "설비 알람 장애 대응",
        "장애 현황 확인",
        "긴급 알람과 대응 지침 확인",
        [
            call("alarms", "source", {}, [criterion(alarms + ".level", 3)]),
            call("guide", "guide", {"eqId": each("result.equipment[].eqId"), "code": each(alarms + ".code")}),
        ],
        "조치 지침이 없는 알람은 담당 팀에 확인해 주세요.",
        "담당 조직에 조치 요청",
        "설비별 권장 조치를 확인하고 담당 조직에 전달한 내용을 남겨 주세요.",
        None,
    )
    lots = call(
        "lots",
        "source",
        {},
        [
            dict(field="data.lots[].temp", op=op, other="data.lots[].limits." + bound)
            for op, bound in (("lt", "min"), ("gt", "max"))
        ],
    )
    lots["match"] = "any"
    yield (
        "APC",
        "ops",
        "LOT별 공정 조건 검증",
        "공정 조건 확인",
        "허용 범위 이탈 LOT와 조치 확인",
        [lots, call("review-one", "review", {"lotId": each("data.lots[].lotId")})],
        "측정 온도와 허용 범위를 비교하고 재측정 대상을 확인해 주세요.",
        "재측정 계획 기록",
        "재측정 대상 LOT와 다음 조치를 기록해 주세요.",
        None,
    )


async def seed(work, actor, base):
    """Install the fixed 71 chains, then exercise normal saving and publication."""
    from ees.engine.authoring import _now
    from ees.engine.workflow_commands import create_or_copy

    if base.split(":")[:2] != ["http", "//127.0.0.1"]:
        raise ValueError("연습 서비스는 이 PC에서만 시작할 수 있습니다.")

    async def invoke(command, action, **params):
        body = {"action": action, "request_id": "practice-" + uuid4().hex, "expected_revision": 0, **params}
        result = await command(actor, body)
        if not result.get("ok"):
            raise ValueError(f"{action} 연습 항목 준비 오류 {result.get('error')}")
        return result

    ops = work.operations.command
    write = work.workspace_command
    services = {}
    apis = {}
    for key, record in SAMPLES["apis"].items():
        op = copy.deepcopy(record)
        system = op.pop("system")
        if system not in services:
            result = await invoke(ops, "api_service_save", service={"name": system + " · 연습용"})
            services[system] = result["service"]["id"]
        op.update(method="GET", url=base + op.pop("path"), service_id=services[system])
        apis[key] = (await invoke(ops, "api_save", api=op))["api"]
    for system, category, name, stage, job, calls, note, last, instructions, extra in procedures(apis):
        root = "p-" + uuid4().hex[:12]
        nodes = {root: dict(id=root, type="p", name=name, parent=None, children=["check", "finish"], deps=[])}
        draft = dict(
            name=name,
            system_id=system,
            category=category,
            execution_scope="system",
            job_order="sequential",
            nodes=nodes,
        )

        def node(key, title, parent, children=None, **args):
            nodes[key] = dict(
                id=key,
                type="t" if children else "j",
                name=title,
                parent=parent,
                children=children or [],
                deps=[],
                **args,
            )

        node("check", stage, root, ["investigate"] + (["further"] if extra else []))
        node(
            "investigate",
            job,
            "check",
            mode="tool",
            result_block="human_confirm",
            human_confirmation=True,
            confirmation_notes=note,
            api_connections=calls,
        )
        if extra:
            node(
                "further",
                "추가 교정 대상 확인",
                "check",
                mode="tool",
                result_block="human_confirm",
                human_confirmation=False,
                api_connections=[extra],
                connection_deps=["investigate"],
            )
            nodes["further"]["deps"] = ["investigate"]
        node("finish", "후속 조치", root, ["review"])
        node(
            "review",
            last,
            "finish",
            mode="human",
            result_block="human_confirm",
            human_confirmation=True,
            instructions=instructions,
        )
        cmd = dict(action="create_workflow", expected_revision=0, system_id=system, definition=draft)
        owner, _, groups = await work._work_actor(actor)
        with work._db(write=True) as db:
            created = create_or_copy(work, db, owner, groups, cmd, _now(), legacy_starter=True)
        workflow_id = created["workflow_id"]
        draft = created["workflow"]["draft"]
        await invoke(write, "save_draft", workflow_id=workflow_id, definition=draft, expected_revision=1)
        await invoke(write, "publish_workflow", workflow_id=workflow_id, expected_revision=2)
    return list(services.values())
