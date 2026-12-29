"""109 workflow and HTTP authoring, from a blank workspace to a real loopback POST."""

import json

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, audit, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_http109 import gateway109 as gateway109
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_enroll_post_from_new_task_and_publish(app, gateway109):
    page, server = app
    g = gateway109
    page.set_viewport_size({"width": 1366, "height": 820})
    login(page, ADMIN, server.password)
    space(page, "guide")
    button(page, "절차 등록")
    page.get_by_label("절차 이름", exact=True).fill("설비 위치 확인")
    page.get_by_label("첫 작업 이름", exact=True).fill("장비 조회")
    button(page, "첫 작업에 새 API 연결")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(g.url)
    button(page, "토큰 등록")
    expect(page.locator(".enroll109")).to_contain_text("호출 허용 및 토큰 등록")
    expect(page.locator(".enroll109")).to_contain_text("POST " + g.url)
    read = page.get_by_label("조회용 POST로 허용")
    expect(read).not_to_be_checked()
    read.check()
    assert not g.hits
    audit(page, "grant109")
    page.get_by_label("연결 이름", exact=True).fill("업무 조회")
    screenshot(page, "enrollment109")
    commands = []
    page.on(
        "request", lambda req: commands.append(req.post_data or "") if req.url.endswith("/api/command") else None
    )
    page.get_by_label("서비스 토큰", exact=True).fill(g.secret)
    button(page, "허용하고 연결")
    expect(page.locator(".enroll109")).to_contain_text("평문 전송 대상")
    assert not inspect(page, "connections")["routes"]
    page.locator(".route109 input").check()
    button(page, "허용하고 연결")
    expect(page.locator(".identity109")).to_contain_text("업무 조회")
    assert not g.hits
    content = {
        "dbId": "TEST",
        "params": {"ids": "UU-01,UU-02"},
        "columns": ["machine", "section", "label", "level", "line", "active"],
        "timeoutSeconds": 60,
        "limit": 100,
    }
    page.get_by_label("요청 본문 JSON", exact=True).fill(json.dumps(content))
    button(page, "항목으로 보기")
    expect(page.locator(".field109")).to_have_count(5)
    page.get_by_label("params.ids 사용 방식", exact=True).select_option("variable")
    page.get_by_label("params.ids 표시 이름", exact=True).fill("설비 번호")
    screenshot(page, "settings109")
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK", timeout=12000)
    expect(page.locator(".table108 tbody tr")).to_have_count(2)
    expect(page.locator(".table108 thead th")).to_have_count(6)
    expect(page.locator(".footNote109")).to_contain_text("columns · rows")
    assert g.hits == [(True, False, "application/json", content)]
    screenshot(page, "table109")
    button(page, "보낸 요청")
    expect(page.locator(".requestWire109")).to_contain_text("Authorization: Bearer •")
    expect(page.locator(".requestWire109")).to_contain_text("UU-01")
    button(page, "원본 JSON")
    expect(page.locator(".code108")).to_contain_text("rowCount")
    assert g.secret not in page.content()
    assert g.secret not in page.evaluate("JSON.stringify([localStorage,sessionStorage])")
    button(page, "표로 보기")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("상태 조회 109")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("상태 조회 109")
    assert len(g.hits) == 1
    op = next(o for o in inspect(page, "catalog")["api_catalog"]["apis"] if o["name"] == "상태 조회 109")
    assert op["request_settings"]["body"]["params"] == {} and "UU-01" not in str(op)
    button(page, "이 작업에 연결")
    expect(page.locator(".inspector79 .live-result")).to_contain_text("UU-01")
    page.get_by_label("바로 진행", exact=True).check()
    button(page, "작업에 연결", ".inspector79")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("설비 위치 확인")
    page.reload()
    button(page, "전체 실행", ".bar")
    page.get_by_label("설비 번호", exact=True).fill("UU-03,UU-04,UU-05")
    button(page, "실제 수행", ".whole89")
    expect(page.locator(".whole89")).to_contain_text("실행 기록에서", timeout=15000)
    assert len(g.hits) == 2 and g.hits[-1] == (
        True,
        False,
        "application/json",
        {**content, "params": {"ids": "UU-03,UU-04,UU-05"}},
    )
    assert g.secret not in str(commands) + page.content() + server.console.read_text(encoding="utf-8")


def test_direct_screen_small_window(app, gateway109):
    page, server = app
    g = gateway109
    assert grant(server.data, g.url).returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    page.set_viewport_size({"width": 390, "height": 820})
    for width in (320, 360, 390):
        page.set_viewport_size({"width": width, "height": 820})
        expect(page.locator(".pick109 select")).to_be_visible()
        assert page.locator(".pick109").evaluate(
            "(e)=> e.scrollWidth <= e.clientWidth + 1 && e.clientHeight < 55"
        )
    address = page.locator(".pick109 option").last
    expect(address).to_contain_text("POST")
    page.get_by_label("허용된 API 주소 선택", exact=True).select_option(index=1)
    button(page, "토큰 등록")
    expect(page.locator(".enroll109")).to_be_visible()
    screenshot(page, "small109")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    button(page, "취소", ".enroll109")
    button(page, "요청 설정")
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"params":{"ids":"K"}}')
    button(page, "항목으로 보기")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    audit(page, "compact109")
    assert not g.hits


def test_fix_unauthorized_rotate_and_edit_without_a_duplicate_tool(app, gateway109):
    page, server = app
    g = gateway109
    assert grant(server.data, g.url).returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    page.get_by_label("허용된 API 주소 선택", exact=True).select_option(index=1)
    button(page, "토큰 등록")
    page.get_by_label("서비스 토큰", exact=True).fill("rejected-temporary-value")
    page.locator(".route109 input").check()
    button(page, "등록하고 연결")
    body = page.get_by_label("요청 본문 JSON", exact=True)
    body.fill('{"params":{"ids":"U"},"limit":5}')
    button(page, "시험 호출")
    expect(page.locator(".direct109 [role=alert]").first).to_contain_text("401")
    assert len(g.hits) == 1 and not g.hits[0][0]
    button(page, "연결 관리")
    expect(page.get_by_label("서비스 토큰", exact=True)).to_have_value("")
    page.get_by_label("서비스 토큰", exact=True).fill("Bearer " + g.secret)
    page.locator(".route109 input").check()
    button(page, "토큰 교체")
    expect(page.locator(".identity109")).to_contain_text("Bearer")
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("재호출 검증")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect(page.locator(".edit88")).to_be_visible()
    api = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "재호출 검증")
    assert api["version"] == 1
    button(page, "명세 관리")
    expect(page.locator(".direct109")).to_have_count(1)
    button(page, "요청 설정")
    limit = page.get_by_label("limit 본문 값", exact=True)
    expect(limit).to_have_value("5")
    limit.fill("invalid")
    page.get_by_label("params.ids 본문 값", exact=True).fill("V")
    button(page, "시험 호출")
    expect(limit).to_be_focused()
    assert len(g.hits) == 2
    limit.fill("7")
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    button(page, "수정 내용 저장")
    button(page, "변경 저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("재호출 검증")
    same = [t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "재호출 검증"]
    assert len(same) == 1 and same[0]["id"] == api["id"] and same[0]["version"] == 2
    assert len(g.hits) == 3 and g.hits[-1][-1] == {"params": {"ids": "V"}, "limit": 7}
    button(page, "도구 보기", ".saved108")
    page.locator("button.profile:visible,button.topAccount:visible").first.click()
    page.locator(".members109 summary").click()
    page.locator(".members109>button").first.click()
    page.get_by_label("사용자 증명", exact=True).fill(g.proof)
    page.locator(".route109 input").check()
    button(page, "증명 저장")
    expect(page.locator(".members109")).to_contain_text("증명을 저장")
    assert g.proof not in page.content() and g.secret not in page.content()
    assert len(g.hits) == 3


def test_pasted_openapi_can_enroll_the_exact_same_service(app, provider):
    from .test_browser_openapi107 import paste
    from .test_openapi107 import inspection, post

    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    button(page, "명세 붙여넣기")
    doc = inspection()
    doc["servers"] = [{"url": base}]
    doc["paths"] = {"/analyze": {"post": post(doc)}}
    paste(page, json.dumps(doc, ensure_ascii=False))
    button(page, "도구 설정에 적용")
    button(page, "토큰 등록", ".imported109")
    page.get_by_label("조회용 POST로 허용").check()
    page.get_by_label("서비스 토큰", exact=True).fill("temporary-service-for-document-only")
    page.locator(".route109 input").check()
    button(page, "허용하고 연결")
    expect(page.locator(".imported109")).to_contain_text("Bearer")
    assert not hits
    page.locator(".postChoice101 input").check()
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    assert len(hits) == 1
    assert "temporary-service-for-document-only" not in page.content()


def test_literal_address_needs_no_variables_or_authentication(app):
    from .test_browser import transport

    page, server = app
    with transport() as (base, hits):
        login(page, ADMIN, server.password)
        space(page, "tools")
        button(page, "HTTP 도구 등록", ".bar")
        page.get_by_label("HTTP 전체 주소", exact=True).fill(base + "/checks?plant=C3")
        button(page, "토큰 등록")
        page.get_by_label("사용 범위", exact=True).select_option("none")
        expect(page.get_by_label("서비스 토큰", exact=True)).to_have_count(0)
        button(page, "허용하고 연결")
        expect(page.locator(".enroll109")).to_have_count(0)
        expect(page.locator(".identity109")).to_contain_text("인증 없음")
        assert not hits
        (route,) = inspect(page, "connections")["routes"]
        assert route["origin"] == base and route["path"] == "/checks" and route["kind"] == "none"
        button(page, "시험 호출")
        expect(page.locator(".table108")).to_contain_text("보전 완료")
        assert hits == [("/checks", {"plant": ["C3"]})]
        button(page, "도구로 저장")
        page.get_by_label("도구 이름", exact=True).fill("고정 주소 조회")
        button(page, "저장", ".save108")
        expect(page.locator(".saved108")).to_contain_text("고정 주소 조회")
        op = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "고정 주소 조회")
        assert op["inputs"] == [] and op["url"].endswith("/checks?plant=C3") and len(hits) == 1


def test_approval_never_reuses_a_personal_secret_or_sends_a_write_on_save(app, gateway109):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gateway109.url)
    button(page, "토큰 등록")
    scope = page.get_by_label("사용 범위", exact=True)
    scope.select_option("personal")
    page.get_by_label("개인 토큰", exact=True).fill(gateway109.secret)
    page.locator(".route109 input").check()
    scope.select_option("service")
    expect(page.get_by_label("서비스 토큰", exact=True)).to_have_value("")
    expect(page.locator(".route109 input")).not_to_be_checked()
    page.set_viewport_size({"width": 360, "height": 800})
    page.emulate_media(color_scheme="dark")
    page.locator(".users109 summary").click()
    email = page.get_by_label("추가 사용자 이메일")
    email.fill("missing@example.test")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    screenshot(page, "mobile-grant109")
    page.get_by_label("서비스 토큰", exact=True).fill(gateway109.secret)
    page.locator(".route109 input").check()
    button(page, "허용하고 연결")
    expect(page.locator(".enroll109 [role=alert]")).to_contain_text("이메일")
    assert not inspect(page, "connections")["routes"]
    email.fill("")
    button(page, "허용하고 연결")
    expect(page.locator(".enroll109")).to_have_count(0)
    (route,) = inspect(page, "connections")["routes"]
    assert route["kind"] == "service" and not route["read"] and not gateway109.hits
    expect(page.locator(".call108")).to_contain_text("미리보기")
