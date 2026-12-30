"""Register from a local OpenAPI document and verify the captured multipart request."""

from urllib.parse import urlsplit

import pytest
from playwright.sync_api import expect

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver
from .test_secret_headers109 import PORTAL

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_compose_service_and_personal_from_yaml(app, receiver):
    page, server = app
    page.set_default_timeout(18000)
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    receiver.proof_header = PORTAL
    url = urlsplit(receiver.url)
    spec = f"""
openapi: 3.0.3
info: {{title: 파일 업로드, version: "1.0"}}
servers:
  - url: {url.scheme}://{url.netloc}
paths:
  {url.path}:
    post:
      security:
        - service: []
          portal: []
      requestBody:
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file, params]
              properties:
                file: {{type: string, format: binary}}
                params: {{type: string, description: JSON 문자열, example: '{{}}'}}
                timeoutSeconds: {{type: integer, example: 60}}
      responses:
        '200': {{description: 완료}}
components:
  securitySchemes:
    service: {{type: http, scheme: bearer}}
    portal: {{type: apiKey, in: header, name: {PORTAL}}}
"""
    button(page, "OpenAPI 붙여넣기")
    page.get_by_label("OpenAPI 3.x · JSON / YAML").fill(spec)
    expect(page.locator(".found")).to_contain_text(PORTAL)
    button(page, "도구에 적용")
    expect(page.get_by_label("HTTP 전체 주소")).to_have_value(receiver.url)
    button(page, "서비스 토큰 등록")
    dialog = page.locator(".authDialog109")
    dialog.get_by_role("radio", name="조회 전용").check()
    dialog.locator("input[type=password]").fill(receiver.token)
    button(page, "연결", ".authDialog109")
    expect(dialog).to_have_count(0)
    button(page, PORTAL + " 개인 토큰 등록")
    expect(dialog.get_by_label("개인 토큰 헤더 이름")).to_have_value(PORTAL)
    dialog.locator("input[type=password]").fill(receiver.proof)
    button(page, "연결", ".authDialog109")
    expect(dialog).to_have_count(0)
    page.get_by_label("시험 파일 선택 1").set_input_files(
        {"name": "sample.pdf", "mimeType": "application/pdf", "buffer": b"synthetic-file-bytes"}
    )
    preview = page.locator(".inspector109")
    expect(preview).to_contain_text("Bearer •")
    expect(preview).to_contain_text(PORTAL)
    expect(preview).to_contain_text("sample.pdf")
    expect(preview).to_contain_text("timeoutSeconds")
    assert receiver.token not in page.content() and receiver.proof not in page.content()
    for width in [1440, 390]:
        page.set_viewport_size({"width": width, "height": 1060})
        page.locator(".direct109").evaluate("el => {el.scrollTop=0}")
        assert page.locator(".direct109").evaluate("el => el.scrollWidth <= el.clientWidth+1")
        screenshot(page, "composer109-" + str(width))
    page.set_viewport_size({"width": 1366, "height": 820})
    button(page, "보낼 요청 크게 보기")
    enlarged = page.get_by_role("dialog", name="보낼 요청", exact=True)
    expect(enlarged).to_contain_text("sample.pdf")
    page.keyboard.press("Escape")
    expect(enlarged).to_have_count(0)
    expect(page.get_by_text("저장하지 않고 이동할까요?", exact=True)).to_have_count(0)
    expect(page.get_by_label("HTTP 전체 주소")).to_have_value(receiver.url)
    button(page, "실행 화면 미리보기")
    runner = page.get_by_role("dialog", name="도구 실행 미리보기")
    runner.locator("input[type=file]").set_input_files(
        {"name": "second.pdf", "mimeType": "application/pdf", "buffer": b"preview-only"}
    )
    button(page, "요청 확인", ".runPreview109")
    expect(runner).to_contain_text("second.pdf")
    expect(runner).not_to_contain_text("preview-only")
    button(page, "도구 등록으로", ".runPreview109")
    expect(preview).to_contain_text("sample.pdf")
    button(page, "HTTP 원문")
    expect(preview).to_contain_text('name="params"')
    expect(preview).not_to_contain_text("synthetic-file-bytes")
    button(page, "항목별")
    expect(preview).to_contain_text("sample.pdf")
    button(page, "JSON 보기")
    assert not receiver.hits
    button(page, "파일 시험 전송")
    expect(preview).to_contain_text("ACCEPTED")
    (hit,) = receiver.hits
    assert hit[1:3] == (True, True)
    sent = parts(*hit[-2:])
    assert sent["file"].get_payload(decode=True) == b"synthetic-file-bytes"
    assert sent["params"].get_payload(decode=True) == b"{}"
    assert sent["timeoutSeconds"].get_payload(decode=True) == b"60"
    button(page, "전송한 요청")
    expect(preview).to_contain_text(PORTAL)
    expect(preview).to_contain_text("sample.pdf")
    button(page, "응답")
    expect(preview).to_contain_text("ACCEPTED")
    assert receiver.token not in page.content() and receiver.proof not in page.content()
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("문서 읽기")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("문서 읽기")
    saved = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "문서 읽기")
    assert all(secret not in str(saved) for secret in [receiver.token, receiver.proof, "sample.pdf"])
