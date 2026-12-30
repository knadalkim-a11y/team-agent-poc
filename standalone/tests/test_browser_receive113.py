"""Registration trials exercise real OpenAPI input and loopback file responses."""

import base64
import json

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect
from .test_browser import app as app
from .test_browser_composer109 import _upload_from_yaml
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
PARAMS = "{type: string, description: JSON 문자열, example: '{}'}"


def test_undeclared_response_can_be_confirmed_and_saved_without_a_replay(app, receiver):
    csv = "설비,생산량\nAX1,250\n".encode()
    encoded = base64.b64encode(csv).decode()
    receiver.response_body = json.dumps({"status": "OK", "fileName": "data.csv", "fileData": encoded}).encode()
    page = _upload_from_yaml(app, receiver, PARAMS)
    panel = page.locator(".inspector109")
    expect(panel.locator(".recv113")).to_have_count(0)
    button(page, "파일 시험 전송")
    expect(panel).to_contain_text("파일이 감지되었습니다")
    expect(panel).to_contain_text("data.csv")
    assert encoded not in page.content()
    for width in (1440, 390):
        page.set_viewport_size({"width": width, "height": 940})
        assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    button(page, "data.csv 미리보기")
    expect(page.get_by_role("dialog", name="파일 미리보기")).to_contain_text("AX1")
    page.keyboard.press("Escape")
    with page.expect_download() as download:
        button(page, "data.csv 다운로드")
    assert download.value.path().read_bytes() == csv
    button(page, "파일로 받기", ".recv113")
    expect(panel.locator(".active113")).to_have_text("설정됨")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("CSV 파일 받기")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("CSV 파일 받기")
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "CSV 파일 받기")
    assert saved["response_files"] == [
        dict(kind="base64", path=["fileData"], name_path=["fileName"], media_type="text/csv")
    ]
    assert encoded not in str(saved) and len(receiver.hits) == 1


def test_declared_binary_only_upload_tool_is_ready_to_save(app, receiver):
    receiver.response_body = b"%PDF-1.4\nexample\n%%EOF"
    receiver.response_type = "application/pdf"
    receiver.disposition = 'attachment; filename="sample-result.pdf"'
    response = "{description: 보고서, content: {application/pdf: {schema: {type: string, format: binary}}}}"
    page = _upload_from_yaml(app, receiver, PARAMS, response)
    panel = page.locator(".inspector109")
    expect(panel).to_contain_text("파일 받기 설정됨")
    expect(panel).to_contain_text("application/pdf")
    button(page, "파일 시험 전송")
    expect(panel).to_contain_text("sample-result.pdf")
    expect(panel.locator(".active113")).to_have_count(1)
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("PDF 받기")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("PDF 받기")
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "PDF 받기")
    assert saved["response_files"] == [dict(kind="binary", media_type="application/pdf")]
    assert not saved["fields"] and len(receiver.hits) == 1


def test_json_file_request_receives_workbook_and_reopens_without_originals(app, receiver):
    from .test_browser_flow import review_book
    from .test_browser_http109 import expect_http_tool_editor

    workbook = review_book()
    encoded = base64.b64encode(workbook["buffer"]).decode()
    receiver.response_body = json.dumps({"data": {"fileName": "report.xlsx", "fileData": encoded}}).encode()
    response = "{description: 실적표, content: {application/json: {schema: {type: object, properties: {data: {type: object, properties: {fileData: {type: string, format: byte}, fileName: {type: string}}}}}}}}"
    page = _upload_from_yaml(app, receiver, "{type: string, example: daily}", response, json_upload=True)
    panel = page.locator(".inspector109")
    expect(panel).to_contain_text("파일 받기 설정됨")
    button(page, "파일 시험 전송")
    expect(panel).to_contain_text("report.xlsx")
    expect(panel).to_contain_text("파일 데이터는 JSON에서 분리해")
    assert receiver.hits[0][-2] == "application/json"
    sent = json.loads(receiver.hits[0][-1])
    assert base64.b64decode(sent["file"]) == b"synthetic-file-bytes"
    assert "synthetic-file-bytes" not in page.content() and encoded not in page.content()
    button(page, "report.xlsx 미리보기")
    view = page.get_by_role("dialog", name="파일 미리보기")
    expect(view).to_contain_text("설비 ID")
    view.get_by_role("button", name="점검", exact=True).click()
    expect(view).to_contain_text("EQ-0007")
    expect(view).not_to_contain_text("DO-NOT-SEND")
    page.keyboard.press("Escape")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("JSON 파일 생성")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("JSON 파일 생성")
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "JSON 파일 생성")
    assert saved["response_files"] == [
        dict(kind="base64", path=["data", "fileData"], name_path=["data", "fileName"])
    ]
    assert saved["request_settings"]["json_files"] == [{"path": ["file"]}]
    assert "report.xlsx" not in str(saved) and encoded not in str(saved)
    button(page, "도구 보기")
    expect_http_tool_editor(page, "JSON 파일 생성")
    expect(panel).to_contain_text("파일 받기 설정됨")
    expect(page.get_by_role("button", name="파일 시험 전송")).to_be_disabled()
    assert len(receiver.hits) == 1
