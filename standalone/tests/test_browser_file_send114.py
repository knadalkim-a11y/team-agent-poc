"""A published procedure still asks for permission when run one job at a time."""

import json
import re

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, space
from .test_browser import app as app
from .test_browser_flow import start_live
from .test_browser_flow_files114 import FILES, SOURCE, TARGET, _register
from .test_file_probe109 import receiver as receiver
from .test_response_flow114 import flow

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_manual_api_file_delivery_can_be_cancelled_and_retried(app, receiver):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    _register(page, receiver, upload=False)
    button(page, "새 도구", ".toolLibrary")
    _register(page, receiver, upload=True)
    tools = {t["name"]: t for t in inspect(page, "catalog")["api_catalog"]["apis"]}
    ref = dict(job_id="lookup", connection_id="state", field="@file/0", selection=dict(by="position", index=1))
    definition = flow(tools[SOURCE], tools[TARGET], [ref])
    first = definition["nodes"]["lookup"]["api_connections"][0]
    first.update(inputs={p["name"]: {"constant": "north"} for p in tools[SOURCE]["inputs"]}, outputs=[])
    second = definition["nodes"]["collect"]["api_connections"][0]
    second.pop("file_outputs")
    second["outputs"] = [f["path"] for f in tools[TARGET]["fields"]]
    receiver.response_body = json.dumps({"count": 2, "reports": FILES}).encode()
    start_live(page, server, definition)
    button(page, "연결된 API 실행")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    assert len(receiver.hits) == 3
    receiver.response_body = b'{"status":"ok"}'
    for choice in ("취소", "원본 파일 전송"):
        button(page, "연결된 API 실행")
        dialog = page.locator("dialog.confirmation")
        expect(dialog).to_contain_text(TARGET)
        expect(dialog).to_contain_text("B.pdf")
        expect(dialog).not_to_contain_text("A.pdf")
        assert len(receiver.hits) == 3
        button(page, choice, ".confirmation")
    expect(page.locator(".c71-table")).to_contain_text("ok")
    assert len(receiver.hits) == 4
    assert json.loads(receiver.hits[-1][-1]) == {"reports": [FILES[1]]}
