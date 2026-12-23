"""Run the 91 graph, API explorer and handoff against production HTTP endpoints."""

import json
import re

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, open_76, screenshot, space
from .test_browser import app as app
from .test_browser_flow86 import open_shift

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
IO = ".readout91"
WHOLE = ".whole89"


def inspection(app, width=1366, height=768):
    page, server = app
    page.set_viewport_size({"width": width, "height": height})
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(page.locator(".quickGraph84 .inspect91")).to_have_count(3)
    expect(page.locator(".aPrep")).to_have_count(0)
    return page


def assert_transfer(page):
    panel = page.locator(IO)
    expect(panel.locator(".stepHead91 h3")).to_have_text(["알람 이력 조회", "조치 방법 조회"])
    steps = panel.locator("[data-step-io]")
    for index, source, output in [(0, "EQ-0007", "E104"), (1, "E104", "센서 연결 확인")]:
        expect(steps.nth(index).locator("[data-kind=input]")).to_contain_text(source)
        expect(steps.nth(index).locator("[data-kind=output]")).to_contain_text(output)
    expect(steps.first).to_contain_text("경고")
    expect(steps.last).to_contain_text("설비 보전")
    expect(panel.locator(".joins91")).to_contain_text("알람 코드 전달")


def test_graph_summarizes_and_the_panel_traces_the_same_two_calls(app):
    page = inspection(app)
    graph = page.locator(".quickGraph84")
    panel = page.locator(IO)
    trigger = page.locator("[data-task=collect] .jobResult91")
    trigger.click()
    expect(panel).to_have_attribute("data-mode", "job")
    expect(panel).to_contain_text("실행 전")
    expect(panel).not_to_contain_text("E104")
    button(page, "예시 보기", IO)
    expect(panel).to_contain_text("예시 기록")
    assert_transfer(page)
    assert graph.inner_text().count("E104") == 1
    expect(graph).not_to_contain_text("경고")
    expect(graph).not_to_contain_text("설비 보전")
    expect(graph).to_contain_text("센서 연결 확인")
    screenshot(page, "flow91-io")
    assert panel.bounding_box()["width"] == pytest.approx(416, abs=4)
    bar = panel.get_by_role("separator", name="입출력 패널 너비")
    bar.press("ArrowLeft")
    expect(bar).to_have_attribute("aria-valuenow", "440")
    bar.press("Enter")
    expect(bar).to_have_attribute("aria-valuenow", "416")
    for block in panel.locator("[data-step-io]").all():
        expect(block).to_be_in_viewport(ratio=0.99)
    tag = panel.locator('[data-step-io="alarm"] [data-kind=output] .value91').first
    tag.hover()
    expect(panel.locator("[data-glance]")).to_have_count(2)
    expect(panel.locator("[data-point]")).to_have_count(0)
    page.mouse.move(20, 20)
    expect(panel.locator("[data-glance]")).to_have_count(0)
    tag.focus()
    expect(panel.locator("[data-glance]")).to_have_count(2)
    button(page, "알람 코드 전달", IO)
    expect(panel).to_have_attribute("data-mode", "link")
    for point in panel.locator("[data-step-io]").all():
        expect(point.locator("[data-point]").first).to_contain_text("E104")
    expect(graph.locator(".nodeApi91[data-highlight]")).to_have_count(2)
    screenshot(page, "flow91-link")
    button(page, "이전 보기", IO)
    assert_transfer(page)
    graph.locator(".field78[data-delivered]").first.click()
    expect(panel).to_have_attribute("data-mode", "link")
    for step in ("state", "alarm"):
        expect(panel.locator(f'[data-step-io="{step}"] [data-point]').first).to_contain_text("EQ-0007")
    button(page, "이전 보기", IO)
    assert_transfer(page)
    button(page, "전체 API", IO)
    expect(panel).to_have_attribute("data-mode", "all")
    expect(panel).to_contain_text("호출 3회")
    button(page, "필드명 표시", IO)
    for text in ("GET", "vibration", "code", "step", "team"):
        expect(panel).to_contain_text(text)
    button(page, "설정 보기", IO)
    expect(panel).to_contain_text("실행 전")
    expect(panel).not_to_contain_text("E104")
    expect(graph).not_to_contain_text("E104")
    # The last opener is now the field joining two jobs. Closing the panel
    # should return there even when the recorded result is hidden.
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    expect(graph.locator(".field78:focus")).to_contain_text("설비 ID")
    trigger.press("Enter")
    expect(panel).to_have_attribute("data-mode", "job")
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    assert not inspect(page, "graph")["runs"]


def confirm(page, note):
    panel = page.locator(WHOLE)
    for item in panel.locator(".tick84 input").all():
        item.check()
    panel.locator("textarea").fill(note)


def test_trial_then_live_without_preparation_page_or_duplicate_run(app):
    page = inspection(app)
    panel = page.locator(WHOLE)
    button(page, "전체 실행", ".bar")
    expect(page.locator(".aPrep,dialog[open]")).to_have_count(0)
    device = page.get_by_label("설비 ID", exact=True)
    expect(device).to_have_value("")
    expect(panel.locator(".examples84 button")).to_have_text(["정상", "이상", "결과 없음", "호출 실패"])
    button(page, "이상", ".examples84")
    expect(device).to_have_value("EQ-0007")
    expect(panel.locator(".examples84 [aria-pressed=true]")).to_have_text("이상")
    assert not inspect(page, "graph")["runs"]
    button(page, "시험 실행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    confirm(page, "시험 확인")
    panel.locator(".review90 button").first.click()
    expect(page.locator(IO)).to_contain_text("시험 결과")
    expect(page.locator(IO)).to_contain_text("E104")
    button(page, "담당자 확인으로 돌아가기", IO)
    expect(panel.locator("textarea")).to_have_value("시험 확인")
    button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("시험 완료")
    assert not inspect(page, "graph")["runs"]
    button(page, "실제 수행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    expect(panel.locator("textarea")).to_have_value("")
    screenshot(page, "flow91-live")
    button(page, "나중에 이어서", WHOLE)
    (active,) = inspect(page, "graph")["runs"]
    page.reload()
    button(page, "이어서 수행", ".bar")
    expect(panel).to_contain_text("담당자 확인 대기")
    confirm(page, "교대자 인계 확인")
    button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("실행 기록에 저장")
    (run,) = inspect(page, "graph")["runs"]
    assert run["id"] == active["id"] and run["status"] == "completed" and run["total"] == 3
    button(page, "실행 패널 닫기", WHOLE)
    button(page, "API 입출력")
    button(page, "최근 결과", IO)
    expect(page.locator(IO)).to_contain_text("최근 수행 결과")
    expect(page.locator(IO)).to_contain_text("E104")
    screenshot(page, "flow91-history")


def test_io_phone_and_tablet_keep_names_and_navigation(app):
    page = inspection(app, 390, 844)
    panel = page.locator(IO)
    trigger = page.locator("[data-task=collect] .inspect91").first
    trigger.press("Enter")
    expect(panel).to_have_attribute("data-mode", "api")
    button(page, "예시 보기", IO)
    expect(panel).to_contain_text("E104")
    button(page, "2.1 작업", IO)
    assert_transfer(page)
    for w in (320, 390, 768, 1024, 1440):
        page.set_viewport_size({"width": w, "height": 844})
        expect(panel.locator(".close91")).to_be_in_viewport()
        assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
        assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        if w in (390, 1024):
            screenshot(page, "flow91-io-" + str(w))
    button(page, "입출력 닫기", IO)
    expect(panel).to_have_count(0)
    expect(trigger).to_be_focused()
    assert not inspect(page, "graph")["runs"]


def test_new_api_from_a_url_passes_only_transient_inputs_to_a_draft(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    button(page, "API 등록", ".bar")
    path = page.get_by_label("요청 경로", exact=True)
    path.fill("GET https://docs.example.test/equipment?plantCd=P01")
    path.press("Enter")
    expect(path).to_have_value("/equipment")
    expect(page.locator(".parsed89")).to_contain_text("경로와 입력값만")
    expect(page.get_by_label("공장 코드 시험값")).to_have_value("P01")
    page.get_by_label("API 이름", exact=True).fill("설비 가동 현황")
    assert not hits
    button(page, "시험 조회", ".request87")
    expect(page.locator(".received87")).to_contain_text("EQ-104")
    expect(page.locator(".received87")).not_to_contain_text("must-never-leave-provider")
    page.get_by_label("name 사용", exact=True).uncheck()
    button(page, "목록에 등록", ".received87")
    page.get_by_label("연결할 업무 절차").select_option("new")
    button(page, "새 절차에서 사용", ".received87")
    target = page.locator(".task-pane")
    expect(target).to_contain_text("설비 가동 현황")
    expect(target.get_by_label("공장 코드 시험값", exact=True)).to_have_value("P01")
    screenshot(page, "flow91-from-api")
    page.locator(".toolbar79 h1 button").click()
    page.get_by_label("절차 이름", exact=True).fill("교대 전 가동 확인")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    catalog = inspect(page, "catalog")["api_catalog"]["apis"]
    op = next(x for x in catalog if x["name"] == "설비 가동 현황")
    assert op["url"] == "/equipment" and [f["label"] for f in op["fields"]] == ["설비 ID", "상태"]
    docs = inspect(page, "workspace")["workflows"]
    (draft,) = [w["draft"] for w in docs if op["id"] in str(w.get("draft"))]
    for val in ("P01", "EQ-104", "docs.example.test", "must-never-leave-provider"):
        assert val not in json.dumps([op, draft]) and val not in page.url
    assert hits == ["/ems/equipment?plantCd=P01"]


def test_tool_location_highlights_the_api_and_returns_without_another_request(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    page.locator(".toolLibrary .jump").filter(has_text="설비 상태 조회").first.click()
    tool = page.locator(".tool88")
    expect(tool.locator(".protocol88")).to_contain_text("GET")
    expect(tool.locator(".protocol88")).to_contain_text("조회 조건")
    expect(tool.locator(".whereRow88")).to_have_count(2)
    location = tool.locator(".whereRow88").filter(has_text="교대 전 설비 점검")
    expect(location).to_contain_text("가동 상태에 따라 분기")
    expect(location).to_contain_text("이상일 때")
    button(page, "EQ-0001", ".tool88 .samples88")
    button(page, "시험 조회", ".tool88")
    expect(tool.locator(".pairs88")).to_contain_text("정상")
    expect(location).to_contain_text("예상 경로")
    expect(location).to_contain_text("가동 상태 = 정상")
    button(page, "EQ-0007", ".tool88 .samples88")
    expect(location).not_to_contain_text("예상 경로")
    expect(tool.locator(".pairs88")).to_have_count(0)
    button(page, "시험 조회", ".tool88")
    expect(tool.locator(".ok88")).to_contain_text("1건")
    expect(tool.locator(".pairs88")).to_contain_text("이상")
    expect(location).to_contain_text("예상 경로 → 알람 원인 확인")
    screenshot(page, "flow91-tools")
    tool.locator(".whereRow88").filter(has_text="교대 전 설비 점검").first.click()
    expect(page.locator(".nodeApi91[data-from-tool]")).to_contain_text("설비 상태 조회")
    expect(page.locator(".quickGraph84")).not_to_contain_text("E104")
    expect(page.locator(".whole89")).to_have_count(0)
    button(page, "도구로 돌아가기")
    expect(tool.locator(".ok88")).to_contain_text("1건")
    expect(tool.locator(".pairs88")).to_contain_text("이상")
    assert not inspect(page, "graph")["runs"]


def test_progressive_inputs_and_multi_request_provenance(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 일상 점검").first.click()
    panel = page.locator(WHOLE)
    button(page, "전체 실행", ".bar")
    panel.get_by_label("생산 라인", exact=True).select_option("A")
    expect(panel.get_by_label("근무조", exact=True)).to_have_count(0)
    button(page, "시험 실행", WHOLE)
    expect(panel).to_contain_text("입력 대기")
    panel.get_by_label("근무조", exact=True).select_option("day")
    button(page, "시험 계속", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    panel.locator(".review90 button").first.click()
    io = page.locator(IO)
    expect(io).to_contain_text("호출 5회")
    receiver = io.locator('[data-step-io="checks"]')
    expect(receiver.locator(".request91")).to_have_count(4)
    expect(receiver).to_contain_text("EQ-03")
    expect(receiver).to_contain_text("08:53")
    expect(receiver).to_contain_text("EQ-06")
    expect(io).not_to_contain_text("EQ-02")
    expect(receiver).to_contain_text("선별 조건에 맞는 결과 없음")
    expect(io).to_contain_text("6건 중 4건 선별")
    screenshot(page, "flow91-multi")
    chosen = io.locator("table button.value91").filter(has_text="EQ-03")
    chosen.click()
    expect(io).to_have_attribute("data-mode", "link")
    expect(receiver.locator(".request91")).to_have_count(1)
    expect(receiver).to_contain_text("08:53")
    expect(receiver).not_to_contain_text("EQ-06")
    expect(io).to_contain_text("요청 4회 중 1회")
    screenshot(page, "flow91-one-row")
    button(page, "이전 보기", IO)
    expect(chosen).to_be_focused()
    expect(receiver.locator(".request91")).to_have_count(4)
    assert not inspect(page, "graph")["runs"]


@pytest.mark.parametrize(
    ("value", "answer"),
    [("EQ-0001", "정상"), ("EQ-EMPTY", "결과 없음 · 0건"), ("EQ-FAIL", "호출 실패 · 응답 없음")],
)
def test_branch_only_reports_actual_inputs_and_does_not_claim_a_transfer(app, value, answer):
    page = inspection(app, 1280, 720)
    button(page, "전체 실행", ".bar")
    page.get_by_label("설비 ID", exact=True).select_option(value=value)
    button(page, "시험 실행", WHOLE)
    page.locator(".whole89 .reviewAction91").first.click()
    box = page.locator(IO)
    expect(box).to_contain_text(answer)
    expect(box).not_to_contain_text("E104")
    expect(box.locator(".ioStep91")).to_have_count(1)
    expect(box.locator(".via91")).to_have_count(0)
    screenshot(page, "flow91-branch-" + value)
    page.locator("[data-task=collect] [data-io-call=action]").click()
    expect(box).to_contain_text("이번 실행에서 호출하지 않은 API")
    expect(box).not_to_contain_text("센서 연결 확인")
    assert not inspect(page, "graph")["runs"]


def test_api_detail_to_one_api_with_own_input(app):
    page = inspection(app, 1280, 720)
    page.locator("[data-task=collect] [data-io-call=action]").click()
    button(page, "예시 보기", IO)
    box = page.locator(IO)
    expect(box).to_contain_text("알람 이력 조회에서")
    expect(box).to_contain_text("정보 조회")
    expect(box).to_contain_text("E104")
    expect(box.get_by_role("button", name="이 API 실행")).to_be_in_viewport()
    button(page, "이 API 실행", IO)
    page.get_by_label("알람 코드", exact=True).fill("E205")
    button(page, "시험 실행", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("전원 연결 확인")
    button(page, "API 1회 입출력 보기", ".unitPanel84")
    expect(box).to_have_attribute("data-mode", "api")
    expect(box.locator(".ioStep91")).to_have_count(1)
    for text in ("E205", "직접 입력", "전원 연결 확인", "시험 결과"):
        expect(box).to_contain_text(text)
    expect(box).not_to_contain_text("E104")
    expect(box.locator(".via91")).to_have_count(0)
    screenshot(page, "flow91-alone")
    button(page, "실행 패널로 돌아가기", IO)
    expect(page.locator(".unitPanel84")).to_contain_text("전원 연결 확인")
    assert not inspect(page, "graph")["runs"]


def test_handoff_to_a_person_is_distinct_from_an_api_transfer(app):
    page = open_shift(app, 1280, 720)
    button(page, "2.2 알람 원인 확인 · 작업 실행")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0456")
    button(page, "시험 실행", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("다음 작업은 실행하지 않음")
    page.get_by_role("button", name=re.compile("조치 방법.*전달 보기$")).first.click()
    box = page.locator(IO)
    human = box.locator(".humanReview91")
    for text in ("조치 방법", "교대자에게 결과 인계", "담당자 확인"):
        expect(human).to_contain_text(text)
    expect(box).to_contain_text("센서 연결 확인")
    expect(box.locator("[data-kind=output] .via91")).to_have_count(0)
    screenshot(page, "flow91-human")
    button(page, "실행 패널로 돌아가기", IO)
    expect(page.locator(".unitPanel84")).to_contain_text("다음 작업은 실행하지 않음")
    assert not inspect(page, "graph")["runs"]
