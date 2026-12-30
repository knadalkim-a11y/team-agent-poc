"""Clipboard, file, actual HTTP and new GSOP. Only synthetic loopback services."""

import json
import secrets

import pytest
import yaml
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, audit, button, configure, inspect, login, screenshot, space
from .test_browser import app as app
from .test_openapi107 import inspection, media, post

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def paste(page, source):
    page.get_by_label("API 명세 전체").evaluate(
        """(el,text) => {
          el.select()
          const data = new DataTransfer()
          data.setData('text/plain', text)
          el.dispatchEvent(new ClipboardEvent('paste', {bubbles:true,cancelable:true,clipboardData:data}))
        }""",
        source,
    )


def test_platform_example_zero_and_error_are_not_results(app):
    page, server = app
    page.set_viewport_size({"width": 1366, "height": 768})
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    commands = []
    page.on("request", lambda req: commands.append(req.post_data) if req.url.endswith("/api/command") else None)
    button(page, "OpenAPI 붙여넣기")
    button(page, "상세 명세 등록")
    paste(page, '{"openapi":"3.0.3","Authorization":"Bearer unsafe-synthetic-value"}')
    expect(page.locator(".issue107")).to_contain_text("인증값")
    expect(page.get_by_label("API 명세 전체")).to_have_value("")
    expect(page.locator(".accept107")).to_have_count(0)
    paste(page, json.dumps(inspection(), ensure_ascii=False))
    panel = page.get_by_role("region", name="명세에서 읽은 내용")
    expect(panel).to_contain_text("Authorization · Bearer")
    expect(panel).to_contain_text("설비 번호")
    expect(panel).to_contain_text("EQ-042")
    expect(panel.locator("tbody tr")).to_have_count(2)
    assert len(commands) == 1 and json.loads(commands[0])["action"] == "api_import_preview"
    assert page.get_by_label("API 명세 전체").evaluate("(el)=>el.scrollTop") == 0
    screenshot(page, "openapi107-typed")
    audit(page, "openapi107-typed")
    page.get_by_label("응답 예시 선택").select_option("1")
    expect(panel).to_contain_text("0건")
    page.get_by_label("응답 예시 선택").select_option("2")
    expect(panel).to_contain_text("오류 내용")
    expect(panel).to_contain_text("MISSING_INPUT")
    expect(panel).to_contain_text("성공 결과에 포함하지 않아요")
    for width in (390, 960):
        page.set_viewport_size({"width": width, "height": 790})
        assert page.locator(".workScroll101").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({"width": 1366, "height": 768})
    button(page, "도구 설정에 적용")
    expect(page.get_by_label("점검 유형 시험값")).to_have_value("정기")
    page.get_by_label("점검 유형 시험값").select_option(label="수시")
    expect(page.locator(".pending107")).not_to_contain_text("MISSING_INPUT")
    page.locator(".postChoice101 input").check()
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("2026-06-12")
    expect(page.locator(".response101")).not_to_contain_text("MISSING_INPUT")
    assert len(commands) == 1


def test_new_workflow_from_pasted_spec_reuses_trial_then_calls_with_runtime_value(app, provider):
    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    configure(page, server, base)
    space(page, "guide")
    button(page, "절차 등록")
    page.get_by_label("절차 이름", exact=True).fill("출하 장비 확인")
    page.get_by_label("첫 작업 이름", exact=True).fill("작업 전 가동 점검")
    button(page, "첫 작업에 새 API 연결")
    button(page, "OpenAPI 붙여넣기")
    button(page, "상세 명세 등록")
    operation = {
        "summary": "출하 장비 가동 확인",
        "parameters": [
            {
                "name": "eqId",
                "in": "query",
                "required": True,
                "example": "EQ-0007",
                "schema": {"type": "string", "title": "검사 대상", "minLength": 7, "pattern": "^EQ-[0-9]{4}$"},
            }
        ],
        "responses": {
            "200": {
                "description": "정상 조회",
                "content": {
                    "application/json": {
                        "schema": {
                            "type": "object",
                            "properties": {"state": {"type": "string", "title": "가동 상태"}},
                        },
                        "example": {"state": "문서에만 있는 값"},
                    }
                },
            }
        },
    }
    invalid = {
        "parameters": [
            {"in": "query", "name": "filter", "schema": {"oneOf": [{"type": "integer"}, {"type": "string"}]}}
        ],
        "responses": operation["responses"],
    }
    doc = {
        "openapi": "3.1.1",
        "servers": [{"url": base}],
        "info": {"title": "출하", "version": "2"},
        "paths": {"/unknown": {"get": invalid}, "/state": {"get": operation}},
    }
    paste(page, json.dumps(doc, ensure_ascii=False))
    page.locator(".pickOp107,.issue107").first.wait_for()
    expect(page.locator(".details107")).to_contain_text("등록할 요청")
    pick = page.get_by_label("등록할 요청", exact=True)
    pick.select_option("GET /unknown")
    expect(page.locator(".issue107")).to_contain_text("filter")
    expect(page.locator(".accept107")).to_have_count(0)
    pick.select_option("GET /state")
    button(page, "도구 설정에 적용")
    expect(page.locator(".pending107")).to_contain_text("문서에만 있는 값")
    value = page.get_by_label("검사 대상 시험값", exact=True)
    expect(value).to_have_value("EQ-0007")
    assert not hits
    value.fill("EQ")
    button(page, "시험 조회", ".desk101")
    expect(value).to_have_attribute("aria-invalid", "true")
    assert not hits
    value.fill("EQ-0007")
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("이상")
    button(page, "도구 등록", ".desk101")
    expect(page.locator(".receipt105")).to_contain_text("가동 상태")
    registered = next(
        a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == operation["summary"]
    )
    assert registered["example"] is None
    assert "문서에만 있는 값" not in str(registered) and "EQ-0007" not in str(registered)
    assert registered["inputs"][0]["constraints"]["pattern"] == "^EQ-[0-9]{4}$"
    button(page, "이 작업 연결 설정", ".confirmation101")
    expect(page.locator(".inspector79 .live-result")).to_contain_text("이상")
    page.get_by_label("바로 진행", exact=True).check()
    button(page, "작업에 연결", ".inspector79")
    assert hits == ["/ems/state?eqId=EQ-0007"]
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("출하 장비 확인")
    page.reload()
    button(page, "전체 실행", ".bar")
    page.get_by_label("검사 대상", exact=True).fill("EQ-0001")
    button(page, "전체 실행", ".whole89")
    expect(page.locator(".whole89")).to_contain_text("실행 기록에서", timeout=9000)
    assert hits == ["/ems/state?eqId=EQ-0007", "/ems/state?eqId=EQ-0001"]


def test_upload_yaml_body_omission_null_and_invalid_edits(app, provider):
    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    sid = configure(page, server, base)
    server.env["EES_WORK_API_SERVICES"] = json.dumps({sid: {"base_url": base, "post_read_paths": ["/analyze"]}})
    server.start()
    page.reload()
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    button(page, "OpenAPI 붙여넣기")
    button(page, "상세 명세 등록")
    doc = inspection()
    doc["openapi"] = "3.2.0"
    doc["servers"] = [{"url": base}]
    op = post(doc)
    doc["paths"] = {"/analyze": {"post": op}}
    op["security"] = []
    schema = media(op)["schema"]
    schema["properties"].update(
        {
            "limit": {"type": "integer", "title": "건수", "minimum": 0, "maximum": 50},
            "active": {"type": "boolean", "title": "진행 중"},
            "memo": {"type": ["string", "null"], "title": "비고"},
            "centers": {"type": "array", "title": "대상", "items": {"type": "string"}, "minItems": 1},
        }
    )
    media(op)["example"].update({"limit": 0, "active": False, "memo": None, "centers": ["WH-01", "WH-02"]})
    page.get_by_label("OpenAPI 문서 선택").set_input_files(
        {
            "name": "filters.yaml",
            "mimeType": "application/yaml",
            "buffer": yaml.safe_dump(doc, sort_keys=False, allow_unicode=True).encode(),
        }
    )
    button(page, "입력과 결과 설정")
    expect(page.get_by_label("진행 중 시험값")).to_have_value("false")
    expect(page.get_by_label("건수 시험값")).to_have_value("0")
    expect(page.get_by_label("비고 null 보내기")).to_be_checked()
    page.get_by_label("점검 유형 시험값").select_option(label="보내지 않음")
    button(page, "요청 미리보기", ".desk101")
    expect(page.locator(".await101")).to_contain_text("전송하지 않았습니다")
    page.locator(".postChoice101 input").check()
    page.get_by_label("대상 시험값", exact=True).fill("[1]")
    button(page, "시험 조회", ".desk101")
    expect(page.get_by_label("대상 시험값", exact=True)).to_have_attribute("aria-invalid", "true")
    assert not hits
    page.get_by_label("대상 시험값", exact=True).fill('["WH-03"]')
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    assert len(hits) == 1
    assert json.loads(hits[0][2]) == {
        "equipmentNo": "EQ-042",
        "limit": 0,
        "active": False,
        "memo": None,
        "centers": ["WH-03"],
    }
    page.get_by_label("비고 null 보내기").uncheck()
    expect(page.locator(".response101")).to_have_count(0)
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    assert len(hits) == 2 and "memo" not in json.loads(hits[-1][2])


def test_replacing_a_selected_document_never_applies_the_previous_request(app):
    page, server = app
    page.set_viewport_size({"width": 390, "height": 844})
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    assert page.locator(".direct109").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    button(page, "OpenAPI 붙여넣기")
    button(page, "상세 명세 등록")
    assert page.locator(".reg-bar").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    button(page, "가상 예시로 연습")
    card = page.locator(".details107")
    expect(card).to_contain_text("설비 점검 이력 조회")
    expect(card.locator(".accept107")).to_have_count(1)
    upload = page.get_by_label("OpenAPI 문서 선택")
    for invalid in [b"", b" " * 1750001, b'{"note": "not the full document"}']:
        upload.set_input_files({"name": "replacement.json", "mimeType": "application/json", "buffer": invalid})
        expect(card.locator(".issue107")).to_be_visible()
        expect(card.locator(".accept107")).to_have_count(0)
        expect(card).not_to_contain_text("설비 점검 이력 조회")
    doc = inspection()
    del doc["servers"]
    post(doc)["summary"] = "다른 시스템의 점검 기록"
    upload.set_input_files(
        {"name": "partial.json", "mimeType": "application/json", "buffer": json.dumps(doc).encode()}
    )
    expect(card).to_contain_text("다른 시스템의 점검 기록")
    button(page, "입력과 결과 설정")
    expect(card.get_by_role("alert")).to_contain_text("서버 주소")
    origin = page.get_by_label("명세의 서버 주소")
    origin.fill("http://ems.example.test")
    expect(card).to_contain_text("HTTP에서는 토큰이 평문으로 전송돼요")
    origin.fill("https://ems.example.test")
    expect(card).not_to_contain_text("HTTP에서는 토큰이 평문으로 전송돼요")
    button(page, "입력과 결과 설정")
    expect(page.get_by_label("설비 번호 시험값")).to_have_value("EQ-042")
    button(page, "명세 다시 보기")
    expect(card).to_contain_text("다른 시스템의 점검 기록")
    button(page, "비우기")
    expect(card.locator(".accept107")).to_have_count(0)
    expect(page.get_by_label("API 명세 전체")).to_have_value("")


@pytest.mark.parametrize("auth", ["none", "service", "personal"])
def test_workflow_preserves_selected_nulls_after_publish_and_reopen(app, provider, auth):
    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    sid = configure(page, server, base)
    cfg = {"base_url": base, "post_read_paths": ["/analyze"]}
    marker = secrets.token_urlsafe()
    if auth != "none":
        actor = next(u["id"] for u in inspect(page, "admin")["users"] if u["email"] == ADMIN)
        cfg.update(actor_ids=[actor], http_credential_routes=["POST /analyze"])
        headers = {"Authorization": "WORKFLOW_API_BROWSER_107"}
        if auth == "service":
            cfg["credential_headers"] = headers
        else:
            cfg["user_credential_headers"] = {actor: headers}
        server.env["WORKFLOW_API_BROWSER_107"] = "Bearer " + marker
    server.env["EES_WORK_API_SERVICES"] = json.dumps({sid: cfg})
    server.start()
    page.reload()
    space(page, "guide")
    button(page, "절차 등록")
    page.get_by_label("절차 이름", exact=True).fill("출하 확인서 조회")
    page.get_by_label("첫 작업 이름", exact=True).fill("담당자 미지정 건 확인")
    button(page, "첫 작업에 새 API 연결")
    button(page, "OpenAPI 붙여넣기")
    button(page, "상세 명세 등록")
    doc = inspection()
    doc["servers"] = [{"url": base}]
    op = post(doc)
    if auth == "none":
        op["security"] = []
    op["summary"] = "출하 확인서 검색"
    doc["paths"] = {"/analyze": {"post": op}}
    media(op)["schema"] = {
        "type": "object",
        "required": ["owner"],
        "properties": {
            "owner": {"type": "string", "title": "담당자", "nullable": True},
            "note": {"type": "string", "title": "비고", "nullable": True},
            "area": {"type": "string", "title": "지역", "nullable": True},
        },
    }
    expected = {"owner": None, "note": None}
    media(op)["example"] = expected
    paste(page, json.dumps(doc, ensure_ascii=False))
    if auth != "none":
        expect(page.locator(".details107")).to_contain_text("토큰이 평문으로 전송")
    button(page, "도구 설정에 적용")
    if auth != "none":
        scope = "서비스 공용" if auth == "service" else "개인별"
        expect(page.locator(".service105")).to_contain_text(scope + " 인증 설정 사용")
        expect(page.locator(".service105")).to_contain_text("HTTP는 평문 전송")
        assert marker not in page.content() and marker not in str(inspect(page, "catalog"))
    page.locator(".postChoice101 input").check()
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    assert json.loads(hits[0][2]) == expected
    button(page, "도구 등록", ".desk101")
    button(page, "이 작업 연결 설정", ".confirmation101")
    for name in ["담당자", "비고"]:
        page.get_by_label(name + " 입력 방식", exact=True).select_option(label="null 보내기")
    expect(page.get_by_label("지역 입력 방식", exact=True)).to_have_value("none")
    button(page, "API 호출", ".inspector79")
    expect(page.locator(".inspector79 .live-result")).to_contain_text("E104")
    page.get_by_label("바로 진행", exact=True).check()
    button(page, "작업에 연결", ".inspector79")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("출하 확인서 조회")
    page.reload()
    button(page, "전체 실행", ".bar")
    button(page, "전체 실행", ".whole89")
    expect(page.locator(".whole89")).to_contain_text("실행 기록에서", timeout=9000)
    assert [json.loads(hit[2]) for hit in hits] == [expected, expected, expected]
    assert marker not in server.console.read_text(encoding="utf-8")
    assert marker not in page.content() and marker not in str(inspect(page, "catalog"))
