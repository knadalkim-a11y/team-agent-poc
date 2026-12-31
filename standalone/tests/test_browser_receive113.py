"""Registration trials exercise real OpenAPI input and loopback file responses."""

import base64
import json

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot, space
from .test_browser import app as app
from .test_browser_cards114 import connect
from .test_browser_composer109 import _upload_from_yaml
from .test_browser_flow import review_book
from .test_browser_http109 import open_legacy_http, save_and_reopen_legacy_http
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
PARAMS = "{type: string, description: JSON 문자열, example: '{}'}"


@pytest.mark.parametrize(
    "response",
    [
        "{description: 완료}",
        "{description: 완료, content: {application/json: {schema: {type: object, properties: "
        "{result: {type: object, properties: {fileName: {type: string}, fileData: {type: string}}}}}}}}",
    ],
    ids=["no-schema", "plain-string"],
)
def test_undeclared_workbook_is_saved_as_a_workflow_output_without_opt_in(app, receiver, response):
    encoded = base64.b64encode(review_book()["buffer"]).decode()
    receiver.response_body = json.dumps({"result": {"fileName": "summary.xlsx", "fileData": encoded}}).encode()
    page = _upload_from_yaml(app, receiver, PARAMS, response)
    panel = page.locator(".inspector109 .recv113")
    expect(panel).to_have_count(0)
    button(page, "파일 시험 전송")
    expect(panel).to_contain_text("summary.xlsx")
    expect(panel.get_by_role("button", name="파일 받기 해제", exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )
    assert encoded not in page.content()

    name = "엑셀 자동 감지"
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill(name)
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(name)
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == name)
    assert saved["response_files"] == [
        dict(
            kind="base64",
            path=["result", "fileData"],
            name_path=["result", "fileName"],
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            required=False,
        )
    ]
    assert saved["file_outputs"][0]["path"] == "@file/0"
    assert "summary.xlsx" not in str(saved) and encoded not in str(saved)

    space(page, "guide")
    button(page, "절차 등록")
    page.locator(".start114").get_by_label("절차 이름", exact=True).fill("엑셀 확인")
    button(page, "첫 작업 추가")
    card = page.locator(".task114")
    connect(page, card, name)
    output = card.locator('[data-output="@file/0"]')
    expect(output).to_contain_text("result")
    expect(output).to_contain_text("Base64")
    expect(card.locator('[data-output="result.fileData"]')).to_have_count(0)
    expect(card).not_to_contain_text("summary.xlsx")
    assert len(receiver.hits) == 1


def test_regular_trial_upgrades_the_only_string_output_to_a_file_without_replay(app, receiver):
    page, server = app
    original = open_legacy_http(
        page,
        server,
        "POST",
        receiver.url,
        name="기존 보고서 조회",
        purpose="설비별 보고서를 조회합니다.",
        read_only_post=True,
        inputs=[
            {"name": "deviceIds", "wire_name": "params.ids", "label": "설비 번호", "in": "body", "required": True}
        ],
        fields=[{"path": "result", "type": "string", "label": "점검 보고서"}],
    )
    encoded = base64.b64encode(b"%PDF-1.4\nexample\n%%EOF").decode()
    receiver.response_body = json.dumps({"result": encoded}).encode()
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"params":{"ids":"EQ-104"}}')
    button(page, "시험 호출")
    expect(page.locator(".inspector109 .recv113")).to_contain_text("download.pdf")
    assert len(receiver.hits) == 1 and receiver.hits[0][-2] == "application/json"
    saved = save_and_reopen_legacy_http(page, original)
    assert not saved["fields"]
    (rule,) = saved["response_files"]
    assert rule["path"] == ["result"] and rule["kind"] == "base64" and rule["media_type"] == "application/pdf"
    assert saved["file_outputs"][0]["label"] == "점검 보고서"
    assert encoded not in str(saved) and len(receiver.hits) == 1


def test_undeclared_response_keeps_opt_out_across_retries_and_can_be_reenabled(app, receiver):
    csv = "설비,생산량\nAX1,250\n".encode()
    encoded = base64.b64encode(csv).decode()
    receiver.response_body = json.dumps({"status": "OK", "fileName": "data.csv", "fileData": encoded}).encode()
    page = _upload_from_yaml(app, receiver, PARAMS)
    panel = page.locator(".inspector109")
    expect(panel.locator(".recv113")).to_have_count(0)
    button(page, "파일 시험 전송")
    enabled = panel.get_by_role("button", name="파일 받기 해제", exact=True)
    disabled = panel.get_by_role("button", name="파일로 받기", exact=True)
    expect(enabled).to_have_attribute("aria-pressed", "true")
    expect(panel).to_contain_text("data.csv")
    assert encoded not in page.content()
    for width in (1440, 390):
        page.set_viewport_size({"width": width, "height": 940})
        enabled.scroll_into_view_if_needed()
        screenshot(page, f"receive-file-selected-{width}")
        assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    button(page, "data.csv 미리보기")
    expect(page.get_by_role("dialog", name="파일 미리보기")).to_contain_text("AX1")
    page.keyboard.press("Escape")
    with page.expect_download() as download:
        button(page, "data.csv 다운로드")
    assert download.value.path().read_bytes() == csv
    enabled.click()
    expect(disabled).to_have_attribute("aria-pressed", "false")
    assert len(receiver.hits) == 1

    page.set_viewport_size({"width": 1440, "height": 940})
    receiver.response_body = json.dumps({"status": "OK", "fileName": "updated.csv", "fileData": encoded}).encode()
    button(page, "파일 시험 전송")
    expect(panel).to_contain_text("updated.csv")
    expect(disabled).to_have_attribute("aria-pressed", "false")
    assert len(receiver.hits) == 2
    disabled.click()
    expect(enabled).to_have_attribute("aria-pressed", "true")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("CSV 파일 받기")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("CSV 파일 받기")
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "CSV 파일 받기")
    assert saved["response_files"] == [
        dict(kind="base64", path=["fileData"], name_path=["fileName"], media_type="text/csv", required=False)
    ]
    assert encoded not in str(saved) and len(receiver.hits) == 2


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
