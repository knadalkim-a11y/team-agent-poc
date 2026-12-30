"""Exercise both workflow XLSX pickers against the packaged app and real file endpoint."""

import filecmp

import pytest
from playwright.sync_api import expect

from .legacy_workbooks import upgrade_legacy_browser
from .test_browser import ADMIN, CHROME, button, login, screenshot
from .test_browser import app as app
from .test_browser_flow import start_live
from .test_flow78 import files, one_job, procedure
from .test_flow100 import xlsx_boundary_books as xlsx_boundary_books

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_workflow_evidence_xlsx_at_limit_round_trips_unchanged(app, xlsx_boundary_books):
    page, server = app
    original, oversized = xlsx_boundary_books
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    definition = procedure("unused", "unused")
    task = definition["nodes"]["review"]
    task["inputs"] = [dict(files("evidence"), extensions=["xlsx"])]
    start_live(page, server, one_job(definition, "review", task))
    field = page.locator(".fileField78")
    picker = field.locator("input[type=file]")
    expect(field).to_contain_text("XLSX 30 MB")
    picker.set_input_files(oversized)
    expect(field.get_by_role("alert")).to_contain_text("30 MB")
    expect(field.get_by_role("button", name="회차에 첨부")).to_have_count(0)

    picker.set_input_files(original)
    summary = field.locator(".staged78 summary")
    expect(summary).to_contain_text("30.0 MB", timeout=15000)
    summary.click()
    expect(field.get_by_text("미리보기를 생략")).to_be_visible()
    expect(field.get_by_role("alert")).to_have_count(0)
    with page.expect_response(server.origin + "/api/files", timeout=30000) as upload:
        button(page, "회차에 첨부")
    assert upload.value.ok
    download = field.get_by_label("점검표.xlsx 받기")
    download.wait_for()
    button(page, "입력 저장")
    with page.expect_download(timeout=30000) as proof:
        download.click()
    assert filecmp.cmp(proof.value.path(), original, shallow=False)


def test_checklist_accepts_30_mib_and_rejects_one_more_byte(app, xlsx_boundary_books):
    page, server = app
    original, oversized = xlsx_boundary_books

    upgrade_legacy_browser(page, server)
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 점검표 검토").click()
    button(page, "전체 실행", ".bar")
    panel = page.locator(".whole89")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0030")
    picker = panel.locator(".fileSelector99")
    expect(panel.locator(".drop99")).to_contain_text("XLSX 30 MB")
    expect(panel.locator(".drop99")).to_contain_text("CSV 3 MB")
    picker.set_input_files(oversized)
    expect(panel.get_by_role("alert")).to_contain_text("30 MB")
    expect(panel.locator(".pickedFile99")).to_have_count(0)
    expect(panel.get_by_role("button", name="실제 수행", exact=True)).to_be_disabled()
    screenshot(page, "checklist-xlsx-over-limit")

    picker.set_input_files(original)
    expect(panel.locator(".pickedFile99")).to_contain_text("30.0 MB", timeout=15000)
    expect(panel.get_by_role("alert")).to_have_count(0)
    button(page, "실제 수행", ".whole89")
    expect(panel).to_contain_text("실행 기록에 저장", timeout=30000)
    expect(panel).to_contain_text("점검 2건 · 이상 1건")
    expect(panel.locator(".download99")).to_have_count(2)
