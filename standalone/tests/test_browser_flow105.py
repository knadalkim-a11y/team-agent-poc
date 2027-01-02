"""Author new tools and workflows in the production bundle, using only a loopback service."""

import json

import pytest
from playwright.sync_api import expect

from .test_browser import (
    ADMIN,
    CHROME,
    button,
    configure,
    inspect,
    login,
    open_manual_registration,
    screenshot,
    space,
)
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def label(page, text):
    return page.get_by_label(text, exact=True)


def rename_result(page, key, title):
    row = page.locator(".resultLine101").filter(has=page.get_by_text(key, exact=True))
    row.locator('button[title="표시 이름 수정"]').click()
    text = label(page, key + " 표시 이름")
    text.fill(title)
    text.press("Enter")


def test_register_live_query_new_branch_handoff_publish_and_perform(app, provider):
    page, server = app
    base, hits = provider
    page.set_viewport_size({"width": 1366, "height": 768})
    login(page, ADMIN, server.password)
    configure(page, server, base)
    space(page, "guide")
    button(page, "절차 등록")
    button(page, "전체 그래프")
    name = "출하 전 상태 대조"
    label(page, "절차 이름").fill(name)
    label(page, "첫 작업 이름").fill("포장 설비 조회")
    button(page, "첫 작업에 새 API 연결")
    open_manual_registration(page)
    sketch = page.get_by_role("region", name="받을 값 설정")
    expect(sketch).to_be_visible()
    label(page, "결과 1 표시 이름").fill("가상 값")
    label(page, "결과 1 시험값").fill("practice-only-105")
    label(page, "결과 1 API 응답 이름").fill("synthetic")
    label(page, "HTTP 전체 주소").fill(base + "/state?eqId=EQ-0001")
    button(page, "입력값 찾기", ".desk101")
    expect(sketch).to_have_count(0)
    label(page, "eqId 표시 이름").fill("장비 번호")
    label(page, "장비 번호 필수 여부").select_option(label="필수")
    label(page, "장비 번호 시험값").fill("EQ-0007")
    label(page, "도구 이름").fill("포장기 가동 정보")
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("이상")
    rename_result(page, "state", "가동 상태")
    button(page, "도구 등록", ".desk101")
    expect(page.locator(".receipt105")).to_contain_text("EQ-0007")
    button(page, "이 작업 연결 설정", ".confirmation101")
    expect(page.locator(".inspector79")).to_contain_text("등록 시 받은 값")
    expect(page.locator(".inspector79 .live-result")).to_contain_text("이상")
    assert hits == ["/ems/state?eqId=EQ-0007"]
    label(page, "바로 진행").check()
    button(page, "작업에 연결", ".inspector79")
    button(page, "분기 추가", ".board79")
    label(page, "기준이 되는 결과").select_option(label="가동 상태")
    label(page, "비교값").fill("이상")
    label(page, "첫 번째 경로 작업").fill("포장 중지 여부 확인")
    label(page, "두 번째 경로 작업").fill("출하 가능 기록")
    label(page, "합류 후 공통 작업").fill("결과 인계")
    label(page, "첫 번째 경로 분기값 확인").check()
    label(page, "첫 번째 경로 확인할 일").fill("운전 일지에서 가동 상태를 확인했다")
    button(page, "분기 적용", ".inspector79")
    expect(page.locator(".board79")).to_contain_text("가동 상태 = 이상")
    screenshot(page, "flow105-live-created")
    button(page, "경로 미리보기", ".board79")
    path = page.locator(".trail98 select").first
    path.select_option("other")
    expect(page.locator(".trail98")).to_contain_text("출하 가능 기록")
    assert hits == ["/ems/state?eqId=EQ-0007"]
    button(page, "전체 실행", ".toolbar79")
    panel = page.locator(".editorExecution .whole89")
    field = panel.get_by_label("장비 번호", exact=True)
    expect(field).to_have_value("")
    field.fill("EQ-0007")
    button(page, "전체 실행", ".whole89")
    expect(panel.locator(".results104")).to_contain_text("이상")
    # At this size the full four-card fork fits. Do not pan away from the
    # opposite branch when the human review becomes the focused job.
    cards = page.locator(".react-flow .task100")
    expect(cards).to_have_count(4)
    for card in cards.all():
        expect(card).to_be_in_viewport(ratio=0.98)
    join = cards.locator(".join100")
    expect(join).to_be_in_viewport(ratio=0.98)
    assert join.evaluate("""badge => badge.getBoundingClientRect().bottom <=
        badge.closest('.task100').querySelector('.jobFace100').getBoundingClientRect().top""")
    screenshot(page, "flow105-review-fit")
    expect(panel).to_contain_text("운전 일지에서 가동 상태를 확인했다")
    panel.locator(".handCheck103 input:visible").check()
    button(page, "확인 완료", ".whole89")
    expect(panel).to_contain_text("결과 인계")
    button(page, "확인 완료", ".whole89")
    button(page, "편집으로 돌아가기", ".toolbar79")
    assert not inspect(page, "workspace")["runs"]
    assert hits == ["/ems/state?eqId=EQ-0007"] * 2

    expect(page.locator(".toolbar79").get_by_role("button", name="초안 저장")).to_be_disabled()
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(name)
    registered = next(
        a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "포장기 가동 정보"
    )
    assert (
        registered["url"] == base + "/state"
        and registered["example"] is None
        and "EQ-0007" not in str(registered)
        and "practice-only-105" not in str(registered)
        and "synthetic" not in str(registered)
    )
    assert hits == ["/ems/state?eqId=EQ-0007"] * 2
    page.reload()
    button(page, "전체 실행", ".bar")
    whole = page.locator(".whole89")
    label(page, "장비 번호").fill("EQ-0007")
    button(page, "전체 실행", ".whole89")
    expect(whole.locator(".results104")).to_contain_text("이상", timeout=9000)
    expect(whole).to_contain_text("운전 일지에서 가동 상태를 확인했다")
    checks = whole.locator(".handCheck103 input")
    expect(checks).to_have_count(1)
    expect(whole.locator(".submit84.blue84")).to_be_disabled()
    checks.check()
    screenshot(page, "flow105-live-handover")
    button(page, "확인 완료", ".whole89")
    expect(whole).to_contain_text("결과 인계")
    button(page, "확인 완료", ".whole89")
    expect(whole).to_contain_text("실행 기록에서", timeout=9000)
    assert len(hits) == 3 and set(hits) == {"/ems/state?eqId=EQ-0007"}
    (r,) = inspect(page, "workspace")["runs"]
    assert r["status"] == "completed"


def test_author_read_only_post_with_nested_json(app, provider):
    page, server = app
    base, hits = provider
    page.set_viewport_size({"width": 1366, "height": 768})
    login(page, ADMIN, server.password)
    sid = configure(page, server, base)
    server.env["EES_WORK_API_SERVICES"] = json.dumps({sid: {"base_url": base, "post_read_paths": ["/analyze"]}})
    server.start()
    page.reload()
    space(page, "tools")
    open_manual_registration(page)
    label(page, "HTTP 요청 방식").select_option("POST")
    label(page, "HTTP 전체 주소").fill(base + "/analyze")
    button(page, "입력값 찾기", ".desk101")
    button(page, "본문 붙여넣기", ".desk101")
    label(page, "요청 JSON 예시").fill('{"filter":{"center":"WH-398","pending":false}}')
    button(page, "입력칸으로 변환", ".desk101")
    expect(page.locator(".resolve101")).to_have_count(2)
    for _ in range(2):
        page.locator(".resolve101").first.select_option("y")
    label(page, "도구 이름").fill("검사장별 대조")
    button(page, "요청 미리보기", ".desk101")
    expect(page.locator(".await101")).to_contain_text("전송하지 않았습니다")
    assert hits == []
    page.locator(".postChoice101 input").check()
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    button(page, "도구 등록", ".desk101")
    expect(page.locator(".receipt105")).to_contain_text("설비 상태 확인")
    (req,) = hits
    assert json.loads(req[2]) == {"filter": {"center": "WH-398", "pending": False}}
    op = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "검사장별 대조")
    assert op["read_only_post"] and "WH-398" not in str(op) and "E104" not in str(op)


def test_document_post_preserves_structured_search_values_in_default_editor(app, provider):
    page, server = app
    base, hits = provider
    login(page, ADMIN, server.password)
    sid = configure(page, server, base)
    server.env["EES_WORK_API_SERVICES"] = json.dumps({sid: {"base_url": base, "post_read_paths": ["/analyze"]}})
    server.start()
    page.reload()
    space(page, "tools")
    schema = {
        "type": "object",
        "required": ["filter", "centers"],
        "properties": {
            "filter": {"type": "object", "title": "검사 조건", "properties": {"pending": {"type": "boolean"}}},
            "centers": {"type": "array", "title": "대상 목록", "items": {"type": "string"}},
        },
    }
    op = {
        "summary": "입고 목록 분석",
        "requestBody": {"required": True, "content": {"application/json": {"schema": schema}}},
        "responses": {
            "200": {"description": "ok", "content": {"application/json": {"schema": {"type": "object"}}}}
        },
    }
    doc = {
        "openapi": "3.0.3",
        "info": {"title": "EMS", "version": "1.0"},
        "servers": [{"url": base}],
        "paths": {"/analyze": {"post": op}},
    }
    open_manual_registration(page)
    label(page, "OpenAPI 문서 선택").set_input_files(
        {"name": "ems.json", "mimeType": "application/json", "buffer": json.dumps(doc).encode()}
    )
    button(page, "입력과 결과 설정")
    query = label(page, "검사 조건 시험값")
    query.fill('["WH-283"]')
    label(page, "대상 목록 시험값").fill('["WH-283", "WH-471"]')
    page.locator(".postChoice101 input").check()
    button(page, "시험 조회", ".desk101")
    expect(query).to_have_attribute("aria-invalid", "true")
    assert not hits
    query.fill('{"pending":false}')
    button(page, "시험 조회", ".desk101")
    expect(page.locator(".response101")).to_contain_text("E104")
    button(page, "도구 등록", ".desk101")
    expect(page.locator(".receipt105")).to_contain_text("설비 상태 확인")
    receipt = page.locator(".receipt105 .handoff101")
    expect(receipt).not_to_contain_text("[object Object]")
    sent = receipt.locator("div").first.locator("strong")
    assert [json.loads(text) for text in sent.all_inner_texts()] == [{"pending": False}, ["WH-283", "WH-471"]]
    (req,) = hits
    assert json.loads(req[2]) == {"filter": {"pending": False}, "centers": ["WH-283", "WH-471"]}
    saved = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "입고 목록 분석")
    assert {p["name"]: p["type"] for p in saved["inputs"]} == {"filter": "object", "centers": "array"}
    assert "WH-283" not in str(saved) and "E104" not in str(saved)
