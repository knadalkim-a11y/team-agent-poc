"""Existing graphs and criteria remain readable after retiring simulated execution."""

import re
from types import SimpleNamespace

import pytest
from playwright.sync_api import expect

from ees import starters

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    connect_plant_from_task,
    field,
    inspect,
    login,
    publish_fixture,
    screenshot,
)
from .test_browser import app as app
from .test_browser_flow91 import IO, WHOLE, inspection
from .test_criteria import example

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def criteria(page, key):
    return inspect(page, "criteria?workflow_id=" + key)["items"]


@pytest.mark.parametrize("with_api", [False, True], ids=["manual", "connected"])
def test_long_editor_keeps_all_jobs_reachable_without_scroll_drift(app, with_api):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    connection = starters._link("state", {"device": {"constant": "EQ-0007"}}) if with_api else None
    key = publish_fixture(page, "정기 보전 점검", 40, sequential=True, first_connection=connection)
    page.goto(server.origin + "/procedures?id=" + key + "&v=1")
    button(page, "편집", ".bar")
    area = page.locator(".canvas79")
    expect(area.locator("[data-target]")).to_have_count(80)
    last = area.locator('[data-heading="job-40-1"]')
    first = area.locator('[data-heading="job-1-0"]')

    def extent():
        return area.evaluate("""async box => {
            await document.fonts.ready
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
            const rows = box.querySelectorAll('[data-target]')
            const first = rows[0].getBoundingClientRect()
            const last = rows[rows.length - 1].getBoundingClientRect()
            const graph = box.querySelector('.react-flow__viewport')
            const zoom = new DOMMatrixReadOnly(getComputedStyle(graph).transform).a
            return Math.round((last.bottom - first.top) / zoom)
        }""")

    # Use the same list and keyboard controls at either end. Offscreen rendering
    # must reserve the actual row height at both desktop densities and on a phone.
    for width, height in ((1366, 768), (1440, 900), (390, 844)):
        page.set_viewport_size({"width": width, "height": height})
        original = extent()
        last.focus()
        expect(last).to_be_in_viewport()
        assert extent() == original
        first.focus()
        expect(first).to_be_in_viewport()
        assert extent() == original

    page.set_viewport_size({"width": 1366, "height": 768})
    if with_api:
        button(page, "API 펼치기", ".board79")
        expect(area.locator(".nodeApi91")).to_have_count(40)
        expanded = extent()
        late_call = area.locator('[data-target="job-38-0"] .inspect91')
        late_call.focus()
        expect(late_call).to_be_in_viewport()
        assert extent() == expanded
        first.focus()
        page.locator(".allApis79").first.click()
        assert extent() < expanded
        page.locator(".allApis79").first.click()
        assert extent() == expanded
    area.locator('[data-heading="job-27-0"]').press("Enter")
    expect(area.locator('[data-target="job-27-0"]')).to_have_class(re.compile("chosen79"))
    first.focus()
    first.click()
    button(page, "전체 실행", ".toolbar79")
    button(page, "전체 실행", WHOLE)
    for title in ("1.2 1구역 보전 판정", "2.1 2구역 보전 이력"):
        button(page, "확인 완료", WHOLE)
        expect(page.locator(WHOLE + " .summary89")).to_contain_text("담당자 확인 대기")
        expect(page.locator(WHOLE)).to_contain_text(title)
    expect(area.locator("[data-target]")).to_have_count(80)
    assert not inspect(page, "graph")["runs"]


def test_from_blank_auto_saves_and_restarts_a_separate_draft_session(app):
    page, server = app
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    title = "작업 전 안전 확인"
    field(page, "절차 이름", title)
    field(page, "1단계 이름", "준비")
    for i, name in enumerate(["전원 차단 확인", "잔압 확인", "점검표 인계"], 1):
        field(page, f"1.{i} 작업", name)
        if i < 3:
            page.get_by_label(f"1.{i} 작업", exact=True).press("Enter")
    button(page, "편집기에서 열기")
    expect(page.locator(".toolbar79")).not_to_contain_text("시험")
    expect(page.locator(".trial81,.openSim95,.trialHistory78")).to_have_count(0)
    button(page, "전체 실행", ".toolbar79")
    panel = page.locator(WHOLE)
    expect(panel).to_contain_text("팀 실행 기록에는 남지 않습니다")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("전원 차단 확인")
    button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("잔압 확인")
    button(page, "편집으로 돌아가기", ".toolbar79")
    saved = next(w for w in inspect(page, "workspace")["workflows"] if w.get("draft", {}).get("name") == title)
    assert not saved.get("published") and not criteria(page, saved["id"])
    button(page, "전체 실행", ".toolbar79")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("전원 차단 확인")
    for _ in range(3):
        button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("초안 실행 완료")
    assert not inspect(page, "graph")["runs"]


@pytest.mark.parametrize("editing", [True, False])
def test_previous_api_during_slow_request_and_replay_is_observational(app, editing):
    page = inspection(app)
    delayed = []
    commands = []

    def hold(route):
        data = route.request.post_data_json
        commands.append((data["action"], data.get("job_id")))
        if data.get("job_id") == "collect" and data["action"] == "execute_job":
            delayed.append(route)
            return
        route.continue_()

    if editing:
        button(page, "편집", ".bar")
    page.route("**/api/command", hold)
    button(page, "전체 실행", ".toolbar79" if editing else ".bar")
    page.locator(WHOLE).get_by_label("설비 ID", exact=True).fill("EQ-0007")
    button(page, "전체 실행", WHOLE)
    expect(page.locator(".now93")).to_contain_text("초안 실행 중" if editing else "실제 수행 중")
    expect(page.locator(".now93")).to_contain_text("2.1 알람 원인과 조치 방법 조회")
    if editing:
        expect(page.locator(".toolbar79").get_by_role("button", name="편집으로 돌아가기")).to_be_disabled()
    else:
        expect(page.locator(".library .here94 .liveLabel")).to_have_text("수행 중")
        expect(page.locator(".library .onlyLive")).to_have_count(1)
        expect(page.locator(".prepareProcedure")).to_contain_text("수행 중")
        expect(page.locator(".editProcedure")).to_be_disabled()
    expect(page.locator(".recent93")).to_have_count(1)
    expect(page.locator(".recent93")).to_contain_text("가동 상태")
    button(page, "설명 일시정지")
    button(page, "설명 속도 1×")
    page.locator(".recent93").click()
    io = page.locator(IO)
    expect(io).to_contain_text("현재 작업 보기")
    expect(io).to_contain_text("EQ-0007")
    expect(io).to_contain_text("이상")
    expect(io).not_to_contain_text("E104")
    assert len(delayed) == 1
    assert [k for a, k in commands if a == "execute_job"] == ["lookup", "collect"]
    if editing:
        screenshot(page, "flow96-previous-while-running")
    delayed.pop().continue_()
    expect(io).to_contain_text("담당자 확인으로 돌아가기")
    expect(io).to_contain_text("EQ-0007")
    button(page, "담당자 확인으로 돌아가기", IO)
    whole = page.locator(WHOLE)
    expect(whole).to_contain_text("담당자 확인 대기")
    expect(whole.get_by_role("button", name="검증 기준 만들기")).to_have_count(0)
    settled = commands.copy()
    state = inspect(page, "graph")["runs"]
    assert len(state) == (0 if editing else 1)
    if not editing:
        assert state[0]["status"] == "open"
    button(page, "실행 흐름 재생")
    button(page, "다음 설명")
    button(page, "이전 설명")
    expect(whole).to_contain_text("담당자 확인 대기")
    assert commands == settled and inspect(page, "graph")["runs"] == state
    assert not page.locator("dialog[open],.aPrep").count()


def test_prior_criteria_are_preserved_but_never_loaded_to_execute(app):
    page = inspection(app)
    key = next(w["id"] for w in inspect(page, "graph")["workflows"] if w["name"] == "설비 이상 점검")
    body = example(SimpleNamespace(starters={"inspection": key}))
    stored = page.evaluate(
        """async spec => {
        const headers = {'x-ees-request':'workspace','content-type':'application/json'}
        headers['x-ees-csrf'] = (await (await fetch('/api/session',{headers})).json()).csrf
        const result = await fetch('/api/criteria',{method:'POST',headers,body:JSON.stringify(spec)})
        if (!result.ok) throw Error(String(result.status))
        return await result.json()
    }""",
        body,
    )
    events = []
    page.on("request", lambda req: events.append(req.method) if "/api/criteria" in req.url else None)
    page.reload()
    button(page, "편집", ".bar")
    expect(page.locator(".toolbar79")).not_to_contain_text("시뮬레이션")
    button(page, "전체 실행", ".toolbar79")
    panel = page.locator(WHOLE)
    tag = panel.get_by_label("설비 ID", exact=True)
    expect(tag).to_have_value("")
    tag.fill("EQ-0001")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("정상")
    expect(panel).not_to_contain_text("EQ-0007")
    assert not events and not inspect(page, "graph")["runs"]
    assert criteria(page, key) == [stored]


def test_new_service_runs_only_with_fresh_inputs_without_saving_criteria(app, provider):
    page, hits = connect_plant_from_task(app, provider)
    assert len(hits) == 2
    button(page, "전체 실행", ".toolbar79")
    panel = page.locator(WHOLE)
    plant = panel.get_by_label("공장", exact=True)
    expect(plant).to_have_value("")
    expect(panel).not_to_contain_text("EQ-302")
    plant.select_option("P02")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("EQ-302")
    expect(panel).not_to_contain_text("검증 기준")
    key = next(
        w["id"]
        for w in inspect(page, "workspace")["workflows"]
        if w.get("draft", {}).get("name") == "설비 인계 준비"
    )
    assert len(hits) == 3 and not criteria(page, key)
    assert not inspect(page, "graph")["runs"]
    button(page, "편집으로 돌아가기", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    button(page, "전체 실행", ".bar")
    expect(plant).to_have_value("")
    plant.select_option("P02")
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("EQ-302")
    assert len(hits) == 4 and not criteria(page, key)
    assert len(inspect(page, "graph")["runs"]) == 1
