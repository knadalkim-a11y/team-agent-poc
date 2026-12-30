"""Exercise the 78 editor, dry runs and scoped live reads against the packaged FastAPI application."""

import json
import re
from email import policy
from email.parser import BytesParser

import pytest
from playwright.sync_api import expect

from ees import workbooks

from .test_browser import (
    CHROME,
    button,
    inspect,
    manual_session,
    open_76,
    procedure_action,
    publish_definition,
    screenshot,
    space,
    submit_fixture,
)
from .test_browser import app as app
from .test_flow78 import procedure

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def branch(page, service):
    def register(name, path, param, label, outputs):
        spec = dict(
            service_id=service,
            name=name,
            purpose=name,
            method="GET",
            url=path,
            inputs=[{"in": "query", "name": param, "label": label, "type": "string", "required": True}],
            fields=[dict(path=k, label=title, type=kind) for k, title, kind in outputs],
        )
        return submit_fixture(page, "api_save", api=spec)["api"]["id"]

    first = register(
        "설비 상태 조회",
        "/state",
        "eqId",
        "설비 ID",
        [("state", "가동 상태", "string"), ("vibration", "진동값", "number"), ("eqId", "설비 ID", "string")],
    )
    second = register(
        "알람 이력 조회",
        "/alarm",
        "eqId",
        "설비 ID",
        [("code", "알람 코드", "string"), ("level", "심각도", "string"), ("count", "발생 횟수", "integer")],
    )
    third = register(
        "조치 방법 조회",
        "/action",
        "code",
        "알람 코드",
        [("step", "조치 방법", "string"), ("team", "담당반", "string")],
    )
    definition = procedure(first, second)
    nodes = definition["nodes"]
    check, alarm = nodes["lookup"], nodes["collect"]
    check.update(inputs=[])
    check["api_connections"][0].update(
        inputs={"eqId": {"constant": "EQ-0007"}}, outputs=["state", "vibration", "eqId"]
    )
    check["route"]["rules"][0].update(field="state", value="이상")
    alarm.update(
        name="알람 이력 조회",
        local_result=False,
        route={"mode": "next", "connection_id": "history", "next": "action", "empty": "", "fail": ""},
    )
    alarm["api_connections"][0].pop("per")
    alarm["api_connections"][0].update(outputs=["code", "level", "count"])
    alarm["api_connections"][0]["inputs"]["eqId"]["result"]["mode"] = "one"
    nodes["act"]["children"].insert(1, "action")
    ref = dict(job_id="collect", connection_id="history", mode="one", field="code")
    nodes["action"] = dict(
        alarm,
        id="action",
        name="조치 방법 조회",
        deps=["collect"],
        connection_deps=["collect"],
        route={"mode": "end"},
        local_result=True,
        api_connections=[
            dict(
                id="guide",
                operation_id=third,
                version=1,
                inputs={"code": {"result": ref}},
                outputs=["step", "team"],
            )
        ],
    )
    return definition


def edit(page, definition):
    key = publish_definition(page, definition)
    page.reload()
    space(page, "guide")
    procedure_action(page, "저장한 초안")
    page.get_by_label("관리 시스템", exact=True).select_option("EMS")
    page.locator(".aDrafts .jump").filter(has_text=definition["name"]).first.click()
    page.locator(".desk79").wait_for()
    return key


def test_job_scope_in_browser(app, provider):
    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    edit(page, branch(page, service))
    screenshot(page, "flow-branch")
    page.locator('[data-job="2.1"] .job81').click()
    screenshot(page, "flow-job")
    expect(page.locator(".runRoot78")).to_contain_text("앞 작업 대신 넣을 값")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0007")
    page.get_by_label("알람 코드 모의 결과 1행").fill("E104")
    button(page, "이 작업만 시험", ".trial81")
    expect(page.locator(".runRoot78")).to_contain_text("E104")
    screenshot(page, "flow-job-result")
    assert not hits
    button(page, "편집으로 돌아가기", ".trial81")
    button(page, "시험 기록")
    expect(page.locator(".replace83")).to_contain_text("결과 전달 0개")
    expect(page.locator(".replace83")).not_to_contain_text("E104")
    expect(page.locator(".replace83")).not_to_contain_text("EQ-0007")
    screenshot(page, "flow-history")
    button(page, "닫기", ".replace83")
    page.locator('[data-job="2.1"] .job81').click()
    page.locator(".draftWalk83 summary").click()
    button(page, "실제 조회 준비", ".trial81")
    button(page, "시험 시작")
    expect(page.get_by_label("설비 ID *")).to_have_value("")
    screenshot(page, "flow-live")
    assert not hits
    page.get_by_label("설비 ID *").fill("EQ-101")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    expect(page.locator(".livePath78")).to_contain_text("조치 방법 조회 실행 안 함")
    expect(page.locator("body")).to_contain_text("E104")
    screenshot(page, "flow-live-result")
    assert hits == ["/ems/alarm?eqId=EQ-101"]


def test_editor_and_confirmation(app, provider):
    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    edit(page, branch(page, service))
    page.locator(".routeSummary85").click()
    page.get_by_label("조건 1 비교값").fill("주의")
    expect(page.locator(".board79")).to_contain_text("가동 상태 = 주의")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    for width, height in [
        (1161, 845),
        (1160, 900),
        (1120, 820),
        (1024, 768),
        (911, 900),
        (910, 820),
        (820, 900),
        (790, 820),
        (660, 820),
        (621, 820),
        (390, 844),
        (320, 720),
    ]:
        page.set_viewport_size({"width": width, "height": height})
        page.locator(".mapInner79").wait_for()
        screenshot(page, f"flow-{width}")
        assert page.locator(".mapInner79").evaluate("node=>node.scrollWidth <= node.clientWidth+1")
        # The former intermediate toolbar could collapse the title to zero.
        assert page.locator(".toolbar79 h1 button > span").evaluate(
            "node => node.clientWidth > 0 && node.scrollWidth <= node.clientWidth + 1"
        )
        expect(page.locator(".flow81 .left79")).to_have_count(0 if width <= 999 else 1)
        expect(page.locator(".flow81 .inspector79")).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    button(page, "패널 닫기")
    if page.locator(".zoomTask100").count():
        page.get_by_role("button", name=re.compile(r"1\.1 .* 확대$")).click()
        expect(page.locator(".zoomTask100")).to_have_count(0)
    page.locator('[data-job="1.1"] .nodeHeader79').click()
    screenshot(page, "flow-mobile-settings")
    button(page, "패널 닫기")
    page.locator('[data-job="1.1"] .job81').click()
    screenshot(page, "flow-mobile-job")
    page.get_by_label("시험 범위", exact=True).select_option("all")
    page.locator('.trial81 select[aria-label$="모의 응답"]').first.select_option("fail")
    button(page, "전체 절차 시험", ".trial81")
    screenshot(page, "flow-mobile-failure")
    page.locator(".trial81").get_by_label("확인 메모", exact=True).fill("현장 직접 확인")
    button(page, "확인 완료", ".trial81")
    expect(page.locator(".runRoot78")).to_contain_text("호출 실패")
    button(page, "편집으로 돌아가기", ".trial81")
    assert not hits


def start_live(page, server, definition):
    key = publish_definition(page, definition)
    page.goto(server.origin + f"/procedures?id={key}&v=1")
    expect(page.locator(".bookTitle")).to_contain_text(definition["name"])
    manual_session(page)
    button(page, "업무 시작", ".aPrep")


def test_csv_rows_in_browser(app, provider):
    from .test_flow78 import one_job

    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    definition = branch(page, service)
    job = definition["nodes"]["collect"]
    job["inputs"] = [
        dict(
            id="table",
            label="점검표",
            type="list",
            required=True,
            columns=[dict(key="id", label="설비 ID", type="string")],
        )
    ]
    job["api_connections"][0].update(
        per="unique", inputs={"eqId": {"table": {"input": "table", "field": "id", "mode": "each"}}}
    )
    job.update(route={"mode": "end"}, local_result=True)
    start_live(page, server, one_job(definition, "collect", job))
    page.locator(".fileField78 input[type=file]").set_input_files(
        {
            "name": "설비.csv",
            "mimeType": "text/csv",
            "buffer": "설비 ID,상태\nEQ-104,대상\nEQ-104,대상\n,대상\n,대상\nEQ-302,제외".encode(),
        }
    )
    page.get_by_label("행 선별 기준").select_option("1")
    page.get_by_label("4행 설비 ID").fill("EQ-107")
    button(page, "5행 보류")
    screenshot(page, "flow-grid")
    button(page, "3행 사용")
    expect(page.locator(".fileField78")).to_contain_text("3행 선택")
    assert not hits
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    with page.expect_download() as result:
        button(page, "조회 결과 엑셀로 받기")
    assert hits == ["/ems/alarm?eqId=EQ-104", "/ems/alarm?eqId=EQ-107"]
    from zipfile import ZipFile

    with ZipFile(result.value.path()) as xlsx:
        content = xlsx.read("xl/worksheets/sheet1.xml").decode()
        assert "2, 3" in content and "E104" in content and "EQ-107" in content
        lines = xlsx.read("xl/worksheets/sheet2.xml").decode()
        assert "조건 제외" in lines and "수정 후 조회" in lines and "보류" in lines
        assert lines.count("E104") == 3
    screenshot(page, "flow-csv-result")


def test_file_service_in_browser(app, provider):
    from io import BytesIO
    from zipfile import ZipFile

    from .test_browser import field, inspect

    page, server = app
    base, hits = provider
    sid = open_76(page, server, base)
    server.env["EES_WORK_API_SERVICES"] = json.dumps({sid: {"base_url": base, "file_read_paths": ["/analyze"]}})
    server.start()
    page.reload()
    page.locator(".app").wait_for()
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    button(page, "상세 등록", ".direct109")
    button(page, "서비스 경로로 등록", ".reg-bar")
    button(page, "표 붙여넣기")
    field(page, "열 이름과 시험용 행", "code\treport\nE104\t설비 조치")
    field(page, "목록이 담긴 위치", "items")
    button(page, "입력과 결과 설정")
    field(page, "API 이름", "문서 내용 조회")
    field(page, "요청 경로", "/analyze")
    page.get_by_label("요청 방식", exact=True).select_option("FILE")
    button(page, "요청 미리보기")
    expect(page.locator(".reg-result")).to_contain_text("POST")
    screenshot(page, "flow-file-register")
    button(page, "목록에 등록")
    button(page, "등록 목록 보기")
    expect(page.locator(".toolLibrary")).to_contain_text("문서 내용 조회")
    api = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == "문서 내용 조회")
    assert api["inputs"][0]["in"] == "file" and not hits
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field(page, "절차 이름", "접수 문서 확인")
    field(page, "1단계 이름", "파일 점검")
    field(page, "1.1 작업", "문서 확인")
    button(page, "편집기에서 열기")
    button(page, "API 연결", ".inspector79")
    page.locator(".pick-name").filter(has_text="문서 내용 조회").filter(has_text="EMS").click()
    expect(page.locator(".lookup-param")).to_contain_text("원본 파일")
    button(page, "작업에 연결", ".inspector79")
    button(page, "작업 설정", ".inspector79")
    page.locator(".openData85").click()
    expect(page.get_by_label("모든 파일 형식", exact=True)).to_be_checked()
    page.get_by_label("첨부 가능 개수").select_option("3")
    screenshot(page, "flow-connect-file")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("접수 문서 확인")
    # The isolated read uses a new, private trial. No automatic file
    # transfer on selecting, uploading or starting the workflow afterwards.
    page.locator(".apiRun84").first.click()
    button(page, "시험 실행", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("파일 첨부 대기")
    # Encrypt a synthetic sheet with the browser's standard library. The
    # application and the receiving test API never get a decryption key.
    original = workbooks._write([("문서", [["항목"], ["합성 데이터"]])])
    opaque = bytes(
        page.evaluate(
            """async data => {
                const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt'])
                const iv = crypto.getRandomValues(new Uint8Array(12))
                const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, new Uint8Array(data))
                return [...iv, ...new Uint8Array(encrypted)]
            }""",
            list(original),
        )
    )
    picker = page.locator(".unitPanel84 .fileField78 input[type=file]")
    assert not picker.get_attribute("accept")
    picker.set_input_files({"name": "보호문서.xlsx", "mimeType": "application/octet-stream", "buffer": opaque})
    expect(page.locator(".unitPanel84 .fileField78")).to_contain_text("원본 그대로")
    expect(page.locator(".unitPanel84 .fileField78 pre")).to_have_count(0)
    button(page, "회차에 첨부", ".unitPanel84")
    expect(page.locator(".scopeFiles86 .hold84")).to_contain_text("보호문서.xlsx")
    expect(page.locator(".scopeFiles86 .hold84")).to_contain_text("/analyze")
    assert not hits
    screenshot(page, "encrypted-file-confirm")
    button(page, "원본 파일 전송", ".unitPanel84")
    expect(page.locator(".unitPanel84")).to_contain_text("시험 완료")
    ((path, content_type, body),) = hits
    assert path == "/ems/analyze"
    parts = BytesParser(policy=policy.default).parsebytes(f"Content-Type: {content_type}\r\n\r\n".encode() + body)
    (received,) = parts.iter_parts()
    assert received.get_filename() == "보호문서.xlsx" and received.get_payload(decode=True) == opaque
    assert not inspect(page, "graph")["runs"]
    hits.clear()
    button(page, "실행 패널 닫기")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    # Multiple parts share the API's single file field, each with its own bytes and name.
    text = "가나다\r\n2026년 12월".encode("utf-16")
    archive = BytesIO()
    with ZipFile(archive, "w") as bundle:
        bundle.writestr("비고.txt", text)
    blank = page.context.new_page()
    blank.set_content("<p>Synthetic document</p>")
    pdf = blank.pdf()
    blank.close()
    samples = {"비고.txt": text, "문서.pdf": pdf, "자료.zip": archive.getvalue()}
    page.locator(".fileField78 input[type=file]").set_input_files(
        [{"name": key, "mimeType": "application/octet-stream", "buffer": value} for key, value in samples.items()]
    )
    button(page, "회차에 첨부")
    for name in samples:
        page.get_by_label(name + " 받기").wait_for()
    screenshot(page, "flow-attached")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    for name in samples:
        expect(page.locator(".confirmation")).to_contain_text(name)
    assert not hits
    screenshot(page, "flow-send")
    button(page, "원본 파일 전송")
    with page.expect_download() as report:
        button(page, "결과를 텍스트로 받기")
    ((path, content_type, body),) = hits
    assert path == "/ems/analyze"
    message = BytesParser(policy=policy.default).parsebytes(
        f"Content-Type: {content_type}\r\n\r\n".encode() + body
    )
    assert [(item.get_filename(), item.get_payload(decode=True)) for item in message.iter_parts()] == list(
        samples.items()
    )
    assert "설비 상태 확인" in report.value.path().read_text(encoding="utf8")
    expect(page.locator(".c71-result")).not_to_contain_text("[object Object]")
    screenshot(page, "flow-report")


@pytest.mark.parametrize("normal", [False, True])
def test_live_selected_route(app, provider, normal):
    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    definition = branch(page, service)
    if normal:
        definition["nodes"]["lookup"]["api_connections"][0]["inputs"]["eqId"]["constant"] = "EQ-0001"
    start_live(page, server, definition)
    button(page, "연속 조회")
    button(page, "연속 조회 시작")
    expect(page.locator(".livePath78")).to_contain_text("수행 마치기 대기")
    if normal:
        expect(page.locator(".livePath78")).to_contain_text("그 외 결과")
        assert hits == ["/ems/state?eqId=EQ-0001"]
    else:
        expect(page.locator(".livePath78")).to_contain_text("조건 1 일치")
        expect(page.locator(".livePath78")).to_contain_text("조치 방법 조회")
        assert hits == ["/ems/state?eqId=EQ-0007", "/ems/alarm?eqId=EQ-0007", "/ems/action?code=E104"]
    expect(page.locator("body")).to_contain_text("필수 작업을 모두 마쳤습니다.")
    screenshot(page, "flow-full-" + str(normal))


def review_book(extra_rows=""):
    """Two compressed sheets. The cached value of the formula must never be used."""
    from io import BytesIO
    from zipfile import ZIP_DEFLATED, ZipFile

    stream = BytesIO()
    with ZipFile(stream, "w", compression=ZIP_DEFLATED) as z:
        z.writestr(
            "xl/workbook.xml",
            """<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets><sheet name="안내" r:id="rId1"/><sheet name="점검" r:id="rId2"/></sheets></workbook>""",
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            """<Relationships>
        <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>""",
        )
        z.writestr(
            "xl/styles.xml",
            r"""<styleSheet><numFmts>
            <numFmt numFmtId="164" formatCode="[Red]0.00"/>
            <numFmt numFmtId="165" formatCode="0.00\d"/>
            <numFmt numFmtId="166" formatCode="[Blue]yyyy-mm-dd"/>
            <numFmt numFmtId="167" formatCode='0.00 "day"'/>
            </numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/>
            <xf numFmtId="166"/><xf numFmtId="167"/></cellXfs></styleSheet>""",
        )
        z.writestr(
            "xl/worksheets/sheet1.xml",
            f"""<worksheet><sheetData>
            <row r="1"><c r="A1" t="inlineStr"><is><t>설비 ID</t></is></c></row>
            <row r="2"><c r="A2" s="1"><v>42.5</v></c></row>
            <row r="3"><c r="A3" s="2"><v>45.7</v></c></row>
            <row r="4"><c r="A4" s="3"><v>45292</v></c></row>
            <row r="5"><c r="A5" s="4"><v>109</v></c></row>
            {extra_rows}</sheetData></worksheet>""",
        )
        z.writestr("xl/sharedStrings.xml", "<sst><si><t>설비 ID</t></si><si><t>EQ-0007</t></si></sst>")
        z.writestr(
            "xl/worksheets/sheet2.xml",
            """<worksheet><sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>점검 대상</t></is></c></row>
        <row r="2"><c r="B2" t="s"><v>0</v></c></row>
        <row r="3"><c r="B3" t="s"><v>1</v></c></row>
        <row r="4"><c r="B4" t="str"><f>1 + 1</f><v>DO-NOT-SEND</v></c></row>
        </sheetData></worksheet>""",
        )
    return {
        "name": "점검표.xlsx",
        "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "buffer": stream.getvalue(),
    }


def test_original_xlsx_preview_is_bounded_but_uploaded_bytes_are_intact(app):
    from .test_browser import ADMIN, login
    from .test_flow78 import files, one_job

    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    definition = procedure("unused", "unused")
    task = definition["nodes"]["review"]
    task["inputs"] = [dict(files("evidence"), extensions=["xlsx"])]
    start_live(page, server, one_job(definition, "review", task))
    original = review_book(
        '<row r="6"><c r="AY6" t="str"><v>outside-columns</v></c></row>'
        '<row r="21"><c r="A21" t="str"><v>outside-preview</v></c></row>'
        '<row r="502"><c r="A502" t="str"><v>outside-table</v></c></row>'
    )
    page.locator(".fileField78 input[type=file]").set_input_files(original)
    preview = page.locator(".staged78 pre")
    expect(preview).to_contain_text("설비 ID")
    expect(preview).not_to_contain_text("outside-")
    button(page, "회차에 첨부")
    page.get_by_label("점검표.xlsx 받기").wait_for()
    button(page, "입력 저장")
    with page.expect_download() as proof:
        page.get_by_label("점검표.xlsx 받기").click()
    assert proof.value.path().read_bytes() == original["buffer"]


def test_gsop_from_empty_editor(app, provider):
    from .test_browser import field

    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    branch(page, service)
    page.reload()
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field(page, "절차 이름", "설비별 보전 요청")
    field(page, "1단계 이름", "설비 점검")
    field(page, "1.1 작업", "엑셀로 설비 조회")
    page.get_by_label("1.1 작업", exact=True).press("Enter")
    field(page, "1.2 작업", "담당자 점검 기록 확인")
    button(page, "편집기에서 열기")
    expect(page.locator(".mapInner79 .chosen79")).to_contain_text("담당자 점검 기록 확인")
    page.locator('[data-job="1.1"] .nodeHeader79').click()
    button(page, "API 연결", ".inspector79")
    page.locator(".pick-name").filter(has_text="설비 상태 조회").filter(has_text="EMS").click()
    page.get_by_label("설비 ID 입력 방식").select_option("table")
    button(page, "작업에 연결", ".inspector79")
    button(page, "작업 설정", ".inspector79")
    page.locator(".routeSummary85").click()
    page.get_by_label("실행 방식", exact=True).select_option("branch")
    field(page, "조건 1 비교값", "이상")
    expect(page.locator(".board79")).to_contain_text("가동 상태 = 이상")
    screenshot(page, "flow-add-branch")
    page.locator(".nodeHeader79").filter(has_text="담당자 점검").first.click()
    button(page, "입력·결과와 확인용 파일", ".inspector79")
    page.get_by_role("switch", name="확인용 파일 첨부").click()
    field(page, "파일 입력 이름", "점검 기록")
    expect(page.get_by_label("모든 파일 형식", exact=True)).to_have_count(0)
    page.get_by_label("첨부 가능 개수").select_option("1")
    screenshot(page, "flow-evidence")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    page.locator(".toolbar79 .simulate80").click()
    page.locator(".trial81 .fileField78 input").filter(visible=False).first.set_input_files(
        {"name": "목록.csv", "mimeType": "text/csv", "buffer": "설비 ID\nEQ-0007\nEQ-0007\nEQ-0001".encode()}
    )
    button(page, "3행 사용")
    if not page.locator(".moreMocks78[open]").count():
        page.locator(".trial81 .moreMocks78 summary").first.click()
    page.locator('.trial81 .fileField78 input[accept*="log"]').set_input_files(
        {"name": "점검.log", "mimeType": "text/plain", "buffer": b"manual proof"}
    )
    expect(page.locator(".trial81 .trialInputs78")).to_contain_text("점검.log")
    button(page, "전체 절차 시험", ".trial81")
    expect(page.locator(".runRoot78")).to_contain_text("확인 대기")
    button(page, "확인 완료", ".trial81")
    expect(page.locator(".runRoot78")).to_contain_text("모의 호출 2회")
    assert not hits
    button(page, "편집으로 돌아가기", ".trial81")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("설비별 보전 요청")
    assert not hits
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    picker = page.locator(".fileField78 input[type=file]")
    picker.set_input_files(review_book('<row r="502"><c r="A502"><v>1</v></c></row>'))
    expect(page.locator(".fileField78")).to_contain_text("500행")
    picker.set_input_files(review_book())
    expect(page.get_by_label("2행 설비 ID")).to_have_value("42.5")
    expect(page.get_by_label("3행 설비 ID")).to_have_value("45.7")
    expect(page.get_by_label("4행 설비 ID")).to_have_value("2024-01-01")
    expect(page.get_by_label("5행 설비 ID")).to_have_value("109")
    page.get_by_label("시트", exact=True).select_option(label="점검")
    page.get_by_label("열 이름이 있는 행", exact=True).select_option("2")
    expect(page.get_by_label("3행 설비 ID")).to_have_value("EQ-0007")
    expect(page.get_by_label("4행 설비 ID")).to_have_value("")
    expect(page.locator("dialog")).to_contain_text("수식 셀 1개를 비웠습니다")
    page.get_by_label("4행 설비 ID").fill("EQ-0001")
    screenshot(page, "flow-xlsx")
    button(page, "2행 사용")
    button(page, "입력 저장")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-result")).to_contain_text("EQ-0007")
    if page.locator(".aChoices").is_visible():
        button(page, "완료", ".aChoices")
        button(page, "결과 확정")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".fileField78")).to_contain_text("점검 기록")
    page.locator(".fileField78 input[type=file]").set_input_files(
        {"name": "점검.log", "mimeType": "text/plain", "buffer": b"manual proof"}
    )
    button(page, "회차에 첨부")
    page.get_by_label("점검.log 받기").wait_for()
    button(page, "입력 저장")
    screenshot(page, "flow-proof-task")
    with page.expect_download() as proof:
        page.get_by_label("점검.log 받기").click()
    assert proof.value.path().read_bytes() == b"manual proof"
    from .test_browser import end_selected

    end_selected(page, "점검 기록 확인", manual=True)
    assert hits == ["/ems/state?eqId=EQ-0007", "/ems/state?eqId=EQ-0001"]


def test_stage_only_and_failure_path_in_published_reader(app, provider):
    from .test_browser import end_selected, inspect

    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    definition = branch(page, service)
    first = definition["nodes"]["lookup"]["api_connections"][0]
    op = next(a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["id"] == first["operation_id"])
    op.update(url="/unavailable", source_path="/unavailable")
    first["version"] = submit_fixture(page, "api_save", op["revision"], api=op)["api"]["version"]
    key = edit(page, definition)
    page.locator('[data-job="2.1"] .job81').click()
    page.get_by_label("시험 범위", exact=True).select_option("stage")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0007")
    page.get_by_label("알람 코드 모의 결과 1행").fill("E104")
    button(page, "이 단계만 시험", ".trial81")
    expect(page.locator(".runStats78")).to_contain_text("작업 2개 · 모의 호출 2회")
    expect(page.locator(".timeline78")).not_to_contain_text("설비 상태 조회")
    expect(page.locator(".timeline78")).to_contain_text("조치 방법 조회")
    screenshot(page, "flow-stage")
    button(page, "편집으로 돌아가기", ".trial81")
    assert not hits
    path = server.origin + f"/procedures?id={key}&v=1"
    page.goto(path)
    procedure_action(page, "GSOP 읽기")
    exits = page.locator(".reader article").first.locator(".next100")
    expect(exits.filter(has_text="호출 실패")).to_contain_text("2.3 담당자 확인")
    expect(exits.filter(has_text="조건 1")).to_contain_text("2.1 알람 이력 조회")
    screenshot(page, "flow-reader")
    page.goto(path)
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    button(page, "연결된 API 실행")
    path_panel = page.locator(".livePath78")
    expect(path_panel).to_contain_text("호출 실패")
    footer = page.locator(".aFoot")
    expect(footer.locator(".primary")).to_have_text("다음 작업 · 2.3 담당자 확인")
    expect(footer).to_contain_text("‘담당자 확인’에서 계속하세요.")
    expect(footer).not_to_contain_text("불명확")
    path_panel.get_by_role("button", name="현재 · 담당자 확인").click()
    screenshot(page, "flow-http-failure")
    button(page, "업무 절차", ".bar")
    expect(page.locator(".liveStrip")).to_contain_text("실패 후 분기 1건")
    expect(page.locator(".liveJump")).to_contain_text("담당자 확인")
    expect(page.locator(".publishedPaths .chosen79")).to_contain_text("담당자 확인")
    failed = page.locator('.publishedPaths [data-task="lookup"]')
    expect(failed.locator(".mark84.attention84")).to_have_text("조회 실패")
    failed.get_by_role("button", name="API 1개 보기").click()
    expect(failed.locator(".inspect91 .bad91")).to_have_text("실패")
    expect(failed.locator(".jobResult91")).to_contain_text("응답 없음")
    screenshot(page, "published-branch-live")
    manual_session(page, resume=True)
    end_selected(page, "설비 직접 점검", manual=True, required=True)
    assert hits == ["/ems/unavailable?eqId=EQ-0007"]


def test_published_paths_and_direct_edit_on_phone(app, provider):
    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    definition = branch(page, service)
    definition["name"] = definition["nodes"]["root"]["name"] = "외부 설비 이상 점검"
    key = publish_definition(page, definition)
    path = server.origin + f"/procedures?id={key}&v=1"
    page.goto(path)
    board = page.locator(".publishedPaths .quickGraph84")
    expect(board).to_contain_text("조건 1")
    # The graph shows actual wires. An outcome that stops here has its own
    # row in the right panel, and must not create a fake outgoing edge.
    overview = page.locator(".overview94")
    expect(overview.locator(".route94").filter(has_text="그 외 결과")).to_contain_text("여기서 종료")
    expect(board).to_contain_text("결과 없음")
    expect(board).to_contain_text("호출 실패")
    expect(board).not_to_contain_text("EQ-0007")
    expect(board).not_to_contain_text("가동 상태 = 이상")
    expect(board.locator(".play81")).to_have_count(0)
    expect(overview).to_contain_text("설비 ID")
    screenshot(page, "published-branch")
    branch_label = board.locator(".parts100 button").filter(has_text="조건 1").first
    branch_label.click()
    expect(page.locator(".infoTask84")).to_contain_text("2.1 알람 이력 조회")
    expect(page.locator(".context82 .apiRun84,.context82 .play81")).to_have_count(0)
    assert not inspect(page, "graph")["runs"]
    page.keyboard.press("Escape")
    button(page, "작업 상세 보기", ".overview94")
    expect(page.locator(".infoTask84")).to_contain_text("호출 실패 → 2.3 담당자 확인")
    page.keyboard.press("Escape")
    button(page, "API 연결", ".publishedPaths")
    expect(page.locator(".procedureFlow")).to_be_visible()
    button(page, "실행 경로", ".flowToolbar")
    expect(board).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(server.origin + "/procedures")
    expect(page.locator(".library")).to_be_visible()
    expect(page.locator(".book")).to_have_count(0)
    screenshot(page, "procedure-library-390")
    page.locator(".library .jump").filter(has_text=definition["name"]).click()
    expect(board).to_be_visible()
    expect(page.locator(".bar .editProcedure")).to_be_visible()
    screenshot(page, "published-branch-390")
    button(page, "절차 구성 보기")
    page.locator(".procedureDrawer .jobRow").filter(has_text="알람 이력 조회").click()
    expect(board.locator(".chosen79")).to_contain_text("2.1")
    button(page, "편집", ".bar")
    editor = page.locator(".flow81 .board79")
    expect(editor.locator(".chosen79")).to_contain_text("알람 이력 조회")
    expect(editor.locator(".job81").first).to_be_visible()
    editor.locator(".chosen79 .nodeHeader79").click()
    expect(page.get_by_label("작업 이름", exact=True)).to_have_value("알람 이력 조회")
    assert not hits
