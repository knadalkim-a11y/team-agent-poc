"""The list opens a run. Only a separate, explicit action can advance it."""

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, submit_fixture
from .test_browser import app as app
from .test_browser_flow91 import IO, WHOLE, inspection

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_one_selection_restores_the_same_review_and_never_submits_it(app):
    page = inspection(app)
    panel = page.locator(WHOLE)
    rows = page.locator(".library .jump")
    selected = rows.filter(has_text="설비 이상 점검")
    other = rows.filter(has_text="교대 전 설비 점검")
    button(page, "전체 실행", ".bar")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0007")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    (active,) = inspect(page, "graph")["runs"]
    endpoint = "workspace?run_id=" + active["id"]
    before = inspect(page, endpoint)["run"]
    assert before["path"]["current"] == "record" and before["attempts"]
    writes = []
    page.on("request", lambda r: writes.append(r.method) if r.method not in ("GET", "HEAD") else None)

    # Move away with the form still open. The title and the tree toggle have different jobs.
    panel.locator("textarea").fill("현장 조치 확인")
    other.click()
    expect(page.locator(".bookTitle")).to_have_text("교대 전 설비 점검")
    expect(page.locator(".prepareProcedure")).to_have_text("전체 실행")
    selected.press("Enter")
    expect(panel.locator("textarea")).to_have_value("현장 조치 확인")
    expect(panel).to_contain_text("센서 연결 확인")
    expect(page.locator("[data-task=record]")).to_be_in_viewport()
    expect(page.locator(".prepareProcedure,.aPrep,dialog[open]")).to_have_count(0)
    for name in ("이어서 수행", "진행 보기", "나중에 이어서", "설명 일시정지"):
        expect(page.get_by_role("button", name=name, exact=True)).to_have_count(0)
    toggle = page.locator(".library .expand97")
    toggle.click()
    expect(page.locator("#outline97")).to_be_visible()
    selected.click()
    expect(page.locator("#outline97")).to_be_visible()
    toggle.click()
    button(page, "전체 입출력 보기", WHOLE)
    expect(page.locator(IO)).to_contain_text("수행 결과")
    selected.click()
    expect(panel.locator("textarea")).to_have_value("현장 조치 확인")
    button(page, "실행 패널 닫기", WHOLE)
    expect(panel).to_have_count(0)
    expect(page.locator(".overview94")).not_to_contain_text("진행 보기")
    page.locator(".liveJump").click()
    expect(panel.locator("textarea")).to_have_value("현장 조치 확인")
    screenshot(page, "resume-review")
    page.set_viewport_size({"width": 820, "height": 770})
    rail = page.locator(".footCanvas100")
    expect(rail.locator(".count92")).to_be_hidden()
    expect(rail.locator(".viewApis92")).to_be_in_viewport()
    expect(rail.locator(".toggleLinks92")).to_be_in_viewport()
    page.set_viewport_size({"width": 1366, "height": 768})
    expect(rail.locator(".count92")).to_be_visible()
    after = inspect(page, endpoint)["run"]
    assert not writes
    assert before["revision"] == after["revision"] and before["attempts"] == after["attempts"]
    button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("실행 기록에 저장")
    (done,) = inspect(page, "graph")["runs"]
    assert done["id"] == active["id"] and done["status"] == "completed"


def test_run_finished_elsewhere_cannot_be_reopened_by_a_stale_list_row(app):
    page = inspection(app)
    button(page, "전체 실행", ".bar")
    panel = page.locator(WHOLE)
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0007")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    (active,) = inspect(page, "graph")["runs"]
    endpoint = "workspace?run_id=" + active["id"]
    before = inspect(page, endpoint)["run"]
    submit_fixture(page, "cancel_run", before["revision"], run_id=active["id"], reason="다른 창에서 종료")
    page.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(page.locator(".prepareProcedure")).to_have_text("전체 실행")
    expect(panel).to_have_count(0)
    (closed,) = inspect(page, "graph")["runs"]
    assert closed["status"] == "cancelled" and closed["id"] == active["id"]
    assert inspect(page, endpoint)["run"]["attempts"] == before["attempts"]


def test_return_while_api_is_in_flight_follows_the_original_request(app):
    page = inspection(app)
    held, calls = [], []

    def intercept(route):
        command = route.request.post_data_json
        if command.get("action") == "execute_job":
            calls.append(command["job_id"])
            if command["job_id"] == "collect":
                held.append(route)
                return
        route.continue_()

    page.route("**/api/command", intercept)
    button(page, "전체 실행", ".bar")
    page.locator(WHOLE).get_by_label("설비 ID", exact=True).fill("EQ-0007")
    button(page, "전체 실행", WHOLE)
    expect(page.locator(".now93")).to_contain_text("알람 원인과 조치 방법 조회")
    rows = page.locator(".library .jump")
    rows.filter(has_text="교대 전 설비 점검").click()
    expect(page.locator(".bookTitle")).to_have_text("교대 전 설비 점검")
    rows.filter(has_text="설비 이상 점검").click()
    expect(page.locator(".now93")).to_contain_text("알람 원인과 조치 방법 조회")
    expect(page.locator(".prepareProcedure")).to_be_disabled()
    expect(page.locator(WHOLE)).not_to_contain_text("E104")
    assert len(held) == 1
    held.pop().continue_()
    expect(page.locator(WHOLE)).to_contain_text("담당자 확인 대기")
    expect(page.locator(WHOLE)).to_contain_text("센서 연결 확인")
    assert calls == ["lookup", "collect"]
    (run,) = inspect(page, "graph")["runs"]
    assert run["status"] == "open" and run["current_job"] == "record"


def test_phone_returns_from_the_list_to_the_missing_input_only(app):
    page, server = app
    page.set_viewport_size({"width": 390, "height": 844})
    login(page, ADMIN, server.password)
    row = page.locator(".library .jump").filter(has_text="설비 일상 점검")
    row.click()
    panel = page.locator(WHOLE)
    button(page, "전체 실행", ".bar")
    panel.get_by_label("생산 라인", exact=True).select_option("A")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("입력 대기")
    (active,) = inspect(page, "graph")["runs"]
    page.go_back()
    expect(row).to_contain_text("진행 중")
    row.click()
    expect(panel).to_contain_text("입력 대기")
    expect(panel.get_by_label("생산 라인", exact=True)).to_have_count(0)
    shift = panel.get_by_label("근무조", exact=True)
    expect(shift).to_be_in_viewport()
    submit = panel.get_by_role("button", name="계속 수행", exact=True)
    expect(submit).to_be_disabled()
    expect(submit).to_be_in_viewport()
    assert not page.locator("dialog[open],.aPrep").count()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, "resume-phone-input")
    shift.select_option("day")
    submit.click()
    expect(panel).to_contain_text("담당자 확인 대기")
    (after,) = inspect(page, "graph")["runs"]
    assert after["id"] == active["id"]
