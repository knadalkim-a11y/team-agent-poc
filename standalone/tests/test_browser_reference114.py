"""Build and exercise the 116-3 cards and 116-4 inspector against three loopback HTTP endpoints."""

import base64
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import parse_qs, urlsplit

import pytest
from playwright.sync_api import expect

from ees import workbooks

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
from .test_browser_cards114 import connect
from .test_file_probe109 import PROBE, trial
from .test_http109 import grant

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
ID = "EQ-0152"
DATE = "2026-12-30"
SUMMARY = "점검 6건 중 정상 4건, 이상 2건"
EQUIPMENT = dict(name="equipment_id", label="설비 ID", required=True)
TOOLS = [("점검표 조회", "/inspection"), ("점검표 분석", "/analysis"), ("PDF 보고서 생성", "/reports/pdf")]


def _file(name, raw, mime=XLSX):
    return dict(name=name, contentType=mime, contentBase64=base64.b64encode(raw).decode())


@pytest.fixture
def inspection(app):
    rows = [["점검 항목", "판정"]] + [[str(i + 1), "정상" if i < 4 else "이상"] for i in range(6)]
    checklist = _file("점검표.xlsx", workbooks._write([("점검표", rows)]))
    analyses = [
        _file(k + "설비.xlsx", workbooks._write([(k + "설비", [rows[0], *rows[-2:]]), ("전체 점검", rows)]))
        for k in "ABC"
    ]
    # Generate a real PDF, including a blue report heading we can check after rendering.
    page, _ = app
    sheet = page.context.new_page()
    sheet.set_content(f'<h1 style="height: 3in; background: #124fea">{ID} synthetic report</h1>')
    report = _file("점검 보고서.pdf", sheet.pdf(print_background=True), "application/pdf")
    sheet.close()
    responses = {
        "/inspection": dict(점검표=checklist, equipment_id=ID),
        "/analysis": dict(분석표=analyses, count=2),
        "/reports/pdf": dict(보고서=report, summary=SUMMARY),
    }
    hits = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def serve(self, body):
            url = urlsplit(self.path)
            hits.append((url.path, parse_qs(url.query), body))
            payload = json.dumps(responses[url.path]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            self.serve(None)

        def do_POST(self):
            self.serve(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}", hits, checklist, analyses, report
        finally:
            http.shutdown()
            thread.join(timeout=3)


def _tool(index):
    key, field, label = [
        ("점검표", "equipment_id", "설비 ID"),
        ("분석표", "count", "이상 건수"),
        ("보고서", "summary", "점검 요약"),
    ][index]
    path = [key, "*"] if index == 1 else [key]
    output = dict(
        kind="base64",
        path=[*path, "contentBase64"],
        name_path=[*path, "name"],
        media_type="application/pdf" if index == 2 else XLSX,
    )
    values = dict(
        fields=[dict(path=field, label=label, type="integer" if index == 1 else "string")],
        response_files=[output],
    )
    if index == 0:
        return dict(
            **values,
            request_settings={"timeout": 15},
            inputs=[EQUIPMENT, dict(name="date", label="점검일", required=True)],
        )
    file = {
        "in": "file",
        "name": "attachment109",
        "wire_name": "file",
        "type": "array",
        "required": True,
        "label": "점검 파일" if index == 1 else "분석 파일",
    }
    inputs = (
        [file, EQUIPMENT]
        if index == 1
        else [EQUIPMENT, file, dict(name="writer", label="작성자"), dict(name="description", label="비고")]
    )
    slot = dict(name=None, contentType=None, contentBase64=None)
    request = ["file"] if index == 1 else ["file", 0]
    settings = dict(
        json=json.dumps(dict(file=slot if index == 1 else [slot])),
        json_files=[
            dict(
                path=[*request, "contentBase64"],
                name_path=[*request, "name"],
                type_path=[*request, "contentType"],
            )
        ],
        file_parts=[dict(name="file", content_type=XLSX)],
    )
    return dict(**values, inputs=inputs, request_settings=settings)


def _register(page, server, origin, checklist):
    for index, (_, path) in enumerate(TOOLS):
        assert grant(server.data, origin + path, scope="none", method="POST" if index else "GET").returncode == 0
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    routes = {r["path"]: r for r in inspect(page, "connections")["routes"]}
    headers = {"x-ees-request": "workspace", "x-ees-csrf": inspect(page, "session")["csrf"]}
    for index, (name, path) in enumerate(TOOLS):
        route = routes[path]
        api = dict(
            name=name,
            purpose=name,
            service_id=route["id"],
            method=route["method"],
            url=origin + path,
            http101=True,
            **_tool(index),
        )
        if index:
            packet = trial(
                api, arguments={"equipment_id": ID}, name=checklist["name"], content=checklist["contentBase64"]
            )
            response = page.request.post(server.origin + PROBE, data=packet, headers=headers)
            assert response.ok, response.json().get("error")
        submit_fixture(page, "api_save", api=api)
    page.reload()


def _rename(area, label, value):
    area.get_by_title(label, exact=True).click()
    editor = area.get_by_label(label, exact=True)
    editor.fill(value)
    editor.press("Enter")


def _check_file_picker(page, to_file, hits):
    """Inspect an alternative without changing the mapping. Then apply it and edit its rule."""
    panel = page.locator(".inspector116 .mapping116")
    selected = panel.locator(".selected4 .src4")
    rule = panel.locator(".rule116")
    current = panel.locator('.sourcePick116[aria-pressed="true"]')
    expect(selected).to_contain_text("B설비.xlsx")
    expect(selected).to_contain_text("이상 항목 분석")
    expect(panel.get_by_role("table", name="B설비")).to_be_visible()
    expect(panel.locator(".sourcePick116")).to_have_count(0)
    screenshot(page, "reference116-linked")
    button(page, "파일 변경", ".mapping116")
    expect(current).to_contain_text("B설비.xlsx")
    button(page, "C설비.xlsx 미리보기", ".mapping116")
    expect(panel.get_by_role("table", name="C설비")).to_be_visible()
    expect(to_file).to_have_attribute("data-source", "B설비.xlsx")
    button(page, "목록으로", ".mapping116")
    expect(current).to_contain_text("B설비.xlsx")
    button(page, "취소", ".mapping116")
    expect(selected).to_contain_text("B설비.xlsx")

    to_file.locator(".chooseArrow116").click()
    button(page, "C설비.xlsx 미리보기", ".mapping116")
    button(page, "이 파일 사용", ".mapping116")
    expect(to_file).to_have_attribute("data-source", "C설비.xlsx")
    expect(rule).to_contain_text("C설비.xlsx")
    button(page, "같은 순서", ".rule116")
    expect(rule).to_contain_text("3번째 파일")
    expect(to_file.locator(".criterion116")).to_have_text("3번째")
    button(page, "같은 파일명", ".rule116")
    expect(rule).to_contain_text("C설비.xlsx")
    button(page, "파일 변경", ".mapping116")
    expect(current).to_contain_text("C설비.xlsx")
    panel.locator(".sourcePick116").filter(has_text="B설비.xlsx").click()
    expect(rule).to_contain_text("B설비.xlsx")
    expect(to_file).to_have_attribute("data-source", "B설비.xlsx")
    assert len(hits) == 2


def test_three_step_inspection_report(app, inspection):
    page, server = app
    page.set_default_timeout(12000)
    page.set_viewport_size({"width": 1440, "height": 960})
    origin, hits, checklist, analyses, report = inspection
    _register(page, server, origin, checklist)
    assert len(hits) == 2
    hits.clear()
    procedure_action(page, "절차 등록")
    field(page, "절차 이름", "설비 점검 보고서")
    tasks = page.locator(".task114")
    preview = page.locator(".inspector116")

    def add(index, name):
        button(page, ["첫 작업 추가", "다음 작업 추가", "새 단계 추가"][index])
        task = tasks.nth(index)
        expect(task).to_contain_text(["1.1", "1.2", "2.1"][index])
        connect(page, task, TOOLS[index][0])
        _rename(task, "작업 이름", name)
        return task

    source = add(0, "점검표 불러오기")
    for key, label, value in [("equipment_id", "설비 ID", ID), ("date", "점검일", DATE)]:
        cell = source.locator(f'[data-input="{key}"]')
        if key == "equipment_id":
            cell.get_by_role("textbox", name="1.1 " + label).fill(value)
        else:
            cell.locator(".chooseArrow116").click()
            field(page, label, value)
            button(page, "적용", ".mapping116")
        expect(cell).to_have_attribute("data-source", value)
    button(page, "실행", ".task114")
    file_output = '[data-output="@file/0"]'
    expect(source.locator(file_output)).to_contain_text("점검표.xlsx")
    equipment = source.locator('[data-output="equipment_id"]')
    expect(equipment).to_contain_text(ID)
    assert hits == [("/inspection", {"equipment_id": [ID], "date": [DATE]}, None)]
    for index, title, expected in [(1, "이상 항목 분석", checklist), (2, "보고서 생성", analyses[1])]:
        task = add(index, title)
        if index == 2:
            _rename(page.locator(".tree114 nav section").last, "단계 이름", "보고서 작성")
        to_equipment = task.locator('[data-input="equipment_id"]')
        equipment.drag_to(to_equipment)
        expect(to_equipment).to_contain_text("1.1 " + ID)
        to_file = task.locator('[data-input="attachment109"]')
        previous = tasks.nth(index - 1).locator(file_output)
        if index == 1:
            previous.drag_to(to_file)
        else:
            previous.locator('[data-member="1"]').drag_to(to_file)
            to_file.locator(".chooseValue116").click()
            _check_file_picker(page, to_file, hits)
            expect(to_file).to_contain_text("파일명")
            previous.get_by_role("button", name="A설비.xlsx 미리보기").click()
            for before, after in [("B설비.xlsx", "A설비.xlsx"), ("A설비.xlsx", "B설비.xlsx")]:
                if after == "B설비.xlsx":
                    button(page, "다음 파일", ".inspector116")
                expect(preview.locator("h2")).to_contain_text(after)
                replace = preview.locator(".conn116").filter(has_text="교체")
                expect(replace).to_contain_text("보고서 생성")
                expect(replace).to_contain_text(before)
                replace.click()
                expect(to_file).to_contain_text(after)
                expect(to_file).not_to_contain_text(before)
                expect(to_file).to_contain_text("파일명")
                expect(preview.locator(".receivedBy114")).to_contain_text("2.1 보고서 생성")
                assert len(hits) == 2
        expect(to_file).to_contain_text("1.1" if index == 1 else "B설비.xlsx")
        task.get_by_role("button", name="실행", exact=True).click()
        dialog = page.locator("dialog.confirmation")
        expect(dialog).to_contain_text(TOOLS[index][0])
        expect(dialog).to_contain_text(expected["name"])
        assert len(hits) == index
        button(page, "전송", ".confirmation")
        expect(task).to_contain_text("실행 성공")
        assert len(hits) == index + 1
        assert hits[index] == (
            TOOLS[index][1],
            {"equipment_id": [ID]},
            {"file": expected if index == 1 else [expected]},
        )
        if index == 1:
            expect(task.locator("[data-member]")).to_have_count(3)
            expect(task.locator('[data-member="1"]')).to_contain_text("B설비.xlsx")
    expect(tasks.last.locator(file_output)).to_contain_text(report["name"])
    expect(tasks.last).to_contain_text(SUMMARY)
    expect(page.locator(".task114 .status114")).to_have_count(3)
    expect(equipment).to_have_attribute("data-used", "true")
    expect(source.locator(file_output)).to_have_attribute("data-used", "true")
    expect(tasks.last.locator(file_output)).to_have_attribute("data-used", "false")
    members = tasks.nth(1).locator("[data-member]")
    for i, state in enumerate(["false", "true", "false"]):
        expect(members.nth(i)).to_have_attribute("data-used", state)
    screenshot(page, "reference114-flow")
    members.nth(1).get_by_role("button", name="B설비.xlsx 미리보기").click()
    expect(preview.locator(".fileStrip114")).to_contain_text("Base64 복원 완료")
    expect(preview.get_by_role("columnheader", name="점검 항목")).to_be_visible()
    expect(preview.locator('[data-verdict="이상"]')).to_have_count(2)
    expect(members.nth(1)).to_have_attribute("data-lit", "true")
    expect(tasks.last.locator('.twins114[data-lit="true"]')).to_contain_text("B설비.xlsx")
    screenshot(page, "reference116-output")
    panel_width = preview.bounding_box()["width"]
    button(page, "패널 확대", ".inspector116")
    expect(preview).to_have_css("width", f"{page.viewport_size['width']}px")
    button(page, "전체 점검", ".sheetTabs114")
    expect(preview.locator('[data-verdict="정상"]')).to_have_count(4)
    button(page, "원래 크기로", ".inspector116")
    assert preview.bounding_box()["width"] == panel_width
    expect(preview.locator('[data-verdict="정상"]')).to_have_count(4)
    button(page, "B설비", ".sheetTabs114")
    expect(preview.locator('[data-verdict="정상"]')).to_have_count(0)
    expect(preview.locator(".receivedBy114")).to_contain_text("2.1 보고서 생성")
    button(page, "파일 정보 JSON", ".inspector116")
    expect(preview.locator("pre")).to_contain_text("B설비.xlsx")
    expect(preview).not_to_contain_text(analyses[1]["contentBase64"][:48])
    button(page, "미리보기", ".inspector116")
    button(page, "이전 파일", ".inspector116")
    expect(preview.locator(".receivedBy114")).to_have_count(0)
    expect(preview.locator(".fileStrip114")).to_contain_text("A설비.xlsx")
    button(page, "전체 결과 보기", ".inspector116")
    expect(preview).to_contain_text("응답 JSON")
    expect(preview).not_to_contain_text(analyses[1]["contentBase64"][:48])
    assert len(hits) == 3
    page.keyboard.press("Escape")
    expect(preview).to_have_attribute("data-panel", "summary")
    expect(page.locator("dialog.confirmation")).to_have_count(0)
    button(page, "전체 그래프")
    graph = page.locator(".dataFace114")
    expect(graph).to_have_count(3)
    chosen = graph.last.locator("[data-input=attachment109]")
    expect(chosen).to_contain_text("B설비.xlsx")
    screenshot(page, "reference114-graph")
    expect(chosen).to_be_in_viewport()
    chosen.locator(".chooseValue116").click()
    expect(preview).to_have_attribute("data-panel", "input")
    expect(preview.locator(".rule116")).to_contain_text("B설비.xlsx")
    button(page, "데이터 흐름")
    expect(tasks.last.locator(file_output)).to_contain_text(report["name"])
    tasks.last.locator(file_output + " .item114").click()
    expect(preview.locator(".pdf116 canvas")).to_be_visible()
    page.wait_for_function("""() => {
        const canvas = document.querySelector('.inspector116 .pdf116 canvas')
        const [r, g, b] = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 8, 1, 1).data
        return b > 180 && r < 60 && g < 130
    }""")
    screenshot(page, "reference116-pdf")
    with page.expect_download() as download:
        button(page, "내려받기", ".inspector116")
    assert download.value.suggested_filename == report["name"]
    assert download.value.path().read_bytes() == base64.b64decode(report["contentBase64"])
    assert len(hits) == 3
    last = tasks.last
    description = last.locator('[data-input="description"]')
    expect(description).to_be_visible()
    expect(last.locator('.neededRow116:has([data-input="description"]) .neededLabel116')).to_contain_text("선택")
    description.locator(".chooseArrow116").click()
    button(page, "조합", ".mapping116")
    page.get_by_label("조합할 텍스트").fill("점검")
    button(page, "추가", ".mapping116")
    page.locator(".mapping116 .choice114").filter(has_text="1.1 설비 ID").click()
    joined = "점검 · " + ID
    expect(page.get_by_label("조합 미리보기")).to_have_text(joined)
    button(page, "적용", ".mapping116")
    expect(description).to_contain_text("조합")
    last.get_by_role("button", name="전송 데이터 보기", exact=True).click()
    expect(preview).to_contain_text("application/json")
    expect(preview).to_contain_text("B설비.xlsx")
    expect(preview).not_to_contain_text(analyses[1]["contentBase64"][:48])
    last.locator("button.run116").click()
    button(page, "전송", ".confirmation")
    expect(last).to_contain_text("실행 성공")
    assert len(hits) == 4
    assert hits[-1][1]["description"] == [joined]
    button(page, "초안 저장")
    expect(page.locator(".cardHeader114")).to_contain_text("저장됨")
    button(page, "전체 실행", ".tools114")
    button(page, "전체 실행", ".whole89")
    for filename in ["점검표.xlsx", "B설비.xlsx"]:
        expect(page.locator(".confirmation")).to_contain_text(filename)
        button(page, "원본 파일 전송", ".confirmation")
    expect(page.locator(".whole89")).to_contain_text("초안 실행 결과입니다")
    assert len(hits) == 7
    assert hits[-1][1]["description"] == [joined]
    assert hits[-1][2] == {"file": [analyses[1]]}
