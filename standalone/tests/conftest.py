import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import parse_qs, urlsplit

import pytest


@pytest.fixture(autouse=True)
def isolated_env(monkeypatch):
    for key in os.environ.copy():
        if key.startswith(("EES_LLM_", "EES_WORK_API_", "EES_PUBLIC_ORIGIN")):
            monkeypatch.delenv(key)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def provider():
    hits = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            hits.append(self.path)
            if url.path == "/ems/devices":
                devices = [
                    ("웨이퍼 세정기", "가동"),
                    ("진공 펌프", "대기"),
                    ("정밀 정렬기", "가동"),
                    ("광학 검사기", "정비"),
                    ("웨이퍼 이송기", "대기"),
                    ("열처리 장비", "가동"),
                    ("필름 측정기", "정비"),
                    ("식각 장비", "대기"),
                ]
                result = {
                    "items": [
                        {"eqId": f"EQ-{i}", "name": name, "status": state}
                        for i, (name, state) in enumerate(devices, 101)
                    ]
                }
            elif url.path == "/ems/equipment":
                plant = parse_qs(url.query).get("plantCd", [""])[0]
                devices = {
                    "P01": [("EQ-104", "광학 검사기"), ("EQ-107", "필름 측정기")],
                    "P02": [("EQ-302", "중간 검사기")],
                    "P03": [],
                    "P04": [("EQ-302", "중간 검사기"), ("  ", "분류기")],
                }
                result = {
                    "items": [
                        {"eqId": key, "name": name, "status": "정비"} for key, name in devices.get(plant, [])
                    ],
                    "apiKey": "must-never-leave-provider",
                }
            elif url.path == "/ems/history":
                key = parse_qs(url.query).get("eqId", [""])[0]
                result = {
                    "items": [
                        {"eqId": key, "task": name, "day": "2026-12-20"}
                        for name in (["교체", "교정", "검토"] if key == "EQ-104" else ["조정", "확인"])
                    ]
                }
            elif url.path.startswith("/ems/contact/"):
                key = url.path.split("/")[-1]
                result = {
                    "eqId": key,
                    "owner": "김보전" if key == "EQ-104" else "이정비",
                    "extension": "101" if key == "EQ-104" else "102",
                }
            elif url.path == "/ems/partial":
                result = {"has_more": True, "items": []}
            else:
                self.send_error(404)
                return
            raw = json.dumps(result, ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/ems", hits
        finally:
            server.shutdown()
            thread.join()
