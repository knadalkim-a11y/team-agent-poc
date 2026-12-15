"""Optional local Chromium checks for the offline HTML. No server or product login.

Run python -B verify_browser.py --help for available suites. An optional capture
folder receives screenshots only when explicitly supplied. Test fixtures and
selectors intentionally apply only to the 54-knowledge mock.
"""

import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

errors = []
requests = []
tests = []


def ok(label, cond=True):
    assert cond, label
    tests.append(label)
    print(label, flush=True)


def load(w=1440, h=900, start=None):
    global page
    page = b.new_page(viewport={"width": w, "height": h}, has_touch=True)
    page.set_default_timeout(2600)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on(
        "request", lambda req: requests.append(req.url[:100]) if not req.url.startswith("data:") else None
    )
    if start is None:
        start = "map/shift"
    if start:
        page.evaluate("h=>location.hash=h", start)
    page.set_content(html)
    page.evaluate("document.fonts.ready")
    page.wait_for_selector("main .bar:visible")
    if start == "map/shift":
        page.wait_for_selector(".node[data-node='shift']")
    settle()


def settle(delay=136):
    page.wait_for_timeout(delay)


def loc(selector):
    return page.locator(selector)


def btn(label):
    return page.get_by_role("button", name=label, exact=True)


def txt(selector):
    return loc(selector).inner_text()


def click(selector):
    loc(selector).click()


def go(where):
    page.evaluate("h=>location.hash=h", where)
    settle(335)


def press(key):
    page.keyboard.press(key)


def intact():
    assert not errors, [v[:180] for v in errors[:4]]
    assert not requests, requests[:3]


def snap(name):
    if out is None:
        return
    page.mouse.move(0, 0)
    settle(270)
    page.screenshot(path=out / (name + ".png"))


def point(selector, frac=0.5):
    r = loc(selector).bounding_box()
    return (r["x"] + r["width"] * frac, r["y"] + r["height"] * 0.5)


def checkline():
    assert page.evaluate("""()=>[...document.querySelectorAll('.wires path')].every(p=>{
      const box=p.closest('svg').getBoundingClientRect()
      const ports=[...document.querySelectorAll('[data-port]')].map(p=>p.getBoundingClientRect())
      return [0,p.getTotalLength()].every(pos=>{const pt=p.getPointAtLength(pos);return ports.some(r=>Math.hypot(pt.x+box.left-r.x-r.width/2,pt.y+box.top-r.y-r.height/2)<1.8)})
    })""")


def map_flow():
    load()
    ok(
        "map overview",
        loc(".node").count() == 23
        and loc(".relation").count() == 37
        and "교대 전 설비 점검" in txt(".summary"),
    )
    snap("overview")
    press("/")
    assert page.evaluate("document.activeElement.id") == "graphSearch"
    page.keyboard.insert_text("설비 알람")
    press("Enter")
    ok(
        "keyboard search",
        "설비 알람 조회" in txt(".summary")
        and "사용 절차 4" in txt(".relationTabs button >> nth=0").replace("\n", " "),
    )
    assert loc(".relList .relationRow").count() == 4
    click(".focusBtn")
    settle(320)
    ok("radial focus", loc(".node").count() == 7 and loc(".relation").count() == 6)
    snap("alarm")
    click('[data-node="alarm.alarmId"]')
    settle()
    ok(
        "two jobs share one input binding",
        loc(".traceLink").count() == 2
        and loc(".relation.binding").count() == 1
        and loc(".node").count() == 3,
    )
    click(".traceLink >> nth=0")
    settle()
    ok(
        "open consumer with field highlighted",
        txt(".jobTitle").strip().startswith("알람 이력 조회")
        and loc('[data-binding="alarmId"].highlighted').count() == 1,
    )
    btn("돌아가기").click()
    ok("back preserves field focus", loc(".node").count() == 3)
    click(".focusBtn")
    settle()
    ok("expand all again", loc(".node").count() == 32)
    go("map/equipment.equipmentId/focus")
    ok(
        "field deep link",
        loc(".relation.binding").count() == 4
        and loc(".traceLink").count() == 6
        and loc(".node").count() == 6,
    )
    snap("field")
    el = loc('[data-line="equipment.equipmentId~state"] .edge')
    pt = el.evaluate(
        """el=>{let p=el.getPointAtLength(el.getTotalLength()*.68),r=el.closest('svg').getBoundingClientRect();return [p.x+r.left,p.y+r.top]}"""
    )
    page.mouse.click(*pt)
    ok("evidence of selected edge", loc(".traceLink").count() == 2 and "관계 정보" in txt(".dockHeader"))
    click(".dockHeader .icon:last-child")
    btn("전체 보기").click() if btn("전체 보기").count() else None
    click('[aria-label="EES Workflow 홈"]')
    settle()
    ok("home now returns to purposes", loc(".kExplore").is_visible())
    click('.rail [aria-label="API 관계"]')
    settle()
    click('[data-node="incident"]')
    ok("node selection", "이상 알람 대응" in txt(".summary"))
    btn("이전 항목").click()
    ok("prior node", "교대 전" in txt(".summary"))
    btn("즐겨찾기 해제").click()
    assert not btn("즐겨찾기 교대 전 설비 점검").count()
    btn("즐겨찾기 추가").click()
    ok("pin toggle", bool(btn("즐겨찾기 교대 전 설비 점검").count()))
    click(".routeButton")
    click("[data-node=incident]")
    ok(
        "path with multiple shared APIs",
        loc(".sharedChoice").count() == 2
        and loc(".pathItem").count() == 3
        and loc(".onpath").count() == 3,
    )
    snap("path")
    click(".sharedChoice >> nth=1 >> button >> nth=0")
    ok("alternate shortest shared API", loc("[data-node=history].onpath").count() == 1)
    btn("출발과 도착 바꾸기").click()
    assert "이상 알람 대응" in txt(".pathSlot >> nth=0")
    click(".pathSlot >> nth=1")
    loc("#pathSearch").fill("센서 이상 감지")
    press("Enter")
    ok("replace path endpoint", "센서 이상 감지" in txt(".pathSlot >> nth=1"))
    btn("경로 찾기 닫기").click()
    btn("필터").click()
    loc(".filterBox label").nth(2).click()
    ok("explicit field display", loc(".node.field").count() == 9)
    loc(".filterBox label").nth(2).click()
    btn("완료").click()
    ok("type filter", loc(".node").count() == 23)
    btn("목록 보기").click()
    ok("list mirrors graph", loc(".listEntry").count() == 23)
    click('[data-entry="regular"]')
    btn("그래프 보기").click()
    ok("list-to-graph selection", "설비 정기 점검" in txt(".summary"))
    btn("EMS 업무 보기").click()
    settle()
    ok("system scope", loc(".node.proc").count() == 3 and loc(".node.system").count() == 1)
    btn("EMS 업무 보기").click()
    settle()
    x, y = point("[data-node=shift]")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 56, y + 41, steps=7)
    page.mouse.up()
    settle()
    x2, y2 = point("[data-node=shift]")
    ok("drag node", abs(x2 - x - 56) < 2 and abs(y2 - y - 41) < 2)
    click(".resetPos")
    page.mouse.move(*point("[data-node=shift]"))
    page.mouse.wheel(0, -145)
    settle()
    ok("wheel", int(txt(".numZoom").rstrip("%")) > 100)
    press("f")
    ok("fit", txt(".numZoom") == "100%")
    press("+")
    assert txt(".numZoom") == "122%"
    x, y = point("[data-node=shift]")
    n = loc(".network").bounding_box()
    page.mouse.move(n["x"] + 100, n["y"] + 85)
    page.mouse.down()
    page.mouse.move(n["x"] + 118, n["y"] + 123, steps=4)
    page.mouse.up()
    settle()
    x2, y2 = point("[data-node=shift]")
    ok("pan viewport", abs(x2 - x - 18) < 1 and abs(y2 - y - 38) < 1)
    btn("화면 맞춤").click()
    btn("넓게 보기").click()
    ok("expand and restore", not loc(".rail").is_visible())
    btn("기본 화면으로").click()
    btn("사용법과 단축키").click()
    assert loc("dialog").is_visible()
    press("Escape")
    ok("keyboard shortcuts and help", not loc("dialog").count())
    intact()
    page.close()


def edit_flow():
    load()
    btn("절차 열기").click()
    settle(265)
    snap("editor")
    ok(
        "default operation",
        loc(".wires path").count() == 4
        and "발생 알람 조회" in txt(".jobTitle")
        and loc(".valueLine").count() == 2,
    )
    checkline()
    loc('[data-input="equipmentId"]').hover()
    ok(
        "field hover highlights same binding",
        loc(".wires .bright").count() == 1 and loc("[data-binding=equipmentId].highlighted").count() == 1,
    )
    click('[data-input="level"]')
    ok(
        "only earlier outputs",
        loc(".choiceList button").count() == 6 and "알람 이력" not in txt(".choiceList"),
    )
    snap("input")
    btn("고정값").click()
    loc(".bindingDialog input").fill("CRIT")
    btn("연결 적용").click()
    ok("edit reference", "CRIT" in txt("[data-binding=level]") and "고정값" in txt("[data-source=level]"))
    btn("되돌리기").click()
    ok(
        "undo restores upstream job",
        "최소 등급" in txt("[data-source=level]") and "minLevel" in txt("[data-binding=level]"),
    )
    btn("연결 편집").click()
    settle()
    x, y = point('[data-port="a-equipmentId"]')
    u, v = point('[data-port="b-level"]')
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(u, v, steps=9)
    ok("pending cable on drag", loc(".proposed").count() == 1)
    page.mouse.up()
    settle(180)
    ok(
        "dragging opens review before change",
        loc(".bindingDialog").count() == 1
        and "설비 ID" in txt(".choiceList .chosen")
        and loc(".caution").count() == 1,
    )
    press("Escape")
    click("[data-source=equipmentId]")
    click("[data-input=level]")
    ok(
        "two-click alternative",
        loc(".bindingDialog").count() == 1 and "설비 ID" in txt(".choiceList .chosen"),
    )
    btn("연결 적용").click()
    ok(
        "apply candidate",
        "equipmentId" in txt("[data-binding=level]") and "EQP-1042" in txt("[data-binding=level]"),
    )
    btn("되돌리기").click()
    click("[data-output=alarmCode]")
    ok("result consumers", "code" in txt(".destTable") and "조치 기준 조회" in txt(".destTable"))
    click(".destTable .valueLine >> nth=1")
    ok(
        "follow downstream input",
        "조치 기준 조회" in txt(".jobTitle") and "alarmCode" in txt(".valueLine"),
    )
    click("[data-source=code]")
    assert "발생 알람 조회" in txt(".jobTitle")
    btn("연결 크게 보기").click()
    settle()
    checkline()
    btn("기본 크기로").click()
    btn("API 명세").click()
    ok("API contract", "/v1/alarms/active" in txt(".spec") and "alarmCode" in txt(".spec"))
    btn("실행 미리보기").click()
    assert "AL-2048" in txt(".sampleDialog")
    click(".sampleJump >> nth=0")
    ok(
        "sample downstream",
        "/v1/alarms/history" in txt(".sampleDialog") and "AL-2048" in txt(".sampleRow >> nth=0"),
    )
    press("Escape")
    btn("전체 흐름").click()
    ok(
        "procedure overview",
        loc(".flowStage").count() == 5 and loc(".flowJob").count() == 12 and loc(".mapped").count() == 6,
    )
    snap("flow")
    click(".flowName >> nth=0")
    ok("manual job", loc(".manual").count() == 1)
    btn("작업 수정").click()
    loc("dialog input").fill("새 교대 확인")
    btn("적용").click()
    ok("job edit", "새 교대 확인" in txt(".jobTitle"))
    btn("작업 추가").click()
    btn("API 호출").click()
    click("dialog .toolPick")
    loc("dialog .toolFind input").fill("/v1/alarms/history")
    press("Enter")
    ok("choose API from 500 tools", "알람 이력 조회" in txt(".toolPick"))
    btn("추가").click()
    ok("add job", "알람 이력 조회" in txt(".jobTitle") and "고정값" in txt(".valueLine"))
    btn("단계 추가").click()
    loc("dialog input").first.fill("최종 검토")
    loc("dialog input").last.fill("검토 이력 확인")
    btn("추가").click()
    ok("add stage", "검토 이력 확인" in txt(".jobTitle") and loc(".outToggle").count() == 6)
    btn("게시본으로 초기화").click()
    ok(
        "restore published procedure",
        "발생 알람 조회" in txt(".jobTitle") and loc(".outToggle").count() == 5,
    )
    btn("돌아가기").click()
    click("[data-node=regular]")
    btn("절차 열기").click()
    btn("모두 펼치기").click()
    ok("long outline", loc(".outToggle").count() == 40 and loc(".outJob").count() == 81)
    loc(".outlinePane input").fill("40호기")
    assert loc(".outJob").count() == 2
    press("Enter")
    settle()
    ok(
        "search to last stage",
        "40호기" in txt(".breadcrumbs")
        and "40.1" in txt(".breadcrumbs")
        and "EQP-1040" in txt(".valueLine"),
    )
    snap("long")
    click("[data-input=equipmentId]")
    btn("작업 결과").click()
    assert loc(".choiceList button").count() == 80
    loc("dialog .searchbox input").fill("39호기")
    ok("many results narrowed by stage", loc(".choiceList button").count() == 2)
    press("Escape")
    btn("전체 흐름").click()
    assert loc(".flowJob").count() == 81
    loc(".flowName").last.click()
    assert "40.2" in txt(".breadcrumbs")
    click('.rail [aria-label="업무 절차"]')
    ok("procedure catalog", loc(".catalogName").count() == 30 and "300개" in txt(".library .counts"))
    click('.rail [aria-label="도구"]')
    assert loc(".catalogName").count() == 30 and "500개" in txt(".library .counts")
    loc(".library input").fill("/v1/alarms/active")
    click(".catalogName")
    ok("tool search to map", "설비 알람 조회" in txt(".summary"))
    intact()
    page.close()


def mobile():
    load(390, 844)
    ok("mobile overview", loc(".node").count() == 23 and loc(".sheet .peek").is_visible())
    snap("mobile")
    loc("[data-node=alarm]").tap()
    loc(".previewNode").tap()
    ok("mobile inspect", loc(".sheet.expanded").is_visible() and "설비 알람 조회" in txt(".sheet h2"))
    loc(".relationTabs button").nth(1).tap()
    loc(".relList .relationRow").first.tap()
    ok("mobile field inspector", loc(".traceLink").count() == 2)
    loc(".traceLink").last.tap()
    assert "알람 이력 조회" in txt(".jobTitle")
    btn("돌아가기").tap()
    assert loc(".sheet.expanded").is_visible()
    loc(".grip").tap()
    loc(".focusBtn").tap()
    assert loc(".node").count() == 3
    go("map/equipment.equipmentId/focus")
    ok("mobile direct value flow", loc(".node").count() == 6 and "연결 5개" in txt(".peek"))
    snap("mobile-field")
    go("edit/shift/alert")
    ok("stacked graph", loc(".stacked").is_visible() and loc(".wires path").count() == 4)
    snap("mobile-editor")
    checkline()
    btn("연결 편집").tap()
    loc("[data-source=equipmentId]").tap()
    loc("[data-input=level]").tap()
    ok("touch port alternative", loc(".caution").is_visible())
    btn("고정값").tap()
    loc("dialog input").fill("INFO")
    btn("연결 적용").tap()
    assert "INFO" in txt("[data-source=level]")
    btn("되돌리기").tap()
    btn("단계 및 작업").tap()
    assert loc(".outlinePane").is_visible()
    loc("[data-job=base]").tap()
    ok("mobile outline select", not loc(".outlinePane").count() and "점검 기준" in txt(".jobTitle"))
    btn("전체 흐름").tap()
    loc(".mapped").last.tap()
    ok("flow jump on touch", "조치 기준 조회" in txt(".jobTitle"))
    loc(".editBar .menuSwitch").tap()
    loc('.rail [aria-label="API 관계"]').tap()
    settle()
    loc(".legendKey").tap()
    loc(".legend .field").tap()
    ok("mobile legend", loc(".node").count() == 32)
    loc(".legendKey").tap()
    loc(".filterBtn").tap()
    loc(".filterBox .text").tap()
    settle()
    assert loc(".node").count() == 23
    go("path/shift/incident")
    loc(".previewNode").tap()
    ok("mobile path query", loc(".pathItem").count() == 3)
    btn("경로 찾기 닫기").tap()
    intact()
    page.close()


def layouts(scope="main"):
    load()
    sizes = [
        (320, 660),
        (360, 800),
        (390, 844),
        (400, 860),
        (430, 910),
        (575, 850),
        (610, 915),
        (689, 768),
        (768, 1024),
        (844, 390),
        (900, 790),
        (980, 740),
        (995, 742),
        (1000, 760),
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
    issues = []
    screens = {
        "main": [
            "map/shift",
            "map/equipment.equipmentId/focus",
            "edit/shift/alert",
            "tools",
            "procedures",
        ],
        "global": ["atlas", "atlas/EMS", "atlas/ems1", "atlas/shared/alarm", "atlas/shared/shared_shift"],
        "explore": [
            "map/shared_shift",
            "map/work001",
            "map/ems1_targets",
            "path/work001/work292",
            "path/work002/work003",
        ],
        "detail": [
            "impact/equipment.equipmentId",
            "impact/ems1_targets.targetId",
            "run/shift/alert",
            "run/shift/events",
            "edit/work292/compare",
        ],
    }[scope]
    for screen in screens:
        go(screen)
        for w, h in sizes:
            page.set_viewport_size({"width": w, "height": h})
            settle(175)
            result = page.evaluate("""()=>{
          const all=s=>[...document.querySelectorAll(s)].filter(el=>el.clientWidth&&getComputedStyle(el).visibility!=='hidden')
          const box=el=>el.getBoundingClientRect()
          const clip=all('.catalogGrid,.action,.summary,.bar,.stageBar,.legend,.editor,.editMode,.authorScroll,.wireBody,.apiLead,.valueLine,.wireSpace,.jobHead,.mapView,.item,.summary,.peek,.editor .segment,.library,.catalogScroll,.group,.info,.bar h1,.wireSpace,.authorInner,.formField,.outScroll,.traceJob,.traceTitle,.traceFooter,.impactOption,.logContent,.ledgerRow,.callTitle,.snapshotLinks,.orgSurface,.orgSurface .crumbTrail,.ledger,.scopeTabs,.areaUsage,.shareUse,.treeJob,.cloudStage,.clusterNode .cloudLabel,.summary .request,.stageBar .sheetPager,.logPanel,.logFoot,.relationTabs,.callInfo,.scaleNote').filter(el=>el.scrollWidth>el.clientWidth+3).map(el=>[el.className||el.tagName,el.scrollWidth-el.clientWidth])
          const rects=all('.disc').map(el=>({...box(el).toJSON(),name:el.parentNode.dataset.node}))
          const labels=all('.node .caption').map(el=>({...box(el).toJSON(),name:el.parentNode.dataset.node}))
          const nicks=all('.stageBar button,.stageBar .searchbox,.zoom,.legend,.legendKey,.peek,.sheetPager,.previewFlag').map(box)
          const overlap=(a,b,margin=0)=>a.x+a.width>b.x+margin&&a.y+a.height>b.y+margin&&b.x+b.width>a.x+margin&&b.y+b.height>a.y+margin
          const n=rects.filter(a=>nicks.some(b=>overlap(a,b,1))).map(e=>e.name)
          const pair=rects.filter((a,i)=>rects.slice(i+1).some(b=>Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2)<(a.width+b.width)/2+1)).map(e=>e.name)
          const l=labels.filter((a,i)=>labels.slice(i+1).some(b=>overlap(a,b,1))||rects.some(b=>overlap(a,b,1))||nicks.some(b=>overlap(a,b,1))).map(e=>e.name)
          const org=all('.cloudLabel,.systemHub,.clusterCore').map(box)
          const bump=org.filter((a,i)=>org.slice(i+1).some(b=>overlap(a,b,1))).length
          const area=all('.chainArea')[0]
          const overflow=area?Math.max(0,area.scrollWidth-area.clientWidth-2):0
          const missing=all('.node.proc').length-all('.node.proc .caption').length
          return {clip,n,pair,l,missing,bump,overflow}
        }""")
            if any(result.values()):
                issues.append((screen, w, h, result))
                if out:
                    page.screenshot(path=out / (screen.replace("/", "-") + "-" + str(w) + ".png"))
            if screen.startswith("edit/"):
                checkline()
            intact()
    for row in issues:
        print(row)
    ok("responsive size matrix " + str(len(sizes) * len(screens)) + " " + scope, not issues)
    page.close()


def extended():
    load()
    btn("필터").click()
    click(".tagrow button >> nth=1")
    btn("완료").click()
    assert loc(".node.proc").count() == 3
    click("[data-node=alarm]")
    ok("filter panel and scope match", loc(".relList .relationRow").count() == 2)
    btn("결과 필드 표시").click()
    click('[data-node="equipment.equipmentId"]')
    ok("scoped field counts", loc(".relation.binding").count() == 3 and loc(".traceLink").count() == 3)
    click(".stageBar .chip")
    ok("show all systems", loc(".relation.binding").count() == 4 and loc(".traceLink").count() == 6)
    go("edit/shift/eq")
    checkline()
    ok("grouped fan-out", loc(".outCard").count() == 2 and "2개 입력에 연결" in txt(".outLane"))
    click(".outCard .wireBody >> nth=0")
    assert loc(".sampleJump").count() == 2
    loc(".sampleJump").last.click()
    assert "발생 알람 조회" in txt(".jobTitle")
    btn("전체 흐름").click()
    btn("연결된 작업만").click()
    ok("show linked tasks only", loc(".flowJob").count() == 6)
    btn("작업 연결").click()
    go("map/shift")
    settle()
    click("[data-node=alarm]")
    btn("목록 보기").click()
    btn("전체 연결").click()
    assert loc(".listEntry").count() == 32
    btn("그래프 보기").click()
    click("[data-node=alarm]")
    btn("선택 중심").click()
    ok("filter and previous selection reset consistently", loc(".node").count() == 7)
    intact()
    page.close()


def global_sizes():
    layouts("global")


def explore_sizes():
    layouts("explore")


def detail_sizes():
    layouts("detail")


def explorer():
    load()
    click('.rail [aria-label="전체 업무"]')
    settle(350)
    ok(
        "300 dots, 3 systems, 15 areas",
        loc(".leafMarks circle").count() == 300
        and loc(".clusterNode").count() == 18
        and "300개" in txt(".navigator .summary"),
    )
    snap("atlas")
    click('[data-atlas="EMS"]')
    settle(550)
    ok("browse system", loc(".leafMarks circle").count() == 100 and loc(".clusterNode").count() == 6)
    loc('[data-atlas="ems1"]').hover()
    page.mouse.wheel(0, -144)
    settle(420)
    ok("wheel into an area", loc(".treeJob").count() == 20 and "일상 점검" in txt(".navigator .summary"))
    loc(".navigator input").fill("진공 펌프")
    ok("scope-aware directory", loc(".directoryEntry").count() == 3)
    click("[data-atlas=work001]")
    settle(385)
    ok("area to API map", loc(".node").count() == 8 and "진공 펌프 정기 점검" in txt(".summary"))
    click(".scopeUp")
    ok("navigate to parent area", loc(".treeJob").count() == 20)
    press("/")
    ok("hierarchy search hotkey", page.evaluate("document.activeElement.id") == "atlasSearch")
    page.keyboard.insert_text("근무조 조회")
    press("Enter")
    settle(310)
    ok(
        "search common tool",
        loc(".node.proc").count() == 12
        and "250" in txt(".relationTabs")
        and loc(".relationRow").count() == 9,
    )
    click('[aria-label="다음 연결"]')
    settle(320)
    ok("page with bounded neighbourhood", "13–24" in txt(".sheetPager") and loc(".node").count() == 13)
    btn("목록 보기").click()
    ok("paged list with 12 procedures", loc(".listEntry").count() == 13)
    btn("그래프 보기").click()
    loc(".listFind input").fill("이벤트 이력 교대 인계")
    ok("search all 250 uses", loc(".relationRow").count() == 1)
    click(".relationRow")
    settle()
    ok(
        "open caller outside current page",
        "다음 근무조 확인" in txt(".jobTitle") and "이벤트 이력 교대 인계" in txt(".editBar"),
    )
    click(".backButton")
    settle(280)
    ok(
        "preserve inspector search and page",
        "이벤트 이력 교대 인계" == loc(".listFind input").input_value() and "13–24" in txt(".sheetPager"),
    )
    go("map/pm")
    click(".relationRow")
    ok("40 calls expanded", loc(".useJobs .listFind").count() == 1)
    loc(".useJobs .listFind input").fill("40호기")
    click(".useJobs button:not(.moreRows,.icon)")
    ok("40th call in editor", "40.1" in txt(".breadcrumbs"))
    go("path/work001/work292")
    ok("global shortest path", "4단계" in txt(".groupTitle >> nth=0") and loc(".onpath").count() == 5)
    go("map/shift")
    settle(300)
    press("=")
    press("=")
    settle()
    ok("semantic detail, minimap", loc(".locator").count() == 1 and loc(".node.field").count() == 9)
    x, y = point("[data-node=shift]")
    loc(".locator").click(position={"x": 33, "y": 38})
    x2, y2 = point("[data-node=shift]")
    ok("minimap reposition", abs(x2 - x) > 12 and abs(y2 - y) > 12)
    press("f")
    ok("fit hides mini map and extra fields", not loc(".locator").count() and loc(".node").count() == 23)
    go("atlas")
    btn("공유 API").click()
    settle(420)
    ok(
        "12 shared tools and 43 relationships",
        loc(".sharing .node.api").count() == 12
        and loc(".sharing .relation").count() == 43
        and loc(".shareUse").count() == 4,
    )
    snap("shared")
    click(".sharing .shareUse >> nth=0")
    ok("actual shared usage", "발생 알람 조회" in txt(".jobTitle"))
    click(".backButton")
    settle(300)
    click(".sharing [data-node=ems1]")
    ok(
        "select area in shared mode",
        loc(".shareItems .relationRow").count() == 7 and "일상 점검" in txt(".sharePanel"),
    )
    click(".sharing .focusBtn")
    settle(345)
    ok("local area focus", loc(".sharing .node").count() == 8)
    click(".sharing .focusBtn")
    settle(360)
    click(".sharing [data-node=shared_shift]")
    ok("tool grouped by area", loc(".areaUsage").count() == 15 and "250개" in txt(".sharePanel"))
    loc(".sharePanel input").fill("진공 펌프 이상 대응")
    ok("find precise consumer", loc(".shareUse").count() == 1)
    btn("작업과 결과 보기").click()
    ok("from usage to personal map", "근무조 조회" in txt(".summary") and "250" in txt(".relationTabs"))
    intact()
    page.close()


def provenance():
    load()
    click(".operationUse [data-rel=equipment] .callInfo")
    ok("API summary", loc(".relationTabs button").count() == 3 and "설비 목록 조회" in txt(".summary h2"))
    click(".relationTabs button >> nth=1")
    click('[data-rel="equipment.equipmentId"]')
    btn("영향 범위 보기").click()
    settle(330)
    ok(
        "six direct and two possible across three procedures",
        loc(".impactOption").count() == 3
        and "6개 작업" in txt(".investigate")
        and "후속 작업 2개" in txt(".investigate"),
    )
    ok(
        "first procedure displays 5 job references and 4 connectors",
        loc(".traceJob").count() == 5
        and loc(".traceWires>path").count() == 4
        and loc(".traceWires>path.possible").count() == 2,
    )
    snap("impact")
    click(".impactOption >> nth=1")
    settle(270)
    ok(
        "independent impact scope",
        loc(".traceJob").count() == 2
        and "후속 검토 0개" in txt(".traceTitle")
        and not loc(".traceWires>path.possible").count(),
    )
    click(".impactOption >> nth=0")
    click("[data-affected=action]")
    ok(
        "downstream input revealed",
        "조치 기준 조회" in txt(".jobTitle") and loc("[data-binding=code].highlighted").count() == 1,
    )
    click(".backButton")
    ok("back to impact", loc(".impactView").is_visible())
    click(".openRun")
    settle(240)
    ok(
        "execution sample, 7 calls",
        loc(".callEvent").count() == 7
        and "2차" in txt(".callTitle")
        and "07:47:02" in txt(".callEndpoint"),
    )
    ok(
        "preserved previous result",
        "AL-2048" in txt(".compareNotice")
        and "AL-2056" in txt(".compareNotice")
        and loc(".usedMark").count() == 2,
    )
    snap("retry")
    click(".results .heading button >> nth=0")
    ok(
        "inspect earlier attempt",
        "1차" in txt(".callTitle") and "07:42:18" in txt(".requestLog .logTitle"),
    )
    click(".compareNotice button")
    ok(
        "old use location",
        "알람 이력 조회" in txt(".callTitle")
        and "AL-2048" in txt(".requestLog")
        and "1차" in txt(".requestLog .snapshotLinks"),
    )
    click(".requestLog .snapshotLinks button")
    ok("historic source jump", "1차" in txt(".callTitle") and "발생 알람 조회" in txt(".callTitle"))
    click(".results .snapshotLinks button >> nth=1")
    ok(
        "later consumption uses new code",
        "W310" in txt(".requestLog")
        and "2차" in txt(".requestLog .snapshotLinks")
        and not loc(".compareNotice").count(),
    )
    click(".requestLog .snapshotLinks button")
    click(".results .keyCell button >> nth=0")
    ok(
        "execution evidence to definition level",
        loc(".impactOption").count() == 2 and "알람 ID" in txt(".impactList .summary"),
    )
    btn("이전 화면").click()
    ok("back to same call", "2차" in txt(".callTitle"))
    btn("작업 설정 열기").click()
    ok("jump from run to job", "발생 알람 조회" in txt(".jobTitle"))
    click(".bindingTabs button >> nth=1")
    ok("field drilldowns for both outputs", loc(".impactJumps button").count() == 2)
    click(".impactJumps button >> nth=1")
    ok(
        "open field impact from selected job",
        "알람 코드" in txt(".impactList .summary") and "교대 전" in txt(".traceTitle"),
    )
    go("edit/work292/compare")
    checkline()
    ok(
        "one routed result out of ten",
        loc(".apiField[data-output]").count() == 1 and "필드 10개" in txt(".allFields"),
    )
    click(".allFields")
    ok("all linked and unlinked fields still accessible", loc(".allFieldEntry").count() == 10)
    click(".allFieldEntry >> nth=2")
    ok("unlinked results in destinations", loc(".destTable .valueLine").count() == 10)
    click(".bindingTabs button >> nth=0")
    click("[data-binding=value]")
    btn("고정값").click()
    loc("dialog input").first.fill("잘못된 값")
    ok("numeric validation", btn("연결 적용").is_disabled() and loc(".caution").count() == 1)
    loc("dialog input").first.fill("71.4")
    btn("연결 적용").click()
    ok("valid value accepted", "71.4" in txt("[data-binding=value]"))
    btn("되돌리기").click()
    ok("typed binding restored", "reading" in txt("[data-binding=value]"))
    go("impact/ems1_targets.targetId")
    ok(
        "four-hop columns are traceable",
        loc(".chainLane").count() == 4 and loc(".impactList input").count() == 1,
    )
    loc(".impactList input").fill("정기 점검")
    ok("impact search", loc(".impactOption").count() == 5)
    intact()
    page.close()


def touch_extra():
    load(390, 844)
    loc(".bar .menuSwitch").tap()
    loc('.rail [aria-label="전체 업무"]').tap()
    settle(320)
    loc("[data-atlas=EMS]").tap()
    loc("[data-atlas=ems1]").tap()
    ok("touch hierarchy", loc(".treeJob").count() == 20)
    loc(".treeJob").nth(1).tap()
    ok("touch area opens procedure", "진공 펌프 정기 점검" in txt(".peek"))
    loc(".peek .btn").tap()
    ok("mobile API connections", "기준 대조" in txt(".jobTitle") and loc(".wires path").count() == 3)
    checkline()
    loc(".allFields").tap()
    ok("tap exposes all ten outputs", loc(".allFieldEntry").count() == 10)
    btn("닫기").tap()
    loc(".backButton").tap()
    go("atlas/shared/alarm")
    loc(".sharing .previewNode").tap()
    ok("shared areas on phone", loc(".shareUse").count() == 4)
    loc(".shareUse").first.tap()
    ok("mobile to specific caller", "발생 알람 조회" in txt(".jobTitle"))
    loc(".bindingTabs button").nth(1).tap()
    loc(".impactJumps button").first.tap()
    ok("tap into impact", "알람 ID" in txt(".impactView .bar"))
    loc(".procChoser").tap()
    loc(".impactOption").last.tap()
    ok(
        "change procedure on narrow screen",
        "이상 알람 대응" in txt(".traceTitle") and not loc(".impactList").count(),
    )
    go("impact/equipment.equipmentId")
    ok("mobile impact steps", loc(".traceJob").count() == 5 and not loc(".traceWires").is_visible())
    snap("impact-mobile")
    loc(".openRun").tap()
    loc(".compareNotice button").tap()
    ok(
        "mobile historical input",
        "AL-2048" in txt(".requestLog") and "알람 이력 조회" in txt(".callTitle"),
    )
    loc(".runMeta .btn").tap()
    loc(".logPanel .callEvent").nth(5).tap()
    ok("mobile retry via events list", "2차" in txt(".callTitle") and "W310" in txt(".results"))
    snap("retry-mobile")
    intact()
    page.close()


def deeplinks():
    starts = [
        ("map/shift", ".summary h2", "교대 전 설비 점검"),
        ("atlas", ".navigator h2", "전체 업무"),
        ("atlas/shared/alarm", ".sharePanel h2", "설비 알람 조회"),
        ("edit/shift/alert", ".jobTitle", "발생 알람 조회"),
        ("edit/regular/maint39", ".breadcrumbs", "40.1"),
        ("impact/equipment.equipmentId", ".traceTitle", "후속 검토 2개"),
        ("run/shift/alert", ".compareNotice", "AL-2048"),
        ("run/shift/alert/1", ".callTitle", "1차"),
        ("map/ems1_targets", ".summary h2", "일상 점검 대상 조회"),
        ("path/shift/incident", ".paths", "함께 사용하는 API"),
        ("map/not-a-node", ".summary h2", "교대 전 설비 점검"),
    ]
    for path, selector, expected in starts:
        load(start=path)
        ok("direct route " + path, expected in txt(selector))
        assert page.evaluate(
            """()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length}"""
        )
        intact()
        page.close()
    load()
    page.emulate_media(reduced_motion="reduce")
    btn("선택 중심").click()
    settle()
    ok("reduced motion", page.evaluate("document.getAnimations().length") == 0)
    click(".focusBtn")
    press("/")
    page.keyboard.insert_text("대상 ID")
    ok(
        "ambiguous keys include producer",
        loc(".matches .foundName small").count() >= 10 and "대상 조회" in txt(".matches"),
    )
    press("Escape")
    intact()
    page.close()


SUITES = {
    case.__name__: case
    for case in [
        map_flow,
        edit_flow,
        mobile,
        extended,
        explorer,
        provenance,
        touch_extra,
        deeplinks,
        layouts,
        global_sizes,
        explore_sizes,
        detail_sizes,
    ]
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--html", type=Path, default=Path(__file__).resolve().parents[2] / "design-mock-54-knowledge.html"
    )
    parser.add_argument(
        "--chromium", help="Use the supplied Chromium executable, or Playwright's default."
    )
    parser.add_argument("--capture", type=Path, help="Optional screenshot folder")
    parser.add_argument(
        "suites", nargs="*", help="Default all. Available suites include " + ", ".join(SUITES)
    )
    args = parser.parse_args()
    if not __debug__:
        parser.error("Enable Python assertions to run these checks")
    if set(args.suites) - SUITES.keys():
        parser.error("Unknown suite")
    html = args.html.read_text(encoding="utf-8")
    out = args.capture
    if out:
        out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=args.chromium)
        try:
            for name in args.suites or SUITES:
                SUITES[name]()
            intact()
            print(
                "PASS",
                len(tests),
                "assertion groups. Browser errors",
                len(errors),
                "external requests",
                len(requests),
            )
        finally:
            b.close()
