"""Exercise workflow editing, GSOP, trial evidence and tools on the standalone #63 HTML.

Run python -B verify_work.py --help for suite names. Chromium runs offline.
The optional --capture path receives only screenshots of synthetic examples.
"""

import argparse
from collections import Counter
import json
from pathlib import Path

import verify_offline as h
from verify_offline import (
    btn, choose, click, expect_hash, finish, go, load, loc, ok, press, route, snap, txt,
)


def section(space):
    assert loc("[data-space][aria-current]").get_attribute("data-space") == space


def by(label):
    return h.page.get_by_label(label, exact=True)


def open_tool():
    choose("도구 등록")
    loc(".v-toolDraft").wait_for()
    assert "설비 온도 조회" in txt(".v-toolSketch")


def registration():
    for width, height in [(1440, 900), (390, 844)]:
        load(width, height, start="tools/alarm/uses/shift/alert")
        open_tool()
        assert loc(".v-toolDraft .v-draftNode").is_visible()
        if width == 1440:
            snap("07-register-tool")
        by("API 식별자").fill("alarm")
        assert "이미 등록" in txt(".v-toolPage .v-error") and btn("초안 보관").is_disabled()
        by("API 식별자").fill("readTemperature")
        click(".v-toolPage .v-subtabs button:has-text('결과')")
        by("예시 값").fill("폭염")
        assert "숫자" in txt(".v-toolPage .v-error")
        by("예시 값").fill("25")
        choose("결과 추가")
        assert btn("초안 보관").is_disabled()
        by("표시명").last.fill("상태")
        by("필드명").last.fill("state")
        by("예시 값").last.fill("정상")
        click(".v-toolPage .v-subtabs button:has-text('테스트')")
        choose("모의 테스트")
        assert "정상" in txt(".v-testForm pre")
        choose("절차에 배치")
        expect_hash("compose/draft/attach")
        assert "설비 온도 조회" in txt(".v-taskOp")
        assert "현재 온도" in txt(".v-wireGroup") and "state" in txt(".v-wireGroup")
        choose("초안 보관")
        assert btn("보관됨").is_disabled()
        choose("모의 수행")
        expect_hash("play/draft/preview")
        if width > 720:
            click(".v-stepLink:has-text('설비 온도 조회')")
        else:
            by("수행할 작업 선택").select_option("job2")
        choose("모의 조회")
        assert "정상" in txt(".v-response") and "25" in txt(".v-response")
        choose("결과 확정")
        assert "1.1" in txt(".v-taskHead")
        ok(str(width) + " · multi-field tool, validation, sample, trial integration")
        finish()


def editor():
    load(start="procedures/shift")
    choose("절차 등록")
    expect_hash("compose/draft")
    assert "단계 · 작업 1개" in txt(".v-road")
    by("절차 이름").fill("품질 인계")
    choose("장애대응")
    choose("첫 작업 편집")
    assert "담당자 판정" not in txt(".v-paper")
    choose("단계 추가")
    by("단계 이름").fill("조치 확인")
    click(".v-childList button:first-of-type")
    assert btn("모의 수행").is_disabled() and "완료 기준" in txt(".v-checkBar")
    by("작업 이름").fill("점검표 작성")
    by("완료 기준").fill("점검표를 남겼습니다.")
    click(".v-insert button:has-text('작업 추가')")
    choose("API 조회")
    by("도구 검색").fill("설비알람조회")
    click(".v-foundList button:has-text('설비 알람 조회'):first-child")
    assert "설비 알람 조회" in txt(".v-taskOp") and "연결 검증 완료" in txt(".v-checkBar")
    choose("작업 위로 이동")
    assert "2.1" in txt(".v-editSection")
    choose("실행 취소")
    assert "2.2" in txt(".v-editSection")
    choose("작업 삭제")
    choose("삭제")
    assert "설비 알람 조회" not in txt(".v-road")
    choose("실행 취소")
    assert "설비 알람 조회" in txt(".v-road")
    choose("초안 보관")
    choose("돌아가기")
    expect_hash("procedures/shift")
    assert "품질 인계" in txt(".kPending")
    choose("등록 초안 열기")
    assert "품질 인계" in txt(".v-playHead")
    ok("Manual-first registration, stage creation, validation, search, undo, resume")
    go("compose/shift/events")
    click(".v-wireJump")
    field = by("알람 ID 원본 필드")
    assert field.input_value() == "alert/alarmId"
    field.select_option("eq/equipmentId")
    assert "서로 다른" in txt(".v-wireMsg") and btn("초안 보관").is_disabled()
    snap("08-meaning")
    field.select_option("alert/alarmCode")
    assert btn("모의 수행").is_disabled()
    field.select_option("run/state")
    assert "의미가 등록" in txt(".v-wire") and btn("모의 수행").is_disabled()
    click(".v-wire input[type=checkbox]")
    assert btn("모의 수행").is_enabled()
    field.select_option("alert/alarmId")
    click(".v-stepLink:has-text('발생 알람 조회')")
    choose("작업 아래로 이동")
    assert "2.3" in txt(".v-editSection") and btn("초안 보관").is_enabled()
    click("details.v-expand summary")
    loc("details.v-expand label").filter(has_text="알람 이력 조회").locator("input").check()
    assert "순환" in txt(".v-checkBar") and btn("모의 수행").is_disabled()
    choose("실행 취소")
    choose("작업 삭제")
    choose("삭제")
    assert btn("모의 수행").is_disabled()
    choose("실행 취소")
    assert btn("모의 수행").is_enabled()
    ok("Wrong-domain strings, unknown meaning, explicit review, reverse order, cycle, deletion")
    finish()


def intent():
    load(start="compose/draft")
    by("추가 목적 장애대응").check()
    choose("첫 작업 편집")
    by("작업 이름").fill("지그 점검 이력 대조")
    by("작업 행위").select_option("assess")
    by("완료 기준").fill("점검 이력과 지그 번호를 대조합니다.")
    choose("대상 추가")
    by("작업 대상 1").select_option("jig")
    by("작업 역할 1").fill("점검 대상")
    choose("API 조회")
    by("도구 검색").fill("설비알람조회")
    click(".v-foundList button:has-text('설비 알람 조회'):first-child")
    for api in (True, False):
        if not api:
            choose("직접 수행")
        expected = "설비 알람 조회 API" if api else "담당자 직접 수행"
        assert expected in txt(".ve-preview") and "지그 · 점검 대상" in txt(".ve-preview")
        assert by("작업 행위").input_value() == "assess"
        assert by("작업 이름").input_value() == "지그 점검 이력 대조"
        assert by("완료 기준").input_value() == "점검 이력과 지그 번호를 대조합니다."
    ok("Manual to API to manual keeps authored work, action, role, target and criterion")
    go("play/work006/current")
    assert set(by("수행 목적").locator("option").all_text_contents()) == {"운영", "셋업", "장애대응"}
    by("수행 목적").select_option("incident")
    click(".v-stepLink:has-text('지그 교체 및 이력 등록')")
    assert "선행 작업" in txt(".v-notice") and not btn("판정 기록").count()
    assert "0 / 2 확정" in txt(".t63-evidence")
    choose("먼저 할 작업")
    assert "지그 선택" in txt(".v-taskHead")
    choose("모의 조회")
    assert "장애대응" in txt(".v-playHead") and not by("수행 목적").count()
    ok("A shared jig procedure chooses its purpose per run and blocks premature judgment")
    finish()


def guide():
    load(start="atlas/ems1/work006")
    assert "지그 교체" in txt(".standard63 b") and "JIG-021" in txt(".purpose63")
    assert set(loc(".allgoals63 [data-goal]").all_text_contents()) == {"셋업", "운영", "장애대응"}
    click(".standard63 button")
    expect_hash("atlas/ems1/work014")
    assert "JIG-042" in txt(".purpose63") and "지그 교체" in txt(".standard63 b")
    go("procedures/work006/review")
    assert all(purpose in txt(".bMeta") for purpose in ["운영", "셋업", "장애대응"])
    assert "담당자" in txt(".bOpTop") and "교체 대상" in txt(".bMeaning")
    prereqs = loc(".bRules .bCompletion").first.locator(".bPassage")
    assert {"compare", "past"} == set(prereqs.evaluate_all("links => links.map(n => n.dataset.peer)"))
    click(".bPanelFoot button:has-text('GSOP 읽기')")
    expect_hash("procedures/work006/review/read")
    current = ".bInstruction[data-passage=review]"
    assert "담당자" in txt(current + " .bMeaning") and "지그" in txt(current + " .bMeaning")
    click(current + " [data-peer=compare]")
    expect_hash("procedures/work006/compare/read")
    current = ".bInstruction[data-passage=compare]"
    assert "API" in txt(current + " .bMeaning") and "입력 출처" in txt(current)
    click(current + " details summary")
    assert "입력" in txt(current + " .bDocTrace") and "보관" in txt(current + " .bDocTrace")
    click(".bInstruction[data-passage=finish] .bNext")
    expect_hash("home/work006/work006-work007")
    assert "회수 지그 점검 필요" in txt(".a-proof")
    ok("Guide and GSOP preserve work, role, prerequisites, input source, retained result and handoff")
    finish()


def rehearsal():
    load(start="play/shift/practice")
    assert "AL-2048" in txt(".v-arguments del") and "AL-2056" in txt(".v-arguments b")
    snap("06-practice")
    choose("바뀐 값으로 재조회")
    assert "07:47" in txt(".v-response")
    click(".v-earlier summary")
    assert "07:42" in txt(".v-earlier") and "AL-2048" in txt(".v-earlier")
    choose("결과 확정")
    assert "3.1" in txt(".v-taskHead")
    choose("실패 예시")
    assert "초과" in txt(".v-response") and btn("결과 확정").count() == 0
    choose("다시 조회")
    choose("결과 확정")
    assert "3.2" in txt(".v-taskHead")
    choose("판정 기록")
    assert "선택" in txt(".v-error")
    choose("조치 필요")
    choose("판정 기록")
    assert "한 줄" in txt(".v-error")
    by("확인 내용").fill("정비팀에 확인")
    choose("판정 기록")
    choose("기록 목록")
    expect_hash("ledger")
    click(".v-ledgerGrid:has-text('T017')")
    expect_hash("play/shift/practice")
    assert "정비팀에 확인" in txt(".v-response")
    choose("결과 확정")
    for n in range(4):
        if n == 0:
            assert "긴급 대응 필요" in txt(".v-gate")
            choose("조건 충족")
            choose("이상 없음")
            by("확인 내용").fill("인계 확인")
            choose("판정 기록")
            assert "이유" in txt(".v-error") and by("인계 사유").is_visible()
            choose("조치 필요")
            assert not by("인계 사유").count()
            assert loc(".v-playGroup textarea").input_value() == "인계 확인"
        else:
            choose("이상 없음")
            by("확인 내용").fill("인계 확인")
        choose("판정 기록")
        assert n != 0 or not loc(".t63-inbox").count()
        choose("결과 확정")
        if n == 0:
            choose("인계 가능 1건")
            assert "CASE-T017" in txt(".t63-dialog") and "긴급 대응 필요" in txt(".t63-state")
            click(".t63-dialog details summary")
            assert "알람 이력 조회" in txt(".t63-dialog details")
            assert not loc(".t63-receipt").count()
            choose("인계 요청")
            assert "접수 대기" in txt(".t63-state") and "T017-H01" in txt(".t63-receipt")
            choose("모의 접수")
            assert "접수 완료" in txt(".t63-state") and "T017-H01-R" in txt(".t63-receipt")
            assert not btn("인계 요청").count() and not btn("모의 접수").count()
            snap("10-handoff")
            choose("인계 창 닫기")
            ok("Evidence, conflicting judgment validation, separate request and receipt in one case")
    choose("수행 마치기")
    assert "모의 수행을 마쳤습니다" in txt(".v-notice")
    choose("새 회차 시작")
    assert "T018" in txt(".v-playHead")
    choose("기록 목록")
    assert "접수 완료" in txt(".v-trialReceipts") and "T017-H01-R" in txt(".v-trialReceipts")
    click(".v-trialReceipts > details > summary")
    assert "CASE-T017" in txt(".v-trialReceiptInfo")
    assert "긴급 대응 필요" in txt(".v-trialReceiptInfo")
    go("home/shift/shift-incident")
    assert "T017-H01" in txt(".receipt63") and "접수 완료" in txt(".receipt63")
    assert "INC-07" in txt(".a-proof")
    click(".receipt63")
    expect_hash("ledger")
    click(".v-ledgerGrid:has-text('T017')")
    assert "모의 수행을 마쳤습니다" in txt(".v-notice")
    ok("Prior attempt retained, failed response, validation, resume, finish and archive")
    go("play/shift/current")
    click(".v-stepLink:has-text('발생 알람 조회')")
    assert "선행 작업" in txt(".v-notice") and btn("모의 조회").count() == 0
    choose("먼저 할 작업")
    choose("이상 없음")
    by("확인 내용").fill("인계 사항 확인")
    choose("판정 기록")
    choose("결과 확정")
    choose("모의 조회")
    choose("결과 확정")
    assert "한 대" in txt(".v-error")
    loc(".v-selectResult input").nth(1).check()
    choose("결과 확정")
    assert "P-140" in txt(".v-arguments") and "2행" in txt(".v-arguments")
    choose("모의 조회")
    choose("결과 확정")
    click(".v-stepLink:has-text('점검 설비 조회')")
    choose("이 목록에서 선택 변경")
    loc(".v-selectResult input").nth(2).check()
    choose("결과 확정")
    # The second and third rows have different equipment IDs, but the
    # published criteria lookup depends on the model only. The exact
    # receipt for that original criteria call must not be overwritten.
    assert "설비 상태 조회" in txt(".v-taskHead") and "EQP-1051" in txt(".v-arguments")
    click(".v-stepLink:has-text('점검 기준 조회')")
    assert "P-140" in txt(".v-arguments") and "재검토" not in txt(".v-taskHead")
    ok("The same model on a different unit retains the confirmed model-only criteria")
    finish()


def review():
    load(start="play/shift/practice")
    choose("바뀐 값으로 재조회")
    choose("결과 확정")
    choose("설비 선택 비교")
    assert "재검토 0건" in txt(".rv-count")
    options = loc(".rv-options label")
    options.nth(1).click()
    assert "재검토 4건" in txt(".rv-count")
    options.nth(3).click()
    assert "재검토 3건" in txt(".rv-count")
    assert "점검 기준 조회" in txt(".rv-diff [data-keep=true]")
    snap("09-compare")
    choose("취소")
    choose("설비 선택 비교")
    assert "재검토 0건" in txt(".rv-count")
    options.nth(3).click()
    choose("이 설비로 확정")
    click(".v-stepLink:has-text('점검 기준 조회')")
    assert "기존 결과를 유지" in txt(".rv-notice")
    assert "1차 · 설비 모델 · 1행" in txt(".v-arguments .v-sourceLink")
    click(".v-arguments .v-sourceLink")
    original = ".v-earlier [data-linked=true]"
    loc(original).wait_for()
    assert "EQP-1042" in txt(original)
    go("procedures/shift/base")
    assert "같은 설비 모델" in txt(".ct-step") and "확정 유지" in txt(".ct-step")
    ok("Equipment comparison, cancellation, selective review and the retained input receipt")
    finish()


def evidence():
    load(start="history/R041/events/1")
    section("records")
    assert "AL-2048" in txt(".v-transit") and "AL-2056" in txt(".v-changed")
    snap("04-receipt")
    click(".v-changed button")
    expect_hash("history/R041/alert/2")
    assert "W310" in txt(".v-results")
    click(".v-switch button:has-text('R040')")
    expect_hash("history/R040/action/1")
    assert "W212" in txt(".v-transit") and "담당자 입력" in txt(".v-transit")
    click(".v-switch button:has-text('R041')")
    expect_hash("history/R041/action/1")
    assert "W310" in txt(".v-transit") and "2차" in txt(".v-transit")
    ok("Definition, original receiver, newer response and an older revision")
    go("tools/alarm/impact/shift/alert")
    assert "alarmCode" in txt(".v-fieldTitle")
    assert loc(".v-impactRow").count() == 1 and "감시" in txt(".v-review")
    snap("05-impact")
    choose("알람 ID")
    assert loc(".v-impactRow").count() == 2 and "AL-2048" in txt(".v-receipts button")
    click(".v-receipts button")
    expect_hash("history/R041/events/1")
    choose("돌아가기")
    expect_hash("tools/alarm/impact/shift/alert")
    assert "alarmId" in txt(".v-fieldTitle")
    ok("Field-level impact, review clues, input receipts and navigation memory")
    go("procedures/shift/alert")
    choose("연결 근거")
    assert "완료" in txt("dialog") or "확정" in txt("dialog")
    loc("dialog .v-subtabs button").nth(1).click()
    assert "2차" in txt("dialog") and "W310" in txt("dialog")
    loc("dialog .v-subtabs button").nth(2).click()
    assert "경보 유형" in txt("dialog")
    choose("지식 모델")
    assert route().startswith("#model/shift/alert")
    ok("Guide to connection explanation, semantic scope and knowledge inspector")
    finish()


def search():
    load(start="procedures/regular/maint39")
    section("procedures")
    query = loc(".bIndex input[placeholder='절차, 작업, API 검색']")
    for term in ["냉각장치", "냉각 장치"]:
        query.fill(term)
        assert loc(".bBook[data-book=work009]").count() == 1, term
    query.fill("교대전설비점검")
    query.press("Enter")
    assert "교대 전 설비 점검" in txt(".bTitle")
    query.fill("설비알람조회")
    click(".bBook[data-book=shift]")
    expect_hash("procedures/shift/alert")
    assert "2.2 발생 알람 조회" in " ".join(txt(".bOpTop h3").split())
    go("tools/equipment/uses/shift/eq")
    query = loc(".xTaskLookup input")
    for term in ["설비알람조회", "설비 알람 조회", "/v1/alarms/active"]:
        query.fill(term)
        assert loc(".xTaskRow[data-api=alarm]").count() == 1, term
    query.press("Enter")
    assert "설비 알람 조회" in txt(".xTaskTop h2")
    go("ledger")
    query = loc("input[placeholder='절차, 설비, 회차, 실행값 검색']")
    for term in ["AL-2048", "AL-2056", "EQP-1042", "P-120"]:
        query.fill(term)
        assert "R041" in txt(".v-ledgerRows"), term
        assert "R040" not in txt(".v-ledgerRows"), term
    query.fill("W212")
    assert "R040" in txt(".v-ledgerRows") and "R041" not in txt(".v-ledgerRows")
    ok("Spaced and compact names, API paths, equipment, alarm IDs and receipt-specific values")
    finish()


def continuity():
    load(start="procedures/shift/events")
    assert "T017" in txt(".ct-run") and "2.3" in txt(".ct-next")
    assert "AL-2048" in txt(".ct-step") and "AL-2056" in txt(".ct-step")
    snap("02-guide")
    click(".ct-step")
    expect_hash("play/shift/practice")
    assert "2.3" in txt(".v-taskHead")
    choose("현재 작업 GSOP 읽기")
    expect_hash("procedures/shift/events/read")
    click(".bInstruction[data-passage=events] .ct-step")
    expect_hash("play/shift/practice")
    assert "2.3" in txt(".v-taskHead") and "T017" in txt(".v-playHead")
    choose("바뀐 값으로 재조회")
    choose("결과 확정")
    go("procedures/shift/events")
    assert "3.1" in txt(".ct-next") and "확정" in txt(".ct-step")
    click(".ct-next")
    expect_hash("play/shift/practice")
    assert "3.1" in txt(".v-taskHead")
    go("procedures/shift/alert")
    assert "R041" in txt(".ct-calls")
    loc(".ct-calls button").last.click()
    expect_hash("history/R041/alert/2")
    assert "W310" in txt(".v-results")
    click(".ct-source")
    expect_hash("procedures/shift/alert/read")
    ok("GSOP preserves the chosen trial, review basis, next step and linked run attempt")
    finish()


def offline():
    load(start="download")
    assert "63번" in txt(".jOffline")
    with h.page.expect_download() as d:
        choose("HTML 내려받기")
    assert d.value.suggested_filename == "ees-workflow-63.html"
    original = h.html
    standalone = d.value.path().read_text()
    assert "dependency-licenses" in standalone and "data-product-css=" not in standalone
    finish()
    h.html = standalone
    try:
        load(start="tools/alarm/uses/shift/alert")
        assert "설비 알람 조회" in txt(".xTaskTop")
        click(".xFocusJob")
        expect_hash("procedures/shift/alert")
        choose("GSOP 읽기")
        expect_hash("procedures/shift/alert/read")
        go("play/shift/practice")
        assert "AL-2056" in txt(".v-arguments b")
        ok("Standalone download reopens with offline tool, GSOP and rehearsal")
        finish()
    finally:
        h.html = original


EXTRA_SHELL = """() => {
  const issues = []
  if (document.documentElement.scrollWidth > innerWidth + 2) issues.push(['document scroll'])
  const fits = `
    .uToolTabs, .uOverview, .uTestActions, .bar, .xFocusJob, .ct-run, .ct-step,
    .v-checkBar, .v-act, .v-playHead, .v-playLayout, .v-toolPage, .v-toolSketch,
    .v-editTool, .v-page, .v-case, .v-chron, .v-compactPicker, .v-arguments, .v-taskHead,
    .v-draftGrid, .v-ledgerRows, .v-recordWork, .v-playGroup, .v-liveBody, .v-ledgerGrid,
    .v-callBody, .v-impact, .v-impactRow, .v-paper, .v-scroll, .v-toolPicker .dialogContent,
    .v-values, .v-live, .v-review, .v-transit, .v-bound, .v-fieldTitle, .v-linkRow, .v-stamp,
    .v-explanation, .v-portBox, .v-split, .v-stepLink, .v-selectResult, .v-formCols, .v-fields,
    .v-compactPicker button, .bTitle, .bActions, .bPanelFoot, .v-kicker, .kPending
  `
  for (const el of document.querySelectorAll(fits)) {
    if (!el.checkVisibility({visibilityProperty:true}) || !el.clientWidth) continue
    // A field wire terminates on a 5px overhang outside the job card.
    const tolerance = el.matches('.xFocusJob:has(+ .xDataLabel)') ? 5 : 1
    const overflow = el.scrollWidth - el.clientWidth
    if (overflow > tolerance && getComputedStyle(el).overflowX !== 'auto')
      issues.push([el.className, 'overflow x', overflow])
    const r = el.getBoundingClientRect()
    if (el.matches('.v-checkBar,.v-act,.v-playLayout') && r.bottom > innerHeight + 1)
      issues.push([el.className, 'clipped', r.bottom])
    if (el.classList.contains('v-liveBody') && r.height < 65) issues.push(['body', r.height])
  }
  return issues
}"""


def surfaces():
    sizes = [
        (320, 568),
        (341, 690),
        (360, 740),
        (380, 715),
        (390, 844),
        (440, 660),
        (480, 640),
        (520, 720),
        (640, 360),
        (700, 430),
        (768, 1024),
        (844, 390),
        (864, 768),
        (941, 640),
        (982, 684),
        (1024, 768),
        (1144, 768),
        (1280, 720),
        (1366, 768),
        (1440, 900),
        (1920, 1080),
    ]
    views = [
        "compose/draft",
        "compose/shift/alert",
        "compose/regular/maint39",
        "compose/work006/review",
        "play/work006/current",
        "play/shift/current",
        "play/shift/practice",
        "ledger",
        "history/R041/events/1",
        "history/R040/action/1",
        "history/R041/alert/2",
        "tools/alarm/impact/shift/alert",
        "tools/equipment/impact/shift/eq",
        "tools/ems1_assets_3_readings/impact/work009/signal",
        "procedures/shift",
        "procedures/shift/alert",
        "procedures/regular/maint39",
        "procedures/shift/alert/read",
        "records/verified",
        "map/alarm",
        "tools/pm/uses/regular/maint39",
        "tools/alarm/uses/shift/alert",
    ]
    load(start=views[0])
    issues = []
    for view in views:
        go(view)
        if view == "tools/alarm/uses/shift/alert":
            open_tool()
        for w, height in sizes:
            h.page.set_viewport_size({"width": w, "height": height})
            h.page.evaluate(
                "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))"
            )
            result = h.page.evaluate(EXTRA_SHELL)
            if result:
                issues.append((view, w, height, result[:4]))
        print(view, len(issues), flush=True)
        h.intact()
    finish()
    for item in issues[:46]:
        print(item)
    ok(f"{len(sizes)*len(views)} responsive layouts · {len(issues)} issues", not issues)


def model():
    load(start="model/shift/alert")
    assert txt(".kInspector").count("점검 기준 이상의 알람") == 1
    choose("전체 모델")
    relation_count = loc("[data-relation]").count()
    for relation in [
        "HANDLES",
        "COVERS",
        "INPUT_MEANS",
        "REVIEW_FIELD",
        "SERVED_BY",
        "PRECEDES",
        "CONSUMED",
    ]:
        click('[data-relation="' + relation + '"]')
        assert len(txt(".kInspector")) > 20
    choose("지식그래프 내보내기")
    for full in (True, False):
        if not full:
            loc(".kDownload input[type=checkbox]").uncheck()
        with h.page.expect_download() as event:
            choose("JSON 다운로드")
        data = event.value
        assert data.suggested_filename == "ees-workflow-63-graph.json"
        payload = data.path().read_text()
        g = json.loads(payload)
        assert g["synthetic"] and g["schema"].startswith("ees-workflow-63")
        edges = g["edges"]
        types = Counter(e["relation"] for e in edges)
        nodes = {n["id"]: n["type"] for n in g["nodes"]}
        assert len(nodes) == len(g["nodes"])
        assert len({e["id"] for e in edges}) == len(edges)
        assert all(e["source"] in nodes and e["target"] in nodes for e in edges)
        assert len(g["relations"]) == relation_count
        assert (types["CONSUMED"] > 0) == full
        assert types["BINDS"] == 2019 and types["HAS_POSITION"] == types["PERFORMS"] == 3000
        workflows = {n["workflowId"]: n["id"] for n in g["nodes"] if n["type"] == "workflow"}
        assert len(workflows) == 300
        replacements = {workflows[ref] for ref in ("work006", "work014")}
        assert replacements == {
            e["source"] for e in edges if e["relation"] == "IMPLEMENTS"
            and e["target"] == "standard:jig-replacement"
        }
        for source in replacements:
            goals = {e["target"]: e["primary"] for e in edges
                     if e["source"] == source and e["relation"] == "CLASSIFIED_AS"}
            assert goals == {"purpose:ops": True, "purpose:setup": False, "purpose:incident": False}
        # Check both ends of every handoff, even as the synthetic examples evolve.
        gates = {key for key, kind in nodes.items() if kind == "gate"}
        sources = Counter(e["target"] for e in edges if e["relation"] == "ASSESSES")
        targets = Counter(e["source"] for e in edges if e["relation"] == "MAY_START")
        assert gates and sources == targets == Counter(gates)
        assert all(nodes[e["source"]] == "position" for e in edges if e["relation"] == "ASSESSES")
        assert all(nodes[e["target"]] == "workflow" for e in edges if e["relation"] == "MAY_START")
        if full:
            full_gates = gates
            assert set(types) == set(g["relations"])
        else:
            assert full_gates == gates and "attempt" not in nodes.values()
        assert "W310" not in payload and "AL-2048" not in payload and "EQP-1042" not in payload
    press("Escape")
    ok(f"{relation_count} relation types, {len(gates)} gates, two exports without raw values")
    go("model/shift/prep")
    assert "교대 정보 확인" in txt(".kInspector")
    go("procedures/regular/maint39")
    assert "40.1" in " ".join(txt(".bOpTop h3").split())
    choose("GSOP 읽기")
    expect_hash("procedures/regular/maint39/read")
    assert loc(".bChapterPage").count() == 40
    ok("Manual work and the 40th stage of a long GSOP")
    finish()


def drafts():
    load(start="compose/draft")
    choose("3단계 예시")
    choose("예시 불러오기")
    assert "가동 전 알람 확인" in txt(".v-designer")
    assert by("설비 ID 원본 필드").input_value() == "job2/equipmentId"
    choose("모의 수행")
    expect_hash("play/draft/preview")
    assert "T018" in txt(".v-playHead")
    choose("돌아가기")
    expect_hash("compose/draft")
    click(".v-config")
    by("절차 이름").fill("다른 이름")
    choose("모의 수행")
    choose("수정한 초안으로 시작")
    assert "T019" in txt(".v-playHead") and "다른 이름" in txt(".v-playHead")
    choose("기록 목록")
    click(".v-ledgerGrid:has-text('T018')")
    assert "신규 라인" in txt(".v-playHead")
    assert "이전 회차" in txt(".v-notice")
    go("tools/alarm/impact/shift/alert")
    click(".v-coverage summary")
    assert "초안 1" in txt(".v-coverage") and "R040" in txt(".v-coverage")
    assert "T018" in txt(".v-coverage") and "T019" in txt(".v-coverage")
    ok(
        "A changed draft starts a new trial, archived snapshots keep their original names and field scope"
    )
    finish()


def toolbox():
    load(start="tasks/watchAlarm")
    section("tools")
    assert "감시 코드 대조" in txt(".xFocusJob")
    click("[data-tab=info]")
    assert "/v1/alarms/active" in txt(".uOverview")
    press("ArrowRight")
    assert loc("[data-tab=fields]").get_attribute("aria-selected") == "true"
    assert loc(".uSchema").count() == 2 and "alarmCode" in loc(".uSchema").last.inner_text()
    click("[data-tab=test]")
    loc(".uArguments input").first.fill("")
    choose("모의 테스트")
    assert loc(".uTester [aria-invalid=true]").count() == 1
    choose("예시 복원")
    choose("모의 테스트")
    assert "응답 예시" in txt(".uResult")
    click("[data-tab=uses]")
    click(".xExampleUse.kp-incident")
    assert "CRIT" in txt(".xSources")
    choose("도구 관계도")
    expect_hash("map/alarm")
    section("tools")
    assert "4곳" in txt(".kApiUse h3")
    loc(".kApiUse button").first.click()
    expect_hash("tools/alarm/uses/incident/alert")
    choose("도구 관계도")
    choose("도구로 돌아가기")
    expect_hash("tools/alarm/uses/incident/alert")
    open_tool()
    press("Escape")
    go("procedures/regular/maint39")
    choose("절차 등록")
    choose("돌아가기")
    click("[data-space=tools]")
    expect_hash("tools/pm/uses/regular/maint39")
    click(".xFocusJob")
    expect_hash("procedures/regular/maint39")
    choose("표 보기")
    assert "300개" in txt(".library .bar")
    loc(".catalogName").first.click()
    assert "교대 전 설비 점검" in txt(".bTitle")
    ok("API graph, keyboard tabs, validation, drafts, table and long procedure navigation")
    finish()


def run():
    suites = {
        f.__name__: f
        for f in [
            model, drafts, toolbox, registration, editor, intent, guide, rehearsal, review, evidence, search,
            continuity, offline, surfaces,
        ]
    }
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--chromium")
    args.add_argument("--capture", type=Path)
    args.add_argument("--html", type=Path, default=h.DEFAULT_HTML)
    args.add_argument("suites", nargs="*", help=", ".join(suites))
    pars = args.parse_args()
    if not __debug__ or set(pars.suites) - suites.keys():
        args.error("Unknown suite or assertions disabled")
    with h.session(pars.html, pars.chromium, pars.capture):
        for suite in pars.suites or suites:
            print("Checking", suite, flush=True)
            suites[suite]()
    print("PASS", len(h.tests), "groups, 0 browser errors, 0 external requests")


if __name__ == "__main__":
    run()
