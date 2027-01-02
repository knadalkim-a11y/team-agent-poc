"""The integrated 81 home, live navigation and local API use the deployed application."""

import re
from urllib.parse import urlsplit

import pytest
from playwright.sync_api import expect

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    end_selected,
    inspect,
    login,
    manual_session,
    open_manual_registration,
    screenshot,
)
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def destinations(menu, current):
    links = menu.get_by_role("link")
    expect(links).to_have_text(["업무 지도", "업무 절차", "실행 기록", "도구"])
    expect(menu.locator('a[aria-current="page"]')).to_have_text(current)
    assert menu.evaluate("""el => {
        const boxes = Array.from(el.querySelectorAll('a.spaceLink,button')).map(n=>n.getBoundingClientRect())
        return boxes.every((box, i)=> box.x >= 0 && box.right <= innerWidth + 1 &&
            box.width >= 24 && box.height >= 24 && (!i || boxes[i-1].right <= box.x + 1))
    }""")


def test_late_procedure_screen_does_not_replace_the_selected_menu(app):
    page, server = app
    delayed = []
    module = re.compile(r"/assets/Guide-[^/]+\.js$")
    page.route(module, delayed.append)
    with page.expect_request(module):
        login(page, ADMIN, server.password)
    tools = page.locator(".rail [data-space=tools]")
    tools.click()
    button(page, "도구 목록", ".bar")
    expect(page.locator("dialog.library115 .jump").first).to_be_visible()
    assert len(delayed) == 1
    with page.expect_request_finished(lambda request: module.search(request.url) is not None):
        delayed.pop().continue_()
    expect(tools).to_have_attribute("aria-current", "page")
    expect(page.locator("dialog.library115 .jump").first).to_be_visible()
    button(page, "닫기", ".library115 .sheetHead")
    page.locator(".rail [data-space=guide]").click()
    expect(page.locator('[aria-label="업무 절차 목록"] .jump').filter(has_text="설비 이상 점검")).to_be_visible()
    assert not delayed
    assert not inspect(page, "graph")["runs"]


def test_integrated_home_run_resume_and_history(app):
    page, server = app
    page.set_viewport_size({"width": 1366, "height": 768})
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(page.locator(".bookTitle")).to_have_text("설비 이상 점검")
    assert urlsplit(page.url).path == "/procedures"
    expect(page.locator(".rail")).to_be_visible()
    expect(page.locator(".library .jump")).to_have_count(6)
    expect(page.locator(".structure .jobRow")).to_have_count(5)
    flow = page.locator(".publishedPaths")
    expect(flow.locator(".join100")).to_contain_text("3개 경로 합류")
    expect(flow.locator(".edgeChip100[data-from100=lookup]")).to_have_count(3)
    expect(flow).to_contain_text("가동 상태 = 이상")
    assert not inspect(page, "graph")["runs"]
    screenshot(page, "workspace81-home")
    button(page, "GSOP 읽기")
    expect(page.locator(".reader")).to_contain_text("점검 결과 기록")
    button(page, "GSOP 닫기")
    expect(flow).to_be_visible()
    manual_session(page)
    button(page, "업무 시작")
    execute = page.get_by_role("button", name="연결된 API 실행", exact=True)
    expect(execute).to_be_disabled()
    expect(page.locator(".aFoot")).to_contain_text("입력 필요")
    choice = page.get_by_label("설비 ID *", exact=True)
    choice.fill("EQ-0007")
    expect(choice).to_have_value("EQ-0007")
    expect(execute).to_be_disabled()
    button(page, "입력 저장")
    expect(execute).to_be_enabled()
    screenshot(page, "workspace81-input")
    execute.click()
    expect(page.locator(".c71-result")).to_contain_text("EQ-0007")
    expect(page.locator(".livePath78")).to_contain_text("가동 상태 = 이상")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".liveDetail81 h2")).to_contain_text("알람 원인과 조치 방법 조회")
    expect(page.locator(".runtime81")).to_contain_text("1 / 3 완료 · 다른 경로 2")
    expect(page.locator(".workDetail81")).to_contain_text("설비 ID 1건")
    screenshot(page, "workspace81-run")
    page.locator(".rail [data-space=records]").click()
    expect(page.locator(".ledger")).to_be_visible()
    expect(page.locator("button.logRow")).to_have_count(0)
    page.locator('[data-space="guide"]').click()
    page.reload()
    expect(page.locator(".liveStrip")).to_contain_text("1 / 3개 완료")
    expect(page.locator(".liveStrip")).to_contain_text("다른 경로 2개")
    manual_session(page, resume=True)
    expect(page.locator(".liveDetail81 h2")).to_contain_text("알람 원인과 조치 방법 조회")
    for w, h in [(390, 844), (360, 740)]:
        page.set_viewport_size({"width": w, "height": h})
        destinations(page.locator(".spaceStrip"), "업무 절차")
        button(page, "설정 패널 닫기")
        current = page.locator(".runtime81 [data-target=collect] .nodeHeader79")
        expect(current).to_be_in_viewport()
        current.click()
        expect(page.locator(".liveDetail81 h2")).to_contain_text("알람 원인과 조치 방법 조회")
        expect(page.locator(".livePath78 [aria-current=step]")).to_be_in_viewport()
        expect(execute).to_be_in_viewport()
        screenshot(page, f"workspace81-run-{w}")
    page.set_viewport_size({"width": 1366, "height": 768})
    execute.click()
    expect(page.locator(".c71-result")).to_contain_text("센서 연결 확인")
    expect(page.locator(".join100")).to_contain_text("2.1에서 도착")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".liveDetail81 h2")).to_contain_text("점검 결과 기록")
    expect(page.get_by_role("button", name="판정 기록")).to_be_disabled()
    end_selected(page, "점검 결과 확인", manual=True, required=True)
    (run,) = inspect(page, "graph")["runs"]
    assert run["status"] == "completed" and run["completed"] == run["total"] == 3
    assert [a["job_id"] for a in inspect(page, "graph?run_id=" + run["id"])["record"]["attempts"]] == [
        "lookup",
        "collect",
        "record",
    ]
    screenshot(page, "workspace81-history")


def test_workspace_menu_in_editor_and_nested_api_registration(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(page.locator(".bookTitle")).to_have_text("설비 이상 점검")
    button(page, "편집", ".bar")
    menu = page.locator(".toolbar79")
    for width in (1366, 1024, 768, 390, 360, 320):
        page.set_viewport_size({"width": width, "height": 840})
        if width > 1240:
            expect(page.locator(".sMain [data-space]")).to_have_count(4)
            expect(page.locator(".sMain [data-space=guide]")).to_have_attribute("aria-current", "page")
        else:
            destinations(page.locator(".spaceStrip"), "업무 절차")
        expect(menu.get_by_role("button", name="API 등록")).to_be_in_viewport()
    screenshot(page, "workspace81-edit-small")
    page.set_viewport_size({"width": 1366, "height": 768})
    expect(page.locator(".board79 .join100")).to_contain_text("3개 경로 합류")
    screenshot(page, "workspace81-edit")
    menu.get_by_role("button", name="API 등록").click()
    dialog = page.locator("dialog.wb76[open]")
    destinations(dialog.locator(".spaceNav"), "도구")
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    dialog.locator(".shortcuts87 button").filter(has_text="설비 상태 조회").click()
    expect(page.get_by_label("설비 ID 시험값", exact=True)).to_have_value("EQ-0007")
    button(page, "시험 조회", ".register-work")
    expect(page.locator(".register-work")).to_contain_text("이상")
    expect(page.locator(".register-work")).to_contain_text("18")
    screenshot(page, "workspace81-api-test")
    # The workspace link returns to the draft in one step, unlike the registration back button.
    dialog.get_by_role("link", name="업무 절차").click()
    expect(dialog).to_have_count(0)
    menu.get_by_role("button", name="API 등록").click()
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    dialog.locator(".shortcuts87 button").filter(has_text="설비 상태 조회").click()
    button(page, "API 등록", ".reg-bar")
    expect(dialog.get_by_role("heading", name="새 API 등록")).to_be_visible()
    page.set_viewport_size({"width": 360, "height": 740})
    destinations(dialog.locator(".spaceNav"), "도구")
    screenshot(page, "workspace81-register-small")
    page.set_viewport_size({"width": 1366, "height": 768})
    button(page, "표 붙여넣기", "dialog")
    sheet = dialog.get_by_label("열 이름과 시험용 행")
    values = "설비 ID\t상태\nEQ-11\t정상"
    sheet.fill(values)
    expect(dialog.locator(".shortcuts87")).to_have_count(0)
    dialog.get_by_role("link", name="실행 기록").click()
    expect(page.get_by_role("alertdialog")).to_contain_text("저장하지 않고 이동할까요?")
    page.keyboard.press("Escape")
    expect(sheet).to_have_value(values)
    button(page, "돌아가기", ".live-table")
    expect(page.get_by_role("alertdialog")).to_contain_text("등록 방법으로 돌아갈까요?")
    button(page, "돌아가기", "dialog.confirmation")
    expect(dialog.locator(".shortcuts87")).to_be_visible()
    name = dialog.get_by_label("API 이름", exact=True)
    name.fill("저장하지 않은 설비 진단")
    dialog.get_by_role("link", name="업무 지도").press("Enter")
    expect(page.get_by_role("alertdialog")).to_contain_text("저장하지 않고 이동할까요?")
    page.keyboard.press("Escape")
    expect(name).to_have_value("저장하지 않은 설비 진단")
    dialog.get_by_role("link", name="업무 절차").click()
    expect(page.get_by_role("alertdialog")).to_contain_text("API 등록을 닫을까요?")
    button(page, "닫기", "dialog.confirmation")
    expect(page.locator(".board79 .join100")).to_be_visible()
    page.locator(".rail [data-space=map]").press("Enter")
    expect(page.locator(".vertex.system").first).to_be_visible()
    graph = inspect(page, "graph")
    assert len(graph["apis"]) == 11 and not graph["runs"]
    assert "저장하지 않은 설비 진단" not in {item["name"] for item in graph["apis"]}


def test_small_home_lists_procedures_first_and_preserves_direct_bookmarks(app):
    page, server = app
    page.set_viewport_size({"width": 360, "height": 740})
    login(page, ADMIN, server.password)
    expect(page.locator(".library .jump")).to_have_count(6)
    destinations(page.locator(".spaceStrip"), "업무 절차")
    screenshot(page, "workspace81-list-small")
    page.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(page.locator(".publishedPaths")).to_be_visible()
    page.locator(".spaceStrip").get_by_role("link", name="도구").press("Enter")
    button(page, "도구 목록", ".bar")
    expect(page.locator("dialog.library115 .toolLibrary")).to_be_visible()
    expect(page.locator("dialog.library115 .jump")).to_have_count(11)
    page.goto(server.origin + "/examples?view=inspection&screen=run")
    expect(page.locator(".publishedPaths")).to_be_visible()
    expect(page.locator(".bookTitle")).to_have_text("설비 이상 점검")
    assert urlsplit(page.url).path == "/procedures"
    assert not inspect(page, "graph")["runs"]
    screenshot(page, "workspace81-detail-small")
