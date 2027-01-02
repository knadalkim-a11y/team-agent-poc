"""A real HTTP file-object round trip uses the existing signed-in tool registration flow."""

import base64
import json

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect
from .test_browser import app as app
from .test_browser_composer109 import _upload_from_yaml
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_mixed_file_slots_and_response_array_are_saved_without_contents(app, receiver):
    pdf = b"%PDF-1.4\nsynthetic report\n%%EOF"
    encoded = base64.b64encode(pdf).decode()
    report = {"name": "report.pdf", "contentType": "application/pdf", "contentBase64": encoded}
    receiver.response_body = json.dumps({"reports": [report], "status": "ok"}).encode()
    page = _upload_from_yaml(app, receiver, "{type: string, example: daily}", json_upload=True)
    panel = page.locator(".fileFields114")
    for side, key in [("요청", "attachments"), ("응답", "reports")]:
        button(page, side + " 파일 추가", ".fileFields114")
        page.get_by_label(side + " 파일 항목 키").fill(key)
        page.get_by_label(side + " 파일 형식", exact=True).select_option("application/pdf")
        panel.get_by_label("배열", exact=True).check()
        for width in (390, 1440):
            page.set_viewport_size({"width": width, "height": 940})
            assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        button(page, "항목 추가", ".fileFields114")
    expect(page.get_by_role("button", name="파일 시험 전송")).to_be_disabled()
    page.get_by_label("시험 파일 선택 2").set_input_files(
        {"name": "review.pdf", "mimeType": "application/pdf", "buffer": pdf}
    )
    # Deleting a field must release only its own file slot.
    button(page, "요청 파일 추가", ".fileFields114")
    page.get_by_label("요청 파일 항목 키").fill("temporary")
    button(page, "항목 추가", ".fileFields114")
    expect(page.get_by_role("button", name="파일 시험 전송")).to_be_disabled()
    button(page, "temporary 요청 파일 삭제")
    expect(page.get_by_role("button", name="파일 시험 전송")).to_be_enabled()
    assert not receiver.hits
    button(page, "파일 시험 전송")
    expect(page.locator(".recv113")).to_contain_text("report.pdf")
    (hit,) = receiver.hits
    assert hit[1:3] == (True, True)
    body = json.loads(hit[-1])
    assert body["attachments"] == [{**report, "name": "review.pdf"}]
    assert base64.b64decode(body["file"]) == b"synthetic-file-bytes"
    assert encoded not in page.content()
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill("검토 파일 송수신")
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text("검토 파일 송수신")
    saved = next(t for t in inspect(page, "catalog")["api_catalog"]["apis"] if t["name"] == "검토 파일 송수신")
    assert saved["request_settings"]["json_files"][1] == {
        "path": ["attachments", 0, "contentBase64"],
        "name_path": ["attachments", 0, "name"],
        "type_path": ["attachments", 0, "contentType"],
    }
    assert saved["file_outputs"][0]["array"]
    assert saved["response_files"][0]["name_path"] == ["reports", "*", "name"]
    assert not any(value in str(saved) for value in ("review.pdf", encoded, receiver.token, receiver.proof))
    button(page, "도구 보기")
    expect(page.get_by_label("API 이름", exact=True)).to_have_value("검토 파일 송수신")
    reports = page.locator('[data-side="outputs"] [data-key="reports"]')
    expect(reports).to_contain_text("배열")
    expect(reports).to_contain_text("Base64 복원")
    # The unified editor explains a missing file without sending a request.
    button(page, "파일 시험 전송")
    expect(page.get_by_role("alert")).to_contain_text("시험에 사용할 파일을 선택하세요.")
    assert len(receiver.hits) == 1
    button(page, "상세 요청 설정")
    expect(panel).to_contain_text("reports[].contentBase64")
    expect(page.get_by_role("button", name="파일 시험 전송")).to_be_disabled()
    assert len(receiver.hits) == 1
