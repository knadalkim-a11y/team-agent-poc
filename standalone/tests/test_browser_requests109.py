"""Exercise the 109 request editor against a real local HTTP receiver."""

import json
from urllib.parse import parse_qsl

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot
from .test_browser import app as app
from .test_browser_flow100 import start_direct_post
from .test_browser_http109 import expect_http_tool_editor, expect_response109, sent_http109
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver
from .test_secret_headers109 import PORTAL

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_custom_header_handoff_and_multipart_save(app, receiver):
    page, _, _ = start_direct_post(app, receiver)

    def field(name):
        return page.get_by_label(name, exact=True)

    button(page, "헤더 추가")
    field("헤더 이름 1").fill(PORTAL)
    expect(field("헤더 값 1")).to_have_count(0)
    expect(field("헤더 사용 방식 1")).to_have_value("secure")
    button(page, "보안 등록")
    expect(field("개인 토큰 헤더 이름")).to_have_value(PORTAL)
    expect(field("토큰 종류")).to_have_value("portal")
    field("개인 포털 토큰").fill(receiver.proof)
    button(page, "연결", ".authDialog109")
    expect(page.locator(".connectedHeaders109")).to_contain_text(PORTAL)
    expect(page.locator(".headerRow109")).to_have_count(0)
    assert receiver.proof not in page.content()
    button(page, "헤더 추가")
    field("헤더 이름 1").fill("X-Source")
    field("헤더 사용 방식 1").select_option("variable")
    field("헤더 값 1").fill("local-trial")
    button(page, "헤더 추가")
    field("헤더 이름 2").fill("x-source")
    expect(page.locator(".headerItem109").last).to_contain_text("중복")
    field("헤더 이름 2").fill("Accept-Language")
    field("헤더 값 2").fill("ko-KR")
    button(page, "파일 추가", ".composerBody109")
    field("시험 파일 선택 1").set_input_files(
        [
            {"name": "one.txt", "mimeType": "text/plain", "buffer": b"alpha"},
            {"name": "two.bin", "mimeType": "application/octet-stream", "buffer": b"beta"},
        ]
    )
    field("파일 전송 이름").fill("report")
    page.locator(".partMedia109 summary").first.click()
    field("파일 Content-Type").fill("text/plain")
    field("파일 전송 이름 2").fill("evidence")
    button(page, "일반값 추가")
    field("폼 이름 1").fill("category")
    field("폼 값 1").fill("검토")
    button(page, "JSON 추가")
    field("JSON 전송 형식 1").select_option("part")
    field("요청 본문 JSON").fill('{"max": 5}')
    field("JSON 전송 이름").fill("meta")
    assert not receiver.hits
    field("헤더 이름 1").scroll_into_view_if_needed()
    screenshot(page, "headers-and-upload109")
    page.set_viewport_size({"width": 400, "height": 860})
    field("헤더 이름 1").scroll_into_view_if_needed()
    assert page.locator(".direct109").evaluate("(e)=>e.scrollWidth<=e.clientWidth+1")
    screenshot(page, "headers-small109")
    page.set_viewport_size({"width": 1366, "height": 870})
    button(page, "파일 시험 전송")
    expect_response109(page)
    (hit,) = receiver.hits
    assert hit[1] and hit[3] == "local-trial"
    sent = parts(hit[-2], hit[-1])
    assert sent["report"].get_content_type() == "text/plain"
    assert sent["report"].get_payload(decode=True) == b"alpha"
    assert sent["evidence"].get_payload(decode=True) == b"beta"
    assert sent["category"].get_payload(decode=True).decode() == "검토"
    assert json.loads(sent["meta"].get_payload(decode=True)) == {"max": 5}
    wire = sent_http109(page)
    expect(wire).to_contain_text(PORTAL + ": •")
    expect(wire).to_contain_text("X-Source: local-trial")
    assert receiver.token not in page.content() and receiver.proof not in page.content()
    button(page, "응답", ".inspector109")
    button(page, "표로 보기", ".inspector109")
    expect(page.locator(".inspector109 .table108")).to_contain_text("ACCEPTED")
    button(page, "도구로 저장")
    field("도구 이름").fill("조사 자료 조회")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    (api,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "조사 자료 조회"]
    assert all(v not in str(api) for v in (receiver.proof, receiver.token, "one.txt", "two.bin", "local-trial"))
    assert api["request_settings"]["extra"] == [{"key": "Accept-Language", "value": "ko-KR"}]
    assert [r["header"] for r in api["auth_requirements"][0]] == ["Authorization", PORTAL]
    expect_http_tool_editor(page, "조사 자료 조회")
    expect(field("파일 전송 이름 2")).to_have_value("evidence")
    expect(field("헤더 이름 2")).to_have_value("X-Source")
    expect(field("헤더 값 2")).to_have_value("")
    expect(field("폼 값 1")).to_have_value("검토")
    assert len(receiver.hits) == 1


def test_switch_between_form_raw_and_binary_without_stale_attachments(app, receiver):
    page, _, _ = start_direct_post(app, receiver)

    def field(name):
        return page.get_by_label(name, exact=True)

    def switch(kind):
        button(page, "전송 형식 변경")
        page.locator(f'.bodyModal109 input[value="{kind}"]').check()
        button(page, "적용", ".bodyModal109")

    button(page, "일반값 추가")
    field("폼 이름 1").fill("query")
    field("폼 값 1").fill("한 글 +")
    button(page, "시험 호출")
    expect_response109(page)
    assert parse_qsl(receiver.hits[-1][-1].decode()) == [("query", "한 글 +")]
    switch("multi")
    button(page, "시험 호출")
    expect_response109(page)
    assert parts(*receiver.hits[-1][-2:])["query"].get_payload(decode=True).decode() == "한 글 +"
    switch("text")
    page.locator(".partMedia109 summary").first.click()
    field("본문 Content-Type").fill("application/xml")
    field("요청 본문 텍스트").fill("<record>가</record>")
    button(page, "시험 호출")
    expect_response109(page)
    assert receiver.hits[-1][-2:] == ("application/xml", "<record>가</record>".encode())
    switch("binary")
    page.locator(".partMedia109 summary").first.click()
    field("파일 Content-Type").fill("image/png")
    binary = field("시험 파일 선택 1")
    assert not binary.evaluate("el => el.multiple")
    binary.set_input_files({"name": "image.png", "mimeType": "image/png", "buffer": b"\x00binary"})
    button(page, "파일 시험 전송")
    expect_response109(page)
    assert receiver.hits[-1][-2:] == ("image/png", b"\x00binary")
    switch("json")
    expect(page.locator("#fileNotice109")).to_have_count(0)
    expect(binary).to_have_count(0)
    assert len(receiver.hits) == 4


def test_files_and_json_string_with_bound_array_and_prior_value(app, receiver):
    page, _, _ = start_direct_post(app, receiver)

    def field(name):
        return page.get_by_label(name, exact=True)

    button(page, "JSON 추가")
    expect(page.locator(".formatLine109")).to_contain_text("application/json")
    field("요청 본문 JSON").fill('{"rows":[{"n":0,"name":"trial"}],"keep":false}')
    button(page, "값 연결")
    field("rows[0].name 값의 출처").select_option("user")
    field("rows[0].name 표시 이름").fill("표시 이름")
    field("rows[0].n 값의 출처").select_option("prior")
    button(page, "파일 추가")
    expect(page.locator(".formatLine109")).to_contain_text("multipart/form-data")
    field("시험 파일 선택 1").set_input_files(
        {"name": "example.pdf", "mimeType": "application/pdf", "buffer": b"synthetic"}
    )
    field("JSON 전송 이름").fill("params")
    expect(field("JSON 전송 형식 1")).to_have_value("json")
    button(page, "일반값 추가")
    field("폼 이름 1").fill("timeoutSeconds")
    field("폼 값 1").fill("60")
    assert not receiver.hits
    button(page, "파일 시험 전송")
    expect_response109(page)
    (hit,) = receiver.hits
    sent = parts(*hit[-2:])
    assert sent["file"].get_payload(decode=True) == b"synthetic"
    assert sent["params"].get_content_type() == "text/plain"
    assert json.loads(sent["params"].get_payload(decode=True)) == {
        "rows": [{"n": 0, "name": "trial"}],
        "keep": False,
    }
    assert sent["timeoutSeconds"].get_payload(decode=True) == b"60"
    button(page, "도구로 저장")
    field("도구 이름").fill("JSON 문자열 확인")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("JSON 문자열 확인")
    (api,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "JSON 문자열 확인"]
    assert "trial" not in str(api) and "example.pdf" not in str(api)
    assert json.loads(api["request_settings"]["form"][0]["json"])["rows"] == [{"n": None, "name": None}]
    assert [p["type"] for p in api["inputs"] if p.get("prior")] == ["integer"]
