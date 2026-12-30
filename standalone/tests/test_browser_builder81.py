"""Edit, try, and perform the same equipment procedure on the installed web app."""

import re
from copy import deepcopy

import pytest
from playwright.sync_api import expect

from .test_browser import (
    CHROME,
    button,
    end_selected,
    inspect,
    manual_session,
    open_76,
    publish_definition,
    screenshot,
)
from .test_browser import app as app
from .test_browser_flow import branch, edit, submit_fixture
from .test_flow78 import one_job

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def incident(page, service):
    """Same graph as 81-01. Only disposable, locally registered operations are used."""
    out = branch(page, service)
    nodes = out["nodes"]
    first = nodes["lookup"]
    first.update(
        instructions="설비의 가동 상태와 진동값을 확인합니다.",
        inputs=[dict(id="eq", label="설비 ID", type="text", required=True)],
    )
    first["api_connections"][0]["inputs"]["eqId"] = {"input": "eq"}
    first["route"]["otherwise"] = "normal"
    nodes["root"]["children"].append("finish")
    nodes["act"].update(name="상태별 대응", children=["collect", "normal", "review"])
    step = nodes["collect"]
    alarm = step["api_connections"][0]
    alarm["id"] = "alarm"
    last = nodes.pop("action")["api_connections"][0]
    last["inputs"]["code"]["result"].update(job_id="collect", connection_id="alarm")
    step.update(
        name="알람 원인과 조치 방법 조회",
        instructions="발생한 알람 코드로 표준 조치 방법을 찾습니다.",
        api_connections=[alarm, last],
        route=dict(mode="next", connection_id="guide", next="record", empty="", fail=""),
    )
    step.pop("local_result", None)
    nodes["review"].update(
        name="현장 담당자 확인",
        instructions="설비 상태를 직접 확인합니다.",
        route=dict(mode="next", next="record"),
    )
    nodes["normal"] = dict(
        deepcopy(nodes["review"]),
        id="normal",
        name="정상 가동 확인",
        instructions="설비가 정상 상태인지 확인합니다.",
    )
    nodes["finish"] = dict(id="finish", type="t", name="점검 마감", parent="root", children=["record"], deps=[])
    nodes["record"] = dict(
        id="record",
        type="j",
        name="점검 결과 기록",
        parent="finish",
        children=[],
        deps=[],
        instructions="점검 결과와 후속 조치 내용을 남기세요.",
        mode="human",
        result_block="human_confirm",
        human_confirmation=True,
        confirmation_note_required=True,
    )
    return out


def test_graph_edit_route_and_one_api_only(app, provider):
    page, server = app
    base, hits = provider
    key = edit(page, incident(page, open_76(page, server, base)))
    page.set_viewport_size({"width": 1366, "height": 768})
    board = page.locator(".board79")
    expect(board.locator(".edgeChip100[data-from100=lookup]")).to_have_count(3)
    expect(board.locator(".join100")).to_contain_text("3개 경로 합류")
    expect(page.get_by_role("button", name="상세 편집")).to_have_count(0)
    screenshot(page, "builder81-alert")
    port = board.locator('[data-taskid100=lookup][data-port100="lookup~other"]')
    port.drag_to(board.locator('[data-target="review"] .nodeHeader79'))
    expect(
        board.locator('.edgeChip100[data-from100=lookup][data-to100=review] [data-port="other"]')
    ).to_have_count(1)
    expect(board.locator(".edgeChip100[data-from100=lookup]")).to_have_count(2)
    button(page, "실행 취소")
    expect(board.locator(".edgeChip100[data-from100=lookup]")).to_have_count(3)
    port.press("Enter")
    destination = page.get_by_label("다음 작업", exact=True)
    expect(destination).to_be_focused()
    page.keyboard.press("Escape")
    expect(port).to_be_focused()
    page.keyboard.press("Enter")
    expect(destination).to_be_focused()
    destination.select_option("record")
    destination.press("Enter")
    expect(
        board.locator('.edgeChip100[data-from100=lookup][data-to100=record] [data-port="other"]')
    ).to_have_count(1)
    button(page, "실행 취소")
    button(page, "화면에 맞추기", ".footCanvas100")
    board.locator("[data-taskid100=normal][data-port100=new]").click()
    # Keyboard focus reveals the target when the connection inspector
    # has panned the first card above the visible canvas.
    origin = board.locator('[data-target="lookup"] .nodeHeader79')
    origin.focus()
    expect(origin).to_be_in_viewport()
    origin.click()
    expect(page.locator(".toast100")).to_contain_text("순환")
    button(page, "화면에 맞추기", ".footCanvas100")
    board.locator(".join100").click()
    expect(page.locator(".inspector79")).to_contain_text("경로 합류")
    screenshot(page, "builder81-join")
    page.set_viewport_size({"width": 1440, "height": 930})
    collect = board.locator('[data-target="collect"] .nodeHeader79')
    collect.focus()
    expect(collect).to_be_in_viewport()
    collect.click()
    screenshot(page, "builder81-edit")
    button(page, "2.1 2번 조치 방법 조회 · API 입출력")
    button(page, "이 API만 연습", ".lookup110")
    panel = page.locator(".trial81")
    expect(panel).to_contain_text("앞 API 대신 넣을 값")
    page.get_by_label("알람 코드", exact=True).fill("E104")
    button(page, "이 API만 시험", ".trial81")
    expect(panel.locator(".runStats78")).to_contain_text("모의 호출 1회")
    expect(panel.locator(".simEvidence")).to_have_count(1)
    screenshot(page, "builder81-api-mock")
    button(page, "편집으로 돌아가기", ".trial81")
    assert not hits
    button(page, "2.1 2번 조치 방법 조회 · API 입출력")
    button(page, "이 API만 연습", ".lookup110")
    page.locator(".draftWalk83 summary").click()
    button(page, "실제 조회 준비", ".trial81")
    button(page, "시험 시작")
    field = page.get_by_label("알람 코드 *")
    expect(field).to_have_value("")
    field.fill("E104")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-result")).to_contain_text("베어링 점검")
    assert hits == ["/ems/action?code=E104"]
    saved = inspect(page, "workspace?workflow_id=" + key)["workflow"]
    assert len(saved["draft"]["nodes"]["collect"]["api_connections"]) == 2
    assert saved["published"]["nodes"]["lookup"]["route"]["otherwise"] == "normal"
    assert not inspect(page, "graph")["runs"]
    screenshot(page, "builder81-api-read")


def test_live_job_continues_at_next_api_and_rejoins(app, provider):
    page, server = app
    base, hits = provider
    key = publish_definition(page, incident(page, open_76(page, server, base)))
    page.goto(server.origin + f"/procedures?id={key}&v=1")
    published = page.locator(".publishedPaths")
    expect(published.locator('[data-task="record"]')).to_have_count(1)
    expect(published.locator(".join100")).to_contain_text("3개 경로 합류")
    # Exercise direct navigation without first loading the lazy editor CSS.
    expect(published.locator(".caps100:has(.join100)")).to_have_css("position", "absolute")
    columns = published.locator(
        "[data-key100]:is([data-key100=collect],[data-key100=normal],[data-key100=review])"
    ).evaluate_all("lanes => lanes.map(n => n.getBoundingClientRect().left)")
    assert len(columns) == 3 and columns[0] < columns[1] < columns[2]
    expect(published).not_to_contain_text("가동 상태 = 이상")
    screenshot(page, "builder81-published")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    expect(page.locator(".runtime81 .edgeChip100[data-from100=lookup]")).to_have_count(3)
    page.get_by_label("설비 ID *").fill("EQ-0007")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    expect(page.locator(".livePath78")).to_contain_text("조건 1 일치")
    expect(page.locator(".livePath78")).to_have_css("display", "flex")
    expect(page.locator('[data-target="normal"]')).to_contain_text("다른 경로")
    expect(page.locator('[data-target="record"]')).to_contain_text("대기")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".runtime81 .liveDetail81 .head85")).to_contain_text("현재 작업")
    button(page, "2.1 1번 알람 이력 조회 · 이 API만 조회")
    assert hits == ["/ems/state?eqId=EQ-0007"]
    button(page, "이 API만 조회", ".aFoot")
    expect(page.locator(".c71-result")).to_contain_text("E104")
    expect(page.locator(".workDetail81")).to_contain_text("다음 API 대기")
    expect(page.get_by_role("button", name="결과 확정", exact=True)).to_have_count(0)
    expect(page.get_by_role("button", name="수행 마치기", exact=True)).to_have_count(0)
    screenshot(page, "builder81-checkpoint")
    button(page, "회차 새로고침")
    button(page, "2.1 2번 조치 방법 조회 · 이 API만 조회")
    button(page, "이 API만 조회", ".aFoot")
    expect(page.locator(".c71-result")).to_contain_text("베어링 점검")
    expect(page.locator(".join100")).to_contain_text("2.1에서 도착")
    expect(page.locator('[data-target="review"]')).to_contain_text("건너뜀")
    assert hits == ["/ems/state?eqId=EQ-0007", "/ems/alarm?eqId=EQ-0007", "/ems/action?code=E104"]
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".liveDetail81 h2")).to_contain_text("점검 결과 기록")
    screenshot(page, "builder81-arrival")
    end_selected(page, "알람 원인 확인 후 전달", manual=True, required=True)
    assert len(inspect(page, "graph")["runs"]) == 1


def test_review_only_result_in_draft_and_run(app, provider):
    page, server = app
    base, hits = provider
    definition = branch(page, open_76(page, server, base))
    nodes = definition["nodes"]
    nodes["lookup"].pop("route")
    nodes["act"]["children"] = ["review"]
    del nodes["action"], nodes["collect"]
    key = edit(page, definition)
    page.locator('[data-target="review"] .nodeHeader79').click()
    page.get_by_label("1.1 설비 상태 조회 · 진동값 표시").uncheck()
    expect(page.locator('[data-target="review"]')).to_contain_text("1.1 설비 상태 조회")
    expect(page.locator('[data-target="review"]')).to_contain_text("가동 상태 · 설비 ID")
    page.locator(".toolbar79 .simulate80").click()
    button(page, "전체 절차 시험", ".trial81")
    facts = page.locator(".trial81 .results104")
    expect(facts).to_contain_text("설비 ID")
    expect(facts).to_contain_text("가동 상태")
    expect(facts).not_to_contain_text("진동값")
    button(page, "확인 완료", ".trial81")
    button(page, "편집으로 돌아가기", ".trial81")
    assert not hits
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    saved = inspect(page, "workspace?workflow_id=" + key)["workflow"]["draft"]["nodes"]["review"]
    assert saved["review_source"] == dict(
        job_id="lookup",
        connection_id="state",
        columns=["state", "eqId"],
        whenMissing="skip",
        label="가동 상태 외 1개",
    )
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    page.locator(".runtime81 .stage81").first.click()
    button(page, "이 단계만 수행", ".aFoot")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".liveDetail81 .received86")).to_have_count(2)
    expect(page.locator(".liveDetail81 .received86").last).to_contain_text("EQ-0007")
    screenshot(page, "builder81-review")
    end_selected(page, "직접 가동 상태 확인", manual=True)
    assert hits == ["/ems/state?eqId=EQ-0007"]


def test_one_api_can_load_dependent_choices_before_query(app, provider):
    page, server = app
    base, hits = provider
    definition = incident(page, open_76(page, server, base))
    definition["nodes"]["lookup"]["inputs"] = [
        dict(id="site", name="사업장", type="text", required=True),
        dict(id="other", name="별도 작업 메모", type="text", required=True),
        dict(
            id="system",
            name="설비 시스템",
            type="single",
            depends_on="site",
            options_source="common",
            options_query={"kind": "systems"},
            required=True,
        ),
        dict(id="eq", name="설비 ID", type="single", options=["EQ-0007"], depends_on=["system"], required=True),
    ]
    edit(page, definition)
    button(page, "1.1 1번 설비 상태 조회 · API 입출력")
    button(page, "이 API만 연습", ".lookup110")
    panel = page.locator(".trial81 .entryForm78")
    expect(panel).to_contain_text("사업장")
    expect(panel).to_contain_text("설비 시스템")
    expect(panel).not_to_contain_text("별도 작업 메모")
    page.locator(".draftWalk83 summary").click()
    button(page, "실제 조회 준비", ".trial81")
    button(page, "시험 시작")
    expect(page.get_by_label("별도 작업 메모 *")).to_have_count(0)
    expect(page.get_by_label("설비 시스템", exact=True)).to_be_disabled()
    page.get_by_label("사업장 *").fill("S1")
    page.get_by_label("설비 시스템 *").select_option(label="EMS")
    page.get_by_label("설비 ID *").select_option(label="EQ-0007")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-result")).to_contain_text("EQ-0007")
    assert hits == ["/ems/state?eqId=EQ-0007"]


@pytest.mark.parametrize("failed", [False, True])
def test_single_api_restart_is_still_one_read_after_edit_or_failure(app, provider, failed):
    page, server = app
    base, hits = provider
    definition = incident(page, open_76(page, server, base))
    first = definition["nodes"]["lookup"]
    first["api_connections"].append(definition["nodes"]["collect"]["api_connections"][0])
    first["route"] = {"mode": "end"}
    if failed:
        link = first["api_connections"][0]
        apis = inspect(page, "catalog")["api_catalog"]["apis"]
        op = next(a for a in apis if a["id"] == link["operation_id"])
        op.update(url="/unavailable", source_path="/unavailable")
        link["version"] = submit_fixture(page, "api_save", op["revision"], api=op)["api"]["version"]
    key = publish_definition(page, one_job(definition, "lookup", first))
    page.goto(server.origin + f"/procedures?id={key}&v=1")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    first_api = page.get_by_role("button", name="1.1 1번 설비 상태 조회 · 이 API만 조회")
    second_api = page.get_by_role("button", name="1.1 2번 알람 이력 조회 · 이 API만 조회")
    page.get_by_label("설비 ID *").fill("EQ-0007")
    button(page, "입력 저장")
    first_api.click()
    button(page, "이 API만 조회", ".aFoot")
    if failed:
        expect(page.locator(".c71-result")).to_contain_text("실패")
    else:
        expect(second_api).to_be_visible()
        second_api.click()
        page.get_by_label("설비 ID *").fill("EQ-0001")
        button(page, "입력 저장")
        expect(page.locator('[data-target="lookup"]')).to_contain_text("재검토")
    expect(second_api).to_have_count(0)
    expect(first_api).to_be_enabled()
    first_api.click()
    button(page, "이 API만 조회", ".aFoot")
    expect(page.locator(".confirmation")).to_contain_text("설비 상태 조회")
    assert len(hits) == 1
    button(page, "다시 실행", ".confirmation")
    if failed:
        expect(page.locator(".aFoot [role=alert]")).to_be_visible()
        assert hits == ["/ems/unavailable?eqId=EQ-0007"] * 2
    else:
        expect(second_api).to_be_visible()
        assert hits == ["/ems/state?eqId=EQ-0007", "/ems/state?eqId=EQ-0001"]
