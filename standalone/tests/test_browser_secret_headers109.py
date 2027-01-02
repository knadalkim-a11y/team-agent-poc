"""The token editor keeps a service Bearer while adding a per-caller header."""

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_browser_http109 import expect_response109, sent_http109
from .test_secret_headers109 import PORTAL
from .test_secret_headers109 import dual_gateway as dual_gateway

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_multi_header_enrollment_on_existing_service(app, dual_gateway):
    page, server = app
    gw = dual_gateway
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gw.url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill(gw.service)
    button(page, "연결", ".authDialog109")
    button(page, "시험 호출")
    expect(page.locator(".direct109 [role=alert]").first).to_contain_text("401")
    assert gw.hits == [(True, False)]
    button(page, "서비스 토큰 변경", ".authBlock109")
    button(page, "다른 인증 방식", ".authDialog109")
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
    expect(page.locator(".authPersonal109")).to_contain_text(PORTAL)
    button(page, "시험 호출")
    expect_response109(page)
    assert gw.hits == [(True, False), (True, True)]
    wire = sent_http109(page)
    expect(wire).to_contain_text("Authorization: Bearer •")
    expect(wire).to_contain_text(PORTAL + ": •")
    assert gw.service not in page.content() and gw.personal not in page.content()
    (route,) = inspect(page, "connections")["routes"]
    assert route["personal_headers"] == [PORTAL] and route["personal_ready"]
    page.set_viewport_size({"width": 1280, "height": 900})
    # Keep the draft open when only personal values need renewal.
    for label in ("토큰 등록", "연결 관리", "내 인증 헤더", "다른 인증 방식"):
        expect(page.get_by_role("button", name=label, exact=True)).to_have_count(0)
    button(page, PORTAL + " 개인 토큰 변경", ".authPersonal109")
    header = page.get_by_label("개인 토큰 헤더 이름", exact=True)
    expect(header).to_have_value(PORTAL)
    expect(header).not_to_be_editable()
    button(page, "연결 해제", ".authDialog109")
    button(page, "연결 해제 확인", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("개인 인증 헤더 필요")
    button(page, "시험 호출")
    expect(value).to_have_value("")
    assert gw.hits == [(True, False), (True, True)]
    value.fill(gw.personal)
    button(page, "인증 저장", ".simpleToken")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    button(page, "시험 호출")
    expect_response109(page)
    assert gw.hits[-1] == (True, True)
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("두 헤더 조회")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect(page.get_by_label("API 이름", exact=True)).to_have_value("두 헤더 조회")
    button(page, "상세 요청 설정")
    expect(page.locator(".toolWorkspace .direct109")).to_be_visible()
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
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gw.url)
    button(page, "헤더 추가")
    name = page.get_by_label("헤더 이름 1", exact=True)
    value = page.get_by_label("헤더 값 1", exact=True)
    name.fill("X-Source")
    value.fill("plant-one")
    # At the former competing breakpoints the value/control could land in the 30px delete column.
    widths = (680, 681, 700, 701)
    for width in widths:
        page.set_viewport_size({"width": width, "height": 920})
        expect(value).to_have_value("plant-one")
        assert value.evaluate("e => e.clientWidth >= 100 && e.scrollWidth <= e.clientWidth + 1"), width
        if width == 681:
            value.scroll_into_view_if_needed()
            screenshot(page, "http-header-value-681")
    name.fill(PORTAL)
    expect(value).to_have_count(0)
    secure = page.get_by_role("button", name="보안 등록", exact=True)
    for width in widths:
        page.set_viewport_size({"width": width, "height": 920})
        expect(secure).to_be_visible()
        assert secure.evaluate(
            "e => e.clientWidth >= 80 && e.scrollWidth <= e.clientWidth + 1 && e.clientHeight <= 52"
        ), width
        if width == 700:
            secure.scroll_into_view_if_needed()
            screenshot(page, "http-header-secure-700")
    page.set_viewport_size({"width": 1440, "height": 960})
    assert not gw.hits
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
    expect(page.locator(".authBlock109")).to_contain_text(PORTAL)
    expect(page.locator(".headerRow109")).to_have_count(0)
    button(page, "시험 호출")
    message = page.locator(".direct109 [role=alert]").first
    expect(message).to_contain_text("401")
    expect(message).to_contain_text(PORTAL)
    assert gw.hits == [(False, True)] and gw.personal not in page.content()

    # Recover from an API-key-only 401 on an existing connection. No credential is copied.
    button(page, "개인 토큰 변경", ".authBlock109")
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
    expect_response109(page)
    assert gw.hits == [(False, True), (True, True)]


def test_service_then_private_token_dialogs_preserve_identity(app, dual_gateway):
    page, server = app
    gw = dual_gateway
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gw.url)
    modal = page.locator("dialog.authDialog109")
    button(page, "개인 토큰 추가")
    expect(modal).to_contain_text("서비스 토큰을 먼저 등록")
    button(page, "서비스 토큰 등록", "dialog.authDialog109")
    expect(modal).to_contain_text("서비스 공용")
    expect(modal.get_by_label("인증 방식", exact=True)).to_have_value("bearer")
    service = modal.get_by_label("서비스 토큰", exact=True)
    expect(service).to_have_attribute("type", "password")
    service.fill(gw.service)
    expect(modal.locator(".authWire109")).to_contain_text("Authorization: Bearer •")
    screenshot(page, "service-dialog109")
    button(page, "연결", "dialog.authDialog109")
    expect(page.get_by_role("button", name="서비스 토큰 변경", exact=True)).to_be_visible()
    button(page, "개인 토큰 추가")
    header = modal.get_by_label("개인 토큰 헤더 이름", exact=True)
    value = modal.get_by_label("개인 포털 토큰", exact=True)
    expect(modal).to_contain_text("개인별")
    expect(modal).to_contain_text("서비스 토큰은 그대로 유지")
    header.fill("Authorization")
    value.fill(gw.personal)
    button(page, "연결", "dialog.authDialog109")
    expect(modal.get_by_role("alert")).to_be_visible()
    header.fill(PORTAL)
    expect(value).to_have_value("")
    value.fill(gw.personal)
    modal.get_by_label("토큰 종류", exact=True).select_option("api")
    expect(modal.get_by_label("개인 토큰", exact=True)).to_have_value("")
    modal.get_by_label("토큰 종류", exact=True).select_option("portal")
    page.set_viewport_size({"width": 390, "height": 844})
    value.fill(gw.personal)
    expect(value).to_have_attribute("type", "password")
    expect(modal.locator(".authWire109")).to_contain_text(PORTAL + ": •")
    assert modal.evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    screenshot(page, "private-dialog109")
    button(page, "연결", "dialog.authDialog109")
    change = PORTAL + " 개인 토큰 변경"
    expect(page.get_by_role("button", name=change, exact=True)).to_be_visible()
    expect(page.locator(".authPersonal109")).to_contain_text("포털 토큰")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    page.locator(".authPersonal109").scroll_into_view_if_needed()
    screenshot(page, "private-connected109")
    for width in (1024, 800):
        page.set_viewport_size({"width": width, "height": 900})
        controls = page.locator(".direct109 button.authManage109")
        expect(controls).to_have_count(2)
        for label in ("서비스 토큰 변경", change):
            control = page.get_by_role("button", name=label, exact=True)
            expect(control).to_be_visible()
            assert control.evaluate("""e => {
                const center = node => {
                    const rect = node.getBoundingClientRect()
                    return rect.y + rect.height / 2
                }
                return e.clientHeight <= 52 && e.scrollWidth <= e.clientWidth + 1 &&
                    Math.abs(center(e.querySelector('svg')) - center(e.querySelector('b'))) <= 2
            }"""), (width, label)
        screenshot(page, f"http-token-controls-{width}")
    page.set_viewport_size({"width": 1280, "height": 900})
    button(page, "시험 호출")
    expect_response109(page)
    assert gw.hits == [(True, True)]
    button(page, change)
    expect(value).to_have_value("")
    assert not header.is_editable()
    value.fill(gw.personal)
    button(page, "변경", "dialog.authDialog109")
    expect(modal).to_have_count(0)
    button(page, "시험 호출")
    expect_response109(page)
    assert gw.hits == [(True, True)] * 2
    button(page, "서비스 토큰 변경")
    expect(modal).to_contain_text("다시 등록")
    expect(service).to_have_value("")
    service.fill(gw.service)
    button(page, "변경", "dialog.authDialog109")
    button(page, PORTAL + " 개인 토큰 등록")
    expect(value).to_have_value("")
    value.fill(gw.personal)
    button(page, "연결", "dialog.authDialog109")
    expect(modal).to_have_count(0)
    button(page, "시험 호출")
    expect_response109(page)
    assert gw.hits == [(True, True)] * 3
    (route,) = inspect(page, "connections")["routes"]
    assert route["scheme"] == "bearer" and route["personal_registered"] == [PORTAL]
    output = (
        str(route)
        + page.content()
        + page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        + server.console.read_text(encoding="utf-8")
    )
    assert gw.service not in output and gw.personal not in output
