"""Register a real OpenAPI multipart service and use its published labels on the workflow canvas."""

import json

import pytest
from playwright.sync_api import expect

from ees import workbooks

from .test_browser import ADMIN, CHROME, button, inspect, login, screenshot, space
from .test_browser import app as app
from .test_browser_flow_files114 import _report_api
from .test_browser_reference114 import DATE, ID, XLSX, _file
from .test_file_probe109 import parts
from .test_file_probe109 import receiver as receiver

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")

NAME = "점검표 종합 분석"


def inspection_document(receiver):
    body = {
        "file": dict(type="string", title="점검표", format="binary", contentMediaType=XLSX),
        "equipmentId": dict(type="string", title="설비 ID"),
        "plantCode": dict(type="string", title="공장 코드"),
        "lineCode": dict(type="string", title="생산 라인"),
        "inspectionDate": dict(type="string", title="점검일"),
        "shift": dict(type="string", title="근무조"),
    }
    result = {
        "result": {"$ref": "#/components/schemas/Report"},
        "issueCount": dict(type="integer", title="이상 건수"),
        "inspectedCount": dict(type="integer", title="점검 항목 수"),
        "normalCount": dict(type="integer", title="정상 건수"),
        "warningCount": dict(type="integer", title="주의 건수"),
        "criticalCount": dict(type="integer", title="위험 건수"),
        "maxTemperature": dict(type="number", title="최고 온도"),
        "maxVibration": dict(type="number", title="최대 진동"),
        "minPressure": dict(type="number", title="최저 압력"),
        "maxCurrent": dict(type="number", title="최대 전류"),
        "avgSpeed": dict(type="number", title="평균 운전 속도"),
        "needsReview": dict(type="boolean", title="재점검 필요"),
        "hasMissingData": dict(type="boolean", title="누락 데이터 여부"),
        "analysisStatus": dict(type="string", title="분석 상태"),
        "validationStatus": dict(type="string", title="검증 상태"),
        "reportStatus": dict(type="string", title="보고서 생성 상태"),
        "archiveStatus": dict(type="string", title="보관 상태"),
    }
    required = ["file", "equipmentId", "plantCode", "inspectionDate"]
    schema = json.loads(_report_api(receiver, body, result, required=required, mime=XLSX))
    schema["components"]["schemas"]["Report"]["title"] = "분석표"
    post = next(iter(schema["paths"].values()))["post"]
    post["summary"] = NAME
    response = post["responses"]["200"]["content"]["application/json"]["schema"]
    response["required"] = ["result", "issueCount", "inspectedCount", "normalCount", "analysisStatus"]
    content = post["requestBody"]["content"]
    content["multipart/form-data"] = content.pop("application/json")
    return json.dumps(schema, ensure_ascii=False)


def test_edit_visibility_trial_registration_and_workflow(app, receiver):
    page, server = app
    page.set_default_timeout(12000)
    login(page, ADMIN, server.password)
    page.set_viewport_size({"width": 1366, "height": 768})
    space(page, "tools")
    button(page, "OpenAPI 불러오기")
    page.get_by_label("OpenAPI 3.x · JSON / YAML").fill(inspection_document(receiver))
    button(page, "도구에 적용")
    expect(page.get_by_label("HTTP 전체 주소", exact=True)).to_have_value(receiver.url)
    button(page, "인증 및 헤더")
    button(page, "서비스 토큰 등록", ".authBlock109")
    page.get_by_label("서비스 토큰", exact=True).fill(receiver.token)
    page.get_by_role("radio", name="조회 전용", exact=True).check()
    button(page, "연결", ".authDialog109")
    expect(page.locator(".authBlock109")).to_contain_text("연결됨")
    page.locator(".settings115 .sheetHead button").last.click()

    def row(key):
        return page.locator(f'.u3-item[data-key="{key}"]')

    def fill(control, value):
        control.fill(value)
        control.blur()

    expect(page.locator('[data-side="rows"] .u3-item')).to_have_count(6)
    expect(page.locator('[data-side="outputs"] .u3-item')).to_have_count(17)
    expect(row("file").locator("[data-rename]")).to_have_value("점검표")
    expect(row("equipmentId").locator("[data-rename]")).to_have_value("설비 ID")
    row("plantCode").locator(".u5-use select").select_option("fixed")
    fill(row("plantCode").locator(".u3-value input"), "P01")
    expect(row("shift").locator(".u5-use select")).to_have_value("omit")
    expect(row("lineCode").locator(".u5-use select")).to_have_value("omit")
    fill(row("equipmentId").locator(".u3-value input"), ID)
    fill(row("inspectionDate").locator(".u3-value input"), DATE)
    row("issueCount").get_by_role("switch").click()
    expect(row("inspectedCount").get_by_role("switch")).to_have_attribute("aria-checked", "false")

    sample = workbooks._write([("설비", [["설비", "점검일"], [ID, DATE]])])
    report = _file("analysis.xlsx", workbooks._write([("분석", [["점검 항목", "이상"], ["5", "2"]])]))
    receiver.response_body = json.dumps(
        dict(
            result=report,
            issueCount=2,
            inspectedCount=5,
            normalCount=3,
            warningCount=1,
            criticalCount=1,
            maxTemperature=86,
            maxVibration=5.8,
            minPressure=0.6,
            maxCurrent=11,
            avgSpeed=1480,
            needsReview=True,
            hasMissingData=False,
            analysisStatus="완료",
            validationStatus="완료",
            reportStatus="완료",
            archiveStatus="완료",
        )
    ).encode()
    page.get_by_label("시험 파일 선택 1", exact=True).set_input_files(
        dict(name="점검표.xlsx", mimeType=XLSX, buffer=sample)
    )
    assert not receiver.hits
    page.locator("[data-run]").click()
    expect(row("result")).to_contain_text("analysis.xlsx")
    expect(row("inspectedCount").locator(".u3-result")).to_have_text("5")
    (hit,) = receiver.hits
    assert hit[1]
    sent = parts(*hit[-2:])
    assert set(sent) == {"file", "equipmentId", "plantCode", "inspectionDate"}
    assert sent["file"].get_payload(decode=True) == sample
    assert sent["equipmentId"].get_payload(decode=True) == ID.encode()
    assert sent["plantCode"].get_payload(decode=True) == b"P01"
    assert sent["inspectionDate"].get_payload(decode=True) == DATE.encode()
    screenshot(page, "115-6-registration")

    def verify_labels(panel, edited=True):
        for visible in (
            "점검표",
            "설비 번호" if edited else "설비 ID",
            "점검일",
            "점검 분석표" if edited else "분석표",
            "이상 건수",
        ):
            expect(panel).to_contain_text(visible)
        for hidden in (
            "공장 코드",
            "P01",
            "생산 라인",
            "근무조",
            "점검 항목 수",
            "최고 온도",
            "equipmentId",
            "issueCount",
        ):
            expect(panel).not_to_contain_text(hidden)

    page.locator("[data-work-preview]").click()
    verify_labels(page.locator(".w4pv"), edited=False)
    screenshot(page, "115-6-preview")
    page.keyboard.press("Escape")
    page.locator("[data-save]").click()
    page.locator("[data-confirm-save]").click()
    expect(page.locator(".saved108")).to_contain_text(NAME)
    button(page, "도구 보기")
    expect(row("equipmentId").locator("[data-rename]")).to_have_value("설비 ID")
    expect(row("plantCode").locator(".u3-value input")).to_have_value("P01")
    expect(page.locator("[data-save]")).to_be_disabled()
    assert page.locator('[data-side="rows"] .u3-item').evaluate_all(
        "(items) => items.map(item => item.dataset.key)"
    ) == ["file", "equipmentId", "plantCode", "lineCode", "inspectionDate", "shift"]
    screenshot(page, "115-6-edit")
    fill(row("equipmentId").locator("[data-rename]"), "설비 번호")
    row("maxTemperature").get_by_role("switch").click()
    page.locator("[data-save]").click()
    expect(page.locator(".review115")).to_contain_text("최고 온도 산출물")
    expect(page.locator(".review115")).to_contain_text("다시 시험할 필요가 없습니다")
    screenshot(page, "115-6-changes")
    button(page, "취소", ".review115")
    row("maxTemperature").get_by_role("switch").click()
    fill(row("result").locator("[data-rename]"), "점검 분석표")
    page.locator("[data-save]").click()
    expect(page.locator(".review115")).to_contain_text("설비 번호")
    screenshot(page, "115-6-save")
    page.locator("[data-confirm-save]").click()
    expect(page.locator(".saved108")).to_contain_text(NAME)
    (saved,) = [
        api
        for api in inspect(page, "catalog")["api_catalog"]["apis"]
        if api["name"] == NAME and api["version"] == 2
    ]
    assert {i["label"] for i in saved["inputs"]} == {"점검표", "설비 번호", "점검일"}
    assert [f["label"] for f in saved["fields"] if not f.get("workflow_hidden")] == ["이상 건수"]
    assert [f["label"] for f in saved["file_outputs"]] == ["점검 분석표"]
    assert all(x not in str(saved) for x in (ID, DATE, "점검표.xlsx", report["contentBase64"]))
    assert len(receiver.hits) == 1

    space(page, "guide")
    button(page, "절차 등록")
    page.locator(".start114").get_by_label("절차 이름", exact=True).fill("점검표 등록 검증")
    button(page, "첫 작업 추가")
    button(page, "API 연결", ".task114")
    choice = page.locator("dialog.pop114 .choice114").filter(has_text=NAME)
    expect(choice).to_contain_text("요청 3 · 산출물 2")
    choice.click()
    card = page.locator(".task114")
    expect(card.locator(".input114")).to_have_count(3)
    expect(card.locator("[data-output]")).to_have_count(2)
    verify_labels(card)
    screenshot(page, "115-6-workflow")
    button(page, "전체 그래프")
    verify_labels(page.locator(".dataFace114"))
    screenshot(page, "115-6-graph")
    assert len(receiver.hits) == 1
