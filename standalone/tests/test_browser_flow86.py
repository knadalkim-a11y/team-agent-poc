"""The 86 acceptance tasks go through the built client and the real HTTP service."""

import re

import pytest
from playwright.sync_api import expect

from ees.starters import _procedures, _shift

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    field,
    inspect,
    login,
    manual_session,
    publish_definition,
    screenshot,
    submit_fixture,
)
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
UNIT = ".unitPanel84"


def open_shift(app, width=1366, height=768):
    page, server = app
    page.set_viewport_size(dict(width=width, height=height))
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="교대 전 설비 점검").click()
    expect(page.locator(".bookTitle")).to_have_text("교대 전 설비 점검")
    page.locator(".publishedPaths").wait_for()
    return page


def panel(page, selector=UNIT):
    a = page.locator(selector)
    expect(a).to_be_visible()
    assert not page.locator("dialog[open], [role=dialog]:visible").count()
    assert not a.locator('[role="tab"]').count()
    assert a.evaluate("e=>e.scrollWidth<=e.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1")
    assert not re.search(r"undefined|NaN|\[object Object\]|nullnull", a.inner_text())
    return a


def confirm_decision(panel, label):
    # A fast click where the Start button was is intentionally treated as a double click.
    decision = panel.get_by_role("button", name=label, exact=True)
    expect(decision).to_be_enabled()
    decision.press("Enter")


def test_single_request_history_can_expand_and_collapse_six_rows(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").first.wait_for()
    spec = dict(_procedures())["equipment"]
    spec["name"] = spec["nodes"]["root"]["name"] = "전체 설비 단일 조회"
    spec["nodes"]["find"]["api_connections"][0]["filters"] = []
    publish_definition(page, spec)
    page.reload()
    page.locator(".library .jump").filter(has_text=spec["name"]).click()
    page.locator('.apiRun84[data-api84="equipment"]').click()
    page.get_by_label("생산 라인", exact=True).select_option("A")
    button(page, "API 호출", UNIT)
    button(page, "실행 기록", UNIT)
    rows = page.get_by_role("region", name="조회 결과 6건").locator("tbody tr")
    expect(rows).to_have_count(5)
    button(page, "전체 6건 보기", ".saved84")
    expect(rows).to_have_count(6)
    button(page, "5건만 보기", ".saved84")
    expect(rows).to_have_count(5)


def test_independent_job_and_one_api_history(app):
    page = open_shift(app)
    screenshot(page, "flow86-home")
    button(page, "2.2 알람 원인 확인 · 작업 실행")
    a = panel(page)
    expect(a.get_by_role("button", name="작업 실행")).to_be_in_viewport()
    expect(a.get_by_role("button", name="시험 실행")).to_have_count(0)
    page.get_by_label("설비 ID", exact=True).fill("EQ-0456")
    screenshot(page, "flow86-job")
    assert not inspect(page, "graph")["runs"]
    button(page, "작업 실행", UNIT)
    expect(a).to_contain_text("수행 완료")
    expect(a).to_contain_text("API 호출 2회")
    expect(a).to_contain_text("E104")
    expect(a).to_contain_text("다음 작업은 실행하지 않음")
    expect(a.locator(".ref86 strong")).to_have_text("EQ-0456")
    a.get_by_label("API 선택", exact=True).select_option(index=1)
    expect(a).to_contain_text("센서 연결 확인")
    (job,) = inspect(page, "graph")["runs"]
    assert job["unit84"]["kind"] == "job" and job["status"] == "completed"
    page.locator('.apiRun84[data-api84="guide"]').click()
    expect(a).to_have_attribute("data-scope84", "api")
    page.get_by_label("알람 코드", exact=True).fill("E888")
    button(page, "API 호출", UNIT)
    expect(a).to_contain_text("설비 점검 이력 확인")
    expect(a).to_contain_text("API 호출 1회")
    button(page, "실행 기록", UNIT)
    expect(page.locator("main")).to_contain_text("설비 점검 이력 확인")
    screenshot(page, "flow86-api-history")
    runs = inspect(page, "graph")["runs"]
    assert len(runs) == 2
    api = next(r for r in runs if r["unit84"]["kind"] == "api")
    run = inspect(page, "workspace?run_id=" + api["id"])["run"]
    (attempt,) = run["attempts"]
    (call,) = attempt["result"]["connections"]
    assert call["id"] == "guide" and call["requests"][0]["values"] == {"code": "E888"}


def test_stage_review_hold_resume_uses_one_target(app):
    page = open_shift(app, 1280, 720)
    button(page, "2단계 실행 · 상태별 대응", ".publishedPaths")
    a = panel(page)
    page.get_by_label("설비 ID", exact=True).fill("EQ-0456")
    button(page, "단계 실행", UNIT)
    act = a.get_by_role("button", name="판정 기록")
    expect(act).to_be_disabled()
    expect(act).to_be_in_viewport()
    expect(a.locator(".ref86 strong")).to_have_text("EQ-0456")
    page.get_by_label("담당자 판정", exact=True).select_option("unknown")
    page.get_by_label("보류 사유", exact=True).fill("교대 후 재확인")
    confirm_decision(a, "보류하고 메모 남기기")
    expect(a).to_contain_text("보류한 작업")
    page.reload()
    expect(a.locator(".ref86 strong")).to_have_text("EQ-0456")
    expect(a).to_contain_text("교대 후 재확인")
    screenshot(page, "flow86-held")
    for item in a.locator(".tick84 input").all():
        item.check()
    page.get_by_label("담당자 판정", exact=True).select_option("action_required")
    expect(act).to_be_in_viewport()
    button(page, "실행 패널 닫기", UNIT)
    expect(a).to_have_count(0)
    page.locator(".library .jump").filter(has_text="교대 전 설비 점검").click()
    expect(a.locator(".tick84 input:checked")).to_have_count(2)
    expect(page.get_by_label("담당자 판정", exact=True)).to_have_value("action_required")
    act.click()
    expect(a).to_contain_text("수행 완료")
    expect(a).to_contain_text("API 호출 2회")
    a.get_by_label("API 선택", exact=True).select_option(index=1)
    expect(a).to_contain_text("센서 연결 확인")
    expect(a).to_contain_text("교대자에게 결과 인계")
    expect(a.locator(".ref86 strong")).to_have_text("EQ-0456")
    (run,) = inspect(page, "graph")["runs"]
    assert run["status"] == "completed" and run["unit84"]["kind"] == "stage"
    screenshot(page, "flow86-stage-finished")


def test_full_shift_handoff_and_ledger(app):
    page = open_shift(app, 1440, 900)
    manual_session(page)
    button(page, "업무 시작")
    field(page, "설비 ID *", "EQ-0007")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    button(page, "연결된 API 실행")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    card = page.locator(".liveDetail81")
    expect(card.locator(".received86")).to_contain_text("센서 연결 확인")
    expect(card.locator(".ref86 strong")).to_have_text("EQ-0007")
    card.locator(".tick83 input").check()
    button(page, "완료", ".aChoices")
    expect(card.get_by_role("button", name="판정 기록")).to_be_disabled()
    field(page, "확인 메모 (필수)", "다음 교대자에게 전달")
    screenshot(page, "flow86-received")
    button(page, "판정 기록")
    expect(card).not_to_contain_text("human_input")
    button(page, "수행 마치기", ".bar")
    button(page, "마치기", ".replace83")
    expect(page.locator("main")).to_contain_text("다음 교대자에게 전달")
    (item,) = inspect(page, "graph")["runs"]
    assert item["status"] == "completed" and not item.get("unit84")
    run = inspect(page, "workspace?run_id=" + item["id"])["run"]
    assert [r["job_id"] for r in run["path"]["receipts"]] == ["lookup", "collect", "record"]


def test_linked_inputs_manual_probe_and_branch_editor(app):
    page = open_shift(app)
    button(page, "편집", ".bar")
    collect = page.locator('[data-target="collect"] .nodeHeader79')
    collect.focus()
    expect(collect).to_be_in_viewport()
    collect.click()
    a = panel(page, ".inspector79")
    for key in (".io86", ".routeSummary85", ".arrive86"):
        expect(a.locator(key)).to_be_in_viewport()
    screenshot(page, "flow86-edit")
    a.locator(".editCall85").nth(1).click()
    a.locator(".prior85").click()
    page.get_by_label("설비 ID 호출값", exact=True).fill("EQ-0007")
    button(page, "API 호출", ".inspector79")
    a.locator("[data-usage=api] button").click()
    button(page, "API 호출", ".inspector79")
    expect(a.locator(".source-values")).to_contain_text("E104")
    # The first lookup must retain the compact inspector layout, even
    # before the separate API registration screen has ever been opened.
    expect(a.locator(".lookup85 .operation-bar")).to_have_css("padding-top", "6px")
    expect(a.locator(".lookup85 .sample-bits").first).to_have_css("margin-top", "8px")
    expect(a).to_contain_text("센서 연결 확인")
    expect(a.get_by_role("button", name="API 호출", exact=True)).to_have_count(1)
    screenshot(page, "flow86-linked")
    mode = page.get_by_label("보낼 값 출처", exact=True)
    mode.select_option("manual")
    page.get_by_label("알람 코드 이번 호출에 입력할 값", exact=True).fill("E888")
    button(page, "API 호출", ".inspector79")
    expect(a).to_contain_text("설비 점검 이력 확인")
    mode.select_option("linked")
    expect(a.locator(".source-values")).to_contain_text("E104")
    page.set_viewport_size({"width": 390, "height": 844})
    expect(a.locator(".lookup85 .source-ref > .select select").first).to_have_css("font-size", "16px")
    assert not inspect(page, "graph")["runs"]


def test_new_procedure_api_and_publication_from_blank(app):
    page = open_shift(app)
    button(page, "절차 등록", "main")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    for label, value in [
        ("절차 이름", "수리 요청 전 점검"),
        ("1단계 이름", "상태 확인"),
        ("1.1 작업", "현재 상태 확인"),
    ]:
        field(page, label, value)
    task_name = page.get_by_label("1.1 작업", exact=True)
    expect(task_name).to_be_focused()
    expect(task_name).to_have_css("outline-style", "solid")
    button(page, "편집기에서 열기")
    button(page, "API 연결", ".inspector79")
    a = panel(page, ".inspector79")
    a.get_by_placeholder("API, 주소, 입력 항목 검색").fill("설비 상태")
    a.locator(".pick-name").filter(has_text="설비 상태 조회").first.click()
    page.get_by_label("설비 ID 호출값", exact=True).select_option("EQ-0007")
    button(page, "API 호출", ".inspector79")
    expect(a.locator(".live-result")).to_contain_text("이상")
    button(page, "작업에 연결", ".inspector79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("수리 요청 전 점검")
    page.locator(".apiRun84").first.click()
    # The probe value must never become a production default.
    entry = page.locator(UNIT).get_by_label("설비 ID", exact=True)
    expect(entry).to_have_value("")
    entry.fill("EQ-0007")
    assert not inspect(page, "graph")["runs"]
    button(page, "API 호출", UNIT)
    expect(page.locator(UNIT)).to_contain_text("수행 완료")
    (run,) = inspect(page, "graph")["runs"]
    assert run["unit84"]["kind"] == "api"


def test_path_and_source_inspection_are_inline(app):
    page = open_shift(app, 1366, 768)
    button(page, "2.2 알람 원인 확인 · 작업 실행")
    button(page, "실행 패널 닫기", UNIT)
    # The three outcomes now stay visible in the selected task's panel.
    a = panel(page, ".overview94")
    expect(a.locator(".route94").filter(has_text="여기서 종료")).to_have_count(2)
    for text in ("성공", "교대자에게 결과 인계", "결과 없음", "호출 실패"):
        expect(a).to_contain_text(text)
    button(page, "작업 상세 보기", ".overview94")
    a = panel(page, ".infoTask84")
    expect(a.locator(".intent86")).to_be_in_viewport()
    expect(a.locator("details.apiTech86[open]")).to_have_count(0)
    button(page, "닫기", ".infoTask84")
    page.locator('[data-task="record"] .receive103').click()
    sender = page.get_by_role("button", name=re.compile("전달 보기$")).first
    sender.focus()
    expect(sender).to_be_in_viewport()
    # Activate the focused sender without racing the canvas pan.
    sender.press("Enter")
    expect(panel(page, ".infoTask84")).to_contain_text("이 경로로 전달되는 값")
    screenshot(page, "flow86-transfer")
    assert not inspect(page, "graph")["runs"]


def test_branch_and_handoff_rules_survive_publication(app):
    page = open_shift(app, 1280, 720)
    button(page, "편집", ".bar")
    page.locator('[data-target="lookup"] .nodeHeader79').click()
    a = panel(page, ".inspector79")
    a.locator(".routeSummary85").click()
    a.locator("details.rule85>summary").nth(1).click()
    field(page, "조건 2 비교값", "점검")
    page.get_by_label("조건 2 다음 작업", exact=True).select_option("review")
    box = page.locator('.edgeChip100[data-from100="lookup"][data-to100="review"]')
    expect(box).to_contain_text("점검")
    expect(page.locator('[data-key100="review"]')).to_contain_text("현장 확인")
    a.locator(".exceptions85>summary").click()
    destination = page.get_by_label("호출 실패 시 다음 작업", exact=True)
    destination.select_option(destination.locator("option").filter(has_text="종료").first.get_attribute("value"))
    expect(destination).to_have_value("")
    expect(box.locator('[data-port="fail"]')).to_have_count(0)
    screenshot(page, "flow86-change-branch")
    # The last task is below this 720px viewport. React Flow pans the
    # canvas itself, so browser scrolling cannot reliably reveal it.
    button(page, "화면에 맞추기", ".footCanvas100")
    record = page.locator('[data-target="record"] .nodeHeader79')
    expect(record).to_be_in_viewport(ratio=0.95)
    record.click()
    source = page.get_by_label("2.2 조치 방법 조회 · 조치 방법 표시", exact=True)
    missing = page.get_by_label("2.2 조치 방법 조회 결과가 없을 때", exact=True)
    expect(source).to_be_checked()
    source.uncheck()
    expect(missing).to_have_count(0)
    source.check()
    a.locator(".missing104 > summary").click()
    expect(missing).to_have_value("skip")
    missing.select_option("note")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".publishedPaths")).to_be_visible()
    page.reload()
    expect(page.locator(".publishedPaths")).to_be_visible()
    graph = inspect(page, "graph")
    proc = next(w for w in graph["workflows"] if w["name"] == "교대 전 설비 점검")
    assert proc["version"] == 2 and not graph["runs"]
    n = inspect(page, "workspace?workflow_id=" + proc["id"])["workflow"]["published"]["nodes"]
    assert n["lookup"]["route"]["rules"][1]["value"] == "점검"
    assert n["lookup"]["route"]["rules"][1]["to"] == "review"
    assert n["lookup"]["route"]["fail"] == ""
    assert n["record"]["review_source"]["whenMissing"] == "note"


def test_dependency_api_confirmations_keep_one_job_verdict(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").first.wait_for()
    spec = _shift()
    nodes = spec["nodes"]
    spec["name"] = nodes["root"]["name"] = "선행 작업 방식의 결과 확인"
    spec["job_order"] = "dependencies"
    spec["nodes"] = {k: nodes[k] for k in ("root", "initial", "lookup")}
    nodes["root"]["children"] = ["initial"]
    task = nodes["lookup"]
    task.pop("route")
    task.update(human_confirmation=True, confirmation_items=[{"id": "check", "name": "상태 확인"}])
    key = publish_definition(page, spec)
    run = submit_fixture(page, "start_run", workflow_id=key, version=1, inputs={"eq": "EQ-0007"})["run"]
    assert not run.get("path")
    submit_fixture(page, "execute_job", run["revision"], run_id=run["id"], job_id="lookup")
    page.goto(server.origin + "/records?run=" + run["id"])
    page.locator(".library .jump").filter(has_text=spec["name"]).click()
    button(page, "완료", ".aChoices")
    button(page, "결과 확정")
    expect(page.locator("main")).to_contain_text("판정을 기록했습니다")
    saved = inspect(page, "workspace?run_id=" + run["id"])["run"]
    assert saved["jobs"]["lookup"]["status"] == "completed"
    assert [d["item_id"] for d in saved["jobs"]["lookup"]["decisions"]] == ["job"]

    button(page, "수행 마치기", ".bar")
    summary = page.locator(".finish83")
    expect(summary).to_contain_text("1 / 1개 작업 완료")
    expect(summary).not_to_contain_text("미점검")
    expect(summary).not_to_contain_text("완료로 집계되지 않습니다")
    button(page, "마치기", ".replace83")
    page.locator(".attempts").first.wait_for()


def test_custom_judgments_stay_editable_and_keep_the_original_private_runner(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").first.wait_for()
    spec = _shift()
    nodes = spec["nodes"]
    spec["name"] = nodes["root"]["name"] = "현장 인수 판정"
    nodes["root"]["children"] = ["initial"]
    spec["nodes"] = {k: nodes[k] for k in ("root", "initial")}
    spec["nodes"]["lookup"] = {
        "id": "lookup",
        "type": "j",
        "parent": "initial",
        "name": "담당자 판정",
        "children": [],
        "deps": [],
        "mode": "human",
        "result_block": "human_confirm",
        "inputs": [],
        "instructions": "확인 후 판정하세요.",
        "judgments": [{"id": "accepted", "label": "인수 승인", "status": "completed"}],
        "completion": {"rule": "인수 확인"},
    }
    key = publish_definition(page, spec)
    page.goto(server.origin + "/procedures?id=" + key)
    expect(page.locator(".bookTitle")).to_have_text(spec["name"])
    button(page, "편집", ".bar")
    expect(page.locator(".toolbar79")).to_be_visible()
    expect(page.get_by_role("button", name=re.compile("이 작업만 실행|이 단계만 실행"))).to_have_count(0)
    button(page, "전체 실행", ".toolbar79")
    button(page, "초안 실행")
    button(page, "인수 승인", ".aChoices")
    button(page, "판정 기록")
    expect(page.locator("main")).to_contain_text("필수 작업을 모두 마쳤습니다.")
    expect(page.locator("main")).to_contain_text("초안 실행 완료")
    assert not inspect(page, "graph")["runs"]
    assert (
        inspect(page, "workspace?workflow_id=" + key)["workflow"]["draft"]["nodes"]["lookup"]["judgments"]
        == spec["nodes"]["lookup"]["judgments"]
    )


def test_static_native_choices_and_human_confirmation_in_scoped_execution(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").first.wait_for()
    spec = _shift()
    nodes = spec["nodes"]
    title = "교대 근무조 인계"
    spec["name"] = nodes["root"]["name"] = title
    spec["nodes"] = {k: nodes[k] for k in ("root", "initial", "lookup")}
    nodes["root"]["children"] = ["initial"]
    spec["nodes"]["lookup"] = {
        "id": "lookup",
        "type": "j",
        "parent": "initial",
        "name": "근무조 확인",
        "children": [],
        "deps": [],
        "mode": "human",
        "result_block": "human_confirm",
        "inputs": [dict(id="shift", label="근무조", type="single", options=["day", "night"], required=True)],
        "instructions": "근무조를 확인하세요.",
        "confirmation_items": [{"id": "old", "name": "이전 확인 항목"}],
        "completion": {"rule": "근무조 확인 완료"},
    }
    key = publish_definition(page, spec)
    page.reload()
    page.locator(".library .jump").filter(has_text=title).first.click()
    page.locator(".jobRun84").first.click()
    a = panel(page)
    choice = a.get_by_role("combobox", name="근무조")
    choice.select_option("night")
    button(page, "작업 실행", UNIT)
    expect(a).not_to_contain_text("이전 확인 항목")
    confirm_decision(a, "확인 완료")
    expect(a).to_contain_text("수행 완료")
    (row,) = inspect(page, "graph")["runs"]
    done = inspect(page, "workspace?run_id=" + row["id"])["run"]
    assert done["workflow_id"] == key and done["inputs"]["shift"] == "night"
    assert done["jobs"]["lookup"]["status"] == "completed"


def test_unlink_last_read_and_republish_both_human_destinations(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").first.wait_for()
    spec = _shift()
    nodes = spec["nodes"]
    title = "현장 판정 분리 후 인계"
    spec["name"] = nodes["root"]["name"] = title
    review = nodes["review"]
    route = review["route"]
    check = dict(nodes["lookup"]["api_connections"][0], inputs={"device": {"constant": "EQ-0007"}})
    review.update(
        mode="tool",
        human_confirmation=True,
        result_block="human_confirm",
        api_connections=[check],
        route={**route, "connection_id": check["id"], "emptyMode": "verify", "fail": "", "empty": ""},
    )
    key = publish_definition(page, spec, legacy_server=server)
    page.reload()
    page.locator(".library .jump").filter(has_text=title).first.click()
    button(page, "편집", ".bar")
    page.locator('[data-target="review"] .nodeHeader79').click()
    a = panel(page, ".inspector79")
    a.locator(".editCall85").first.click()
    button(page, "작업에서 API 분리")
    button(page, "분리")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".publishedPaths")).to_be_visible()
    page.reload()
    expect(page.locator(".publishedPaths")).to_be_visible()
    current = inspect(page, "workspace?workflow_id=" + key)["workflow"]
    manual = current["published"]["nodes"]["review"]
    assert current["published_version"] == 2 and manual["mode"] == "human"
    assert manual["route"] == route
    assert not manual.get("api_connections")


def test_mobile_linked_result_reveals_receiver_after_render(app):
    page = open_shift(app, 390, 844)
    page.get_by_role("button", name=re.compile("알람 원인 확인 확대$")).click()
    expect(page.locator(".zoomTask100")).to_have_count(0)
    button(page, "API 펼치기", ".publishedPaths")
    page.locator('[data-target="collect"] .jobResult91').click()
    button(page, "입출력 닫기")
    button(page, "편집", ".bar")
    # Editing keeps the API's current job. Wait for React Flow to reveal
    # the selected task instead of clicking a transient overview overlay.
    item = page.locator('.builder100 .task100[data-key100="collect"]:not([inert]) .nodeHeader79')
    expect(item).to_be_in_viewport(ratio=0.9)
    expect(page.locator(".zoomTask100")).to_have_count(0)
    item.focus()
    item.click()
    a = panel(page, ".inspector79")
    a.locator(".editCall85").nth(1).click()
    a.locator(".prior85").click()
    page.get_by_label("설비 ID 호출값", exact=True).fill("EQ-0007")
    # Let a browser paint a pending request before React commits the returned rows.
    device = page.context.new_cdp_session(page)
    try:
        device.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        button(page, "API 호출", ".inspector79")
        a.locator("[data-usage=api] button").click()
        button(page, "API 호출", ".inspector79")
        expect(a.locator(".live-result")).to_contain_text("센서 연결 확인")
        target = a.locator("[data-usage=human] b")
        expect(target).to_contain_text("교대자에게 결과 인계")
        expect(target).to_be_in_viewport(ratio=0.95)
        expect(a.locator(".live-result")).to_be_in_viewport(ratio=0.95)
        assert not inspect(page, "graph")["runs"]
    finally:
        device.send("Emulation.setCPUThrottlingRate", {"rate": 1})
        device.detach()
