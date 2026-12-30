"""Published cards use the selected run's authorized files and never auto-call the API."""

import base64
import json

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, publish_definition, screenshot, submit_fixture
from .test_browser import app as app
from .test_file_probe109 import receiver as receiver
from .test_flow78 import one_job, procedure
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_read_published_result_and_preview_selected_file(app, receiver):
    page, server = app
    assert grant(server.data, receiver.url, method="POST", scope="none").returncode == 0
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    (route,) = inspect(page, "connections")["routes"]
    raw = b"Equipment,Count\nEQ-0081,2\n"
    encoded = base64.b64encode(raw).decode()
    receiver.response_body = json.dumps(dict(count=2, report=dict(name="check.csv", data=encoded))).encode()
    rule = dict(kind="base64", path=["report", "data"], name_path=["report", "name"], media_type="text/csv")
    api = dict(
        service_id=route["id"],
        method="POST",
        url=receiver.url,
        http101=True,
        read_only_post=True,
        name="점검표 조회",
        purpose="파일 확인",
        inputs=[],
        fields=[{"path": "count", "label": "이상 건수", "type": "integer"}],
        request_settings={"body": {"synthetic": True}},
        response_files=[rule],
    )
    source = submit_fixture(page, "api_save", api=api)["api"]
    original = procedure(source["id"], "")
    task = original["nodes"]["lookup"]
    task.update(name="점검표 불러오기", inputs=[], route={"mode": "end"})
    task["api_connections"][0].update(
        inputs={}, outputs=["count"], file_outputs=["@file/0"], output_labels={"@file/0": "점검표"}
    )
    definition = one_job(original, "lookup", task)
    definition.update(name="게시본 파일 확인", canvas100={"view": "data", "xy": {}, "entry": "lookup"})
    definition["nodes"]["root"]["name"] = definition["name"]
    key = publish_definition(page, definition)
    publication = next(p for p in inspect(page, "graph")["workflows"] if p["id"] == key)
    assert publication["data_flow"] is True
    run = submit_fixture(page, "start_run", publication["revision"], workflow_id=key, version=1, inputs={})["run"]
    submit_fixture(page, "execute_job", run["revision"], run_id=run["id"], job_id="lookup")
    run = inspect(page, "workspace?run_id=" + run["id"])["run"]
    submit_fixture(page, "close_run", run["revision"], run_id=run["id"])
    page.reload()
    page.locator(".library .jump").filter(has_text=definition["name"]).click()
    card = page.locator(".publishedCard114")
    expect(card).to_contain_text("점검표")
    expect(card).to_contain_text("이상 건수")
    expect(page.get_by_role("button", name="다시 편집", exact=True)).to_be_visible()
    button(page, "전체 그래프", ".publishedTabs114")
    expect(page.locator(".publishedPaths .free100")).to_be_visible()
    button(page, "데이터 흐름", ".publishedTabs114")
    button(page, "최근 결과", ".publishedTabs114")
    files = page.locator(".publishedOverview114 .receivedFiles114")
    expect(files).to_contain_text("check.csv")
    button(page, "check.csv 미리보기", ".publishedOverview114")
    expect(page.locator("dialog .sheetTable113")).to_contain_text("EQ-0081")
    button(page, "닫기", "dialog")
    with page.expect_download() as download:
        button(page, "check.csv 다운로드", ".publishedOverview114")
    assert download.value.path().read_bytes() == raw
    assert encoded not in page.content() and len(receiver.hits) == 1
    for width in (320, 390, 768, 1000):
        page.set_viewport_size({"width": width, "height": 800})
        expect(card).to_be_visible()
        assert card.evaluate(
            "el=>el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1"
        )
    button(page, "점검표 불러오기 API 입출력 보기", ".publishedCard114")
    expect(page.locator(".ioPanel90 .receivedFiles114")).to_contain_text("check.csv")
    assert len(receiver.hits) == 1
    button(page, "입출력 닫기", ".ioPanel90")
    page.set_viewport_size({"width": 1440, "height": 960})
    expect(files).to_contain_text("check.csv")
    screenshot(page, "published-files114")
