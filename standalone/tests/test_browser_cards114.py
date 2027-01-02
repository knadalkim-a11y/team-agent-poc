"""Build a procedure on the same production canvas from a blank definition to a new edition."""

import re

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, field, login, procedure_action, screenshot
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def connect(page, task, name):
    task.get_by_role("button", name="도구 연결", exact=True).click()
    page.locator(".catalog116 .choice114").filter(has_text=name).first.click()


def expect_alarm_graph(page, mapped="알람 코드"):
    """The editor and the published graph share one API heading and the same ports."""
    cards = page.locator(".dataFace114")
    expect(cards).to_have_count(2)
    expect(cards.locator(".nodeApi91, .apiLine79, .summary114")).to_have_count(0)
    for no, name in [("1.1", "알람 이력 조회"), ("1.2", "조치 방법 조회")]:
        card = page.locator(f'.dataFace114[data-job="{no}"]')
        expect(card).to_have_count(1)
        expect(card.locator("[data-io-call]")).to_have_count(1)
        expect(card.locator(".headGC114 .apiGC114")).to_contain_text(name)
        if mapped == "알람 코드":
            expect(card.locator(".apiGC114 b")).to_have_text("GET")
        else:
            expect(card.locator(".apiGC114 b")).to_have_count(0)
        expect(card).to_contain_text("필요한 자료")
    source = page.locator('.dataFace114[data-job="1.1"]')
    target = page.locator('.dataFace114[data-job="1.2"]')
    if mapped == "알람 코드":
        expect(source.locator('[data-input="eq_id"]')).to_contain_text("EQ-0007")
    else:
        expect(source.locator('[data-input="eq_id"]')).to_have_attribute("data-source", "EQ-0007")
    expect(source.locator('[data-output="code"]')).to_contain_text("알람 코드")
    expect(target.locator('[data-input="code"]')).to_contain_text("1.1 " + mapped)
    expect(target.locator(".paramGC114")).to_contain_text("알람 코드")
    expect(target.locator('[data-output="step"]')).to_contain_text("조치 방법")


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
    tasks.first.locator(".input114 .chooseArrow116").click()
    field(page, "설비 ID", "EQ-0007")
    button(page, "적용", ".mapping116")
    button(page, "전송 데이터 보기", ".task114")
    expect(page.locator(".inspector116 pre")).to_contain_text("EQ-0007")
    page.keyboard.press("Escape")
    expect(page.locator("dialog[open]")).to_have_count(0)
    button(page, "실행", ".task114")
    expect(tasks.first).to_contain_text("E104")
    button(page, "전체 결과 보기", ".task114")
    expect(page.locator(".inspector116 pre")).to_contain_text("E104")
    page.keyboard.press("Escape")
    expect(page.locator("dialog[open]")).to_have_count(0)
    button(page, "다음 작업 추가")
    expect(tasks).to_have_count(2)
    expect(page.locator("dialog[open]")).to_have_count(0)
    expect(tasks.last).to_contain_text("1.2")
    connect(page, tasks.last, "조치 방법 조회")
    target = tasks.last.locator(".input114")
    # Both are strings. Replacing one source must remove the old binding.
    for key, label in [("level", "심각도"), ("code", "알람 코드")]:
        tasks.first.locator(f'[data-output="{key}"]').drag_to(target)
        expect(target).to_have_attribute("title", re.compile("1.1 " + label))
    tasks.last.get_by_role("button", name="실행", exact=True).click()
    expect(tasks.last).to_contain_text("센서 연결 확인")
    screenshot(page, "114-flow")
    button(page, "전체 그래프")
    expect_alarm_graph(page, "E104")
    source = page.locator('.dataFace114[data-job="1.1"]')
    source.locator('[data-input="eq_id"] .chooseArrow116').click()
    value = page.locator('.mapping116 input[aria-label="설비 ID"]')
    expect(value).to_have_value("EQ-0007")
    value.fill("EQ-0008")
    button(page, "적용", ".mapping116")
    expect(source.locator('[data-input="eq_id"]')).to_have_attribute("data-source", "EQ-0008")
    source.locator('[data-input="eq_id"] .chooseArrow116').click()
    value.fill("EQ-0007")
    button(page, "적용", ".mapping116")
    expect_alarm_graph(page, "E104")
    screenshot(page, "114-graph-draft")
    button(page, "데이터 흐름")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    button(page, "게시 검토", ".cardHeader114")
    button(page, "게시하기")
    expect(page.get_by_role("button", name="다시 편집", exact=True)).to_be_visible()
    expect(page.locator(".publishedPaths")).to_contain_text("조치 방법 조회")
    flow = page.locator(".publishedFlow114")
    cards = flow.locator(".publishedCard114")
    expect(cards).to_have_count(2)
    expect(flow.locator(".publishedLink114")).to_have_count(1)
    expect(cards.first.locator(".publishedTitle114 .publishedApi114")).to_contain_text("알람 이력 조회")
    expect(cards.first.locator('[data-input="eq_id"]')).to_contain_text("EQ-0007")
    expect(cards.last.locator('[data-input="code"]')).to_contain_text("1.1 알람 코드")
    expect(cards.last.locator('.publishedOutputs114 [data-output="step"]')).to_contain_text("조치 방법")
    # Published data flow retains the wide materials and outputs layout. Only the
    # full graph uses compact nodes with outputs grouped below the request.
    assert cards.first.evaluate("""el => {
        const bounds = selector => el.querySelector(selector).getBoundingClientRect()
        const inputs = bounds('.publishedRequest114')
        const outputs = bounds('.publishedOutputs114')
        return Math.abs(inputs.y - outputs.y) < 1 && outputs.left >= inputs.right - 1
    }""")
    screenshot(page, "114-published")
    button(page, "1.1 API 실행", ".publishedFlow114")
    expect(page.locator(".unitPanel84")).to_have_attribute("data-scope84", "api")
    button(page, "실행 패널 닫기", ".unitPanel84")
    button(page, "전체 그래프", ".publishedTabs114")
    expect_alarm_graph(page)
    expect(page.locator('.dataFace114 [data-output][draggable="true"]')).to_have_count(0)
    screenshot(page, "114-graph-published")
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
    tasks.first.locator('[data-input="eq_id"] .chooseArrow116').click()
    expect(page.locator(".mapping116")).to_be_visible()
    button(page, "상세 패널 닫기", ".panelTitle116")
    expect(page.locator(".mapping116")).to_have_count(0)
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
    expect(page.locator(".catalog116 select")).to_have_value("code")
    button(page, "연결", ".catalog116")
    expect(tasks.last.locator(".input114")).to_contain_text("1.1 알람 코드")
    button(page, "실행 취소", ".tools114")
    expect(tasks.last).to_contain_text("도구 연결")
    button(page, "다시 적용", ".tools114")
    expect(tasks.last.locator(".input114")).to_contain_text("1.1 알람 코드")


def test_empty_card_stages_a_value_and_manual_result(app):
    page, server = app
    login(page, ADMIN, server.password)
    procedure_action(page, "절차 등록")
    button(page, "첫 작업 추가")
    button(page, "자료 추가", ".task114")
    editor = page.locator(".mapping116")
    editor.get_by_label("입력 이름").fill("설비")
    editor.get_by_label("입력값").fill("EQ-0007")
    button(page, "적용", ".mapping116")
    expect(page.locator(".task114")).to_contain_text("EQ-0007")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    connect(page, page.locator(".task114"), "알람 이력 조회")
    button(page, "연결", ".catalog116")
    expect(page.locator(".input114")).to_have_attribute("title", re.compile("직접 입력 · EQ-0007"))
    expect(page.locator(".input114")).to_have_attribute("data-source", "EQ-0007")
    button(page, "다음 작업 추가")
    button(page, "산출물 추가", ".task114")
    page.locator("dialog.pop114").get_by_label("산출물 이름").fill("안전 점검 기록")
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
    tasks.last.locator(".input114 .chooseArrow116").click()
    button(page, "조합", ".mapping116")
    page.locator(".mapping116 .choice114").filter(has_text="1.1 알람 코드").click()
    button(page, "적용", ".mapping116")
    button(page, "심각도 다음 작업", ".task114")
    expect(tasks.last).to_contain_text("1.1 심각도")

    button(page, "전체 그래프")
    page.locator('[data-job="1.1"] .apiGC114').click()
    page.locator(".inspector116 .tech4 summary").click()
    expect(page.locator(".inspector116").get_by_role("button", name="연결 해제", exact=True)).to_be_disabled()
    page.locator('[data-job="1.1"] .nodeHeader79').click()
    button(page, "분기 및 상세 설정", ".inspector116")
    page.locator('[data-job="1.1"] .headGC114 .apiGC114').click()
    expect(page.get_by_role("button", name="작업에서 API 분리", exact=True)).to_be_disabled()
    button(page, "열 선택")
    expect(page.get_by_label("알람 코드 결과에 포함", exact=True)).to_be_disabled()
    expect(page.get_by_label("심각도 결과에 포함", exact=True)).to_be_disabled()
    expect(page.get_by_label("발생 횟수 결과에 포함", exact=True)).to_be_enabled()
