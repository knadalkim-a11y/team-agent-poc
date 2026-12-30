"""Tool deletion is an explicit, revision-checked action in a disposable workspace."""

from urllib.parse import parse_qs, urlsplit

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, submit_fixture
from .test_browser import app as app
from .test_browser_flow import branch
from .test_flow105 import operation

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def register(page, key):
    return submit_fixture(
        page,
        "api_save",
        service_name="보전 시험 서비스",
        api=dict(
            name=f"등록 검증 {key}",
            purpose="삭제 동작을 확인합니다.",
            method="GET",
            url=f"https://inventory.example.test/{key}",
            fields=[dict(path="code")],
        ),
    )["api"]


def open_list(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    return page, server


def test_delete_tool_confirm_cancel_mobile_and_reselect(app):
    page, server = open_list(app)
    first, second = register(page, "A"), register(page, "B")
    practice = operation("http://stock.example.test/v1/limit", rows={"current": 0, "minimum": 4})
    submit_fixture(page, "api_save", api=practice)
    page.goto(server.origin + "/tools")
    # Bundled providers remain usable without exposing the destructive command.
    page.locator(".toolLibrary .jump").filter(has_text="설비 상태 조회").first.click()
    expect(page.locator(".tool88 .toolIntro")).to_contain_text("설비 상태 조회")
    delete = page.locator(".tool88").get_by_role("button", name="삭제", exact=True)
    expect(delete).to_have_count(0)
    # A locally executed sample created by the administrator is not a bundled provider.
    page.locator(".toolLibrary .jump").filter(has_text=practice["name"]).click()
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(practice["name"])
    expect(delete).to_be_visible()
    search = page.locator(".toolLibrary .search input")
    search.fill("등록 검증")
    expect(page.locator(".toolLibrary .jump")).to_have_count(2)
    page.locator(".toolLibrary .jump").filter(has_text=first["name"]).click()
    button(page, first["name"] + " 즐겨찾기 추가", ".toolIntro")
    screenshot(page, "delete-tool-detail")
    seen = []
    page.on("request", lambda r: seen.append(r.post_data_json) if r.url.endswith("/api/command") else None)
    dialog = page.get_by_role("alertdialog", name="도구를 삭제할까요?")
    delete.click()
    expect(dialog).to_contain_text(first["name"])
    expect(dialog).to_contain_text("보전 시험 서비스")
    expect(dialog.get_by_role("button", name="취소")).to_be_focused()
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    expect(delete).to_be_focused()
    button(page, "다크 모드")
    page.set_viewport_size({"width": 390, "height": 844})
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(delete).to_be_visible()
    assert page.locator(".toolPanel").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    delete.click()
    button(page, "취소", ".confirmation")
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(first["name"])
    assert not seen
    delete.click()
    assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    screenshot(page, "delete-tool-confirm-mobile-dark")
    button(page, "삭제", ".confirmation")
    expect(page.locator(".deleteNotice")).to_contain_text("삭제했습니다")
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(second["name"])
    assert len(seen) == 1 and seen[0]["action"] == "api_delete"
    assert (seen[0]["api_id"], seen[0]["version"], seen[0]["expected_revision"]) == (
        first["id"],
        first["version"],
        first["revision"],
    )
    assert parse_qs(urlsplit(page.url).query)["tool"] == [second["id"]]
    assert not page.evaluate(
        """id=>Object.entries(localStorage).some(([key,value])=>key.startsWith('ees:pins:') && JSON.parse(value).includes('api:'+id))""",
        first["id"],
    )
    page.set_viewport_size({"width": 1380, "height": 864})
    expect(search).to_have_value("등록 검증")
    expect(page.locator(".toolLibrary .jump")).to_have_count(1)
    expect(page.locator(".toolLibrary .jump[aria-current]")).to_contain_text(second["name"])
    screenshot(page, "delete-tool-reselected")
    page.reload()
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(second["name"])
    expect(page.locator(".toolLibrary")).not_to_contain_text(first["name"])
    assert first["id"] not in {op["id"] for op in inspect(page, "catalog")["api_catalog"]["apis"]}


def test_delete_tool_refuses_a_saved_draft_and_stale_revision(app):
    page, server = open_list(app)
    service = submit_fixture(page, "api_service_save", service={"name": "연결 시험 서비스"})["service"]
    workflow = branch(page, service["id"])
    workflow["name"] = workflow["nodes"]["root"]["name"] = "저장한 초안 연결 검증"
    submit_fixture(page, "create_workflow", definition=workflow, system_id=workflow["system_id"])
    attached = workflow["nodes"]["lookup"]["api_connections"][0]["operation_id"]
    another = register(page, "C")
    page.goto(server.origin + "/tools?tool=" + attached)
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(service["name"])
    button(page, "삭제", ".toolIntro")
    button(page, "삭제", ".confirmation")
    error = page.locator(".deleteNotice[role=alert]")
    expect(error).to_contain_text("삭제할 수 없습니다")
    expect(error).to_contain_text("업무 절차 → 저장한 초안")
    expect(error).to_contain_text(workflow["name"])
    expect(error).to_contain_text(workflow["nodes"]["lookup"]["name"])
    expect(error).not_to_contain_text("예약")
    expect(error).not_to_contain_text("EQ-0007")
    screenshot(page, "delete-tool-draft-location")
    assert attached in {op["id"] for op in inspect(page, "catalog")["api_catalog"]["apis"]}
    assert parse_qs(urlsplit(page.url).query)["tool"] == [attached]
    page.locator(".toolLibrary .jump").filter(has_text=another["name"]).click()
    expect(error).to_have_count(0)
    button(page, "삭제", ".toolIntro")
    # An update in another tab during confirmation must not silently replace the target revision.
    changed = submit_fixture(page, "api_save", another["revision"], api={**another, "name": "수정된 검증 도구"})[
        "api"
    ]
    button(page, "삭제", ".confirmation")
    expect(error).to_contain_text("최신 명세")
    expect(page.locator(".tool88 .toolIntro")).to_contain_text(changed["name"])
    assert parse_qs(urlsplit(page.url).query)["tool"] == [another["id"]]
    assert changed["id"] in {op["id"] for op in inspect(page, "catalog")["api_catalog"]["apis"]}
