"""Feed one member of an OpenAPI file list to the next HTTP task, entirely through the UI."""

import base64
import json
from urllib.parse import urlsplit

import pytest
from playwright.sync_api import expect

from ees import workbooks

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_browser_http109 import expect_http_tool_editor
from .test_browser_reference114 import XLSX, _file
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")

MIME = "application/pdf"
SOURCE = "검토 자료 조회"
TARGET = "검토 자료 분석"
FILES = [
    {
        "name": f"{letter}.pdf",
        "contentType": MIME,
        "contentBase64": base64.b64encode(f"%PDF-1.5\nfile-{letter}\n%%EOF".encode()).decode(),
    }
    for letter in ("A", "B")
]


def _document(receiver, upload):
    array = {"type": "array", "items": {"$ref": "#/components/schemas/Report"}, "minItems": 1, "maxItems": 3}
    body = {"reports": array} if upload else {"site": {"type": "string", "default": "north"}}
    result = {"status": {"type": "string"}} if upload else {"reports": array, "count": {"type": "integer"}}

    return _report_api(receiver, body, result)


def _report_api(receiver, body, result, *, required=None, mime=MIME):
    url = urlsplit(receiver.url)

    def content(properties, required=None):
        schema = {"type": "object", "required": required or list(properties), "properties": properties}
        return {"content": {"application/json": {"schema": schema}}}

    return json.dumps(
        {
            "openapi": "3.1.0",
            "info": {"title": "보고서", "version": "1.0"},
            "servers": [{"url": f"{url.scheme}://{url.netloc}"}],
            "paths": {
                url.path: {
                    "post": {
                        "security": [{"service": []}],
                        "requestBody": {"required": True, **content(body, required)},
                        "responses": {"200": {"description": "완료", **content(result)}},
                    }
                }
            },
            "components": {
                "securitySchemes": {"service": {"type": "http", "scheme": "bearer"}},
                "schemas": {
                    "Report": {
                        "type": "object",
                        "required": ["name", "contentType", "contentBase64"],
                        "properties": {
                            "name": {"type": "string"},
                            "contentType": {"type": "string", "const": mime},
                            "contentBase64": {
                                "type": "string",
                                "contentMediaType": mime,
                                "contentEncoding": "base64",
                            },
                        },
                    }
                },
            },
        }
    )


def _apply(page, receiver, document, *, connect):
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기")
    page.get_by_label("OpenAPI 3.x · JSON / YAML").fill(document)
    expect(page.locator(".found")).to_contain_text("Authorization")
    button(page, "도구에 적용")
    expect(page.get_by_label("HTTP 전체 주소", exact=True)).to_have_value(receiver.url)
    if connect:
        button(page, "서비스 토큰 등록", ".authBlock109")
        page.get_by_label("서비스 토큰", exact=True).fill(receiver.token)
        page.get_by_role("radio", name="조회 전용", exact=True).check()
        button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")


def _register(page, receiver, *, upload):
    name = TARGET if upload else SOURCE
    _apply(page, receiver, _document(receiver, upload), connect=not upload)
    if upload:
        receiver.response_body = b'{"status":"ok"}'
        page.get_by_label("시험 파일 선택 1").set_input_files(
            {"name": "trial.pdf", "mimeType": MIME, "buffer": b"%PDF-1.5\ntrial\n%%EOF"}
        )
        button(page, "파일 시험 전송")
        expect(page.locator(".inspector109")).to_contain_text("ok")
    else:
        receiver.response_body = json.dumps({"count": 2, "reports": FILES}).encode()
        button(page, "시험 호출")
        expect(page.locator(".recv113")).to_contain_text("B.pdf")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill(name)
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, name)


def test_openapi_nested_inputs_match_workflow(app, receiver):
    """Nested keys stay protected while their source and the six task bindings remain editable."""
    page, server = app
    page.set_default_timeout(10000)
    login(page, ADMIN, server.password)
    space(page, "tools")
    keys = ("site", "date", "team", "unit", "zone")
    body = {
        "params": {
            "type": "object",
            "required": ["site"],
            "properties": {key: {"type": "string"} for key in keys},
        },
        "format": {"type": "string", "default": "xlsx"},
    }
    values = {f"field{i}": str(i) for i in range(16)}
    result = {key: {"type": "string"} for key in values}
    result["report"] = {"$ref": "#/components/schemas/Report"}
    workbook = _file("report.xlsx", workbooks._write([("Report", [["Site"], ["A"]])]))
    receiver.response_body = json.dumps({**values, "report": workbook}).encode()
    document = _report_api(receiver, body, result, required=["format"], mime=XLSX)
    _apply(page, receiver, document, connect=True)
    name = "엑셀 보고서 조회"
    page.get_by_label("API 이름", exact=True).fill(name)
    table = page.locator(".registry114")
    preview = table.locator(".workCard114 section")
    requests = preview.first.locator(".workRow114")
    expect(requests).to_have_count(6)
    expect(preview.last.locator(".workRow114")).to_have_count(17)
    for key in keys:
        expect(table.get_by_label(f"요청 params.{key} 항목 키", exact=True)).to_be_disabled()
        expect(table.get_by_label(f"params.{key} 연결 방식", exact=True)).to_have_value("user")
    expect(table.get_by_label("요청 format 항목 키", exact=True)).to_be_enabled()
    source = table.get_by_label("params.zone 연결 방식", exact=True)
    source.select_option("fixed")
    expect(page.get_by_label("params.zone 값의 출처", exact=True)).to_have_value("fixed")
    expect(requests).to_have_count(5)
    expect(preview.first).not_to_contain_text("params.zone")
    page.get_by_label("params.zone 값의 출처", exact=True).select_option("user")
    expect(source).to_have_value("user")
    expect(requests).to_have_count(6)
    table.evaluate("e => e.scrollIntoView({block: 'start'})")
    screenshot(page, "114-http-nested-inputs")

    page.get_by_label("params.site 값", exact=True).fill("trial-only")
    button(page, "시험 호출")
    expect(page.locator(".recv113")).to_contain_text("report.xlsx")
    assert json.loads(receiver.hits[0][-1]) == {"params": {"site": "trial-only"}, "format": "xlsx"}
    button(page, "도구로 저장")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, name)
    expect(requests).to_have_count(6)
    saved = next(api for api in inspect(page, "catalog")["api_catalog"]["apis"] if api["name"] == name)
    assert len(saved["inputs"]) == 6 and "trial-only" not in str(saved)
    assert workbook["contentBase64"] not in str(saved)

    space(page, "guide")
    button(page, "절차 등록")
    page.locator(".start114").get_by_label("절차 이름", exact=True).fill("엑셀 예시")
    button(page, "첫 작업 추가")
    card = page.locator(".task114")
    button(page, "도구 연결", ".task114")
    choice = page.locator(".catalog116 .choice114").filter(has_text=name)
    expect(choice).to_contain_text("요청 6 · 산출물 17")
    choice.click()
    expect(card.locator(".input114")).to_have_count(6)
    expect(card.locator(".target114")).to_have_count(6)
    expect(card.locator('.neededRow116:has(.target114[title="format"]) .input114')).to_have_attribute(
        "data-source", "xlsx"
    )
    expect(card).not_to_contain_text("trial-only")
    screenshot(page, "114-workflow-nested-inputs")
    # Required inside an optional parent applies only if the parent is sent.
    button(page, "실행", ".task114")
    expect(card.locator('[data-output="@file/0"]')).to_contain_text("report.xlsx")
    assert len(receiver.hits) == 2 and json.loads(receiver.hits[-1][-1]) == {"format": "xlsx"}


def test_openapi_document_subset_to_next_task(app, receiver):
    page, server = app
    page.set_default_timeout(10000)
    login(page, ADMIN, server.password)
    space(page, "tools")
    _register(page, receiver, upload=False)
    button(page, "새 도구", ".bar")
    _register(page, receiver, upload=True)
    assert len(receiver.hits) == 2
    assert json.loads(receiver.hits[1][-1])["reports"][0]["name"] == "trial.pdf"
    tools = {t["name"]: t for t in inspect(page, "catalog")["api_catalog"]["apis"]}
    assert tools[SOURCE]["file_outputs"][0]["path"] == "@file/0"
    assert tools[TARGET]["request_settings"]["json_files"][0]["name_path"] == ["reports", 0, "name"]
    assert all(doc["contentBase64"] not in str(tools) for doc in FILES)

    space(page, "guide")
    button(page, "절차 등록")
    page.locator(".start114").get_by_label("절차 이름", exact=True).fill("보고서 한 건 검토")
    cards = page.locator(".task114")
    for index, name in enumerate([SOURCE, TARGET]):
        button(page, "다음 작업 추가" if index else "첫 작업 추가")
        card = cards.nth(index)
        card.get_by_role("button", name="도구 연결", exact=True).click()
        page.locator(".catalog116 .choice114").filter(has_text=name).click()
        expect(card.locator(".op114")).to_contain_text(name)

    source, target = cards.first, cards.last
    expect(source.locator(".input114")).to_have_attribute("data-source", "north")
    receiver.response_body = json.dumps({"count": 2, "reports": FILES}).encode()
    source.get_by_role("button", name="실행", exact=True).click()
    output = source.locator('[data-output="@file/0"]')
    member = output.locator('[data-member="1"]')
    expect(member).to_contain_text("B.pdf")
    assert json.loads(receiver.hits[-1][-1]) == {"site": "north"}
    receive = target.locator('[data-input="attachment109"]')
    member.drag_to(receive)
    receive.locator(".chooseValue116").click()
    mapping = page.locator(".mapping116")
    expect(mapping.locator(".selected4 .src4")).to_contain_text("B.pdf")
    expect(mapping.locator(".sourcePick116")).to_have_count(0)
    button(page, "같은 순서", ".rule116")
    expect(mapping.locator(".rule116")).to_contain_text("2번째 파일")
    button(page, "같은 파일명", ".rule116")
    expect(mapping.locator(".rule116")).to_contain_text("B.pdf")
    expect(receive).to_contain_text("B.pdf")
    expect(receive).to_contain_text("파일명")

    # A mapped source cannot be detached, or hidden behind an unused upload control.
    button(page, "전체 그래프")
    page.locator('[data-job="1.2"] [data-input="attachment109"] .chooseValue116').click()
    expect(mapping.locator(".selected4 .src4")).to_contain_text("B.pdf")
    expect(mapping.locator(".sourcePick116")).to_have_count(0)
    button(page, "그래프 도구")
    page.locator('[data-job="1.1"] .nodeHeader79').click()
    page.locator(".editCall85").first.click()
    expect(page.get_by_role("button", name="작업에서 API 분리", exact=True)).to_be_disabled()
    page.locator('[data-job="1.2"] .nodeHeader79').click()
    page.locator(".editCall85").first.click()
    expect(page.locator(".lookup-inputs")).to_contain_text("B.pdf")
    expect(page.locator(".lookup-inputs input[type=file]")).to_have_count(0)
    button(page, "요청 확인", ".lookup-inputs")
    expect(page.locator(".confirmLookup86")).to_contain_text("B.pdf")
    button(page, "취소", ".confirmLookup86")
    button(page, "그래프로 돌아가기")
    button(page, "데이터 흐름")
    assert len(receiver.hits) == 3

    def expect_confirmation():
        dialog = page.locator("dialog.confirmation")
        expect(dialog).to_contain_text(TARGET)
        expect(dialog).to_contain_text("B.pdf")
        expect(dialog).not_to_contain_text("A.pdf")

    receiver.response_body = b'{"status":"ok"}'
    target.get_by_role("button", name="실행", exact=True).click()
    expect_confirmation()
    assert len(receiver.hits) == 3
    button(page, "전송", ".confirmation")
    expect(target).to_contain_text("실행 성공")
    assert len(receiver.hits) == 4
    assert json.loads(receiver.hits[-1][-1]) == {"reports": [FILES[1]]}

    # The next run returns the files in reverse order. The binding must follow
    # the chosen name and the exact bytes must come from the current run.
    other = {**FILES[1], "contentBase64": base64.b64encode(b"%PDF-1.5\nnew-B\n%%EOF").decode()}
    receiver.response_body = json.dumps({"count": 2, "reports": [other, FILES[0]]}).encode()
    button(page, "전체 실행", ".tools114")
    button(page, "전체 실행", ".whole89")
    expect_confirmation()
    button(page, "취소", ".confirmation")
    expect(page.locator(".whole89")).to_contain_text("파일 전송을 취소했습니다")
    assert len(receiver.hits) == 5
    assert json.loads(receiver.hits[-1][-1]) == {"site": "north"}
    receiver.response_body = b'{"status":"ok"}'
    button(page, "계속 실행", ".whole89")
    expect_confirmation()
    assert len(receiver.hits) == 5
    button(page, "원본 파일 전송", ".confirmation")
    expect(page.locator(".whole89")).to_contain_text("초안 실행 결과입니다")
    assert len(receiver.hits) == 6
    assert json.loads(receiver.hits[-1][-1]) == {"reports": [other]}
    assert not inspect(page, "graph")["runs"]


def test_registry_contract_preview_save_and_reopen(app, receiver):
    """The actual tool workspace persists both the imported and edited contracts."""
    page, server = app
    page.set_default_timeout(10000)
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기")
    page.get_by_label("OpenAPI 3.x · JSON / YAML").fill(_document(receiver, True))
    button(page, "도구에 적용")
    editor = page.locator(".direct109")
    editor.get_by_label("API 이름", exact=True).fill(TARGET)
    table = editor.locator(".registry114")
    expect(table.get_by_label("요청 reports 배열")).to_be_checked()
    expect(table.get_by_label("요청 reports Base64")).to_have_attribute("aria-checked", "true")
    expect(table.get_by_label("응답 status 필수")).to_be_checked()
    label = table.get_by_label("요청 reports 표시 이름")
    label.fill("검토 문서")
    label.blur()
    label = table.get_by_label("응답 status 산출물 이름")
    label.fill("처리 상태")
    label.blur()
    button(page, "요청 항목 추가", ".registry114")
    name = table.get_by_label("요청 input1 항목 키")
    name.fill("memo")
    name.blur()
    table.get_by_label("요청 memo 필수").uncheck()
    table.get_by_label("요청 memo Base64").click()
    expect(table.locator(".workCard114")).to_contain_text("처리 상태")
    save = page.get_by_role("button", name="도구로 저장", exact=True)
    expect(save).to_be_in_viewport(ratio=1)
    expect(save).to_be_disabled()
    expect(page.locator(".saveBar114")).to_contain_text("시험")
    screenshot(page, "114-http-registry")
    button(page, "JSON 보기", ".registry114")
    expect(table.locator(".workCard114")).to_contain_text("contentBase64")
    assert not receiver.hits
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill(receiver.token)
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    receiver.response_body = b'{"status":"ok"}'
    page.get_by_label("시험 파일 선택 1").set_input_files(
        {"name": "trial.pdf", "mimeType": MIME, "buffer": b"%PDF-1.5\ntrial\n%%EOF"}
    )
    button(page, "파일 시험 전송")
    expect(page.locator(".inspector109")).to_contain_text("ok")
    assert len(receiver.hits) == 1
    assert "memo" not in json.loads(receiver.hits[0][-1])
    expect(save).to_be_enabled()
    expect(save).to_be_in_viewport(ratio=1)
    label.fill("최종 처리 상태")
    label.blur()
    expect(save).to_be_enabled()
    expect(save).to_be_in_viewport(ratio=1)
    expect(page.locator(".inspector109")).to_contain_text("ok")
    assert len(receiver.hits) == 1
    button(page, "도구로 저장")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, TARGET)
    expect(table.get_by_label("요청 reports 표시 이름")).to_have_value("검토 문서")
    expect(table.get_by_label("응답 status 산출물 이름")).to_have_value("최종 처리 상태")
    expect(table.get_by_label("요청 memo 필수")).not_to_be_checked()
    expect(table.get_by_label("요청 memo Base64")).to_have_attribute("aria-checked", "true")
