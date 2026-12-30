"""Follow a multi-file HTTP tool through the real registration and workflow editors."""

import json

import pytest
from playwright.sync_api import expect

from .test_browser import CHROME, button, inspect, screenshot
from .test_browser import app as app
from .test_browser_flow100 import start_direct_post
from .test_browser_http109 import expect_response109
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_multiple_files_survive_link_publish_and_reordering(app, receiver):
    page, _, _ = start_direct_post(app, receiver)
    samples = [
        dict(name="시험 문서.pdf", mimeType="application/pdf", buffer=b"trial-PDF"),
        dict(name="시험 그림.png", mimeType="image/png", buffer=b"trial-PNG"),
    ]
    button(page, "파일 추가", ".composerBody109")
    picker = page.get_by_label("시험 파일 선택 1", exact=True)
    assert picker.evaluate("el => el.multiple")
    picker.set_input_files(samples * 2)
    expect(page.locator(".problem108")).to_contain_text("최대 3개")
    expect(page.get_by_role("button", name="파일 시험 전송", exact=True)).to_be_disabled()
    picker.set_input_files(samples[::-1])
    slots = page.locator(".composerBody109 .pickFile109")
    expect(slots).to_have_count(2)
    expect(slots.first).to_contain_text("시험 그림.png")
    button(page, "시험 문서.pdf 위로 이동")
    expect(slots.first).to_contain_text("시험 문서.pdf")
    expect(slots.last).to_contain_text("시험 그림.png")
    for i, (field_name, sample) in enumerate(zip(("document", "cover"), samples, strict=True)):
        suffix = " 2" if i else ""
        page.get_by_label("파일 전송 이름" + suffix, exact=True).fill(field_name)
        page.locator(".partMedia109 summary").nth(i).click()
        page.get_by_label("파일 Content-Type" + suffix, exact=True).fill(sample["mimeType"])
    button(page, "시험 문서.pdf 선택 해제")
    expect(page.get_by_role("button", name="파일 시험 전송", exact=True)).to_be_disabled()
    expect(slots.last).to_contain_text("시험 그림.png")
    expect(page.get_by_label("파일 전송 이름", exact=True)).to_have_value("document")
    expect(page.get_by_label("파일 Content-Type", exact=True)).to_have_value("application/pdf")
    slots.first.evaluate("""el => {
        const files = new DataTransfer()
        files.items.add(new File(['trial-PDF'], '시험 문서.pdf', {type:'application/pdf'}))
        el.dispatchEvent(new DragEvent('drop', {dataTransfer:files, bubbles:true, cancelable:true}))
    }""")
    expect(slots.first).to_contain_text("시험 문서.pdf")
    button(page, "일반값 추가")
    page.get_by_label("폼 이름 1", exact=True).fill("category")
    page.get_by_label("폼 값 1", exact=True).fill("작업 표준")
    button(page, "JSON 추가")
    page.get_by_label("JSON 전송 형식 1", exact=True).select_option("part")
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"active":true}')
    page.get_by_label("JSON 전송 이름", exact=True).fill("meta")
    assert not receiver.hits
    screenshot(page, "request-parts-109")
    button(page, "파일 시험 전송")
    expect_response109(page)
    sent = parts(*receiver.hits[0][-2:])
    assert sent["document"].get_payload(decode=True) == b"trial-PDF"
    assert sent["cover"].get_payload(decode=True) == b"trial-PNG"
    button(page, "도구로 저장")
    name = "문서와 표지 조회"
    page.get_by_label("도구 이름", exact=True).fill(name)
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(name)
    (saved,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == name]
    assert saved["request_settings"]["file_parts"] == [
        {"name": "document", "content_type": "application/pdf"},
        {"name": "cover", "content_type": "image/png"},
    ]
    assert all(sample["name"] not in str(saved) for sample in samples)
    button(page, "업무 절차에 연결", ".saved108")
    page.get_by_label("새 절차 이름", exact=True).fill("문서·표지 함께 보내기")
    button(page, "새 절차에서 사용", ".place108")
    expect(page.locator(".task-pane")).to_contain_text(name)
    probe = page.locator(".lookup110")
    pickers = probe.locator("input[type=file]")
    expect(pickers).to_have_count(2)
    pickers.nth(1).set_input_files(samples[1])
    expect(probe).to_contain_text("파일 2개를 모두 첨부하세요.")
    expect(probe.get_by_role("button", name="API 호출", exact=True)).to_be_disabled()
    pickers.nth(0).set_input_files(samples[0])
    preview = probe.locator(".request110")
    expect(preview).to_contain_text("document · 시험 문서.pdf")
    expect(preview).to_contain_text("cover · 시험 그림.png")
    expect(preview).to_contain_text("작업 표준")
    button(page, "요청 확인", ".lookup110")
    assert len(receiver.hits) == 1
    button(page, "API 호출 1회", ".confirmLookup86")
    expect(probe.locator(".reply110")).to_contain_text("ACCEPTED")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("문서·표지 함께 보내기")
    page.locator(".apiRun84").first.click()
    button(page, "API 호출", ".unitPanel84")
    panel = page.locator(".unitPanel84")
    field = panel.locator(".fileField78")
    expect(field).to_contain_text("document → cover")
    picker = field.locator("input[type=file]")
    selected = [
        dict(name="확인.pdf", mimeType="application/pdf", buffer=b"run-PDF"),
        dict(name="표지.png", mimeType="image/png", buffer=b"run-PNG"),
    ]
    picker.set_input_files(selected[0])
    expect(field.get_by_role("alert")).to_contain_text("2개")
    expect(field.get_by_role("button", name="회차에 첨부")).to_have_count(0)
    picker.set_input_files(selected[::-1])
    button(page, "확인.pdf 위로 이동", ".staged78")
    expect(field.locator(".staged78 .fileBar").first).to_contain_text("document · 확인.pdf")
    screenshot(page, "workflow-parts-109")
    button(page, "회차에 첨부", ".unitPanel84")
    expect(panel.locator(".hold84").filter(has_text="확인.pdf")).to_contain_text("/documents/read")
    assert len(receiver.hits) == 2
    button(page, "원본 파일 전송", ".unitPanel84")
    expect(panel).to_contain_text("수행 완료")
    for hit, inputs in zip(receiver.hits, (samples, samples, selected), strict=True):
        assert hit[1]
        sent = parts(*hit[-2:])
        assert set(sent) == {"document", "cover", "category", "meta"}
        for key, sample in zip(("document", "cover"), inputs, strict=True):
            assert sent[key].get_filename() == sample["name"]
            assert sent[key].get_content_type() == sample["mimeType"]
            assert sent[key].get_payload(decode=True) == sample["buffer"]
        assert sent["category"].get_payload(decode=True).decode() == "작업 표준"
        assert json.loads(sent["meta"].get_payload(decode=True)) == {"active": True}
