"""Verify the editor with fresh user-created procedures and an HTTP listener."""

import json

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, audit, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_browser_http109 import expect_response109
from .test_http109 import gateway109 as gateway109

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def new_tool(page, server, g):
    page.set_viewport_size({"width": 1366, "height": 820})
    login(page, ADMIN, server.password)
    space(page, "guide")
    button(page, "절차 등록")
    button(page, "전체 그래프")
    page.get_by_label("절차 이름", exact=True).fill("미처리 요청 점검")
    page.get_by_label("첫 작업 이름", exact=True).fill("미처리 요청 조회")
    button(page, "첫 작업에 새 API 연결")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    page.get_by_label("HTTP 전체 주소", exact=True).fill(g.url)
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill(g.secret)
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    content = {"params": {"ids": "L-05"}, "limit": 100, "include": False}
    button(page, "JSON 추가")
    page.get_by_label("요청 본문 JSON", exact=True).fill(json.dumps(content))
    button(page, "값 연결")
    page.get_by_label("params.ids 값의 출처", exact=True).select_option("user")
    page.get_by_label("params.ids 표시 이름", exact=True).fill("조회 라인")
    g.failure = 200, {"requestId": "REQ-502", "state": "점검 필요", "pending": 2, "owner": {"team": "운영 2조"}}
    assert not g.hits
    button(page, "시험 호출")
    expect_response109(page, timeout=12000)
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("점검 요청 조회")
    button(page, "저장", ".save108")
    button(page, "이 작업에 연결")
    expect(page.locator(".reply110")).to_contain_text("REQ-502")
    assert len(g.hits) == 1
    page.get_by_label("바로 진행", exact=True).check()
    button(page, "작업에 연결", ".inspector79")
    expect(page.locator(".lookup110 .commit-bar")).to_have_count(0)
    assert len(g.hits) == 1
    return page.locator(".lookup110")


def test_new_post_edit_wire_json_recheck_and_human_confirmation(app, gateway109):
    page, server = app
    g = gateway109
    panel = new_tool(page, server, g)
    field = panel.get_by_label("조회 라인 호출값", exact=True)
    field.fill("L-03")
    expect(panel.locator(".request110")).to_contain_text("L-03")
    expect(panel.locator(".reply110")).to_have_count(0)
    expect(panel).not_to_contain_text("REQ-502")
    assert len(g.hits) == 1
    panel.locator(".request110 .field110").filter(has_text='"ids": "L-03"').click()
    expect(field).to_be_focused()
    g.failure = 200, {"requestId": "REQ-301", "state": "정상", "pending": 0, "owner": {"team": "운영 1조"}}
    screenshot(page, "edit110-ready")
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".reply110")).to_contain_text("REQ-301")
    assert len(g.hits) == 2 and g.hits[-1][3] == {"params": {"ids": "L-03"}, "limit": 100, "include": False}
    button(page, "전송한 요청", ".reply110")
    expect(panel.locator(".request110")).to_contain_text("보낸 JSON")
    expect(panel.locator(".request110")).to_contain_text("L-03")
    button(page, "응답", ".reply110")
    expect(panel.locator(".http110")).to_contain_text("HTTP 200")
    screenshot(page, "edit110-response")
    # On an intranet HTTP origin automatic clipboard writes are unavailable.
    page.evaluate("() => Object.defineProperty(navigator,'clipboard',{value: undefined})")
    button(page, "응답 JSON 복사", ".reply110")
    copy = panel.locator(".reply110 .manual110 textarea")
    expect(copy).to_be_focused()
    assert json.loads(copy.input_value()) == g.failure[1]
    copy.press("Escape")
    expect(copy).to_have_count(0)
    panel.locator(".headers110 summary").click()
    expect(panel.locator(".headers110")).to_contain_text("Authorization")
    assert g.secret not in page.content()
    panel.locator(".headers110 summary").click()
    button(page, "표로 보기", ".reply110")
    expect(panel.locator(".reply110")).to_contain_text("REQ-301")
    button(page, "원본 JSON", ".reply110")
    button(page, "owner 접기", ".reply110")
    button(page, "응답 JSON 검색", ".reply110")
    panel.get_by_label("응답 JSON에서 찾기").fill("운영 1조")
    expect(panel.locator(".reply110")).to_contain_text("owner.team")
    button(page, "검색 닫기", ".reply110")
    button(page, "owner 펼치기", ".reply110")
    button(page, "응답 넓게 보기", ".reply110")
    expect(panel).to_have_attribute("data-expanded110", "true")
    button(page, "응답 기본 너비", ".reply110")
    assert len(g.hits) == 2
    panel.locator(".reply110 .field110").filter(has_text='"pending": 0').click()
    screenshot(page, "edit110-selection")
    page.set_viewport_size({"width": 390, "height": 844})
    screenshot(page, "edit110-mobile")
    page.set_viewport_size({"width": 1366, "height": 820})
    button(page, "담당자 확인", ".selection110")
    button(page, "확인 작업 만들기", ".forward")
    expect(panel).to_have_count(0)
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    rows = inspect(page, "workspace?system_id=EMS")["workflows"]
    draft = next(row["draft"] for row in rows if row.get("draft", {}).get("name") == "미처리 요청 점검")
    reviewer = next(node for node in draft["nodes"].values() if node.get("review_source"))
    assert reviewer["review_source"]["field"] == "pending" and not reviewer.get("review_hidden")
    source = draft["nodes"][reviewer["review_source"]["job_id"]]
    assert source["route"]["next"] == reviewer["id"] and reviewer["route"]["mode"] == "end"
    assert all(v not in str(draft) for v in ["REQ-301", "REQ-502", "L-03", "운영 1조", g.secret])
    assert not inspect(page, "graph")["runs"] and len(g.hits) == 2
    # No registration sample or earlier direct call is used to run the draft.
    button(page, "전체 실행", ".toolbar79")
    draft_panel = page.locator(".editorExecution .whole89")
    expect(draft_panel).not_to_contain_text("시험")
    line = draft_panel.get_by_label("조회 라인", exact=True)
    expect(line).to_have_value("")
    line.fill("L-05")
    assert len(g.hits) == 2
    g.failure = 200, {"requestId": "DRAFT-8", "state": "대기", "pending": 8, "owner": {"team": "별도 조"}}
    button(page, "전체 실행", ".whole89")
    expect(draft_panel.locator(".results104")).to_contain_text("8", timeout=12000)
    assert len(g.hits) == 3 and g.hits[-1][3]["params"]["ids"] == "L-05"
    assert not inspect(page, "graph")["runs"]
    button(page, "편집으로 돌아가기", ".toolbar79")
    # Confirm with a different result. The reviewer must see this run's value.
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("미처리 요청 점검")
    g.failure = 200, {"requestId": "NEXT-719", "state": "처리 중", "pending": 719, "owner": {"team": "운영 3조"}}
    button(page, "전체 실행", ".bar")
    page.get_by_label("조회 라인", exact=True).fill("L-07")
    button(page, "전체 실행", ".whole89")
    review = page.locator(".whole89 .results104")
    expect(review).to_contain_text("719", timeout=13000)
    expect(review).not_to_contain_text("REQ-301")
    assert len(g.hits) == 4 and g.hits[-1][3]["params"]["ids"] == "L-07"
    screenshot(page, "edit110-runtime")


def test_response_is_cleared_on_failure_and_a_changed_schema_blocks_reuse(app, gateway109):
    page, server = app
    g = gateway109
    panel = new_tool(page, server, g)
    panel.get_by_label("조회 라인 호출값", exact=True).fill("L-04")
    g.failure = 404, {"code": "NOT_FOUND", "error": "대상을 확인하세요.", "debug": g.secret}
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".http110")).to_contain_text("HTTP 404")
    expect(panel.locator(".problem110")).to_contain_text("대상을 확인하세요.")
    expect(panel.locator(".reply110 .json110")).to_contain_text("NOT_FOUND")
    expect(panel).not_to_contain_text("REQ-502")
    assert g.secret not in page.content()
    audit(page, "110-404")
    g.failure = 200, {"requestId": "REQ-unknown", "status": "열 변경", "pending": 2, "owner": {"team": "다른 팀"}}
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".http110")).to_contain_text("HTTP 200")
    expect(panel.locator(".problem110")).to_contain_text("응답을 받았지만")
    expect(panel.locator(".reply110")).to_contain_text("열 변경")
    expect(panel.locator(".reply110 .field110")).to_have_count(0)
    expect(panel).not_to_contain_text("NOT_FOUND")
    expect(panel.get_by_role("button", name="다음 작업에 전달")).to_have_count(0)
    screenshot(page, "edit110-schema")
    assert not inspect(page, "graph")["runs"] and len(g.hits) == 3
    g.failure = 200, []
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".reply110 .codeLines110")).to_contain_text("[]")
    expect(panel.locator(".reply110 [role=alert]")).to_have_count(0)
    expect(panel.locator(".reply110 .field110")).to_have_count(0)
    expect(panel.locator(".return-num")).to_contain_text("0건")
    button(page, "다크 모드")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    screenshot(page, "edit110-empty-dark")
    assert len(g.hits) == 4


def test_response_value_builds_a_typed_branch_in_a_new_procedure(app, gateway109):
    page, server = app
    panel = new_tool(page, server, gateway109)
    for title in ["처리 상태 확인", "담당 팀에 결과 공유"]:
        row = page.locator('input[placeholder$="뒤에 작업 추가"]')
        row.fill(title)
        row.press("Enter")
        expect(page.locator(".board79")).to_contain_text(title)
    page.get_by_role("button", name="POST 점검 요청 조회").click()
    panel.get_by_label("조회 라인 호출값", exact=True).fill("L-05")
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".http110")).to_contain_text("HTTP 200")
    panel.locator(".reply110 .field110").filter(has_text='"pending": 2').click()
    button(page, "분기 조건", ".selection110")
    field = panel.get_by_label("비교할 값", exact=True)
    expect(field).to_have_value("")
    expect(panel.get_by_role("button", name="조건 추가")).to_be_disabled()
    panel.get_by_label("비교 방식", exact=True).select_option("gte")
    field.fill("1")
    dest = panel.get_by_label("조건에 맞으면", exact=True)
    other = panel.get_by_label("그 외 결과", exact=True)
    dest.select_option(index=0)
    other.select_option(index=0)
    expect(panel.get_by_role("button", name="조건 추가")).to_be_disabled()
    other.select_option(index=1)
    first, second = dest.input_value(), other.input_value()
    screenshot(page, "edit110-branch")
    button(page, "조건 추가", ".branch110")
    expect(panel).to_have_count(0)
    expect(page.locator(".board79")).to_contain_text("pending")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    rows = inspect(page, "workspace?system_id=EMS")["workflows"]
    draft = next(row["draft"] for row in rows if row.get("draft", {}).get("name") == "미처리 요청 점검")
    lookup = next(n for n in draft["nodes"].values() if n.get("api_connections"))
    route = lookup["route"]
    assert route["mode"] == "branch" and route["connection_id"] == lookup["api_connections"][0]["id"]
    assert route["otherwise"] == second
    [rule] = route["rules"]
    assert (rule["field"], rule["op"], rule["value"], rule["to"]) == ("pending", "gte", 1, first)
    assert not inspect(page, "graph")["runs"] and len(gateway109.hits) == 2


def test_forward_from_a_new_post_to_a_second_new_job(app, gateway109):
    page, server = app
    g = gateway109
    panel = new_tool(page, server, g)
    panel.locator(".reply110 .field110").filter(has_text="REQ-502").first.click()
    button(page, "다음 API", ".selection110")
    page.get_by_label("받을 작업", exact=True).select_option("new")
    button(page, "API 찾기", ".forward")
    page.locator(".pick-name").filter(has_text="점검 요청 조회").first.click(timeout=6000)
    method = panel.get_by_label("조회 라인 입력 방식", exact=True)
    if method.input_value() != "source":
        method.select_option("source")
    expect(panel.locator(".request110")).to_contain_text("REQ-502")
    assert len(g.hits) == 1
    g.failure = 200, {"requestId": "REQ-808", "state": "실행", "pending": 4, "owner": {"team": "운영 2조"}}
    button(page, "API 호출", ".lookup110")
    expect(panel.locator(".reply110")).to_contain_text("REQ-808", timeout=8500)
    assert len(g.hits) == 2 and g.hits[-1][3]["params"]["ids"] == "REQ-502"
    screenshot(page, "edit110-receiver")
    button(page, "작업에 연결", ".inspector79")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    draft = next(
        row["draft"]
        for row in inspect(page, "workspace?system_id=EMS")["workflows"]
        if row.get("draft", {}).get("name") == "미처리 요청 점검"
    )
    graph = draft["nodes"]
    assert not any(v in str(draft) for v in ("REQ-502", "REQ-808", g.secret))
    [(dst, ref)] = [
        (node, binding["result"])
        for node in graph.values()
        for link in node.get("api_connections", [])
        for binding in link["inputs"].values()
        if "result" in binding
    ]
    assert ref["field"] == "requestId" and graph[ref["job_id"]]["route"]["next"] == dst["id"]
    assert len(g.hits) == 2 and not inspect(page, "graph")["runs"]
