"""The token editor keeps a service Bearer while adding a per-caller header."""

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_secret_headers109 import PORTAL
from .test_secret_headers109 import dual_gateway as dual_gateway

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_multi_header_enrollment_on_existing_service(app, dual_gateway):
    page, server = app
    gw = dual_gateway
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gw.url)
    button(page, "토큰 등록")
    page.get_by_label("서비스 토큰", exact=True).fill(gw.service)
    button(page, "연결", ".simpleToken")
    button(page, "시험 호출")
    expect(page.locator(".direct109 [role=alert]").first).to_contain_text("401")
    assert gw.hits == [(True, False)]
    button(page, "연결 관리")
    button(page, "고급 설정", ".simpleToken")
    scheme = page.get_by_label("인증 방식", exact=True)
    scheme.select_option("apikey")
    expect(page.locator(".simpleToken")).to_contain_text("기존 Authorization")
    scheme.select_option("bearer")
    expect(page.get_by_label("API 키 헤더 이름")).to_have_count(0)
    button(page, "인증 헤더 추가")
    name = page.get_by_label("추가 인증 헤더 이름 1", exact=True)
    value = page.get_by_label("추가 인증 헤더 값 1", exact=True)
    scope = page.get_by_label("추가 인증 헤더 사용 범위 1", exact=True)
    name.fill(PORTAL)
    expect(scope).to_have_value("personal")
    value.fill(gw.personal)
    scope.select_option("service")
    expect(value).to_have_value("")
    scope.select_option("personal")
    page.set_viewport_size({"width": 390, "height": 844})
    value.fill(gw.personal)
    expect(page.get_by_role("button", name="인증 헤더 추가", exact=True)).to_be_visible()
    button(page, "인증 헤더 추가")
    expect(page.get_by_label("추가 인증 헤더 이름 2", exact=True)).to_be_visible()
    button(page, "추가 인증 헤더 삭제 2")
    expect(page.get_by_label("서비스 토큰", exact=True)).to_have_value("")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    page.locator(".secretHeaders109").scroll_into_view_if_needed()
    screenshot(page, "mixed-credentials109")
    button(page, "교체", ".simpleToken")
    expect(page.locator(".identity109")).to_contain_text(PORTAL)
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    assert gw.hits == [(True, False), (True, True)]
    button(page, "보낸 요청")
    wire = page.locator(".requestWire109")
    expect(wire).to_contain_text("Authorization: Bearer •")
    expect(wire).to_contain_text(PORTAL + ": •")
    (route,) = inspect(page, "connections")["routes"]
    assert route["personal_headers"] == [PORTAL] and route["personal_ready"]
    page.set_viewport_size({"width": 1280, "height": 900})
    # Keep the draft open when only personal values need renewal.
    button(page, "내 인증 헤더", ".identity109")
    expect(name).to_have_value(PORTAL)
    assert not name.is_editable()
    button(page, "내 인증 해제", ".simpleToken")
    button(page, "연결 해제 확인", ".simpleToken")
    expect(page.locator(".identity109")).to_contain_text("개인 인증 헤더 필요")
    button(page, "시험 호출")
    expect(value).to_have_value("")
    assert gw.hits == [(True, False), (True, True)]
    value.fill(gw.personal)
    button(page, "인증 저장", ".simpleToken")
    expect(page.locator(".identity109")).to_contain_text("토큰 연결됨")
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    assert gw.hits[-1] == (True, True)
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("두 헤더 조회")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect(page.locator(".edit88")).to_be_visible()
    page.locator("button.profile:visible,button.topAccount:visible").first.click()
    page.locator(".members109 summary").click()
    page.locator(".members109>button").first.click()
    expect(name).to_have_value(PORTAL)
    assert not name.is_editable()
    expect(value).to_have_value("")
    value.fill(gw.personal)
    button(page, "인증 저장", ".members109")
    expect(page.locator(".members109")).to_contain_text("인증 헤더를 저장")
    output = (
        str(route)
        + page.content()
        + page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        + server.console.read_text(encoding="utf-8")
    )
    assert gw.personal not in output and gw.service not in output


def test_secure_header_handoff_from_ordinary_settings(app, dual_gateway):
    page, server = app
    gw = dual_gateway
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gw.url)
    button(page, "요청 설정")
    button(page, "헤더 · 대기 시간")
    button(page, "헤더 추가")
    page.get_by_label("헤더 이름 1", exact=True).fill(PORTAL)
    expect(page.get_by_label("헤더 값 1", exact=True)).to_have_count(0)
    button(page, "보안 등록")
    expect(page.get_by_label("인증 방식", exact=True)).to_have_value("apikey")
    expect(page.get_by_label("사용 범위", exact=True)).to_have_value("personal")
    expect(page.get_by_label("API 키 헤더 이름")).to_have_value(PORTAL)
    button(page, "인증 헤더 추가")
    extra_name = page.get_by_label("추가 인증 헤더 이름 1", exact=True)
    extra_value = page.get_by_label("추가 인증 헤더 값 1", exact=True)
    extra_name.fill("Client_Key")
    extra_value.fill(gw.personal)
    page.get_by_label("사용 범위", exact=True).select_option("service")
    expect(extra_name).to_have_value("Client_Key")
    expect(extra_value).to_have_value("")
    expect(page.get_by_label("추가 인증 헤더 사용 범위 1", exact=True)).to_have_value("personal")
    page.get_by_label("사용 범위", exact=True).select_option("personal")
    button(page, "추가 인증 헤더 삭제 1")
    page.get_by_label("개인 토큰", exact=True).fill(gw.personal)
    button(page, "연결", ".simpleToken")
    expect(page.locator(".identity109")).to_contain_text(PORTAL)
    expect(page.locator(".headerRow109")).to_have_count(0)
    button(page, "시험 호출")
    message = page.locator(".direct109 [role=alert]").first
    expect(message).to_contain_text("401")
    expect(message).to_contain_text(PORTAL)
    assert gw.hits == [(False, True)] and gw.personal not in page.content()

    # Recover from an API-key-only 401 on an existing connection. No credential is copied.
    button(page, "연결 관리")
    page.get_by_label("인증 방식", exact=True).select_option("bearer")
    expect(page.locator(".simpleToken")).to_contain_text("기존 " + PORTAL)
    bearer = page.get_by_label("개인 토큰", exact=True)
    expect(bearer).to_have_value("")
    bearer.fill(gw.service)
    button(page, "인증 헤더 추가")
    expect(extra_value).to_have_value("")
    extra_name.fill(PORTAL)
    extra_value.fill(gw.personal)
    button(page, "교체", ".simpleToken")
    button(page, "시험 호출")
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    assert gw.hits == [(False, True), (True, True)]
