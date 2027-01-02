"""109 workflow and HTTP authoring, from a blank workspace to a real loopback POST."""

import json
import re

import pytest
from playwright.sync_api import expect

from .test_browser import (
    ADMIN,
    CHROME,
    audit,
    button,
    inspect,
    login,
    screenshot,
    space,
    submit_fixture,
    transport,
)
from .test_browser import app as app
from .test_http109 import gateway109 as gateway109
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def expect_response109(page, timeout=5000):
    """A successful trial opens the response JSON in the request inspector."""
    panel = page.locator(".inspector109")
    tabs = panel.locator(".inspectorTabs109")
    expect(tabs).to_contain_text("HTTP 200", timeout=timeout)
    expect(tabs.get_by_role("button", name="응답", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(panel.locator(".codeview")).to_be_visible()
    expect(page.locator(".report108")).to_have_count(0)
    return panel


def sent_http109(page):
    button(page, "전송한 요청", ".inspector109")
    button(page, "HTTP 원문", ".inspector109")
    return page.locator(".inspector109 .codeview")


def expect_http_tool_editor(page, name):
    expect(page.locator(".toolWorkspace")).to_have_attribute("aria-label", name)
    expect(page.get_by_label("API 이름", exact=True)).to_have_value(name)
    expect(page.locator(".toolBar115 .version115")).to_have_text(re.compile(r"\d+판"))
    button(page, "도구 목록")
    expect(page.locator("dialog.library115 .jump[aria-current=true]")).to_contain_text(name)
    button(page, "닫기", ".library115 .sheetHead")
    button(page, "상세 요청 설정")
    expect(page.locator(".direct109")).to_be_visible()
    expect(page.locator(".saved108")).to_have_count(0)


def expect_save_in_view(page, label):
    # A click would automatically scroll a misplaced action into view.
    save = page.locator(".toolWorkspaceEditor .finish108 button")
    expect(save).to_have_text(label)
    expect(save).to_be_enabled()
    expect(save).to_be_in_viewport(ratio=1)
    assert save.evaluate("""button => {
        const r = button.getBoundingClientRect()
        return [r.top + 2, r.bottom - 2].every(y =>
            button.contains(document.elementFromPoint(r.x + r.width / 2, y)))
    }""")


def test_tool_tab_starts_blank_and_switches_http_editors_without_losing_drafts(app):
    page, server = app
    with transport() as (base, hits):
        url = base + "/checks"
        assert grant(server.data, url, method="GET", scope="none").returncode == 0
        login(page, ADMIN, server.password)
        page.locator("main .bar").wait_for()
        (route,) = inspect(page, "connections")["routes"]

        def register(area):
            api = dict(
                name="구역 점검 " + area,
                service_id=route["id"],
                purpose="구역별 점검 결과를 조회합니다.",
                method="GET",
                url=url + "?area=" + area,
                http101=True,
                request_settings={"timeout": 30},
                fields=[{"path": "assessment", "label": "점검 결과"}],
            )
            return submit_fixture(page, "api_save", api=api)["api"]

        west, north = register("west"), register("north")
        page.reload()
        space(page, "tools")
        button(page, "상세 요청 설정")
        library = page.locator("dialog.library115 .toolLibrary")
        editor = page.locator(".direct109")
        address = editor.get_by_label("HTTP 전체 주소", exact=True)
        expect(library).to_have_count(0)
        expect(address).to_have_value("")
        create = page.locator(".bar .newHttpTool")
        expect(create).to_be_visible()
        expect(page.get_by_role("button", name="새 도구", exact=True)).to_have_count(1)
        expect(page.locator(".bar .open115")).to_be_in_viewport(ratio=1)
        save = page.get_by_role("button", name="도구로 저장", exact=True)
        expect(save).to_be_disabled()
        expect(save).to_be_in_viewport(ratio=1)
        expect(page.locator(".saveBar114")).to_contain_text("API 경로")
        screenshot(page, "http-tools-blank")

        button(page, "도구 목록")
        expect(library).to_be_visible()
        expect(library.locator(".jump[aria-current=true]")).to_have_count(0)
        search = library.locator(".search input")
        search.fill("구역 점검")
        rows = library.locator(".jump")
        expect(rows).to_have_count(2)
        first, second = (rows.filter(has_text=op["name"]) for op in (west, north))
        first.click()
        expect_http_tool_editor(page, west["name"])
        expect(address).to_have_value(west["url"])
        area = editor.get_by_label("area 값", exact=True)
        area.fill("east")
        button(page, "도구 목록")
        second.click()
        button(page, "취소", ".confirmation")
        expect(library.locator(".jump[aria-current=true]")).to_contain_text(west["name"])
        expect(area).to_have_value("east")
        second.click()
        button(page, "이동", ".confirmation")
        expect_http_tool_editor(page, north["name"])
        expect(address).to_have_value(north["url"])
        button(page, "도구 목록")
        expect(search).to_have_value("구역 점검")
        button(page, "닫기", ".library115 .sheetHead")
        assert not hits

        create.click()
        button(page, "상세 요청 설정")
        expect(address).to_have_value("")
        button(page, "도구 목록")
        expect(library.locator(".jump[aria-current=true]")).to_have_count(0)
        first.click()
        expect_http_tool_editor(page, west["name"])
        expect(area).to_have_value("west")
        area.fill("east")
        button(page, "시험 호출")
        expect(expect_response109(page).locator(".codeview")).to_contain_text("보전 완료")
        screenshot(page, "http-tools-edit")
        button(page, "수정 내용 저장")
        button(page, "변경 저장", ".save108")
        button(page, "도구 보기", ".saved108")
        expect_http_tool_editor(page, west["name"])
        expect(area).to_have_value("east")
        saved = {op["id"]: op for op in inspect(page, "catalog")["api_catalog"]["apis"]}
        assert saved[west["id"]]["version"] == 2 and saved[west["id"]]["url"] == url + "?area=east"
        assert saved[north["id"]]["version"] == 1 and saved[north["id"]]["url"] == north["url"]
        create.click()
        button(page, "상세 요청 설정")
        page.set_viewport_size({"width": 320, "height": 640})
        expect(editor.get_by_role("button", name="헤더 추가", exact=True)).to_be_visible()
        page.set_viewport_size({"width": 1366, "height": 768})
        address.fill(url + "?plantId=K01&area=west")
        expect(editor.get_by_text("인증", exact=True)).to_be_visible()
        button(page, "헤더 추가")
        expect(editor.get_by_label("헤더 값 1", exact=True)).to_be_visible()
        assert hits == [("/checks", {"area": ["east"]})]


def test_enroll_post_from_new_task_and_publish(app, gateway109):
    page, server = app
    g = gateway109
    page.set_viewport_size({"width": 1366, "height": 820})
    login(page, ADMIN, server.password)
    space(page, "guide")
    button(page, "절차 등록")
    button(page, "전체 그래프")
    page.get_by_label("절차 이름", exact=True).fill("설비 위치 확인")
    page.get_by_label("첫 작업 이름", exact=True).fill("장비 조회")
    button(page, "첫 작업에 새 API 연결")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(g.url)
    for label in ("토큰 등록", "연결 관리", "내 인증 헤더", "다른 인증 방식"):
        expect(page.get_by_role("button", name=label, exact=True)).to_have_count(0)
    button(page, "서비스 토큰 등록", ".authBlock109")
    panel = page.locator("dialog.authDialog109")
    token = page.get_by_label("서비스 토큰", exact=True)
    expect(token).to_be_focused()
    expect(token).to_have_attribute("type", "password")
    expect(panel).to_contain_text("HTTP는 토큰을 암호화하지 않아요.")
    expect(panel.locator('input[type="checkbox"]')).to_have_count(0)
    expect(panel.locator("input[type=password]:visible")).to_have_count(1)
    expect(panel.get_by_role("button", name="다른 인증 방식", exact=True)).to_be_visible()
    read = page.get_by_role("radio", name="조회 전용", exact=True)
    expect(read).not_to_be_checked()
    expect(page.get_by_role("radio", name="등록·수정", exact=True)).not_to_be_checked()
    audit(page, "grant109")
    commands = []
    page.on(
        "request", lambda req: commands.append(req.post_data or "") if req.url.endswith("/api/command") else None
    )
    token.fill(g.secret)
    token.press("Enter")
    expect(panel).to_be_visible()
    assert not inspect(page, "connections")["routes"] and not g.hits
    read.check()
    button(page, "다른 인증 방식", ".authDialog109")
    expect(read).to_be_checked()
    expect(token).to_have_value("")
    token.fill(g.secret)
    page.get_by_label("연결 이름", exact=True).fill("업무 조회")
    screenshot(page, "enrollment109")
    button(page, "연결", ".simpleToken")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    expect(page.locator(".authBlock109")).to_contain_text("HTTP는 토큰을 암호화하지 않아요.")
    expect(page.locator(".authBlock109")).not_to_contain_text("업무 조회")
    expect(page.locator(".pick109 select")).to_have_count(0)
    assert any(r["name"] == "업무 조회" for r in inspect(page, "connections")["routes"])
    assert not g.hits
    content = {
        "dbId": "TEST",
        "params": {"ids": "UU-01,UU-02"},
        "columns": ["machine", "section", "label", "level", "line", "active"],
        "timeoutSeconds": 60,
        "limit": 100,
    }
    button(page, "JSON 추가")
    page.get_by_label("요청 본문 JSON", exact=True).fill(json.dumps(content))
    button(page, "값 연결")
    expect(page.locator(".binding109")).to_have_count(10)
    expect(page.get_by_label("columns[5] 값의 출처", exact=True)).to_have_value("fixed")
    page.get_by_label("params.ids 값의 출처", exact=True).select_option("user")
    page.get_by_label("params.ids 표시 이름", exact=True).fill("설비 번호")
    screenshot(page, "settings109")
    button(page, "시험 호출")
    response = expect_response109(page, timeout=12000)
    expect(response.locator(".codeview")).to_contain_text("rowCount")
    expect(response.locator(".inspectorTabs109 .sum108")).to_have_text("2건")
    expect(page.locator(".table108")).to_have_count(0)
    assert g.secret not in page.content()
    button(page, "표로 보기", ".inspector109")
    expect(response.locator(".table108 tbody tr")).to_have_count(2)
    expect(response.locator(".table108 thead th")).to_have_count(6)
    expect(response.locator(".footNote109")).to_contain_text("columns · rows")
    assert g.hits == [(True, False, "application/json", content)]
    screenshot(page, "table109")
    button(page, "원본 JSON", ".inspector109")
    expect(response.locator(".codeview")).to_contain_text("rowCount")
    expect(response.locator(".table108")).to_have_count(0)
    wire = sent_http109(page)
    expect(wire).to_contain_text("Authorization: Bearer •")
    expect(wire).to_contain_text("UU-01")
    assert g.secret not in page.content()
    assert g.secret not in page.evaluate("JSON.stringify([localStorage,sessionStorage])")
    button(page, "응답", ".inspector109")
    expect(response.locator(".codeview")).to_contain_text("rowCount")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("상태 조회 109")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("상태 조회 109")
    assert len(g.hits) == 1
    op = next(o for o in inspect(page, "catalog")["api_catalog"]["apis"] if o["name"] == "상태 조회 109")
    assert json.loads(op["request_settings"]["json"]) == {**content, "params": {"ids": None}}
    (slot,) = op["inputs"]
    assert slot["label"] == "설비 번호"
    assert op["request_settings"]["bindings"] == [{"path": ["params", "ids"], "input": slot["name"]}]
    assert "UU-01" not in str(op)
    button(page, "이 작업에 연결")
    expect(page.locator(".inspector79 .live-result")).to_contain_text("UU-01")
    page.get_by_label("바로 진행", exact=True).check()
    button(page, "작업에 연결", ".inspector79")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("설비 위치 확인")
    page.reload()
    # Wait for the published procedure to be restored before interacting with its toolbar.
    expect(page.locator(".bookTitle")).to_contain_text("설비 위치 확인", timeout=15000)
    button(page, "전체 실행", ".bar")
    page.get_by_label("설비 번호", exact=True).fill("UU-03,UU-04,UU-05")
    button(page, "전체 실행", ".whole89")
    expect(page.locator(".whole89")).to_contain_text("실행 기록에서", timeout=15000)
    assert len(g.hits) == 2 and g.hits[-1] == (
        True,
        False,
        "application/json",
        {**content, "params": {"ids": "UU-03,UU-04,UU-05"}},
    )
    assert g.secret not in str(commands) + page.content() + server.console.read_text(encoding="utf-8")


def test_response_list_selection_in_inspector_is_saved_without_another_call(app, gateway109):
    page, server = app
    page.set_viewport_size({"width": 1366, "height": 768})
    g = gateway109
    g.failure = (
        200,
        {
            "machines": [{"name": "EQ-01"}],
            "events": [{"code": "EVENT-01"}, {"code": "EVENT-02"}],
        },
    )
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(g.url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill(g.secret)
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    button(page, "JSON 추가")
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"params":{"ids":"A1"}}')
    button(page, "시험 호출")
    panel = expect_response109(page)
    expect(panel.locator(".codeview")).to_contain_text("EVENT-02")
    expect(panel).to_contain_text("결과 위치")
    expect(page.get_by_role("region", name="호출 결과", exact=True)).to_have_count(0)
    expect_save_in_view(page, "도구로 저장")
    screenshot(page, "save-after-trial114")
    page.set_viewport_size({"width": 1440, "height": 1130})
    page.locator(".direct109").evaluate("el => {el.scrollTop=0}")
    screenshot(page, "inspector-response109")
    choices = panel.get_by_label("결과 목록", exact=True)
    choices.select_option("machines[]")
    count = panel.locator(".inspectorTabs109 .sum108")
    expect(count).to_have_text("1건")
    button(page, "표로 보기", ".inspector109")
    table = panel.locator(".table108")
    expect(table).to_contain_text("EQ-01")
    choices.select_option("events[]")
    expect(count).to_have_text("2건")
    expect(table.locator("tbody tr")).to_have_count(2)
    expect(table).to_contain_text("EVENT-02")
    expect(table).not_to_contain_text("EQ-01")
    page.evaluate("() => Object.defineProperty(navigator,'clipboard',{value: undefined})")
    button(page, "표 JSON 복사", ".inspector109")
    copied = panel.locator(".manual110 textarea")
    # Table keys preserve the registered field path. The sibling list is not copied.
    assert json.loads(copied.input_value()) == [
        {"events[].code": "EVENT-01"},
        {"events[].code": "EVENT-02"},
    ]
    copied.press("Escape")
    screenshot(page, "inspector-table109")
    button(page, "응답 크게 보기", ".inspector109")
    expanded = page.get_by_role("dialog", name="응답", exact=True)
    expect(expanded.locator(".table108")).to_contain_text("EVENT-02")
    page.keyboard.press("Escape")
    expect(expanded).to_have_count(0)
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(color_scheme="dark")
    panel.scroll_into_view_if_needed()
    assert page.locator(".direct109").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
    assert panel.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
    screenshot(page, "inspector-mobile109")
    button(page, "원본 JSON", ".inspector109")
    expect(choices).to_have_value("events[]")
    expect(panel.locator(".codeview")).to_contain_text("EQ-01")
    expect_save_in_view(page, "도구로 저장")
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("이벤트 조회")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("이벤트 조회")
    op = next(o for o in inspect(page, "catalog")["api_catalog"]["apis"] if o["name"] == "이벤트 조회")
    assert op["result_path"] == "events[]"
    assert [f["path"] for f in op["fields"]] == ["events[].code"]
    assert len(g.hits) == 1


def test_compact_https_token_enter_and_exact_route(app, gateway109):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    address = page.get_by_label("HTTP 전체 주소", exact=True)
    method = page.get_by_label("HTTP 요청 방식", exact=True)
    url = gateway109.url.replace("http://", "https://")
    address.fill(url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    panel = page.locator("dialog.authDialog109")
    expect(panel.locator(".authWarning109")).to_have_count(0)
    expect(panel.locator("input[type=password]:visible")).to_have_count(1)
    token = page.get_by_label("서비스 토큰", exact=True)
    token.fill("Bearer ")
    token.press("Enter")
    expect(panel.get_by_role("alert")).to_contain_text("토큰 값")
    assert not inspect(page, "connections")["routes"]
    token.fill("Bearer " + gateway109.secret)
    token.press("Enter")
    identity = page.locator(".authBlock109")
    expect(identity).to_contain_text("연결됨")
    (route,) = inspect(page, "connections")["routes"]
    assert route["origin"] + route["path"] == url and route["method"] == "GET"
    assert route["kind"] == "service" and route["scheme"] == "bearer"
    assert gateway109.secret not in str(route) + page.content()
    for changed in (url + "/other", gateway109.url):
        address.fill(changed)
        expect(identity).not_to_contain_text("연결됨")
        address.fill(url)
        expect(identity).to_contain_text("연결됨")
    method.select_option("POST")
    expect(identity).not_to_contain_text("연결됨")
    method.select_option("GET")
    expect(identity).to_contain_text("연결됨")
    button(page, "서비스 토큰 변경", ".authBlock109")
    button(page, "연결 해제", ".authDialog109")
    button(page, "연결 해제 확인", ".authDialog109")
    expect(identity).to_contain_text("인증 필요")
    assert not inspect(page, "connections")["routes"][0]["ready"]
    assert not gateway109.hits


def test_direct_screen_small_window(app, gateway109):
    page, server = app
    g = gateway109
    assert grant(server.data, g.url).returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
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
    button(page, "서비스 토큰 등록", ".authBlock109")
    expect(page.locator(".authDialog109")).to_be_visible()
    assert page.locator(".authDialog109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    expect(page.get_by_role("radio", name="조회 전용", exact=True)).to_have_count(0)
    screenshot(page, "small109")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    button(page, "서비스 토큰 등록 닫기", ".authDialog109")
    button(page, "JSON 추가")
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"params":{"ids":"K"}}')
    button(page, "값 연결")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    audit(page, "compact109")
    assert not g.hits


def test_probe_shows_safe_provider_error_and_clears_it_on_retry(app, gateway109):
    page, server = app
    page.set_viewport_size({"width": 1366, "height": 760})
    g = gateway109
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(g.url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    page.get_by_label("서비스 토큰", exact=True).fill(g.secret)
    button(page, "연결", ".authDialog109")
    button(page, "JSON 추가")
    body = page.get_by_label("요청 본문 JSON", exact=True)
    sample = '{"params":{"ids":"A1"}}'
    body.fill(sample)

    message = "쿼리가 없거나 권한이 없습니다. : demo_lookup"
    g.failure = (404, {"code": "NOT_FOUND", "error": message, "debug": "private-debug-data"})
    with page.expect_response(lambda response: response.url.endswith("/api/command")) as failed:
        button(page, "시험 호출")
    alert = page.locator(".direct109 [role=alert]")
    expect(alert).to_contain_text("HTTP 404")
    expect(alert).to_contain_text("NOT_FOUND")
    expect(alert).to_contain_text(message)
    expect(alert).to_be_in_viewport(ratio=0.99)
    assert failed.value.status == 400 and failed.value.json()["result"]["http_status"] == 404
    assert "private-debug-data" not in failed.value.text() + page.content()
    expect(body).to_have_value(sample)
    screenshot(page, "provider-error109")

    g.failure = (404, {"error": "Bearer " + g.secret})
    with page.expect_response(lambda response: response.url.endswith("/api/command")) as unsafe:
        button(page, "시험 호출")
    expect(alert).to_contain_text("HTTP 404")
    expect(alert).not_to_contain_text(message)
    assert g.secret not in unsafe.value.text() + page.content()

    g.failure = None
    button(page, "시험 호출")
    expect_response109(page)
    expect(alert).to_have_count(0)
    assert len(g.hits) == 3 and all(hit[-1] == json.loads(sample) for hit in g.hits)


def test_fix_unauthorized_rotate_and_edit_without_a_duplicate_tool(app, gateway109):
    page, server = app
    g = gateway109
    assert grant(server.data, g.url).returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("허용된 API 주소 선택", exact=True).select_option(index=1)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill("rejected-temporary-value")
    button(page, "연결", ".authDialog109")
    button(page, "JSON 추가")
    body = page.get_by_label("요청 본문 JSON", exact=True)
    body.fill('{"params":{"ids":"U"},"limit":5}')
    button(page, "시험 호출")
    expect(page.locator(".direct109 [role=alert]").first).to_contain_text("401")
    assert len(g.hits) == 1 and not g.hits[0][0]
    button(page, "서비스 토큰 변경", ".authBlock109")
    expect(page.get_by_label("서비스 토큰", exact=True)).to_have_value("")
    page.get_by_label("서비스 토큰", exact=True).fill("Bearer " + g.secret)
    button(page, "변경", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("Bearer")
    button(page, "시험 호출")
    expect_response109(page)
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("재호출 검증")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, "재호출 검증")
    api = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "재호출 검증")
    assert api["version"] == 1
    expect(body).to_be_visible()
    assert json.loads(body.input_value()) == {"params": {"ids": "U"}, "limit": 5}
    body.fill('{"params":{"ids":"V"},"limit":invalid}')
    button(page, "시험 호출")
    alert = page.locator(".direct109 [role=alert]")
    expect(body).to_be_focused()
    expect(alert).to_have_count(1)
    expect(alert).to_contain_text("JSON")
    expect(alert).to_be_in_viewport(ratio=0.99)
    expect(body).to_have_attribute("aria-invalid", "true")
    expect(body).to_have_attribute("aria-describedby", alert.get_attribute("id"))
    assert len(g.hits) == 2
    body.fill('{"params":{"ids":"V"},"limit":7}')
    expect(alert).to_have_count(0)
    expect(body).not_to_have_attribute("aria-invalid", "true")
    button(page, "시험 호출")
    expect_response109(page)
    button(page, "수정 내용 저장")
    button(page, "변경 저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("재호출 검증")
    same = [t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "재호출 검증"]
    assert len(same) == 1 and same[0]["id"] == api["id"] and same[0]["version"] == 2
    assert len(g.hits) == 3 and g.hits[-1][-1] == {"params": {"ids": "V"}, "limit": 7}
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, "재호출 검증")
    page.locator("button.profile:visible,button.topAccount:visible").first.click()
    page.locator(".members109 summary").click()
    page.locator(".members109>button").first.click()
    expect(page.locator(".members109 .accountTarget109")).to_contain_text("POST " + g.url)
    page.get_by_label("사용자 증명", exact=True).fill(g.proof)
    button(page, "증명 저장")
    expect(page.locator(".members109")).to_contain_text("증명을 저장")
    assert g.proof not in page.content() and g.secret not in page.content()
    assert len(g.hits) == 3


def test_same_post_address_creates_separate_tools_and_edits_only_the_selected_one(app, gateway109):
    page, server = app
    g = gateway109
    assert grant(server.data, g.url).returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    body = page.get_by_label("요청 본문 JSON", exact=True)

    def tools():
        return {
            op["id"]: op
            for op in inspect(page, "catalog")["api_catalog"]["apis"]
            if op["method"] == "POST" and op["url"] == g.url
        }

    def save_new(name, machine, enroll=False):
        page.get_by_label("허용된 API 주소 선택", exact=True).select_option(index=1)
        if enroll:
            button(page, "서비스 토큰 등록", ".authBlock109")
            page.get_by_label("서비스 토큰", exact=True).fill(g.secret)
            button(page, "연결", ".authDialog109")
        expect(page.locator(".authBlock109")).to_contain_text("연결됨")
        button(page, "JSON 추가")
        body.fill(json.dumps({"params": {"ids": machine}}))
        button(page, "시험 호출")
        expect_response109(page)
        button(page, "도구로 저장")
        page.get_by_label("도구 이름", exact=True).fill(name)
        button(page, "저장", ".save108")
        button(page, "도구 보기", ".saved108")
        expect_http_tool_editor(page, name)

    save_new("설비 A 조회", "A", enroll=True)
    (first,) = tools().values()
    assert first["version"] == 1 and json.loads(first["request_settings"]["json"]) == {"params": {"ids": "A"}}
    button(page, "새 도구", ".bar")
    button(page, "상세 요청 설정")
    save_new("설비 B 조회", "B")
    before = tools()
    assert before[first["id"]] == first
    (second_id,) = before.keys() - {first["id"]}
    assert before[second_id]["version"] == 1 and before[second_id]["service_id"] == first["service_id"]
    for name, machine in [("설비 A 조회", "A"), ("설비 B 조회", "B")]:
        button(page, "도구 목록")
        page.locator(".toolLibrary .jump").filter(has_text=name).click()
        expect_http_tool_editor(page, name)
        assert json.loads(body.input_value()) == {"params": {"ids": machine}}
    assert len(g.hits) == 2
    expect(body).to_be_visible()
    assert json.loads(body.input_value()) == {"params": {"ids": "B"}}
    body.fill('{"params":{"ids":"C"}}')
    button(page, "시험 호출")
    expect_response109(page)
    button(page, "수정 내용 저장")
    button(page, "변경 저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("설비 B 조회")
    after = tools()
    assert after.keys() == before.keys() and after[first["id"]] == first
    assert after[second_id]["version"] == 2
    assert json.loads(after[second_id]["request_settings"]["json"]) == {"params": {"ids": "C"}}
    assert [hit[-1]["params"]["ids"] for hit in g.hits] == ["A", "B", "C"]


def open_legacy_http(page, server, method, url, **contract):
    assert grant(server.data, url.partition("?")[0], method=method, scope="none").returncode == 0
    login(page, ADMIN, server.password)
    space(page, "tools")
    (route,) = inspect(page, "connections")["routes"]
    api = dict(service_id=route["id"], method=method, url=url, http101=True, **contract)
    created = submit_fixture(page, "api_save", api=api)["api"]
    original = only_route_tool(page, created)
    assert original["version"] == 1 and "request_settings" not in original
    page.goto(server.origin + "/tools?tool=" + original["id"])
    expect_http_tool_editor(page, original["name"])
    expect(page.locator(".authBlock109")).to_contain_text("인증 없이 허용")
    expect(page.get_by_label("HTTP 요청 방식", exact=True)).to_have_value(method)
    assert only_route_tool(page, original) == original
    return original


def only_route_tool(page, original):
    apis = inspect(page, "catalog")["api_catalog"]["apis"]
    (tool,) = [op for op in apis if op["service_id"] == original["service_id"]]
    assert tool["id"] == original["id"]
    return tool


def save_and_reopen_legacy_http(page, original):
    button(page, "수정 내용 저장")
    expect(page.locator(".save108")).to_be_visible()
    assert only_route_tool(page, original) == original
    button(page, "변경 저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(original["name"])
    button(page, "도구 보기", ".saved108")
    expect_http_tool_editor(page, original["name"])
    saved = only_route_tool(page, original)
    assert saved["version"] == saved["revision"] == 2
    assert saved["request_settings"] and saved["purpose"] == original["purpose"]
    return saved


def test_tool_workspace_preserves_edits_across_usage_mobile_and_revision_changes(app):
    page, server = app
    with transport() as (base, hits):
        original = open_legacy_http(
            page,
            server,
            "GET",
            base + "/checks?area=west",
            name="설비 작업장 정기 점검 결과 조회",
            purpose="선택한 구역의 점검 결과를 확인합니다.",
            inputs=[{"name": "plant", "label": "공장", "in": "query", "required": True}],
            fields=[{"path": "assessment", "label": "점검 결과"}],
        )
        editor = page.locator(".toolWorkspace")
        area = editor.get_by_label("area 값", exact=True)
        plant = editor.get_by_label("공장 값", exact=True)
        area.fill("east")
        plant.fill("P03")
        toolbar = page.locator(".toolBar115")
        preview = editor.get_by_role("button", name="실행 화면 미리보기", exact=True)
        expect(preview).to_be_visible()
        expect(toolbar.get_by_role("button", name="실행 화면 미리보기")).to_have_count(0)
        preview.click()
        dialog = page.get_by_role("dialog", name="도구 실행 미리보기")
        dialog.get_by_label("공장", exact=True).fill("P07")
        button(page, "요청 확인", ".runPreview109")
        expect(dialog).to_contain_text("P07")
        button(page, "도구 등록으로", ".runPreview109")
        expect(plant).to_have_value("P03")
        assert not hits
        toolbar.get_by_role("button", name="게시본 사용 위치").click()
        locations = page.get_by_role("dialog", name=original["name"] + " · 사용 위치")
        expect(locations).to_contain_text("0개 절차")
        expect(locations).to_contain_text("업무절차에 연결")
        locations.locator("summary").filter(has_text="입출력 명세").click()
        expect(locations.locator(".apiSpec")).to_contain_text("공장")
        button(page, "닫기", ".sheetHead")
        expect(plant).to_have_value("P03")
        for width in (1280, 1024, 801, 800, 390, 320):
            page.set_viewport_size({"width": width, "height": 850})
            host = page.locator("main .bar")
            expect(host.get_by_role("button", name="새 도구", exact=True)).to_be_visible()
            expect(page.get_by_role("button", name="새 도구", exact=True)).to_have_count(1)
            expect(preview).to_be_visible()
            assert editor.evaluate(
                """node => [node, document.querySelector('.toolBar115'), node.querySelector('.direct109'),
                document.querySelector('main .bar')].every(e => e.scrollWidth <= e.clientWidth + 1)"""
            ), width
            expect(host.locator(".open115")).to_be_in_viewport(ratio=1)
            expect(toolbar.get_by_role("button", name="게시본 사용 위치")).to_be_in_viewport(ratio=1)
            expect(editor).to_have_attribute("aria-label", original["name"])
            if width == 390:
                screenshot(page, "http-tools-mobile")
        button(page, "새 도구", ".bar")
        button(page, "취소", ".confirmation")
        expect(plant).to_have_value("P03")
        button(page, "도구 목록", ".bar")
        page.locator(".toolLibrary .jump").filter(has_text="설비 상태 조회").first.click()
        button(page, "취소", ".confirmation")
        page.keyboard.press("Escape")
        expect(area).to_have_value("east")
        page.set_viewport_size({"width": 1440, "height": 960})
        changed = submit_fixture(
            page, "api_save", original["revision"], api={**original, "name": "다른 창에서 저장한 이름"}
        )["api"]
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(editor).to_contain_text("최신판 열기")
        expect(plant).to_have_value("P03")
        expect(area).to_have_value("east")
        button(page, "최신판 열기")
        button(page, "이동", ".confirmation")
        expect_http_tool_editor(page, changed["name"])
        expect(plant).to_have_value("")
        expect(area).to_have_value("west")
        button(page, "삭제", ".toolBar115")
        expect(page.locator(".reviewBody115")).to_contain_text(changed["name"])
        button(page, "취소", ".reviewActions115")
        expect(area).to_have_value("west")
        button(page, "삭제", ".toolBar115")
        button(page, "도구 삭제", ".reviewActions115")
        expect(page.locator(".deleteNotice")).to_contain_text("삭제했습니다")
        button(page, "도구 목록")
        expect(page.locator(".toolLibrary")).not_to_contain_text(changed["name"])
        assert not hits


def test_legacy_http_get_preserves_the_separate_query_input_in_the_direct_editor(app):
    page, server = app
    with transport() as (base, hits):
        original = open_legacy_http(
            page,
            server,
            "GET",
            base + "/checks?area=west",
            name="기존 점검 조회",
            purpose="공장별 점검 결과를 조회합니다.",
            inputs=[
                {"name": "plantId", "wire_name": "plant", "label": "대상 공장", "in": "query", "required": True}
            ],
            fields=[{"path": "assessment", "label": "점검 결과"}],
        )
        # The original URL holds only a fixed condition. The input lives in the specification.
        area = page.get_by_label("area 값", exact=True)
        plant = page.get_by_label("대상 공장 값", exact=True)
        source = page.get_by_label("대상 공장 사용 방식", exact=True)
        expect(area).to_have_value("west")
        expect(source).to_have_value("variable")
        expect(plant).to_have_value("")
        area.fill("east")
        plant.fill("D1")
        assert not hits
        button(page, "시험 호출")
        expect(expect_response109(page).locator(".codeview")).to_contain_text("보전 완료")
        assert hits == [("/checks", {"area": ["east"], "plant": ["D1"]})]
        screenshot(page, "legacy-http-get-response")
        saved = save_and_reopen_legacy_http(page, original)
        assert saved["url"] == base + "/checks?area=east"
        assert saved["inputs"] == original["inputs"]
        expect(area).to_have_value("east")
        expect(source).to_have_value("variable")
        expect(plant).to_have_value("")
        assert len(hits) == 1


@pytest.mark.parametrize(("width", "height"), [(1366, 768), (390, 844)])
def test_legacy_http_post_keeps_nested_input_dynamic_after_edit_and_reopen(app, provider, width, height):
    page, server = app
    base, hits = provider
    original = open_legacy_http(
        page,
        server,
        "POST",
        base + "/analyze",
        name="기존 설비 분석",
        purpose="선택한 설비를 분석합니다.",
        read_only_post=True,
        inputs=[
            {"name": "deviceIds", "wire_name": "params.ids", "label": "설비 번호", "in": "body", "required": True}
        ],
        result_path="items[]",
        fields=[{"path": "items[].code", "label": "분석 코드"}],
    )
    page.set_viewport_size({"width": width, "height": height})
    body = page.get_by_label("요청 본문 JSON", exact=True)
    expect(body).to_be_visible()
    assert "ids" in json.loads(body.input_value())["params"]
    sample = {"params": {"ids": "EQ-104,EQ-107"}, "limit": 5}
    body.fill(json.dumps(sample))
    button(page, "값 연결 1", ".composerBody109")
    source = page.get_by_label("params.ids 값의 출처", exact=True)
    alias = page.get_by_label("params.ids 표시 이름", exact=True)
    expect(source).to_have_value("user")
    expect(alias).to_have_value("설비 번호")
    assert not hits
    button(page, "시험 호출")
    expect(expect_response109(page).locator(".codeview")).to_contain_text("E104")
    expect_save_in_view(page, "수정 내용 저장")
    ((path, content_type, raw),) = hits
    assert path == "/ems/analyze" and content_type == "application/json" and json.loads(raw) == sample
    screenshot(page, "legacy-http-post-response" if width == 1366 else "legacy-http-post-mobile")
    page.set_viewport_size({"width": 1366, "height": 768})
    saved = save_and_reopen_legacy_http(page, original)
    (slot,) = saved["inputs"]
    assert slot["name"] == "deviceIds" and slot["label"] == "설비 번호"
    assert "EQ-104" not in str(saved)
    expect(body).to_be_visible()
    restored = json.loads(body.input_value())
    assert restored["limit"] == 5 and restored["params"]["ids"] in ("", None)
    button(page, "값 연결 1", ".composerBody109")
    expect(source).to_have_value("user")
    expect(alias).to_have_value("설비 번호")
    assert len(hits) == 1


def test_pasted_openapi_can_enroll_the_exact_same_service(app, provider):
    from .test_browser_openapi107 import paste
    from .test_openapi107 import inspection, post

    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기")
    button(page, "예시와 결과 열 설정")
    doc = inspection()
    doc["servers"] = [{"url": base}]
    doc["paths"] = {"/analyze": {"post": post(doc)}}
    paste(page, json.dumps(doc, ensure_ascii=False))
    button(page, "도구 설정에 적용")
    button(page, "토큰 등록", ".imported109")
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    page.get_by_label("서비스 토큰", exact=True).fill("temporary-service-for-document-only")
    button(page, "연결", ".simpleToken")
    expect(page.locator(".imported109")).to_contain_text("Bearer")
    assert not hits
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    assert len(hits) == 1
    assert "temporary-service-for-document-only" not in page.content()


def test_literal_address_needs_no_variables_or_authentication(app):
    page, server = app
    with transport() as (base, hits):
        login(page, ADMIN, server.password)
        space(page, "tools")
        button(page, "상세 요청 설정")
        editor = page.locator(".direct109")
        expect(editor.locator(".under108, .fileTrial109, .getBody109, .composerBody109")).to_have_count(0)
        for label in ("요청 설정", "파일 첨부", "연결 관리", "내 인증 헤더", "상세 등록", "실행 화면 미리보기"):
            expect(editor.get_by_role("button", name=label, exact=True)).to_have_count(0)
        method = page.get_by_label("HTTP 요청 방식", exact=True)
        method.select_option("POST")
        expect(
            editor.locator(".composerBody109").get_by_role("button", name="파일 추가", exact=True)
        ).to_be_visible()
        screenshot(page, "clean109-new")
        method.select_option("GET")
        page.get_by_label("HTTP 전체 주소", exact=True).fill(base + "/checks?plant=C3")
        button(page, "서비스 토큰 등록", ".authBlock109")
        button(page, "다른 인증 방식", ".authDialog109")
        page.get_by_label("사용 범위", exact=True).select_option("none")
        expect(page.get_by_label("서비스 토큰", exact=True)).to_have_count(0)
        button(page, "연결", ".simpleToken")
        expect(page.locator(".enroll109")).to_have_count(0)
        expect(page.locator(".authBlock109")).to_contain_text("인증 없이 허용")
        expect(page.locator(".authBlock109 button")).to_have_count(0)
        expect(page.get_by_role("button", name="개인 토큰 추가", exact=True)).to_have_count(0)
        assert not hits
        (route,) = inspect(page, "connections")["routes"]
        assert route["origin"] == base and route["path"] == "/checks" and route["kind"] == "none"
        expect(editor.get_by_text("조회 조건", exact=True)).to_be_visible()
        source = page.get_by_label("plant 사용 방식", exact=True)
        source.select_option("variable")
        expect(editor.get_by_role("button", name="실행 화면 미리보기", exact=True)).to_be_visible()
        expect(editor.get_by_role("button", name="새로 작성", exact=True)).to_have_count(0)
        source.select_option("fixed")
        button(page, "항목별", ".inspector109")
        timeout = page.get_by_label("응답 대기 시간 초", exact=True)
        expect(timeout).to_have_value("75")
        expect(timeout).to_have_attribute("max", "600")
        timeout.fill("601")
        button(page, "JSON 보기", ".inspector109")
        button(page, "시험 호출")
        expect(timeout).to_be_focused()
        assert not hits
        timeout.fill("600")
        button(page, "시험 호출")
        panel = expect_response109(page)
        expect(panel.locator(".codeview")).to_contain_text("보전 완료")
        button(page, "표로 보기", ".inspector109")
        expect(panel.locator(".table108")).to_contain_text("보전 완료")
        assert hits == [("/checks", {"plant": ["C3"]})]
        button(page, "도구로 저장")
        page.get_by_label("도구 이름", exact=True).fill("고정 주소 조회")
        button(page, "저장", ".save108")
        expect(page.locator(".saved108")).to_contain_text("고정 주소 조회")
        op = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "고정 주소 조회")
        assert op["request_settings"]["timeout"] == 600
        assert op["inputs"] == [] and op["url"].endswith("/checks?plant=C3") and len(hits) == 1
        button(page, "도구 보기", ".saved108")
        expect_http_tool_editor(page, "고정 주소 조회")
        button(page, "항목별", ".inspector109")
        expect(timeout).to_have_value("600")
        assert len(hits) == 1


def test_approval_never_reuses_a_personal_secret_or_sends_a_write_on_save(app, gateway109):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(gateway109.url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_role("radio", name="등록·수정", exact=True).check()
    button(page, "다른 인증 방식", ".authDialog109")
    scope = page.get_by_label("사용 범위", exact=True)
    scope.select_option("personal")
    page.get_by_label("개인 토큰", exact=True).fill(gateway109.secret)
    page.get_by_label("추가 사용자 이메일").fill("member@example.test")
    scope.select_option("service")
    expect(page.get_by_label("추가 사용자 이메일")).to_have_value("")
    expect(page.get_by_label("서비스 토큰", exact=True)).to_have_value("")
    expect(page.locator(".simpleToken input[type=checkbox]")).to_have_count(0)
    page.set_viewport_size({"width": 360, "height": 800})
    page.emulate_media(color_scheme="dark")
    email = page.get_by_label("추가 사용자 이메일")
    email.fill("missing@example.test")
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    screenshot(page, "mobile-grant109")
    page.get_by_label("서비스 토큰", exact=True).fill(gateway109.secret)
    button(page, "연결", ".simpleToken")
    expect(page.locator(".enroll109 [role=alert]")).to_contain_text("이메일")
    assert not inspect(page, "connections")["routes"]
    email.fill("")
    button(page, "연결", ".simpleToken")
    expect(page.locator(".enroll109")).to_have_count(0)
    (route,) = inspect(page, "connections")["routes"]
    assert route["kind"] == "service" and not route["read"] and not gateway109.hits
    expect(page.locator(".call108")).to_contain_text("미리보기")
    button(page, "미리보기", ".direct109")
    panel = page.locator(".inspector109")
    expect(panel).to_contain_text("외부에 전송하지 않았습니다.")
    expect(panel.get_by_role("button", name="보낼 요청", exact=True)).to_have_attribute("aria-pressed", "true")
    button(page, "HTTP 원문", ".inspector109")
    expect(panel.locator(".codeview")).to_contain_text("POST /api/queries/assets/run HTTP/1.1")
    expect(panel.locator(".codeview")).to_contain_text("Authorization: Bearer •")
    expect(page.locator(".report108")).to_have_count(0)
    assert gateway109.secret not in page.content() and not gateway109.hits


@pytest.mark.parametrize("combined", [False, True])
def test_import_header_key_selects_scheme_without_submitting_a_secret(app, gateway109, combined):
    from .test_browser_openapi107 import paste
    from .test_openapi107 import inspection, post

    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기")
    button(page, "예시와 결과 열 설정")
    doc = inspection()
    # The example.test domain is reserved for offline practice and never accepts credentials.
    doc["servers"] = [{"url": gateway109.url.split("/api/", 1)[0]}]
    doc["components"]["securitySchemes"]["headerKey"] = {"type": "apiKey", "in": "header", "name": "X-Auth"}
    post(doc)["security"] = [{"headerKey": [], "bearerAuth": []} if combined else {"headerKey": []}]
    paste(page, json.dumps(doc, ensure_ascii=False))
    button(page, "도구 설정에 적용")
    button(page, "토큰 등록", ".imported109")
    if combined:
        expect(page.get_by_label("인증 방식", exact=True)).to_have_value("bearer")
        expect(page.get_by_label("추가 인증 헤더 이름 1", exact=True)).to_have_value("X-Auth")
        expect(page.get_by_label("추가 인증 헤더 값 1", exact=True)).to_have_value("")
    else:
        expect(page.get_by_label("인증 방식", exact=True)).to_have_value("apikey")
        expect(page.get_by_label("API 키 헤더 이름")).to_have_value("X-Auth")
    expect(page.locator("#credential109")).to_have_value("")
    button(page, "토큰 등록 닫기", ".simpleToken")
    assert not inspect(page, "connections")["routes"] and not gateway109.hits
