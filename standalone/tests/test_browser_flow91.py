"""Run the 91 graph, API explorer and handoff against production HTTP endpoints."""

import json
import re
import secrets

import pytest
from playwright.sync_api import expect

from ees.starters import _shift

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    inspect,
    login,
    open_76,
    open_manual_registration,
    screenshot,
    signup_form,
    space,
    submit_fixture,
)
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
    button(page, "API 펼치기", ".publishedPaths")
    expect(page.locator(".quickGraph84 .inspect91")).to_have_count(3)
    expect(page.locator(".aPrep")).to_have_count(0)
    return page


def finish_inspection(page):
    button(page, "전체 실행", ".bar")
    page.locator(WHOLE).get_by_label("설비 ID", exact=True).fill("EQ-0007")
    button(page, "전체 실행", WHOLE)
    expect(page.locator(WHOLE)).to_contain_text("담당자 확인 대기")
    confirm(page, "설비 상태 확인")
    button(page, "확인 완료", WHOLE)
    expect(page.locator(WHOLE)).to_contain_text("실행 기록에 저장")
    button(page, "실행 패널 닫기", WHOLE)


def assert_transfer(page):
    panel = page.locator(IO)
    api = panel.get_by_label("API 선택", exact=True)
    expect(api.locator("option")).to_have_count(2)
    for index, title, source, output, extra in [
        (0, "알람 이력 조회", "EQ-0007", "E104", "경고"),
        (1, "조치 방법 조회", "E104", "센서 연결 확인", "설비 보전"),
    ]:
        api.select_option(index=index)
        expect(panel.locator(".callTitle111 b")).to_have_text(title)
        expect(panel.locator("[data-kind=output]")).to_contain_text(output)
        expect(panel.locator("[data-kind=output]")).to_contain_text(extra)
        button(page, "전송한 요청", IO)
        expect(panel.locator("[data-kind=input]")).to_contain_text(source)
        button(page, "응답", IO)
    api.select_option(index=0)
    expect(panel.locator("[data-usage=api]")).to_contain_text("알람 코드 입력")


def test_graph_summarizes_and_the_panel_traces_the_same_two_calls(app):
    page = inspection(app)
    graph = page.locator(".quickGraph84")
    panel = page.locator(IO)
    trigger = page.locator("[data-task=collect] .jobResult91")
    trigger.click()
    expect(panel).to_have_attribute("data-mode", "job")
    expect(panel).to_contain_text("실행 전")
    expect(panel).not_to_contain_text("E104")
    expect(panel.get_by_role("button", name="예시 보기")).to_have_count(0)
    expect(panel.get_by_role("button", name="최근 결과")).to_have_count(0)
    assert not inspect(page, "graph")["runs"]
    button(page, "입출력 닫기", IO)
    finish_inspection(page)
    button(page, "화면에 맞추기", ".footCanvas100")
    trigger.click()
    button(page, "최근 결과", IO)
    expect(panel).to_contain_text("최근 수행 결과")
    assert_transfer(page)
    assert graph.inner_text().count("E104") == 1
    expect(graph).not_to_contain_text("경고")
    # Cards summarize one field. The completed human handover records both values.
    expect(graph.locator("[data-task=collect]")).not_to_contain_text("설비 보전")
    expect(graph.locator("[data-task=record]")).to_contain_text("설비 보전")
    expect(graph.locator("[data-task=record]")).to_contain_text("표시 항목 2개")
    expect(graph).to_contain_text("센서 연결 확인")
    screenshot(page, "flow91-io")
    start_width = round(panel.bounding_box()["width"])
    assert start_width == pytest.approx(max(354, 1366 * 0.256), abs=1)
    bar = panel.get_by_role("separator", name="입출력 패널 너비")
    bar.press("ArrowLeft")
    expect(bar).to_have_attribute("aria-valuenow", str(start_width + 24))
    bar.press("Enter")
    expect(bar).to_have_attribute("aria-valuenow", str(start_width))
    for block in panel.locator("[data-step-io]").all():
        expect(block).to_be_in_viewport(ratio=0.99)
    tag = panel.locator('[data-step-io="alarm"] [data-kind=output] .cell111').first
    expect(tag).to_have_attribute("aria-pressed", "true")
    panel.locator('[data-field="level"]').click()
    expect(panel.locator("[data-usage=api]")).to_have_count(0)
    tag.focus()
    tag.press("Enter")
    expect(panel.locator("[data-usage=api]")).to_contain_text("E104")
    button(page, "저장값 JSON", IO)
    expect(panel.locator(".codeLines110")).to_contain_text("E104")
    expect(panel.locator(".codeLines110")).not_to_contain_text("request_id")
    expect(panel.get_by_role("button", name="원본 JSON")).to_have_count(0)
    page.evaluate("() => Object.defineProperty(navigator,'clipboard',{value: undefined})")
    button(page, "저장값 JSON 복사", IO)
    copy = panel.locator(".manual110 textarea")
    data = json.loads(copy.input_value())
    assert data["code"] == "E104" and data["level"] == "경고"
    copy.press("Escape")
    button(page, "표로 보기", IO)
    panel.locator("[data-usage=api] button").click()
    expect(panel).to_have_attribute("data-mode", "link")
    expect(panel.locator("[data-kind=input] [data-point]")).to_contain_text("E104")
    expect(panel.locator("[data-usage=origin]")).to_contain_text("알람 이력 조회")
    button(page, "입력값 JSON", IO)
    expect(panel.locator(".codeLines110")).to_contain_text("E104")
    button(page, "항목별", IO)
    expect(graph.locator(".nodeApi91[data-highlight]")).to_have_count(2)
    screenshot(page, "flow91-link")
    button(page, "이전 보기", IO)
    assert_transfer(page)
    link = graph.locator(".send100[data-receipt100='sent']").first
    link.focus()
    expect(link).to_be_in_viewport()
    link.click()
    expect(panel).to_have_attribute("data-mode", "link")
    expect(panel.locator('[data-step-io="alarm"] [data-point]')).to_contain_text("EQ-0007")
    panel.locator("[data-usage=origin] button").click()
    expect(panel.locator('[data-step-io="state"] [data-point]')).to_contain_text("EQ-0007")
    button(page, "이전 보기", IO)
    assert_transfer(page)
    button(page, "전체 API", IO)
    expect(panel).to_have_attribute("data-mode", "all")
    expect(panel).to_contain_text("호출 3회")
    button(page, "필드명 표시", IO)
    for i, fields in enumerate([["GET", "vibration"], ["code"], ["step", "team"]]):
        panel.get_by_label("API 선택", exact=True).select_option(index=i)
        for text in fields:
            expect(panel).to_contain_text(text)
    button(page, "설정 보기", IO)
    expect(panel).to_contain_text("실행 전")
    expect(panel).not_to_contain_text("E104")
    expect(graph).not_to_contain_text("E104")
    # The last opener is now the field joining two jobs. Closing the panel
    # should return there even when the recorded result is hidden.
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    expect(graph.locator(".send100:focus")).to_contain_text("설비 ID")
    trigger.press("Enter")
    expect(panel).to_have_attribute("data-mode", "job")
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    assert len(inspect(page, "graph")["runs"]) == 1


def confirm(page, note):
    panel = page.locator(WHOLE)
    panel.locator("textarea").fill(note)
    for item in panel.locator(".tick84 input").all():
        item.check()


def test_only_one_live_execution_without_preparation_page_or_duplicate_run(app):
    page = inspection(app)
    panel = page.locator(WHOLE)
    button(page, "전체 실행", ".bar")
    expect(page.locator(".aPrep,dialog[open]")).to_have_count(0)
    device = page.get_by_label("설비 ID", exact=True)
    expect(device).to_have_value("")
    expect(page.get_by_role("group", name="설비 조회 예시")).to_have_count(0)
    expect(panel).not_to_contain_text("시험")
    expect(panel.get_by_role("button", name="전체 실행", exact=True)).to_be_disabled()
    device.fill("EQ-0007")
    assert not inspect(page, "graph")["runs"]
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    confirm(page, "인계 전 확인")
    button(page, "전체 입출력 보기", WHOLE)
    expect(page.locator(IO)).to_contain_text("수행 결과")
    page.locator(IO).get_by_label("API 선택", exact=True).select_option(index=1)
    expect(page.locator(IO)).to_contain_text("E104")
    button(page, "담당자 확인으로 돌아가기", IO)
    expect(panel.locator("textarea")).to_have_value("인계 전 확인")
    screenshot(page, "flow91-live")
    button(page, "실행 패널 닫기", WHOLE)
    (active,) = inspect(page, "graph")["runs"]
    page.reload()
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
    page.locator(IO).get_by_label("API 선택", exact=True).select_option(index=1)
    expect(page.locator(IO)).to_contain_text("E104")
    screenshot(page, "flow91-history")


@pytest.mark.parametrize("mid_task", [False, True])
def test_resume_after_an_earlier_lookup_without_repeating_it_or_asking_for_new_values(app, mid_task):
    page = open_shift(app)
    proc = next(w for w in inspect(page, "graph")["workflows"] if w["name"] == "교대 전 설비 점검")
    # The earlier step-by-step client can leave a run ready for the second job.
    live = submit_fixture(page, "start_run", workflow_id=proc["id"], version=1, inputs={"eq": "EQ-0007"})["run"]
    submit_fixture(page, "execute_job", live["revision"], run_id=live["id"], job_id="lookup")
    endpoint = "workspace?run_id=" + live["id"]
    before = inspect(page, endpoint)["run"]
    assert before["path"]["current"] == "collect" and len(before["attempts"]) == 1
    if mid_task:
        submit_fixture(
            page, "execute_job", before["revision"], run_id=live["id"], job_id="collect", connection_id="alarm"
        )
        partly_done = inspect(page, endpoint)["run"]
        assert partly_done["jobs"]["collect"]["status"] == "api_pending"
        saved = next(a for a in partly_done["attempts"] if a["job_id"] == "collect")["result"]["connections"][0]
    page.reload()
    panel = page.locator(WHOLE)
    expect(panel).to_contain_text("수행 대기")
    expect(page.locator(".procedureActions .prepareProcedure")).to_have_count(0)
    expect(page.get_by_role("button", name="설명 일시정지")).to_have_count(0)
    expect(page.locator("[data-task=collect]")).to_be_in_viewport()
    expect(panel).not_to_contain_text("입력 대기")
    expect(page.locator("[data-task=collect] .jobResult91")).to_contain_text(
        "E104" if mid_task else "아직 호출 전"
    )
    page.locator("[data-task=collect] [data-io-call=guide]").click()
    expect(page.locator(IO)).to_contain_text("아직 호출 전입니다.")
    button(page, "실행 패널로 돌아가기", IO)
    button(page, "계속 수행", WHOLE)
    expect(panel).to_contain_text("담당자 확인 대기")
    expect(panel).to_contain_text("센서 연결 확인")
    confirm(page, "이전 결과로 인계")
    # A changed handoff cannot keep approvals for the previous text.
    expect(panel.locator(".tick84 input:checked")).to_have_count(1)
    panel.locator("textarea").fill("이전 결과와 대조한 후 인계")
    expect(panel.locator(".tick84 input:checked")).to_have_count(0)
    expect(panel.get_by_role("button", name="확인 완료", exact=True)).to_be_disabled()
    panel.locator(".tick84 input").check()
    button(page, "확인 완료", WHOLE)
    expect(panel).to_contain_text("실행 기록에 저장")
    after = inspect(page, endpoint)["run"]
    assert (
        after["status"] == "completed"
        and [a for a in after["attempts"] if a["job_id"] == "lookup"] == before["attempts"]
    )
    assert [r["id"] for r in inspect(page, "graph")["runs"]] == [live["id"]]
    if mid_task:
        done = next(a for a in after["attempts"] if a["id"] == after["jobs"]["collect"]["current_attempt"])
        alarm, guide = done["result"]["connections"]
        assert alarm["requests"] == saved["requests"] and alarm["items"] == saved["items"]
        assert guide["requests"][0]["values"] == {"code": "E104"}


def test_io_phone_and_tablet_keep_names_and_navigation(app):
    page = inspection(app, 390, 844)
    panel = page.locator(IO)
    finish_inspection(page)
    enlarge = page.locator(".zoomTask100")
    if enlarge.count():
        page.get_by_role("button", name=re.compile("알람 원인과 조치 방법 조회 확대$")).press("Enter")
        expect(page.locator(".zoomTask100")).to_have_count(0)
    trigger = page.locator("[data-task=collect] .inspect91").first
    trigger.press("Enter")
    expect(panel).to_have_attribute("data-mode", "api")
    button(page, "최근 결과", IO)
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
    assert len(inspect(page, "graph")["runs"]) == 1


def test_new_api_from_a_url_passes_only_transient_inputs_to_a_draft(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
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
    expect(target.get_by_label("공장 코드 호출값", exact=True)).to_have_value("P01")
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
    button(page, "도구 목록", ".bar")
    page.locator("dialog.library115 .jump").filter(has_text="설비 상태 조회").first.click()
    tool = page.locator(".tool88")
    expect(tool.locator(".protocol88")).to_contain_text("GET")
    expect(tool.locator(".protocol88")).to_contain_text("조회 조건")
    expect(tool.locator(".whereRow88")).to_have_count(2)
    expect(tool.locator(".whereRow88").filter(has_text="설비 이상 점검")).to_have_count(1)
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


def test_tool_input_survives_background_refresh_but_not_an_api_revision(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "도구 목록", ".bar")
    page.locator("dialog.library115 .jump").filter(has_text="설비 상태 조회").first.click()
    tool = page.locator(".tool88")
    button(page, "EQ-0001", ".tool88 .samples88")
    button(page, "시험 조회", ".tool88")
    expect(tool.locator(".pairs88")).to_contain_text("정상")
    button(page, "업무절차에 연결", ".tool88")
    target = tool.get_by_label("연결할 업무 절차")
    target.select_option("new")
    target.focus()

    # Refresh a different entry through the same path as the periodic graph read.
    submit_fixture(
        page,
        "api_save",
        service_name="설비 관리",
        api=dict(
            name="설비 분류 참조",
            purpose="등록된 분류를 확인합니다.",
            method="GET",
            url="https://inventory.example.test/groups",
            fields=[dict(path="group")],
        ),
    )
    with page.expect_request_finished(lambda request: request.url.endswith("/api/graph")):
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    # The list takes focus when opened. Check the live editor before opening it.
    page.evaluate("() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))")
    expect(target).to_be_focused()
    button(page, "도구 목록", ".bar")
    expect(page.locator("dialog.library115 .toolLibrary")).to_contain_text("설비 분류 참조")
    button(page, "닫기", ".library115 .sheetHead")
    expect(target).to_have_value("new")
    expect(tool.locator(".pairs88")).to_contain_text("정상")

    catalog = inspect(page, "catalog")["api_catalog"]["apis"]
    op = next(a for a in catalog if a["name"] == "설비 상태 조회")
    submit_fixture(page, "api_save", op["revision"], api={**op, "state": "withdrawn"})
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(tool.locator(".pairs88")).to_have_count(0)
    expect(target).to_have_count(0)
    expect(tool.get_by_role("button", name="시험 조회", exact=True)).not_to_be_enabled()
    assert not inspect(page, "graph")["runs"]


def test_progressive_inputs_and_multi_request_provenance(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 일상 점검").first.click()
    panel = page.locator(WHOLE)
    button(page, "전체 실행", ".bar")
    panel.get_by_label("생산 라인", exact=True).select_option("A")
    expect(panel.get_by_label("근무조", exact=True)).to_have_count(0)
    button(page, "전체 실행", WHOLE)
    expect(panel).to_contain_text("입력 대기")
    panel.get_by_label("근무조", exact=True).select_option("day")
    # The previous submit occupied the same position. Exercise a separate
    # keyboard action, independent of the duplicate pointer-click guard.
    resume = panel.get_by_role("button", name="계속 수행", exact=True)
    expect(resume).to_be_enabled()
    resume.press("Enter")
    expect(panel).to_contain_text("담당자 확인 대기")
    panel.locator(".review90 button").first.click()
    io = page.locator(IO)
    expect(io).to_contain_text("호출 5회")
    receiver = io.locator('[data-step-io="checks"]')
    api = io.get_by_label("API 선택", exact=True)
    api.select_option(index=1)
    requests = receiver.get_by_label("요청과 응답 선택", exact=True)
    expect(requests.locator("option")).to_have_count(4)
    rendered = []
    for i in range(4):
        requests.select_option(index=i)
        button(page, "전송한 요청", IO)
        rendered.append(receiver.inner_text())
        button(page, "응답", IO)
        rendered.append(receiver.inner_text())
    for value in ("EQ-03", "08:53", "EQ-06", "선별 조건에 맞는 결과 없음"):
        assert any(value in section for section in rendered)
    assert all("EQ-02" not in section for section in rendered)
    api.select_option(index=0)
    expect(io).to_contain_text("6건 중 4건 선별")
    screenshot(page, "flow91-multi")
    chosen = io.locator("table button.cell111").filter(has_text="EQ-03")
    chosen.click()
    io.locator("[data-usage=api] button").click()
    expect(io).to_have_attribute("data-mode", "link")
    expect(receiver.locator("[data-kind=input]")).to_contain_text("EQ-03")
    expect(requests).to_have_count(0)
    button(page, "응답", IO)
    expect(receiver).to_contain_text("08:53")
    expect(receiver).not_to_contain_text("EQ-06")
    expect(io).to_contain_text("요청 4회 중 1회")
    screenshot(page, "flow91-one-row")
    button(page, "이전 보기", IO)
    expect(chosen).to_be_focused()
    api.select_option(index=1)
    expect(requests.locator("option")).to_have_count(4)
    assert len(inspect(page, "graph")["runs"]) == 1


@pytest.mark.parametrize(
    ("value", "answer"),
    [("EQ-0001", "정상"), ("EQ-EMPTY", "결과 없음 · 0건"), ("EQ-FAIL", "호출 실패 · 응답 없음")],
)
def test_branch_only_reports_actual_inputs_and_does_not_claim_a_transfer(app, value, answer):
    page = inspection(app, 1280, 720)
    button(page, "전체 실행", ".bar")
    page.get_by_label("설비 ID", exact=True).fill(value)
    button(page, "전체 실행", WHOLE)
    page.locator(".whole89 :is(.reviewAction91, .briefLabel103 .inspect103)").first.click()
    box = page.locator(IO)
    expect(box).to_contain_text(answer)
    expect(box).not_to_contain_text("E104")
    expect(box.locator(".ioStep91")).to_have_count(1)
    expect(box.locator("[data-usage=api], [data-usage=origin] button")).to_have_count(0)
    if value == "EQ-0001":
        expect(box.locator("[data-usage=human]")).to_contain_text("정상 가동 확인")
    screenshot(page, "flow91-branch-" + value)
    inspect_api = page.locator("[data-task=collect] [data-io-call=action]")
    inspect_api.focus()
    expect(inspect_api).to_be_in_viewport()
    inspect_api.click()
    expect(box).to_contain_text("이번 실행에서 호출하지 않은 API")
    expect(box).not_to_contain_text("센서 연결 확인")
    assert len(inspect(page, "graph")["runs"]) == 1


def test_api_detail_to_one_api_with_own_input(app):
    page = inspection(app, 1280, 720)
    finish_inspection(page)
    inspect_api = page.locator("[data-task=collect] [data-io-call=action]")
    inspect_api.focus()
    expect(inspect_api).to_be_in_viewport()
    inspect_api.click()
    button(page, "최근 결과", IO)
    box = page.locator(IO)
    button(page, "전송한 요청", IO)
    expect(box.locator("[data-usage=origin]")).to_contain_text("알람 이력 조회")
    expect(box).to_contain_text("정보 조회")
    expect(box).to_contain_text("E104")
    expect(box.get_by_role("button", name="이 API 실행")).to_be_in_viewport()
    button(page, "이 API 실행", IO)
    page.get_by_label("알람 코드", exact=True).fill("E205")
    button(page, "API 호출", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("전원 연결 확인")
    button(page, "API 1회 입출력 보기", ".unitPanel84")
    expect(box).to_have_attribute("data-mode", "api")
    expect(box.locator(".ioStep91")).to_have_count(1)
    expect(box).to_contain_text("전원 연결 확인")
    button(page, "전송한 요청", IO)
    for text in ("E205", "직접 입력", "수행 결과"):
        expect(box).to_contain_text(text)
    expect(box).not_to_contain_text("E104")
    expect(box.locator("[data-usage=api], [data-usage=origin] button")).to_have_count(0)
    screenshot(page, "flow91-alone")
    button(page, "실행 패널로 돌아가기", IO)
    expect(page.locator(".unitPanel84")).to_contain_text("전원 연결 확인")
    assert len(inspect(page, "graph")["runs"]) == 2


def test_handoff_to_a_person_is_distinct_from_an_api_transfer(app):
    page = open_shift(app, 1280, 720)
    button(page, "2.2 알람 원인 확인 · 작업 실행")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0456")
    button(page, "작업 실행", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("다음 작업은 실행하지 않음")
    handoff = page.get_by_role("button", name=re.compile("조치 방법.*전달 보기$")).first
    handoff.focus()
    expect(handoff).to_be_in_viewport()
    handoff.click()
    box = page.locator(IO)
    human = box.locator(".humanReview91")
    for text in ("조치 방법", "교대자에게 결과 인계", "담당자 확인"):
        expect(human).to_contain_text(text)
    expect(box).to_contain_text("센서 연결 확인")
    expect(box.locator("[data-usage=api]")).to_have_count(0)
    screenshot(page, "flow91-human")
    button(page, "실행 패널로 돌아가기", IO)
    expect(page.locator(".unitPanel84")).to_contain_text("다음 작업은 실행하지 않음")
    assert len(inspect(page, "graph")["runs"]) == 1


def test_same_wire_name_for_path_and_optional_query_in_openapi(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    operation = {
        "summary": "설비 담당자 확인",
        "parameters": [
            {
                "name": "id",
                "in": "path",
                "required": True,
                "description": "설비 번호",
                "schema": {"type": "string"},
            },
            {
                "name": "id",
                "in": "query",
                "required": False,
                "description": "조회 구분",
                "schema": {"type": "string"},
            },
        ],
        "responses": {
            "200": {
                "description": "담당자",
                "content": {
                    "application/json": {
                        "schema": {
                            "type": "object",
                            "properties": {"owner": {"type": "string", "title": "담당자"}},
                        }
                    }
                },
            }
        },
    }
    doc = {
        "openapi": "3.0.3",
        "info": {"title": "EMS", "version": "1.0"},
        "paths": {"/contact/{id}": {"get": operation}},
    }
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    page.get_by_label("OpenAPI 문서 선택").set_input_files(
        {"name": "ems.json", "mimeType": "application/json", "buffer": json.dumps(doc).encode()}
    )
    button(page, "입력과 결과 설정")
    page.get_by_label("설비 번호 시험값").fill("EQ-104")
    button(page, "시험 조회", ".request87")
    expect(page.locator(".received87")).to_contain_text("김보전")
    page.get_by_label("조회 구분 시험값").fill("shift")
    button(page, "시험 조회", ".request87")
    expect(page.locator(".received87")).to_contain_text("김보전")
    button(page, "목록에 등록", ".received87")
    expect(page.locator(".received87")).to_contain_text("도구 목록으로")
    assert hits == ["/ems/contact/EQ-104", "/ems/contact/EQ-104?id=shift"]
    api = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "설비 담당자 확인")
    assert [(p["name"], p["wire_name"]) for p in api["inputs"]] == [("path_id", "id"), ("query_id", "id")]

    # Use both bindings, then leave the optional one blank in a published trial.
    page.get_by_label("연결할 업무 절차").select_option("new")
    button(page, "새 절차에서 사용", ".received87")
    expect(page.locator(".task-pane")).to_contain_text("설비 담당자 확인")
    page.locator(".toolbar79 h1 button").click()
    page.get_by_label("절차 이름", exact=True).fill("담당자 조회")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    button(page, "전체 실행", ".bar")
    expect(page.get_by_label("조회 구분", exact=True)).to_have_value("")
    page.get_by_label("설비 번호", exact=True).fill("EQ-104")
    button(page, "전체 실행", WHOLE)
    panel = page.locator(WHOLE)
    expect(panel).to_contain_text("김보전")
    expect(panel.locator(".details89 summary")).to_contain_text("작업 1개")
    panel.locator(".details89 summary").click()
    expect(panel.locator(".details89 ol > li").first).to_contain_text("담당자 확인 대기")
    assert hits[-1] == "/ems/contact/EQ-104" and len(hits) == 3
    assert len(inspect(page, "graph")["runs"]) == 1


@pytest.mark.parametrize("restriction", ["withdrawn", "group"])
def test_active_whole_run_can_still_be_cancelled_after_api_withdrawal(app, restriction):
    admin, server = app
    if restriction == "group":
        page = admin.context.browser.new_page(viewport={"width": 1366, "height": 768}, locale="ko-KR")
        page.set_default_timeout(8000)
        page.goto(server.origin)
        email = "worker@example.test"
        secret = secrets.token_urlsafe(9)
        signup_form(page, email, secret)
        page.get_by_role("checkbox", name="EMS", exact=True).check()
        button(page, "가입 신청")
        button(page, "로그인으로 돌아가기")
        login(admin, ADMIN, server.password)
        button(admin, "관리 설정")
        admin.get_by_role("button", name="가입 승인").click()
        admin.locator(".adminRow").filter(has_text=email).click()
        admin.get_by_label("EMS 업무 권한").select_option("2")
        button(admin, "승인", ".directorySubmit")
        expect(admin.locator(".directoryNote")).to_contain_text("승인했습니다")
        button(admin, "그룹")
        button(admin, "그룹 추가")
        admin.locator(".adminSheet input[name=name]").fill("알람 관리자")
        button(admin, "저장", ".directorySubmit")
        expect(admin.locator(".adminRow")).to_have_count(1)
        policy = {"group_ids": [inspect(admin, "admin")["groups"][0]["id"]]}
        login(page, email, secret)
        page.locator(".library .jump").filter(has_text="교대 전 설비 점검").click()
        expect(page.locator(".bookTitle")).to_have_text("교대 전 설비 점검")
    else:
        page = open_shift(app)
        policy = {"state": "withdrawn"}
    proc = next(w for w in inspect(page, "graph")["workflows"] if w["name"] == "교대 전 설비 점검")
    run = submit_fixture(page, "start_run", workflow_id=proc["id"], version=1, inputs={"eq": "EQ-0007"})["run"]
    alarm = _shift()["nodes"]["collect"]["api_connections"][0]
    op = next(a for a in inspect(admin, "catalog")["api_catalog"]["apis"] if a["id"] == alarm["operation_id"])
    submit_fixture(admin, "api_save", op["revision"], api={**op, **policy})
    page.reload()
    row = page.locator(".library .jump").filter(has_text="교대 전 설비 점검")
    row.click()
    expect(page.get_by_role("button", name="수행 취소", exact=True)).to_be_visible()
    if page.locator(".aCancel").is_visible():
        button(page, "업무 절차", ".bar")
        expect(row).to_be_visible()
        expect(page.locator(".bookTitle")).to_have_text("교대 전 설비 점검")
        row.click()
    button(page, "수행 취소")
    if page.locator(".replace83").is_visible():
        page.get_by_label("취소 사유", exact=True).fill("알람 API 중지")
    button(page, "취소 기록")
    expect(page.locator("main")).to_contain_text("취소")
    expect(page.get_by_role("button", name="취소 기록", exact=True)).to_have_count(0)
    current = inspect(page, "workspace?run_id=" + run["id"])["run"]
    assert current["status"] == "cancelled" and not current["attempts"]


@pytest.mark.parametrize(("method", "status"), [("HEAD", 200), ("OPTIONS", 204)])
def test_status_probe_can_be_registered_without_a_response_body(app, provider, method, status):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    page.get_by_label("요청 방식", exact=True).select_option(method)
    path = page.get_by_label("요청 경로", exact=True)
    path.fill("https://docs.example.test/" if method == "HEAD" else "/availability")
    path.press("Enter")
    expect(path).to_have_value("/" if method == "HEAD" else "/availability")
    page.get_by_label("API 이름", exact=True).fill("응답 상태 확인")
    button(page, "시험 조회", ".request87")
    result = page.locator(".received87")
    expect(result).to_contain_text("HTTP " + str(status))
    expect(result).not_to_contain_text("결과가 있는 조건")
    button(page, "목록에 등록", ".received87")
    button(page, "도구 목록으로", ".received87")
    tool = page.locator(".tool88")
    expect(tool).to_contain_text("응답 상태 확인")
    button(page, "시험 조회", ".tool88")
    expect(tool.locator(".out88")).to_contain_text("HTTP " + str(status))
    assert hits == [(method, "/ems/" if method == "HEAD" else "/ems/availability")] * 2
    op = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "응답 상태 확인")
    assert op["method"] == method and not op["fields"]
    button(page, "명세 관리", ".tool88")
    page.get_by_label("API 이름", exact=True).fill("서비스 응답 확인")
    button(page, "시험 조회", ".request87")
    button(page, "새 판 저장", ".received87")
    expect(page.locator(".received87")).to_contain_text("목록에 등록했습니다")
    latest = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["id"] == op["id"])
    assert latest["method"] == method and latest["version"] == op["version"] + 1 and not latest["fields"]
    assert hits == [hits[0]] * 3


def test_null_in_a_declared_column_survives_a_root_service_query(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    properties = {
        "id": {"type": "string", "title": "설비 번호"},
        "note": {"type": "string", "title": "비고", "nullable": True},
    }
    content = {"application/json": {"schema": {"type": "object", "properties": properties}}}
    op = {"summary": "설비 확인", "responses": {"200": {"description": "설비 정보", "content": content}}}
    doc = {"openapi": "3.0.3", "info": {"title": "EMS", "version": "1.0"}, "paths": {"/": {"get": op}}}
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    page.get_by_label("OpenAPI 문서 선택").set_input_files(
        {"name": "root.json", "mimeType": "application/json", "buffer": json.dumps(doc).encode()}
    )
    button(page, "입력과 결과 설정")
    button(page, "시험 조회", ".request87")
    expect(page.get_by_label("비고 사용", exact=True)).to_be_checked()
    expect(page.locator(".received87 tbody")).to_contain_text("값 없음")
    button(page, "목록에 등록", ".received87")
    button(page, "도구 목록으로", ".received87")
    expect(page.locator(".tool88")).to_contain_text("설비 확인")
    saved = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "설비 확인")
    assert saved["url"] == "/" and saved["fields"] == [
        {"path": "id", "label": "설비 번호", "type": "string"},
        {"path": "note", "label": "비고", "type": "string", "nullable": True},
    ]
    button(page, "시험 조회", ".tool88")
    expect(page.locator(".tool88 .out88")).to_contain_text("값 없음")
    assert hits == ["/ems/", "/ems/"]
    button(page, "명세 관리", ".tool88")
    page.get_by_label("API 이름", exact=True).fill("설비 메모 확인")
    button(page, "시험 조회", ".request87")
    expect(page.get_by_label("비고 사용", exact=True)).to_be_checked()
    button(page, "새 판 저장", ".received87")
    expect(page.locator(".received87")).to_contain_text("목록에 등록했습니다")
    latest = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["id"] == saved["id"])
    assert latest["version"] == saved["version"] + 1 and latest["fields"] == saved["fields"]
    assert hits == ["/ems/"] * 3
