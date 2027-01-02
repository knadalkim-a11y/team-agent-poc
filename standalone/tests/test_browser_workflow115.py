"""Workflow field choices persist through execution, publication and later editing."""

import pytest
from playwright.sync_api import expect

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    field,
    inspect,
    login,
    procedure_action,
    screenshot,
    submit_fixture,
)
from .test_browser import app as app
from .test_browser_reference114 import DATE, ID, _tool
from .test_browser_reference114 import inspection as inspection
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_selected_workflow_fields_in_trial_and_publication(app, inspection):
    page, server = app
    page.set_viewport_size({"width": 1440, "height": 960})
    origin, hits, *_ = inspection
    url = origin + "/inspection"
    name = "설비 점검표 조회"
    assert grant(server.data, url, scope="none", method="GET").returncode == 0
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    route = next(r for r in inspect(page, "connections")["routes"] if r["path"] == "/inspection")
    op = _tool(0)
    op.update(
        name=name,
        purpose=name,
        service_id=route["id"],
        method="GET",
        url=url + "?date=" + DATE,
        http101=True,
        inputs=[dict(op["inputs"][0], label="설비 번호")],
        omitted_inputs=[
            dict(location="query", type="string", key="date", label="고정 점검일", required=True, fixed=True),
            dict(location="query", type="string", key="shift", label="근무조"),
        ],
        fields=[
            dict(path="internal", label="내부 상태", type="string", workflow_hidden=True),
            dict(op["fields"][0], label="확인 설비"),
        ],
        response_files=[
            dict(kind="base64", path=["unused"], label="내부 파일", workflow_hidden=True),
            dict(op["response_files"][0], label="점검 내역"),
        ],
    )
    submit_fixture(page, "api_save", api=op)
    page.reload()
    procedure_action(page, "절차 등록")
    field(page, "절차 이름", "설비별 점검 내역 확인")
    button(page, "첫 작업 추가")
    button(page, "도구 연결", ".task114")
    search = page.get_by_label("API 검색", exact=True)
    search.fill("내부 파일")
    option = page.locator(".catalog116 .choice114").filter(has_text=name)
    expect(option).to_have_count(0)
    search.fill("점검 내역")
    expect(option).to_contain_text("요청 1 · 산출물 2")
    screenshot(page, "115-workflow-catalog")
    option.click()

    def check_card(card):
        expect(card.locator("[data-input]")).to_have_count(1)
        expect(card).to_contain_text("설비 번호")
        expect(card.locator("[data-output]")).to_have_count(2)
        expect(card.locator('[data-output="equipment_id"]')).to_contain_text("확인 설비")
        expect(card.locator('[data-output="@file/1"]')).to_contain_text("점검 내역")
        for hidden in ("equipment_id", "고정 점검일", DATE, "근무조", "내부 상태", "내부 파일"):
            expect(card).not_to_contain_text(hidden)

    task = page.locator(".task114")
    check_card(task)
    task.locator(".input114 .chooseArrow116").click()
    field(page, "설비 번호", ID)
    button(page, "적용", ".mapping116")
    button(page, "실행", ".task114")
    expect(task.locator('[data-output="@file/1"]')).to_contain_text("점검표.xlsx")
    check_card(task)
    assert hits == [("/inspection", {"date": [DATE], "equipment_id": [ID]}, None)]
    screenshot(page, "115-workflow-trial")
    button(page, "전체 그래프")
    graph = page.locator('.dataFace114[data-job="1.1"]')
    check_card(graph)
    graph.locator('[data-output="@file/1"]').first.click()
    expect(page.locator(".inspector116")).to_contain_text("점검 내역")
    screenshot(page, "115-workflow-graph")
    button(page, "데이터 흐름")
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    button(page, "게시 검토", ".cardHeader114")
    button(page, "게시하기")
    expect(page.get_by_role("button", name="다시 편집", exact=True)).to_be_visible()
    check_card(page.locator(".publishedCard114"))
    screenshot(page, "115-workflow-published")
    button(page, "전체 그래프", ".publishedTabs114")
    check_card(graph)
    button(page, "다시 편집")
    check_card(task)
    assert len(hits) == 1
