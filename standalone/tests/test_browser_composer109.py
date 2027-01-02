"""Register from local OpenAPI documents and verify the captured requests."""

import json
from urllib.parse import urlsplit

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_browser_http109 import expect_http_tool_editor, expect_response109, expect_save_in_view
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver
from .test_http109 import gateway109 as gateway109
from .test_secret_headers109 import PORTAL

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def _upload_from_yaml(app, receiver, params, response="{description: 완료}", *, json_upload=False):
    page, server = app
    page.set_default_timeout(18000)
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    receiver.proof_header = PORTAL
    url = urlsplit(receiver.url)
    spec = f"""
openapi: 3.0.3
info: {{title: 파일 업로드, version: "1.0"}}
servers:
  - url: {url.scheme}://{url.netloc}
paths:
  {url.path}:
    post:
      security:
        - service: []
          portal: []
      requestBody:
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file, params]
              properties:
                file: {{type: string, format: binary}}
                params: {params}
                timeoutSeconds: {{type: integer, example: 60}}
      responses:
        '200': {response}
components:
  securitySchemes:
    service: {{type: http, scheme: bearer}}
    portal: {{type: apiKey, in: header, name: {PORTAL}}}
"""
    if json_upload:
        spec = spec.replace("multipart/form-data:", "application/json:").replace("format: binary", "format: byte")
    button(page, "OpenAPI 불러오기")
    page.get_by_label("OpenAPI 3.x · JSON / YAML").fill(spec)
    expect(page.locator(".found")).to_contain_text(PORTAL)
    button(page, "도구에 적용")
    expect(page.get_by_label("HTTP 전체 주소")).to_have_value(receiver.url)
    button(page, "서비스 토큰 등록")
    dialog = page.locator(".authDialog109")
    dialog.get_by_role("radio", name="조회 전용").check()
    dialog.locator("input[type=password]").fill(receiver.token)
    button(page, "연결", ".authDialog109")
    expect(dialog).to_have_count(0)
    button(page, PORTAL + " 개인 토큰 등록")
    expect(dialog.get_by_label("개인 토큰 헤더 이름")).to_have_value(PORTAL)
    dialog.locator("input[type=password]").fill(receiver.proof)
    button(page, "연결", ".authDialog109")
    expect(dialog).to_have_count(0)
    page.get_by_label("시험 파일 선택 1").set_input_files(
        {"name": "sample.pdf", "mimeType": "application/pdf", "buffer": b"synthetic-file-bytes"}
    )
    return page


def test_compose_service_and_personal_from_yaml(app, receiver):
    page = _upload_from_yaml(app, receiver, """{type: string, description: JSON 문자열, example: '{}'}""")
    preview = page.locator(".inspector109")
    expect(preview).to_contain_text("Bearer •")
    expect(preview).to_contain_text(PORTAL)
    expect(preview).to_contain_text("sample.pdf")
    expect(preview).to_contain_text("timeoutSeconds")
    assert receiver.token not in page.content() and receiver.proof not in page.content()
    for width in [1440, 390]:
        page.set_viewport_size({"width": width, "height": 1060})
        page.locator(".direct109").evaluate("el => {el.scrollTop=0}")
        assert page.locator(".direct109").evaluate("el => el.scrollWidth <= el.clientWidth+1")
        screenshot(page, "composer109-" + str(width))
    page.set_viewport_size({"width": 1366, "height": 820})
    button(page, "보낼 요청 크게 보기")
    enlarged = page.get_by_role("dialog", name="보낼 요청", exact=True)
    expect(enlarged).to_contain_text("sample.pdf")
    page.keyboard.press("Escape")
    expect(enlarged).to_have_count(0)
    expect(page.get_by_text("저장하지 않고 이동할까요?", exact=True)).to_have_count(0)
    expect(page.get_by_label("HTTP 전체 주소")).to_have_value(receiver.url)
    button(page, "실행 화면 미리보기")
    runner = page.get_by_role("dialog", name="도구 실행 미리보기")
    runner.locator("input[type=file]").set_input_files(
        {"name": "second.pdf", "mimeType": "application/pdf", "buffer": b"preview-only"}
    )
    button(page, "요청 확인", ".runPreview109")
    expect(runner).to_contain_text("second.pdf")
    expect(runner).not_to_contain_text("preview-only")
    button(page, "도구 등록으로", ".runPreview109")
    expect(preview).to_contain_text("sample.pdf")
    button(page, "HTTP 원문")
    expect(preview).to_contain_text('name="params"')
    expect(preview).not_to_contain_text("synthetic-file-bytes")
    button(page, "항목별")
    expect(preview).to_contain_text("sample.pdf")
    button(page, "JSON 보기", ".inspector109")
    assert not receiver.hits
    button(page, "파일 시험 전송")
    expect(preview).to_contain_text("ACCEPTED")
    (hit,) = receiver.hits
    assert hit[1:3] == (True, True)
    sent = parts(*hit[-2:])
    assert sent["file"].get_payload(decode=True) == b"synthetic-file-bytes"
    assert sent["params"].get_payload(decode=True) == b"{}"
    assert sent["timeoutSeconds"].get_payload(decode=True) == b"60"
    button(page, "전송한 요청")
    expect(preview).to_contain_text(PORTAL)
    expect(preview).to_contain_text("sample.pdf")
    button(page, "응답")
    expect(preview).to_contain_text("ACCEPTED")
    assert receiver.token not in page.content() and receiver.proof not in page.content()
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("문서 읽기")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("문서 읽기")
    saved = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "문서 읽기")
    assert all(secret not in str(saved) for secret in [receiver.token, receiver.proof, "sample.pdf"])


def test_required_value_in_multipart_json_string(app, receiver):
    params = {
        "type": "string",
        "contentMediaType": "application/json",
        "contentSchema": {
            "type": "object",
            "required": ["line", "active"],
            "properties": {
                "line": {"type": "string"},
                "active": {"type": "boolean"},
                "note": {"type": "string"},
            },
        },
        "example": '{"active":false}',
    }
    page = _upload_from_yaml(app, receiver, json.dumps(params))
    expect(page.get_by_label("line 값의 출처", exact=True)).to_have_value("user")
    note = page.get_by_label("note 값의 출처", exact=True)
    expect(note).to_have_value("omit")
    button(page, "파일 시험 전송")
    expect(page.get_by_text("line에 이번 시험에 쓸 값을 입력하세요.", exact=True).first).to_be_visible()
    assert not receiver.hits
    page.get_by_label("line 값", exact=True).fill("B-08")
    page.get_by_label("active 값의 출처", exact=True).select_option("fixed")
    note.select_option("prior")
    page.get_by_label("note 값", exact=True).fill("preview-only")
    page.get_by_label("timeoutSeconds 값의 출처", exact=True).select_option("user")
    body = page.locator(".composerBody109")
    body.evaluate("el=>el.scrollIntoView({block:'center'})")
    screenshot(page, "composer109-multipart-fields")
    button(page, "파일 시험 전송")
    expect(page.locator(".inspector109")).to_contain_text("ACCEPTED")
    (hit,) = receiver.hits
    sent = parts(*hit[-2:])
    assert hit[1:3] == (True, True)
    assert json.loads(sent["params"].get_payload(decode=True)) == {
        "line": "B-08",
        "active": False,
        "note": "preview-only",
    }
    assert sent["timeoutSeconds"].get_payload(decode=True) == b"60"
    assert sent["file"].get_payload(decode=True) == b"synthetic-file-bytes"
    expect_save_in_view(page, "도구로 저장")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("문서 항목 조회")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, "문서 항목 조회")
    expect(page.get_by_label("line 값", exact=True)).to_have_value("")
    expect(page.get_by_label("line 값의 출처", exact=True)).to_have_value("user")
    expect(page.get_by_label("active 값의 출처", exact=True)).to_have_value("fixed")
    expect(page.get_by_label("active 값", exact=True)).to_have_value("false")
    expect(note).to_have_value("prior")
    expect(page.get_by_label("note 값", exact=True)).to_have_value("")
    expect(page.get_by_label("폼 이름 1", exact=True)).to_have_value("timeoutSeconds")
    expect(page.get_by_label("폼 값 1", exact=True)).to_have_value("")
    button(page, "폼 값의 출처 1")
    expect(page.get_by_label("폼 사용 방식 1", exact=True)).to_have_value("variable")
    expect(body.locator(".specRow109").filter(has_text="line")).to_contain_text("필수")
    expect(body.locator(".specRow109").filter(has_text="note")).to_contain_text("선택")
    assert len(receiver.hits) == 1

    # Re-select the saved OpenAPI tool in the library and edit it in place.
    def saved_tool():
        return next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "문서 항목 조회")

    first = saved_tool()
    button(page, "새 도구")
    button(page, "도구 목록")
    page.locator(".toolLibrary .jump").filter(has_text="문서 항목 조회").click()
    expect_http_tool_editor(page, "문서 항목 조회")
    page.get_by_label("시험 파일 선택 1").set_input_files(
        {"name": "again.pdf", "mimeType": "application/pdf", "buffer": b"second-file"}
    )
    page.get_by_label("line 값", exact=True).fill("LINE-SECOND")
    page.get_by_label("active 값", exact=True).select_option("true")
    page.get_by_label("note 값", exact=True).fill("SECOND-PRIOR")
    page.get_by_label("폼 값 1", exact=True).fill("48")
    body.evaluate("el => el.scrollIntoView({block: 'center'})")
    screenshot(page, "composer109-existing-tool")
    button(page, "파일 시험 전송")
    expect_response109(page)
    expect_save_in_view(page, "수정 내용 저장")
    sent = parts(*receiver.hits[-1][-2:])
    assert sent["timeoutSeconds"].get_payload(decode=True) == b"48"
    assert json.loads(sent["params"].get_payload(decode=True)) == {
        "line": "LINE-SECOND",
        "active": True,
        "note": "SECOND-PRIOR",
    }
    button(page, "수정 내용 저장")
    button(page, "변경 저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, "문서 항목 조회")
    second = saved_tool()
    assert second["id"] == first["id"] and second["version"] == first["version"] + 1
    assert all(v not in str(second) for v in ("LINE-SECOND", "SECOND-PRIOR", "again.pdf"))
    expect(page.get_by_label("line 값", exact=True)).to_have_value("")
    expect(page.get_by_label("active 값", exact=True)).to_have_value("true")
    expect(note).to_have_value("prior")
    expect(page.get_by_label("note 값", exact=True)).to_have_value("")
    assert len(receiver.hits) == 2


def test_openapi_json_fields_to_saved_tool_and_prior_workflow_input(app, gateway109):
    page, server = app
    page.set_default_timeout(18000)
    g = gateway109
    url = urlsplit(g.url)
    schema = {
        "type": "object",
        "required": ["params"],
        "properties": {
            "params": {
                "type": "object",
                "required": ["ids"],
                "properties": {"ids": {"type": "string", "example": "LINE-1"}},
            },
            "limit": {"type": "integer", "default": 30},
            "flag": {"type": "boolean", "example": True},
        },
    }
    post = {
        "security": [{"service": []}],
        "requestBody": {"required": True, "content": {"application/json": {"schema": schema}}},
        "responses": {"200": {"description": "조회 완료"}},
    }
    doc = {
        "openapi": "3.0.3",
        "info": {"title": "라인별 설비 조회", "version": "1.0"},
        "servers": [{"url": f"{url.scheme}://{url.netloc}"}],
        "paths": {url.path: {"post": post}},
        "components": {"securitySchemes": {"service": {"type": "http", "scheme": "bearer"}}},
    }

    def field(name):
        return page.get_by_label(name, exact=True)

    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기")
    field("OpenAPI 3.x · JSON / YAML").fill(json.dumps(doc, ensure_ascii=False))
    button(page, "도구에 적용")
    expect(field("HTTP 전체 주소")).to_have_value(g.url)
    body = page.locator(".composerBody109")
    expect(field("params.ids 값")).to_be_visible()
    expect(field("params.ids 값")).to_have_value("LINE-1")
    expect(field("params.ids 값의 출처")).to_have_value("user")
    expect(field("limit 값")).to_have_value("30")
    expect(field("limit 값의 출처")).to_have_value("user")
    field("limit 연결 방식").select_option("fixed")
    expect(field("limit 값의 출처")).to_have_value("fixed")
    expect(body).to_contain_text("필수")
    expect(body).to_contain_text("선택")
    field("flag 값의 출처").select_option("prior")
    field("params.ids 값").fill("LINE-2")
    body.get_by_text("JSON 원문", exact=True).click()
    raw = field("요청 본문 JSON")
    expect(raw).to_be_visible()
    assert json.loads(raw.input_value()) == {"params": {"ids": "LINE-2"}, "limit": 30, "flag": True}
    payload = {"params": {"ids": "LINE-3"}, "limit": 30, "flag": False}
    raw.fill(json.dumps(payload))
    body.get_by_text("항목별 입력", exact=True).click()
    expect(field("params.ids 값")).to_have_value("LINE-3")
    expect(field("params.ids 값의 출처")).to_have_value("user")
    expect(field("limit 값의 출처")).to_have_value("fixed")
    expect(field("flag 값의 출처")).to_have_value("prior")

    button(page, "서비스 토큰 등록", ".authBlock109")
    field("서비스 토큰").fill(g.secret)
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    for width in (390, 1440):
        page.set_viewport_size({"width": width, "height": 1060})
        body.evaluate("el => el.scrollIntoView({block:'center'})")
        for panel in (page.locator(".direct109"), body):
            assert panel.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        screenshot(page, f"composer109-json-fields-{width}")
    assert not g.hits
    button(page, "시험 호출")
    expect_response109(page)
    assert g.hits == [(True, False, "application/json", payload)]
    assert g.hits[0][-1]["flag"] is False
    name = "라인별 설비 조회"
    button(page, "도구로 저장")
    field("도구 이름").fill(name)
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(name)
    (saved,) = [op for op in inspect(page, "catalog")["api_catalog"]["apis"] if op["name"] == name]
    settings = saved["request_settings"]
    assert json.loads(settings["json"]) == {"params": {"ids": None}, "limit": 30, "flag": None}
    assert {tuple(f["path"]): (f["required"], f["schema_type"]) for f in settings["json_fields"]} == {
        ("params", "ids"): (True, "string"),
        ("limit",): (False, "integer"),
        ("flag",): (False, "boolean"),
    }
    slots = {p["name"]: p for p in saved["inputs"]}
    sources = {tuple(b["path"]): slots[b["input"]] for b in settings["bindings"]}
    assert len(slots) == 2 and not sources["params", "ids"].get("prior")
    flag = sources["flag",]
    assert flag["type"] == "boolean" and flag["prior"] is True
    assert "LINE-3" not in str(saved) and g.secret not in str(saved) + page.content()

    button(page, "업무 절차에 연결", ".saved108")
    field("새 절차 이름").fill("라인 상태 확인")
    button(page, "새 절차에서 사용", ".place108")
    expect(page.locator(".task-pane")).to_contain_text(name)
    previous = page.locator(f'.lookup110 [data-input110="{flag["name"]}"]')
    expect(previous.locator(".mode-choice select")).to_have_value("source")
    expect(previous).to_contain_text("연결할 결과가 없습니다")
    assert len(g.hits) == 1 and not inspect(page, "graph")["runs"]


def test_execution_preview_uses_openapi_types_and_excludes_prior_values(app, receiver):
    params = {
        "type": "string",
        "contentMediaType": "application/json",
        "contentSchema": {
            "type": "object",
            "required": ["count", "active"],
            "properties": {"count": {"type": "integer"}, "active": {"type": "boolean"}},
        },
    }
    page = _upload_from_yaml(app, receiver, json.dumps(params))
    page.get_by_label("timeoutSeconds 값의 출처", exact=True).select_option("prior")
    body = page.locator(".composerBody109")
    for width in (320, 360, 390, 1024, 1280, 1366):
        page.set_viewport_size({"width": width, "height": 920})
        body.locator(".specFields109").evaluate("e => e.scrollIntoView({block: 'center'})")
        assert body.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        screenshot(page, f"composer109-preview-fields-{width}")
        name = body.get_by_label("폼 이름 1", exact=True)
        expect(name).to_have_value("timeoutSeconds")
        assert name.evaluate("e => e.scrollWidth <= e.clientWidth + 1"), width
        assert body.get_by_label("JSON 전송 형식 1", exact=True).bounding_box()["width"] >= 125, width
    # A raw edit can put keys in a different order than the schema.
    body.get_by_text("JSON 원문", exact=True).click()
    raw = page.get_by_label("요청 본문 JSON", exact=True)
    source = '{"active":null,"count":null}'
    raw.fill(source)
    button(page, "실행 화면 미리보기")
    runner = page.get_by_role("dialog", name="도구 실행 미리보기")
    expect(runner.get_by_label("count", exact=True)).to_have_attribute("type", "number")
    expect(runner.get_by_label("timeoutSeconds", exact=True)).to_have_count(0)
    runner.locator("input[type=file]").set_input_files(
        {"name": "preview.pdf", "mimeType": "application/pdf", "buffer": b"preview-only"}
    )
    runner.get_by_label("count", exact=True).fill("123456")
    runner.locator("select").select_option("true")
    button(page, "요청 확인", ".runPreview109")
    preview = runner.locator(".codeview")
    expect(preview).to_be_visible()
    sent = json.loads(preview.text_content())["body"]
    assert json.loads(sent["params"]) == {"active": True, "count": 123456}
    assert sent["timeoutSeconds"] == "60"
    assert sent["file"]["filename"] == "preview.pdf"
    button(page, "도구 등록으로", ".runPreview109")
    expect(raw).to_have_value(source)
    assert not receiver.hits
