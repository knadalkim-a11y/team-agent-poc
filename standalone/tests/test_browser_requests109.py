"""Exercise the 109 request editor against a real local HTTP receiver."""

import json
from urllib.parse import parse_qsl

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot
from .test_browser import app as app
from .test_browser_flow100 import start_direct_post
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver
from .test_secret_headers109 import PORTAL

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_custom_header_handoff_and_multipart_save(app, receiver):
    page, _, _ = start_direct_post(app, receiver)

    def field(name):
        return page.get_by_label(name, exact=True)

    button(page, "헤더 · 대기 시간")
    button(page, "헤더 추가")
    field("헤더 이름 1").fill(PORTAL)
    expect(field("헤더 값 1")).to_have_count(0)
    expect(field("헤더 사용 방식 1")).to_have_value("secure")
    button(page, "보안 등록")
    expect(field("추가 인증 헤더 이름 1")).to_have_value(PORTAL)
    expect(field("추가 인증 헤더 사용 범위 1")).to_have_value("personal")
    field("추가 인증 헤더 값 1").fill(receiver.proof)
    button(page, "교체", ".simpleToken")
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
    field("요청 본문 형식").select_option("multipart")
    field("첨부할 파일").set_input_files(
        [
            {"name": "one.txt", "mimeType": "text/plain", "buffer": b"alpha"},
            {"name": "two.bin", "mimeType": "application/octet-stream", "buffer": b"beta"},
        ]
    )
    field("파일 전송 이름").fill("report")
    field("파일 Content-Type").fill("text/plain")
    field("파일 전송 이름 2").fill("evidence")
    button(page, "폼 항목 추가")
    field("폼 이름 1").fill("category")
    field("폼 값 1").fill("검토")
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
    expect(page.locator(".reportHead108")).to_contain_text("200 OK")
    (hit,) = receiver.hits
    assert hit[1] and hit[3] == "local-trial"
    sent = parts(hit[-2], hit[-1])
    assert sent["report"].get_content_type() == "text/plain"
    assert sent["report"].get_payload(decode=True) == b"alpha"
    assert sent["evidence"].get_payload(decode=True) == b"beta"
    assert sent["category"].get_payload(decode=True).decode() == "검토"
    assert json.loads(sent["meta"].get_payload(decode=True)) == {"max": 5}
    button(page, "보낸 요청")
    expect(page.locator(".requestWire109")).to_contain_text(PORTAL + ": •")
    expect(page.locator(".requestWire109")).to_contain_text("X-Source: local-trial")
    button(page, "표로 보기")
    button(page, "도구로 저장")
    field("도구 이름").fill("조사 자료 조회")
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    (api,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "조사 자료 조회"]
    assert all(v not in str(api) for v in (receiver.proof, receiver.token, "one.txt", "two.bin", "local-trial"))
    assert api["request_settings"]["extra"] == [{"key": "Accept-Language", "value": "ko-KR"}]
    assert [r["header"] for r in api["auth_requirements"][0]] == ["Authorization", PORTAL]
    button(page, "명세 관리")
    button(page, "요청 설정")
    expect(field("파일 전송 이름 2")).to_have_value("evidence")
    expect(field("헤더 이름 2")).to_have_value("X-Source")
    expect(field("헤더 값 2")).to_have_value("")
    expect(field("폼 값 1")).to_have_value("검토")
    assert len(receiver.hits) == 1


def test_switch_between_form_raw_and_binary_without_stale_attachments(app, receiver):
    page, _, _ = start_direct_post(app, receiver)

    def field(name):
        return page.get_by_label(name, exact=True)

    def reopen():
        expect(page.locator(".reportHead108")).to_contain_text("200 OK")
        button(page, "요청 설정")

    field("요청 본문 형식").select_option("urlencoded")
    field("폼 이름 1").fill("query")
    field("폼 값 1").fill("한 글 +")
    button(page, "시험 호출")
    reopen()
    assert parse_qsl(receiver.hits[-1][-1].decode()) == [("query", "한 글 +")]
    field("요청 본문 형식").select_option("fields")
    button(page, "시험 호출")
    reopen()
    assert parts(*receiver.hits[-1][-2:])["query"].get_payload(decode=True).decode() == "한 글 +"
    field("요청 본문 형식").select_option("text")
    field("본문 Content-Type").fill("application/xml")
    field("요청 본문 텍스트").fill("<record>가</record>")
    button(page, "시험 호출")
    reopen()
    assert receiver.hits[-1][-2:] == ("application/xml", "<record>가</record>".encode())
    field("요청 본문 형식").select_option("binary")
    field("파일 Content-Type").fill("image/png")
    field("첨부할 파일").set_input_files({"name": "image.png", "mimeType": "image/png", "buffer": b"\x00binary"})
    button(page, "파일 시험 전송")
    reopen()
    assert receiver.hits[-1][-2:] == ("image/png", b"\x00binary")
    field("요청 본문 형식").select_option("json")
    expect(page.locator(".fileTrial109")).to_have_count(0)
    assert len(receiver.hits) == 4
