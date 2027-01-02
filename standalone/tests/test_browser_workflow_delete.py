"""Delete from the procedure itself or the list of unpublished drafts, on a disposable server."""

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot, space, submit_fixture
from .test_browser import app as app
from .test_browser_flow86 import UNIT, open_shift

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
NAME = "교대 전 설비 점검"


def selected(page):
    return next(w for w in inspect(page, "graph")["workflows"] if w["name"] == NAME)


def test_cancel_and_remove_retains_the_recorded_api_and_tools(app):
    page = open_shift(app)
    proc = selected(page)
    button(page, NAME + " 즐겨찾기 추가", ".procedureBar")
    delete = page.get_by_role("button", name="절차 삭제", exact=True)
    expect(delete).to_be_visible()
    screenshot(page, "delete-workflow-desktop")
    dialog = page.get_by_role("alertdialog", name="업무 절차를 삭제할까요?")
    commands = []
    page.on("request", lambda r: commands.append(r.post_data_json) if r.url.endswith("/api/command") else None)
    delete.click()
    expect(dialog).to_contain_text(NAME)
    expect(dialog).to_contain_text("실행 기록과 연결된 도구는 유지됩니다")
    expect(dialog.get_by_role("button", name="취소")).to_be_focused()
    screenshot(page, "delete-workflow-dialog")
    page.keyboard.press("Escape")
    expect(delete).to_be_focused()
    assert not commands

    # Real, local execution of two API calls, then a delete from the same published graph.
    button(page, "2.2 알람 원인 확인 · 작업 실행")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0456")
    button(page, "작업 실행", UNIT)
    expect(page.locator(UNIT)).to_contain_text("수행 완료")
    graph = inspect(page, "graph")
    (run,) = graph["runs"]
    before = inspect(page, "graph?run_id=" + run["id"])["record"]
    details = inspect(page, "workspace?run_id=" + run["id"])["run"]
    assert run["status"] == "completed" and "E104" in str(details["attempts"])
    commands.clear()
    delete.click()
    button(page, "삭제", ".confirmation")
    expect(page.locator(".procedureDeletionNotice")).to_contain_text("절차를 삭제했습니다")
    expect(page.locator(".library")).not_to_contain_text(NAME)
    expect(delete).to_have_count(0)
    assert len(commands) == 1
    assert (
        commands[0].items()
        >= dict(
            action="delete_workflow",
            workflow_id=proc["id"],
            expected_revision=proc["revision"],
            version=proc["version"],
        ).items()
    )
    screenshot(page, "delete-workflow-removed")
    after = inspect(page, "graph?run_id=" + run["id"])
    assert after["record"] == before
    assert inspect(page, "workspace?run_id=" + run["id"])["run"]["attempts"] == details["attempts"]
    assert after["apis"] == graph["apis"]
    assert proc["id"] not in {w["id"] for w in after["workflows"]}
    button(page, "삭제 안내 닫기")
    page.locator(".library .jump").first.click()
    expect(delete).to_be_visible()
    space(page, "map")
    expect(page.locator('[data-node^="proc:"]')).to_have_count(len(after["workflows"]))
    expect(page.locator('[data-node^="proc:"]').filter(has_text=NAME)).to_have_count(0)
    space(page, "tools")
    button(page, "도구 목록", ".bar")
    page.locator(".toolLibrary .jump").filter(has_text="설비 상태 조회").first.click()
    uses = page.locator(".tool88 .whereRow88")
    expect(uses).to_have_count(1)
    expect(uses).to_contain_text("설비 이상 점검")
    button(page, "EQ-0001", ".tool88 .samples88")
    button(page, "시험 조회", ".tool88")
    expect(page.locator(".tool88 .pairs88")).to_contain_text("정상")
    space(page, "records")
    page.locator("button.logRow").filter(has_text=NAME).click()
    expect(page.locator("main")).to_contain_text("E104")
    expect(page.locator("main")).not_to_contain_text("같은 판 GSOP")
    expect(page.locator("main")).not_to_contain_text("이 작업 개선")
    screenshot(page, "delete-workflow-history")


def test_unpublished_draft_only_and_responsive_header(app):
    page = open_shift(app)
    # On phones the root address opens the list. Exercise an explicit selection.
    page.goto(app[1].origin + "/procedures?id=" + selected(page)["id"])
    expect(page.locator(".bookTitle")).to_have_text(NAME)
    for width in (1090, 960, 940, 820, 760, 700, 540, 390, 340, 320):
        page.set_viewport_size({"width": width, "height": 844})
        page.evaluate("document.fonts.ready")
        expect(page.get_by_role("button", name="절차 삭제", exact=True)).to_be_in_viewport()
        assert page.locator(".procedureBar").evaluate(
            "el=>el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1"
        ), width
        if width in (820, 390):
            screenshot(page, "delete-workflow-" + str(width))
    button(page, "다크 모드")
    button(page, "절차 삭제")
    screenshot(page, "delete-workflow-mobile-dark")
    button(page, "취소", ".confirmation")
    page.set_viewport_size({"width": 1366, "height": 768})
    button(page, "라이트 모드")
    key = submit_fixture(page, "create_workflow", system_id="EMS", name="장비 인수인계 점검")["workflow_id"]
    button(page, "저장한 초안", ".library")
    delete = page.get_by_role("button", name="장비 인수인계 점검 초안 삭제")
    expect(delete).to_be_visible()
    expect(page.locator(".aDrafts .deleteProcedure")).to_have_count(1)
    screenshot(page, "delete-workflow-drafts")
    page.set_viewport_size({"width": 390, "height": 844})
    delete.click()
    expect(page.get_by_role("alertdialog")).to_contain_text("저장한 초안을 삭제할까요?")
    button(page, "취소", ".confirmation")
    expect(delete).to_be_focused()
    delete.click()
    button(page, "삭제", ".confirmation")
    expect(page.locator(".procedureDeletionNotice")).to_contain_text("초안을 삭제했습니다")
    expect(page.locator(".aDrafts .jump").filter(has_text=NAME)).to_be_visible()
    expect(delete).to_have_count(0)
    assert key not in {w["id"] for w in inspect(page, "workspace")["workflows"]}


def test_delete_respects_changed_draft_and_in_progress_run(app):
    page = open_shift(app)
    proc = selected(page)
    target = {"workflow_id": proc["id"]}
    w = inspect(page, "workspace?workflow_id=" + proc["id"])["workflow"]
    button(page, "절차 삭제")
    saved = submit_fixture(
        page, "save_draft", w["revision"], definition=dict(w["draft"], description="다른 창 수정"), **target
    )
    button(page, "삭제", ".confirmation")
    expect(page.locator(".procedureDeletionNotice")).to_contain_text("다른 변경")
    assert selected(page)["revision"] == saved["revision"]
    button(page, "삭제 안내 닫기")
    submit_fixture(
        page, "start_run", saved["revision"], version=proc["version"], inputs={"eq": "EQ-0456"}, **target
    )
    page.reload()
    page.locator(".library .jump").filter(has_text=NAME).first.wait_for()
    expect(page.locator(".bookTitle")).to_have_text(NAME)
    button(page, "절차 삭제")
    expect(page.get_by_role("alertdialog")).to_contain_text("실행을 마치거나 중단한 뒤 삭제하세요")
    expect(page.locator(".confirmation button")).to_have_count(1)
    screenshot(page, "delete-workflow-blocked")
    button(page, "닫기", ".confirmation")
    assert selected(page)["revision"] == saved["revision"]
