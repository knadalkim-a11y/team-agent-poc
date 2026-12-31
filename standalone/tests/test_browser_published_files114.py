"""Published cards use the selected run's authorized files and never auto-call the API."""

import base64
import json

import pytest
from playwright.sync_api import expect

from ees import workbooks

from .test_browser import ADMIN, CHROME, button, inspect, login, publish_definition, screenshot, submit_fixture
from .test_browser import app as app
from .test_file_probe109 import receiver as receiver
from .test_flow78 import one_job, procedure
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def _workbook():
    rows = [
        ["설비 ID", "점검 항목", "측정값", "단위", "판정"],
        ["EQ-0081", "모터 온도", "58.3", "°C", "정상"],
        ["EQ-0081", "진동 속도", "6.8", "mm/s", "이상"],
        ["EQ-0082", "공급 압력", "4.5", "bar", "정상"],
        ["EQ-0082", "유량", "12.1", "L/min", "이상"],
    ]
    full = [["설비 상태 점검표"], ["점검일", "2026-12-31"], *rows, ["점검 4건 · 정상 2건 · 이상 2건"]]
    return workbooks._write([("전체 점검", full), ("이상 항목", [rows[0], rows[2], rows[4]])])


@pytest.mark.parametrize("kind", ["csv", "xlsx", "array"])
def test_read_published_result_and_preview_selected_file(app, receiver, kind):
    page, server = app
    assert grant(server.data, receiver.url, method="POST", scope="none").returncode == 0
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    (route,) = inspect(page, "connections")["routes"]
    if kind == "csv":
        name, mime, raw = "check.csv", "text/csv", b"Equipment,Count\nEQ-0081,2\n"
    else:
        name, mime = "lab_chk_result.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        raw = _workbook()
    encoded = base64.b64encode(raw).decode()
    result = dict(name=name, data=encoded)
    path = ["result"]
    if kind == "array":
        first = workbooks._write([("다른 점검", [["설비 ID"], ["EQ-0099"]])])
        result = [dict(name="other.xlsx", data=base64.b64encode(first).decode()), result]
        path.append("*")
    receiver.response_body = json.dumps(dict(count=2, result=result)).encode()
    rule = dict(kind="base64", path=[*path, "data"], name_path=[*path, "name"], media_type=mime)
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
    link = task["api_connections"][0]
    link.update(inputs={}, outputs=["count"], file_outputs=["@file/0"])
    if kind == "csv":
        link["output_labels"] = {"@file/0": "점검표"}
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
    output = card.locator('.publishedOutput114[data-output="@file/0"]')
    expect(output).to_contain_text("점검표" if kind == "csv" else "result")
    expect(card.locator(".receivedFiles114")).to_have_count(0)
    expect(card).to_contain_text("이상 건수")
    expect(page.get_by_role("button", name="다시 편집", exact=True)).to_be_visible()
    button(page, "전체 그래프", ".publishedTabs114")
    expect(page.locator(".publishedPaths .free100")).to_be_visible()
    button(page, "데이터 흐름", ".publishedTabs114")
    button(page, "최근 결과", ".publishedTabs114")
    expect(output).to_have_count(1)
    expect(output.locator(".receivedFiles114")).to_have_count(1)
    expect(card.locator(".receivedFiles114")).to_have_count(1)
    expect(output.locator(".receivedFile114")).to_have_count(2 if kind == "array" else 1)
    expect(output).to_contain_text(name)
    assert card.inner_text().count(name) == 1
    if kind == "array":
        expect(output.locator(".receivedFile114").first).to_contain_text("other.xlsx")
    files = page.locator(".publishedOverview114 .receivedFiles114")
    expect(files).to_have_count(1)
    expect(files).to_contain_text(name)
    output.get_by_role("button", name=name + " 미리보기", exact=True).click()
    dialog = page.locator("dialog.viewDialog109[open]")
    preview = dialog.locator(".filePreview114")
    expect(preview.locator(".fileStrip114")).to_contain_text(name)
    expect(preview.locator(".table114")).to_contain_text("EQ-0081")
    if kind != "csv":
        expect(preview.locator(".sheetHeading114")).to_contain_text("점검일 2026-12-31")
        expect(preview.get_by_role("columnheader", name="측정값")).to_be_visible()
        expect(preview.locator('[data-verdict="정상"]')).to_have_count(2)
        expect(preview.locator('[data-verdict="이상"]')).to_have_count(2)
        if kind == "xlsx":
            screenshot(page, "published-files114-xlsx-preview")
        button(page, "이상 항목", ".sheetTabs114")
        expect(preview.locator('[data-verdict="정상"]')).to_have_count(0)
        expect(preview.locator('[data-verdict="이상"]')).to_have_count(2)
    if kind == "xlsx":
        button(page, "파일 정보 JSON", "dialog.viewDialog109")
        assert json.loads(dialog.locator("pre").inner_text()) == {
            "name": name,
            "media_type": mime,
            "size": len(raw),
            "base64": True,
        }
        button(page, "미리보기", "dialog.viewDialog109")
        expect(preview.locator(".table114")).to_contain_text("EQ-0081")
        page.emulate_media(color_scheme="dark")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        screenshot(page, "published-files114-dark-preview")
        page.emulate_media(color_scheme="light")
        with page.expect_download() as from_preview:
            button(page, "다운로드", "dialog.viewDialog109")
        assert from_preview.value.path().read_bytes() == raw
    button(page, "닫기", "dialog.viewDialog109")
    button(page, name + " 미리보기", ".publishedOverview114")
    expect(preview.locator(".table114")).to_contain_text("EQ-0081")
    button(page, "닫기", "dialog.viewDialog109")
    with page.expect_download() as download:
        button(page, name + " 다운로드", ".publishedOverview114")
    assert download.value.suggested_filename == name
    assert download.value.path().read_bytes() == raw
    assert encoded not in page.content() and len(receiver.hits) == 1
    for width in (320, 390, 768, 1000):
        page.set_viewport_size({"width": width, "height": 800})
        expect(card).to_be_visible()
        assert card.evaluate(
            "el=>el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1"
        )
    button(page, "점검표 불러오기 API 입출력 보기", ".publishedCard114")
    expect(page.locator(".ioPanel90 .receivedFiles114")).to_contain_text(name)
    button(page, name + " 미리보기", ".ioPanel90")
    expect(preview.locator(".table114")).to_contain_text("EQ-0081")
    button(page, "닫기", "dialog.viewDialog109")
    assert len(receiver.hits) == 1
    button(page, "입출력 닫기", ".ioPanel90")
    page.set_viewport_size({"width": 1440, "height": 960})
    expect(files).to_contain_text(name)
    screenshot(page, "published-files114" if kind == "csv" else "published-files114-" + kind)
