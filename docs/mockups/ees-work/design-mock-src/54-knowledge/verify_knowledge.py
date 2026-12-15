"""Verify the new mock in Chromium from the offline file. No server or login."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

import verify_browser as h
from verify_browser import btn, checkline, click, go, intact, load, loc, ok, press, settle, snap, txt

SIZES = [
    (320, 660),
    (360, 800),
    (375, 667),
    (390, 844),
    (412, 885),
    (430, 910),
    (494, 810),
    (580, 764),
    (640, 760),
    (710, 800),
    (768, 1024),
    (844, 390),
    (900, 790),
    (980, 740),
    (994, 742),
    (1024, 768),
    (1100, 760),
    (1180, 800),
    (1259, 810),
    (1260, 720),
    (1366, 768),
    (1440, 900),
    (1600, 900),
    (1920, 1080),
]

LAYOUTS = {
    "maps": [
        "graph/purpose/alarm",
        "graph/system/alarm",
        "graph/object/alarm",
        "graph/task/alarm",
        "graph/task/pm",
        "graph/purpose/shared_shift",
        "graph/task/shared_shift",
        "graph/system/watchAlarm",
        "graph/object/equipment",
    ],
    "records": [
        "tasks",
        "task/alarm",
        "task/watchAlarm",
        "task/pm",
        "task/shared_shift",
        "task/ems1_targets",
        "model/shift/alert",
        "model/work292/compare",
        "model/shift/prep",
    ],
    "flows": [
        "graph/flow/alarm/shift.alert",
        "graph/flow/alarm/transfer.alert",
        "graph/flow/watchAlarm/anomaly.alert",
        "graph/flow/pm/regular.maint39",
        "graph/flow/ems1_targets/work001.target",
        "graph/flow/shared_shift",
        "edit/transfer/alert",
        "edit/anomaly/alert",
        "edit/shift/alert",
    ],
}

# Ellipses on secondary representatives have an accessible label, title, and a full detail panel.
MEASURE = """() => {
 const visible=s=>[...document.querySelectorAll(s)].filter(e=>e.clientWidth&&e.clientHeight&&e.checkVisibility())
 const box=e=>({...e.getBoundingClientRect().toJSON(),name:e.closest('[data-orb]')?.dataset.orb||e.className})
 const boxes=s=>visible(s).map(box)
 const bump=(a,b,m=0.6)=>a.right>b.left+m&&b.right>a.left+m&&a.bottom>b.top+m&&b.bottom>a.top+m
 const overflow=visible('main,.kToolbar,.kPanel,.kPanelTop,.kUseRow,.kCrumb,.kPanelScroll,.kCompGrid,.kSchemaBody,.kSchemaCore,.kInspector,.kDefGrid,.kLibraryOptions,.kLens,.kPanelList,.kLensBar,.kStage,.kPeek,.kFlow,.kFlowTitle,.kFlowPick,.kUseInfo,.kTableScroll,.kProcList,.kPaper,.kContent,.kChips,.kTitle,.kFacts,.kBottom,.bar,.kParam,.kField,.kCompRow,.kDest,.kActions,.kPlacement,.kCatalogFilter,.jobHead,.kMiniRow,.kSteps,.kBind,.kNeighbor,.kBlueprint,.kSchemaHead,.kPart,.kPicks,.kFindItem,.kOrbit,.modeRow,.kDecision,.dialogContent,.kDefMenu,.kRegisterGrid,.kFieldColumns,.kRegStep,.kRegPreview,.kFlowResult,.kFlowResult button,.kAttempt,.kEvidence,.kBindProof,.kSelectPurpose,.kBasis,.kExportGrid,.kRegFields,.kCrumb,.kHighlighted,.kPanelButtons,.kDraftHint,.kPrior,.kDescription,.dialogActions,.kPending,.kUseBars,.catalogScroll,.catalogGrid,.wireSpace,.jobHead,.apiLead,.kCompareMeta,.kRegLink,.kRegConnector,.kUseInfo,.kTrail,.kDefRow')
 .filter(e=>e.scrollWidth>e.clientWidth+3).map(e=>[e.className||e.tagName,e.scrollWidth-e.clientWidth]).slice(0,6)
 const marks=boxes('.kDisc,.kOrbText,.kCaption,.kLaneLabel')
 const controls=boxes('.kBottom .kZoom,.kBottom .kPage,.kLegend,.kHint,.kToolbar .searchbox,.kToolbar .btn,.kModes,.kPeek,.kTitle button,.kTitle h1,.kLens button,.kLensBar>h1,.kLensBar>.icon,.kLensBar>.btn')
 const pairs=ls=>ls.flatMap((a,i)=>ls.slice(i+1).filter(b=>bump(a,b)&&a.name!==b.name).map(b=>a.name+' x '+b.name)).slice(0,8)
 const overlap=pairs([...marks,...controls])
 const rect=boxes('.kPaper')[0]
 const outside=rect?marks.filter(a=>a.left<rect.left-1||a.right>rect.right+1||a.top<rect.top||a.bottom>rect.bottom+1).map(a=>a.name):[]
 return {overflow,overlap,outside}
}"""


def measure():
    # Let ResizeObserver and the connection lines catch up to the new viewport.
    h.page.evaluate(
        "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))"
    )
    data = h.page.evaluate(MEASURE)
    return {key: value for key, value in data.items() if value}


def responsive(group):
    load(start="")
    issues = []
    for screen in LAYOUTS[group]:
        go(screen)
        seen = set()
        for width, height in SIZES:
            h.page.set_viewport_size({"width": width, "height": height})
            findings = measure()
            if findings:
                issues.append((screen, width, height, findings))
                if h.out and str(findings) not in seen:
                    seen.add(str(findings))
                    h.page.screenshot(path=h.out / (screen.replace("/", "-") + "-" + str(width) + ".png"))
            if "flow/" in screen or "edit/" in screen:
                checkline()
            intact()
        print("Measured", screen, flush=True)
    for row in issues:
        print(row)
    h.page.close()
    ok(group + " layouts " + str(len(SIZES) * len(LAYOUTS[group])), not issues)


def finish():
    intact()
    h.page.close()


def measure_dialog():
    findings = measure()
    assert not findings, findings


def main():
    suites = {k: (lambda group=k: responsive(group)) for k in LAYOUTS}
    suites.update({test.__name__: test for test in interactive})
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--html", type=Path, default=Path(__file__).resolve().parents[2] / "design-mock-54-knowledge.html"
    )
    parser.add_argument("--chromium")
    parser.add_argument("--capture", type=Path)
    parser.add_argument("suites", nargs="*", help="Default all. Select from " + ", ".join(suites))
    args = parser.parse_args()
    if not __debug__ or set(args.suites) - suites.keys():
        parser.error("Use Python assertions and valid suite names")
    h.html = args.html.read_text(encoding="utf-8")
    h.out = args.capture
    if h.out:
        h.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        h.b = p.chromium.launch(executable_path=args.chromium)
        try:
            for name in args.suites or suites:
                suites[name]()
            intact()
            print(
                "PASS",
                len(h.tests),
                "assertion groups. Browser errors",
                len(h.errors),
                "external requests",
                len(h.requests),
            )
        except Exception:
            if h.out and not h.page.is_closed():
                h.page.screenshot(path=h.out / ("failure-" + name + ".png"))
            if h.errors:
                print("UI errors", h.errors[:3])
            raise
        finally:
            h.b.close()


def walk_map():
    load(1440, 900, start="")
    ok(
        "empty fragment opens purpose view",
        "업무 목적" in txt(".kLens [aria-pressed=true]") and "설비 알람 조회" in txt(".kPanelTop h2"),
    )
    ok(
        "three categories, three callers, context procedures separate",
        [e.inner_text().replace("\n", " ") for e in loc(".k-hub .kOrbText").all()]
        == ["셋업 68", "운영 154", "장애대응 78"]
        and loc(".kEdge.uses").count() == 3
        and loc(".kEdge.context").count() == 12,
    )
    snap("purpose")
    btn("사용 절차만 보기").click()
    ok("focus removes only peripheral procedures", loc(".k-proc").count() == 3)
    btn("사용 절차만 보기").click()
    click("[data-orb=p-transfer]")
    ok(
        "setup position has a local input",
        "초기 알람 확인" in txt(".kHighlighted") and "INFO" in txt(".kHighlighted"),
    )
    btn("시스템").click()
    ok(
        "system lens preserves selection",
        "신규 공정 횡전개" in txt(".kPanelTop") and "MES" in txt(".kPanelTop"),
    )
    btn("업무 대상").click()
    ok(
        "subject lens uses the same selection",
        "공정" in txt(".kPanelTop .kFacts >> nth=0") and loc(".kOrb.k-hub").count() == 3,
    )
    btn("작업 배치").click()
    ok(
        "three contexts link to one definition and one operation; alternative has a separate link",
        loc(".k-place").count() == 3
        and loc(".k-api").count() == 1
        and loc(".k-sibling").count() == 1
        and loc(".kEdge.other").count() == 1,
    )
    snap("positions")
    click("[data-orb=t-watchAlarm]")
    ok(
        "same API but different criterion",
        "감시 목록" in txt(".kRule")
        and loc(".k-proc").count() == 1
        and "/v1/alarms/active" in txt(".kEndpoint >> nth=0"),
    )
    click(".kSibling button")
    click('[data-orb="x-shift.alert"]')
    btn("데이터 흐름").click()
    ok(
        "lens keeps the selected placement",
        "교대 전 설비 점검" in txt(".kOpt") and "발생 알람 조회" in txt(".kFlowTitle"),
    )
    btn("업무 목적").click()
    click('.rail [aria-label="장애대응 분류 보기"]')
    ok("purpose index with full list", "절차 78개" in txt(".kPanelTop"))
    loc(".kPanelList .searchbox input").fill("이상 알람 대응")
    click(".kPanelList .kMiniRow")
    btn("이 배치의 값 흐름").click()
    ok(
        "incident placement has manual and fixed inputs",
        "담당자 입력" in txt("[data-source=equipmentId]") and "CRIT" in txt("[data-source=level]"),
    )
    finish()


def search_and_filter():
    load(1366, 768, start="")
    press("/")
    h.page.keyboard.insert_text("설비 알람 조회")
    press("ArrowDown")
    press("Enter")
    ok("keyboard search and focus", "설비 알람 조회" in txt(".kPanelTop h2"))
    btn("업무 필터").click()
    click("dialog button:has-text('셋업')")
    click("dialog button:has-text('MES')")
    click("dialog button:has-text('공정')")
    click("dialog .primary")
    settle()
    ok(
        "filter is the intersection of independent facets",
        loc(".kUseRow").count() == 1 and "셋업" in txt(".kUseRow"),
    )
    btn("절차 목록 표시").click()
    ok(
        "same filtered set in the list",
        all(
            ("MES" in el.inner_text() and "셋업" in el.inner_text() and "공정" in el.inner_text())
            for el in loc(".kProcItem").all()
        )
        and loc(".kProcItem").count() > 0,
    )
    btn("그래프 표시").click()
    click(".kReset")
    btn("업무 필터").click()
    click("dialog button:has-text('FDC')")
    click("dialog .primary")
    ok(
        "a filtered-out task is not silently substituted",
        loc(".kNoUse").count() == 1
        and "감시 알람 선별" in txt(".kAlternate")
        and "설비 알람 조회" in txt(".kPanelTop h2"),
    )
    snap("no-match")
    click(".kAlternate")
    assert "감시 알람 선별" in txt(".kPanelTop h2")
    click(".kReset")
    press("/")
    h.page.keyboard.insert_text("/v1/alarms/active")
    ok("same path exposes two definitions", loc(".kFindItem").count() == 2)
    loc(".kFindItem").last.click()
    ok("search resolves the explicit definition", "감시 알람 선별" in txt(".kPanelTop h2"))
    click(".kFinder input")
    loc(".kFinder input").fill("일치하는것이없음")
    ok("empty search is recoverable", loc(".kSearchResults .emptyline").count() == 1)
    press("Escape")
    click(".kFinder input")
    loc(".kFinder input").fill("근무조 조회")
    press("Enter")
    ok(
        "large common task rolls up into three counts",
        loc(".kEdge.summary").count() == 3
        and loc(".kEdge.uses").count() == 0
        and "250" in txt(".kSteps"),
    )
    snap("shared-counts")
    click(".k-proc >> nth=0")
    ok(
        "one concrete call on demand",
        loc(".kEdge.uses").count() == 1 and loc(".kHighlighted").count() == 1,
    )
    btn("상세 정보 닫기").click()
    assert not loc(".kPanel").count()
    btn("상세 정보 열기").click()
    before = h.point('[data-orb="task"]')
    h.page.mouse.move(*before)
    h.page.mouse.down()
    h.page.mouse.move(before[0] + 38, before[1] - 13, steps=5)
    h.page.mouse.up()
    settle()
    after = h.point('[data-orb="task"]')
    ok(
        "move a node without accidentally selecting",
        abs(after[0] - before[0] - 38) < 1.5 and loc(".kHighlighted").count() == 1,
    )
    btn("확대").click()
    ok("zoom and fit", txt(".kZoom button >> nth=1") == "118%")
    btn("화면 맞춤").click()
    assert txt(".kZoom button >> nth=1") == "100%"
    finish()


def compare_and_flow():
    load(1440, 936, start="")
    btn("배치 비교").click()
    ok(
        "three uses with different input sources",
        loc(".kCompRow").count() == 3
        and loc(".kDefHead .diff").count() == 2
        and "후속 입력 없음" in txt('[data-at="transfer~alert"]')
        and "담당자 입력" in txt('[data-at="incident~alert"]'),
    )
    snap("compare")
    click(".kSibling button")
    ok("compare the alternative", loc(".kCompRow").count() == 1 and "감시 목록" in txt(".kDescription"))
    btn("돌아가기").click()
    loc(".kCompareActions select").select_option("setup")
    ok("filter comparison by purpose", loc(".kCompRow").count() == 1 and "횡전개" in txt(".kCompRow"))
    loc(".kCompareActions select").select_option("")
    click('[data-at="shift~alert"] [data-param=level]')
    ok(
        "comparison leads to a highlighted parameter",
        loc('[data-binding="level"].highlighted').count() == 1
        and "점검 기준 조회" in txt("[data-source=level]"),
    )
    btn("돌아가기").click()
    click('[data-at="shift~alert"] .kToFlow')
    settle()
    checkline()
    ok(
        "4 point-to-point bindings, dependency distinct",
        loc(".kFlow .wires path").count() == 4
        and "교대 정보 확인" in txt(".kFlowResult.dependencies")
        and loc(".kUseRow[aria-current=step]").count() == 1,
    )
    snap("data-flow")
    click("[data-source=level]")
    ok(
        "follow to producer",
        "점검 기준 조회" in txt(".kFlowTitle") and "발생 알람 조회" in txt(".kTrail"),
    )
    click(".kTrail")
    click(".kFlow .outCard button.wireBody >> nth=0")
    ok("follow to consumer", "알람 이력 조회" in txt(".kFlowTitle"))
    click(".kTrail")
    click("[data-output=alarmId]")
    ok(
        "only the relevant field consumer is displayed",
        "이력 조회" in txt(".kFlowResult >> nth=0") and "조치 기준" not in txt(".kFlowResult >> nth=0"),
    )
    btn("이 API 필드의 전체 영향 범위").click()
    ok("definition impact crosses two independent workflows", loc(".impactOption").count() == 2)
    btn("이전 화면").click()
    btn("작업 배치 선택").click()
    click("dialog button:has-text('신규 공정 횡전개')")
    ok(
        "setup can wait for completion without reading a result",
        "직접 받는 후속 입력이 없습니다" in txt(".kFlowResult >> nth=0"),
    )
    click(".kUseRow:has-text('교대 전 설비 점검')")
    btn("실행 기록 예시").click()
    ok("jump to the second actual attempt", "2차" in txt(".callTitle") and "W310" in txt(".results"))
    snap("attempt")
    click(".kOrigin")
    ok("attempt links back to the shared definition", loc(".kCompRow").count() == 3)
    finish()


def library():
    load(start="tasks")
    ok(
        "task counts are deduplicated by procedure",
        "501" in txt(".kLibTabs") and "207" in txt(".kLibTabs"),
    )
    snap("library")
    click(".kLibTabs button:has-text('절차 내 반복')")
    ok(
        "forty positions, one procedure",
        loc(".kDefRow").count() == 1
        and "보전 이력" in txt(".kDefRow")
        and txt(".kNumber >> nth=1").strip() == "40",
    )
    click(".kDefName")
    assert loc(".kCompRow").count() == 15
    click(".kMore")
    ok("all forty placements present", loc(".kCompRow").count() == 40)
    loc(".kCompareActions input").fill("40호기")
    ok("filter by last stage", loc(".kCompRow").count() == 1 and "40.1" in txt(".kCompRow"))
    click(".kToFlow")
    assert "40.1" in txt(".kFlowTitle")
    btn("작업 배치").click()
    settle()
    ok(
        "map auto-pages to selected placement",
        "40.1" in txt(".k-place.isSelected") and "40.1" in txt(".kHighlighted"),
    )
    snap("repeat")
    btn("이전 배치").click()
    assert "40.1" not in txt(".kWorld")
    go("tasks")
    loc(".kLibraryOptions input").fill("/v1/alarms/active")
    assert loc(".kDefRow").count() == 2
    loc('select[aria-label="업무 목적"]').select_option("incident")
    ok("filter by use for one purpose", loc(".kDefRow").count() == 1 and "설비 알람" in txt(".kDefRow"))
    click(".kDefUrl")
    ok(
        "operational API view links both definitions and four callers",
        loc(".kApiUse button").count() == 2 and "4" in txt(".relationTabs button >> nth=0"),
    )
    click(".kApiUse button >> nth=1")
    assert "감시" in txt(".kNameBlock")
    finish()


def schema():
    load(1440, 900, start="model/shift/alert")
    ok("example form of the model", loc(".kPart").count() == 8 and "작업 배치" in txt(".kInsTitle"))
    snap("model")
    click(".kPart.task")
    ok(
        "walk from placement to reusable task",
        "설비 알람 조회" in txt(".kInspector h2") and loc(".kNeighbor").count() == 4,
    )
    click(".kNeighbor:has-text('호출 명세')")
    assert "/v1/alarms/active" in txt(".kInspector")
    btn("이전 항목").click()
    assert "작업 정의" in txt(".kInsTitle")
    click(".kPart.purpose")
    loc(".kInspector input").fill("교대 전 설비 점검")
    ok("find one workflow in an indexed reverse relationship", loc(".kNeighbor").count() == 1)
    click(".kNeighbor")
    assert ".category" in txt(".kBasis")
    btn("연결 근거").click()
    ok("bindings are distinct from prerequisites", loc(".kBindProof").count() == 5)
    click(".kBindProof:has-text('minLevel')")
    assert ".inputs.level.result" in txt(".kBasis")
    click(".kBasis button >> nth=0")
    ok("inspect source field key", "minLevel" in txt(".kInspector"))
    btn("실행 기록").click()
    ok(
        "two attempts with distinct downstream input keys",
        loc(".kAttempt").count() == 2
        and "AL-2048" in txt(".kAttempt >> nth=0")
        and "W310" in txt(".kAttempt >> nth=1"),
    )
    click(".kAttempt .kBindProof >> nth=0")
    ok(
        "attempt evidence and port identifiers",
        ".snapshot.argument_sources.alarmId" in txt(".kBasis") and "알람 이력" in txt(".kInspector h2"),
    )
    snap("model-attempts")
    btn("전체 모델").click()
    ok("15 model contracts with a navigable example", loc(".kRuleRow").count() == 15)
    click("[data-relation=BINDS]")
    click("[data-relation=PRECEDES]")
    ok(
        "two different incoming relations can target the same vertex",
        "선행 조건" in txt(".kBasis") and ".deps" in txt(".kBasis"),
    )
    loc(".kDictionary input").fill("CONSUMED")
    click("[data-relation=CONSUMED]")
    assert "실행 예시 기록" in txt(".kBasis")
    loc(".kDictionary input").fill("")
    click("[data-relation=BINDS]")
    assert "입력 연결" in txt(".kBasis")
    snap("dictionary")
    btn("지식그래프 내보내기").click()
    measure_dialog()
    assert "노드 12종" in txt(".kExportGrid") and "관계 15종" in txt(".kExportGrid")
    with h.page.expect_download() as waiting:
        btn("JSON 다운로드").click()
    download = waiting.value
    raw = download.path().read_text(encoding="utf-8")
    data = json.loads(raw)
    ok(
        "portable JSON graph without example payload values",
        download.suggested_filename == "ees-workflow-54-graph.json"
        and data["synthetic"]
        and len(data["nodes"]) == 10953
        and len(data["edges"]) == 15152
        and not any(v in raw for v in ["AL-2048", "W310", "EQP-1042"]),
    )
    assert len(data["relations"]) == 15
    press("Escape")
    go("model/shift/prep")
    ok(
        "manual action does not point to an API",
        not loc(".kPart.task").count() and "직접 수행" in txt(".kInspector"),
    )
    go("model/transfer/alert/run")
    ok(
        "no invented execution history",
        not loc(".kAttempt").count() and "준비되지 않았습니다" in txt(".kEvidence"),
    )
    finish()


def register_tool():
    load(1440, 900, start="tools")
    btn("도구 등록").click()
    ok(
        "default task is generated for an operation",
        "기본 작업" in txt(".kRegCore") and "/v1/equipment/temperature" in txt(".kRegPreview"),
    )
    measure_dialog()
    loc("dialog input[aria-label='API 식별자']").fill("alarm")
    ok(
        "duplicate operation identity rejected",
        btn("초안 보관").is_disabled() and "이미 등록" in txt(".kRegPreview"),
    )
    loc("dialog input[aria-label='API 식별자']").fill("trialOp")
    click(".kExtra input")
    assert "허용 범위" in txt(".kRegCore")
    settle()
    snap("tool-registration")
    btn("절차에 배치").click()
    measure_dialog()
    ok(
        "choose a second completion criterion and place it",
        "별도 판정" in txt(".kRegCore") and "0 → 1곳" in txt(".kRegCore"),
    )
    btn("장애대응").click()
    loc(".kFieldInput select").select_option("constant")
    assert "장애대응" in txt(".kRegPreview") and "고정값" in txt(".kRegPreview")
    click(".kRegPreview summary")
    ok(
        "actual typed preview connects a new placement to its own definition",
        "trialOp_check" in txt(".kRegPreview details") and "입력 연결" not in txt(".kRegPreview details"),
    )
    btn("초안 보관").click()
    assert "설비 온도 조회" in txt(".kPending")
    click('.rail [aria-label="업무 절차"]')
    click('.rail [aria-label="도구"]')
    btn("등록 초안 열기").click()
    assert "장애대응" in txt(".kRegPreview")
    btn("도구 정보").click()
    assert "감시" not in txt(".kRegCore") and "허용 범위" in txt(".kRegCore")
    press("Escape")
    btn("지우기").click()
    assert not loc(".kPending").count()
    btn("되돌리기").click()
    ok(
        "restore local draft without changing published operations",
        loc(".kPending").count() == 1 and "500개" in txt(".library .counts"),
    )
    finish()


def register_work():
    load(1440, 910, start="procedures")
    loc('.kCatalogFilter select[aria-label="업무 목적"]').select_option("setup")
    ok("catalog shares category counts with the map", "68개" in txt(".library .counts"))
    loc('.kCatalogFilter select[aria-label="업무 대상"]').select_option("process")
    loc('.kCatalogFilter select[aria-label="시스템"]').select_option("MES")
    loc(".catalogTop input").fill("신규 공정")
    assert loc(".catalogName").count() == 1
    btn("절차 등록").click()
    settle()
    measure_dialog()
    snap("procedure-registration")
    ok("registration shows the effect on reuse", "3 → 4곳" in txt(".kRegCore"))
    btn("운영").click()
    loc(".kFieldColumns select").first.select_option("quality")
    click(".toolPick")
    loc(".toolFind input").fill("감시 알람 선별")
    press("Enter")
    ok(
        "choose explicit definition from the same API",
        "1 → 2곳" in txt(".kRegCore") and "감시 목록" in txt(".kRegCore"),
    )
    btn("초안 보관").click()
    assert "신규 라인" in txt(".kPending")
    click(".catalogName")
    ok(
        "catalog opens the matching purpose and target",
        "셋업" in txt(".kCrumb") and "공정" in txt(".kCrumb"),
    )
    click(".kCrumb button >> nth=0")
    btn("장애대응").click()
    btn("초안에 적용").click()
    assert "장애대응" in txt(".kCrumb") and "게시본" in txt(".kDraftHint")
    btn("게시본으로 초기화").click()
    ok("edit and restore draft classification", "셋업" in txt(".kCrumb"))
    go("edit/shift/alert")
    snap("editor")
    click(".kPrior button")
    assert "교대 정보 확인" in txt(".jobTitle")
    btn("작업 추가").click()
    btn("API 호출").click()
    click(".toolPick")
    loc(".toolFind input").fill("감시 코드 대조")
    press("Enter")
    btn("추가").click()
    ok(
        "new placement points to correct task, no fabricated call",
        "감시 알람 선별" in txt(".kOrigin") and not loc(".historyEntry").count(),
    )
    click(".kOrigin")
    assert "감시 알람 선별" in txt(".kNameBlock")
    btn("돌아가기").click()
    btn("게시본으로 초기화").click()
    assert "발생 알람 조회" in txt(".jobTitle")
    finish()


def phone():
    load(390, 844, start="")
    snap("phone-purpose")
    loc("[data-orb=p-shift]").tap()
    ok("tap shows selected placement", loc(".kPanel").is_visible() and "2.2" in txt(".kHighlighted"))
    btn("이 배치의 값 흐름").tap()
    settle()
    checkline()
    snap("phone-flow")
    loc(".kOpt").tap()
    loc(".kMiniRow:has-text('신규 공정 횡전개')").tap()
    assert "신규 공정" in txt(".kOpt")
    btn("업무 목적").tap()
    btn("작업 배치").tap()
    loc(".kPeek").tap()
    assert "초기 알람 확인" in txt(".kHighlighted")
    loc(".kDock .kBack").tap()
    btn("배치 비교").tap()
    ok(
        "the comparison stacks with labels on a phone",
        loc(".kCompRow").count() == 3 and loc(".kColLabel").first.is_visible(),
    )
    snap("phone-compare")
    btn("작업 구조").tap()
    btn("전체 모델").tap()
    loc('[data-relation="CALLS"]').tap()
    settle()
    ok(
        "mobile relationship inspector is visible",
        loc(".kInspector").bounding_box()["y"] < 125 and "호출 명세" in txt(".kBasis"),
    )
    btn("구조로 돌아가기").tap()
    settle()
    assert loc(".kSchemaBody").evaluate("e=>e.scrollTop") == 0
    btn("지식그래프 내보내기").tap()
    measure_dialog()
    press("Escape")
    go("tools")
    loc(".kNewButton").tap()
    measure_dialog()
    loc(".kExtra").tap()
    btn("절차에 배치").tap()
    measure_dialog()
    btn("초안 보관").tap()
    ok("mobile tool draft", loc(".kPending").count() == 1)
    finish()


def compact_forms():
    load(320, 660, start="model/shift/alert/types")
    for width, height in [(320, 660), (390, 844), (710, 800), (844, 390), (1024, 768), (1440, 900)]:
        h.page.set_viewport_size({"width": width, "height": height})
        for path in [
            "model/shift/alert/types",
            "model/shift/alert/bindings",
            "model/shift/alert/run",
            "tools",
            "procedures",
        ]:
            go(path)
            if path in ("tools", "procedures"):
                click(".kNewButton")
                if path == "tools":
                    click(".kExtra")
                else:
                    click("dialog .toolPick")
            measure_dialog()
            if path in ("tools", "procedures"):
                press("Escape")
    ok("six screen sizes for each alternate schema panel and both forms")
    finish()


interactive = [
    walk_map,
    search_and_filter,
    compare_and_flow,
    library,
    schema,
    register_tool,
    register_work,
    phone,
    compact_forms,
]
if __name__ == "__main__":
    main()
