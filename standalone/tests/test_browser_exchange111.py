"""One reader in tool registration, direct editing and recorded workflow calls."""

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot
from .test_browser import app as app
from .test_browser_flow91 import IO, finish_inspection, inspection

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_editor_selected_field_controls_real_handover_without_copying_its_value(app):
    page = inspection(app)
    button(page, "편집", ".bar")
    node = page.locator('[data-target="collect"] .nodeHeader79')
    node.focus()
    node.click()
    page.locator(".editCall85").nth(1).click()
    page.locator(".prior85").click()
    expect(page.locator(".prior85")).to_contain_text("설비 상태 조회")
    page.locator(".prior85").click()
    page.get_by_label("설비 ID 호출값", exact=True).select_option("EQ-0007")
    button(page, "API 호출", ".inspector79")
    box = page.locator(".reply110 .exchange111")
    button(page, "표로 보기", ".reply110")
    box.locator('[data-field="eqId"]').click()
    box.locator('[data-usage="api"] button').click()
    button(page, "API 호출", ".inspector79")
    expect(box.locator("[data-usage=api]")).to_contain_text("조치 방법 조회")
    expect(box.locator("[data-usage=api]")).to_contain_text("E104")
    expect(box.locator(".field110[aria-pressed=true]")).to_contain_text("E104")
    expect(box.locator(".show111 input")).not_to_be_checked()
    screenshot(page, "exchange111-editor")
    box.locator(".show111 input").check()
    # The alarm is only consulted on one branch. This choice must be explicit.
    fallback = box.get_by_label("결과가 없을 때", exact=True)
    expect(fallback).to_be_visible()
    fallback.select_option("skip")
    expect(box.locator("[data-usage=human]")).to_contain_text("점검 결과 기록")
    expect(box.locator("[data-usage=api]")).to_contain_text("E104")
    expect(box.locator(".show111 input")).to_be_checked()
    button(page, "다크 모드")
    button(page, "표로 보기", ".reply110")
    expect(box.locator('[data-field="code"]')).to_have_attribute("aria-pressed", "true")
    screenshot(page, "exchange111-two-uses")
    # Once both APIs have run, the link reopens the matching side, without dispatch.
    box.locator("[data-usage=api] button").click()
    button(page, "API 호출", ".inspector79")
    expect(box).to_contain_text("센서 연결 확인")
    button(page, "전송한 요청", ".reply110")
    expect(box.locator("[data-usage=origin]")).to_contain_text("E104")
    reads = []
    page.on("request", lambda req: reads.append(req.url) if req.method == "POST" else None)
    box.locator("[data-usage=origin] button").click()
    expect(box.locator(".field110[aria-pressed=true]")).to_contain_text("E104")
    box.locator("[data-usage=api] button").click()
    expect(box.locator("[data-kind=input] [data-point]")).to_contain_text("E104")
    box.locator("[data-usage=origin] button").click()
    expect(box.locator(".show111 input")).to_be_checked()
    assert not reads
    box.locator(".show111 input").uncheck()
    expect(box.locator("[data-usage=human]")).to_have_count(0)
    expect(box.locator("[data-usage=api]")).to_contain_text("조치 방법 조회")
    box.locator(".show111 input").check()
    if fallback.count():
        fallback.select_option("skip")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    draft = next(
        row["draft"]
        for row in inspect(page, "workspace?system_id=EMS")["workflows"]
        if row.get("draft", {}).get("name") == "설비 이상 점검"
    )
    assert "E104" not in str(draft) and not inspect(page, "graph")["runs"]
    source = draft["nodes"]["record"]["review_source"]
    assert source["connection_id"] == "action"
    [alarm] = source["additional"]
    assert (alarm["connection_id"], alarm["field"], alarm["whenMissing"]) == ("alarm", "code", "skip")
    assert draft["nodes"]["collect"]["api_connections"][1]["inputs"]["code"]["result"]["field"] == "code"


def test_recorded_branch_and_review_jump_back_to_exact_field_without_rerunning(app):
    page = inspection(app)
    finish_inspection(page)
    initial = inspect(page, "graph")["runs"]
    start = page.locator("[data-task=lookup] [data-io-call=state]")
    start.focus()
    expect(start).to_be_in_viewport()
    start.click()
    button(page, "최근 결과", IO)
    viewer = page.locator(IO)
    viewer.locator('[data-field="state"]').click()
    expect(viewer.locator("[data-usage=branch]")).to_contain_text("알람 원인과 조치 방법 조회")
    viewer.locator("[data-usage=branch] button").click()
    expect(viewer.locator('[data-step-io="alarm"]')).to_contain_text("E104")
    viewer.locator("[data-usage=api] button").click()
    expect(viewer.locator("[data-kind=input]")).to_contain_text("E104")
    button(page, "응답", IO)
    viewer.locator('[data-field="team"]').click()
    expect(viewer.locator("[data-usage=human]")).to_contain_text("설비 보전")
    viewer.locator("[data-usage=human] button").click()
    expect(viewer).to_contain_text("점검 결과와 후속 조치 내용을 남기세요.")
    expect(viewer.locator(".results104")).to_contain_text("센서 연결 확인")
    viewer.locator(".results104 button.fact103").filter(has_text="설비 보전").click()
    expect(viewer.locator("[data-point]")).to_contain_text("설비 보전")
    button(page, "저장값 JSON", IO)
    button(page, "넓게 보기", IO)
    assert viewer.bounding_box()["width"] > 500
    expect(viewer.locator(".codeLines110")).to_contain_text("설비 보전")
    button(page, "다크 모드")
    screenshot(page, "exchange111-history-dark")
    button(page, "기본 너비", IO)
    assert viewer.bounding_box()["width"] < 500
    assert inspect(page, "graph")["runs"] == initial
