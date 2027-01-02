"""React Flow editing and workbook round trips in the signed-in production build."""

import json
from zipfile import ZipFile

import pytest
from playwright.sync_api import expect

from ees import workbooks
from ees.starters import _inspection, _procedures

from .legacy_workbooks import upgrade_legacy_browser
from .test_browser import ADMIN, CHROME, button, inspect, login, publish_definition, screenshot, space
from .test_browser import app as app
from .test_browser_http109 import expect_http_tool_editor, expect_response109, sent_http109
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def attach_book(panel, name="점검표.xlsx"):
    rows = [["점검 항목", "판정"]] + [[str(i), "정상" if i < 4 else "이상"] for i in range(6)]
    panel.locator(".fileSelector99").set_input_files(
        dict(name=name, mimeType="application/octet-stream", buffer=workbooks._write([("점검", rows)]))
    )


def test_editor_and_recorded_run_use_own_workbooks(app):
    page, server = app
    upgrade_legacy_browser(page, server)
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 점검표 검토").click()
    button(page, "편집", ".bar")
    button(page, "전체 실행", ".toolbar79")
    panel = page.locator(".whole89")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0081")
    attach_book(panel, "작업용.xlsx")
    expect(panel.locator(".pickedFile99").first).to_be_visible()
    button(page, "전체 실행", ".whole89")
    expect(panel).to_contain_text("초안 실행 완료")
    expect(panel).to_contain_text("받은 파일을 그대로 전달")
    expect(panel).to_contain_text("점검 6건 · 이상 2건")
    assert not inspect(page, "graph")["runs"]
    expect(panel.locator(".download99")).to_have_count(2)
    screenshot(page, "flow100-draft")
    button(page, "편집으로 돌아가기", ".toolbar79")
    button(page, "업무 절차로", ".toolbar79")
    button(page, "전체 실행", ".bar")
    expect(panel.locator(".pickedFile99")).to_have_count(0)
    expect(panel.get_by_label("설비 ID", exact=True)).to_have_value("")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0082")
    attach_book(panel)
    button(page, "전체 실행", ".whole89")
    expect(panel).to_contain_text("실행 기록에 저장")
    expect(panel).to_contain_text("받은 파일을 그대로 전달")
    expect(panel.locator(".download99")).to_have_count(2)
    with page.expect_download() as download:
        panel.locator(".download99").last.click()
    receipt = download.value
    assert receipt.suggested_filename.startswith("EQ-0082")
    with ZipFile(receipt.path()) as book:
        assert "이상 항목" in book.read("xl/workbook.xml").decode()
        assert "EQ-0082" in book.read("xl/worksheets/sheet1.xml").decode()
    (run,) = inspect(page, "graph")["runs"]
    assert run["status"] == "completed"
    screenshot(page, "flow100-live")


def test_reopen_uploaded_workbook_at_human_review(app):
    page, server = app
    spec = upgrade_legacy_browser(page, server)
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec["name"] = spec["nodes"]["root"]["name"] = "담당자가 확인하는 점검표"
    spec["nodes"]["check"]["human_confirmation"] = True
    key = publish_definition(page, spec, legacy_server=server)
    page.goto(server.origin + "/procedures?id=" + key)
    button(page, "전체 실행", ".bar")
    panel = page.locator(".whole89")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0083")
    attach_book(panel)
    expect(panel.locator(".pickedFile99").first).to_be_visible()
    button(page, "전체 실행", ".whole89")
    expect(panel).to_contain_text("담당자 확인 대기")
    button(page, "실행 패널 닫기", ".whole89")
    (active,) = inspect(page, "graph")["runs"]
    page.reload()
    expect(panel.locator(".decide84")).to_be_visible()
    expect(panel.get_by_role("button", name="예시 엑셀 첨부")).to_have_count(0)
    for item in panel.locator(".tick84 input").all():
        item.check()
    panel.locator("textarea").fill("검토 완료")
    button(page, "확인 완료", ".whole89")
    expect(panel).to_contain_text("실행 기록에 저장")
    expect(panel.locator(".download99")).to_have_count(2)
    (done,) = inspect(page, "graph")["runs"]
    assert done["id"] == active["id"] and done["status"] == "completed"


def start_direct_post(app, receiver):
    page, server = app
    page.set_viewport_size({"width": 1366, "height": 820})
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "상세 요청 설정")
    page.get_by_label("HTTP 요청 방식", exact=True).select_option("POST")
    address = page.get_by_label("HTTP 전체 주소", exact=True)
    address.fill(receiver.url)
    button(page, "서비스 토큰 등록")
    dialog = page.locator(".authDialog109")
    dialog.get_by_label("서비스 토큰", exact=True).fill(receiver.token)
    dialog.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    return page, server, address


def test_add_file_to_existing_post_creates_new_version(app, receiver):
    page, _, _ = start_direct_post(app, receiver)
    button(page, "JSON 추가")
    page.get_by_label("요청 본문 JSON", exact=True).fill('{"count":3}')
    button(page, "시험 호출")
    button(page, "도구로 저장")
    name = "등록된 자료 조회"
    page.get_by_label("도구 이름", exact=True).fill(name)
    button(page, "저장", ".save108")
    button(page, "도구 보기", ".saved108")
    (before,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == name]
    assert before["version"] == 1 and all(p["in"] != "file" for p in before["inputs"])
    expect_http_tool_editor(page, name)
    button(page, "파일 추가", ".composerBody109")
    button(page, "형식 변경 후 추가", ".bodyModal109")
    page.get_by_label("시험 파일 선택 1", exact=True).set_input_files(
        {"name": "자료.txt", "mimeType": "text/plain", "buffer": b"from file"}
    )
    expect(page.locator("#fileNotice109")).to_contain_text("연결된 판을 유지")
    expect(page.get_by_label("JSON 전송 이름", exact=True)).to_have_value("payload")
    expect(page.get_by_label("JSON 전송 형식 1", exact=True)).to_have_value("part")
    button(page, "파일 시험 전송")
    button(page, "수정 내용 저장")
    button(page, "변경 저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(name)
    (after,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == name]
    assert after["id"] == before["id"] and after["version"] == 2 and after["inputs"][0]["in"] == "file"
    first, second = receiver.hits
    sent = parts(second[-2], second[-1])
    assert sent["file"].get_payload(decode=True) == b"from file"
    assert json.loads(sent["payload"].get_payload(decode=True)) == json.loads(first[-1]) == {"count": 3}


@pytest.mark.parametrize("direct", [True, False])
def test_file_registration_needs_only_a_multipart_field(app, receiver, direct, tmp_path):
    page, server, address = start_direct_post(app, receiver)
    expect(page.get_by_role("button", name="파일 API 등록", exact=True)).to_have_count(0)
    expect(page.get_by_role("button", name="파일 첨부", exact=True)).to_have_count(0)
    expect(page.get_by_label("첨부할 파일", exact=True)).to_have_count(0)
    button(page, "파일 추가", ".composerBody109")
    picker = page.get_by_label("시험 파일 선택 1", exact=True)
    slot = page.locator(".composerBody109 .pickFile109")
    send = page.get_by_role("button", name="파일 시험 전송", exact=True)
    expect(send).to_be_disabled()
    opaque = b"\x00\xffopaque-file\r\n"
    sample = {"name": "문서.bin", "mimeType": "application/octet-stream", "buffer": opaque}
    picker.set_input_files(sample)
    expect(slot).to_contain_text("문서.bin")
    expect(page.locator("#fileNotice109")).to_contain_text("원본 파일을 전송")
    expect(page.locator("#fileNotice109")).not_to_contain_text("문서.bin")
    button(page, "문서.bin 선택 해제")
    expect(send).to_be_disabled()
    expect(slot).to_contain_text("시험 파일 선택")
    expect(page.get_by_label("파일 전송 이름", exact=True)).to_have_value("file")
    picker.set_input_files(sample)
    expect(address).to_have_value(receiver.url)
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    assert not receiver.hits
    expect(page.get_by_label("파일 전송 이름", exact=True)).to_be_visible()
    expect(page.get_by_label("파일 전송 이름", exact=True)).to_have_value("file")
    screenshot(page, "inline-file")
    limit = 30 * 1024 * 1024
    if direct:
        original = tmp_path / "시험자료.bin"
        with original.open("wb") as data:
            data.write(b"\xfftest-file-30")
            data.truncate(limit + 1)
        picker.set_input_files(original)
        expect(page.locator(".problem108")).to_contain_text("30 MB")
        expect(send).to_be_disabled()
        expect(slot).not_to_contain_text("문서.bin")
        with original.open("r+b") as data:
            data.truncate(limit)
        picker.set_input_files(original)
        expect(page.locator(".fileActions109")).to_contain_text("30.0 MB")
    field_name = "file" if direct else "sourceFile"
    metadata = {"params": {"team": "QA"}, "fields": ["a", "b"]}
    if not direct:
        page.get_by_label("파일 전송 이름", exact=True).fill(field_name)
        button(page, "JSON 추가")
        page.get_by_label("요청 본문 JSON", exact=True).fill(json.dumps(metadata))
        page.get_by_label("JSON 전송 이름", exact=True).fill("info")
        page.get_by_label("JSON 전송 형식 1", exact=True).select_option("part")
        screenshot(page, "inline-file-json")
    assert not receiver.hits
    button(page, "파일 시험 전송")
    expect_response109(page, timeout=30000)
    assert len(receiver.hits) == 1
    _, auth, _, _, kind, body = receiver.hits[0]
    assert auth
    if direct:
        assert original.read_bytes() in body and body.count(b"Content-Disposition: form-data") == 1
        assert b'name="file"' in body
    else:
        sent = parts(kind, body)
        assert sent[field_name].get_payload(decode=True) == opaque
        assert sent["info"].get_content_type() == "application/json"
        assert json.loads(sent["info"].get_payload(decode=True)) == metadata
        wire = sent_http109(page)
        expect(wire).to_contain_text("QA")
        expect(wire).not_to_contain_text(receiver.token)
        button(page, "응답", ".inspector109")
        button(page, "표로 보기", ".inspector109")
        expect(page.locator(".inspector109 .table108")).to_contain_text("ACCEPTED")
    screenshot(page, "inline-file-result")
    name = "문서 접수 확인"
    button(page, "도구로 저장")
    page.get_by_label("도구 이름", exact=True).fill(name)
    button(page, "저장", ".save108")
    expect(page.locator(".saved108")).to_contain_text(name)
    (api,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == name]
    assert api["method"] == "POST" and api["url"] == receiver.url
    assert api["inputs"][0]["wire_name"] == field_name and api["inputs"][0]["in"] == "file"
    assert (
        "문서.bin" not in str(api)
        and "시험자료.bin" not in str(api)
        and receiver.token not in str(api) + page.content()
    )
    assert len(receiver.hits) == 1 and not inspect(page, "graph")["runs"]
    if not direct:
        button(page, "도구 보기", ".saved108")
        expect_http_tool_editor(page, name)
        expect(page.get_by_label("파일 전송 이름", exact=True)).to_have_value("sourceFile")
        expect(page.get_by_role("button", name="파일 시험 전송", exact=True)).to_be_disabled()
        expect(slot).to_contain_text("시험 파일 선택")
        expect(slot).not_to_contain_text("문서.bin")
        expect(address).to_have_value(receiver.url)
        assert len(receiver.hits) == 1
        return

    receiver.hits.clear()
    button(page, "업무 절차에 연결", ".saved108")
    page.get_by_label("새 절차 이름", exact=True).fill("문서 접수 검증")
    button(page, "새 절차에서 사용", ".place108")
    expect(page.locator(".task-pane")).to_contain_text(name)
    probe = page.locator(".lookup110")
    picker = probe.locator("input[type=file]")
    opaque = b"\xd0\xcf\x11opaque\x00\xff"
    picker.set_input_files(dict(name="sealed.xlsx", mimeType="application/octet-stream", buffer=opaque))
    expect(probe.locator(".request110")).to_contain_text("sealed.xlsx")
    button(page, "요청 확인", ".lookup110")
    assert not receiver.hits
    button(page, "API 호출 1회", ".confirmLookup86")
    expect(probe.locator(".reply110")).to_contain_text("ACCEPTED")
    button(page, "전송한 요청", ".reply110")
    expect(probe.locator(".request110")).to_contain_text("sealed.xlsx")
    ((_, auth, _, _, kind, body),) = receiver.hits
    assert auth and parts(kind, body)["file"].get_payload(decode=True) == opaque
    assert not inspect(page, "graph")["runs"] and receiver.token not in page.content()
    screenshot(page, "edit110-file")
    receiver.hits.clear()
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("문서 접수 검증")
    page.locator(".apiRun84").first.click()
    button(page, "API 호출", ".unitPanel84")
    panel = page.locator(".unitPanel84")
    expect(panel).to_contain_text("파일 첨부 대기")
    field = panel.locator(".fileField78")
    expect(field).to_contain_text("모든 형식 · 파일당 30 MB 이하")
    original = tmp_path / "문서.bin"
    with original.open("wb") as data:
        data.write(b"\x00\xffopaque-file\r\n")
        data.truncate(limit + 1)
    picker = field.locator("input[type=file]")
    picker.set_input_files(original)
    expect(field.get_by_role("alert")).to_contain_text("30 MB")
    expect(field.get_by_role("button", name="회차에 첨부")).to_have_count(0)
    assert not receiver.hits

    with original.open("r+b") as data:
        data.truncate(limit)
    picker.set_input_files(original)
    with page.expect_response(server.origin + "/api/files", timeout=30000) as upload:
        button(page, "회차에 첨부", ".unitPanel84")
    assert upload.value.ok
    expect(panel.locator(".hold84").filter(has_text="문서.bin")).to_contain_text("/documents/read")
    assert not receiver.hits
    button(page, "원본 파일 전송", ".unitPanel84")
    expect(panel).to_contain_text("수행 완료", timeout=30000)
    ((path, auth, _, _, _, body),) = receiver.hits
    assert auth and path == "/documents/read" and original.read_bytes() in body
    assert b'name="file"' in body and body.count(b"Content-Disposition: form-data") == 1


def center(el):
    rect = el.bounding_box()
    assert rect
    return rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2


def draw(page, source, target):
    page.mouse.move(*center(source))
    page.mouse.down()
    page.mouse.move(*target, steps=20)
    page.mouse.move(*target)
    page.mouse.up()


def test_build_from_empty_graph_and_preserve_positions_in_published_version(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
    button(page, "전체 그래프")
    title = "인수인계 작업 확인"
    page.get_by_label("절차 이름", exact=True).fill(title)
    page.get_by_label("시스템", exact=True).select_option("EMS")
    area = page.locator(".canvas79")
    expect(area.locator(".task100")).to_have_count(0)
    rect = area.bounding_box()
    add = page.locator(".actions100").get_by_role("button", name="작업 추가", exact=True)
    names = ["일지 확인", "담당자 서명"]
    for name, x, y in zip(names, [0.28, 0.72], [0.25, 0.72], strict=True):
        draw(page, add, (rect["x"] + rect["width"] * x, rect["y"] + rect["height"] * y))
        edit = page.get_by_label("흐름에서 작업 이름 입력", exact=True)
        edit.fill(name)
        edit.press("Enter")
        expect(area.locator(".nodeHeader79").filter(has_text=name)).to_be_visible()
    source, dest = (area.locator(".task100").filter(has_text=n) for n in names)
    expect(area.locator(".lineInk100")).to_have_count(0)
    draw(page, source.locator(".out100").first, center(dest.locator(".nodeHeader79")))
    expect(area.locator(".lineInk100")).to_have_count(1)
    button(page, "실행 취소")
    expect(area.locator(".lineInk100")).to_have_count(0)
    page.keyboard.press("Control+Shift+z")
    expect(area.locator(".lineInk100")).to_have_count(1)
    source.locator(".nodeHeader79").click()
    button(page, "여러 작업 선택", ".actions100")
    dest.locator(".nodeHeader79").click()
    expect(area.locator(".checked100")).to_have_count(2)
    button(page, "단계로 묶기", ".actions100")
    page.get_by_label("단계 이름", exact=True).fill("인계 검토")
    button(page, "단계 만들기", ".freePanel100")
    expect(area.locator(".groupTitle100")).to_contain_text("인계 검토")
    button(page, "GSOP 읽기", ".toolbar79")
    expect(page.locator(".gsop100 article > button strong")).to_have_text(names)
    button(page, "GSOP 읽기", ".toolbar79")
    positions = {el.get_attribute("data-key100"): center(el) for el in area.locator(".task100").all()}
    assert len(positions) == 2
    screenshot(page, "flow100-authored")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(title)
    entry = next(w for w in inspect(page, "graph")["workflows"] if w["name"] == title)
    doc = inspect(page, "workspace?workflow_id=" + entry["id"])["workflow"]["published"]
    assert doc["canvas100"]["view"] == "data"
    points = doc["canvas100"]["xy"]
    assert set(points) == set(positions)
    first, last = sorted(points, key=lambda k: points[k]["y"])
    assert points[first]["x"] < points[last]["x"]
    assert positions[first][0] < positions[last][0]
    assert doc["canvas100"]["entry"] == first
    page.reload()
    button(page, "전체 그래프", ".publishedTabs114")
    expect(area.locator(".lineInk100")).to_have_count(1)
    for key, xy in positions.items():
        assert center(area.locator(f'[data-key100="{key}"]'))[0] - rect["x"] == pytest.approx(
            xy[0] - rect["x"], abs=20
        )
    button(page, "GSOP 읽기", ".bar")
    expect(page.locator(".reader .readTitle")).to_contain_text(names)
    assert not inspect(page, "graph")["runs"]


def test_nested_decisions_rejoin_once_and_follow_the_selected_gsop(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
    button(page, "전체 그래프")
    title = "입고 검사와 출하 판정"
    page.get_by_label("절차 이름", exact=True).fill(title)
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field = page.get_by_label("첫 작업 이름", exact=True)
    field.fill("성적서 검토")
    field.press("Enter")

    def branch(source, yes, no, merge):
        page.locator(".indexRow100").filter(has=page.get_by_text(source, exact=True)).first.click()
        button(page, "분기 추가", ".actions100")
        if source == "성적서 검토":
            for idx, (verdict, job) in zip(("첫", "두"), (yes, no), strict=True):
                page.get_by_label(f"{idx} 번째 조건", exact=True).fill(verdict)
                page.get_by_label(f"{idx} 번째 경로 작업", exact=True).fill(job)
            page.get_by_label("합류 후 공통 작업", exact=True).fill(merge)
            button(page, "분기 적용", ".inspector79")
            expect(page.locator(".task100")).to_have_count(4)
            return
        button(page, "기존 작업으로 분기 연결", ".inspector79")
        for i, (verdict, job) in enumerate((yes, no), 1):
            page.get_by_label(f"경로 {i} 판정 이름", exact=True).fill(verdict)
            page.get_by_label(f"경로 {i} 작업 이름", exact=True).fill(job)
        page.get_by_label("합류할 곳", exact=True).select_option("new")
        page.get_by_label("공통 작업 이름", exact=True).fill(merge)
        button(page, "분기 만들기", ".act98")
        expect(page.locator(".act98")).to_have_count(0)
        button(page, "자동 정렬", ".actions100")
        button(page, "화면에 맞추기", ".footCanvas100")

    branch("성적서 검토", ("보완", "검사표 대조"), ("통과", "담당자 승인"), "출하 등록")
    branch("검사표 대조", ("재검", "재검 요청"), ("적합", "품질팀 확인"), "보완 내역 정리")
    expect(page.locator(".task100")).to_have_count(7)
    expect(page.locator(".lineInk100")).to_have_count(8)
    expect(page.locator(".join100")).to_have_count(2)
    cases = [
        (["보완", "재검"], ["성적서 검토", "검사표 대조", "재검 요청", "보완 내역 정리", "출하 등록"]),
        (["보완", "적합"], ["성적서 검토", "검사표 대조", "품질팀 확인", "보완 내역 정리", "출하 등록"]),
        (["통과"], ["성적서 검토", "담당자 승인", "출하 등록"]),
    ]
    button(page, "GSOP 읽기", ".toolbar79")
    page.locator(".only100 input").check()
    for i, (_, expected) in enumerate(cases):
        if i:
            page.get_by_label(
                ("검사표 대조" if i == 1 else "성적서 검토") + " 읽을 경로", exact=True
            ).select_option("other")
        expect(page.locator(".gsop100 article strong")).to_have_text(expected)
    button(page, "GSOP 읽기", ".toolbar79")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(title)
    for labels, expected in cases:
        page.reload()
        button(page, "전체 그래프", ".publishedTabs114")
        button(page, "전체 실행", ".bar")
        button(page, "전체 실행", ".whole89")
        for i, step in enumerate(expected):
            target = page.locator(".task100").filter(has=page.get_by_text(step, exact=True))
            expect(target).to_contain_text("확인 대기")
            if i < len(labels):
                page.get_by_label("담당자 판정", exact=True).select_option(label=labels[i])
            # Successive decisions replace the button under the pointer. A rapid second
            # click there is deliberately ignored to prevent accidental approvals.
            action = "판정 기록" if i < len(labels) else "확인 완료"
            decision = page.locator(".whole89").get_by_role("button", name=action, exact=True)
            expect(decision).to_be_enabled()
            decision.press("Enter")
        expect(page.locator(".whole89")).to_contain_text("수행 완료")
        expect(page.locator(".line100.lit100")).to_have_count(len(expected) - 1)
    runs = inspect(page, "graph")["runs"]
    assert len(runs) == len(cases) and all(r["status"] == "completed" for r in runs)


def test_path_preview_is_only_a_map_and_never_produces_results(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="빈 회의실 찾기").click()
    expect(page.locator(".bookTitle")).to_have_text("빈 회의실 찾기")
    button(page, "편집", ".bar")
    button(page, "경로 미리보기")
    trail = page.locator(".trail98")
    expect(trail).to_be_visible()
    expect(trail.locator("button").first).to_be_visible()
    preview = page.get_by_role("complementary", name="경로 미리보기")
    expect(preview).to_contain_text("API를 호출하거나 결과를 만들지 않습니다")
    expect(preview).not_to_contain_text("시험")
    expect(page.locator(".predict98, .trial81")).to_have_count(0)
    assert not inspect(page, "graph")["runs"]


def test_legacy_factory_stage_cannot_be_ungrouped_in_the_editor(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec = _inspection()
    spec["name"] = spec["nodes"]["root"]["name"] = "조건 보호 확인"
    spec["execution_scope"] = "factory"
    spec["nodes"]["response"]["condition"] = {"field": "line", "op": "eq", "value": "A"}
    key = publish_definition(page, spec, legacy_server=server)
    page.goto(server.origin + "/procedures?id=" + key)
    expect(page.locator(".bookTitle")).to_have_text(spec["name"])
    button(page, "편집", ".bar")
    page.locator(".groupTitle100").filter(has_text="상태별 대응").click()
    expect(page.get_by_text("실행 조건이나 선행 작업을 유지하기 위해", exact=False)).to_be_visible()
    expect(page.get_by_role("button", name="단계 풀기", exact=True)).to_be_disabled()
    expect(page.locator(".chooseMembers100 input:enabled")).to_have_count(0)
    expect(page.locator(".groupTitle100")).to_have_count(3)
    assert (
        inspect(page, "workspace?workflow_id=" + key)["workflow"]["draft"]["nodes"]["response"]["condition"]
        == spec["nodes"]["response"]["condition"]
    )


def test_legacy_scalar_chain_can_be_renamed_and_republished_with_its_guidance(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec = dict(_procedures())["equipment"]
    nodes = spec["nodes"]
    spec["name"] = nodes["root"]["name"] = "기존 설비 단건 점검"
    nodes["find"]["api_connections"][0]["filters"] = [{"field": "items[].eqId", "op": "eq", "value": "EQ-0007"}]
    nodes["check"]["api_connections"][0]["inputs"]["eq_id"]["result"]["mode"] = "one"
    nodes["select"]["instructions"] = "현장 표지판의 설비 번호와 대조하세요."
    key = publish_definition(page, spec)
    page.goto(server.origin + "/procedures?id=" + key)
    expect(page.locator(".bookTitle")).to_have_text(spec["name"])
    button(page, "편집", ".bar")
    page.locator(".groupTitle100").filter(has_text=nodes["select"]["name"]).click()
    expect(page.get_by_text("작성한 단계 안내를 보존", exact=False)).to_be_visible()
    expect(page.get_by_role("button", name="단계 풀기", exact=True)).to_be_disabled()
    page.get_by_label("단계 이름", exact=True).fill("설비 번호 확인")
    button(page, "변경 적용", ".freePanel100")
    expect(page.locator(".groupTitle100").filter(has_text="설비 번호 확인")).to_be_visible()
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".publishedPaths")).to_be_visible()
    saved = inspect(page, "workspace?workflow_id=" + key)["workflow"]["published"]["nodes"]
    assert saved["select"]["name"] == "설비 번호 확인"
    assert saved["select"]["instructions"] == nodes["select"]["instructions"]
    for job in ("find", "check"):
        assert "route" not in saved[job]
        assert saved[job]["api_connections"] == nodes[job]["api_connections"]
