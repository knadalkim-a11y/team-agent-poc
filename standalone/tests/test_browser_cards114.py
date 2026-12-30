"""Build a procedure on the same production canvas from a blank definition to a new edition."""

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, field, login, procedure_action, screenshot
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def connect(page, task, name):
    task.get_by_role("button", name="API 연결", exact=True).click()
    page.locator("dialog.pop114 .choice114").filter(has_text=name).first.click()


def test_create_map_debug_and_reedit(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.set_viewport_size({"width": 1440, "height": 920})
    procedure_action(page, "절차 등록")
    empty = page.locator(".start114")
    expect(empty).to_be_visible()
    expect(empty).not_to_contain_text("붙여넣기")
    screenshot(page, "114-start")
    field(page, "절차 이름", "설비 점검 보고서")
    button(page, "첫 작업 추가")
    tasks = page.locator(".task114")
    expect(tasks).to_have_count(1)
    expect(page.locator("dialog[open]")).to_have_count(0)
    expect(tasks.first).to_contain_text("1.1")
    screenshot(page, "114-card")
    connect(page, tasks.first, "알람 이력 조회")
    tasks.first.locator(".input114").click()
    field(page, "설비 ID", "EQ-0007")
    button(page, "적용", ".pop114")
    button(page, "요청 JSON", ".task114")
    expect(page.locator("dialog.pop114 pre")).to_contain_text("EQ-0007")
    page.keyboard.press("Escape")
    button(page, "API 실행", ".task114")
    expect(tasks.first).to_contain_text("E104")
    button(page, "응답 JSON", ".task114")
    expect(page.locator("dialog.pop114 pre")).to_contain_text("E104")
    page.keyboard.press("Escape")
    button(page, "다음 작업 추가")
    expect(tasks).to_have_count(2)
    expect(page.locator("dialog[open]")).to_have_count(0)
    expect(tasks.last).to_contain_text("1.2")
    connect(page, tasks.last, "조치 방법 조회")
    target = tasks.last.locator(".input114")
    # Both are strings. Replacing one source must remove the old binding.
    for key, label in [("level", "심각도"), ("code", "알람 코드")]:
        tasks.first.locator(f'[data-output="{key}"]').drag_to(target)
        expect(target).to_contain_text("1.1 " + label)
    tasks.last.get_by_role("button", name="API 실행", exact=True).click()
    expect(tasks.last).to_contain_text("센서 연결 확인")
    screenshot(page, "114-flow")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    button(page, "게시", ".cardHeader114")
    button(page, "게시하기")
    expect(page.get_by_role("button", name="다시 편집", exact=True)).to_be_visible()
    expect(page.locator(".publishedPaths")).to_contain_text("조치 방법 조회")
    screenshot(page, "114-published")
    button(page, "다시 편집")
    expect(tasks).to_have_count(2)
    expect(tasks.first).to_contain_text("EQ-0007")
    expect(target).to_contain_text("1.1 알람 코드")
    expect(tasks.last).not_to_contain_text("센서 연결 확인")
    button(page, "전체 그래프")
    button(page, "데이터 흐름")
    expect(tasks).to_have_count(2)
    button(page, "새 단계 추가", ".tree114")
    expect(tasks.last).to_contain_text("2.1")
    page.set_viewport_size({"width": 390, "height": 844})
    button(page, "작업 설정 닫기", ".details114")
    button(page, "절차 구성 닫기", ".tree114")
    expect(tasks.last).to_be_visible()
    assert page.locator(".canvas114").evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    screenshot(page, "114-mobile")


def test_create_recipient_before_selecting_api(app):
    page, server = app
    login(page, ADMIN, server.password)
    procedure_action(page, "절차 등록")
    button(page, "첫 작업 추가")
    tasks = page.locator(".task114")
    connect(page, tasks.first, "알람 이력 조회")
    button(page, "알람 코드 다음 작업", ".task114")
    expect(tasks.last).to_contain_text("1.1 알람 코드")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    connect(page, tasks.last, "조치 방법 조회")
    expect(page.locator(".pop114 select")).to_have_value("code")
    button(page, "연결", ".pop114")
    expect(tasks.last.locator(".input114")).to_contain_text("1.1 알람 코드")
    button(page, "실행 취소", ".tools114")
    expect(tasks.last).to_contain_text("API 연결")
    button(page, "다시 적용", ".tools114")
    expect(tasks.last.locator(".input114")).to_contain_text("1.1 알람 코드")


def test_empty_card_stages_a_value_and_manual_result(app):
    page, server = app
    login(page, ADMIN, server.password)
    procedure_action(page, "절차 등록")
    button(page, "첫 작업 추가")
    button(page, "작업 INPUT 추가", ".task114")
    popup = page.locator("dialog.pop114")
    popup.get_by_label("입력 이름").fill("설비")
    popup.get_by_label("입력값").fill("EQ-0007")
    button(page, "적용", ".pop114")
    expect(page.locator(".task114")).to_contain_text("EQ-0007")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    connect(page, page.locator(".task114"), "알람 이력 조회")
    button(page, "연결", ".pop114")
    expect(page.locator(".input114")).to_contain_text("직접 입력 · EQ-0007")
    button(page, "다음 작업 추가")
    button(page, "산출물 추가", ".task114")
    popup.get_by_label("산출물 이름").fill("안전 점검 기록")
    button(page, "적용", ".pop114")
    expect(page.locator(".task114").last).to_contain_text("안전 점검 기록")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")


def test_graph_protects_staged_and_composed_output_columns(app):
    page, server = app
    login(page, ADMIN, server.password)
    procedure_action(page, "절차 등록")
    button(page, "첫 작업 추가")
    tasks = page.locator(".task114")
    connect(page, tasks.first, "알람 이력 조회")
    button(page, "다음 작업 추가")
    connect(page, tasks.last, "조치 방법 조회")
    tasks.last.locator(".input114").click()
    button(page, "조합", ".pop114")
    page.locator(".pop114 .choice114").filter(has_text="1.1 알람 코드").click()
    button(page, "적용", ".pop114")
    button(page, "심각도 다음 작업", ".task114")
    expect(tasks.last).to_contain_text("1.1 심각도")

    button(page, "전체 그래프")
    page.locator('[data-job="1.1"] .nodeHeader79').click()
    page.locator(".editCall85").first.click()
    expect(page.get_by_role("button", name="작업에서 API 분리", exact=True)).to_be_disabled()
    button(page, "열 선택")
    expect(page.get_by_label("알람 코드 결과에 포함", exact=True)).to_be_disabled()
    expect(page.get_by_label("심각도 결과에 포함", exact=True)).to_be_disabled()
    expect(page.get_by_label("발생 횟수 결과에 포함", exact=True)).to_be_enabled()
