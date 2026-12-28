"""96 – real store, production bundle and isolated browser. Only local training APIs are invoked."""

import re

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
from .test_browser_flow86 import open_shift
from .test_browser_flow91 import IO, WHOLE, inspection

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
    page.locator(".simulate80").click()
    button(page, "전체 절차 시험", ".trial81")
    for title in ("1.2 1구역 보전 판정", "2.1 2구역 보전 이력"):
        button(page, "확인 완료", ".trial81")
        expect(page.locator(".trial81 .detail78 h3").first).to_have_text(title)
    expect(area.locator("[data-target]")).to_have_count(80)


def test_from_blank_pause_continue_change_fix_and_reopen(app):
    page, server = app
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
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
    trial = page.locator(".simulate80")
    compare = page.locator(".openSim95")
    expect(trial).to_contain_text("한 번 확인")
    expect(compare).to_contain_text("기준 비교")
    compare.click()
    expect(page.locator(".empty96")).to_contain_text("처음에는 한 번 시험")
    button(page, "시험 실행", ".checksFooter95")
    button(page, "전체 절차 시험")
    expect(page.locator(".trial81")).to_contain_text("담당자 확인 대기")
    note = "시험만을 위한 현장 확인 메모"
    page.locator(".trial81 textarea").first.fill(note)
    button(page, "검증 기준 만들기")
    expect(page.get_by_label("상황 이름", exact=True)).to_have_value("전원 차단 확인 대기까지")
    screenshot(page, "flow96-criterion-first")
    button(page, "초안과 검증 기준 저장")
    summary = page.locator(".comparison95")
    expect(summary).to_contain_text("이후 2개 미검증")
    expect(summary).to_contain_text("대기까지 일치")
    expect(page.locator(".mapInner79 [data-target]").filter(has_text="미검증")).to_have_count(2)
    expect(page.locator(".mapInner79 .settled80")).to_have_count(0)
    expect(page.locator("dialog[open],.sim96 [role=tab]")).to_have_count(0)
    key = next(w["id"] for w in inspect(page, "workspace?system_id=EMS")["workflows"] if w["name"] == title)
    (first,) = criteria(page, key)
    assert note not in str(first) and not first["spec"]["decisions"]
    assert first["spec"]["atSave"] == "match"
    screenshot(page, "flow96-partial")
    button(page, "확인 완료를 가정하고 나머지 시험")
    button(page, "전체 절차 시험")
    expect(page.locator(".trial81")).to_contain_text("1.2 잔압 확인")
    button(page, "확인 완료", ".trial81")
    button(page, "확인 완료", ".trial81")
    button(page, "검증 기준 만들기")
    expect(page.get_by_label("상황 이름", exact=True)).to_have_value(re.compile("잔압 확인.*점검표 인계.*완료"))
    button(page, "검증 기준 저장")
    expect(summary).to_contain_text("선택한 경로 3개 작업")
    full, earlier = criteria(page, key)
    assert first == earlier and len(full["spec"]["decisions"]) == 3
    button(page, "시뮬레이션 닫고 편집으로 돌아가기")
    page.locator("[data-target] .nodeHeader79").nth(1).click()
    page.get_by_label("확인 메모 필수").check()
    compare.click()
    diff = page.locator(".diff95")
    expect(diff).to_contain_text("첫 차이 · 1.2 잔압 확인")
    expect(diff).to_contain_text("메모 선택")
    expect(diff).to_contain_text("메모 필수")
    expect(page.locator(".sum96")).to_contain_text("불일치 1")
    screenshot(page, "flow96-first-difference")
    button(page, "기준 수정")
    field(page, "상황 이름", "교대 전 모든 작업 확인")
    button(page, "변경 저장")
    expect(diff).to_contain_text("확인 메모의 필수 여부가 바뀌었습니다.")
    renamed, prior = criteria(page, key)
    assert renamed["revision"] == 2 and renamed["basis"] == full["basis"] and prior == first
    assert renamed["spec"]["atSave"] == "match"
    assert renamed["spec"]["human"] == full["spec"]["human"]
    button(page, "직접 수정")
    expect(page.get_by_label("작업 이름", exact=True)).to_have_value("잔압 확인")
    page.get_by_label("확인 메모 필수").uncheck()
    compare.click()
    expect(page.locator(".sum96")).to_contain_text("일치 2")
    expect(diff).to_have_count(0)
    button(page, "시뮬레이션 닫고 편집으로 돌아가기")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".save80")).to_be_disabled()
    button(page, "업무 절차로")
    expect(page.locator(".library")).to_be_visible()
    page.reload()
    button(page, "저장한 초안")
    page.get_by_role("button", name=re.compile("^" + title)).last.click()
    compare.click()
    expect(page.locator(".sum96")).to_contain_text("일치 2")
    expect(page.locator(".choice96")).to_contain_text("교대 전 모든 작업 확인")
    assert criteria(page, key) == [renamed, first]
    assert not inspect(page, "graph")["runs"]


@pytest.mark.parametrize("trial", [True, False])
def test_previous_api_during_slow_request_and_replay_is_observational(app, trial):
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

    page.route("**/api/command", hold)
    button(page, "전체 실행", ".bar")
    button(page, "이상", ".presets99")
    button(page, "시험 실행" if trial else "실제 수행", WHOLE)
    expect(page.locator(".now93")).to_contain_text("시험 실행 중" if trial else "실제 수행 중")
    expect(page.locator(".now93")).to_contain_text("2.1 알람 원인과 조치 방법 조회")
    expect(page.locator(".library .here94 .liveLabel")).to_have_text("시험 중" if trial else "수행 중")
    expect(page.locator(".library .onlyLive")).to_have_count(0 if trial else 1)
    expect(page.locator(".prepareProcedure")).to_contain_text("시험 중" if trial else "수행 중")
    expect(page.locator(".recent93")).to_have_count(1)
    expect(page.locator(".recent93")).to_contain_text("가동 상태")
    expect(page.locator(".editProcedure")).to_be_disabled()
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
    if trial:
        screenshot(page, "flow96-previous-while-running")
    delayed.pop().continue_()
    expect(io).to_contain_text("담당자 확인으로 돌아가기")
    expect(io).to_contain_text("EQ-0007")
    button(page, "담당자 확인으로 돌아가기", IO)
    whole = page.locator(WHOLE)
    expect(whole).to_contain_text("담당자 확인 대기")
    expect(whole.get_by_role("button", name="검증 기준 만들기")).to_have_count(int(trial))
    settled = commands.copy()
    state = inspect(page, "graph")["runs"]
    assert len(state) == (0 if trial else 1)
    if not trial:
        assert state[0]["status"] == "open"
    button(page, "실행 흐름 재생")
    button(page, "다음 설명")
    button(page, "이전 설명")
    expect(whole).to_contain_text("담당자 확인 대기")
    assert commands == settled and inspect(page, "graph")["runs"] == state
    assert not page.locator("dialog[open],.aPrep").count()


def test_trial_from_graph_reuses_same_evaluator_and_source_on_mobile(app):
    page = inspection(app, 1440, 900)
    key = next(w["id"] for w in inspect(page, "graph")["workflows"] if w["name"] == "설비 이상 점검")
    button(page, "전체 실행", ".bar")
    button(page, "이상", ".presets99")
    button(page, "시험 실행", WHOLE)
    # Entering from the graph must not need the API form to supply shared
    # select styles. Only the select itself may draw the decision border.
    verdict = page.locator(f"{WHOLE} .decide84 .handChoice103")
    expect(verdict).to_be_visible()
    expect(verdict).to_have_css("border-top-width", "0px")
    expect(verdict.locator("select")).to_have_css("border-top-width", "1px")
    button(page, "검증 기준 만들기", WHOLE)
    field(page, "상황 이름", "작업 전 이상 확인")
    button(page, "검증 기준 저장")
    expect(page.locator(".choice96")).to_contain_text("작업 전 이상 확인")
    expect(page.locator(".sum96")).to_contain_text("일치 5")
    expect(page.locator(".comparison95")).to_contain_text("게시 1판")
    (saved,) = criteria(page, key)
    assert len(saved["spec"]["answers"]) == 3
    assert saved["spec"]["pick"]["kind"] == "all"
    assert any(w["type"] == "result" for w in saved["spec"]["data"])
    assert not inspect(page, "graph")["runs"]
    screenshot(page, "flow96-graph-recheck")
    page.emulate_media(reduced_motion="reduce")
    # Loading editor fields after the graph must preserve the narrow header.
    page.set_viewport_size(dict(width=1366, height=768))
    header = page.locator(".replace83 .head80")
    expect(header).to_have_css("padding-left", "12px")
    expect(header).to_have_css("padding-right", "8px")
    for width in (1024, 768, 390, 320):
        page.set_viewport_size(dict(width=width, height=844))
        expect(page.locator(".choice96")).to_be_in_viewport()
        expect(page.get_by_role("button", name="다시 비교", exact=True)).to_be_in_viewport()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        if width == 390:
            screenshot(page, "flow96-sim-phone")
    page.locator(".choice96").click()
    expect(page.locator(".caseList95")).to_be_visible()
    page.locator(".caseList95 button").filter(has_text="결과 없음").first.click()
    expect(page.locator(".choice96")).to_contain_text("결과 없음")
    assert criteria(page, key) == [saved]
    assert not inspect(page, "graph")["runs"]


@pytest.mark.parametrize(
    "title,kind,n,value",
    [
        ("2.1 조치 방법 조회 · API 실행", "api", 1, "E104"),
        ("2.1 알람 원인과 조치 방법 조회 · 작업 실행", "job", 2, "EQ-0007"),
        ("2단계 실행 · 상태별 대응", "stage", 2, "EQ-0007"),
    ],
)
def test_scoped_trial_uses_substitutions_and_does_not_claim_upstream_coverage(app, title, kind, n, value):
    page = inspection(app, 1440, 900)
    key = next(w["id"] for w in inspect(page, "graph")["workflows"] if w["name"] == "설비 이상 점검")
    button(page, title)
    button(page, "시험 실행", ".unitPanel84")
    button(page, "검증 기준 만들기", ".unitPanel84")
    expect(page.locator(".scopeHint96")).to_contain_text("대신 넣었습니다")
    if kind == "api":
        expect(page.get_by_label("상황 이름", exact=True)).to_have_value("알람 코드 E104 · 조치 방법 조회 1건")
    button(page, "검증 기준 저장")
    expect(page.locator(".sum96")).to_contain_text("일치 5")
    (saved,) = criteria(page, key)
    spec = saved["spec"]
    assert spec["pick"]["kind"] == kind
    assert len(spec["answers"]) == n
    assert spec["data"][0]["substitute"] and spec["data"][0]["values"] == [value]
    assert ("trial-" not in str(spec["inputs"])) and spec["atSave"] == "match"
    if kind == "api":
        expect(page.locator('[data-target="collect"] .innerWire91')).to_contain_text("직접 입력")
    else:
        assert not spec["data"][1]["substitute"]
    assert not inspect(page, "graph")["runs"]


def test_interrupted_response_after_commit_retries_same_criterion_without_rerunning(app):
    page = inspection(app, 1366, 768)
    key = next(w["id"] for w in inspect(page, "graph")["workflows"] if w["name"] == "설비 이상 점검")
    button(page, "전체 실행", ".bar")
    button(page, "이상", ".presets99")
    button(page, "시험 실행", WHOLE)
    button(page, "검증 기준 만들기", WHOLE)
    sent, commands = [], []

    def lose_first_response(route):
        if route.request.method != "POST":
            return route.continue_()
        sent.append(route.request.post_data_json)
        if len(sent) != 1:
            return route.continue_()
        committed = route.fetch()
        assert committed.ok and committed.json()["revision"] == 1
        route.fulfill(
            status=503,
            json={"ok": False, "error": {"code": "temporary", "message": "저장 응답을 확인할 수 없습니다."}},
        )

    page.on(
        "request",
        lambda request: commands.append(request.post_data_json) if request.url.endswith("/api/command") else None,
    )
    page.route("**/api/criteria", lose_first_response)
    button(page, "검증 기준 저장")
    expect(page.locator(".composeFooter96 [role=alert]")).to_be_visible()
    expect(page.get_by_role("button", name="검증 기준 저장", exact=True)).to_be_enabled()
    button(page, "검증 기준 저장")
    expect(page.locator(".sum96")).to_contain_text("일치 5")
    assert len(sent) == 2 and sent[0] == sent[1]
    (saved,) = criteria(page, key)
    assert saved["revision"] == 1
    assert commands == [] and not inspect(page, "graph")["runs"]


def test_dark_inspection_compares_binding_then_branch_without_any_api_invocation(app):
    page = inspection(app, 1280, 720)
    page.emulate_media(reduced_motion="reduce")
    button(page, "다크 모드")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    sent = []
    page.on(
        "request",
        lambda request: sent.append(request.url) if request.method == "POST" else None,
    )
    button(page, "편집")
    page.locator(".openSim95").click()
    summary = page.locator(".sum96")
    diff = page.locator(".diff95")
    expect(summary).to_contain_text("일치 4 (대기까지 4)")
    expect(page.locator(".versions95 .verdict95")).to_have_text(["대기까지 일치", "대기까지 일치"])
    expect(page.locator(".coverage96")).to_contain_text("3.1 확인 대기까지")
    expect(page.locator(".coverage96")).not_to_contain_text("이후")
    link = page.get_by_label("알람 조회에 전달할 값", exact=True)
    rule = page.get_by_label("알람 조회 조건", exact=True)
    link.select_option("state")
    expect(diff).to_contain_text("첫 차이 · 2.1 알람 원인과 조치 방법 조회")
    expect(diff).to_contain_text("설비 ID → EQ-0007")
    expect(diff).to_contain_text("가동 상태 → 이상")
    screenshot(page, "flow96-dark-binding")
    button(page, "변경 취소 후 비교")
    expect(link).to_have_value("eqId")
    expect(summary).to_contain_text("일치 4")
    rule.select_option("비정상")
    expect(diff).to_contain_text("첫 차이 · 1.1 설비 상태 조회")
    expect(diff).to_contain_text("2.2 정상 가동 확인")
    expect(page.locator(".comparison95")).to_contain_text("이후 1개 미검증")
    button(page, "다시 비교")
    expect(diff).to_contain_text("2.2 정상 가동 확인")
    button(page, "변경 취소 후 비교")
    expect(rule).to_have_value("이상")
    expect(summary).to_contain_text("일치 4")
    expect(diff).to_have_count(0)
    assert not sent and not inspect(page, "graph")["runs"]


def test_shift_missing_status_and_human_choice_are_distinct_from_input_and_policy(app):
    page = open_shift(app)
    key = next(w["id"] for w in inspect(page, "graph")["workflows"] if w["name"] == "교대 전 설비 점검")
    button(page, "편집", ".bar")
    page.locator(".simulate80").click()
    page.get_by_label("설비 ID", exact=True).fill("EQ-EMPTY")
    page.get_by_label("현장 확인 담당자 확인 가정").select_option("action_required")
    page.get_by_label("교대자에게 결과 인계 담당자 확인 가정").select_option("completed")
    button(page, "전체 절차 시험")
    button(page, "검증 기준 만들기")
    expect(page.locator(".make96")).to_contain_text("설비 ID EQ-EMPTY · 설비 상태 조회 결과 없음")
    expect(page.get_by_label("상황 이름")).to_have_value(re.compile("결과 없음.*현장 확인 이상.*인계 완료"))
    button(page, "검증 기준 저장")
    expect(page.locator(".comparison95")).to_contain_text("선택한 경로 4개 작업")
    (prior,) = criteria(page, key)
    assert prior["spec"]["decisions"] == {"review": "action_required", "record": "completed"}
    assert prior["spec"]["answers"][0]["state"] == "empty"
    assert prior["spec"]["atSave"] == "match"
    button(page, "기준 수정")
    page.locator(".optional96 summary").click()
    page.get_by_label("건너뛸 작업").select_option("collect")
    footer = page.locator(".composeFooter96")
    expect(footer).to_contain_text("이유를 남겨")
    expect(footer.get_by_role("button", name="변경 저장")).to_be_disabled()
    why = "현장 확인을 한 경우에는 별도 요청으로 처리"
    page.get_by_label("기준을 바꾸는 이유").fill(why)
    expect(footer).to_contain_text("건너뛸 작업을 거쳤습니다")
    button(page, "변경 저장")
    expect(page.locator(".diff95")).to_contain_text("첫 차이 · 2.2 알람 원인 확인")
    expect(page.locator(".comparison95")).to_contain_text(re.compile(r"게시 1판\s*불일치\s*초안\s*불일치"))
    (updated,) = criteria(page, key)
    assert updated["revision"] == 2 and updated["reason"] == why
    assert updated["spec"]["forbid"] == ["collect"]
    for k in ("atSave", "inputs", "answers", "decisions", "path", "human", "data"):
        assert updated["spec"][k] == prior["spec"][k]
    assert not inspect(page, "graph")["runs"]


def test_new_service_keeps_real_trials_out_of_shared_criteria(app, provider):
    page, hits = connect_plant_from_task(app, provider)
    assert len(hits) == 2
    page.locator(".simulate80").click()
    panel = page.locator(".trial81")
    source = page.get_by_label("공장별 정비 설비 조회 시험 자료", exact=True)
    source.select_option("pinned")
    button(page, "전체 절차 시험")
    expect(panel).to_contain_text("EQ-302")
    expect(panel.get_by_role("button", name="검증 기준 만들기")).to_have_count(0)
    button(page, "연습값으로 다시 시험")
    expect(source).to_have_value("custom")
    expect(page.get_by_label("공장", exact=True)).to_have_value("P01")
    expect(page.get_by_label("설비 ID 모의 결과 1행")).not_to_have_value("EQ-302")
    for key, value in [("설비 ID", "S-100"), ("설비명", "연습용 설비"), ("가동 상태", "정비")]:
        field(page, key + " 모의 결과 1행", value)
    button(page, "전체 절차 시험")
    button(page, "검증 기준 만들기")
    button(page, "초안과 검증 기준 저장")
    expect(page.locator(".comparison95")).to_contain_text("일치")
    key = next(
        w["id"]
        for w in inspect(page, "workspace")["workflows"]
        if w.get("draft", {}).get("name") == "설비 인계 준비"
    )
    (saved,) = criteria(page, key)
    assert "P02" not in str(saved) and "EQ-302" not in str(saved)
    assert "P01" in str(saved) and "S-100" in str(saved)
    assert len(hits) == 2
    button(page, "시뮬레이션 닫고 편집으로 돌아가기")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    button(page, "전체 실행", ".bar")
    page.get_by_label("공장", exact=True).select_option("P02")
    button(page, "시험 실행", WHOLE)
    expect(page.locator(WHOLE)).to_contain_text("EQ-302")
    expect(page.locator(WHOLE).get_by_role("button", name="검증 기준 만들기")).to_have_count(0)
    button(page, "가정값으로 다시 시험", WHOLE)
    expect(page.get_by_label("공장", exact=True)).to_have_value("P01")
    expect(page.get_by_label("설비 ID 모의 결과 1행")).not_to_have_value("EQ-302")
    assert len(hits) == 3
    assert criteria(page, key) == [saved]
    assert not inspect(page, "graph")["runs"]
