"""Offline browser checks for the procedure atlas, handoffs and API perspective."""

import argparse
from collections import Counter
import json
import math
from pathlib import Path
import subprocess

import verify_offline as h
from verify_offline import choose, click, expect_hash, finish, go, load, loc, ok, press, route, settle, snap, txt

# Reconstruct the expected graph from source procedures and published handoff rules.
# Avoid deriving expected counts or endpoints from the atlas projection or layout.
SOURCE = """
import {ALL_PROCEDURES} from './model/model.js'
import {rules} from './model/business.js'
import {subjectEvidence} from './semantics.js'
const procs = Object.values(ALL_PROCEDURES).map(p => [p.id, {
  name:p.name, system:p.system, area:p.area, purposes:p.purposes || [p.category],
  equipment:subjectEvidence(p).find(t => t.id === 'equipment')?.status,
  jig:subjectEvidence(p).find(t => t.id === 'jig')?.status
}])
console.log(JSON.stringify({procs:Object.fromEntries(procs), rules}))
"""


def fixtures():
    raw = subprocess.check_output(["node", "--input-type=module", "-e", SOURCE], cwd=h.ROOT)
    info = json.loads(raw)
    global procs, gates, links, cross
    procs = info["procs"]
    gates = {rule["id"]: rule for rule in info["rules"]}
    assert len(procs) == 300 and len(gates) == len(info["rules"])
    links = {key: {r["from"], r["to"]} for key, r in gates.items()}
    cross = {key for key, pair in links.items() if len({procs[p]["system"] for p in pair}) > 1}


def neighbors(ids):
    return set(ids).union(*(pair for pair in links.values() if pair.intersection(ids)))


def attrs(selector, name):
    return loc(selector).evaluate_all("(nodes, name) => nodes.map(n => n.getAttribute(name))", name)


def check_graph(ids, permitted=None):
    settle()
    ids = set(ids)
    observed = attrs(".a-procedure", "data-hit")
    assert Counter(observed) == Counter(ids), (route(), len(ids), len(observed), sorted(ids ^ set(observed))[:5])
    valid = set(gates) if permitted is None else set(permitted)
    inside = {k for k in valid if links[k] <= ids}
    wires = attrs(".a-wire:not(.member)", "data-edge")
    assert Counter(wires) == Counter(inside), (route(), sorted(inside ^ set(wires))[:6])
    titles = loc(".a-wire .a-target title").all_text_contents()
    expected = [
        f"{procs[r['from']]['name']} → {procs[r['to']]['name']} · {r['condition']}"
        for key, r in gates.items() if key in inside
    ]
    assert Counter(titles) == Counter(expected), (route(), "incorrect gate labels or direction")
    if loc(".a-counts").count():
        assert int(txt(".a-counts span b")) == len(ids)
        total = sum(bool(links[k] & ids) for k in valid)
        assert int(txt(".a-counts button b")) == total


def open_index():
    loc(".a-counts button:visible, .a-openIndex:visible").first.click()
    loc(".a-index").wait_for()


def featured():
    reviewed_jigs = {k for k, p in procs.items() if p.get("jig") == "reviewed"}
    expected = {"transfer", "shift", "incident", "anomaly", "analysis", "regular"} | reviewed_jigs
    assert len(expected) == 14
    for width, height in [(1440, 900), (390, 844)]:
        load(width, height, start="")
        check_graph(expected)
        assert set(attrs(".a-subject63", "data-hit")) == {"subject-equipment", "subject-jig"}
        memberships = {
            f"subject-{role}/{pid}"
            for role in ("equipment", "jig")
            for pid in expected if procs[pid].get(role) == "reviewed"
        }
        assert Counter(attrs(".a-wire.member", "data-edge")) == Counter(memberships)
        assert not h.page.evaluate(GEOMETRY)
        snap(f"atlas-{width}-featured")
        loc(".a-switch63 button").last.click()
        expect_hash("atlas/all")
        check_graph(procs)
        loc(".a-switch63 button").first.click()
        expect_hash("atlas/featured")
        check_graph(expected)
        for role in ["jig", "equipment"]:
            selector = f"[data-hit=subject-{role}]"
            click(selector)
            reviewed = {k for k, p in procs.items() if p.get(role) == "reviewed"}
            check_graph(reviewed)
            assert set(attrs(".a-wire.member", "data-edge")) == {f"subject-{role}/{k}" for k in reviewed}
            click(selector)
            expect_hash("atlas/featured")
            check_graph(expected)
        finish()
    ok("Default map, explicit full and representative maps, and reviewed subjects on desktop and mobile")


def overview():
    load(start="atlas/all")
    assert attrs(".sLenses [data-lens]", "data-lens") == ["atlas", "home", "apis"]
    assert attrs(".sLenses [aria-current]", "data-lens") == ["atlas"]
    check_graph(procs)
    assert loc(".a-groupName").count() == len({p["area"] for p in procs.values()})
    expected_memberships = {p["area"] + "/" + i for i, p in procs.items()}
    assert Counter(attrs(".a-wire.member", "data-edge")) == Counter(expected_memberships)
    snap("atlas-all")
    click(".a-routes")
    assert not loc(".a-target").count() and loc(".a-wire.member").count() == len(procs)
    click(".a-routes")
    open_index()
    assert Counter(loc(".a-bridge b").all_text_contents()) == Counter(g["condition"] for g in gates.values())
    loc(".a-index .a-tabs button").last.click()
    assert Counter(loc(".a-bridge b").all_text_contents()) == Counter(p["name"] for p in procs.values())
    loc(".a-bridge").filter(has_text=procs["shift"]["name"]).first.click()
    assert txt(".a-inspect h2") == procs["shift"]["name"]
    assert "T017" in txt(".a-resume") and "알람 이력 조회" in txt(".a-resume")
    choose("단계와 작업")
    assert loc(".a-steps details").count() >= 3 and loc(".a-steps button").count() == 12
    loc(".a-steps details").nth(1).locator("summary").click()
    snap("atlas-steps")
    loc(".a-steps button").filter(has_text="발생 알람 조회").click()
    expect_hash("procedures/shift/alert")
    assert "2.2" in txt(".bOpTop h3")
    ok(f"{len(procs)} procedures, all area memberships, both indexes and a direct jump to job 2.2")
    finish()


def handoffs():
    load(start="atlas/all")
    click("[data-lens=home]")
    expect_hash("home/all")
    linked = set().union(*links.values())
    check_graph(linked)
    assert not loc(".a-wire.member").count()
    assert loc(".a-index .a-bridge").count() == len(gates)
    snap("atlas-linked")
    gate = gates["shift-incident"]
    loc(".a-bridge").filter(has_text=gate["condition"]).click()
    expect_hash("home/shift/shift-incident")
    direct = neighbors({"shift"})
    check_graph(direct)
    assert txt(".a-proof strong") == gate["condition"]
    assert "INC-07" in txt(".a-proof") and "판단 작업" in txt(".a-gateSteps")
    snap("atlas-condition")
    choose("한 단계 더")
    check_graph(neighbors(direct))
    assert len(neighbors(direct)) > len(direct)
    choose("직접 연결")
    check_graph(direct)
    loc(".a-gateSteps button").last.click()
    expect_hash("home/incident")
    assert txt(".a-inspect h2") == procs["incident"]["name"]
    loc(".a-ruleList button").filter(has_text=gate["condition"]).click()
    loc(".a-gateSteps button").first.click()
    expect_hash("procedures/shift/" + gate["job"])
    ok(f"{len(linked)} linked procedures, {len(gates)} conditions, two-hop expansion and original judgment")
    finish()


def api():
    load(start="atlas/all")
    check_graph(procs)
    click(".a-groupName[data-hit=ems1]")
    expect_hash("atlas/ems1")
    click(".a-procedure[data-hit=shift]")
    expect_hash("atlas/ems1/shift")
    loc(".a-inspect .a-tabs button").last.click()
    item = loc(".a-apiList > div").filter(has_text="설비 알람 조회")
    item.locator("button").last.click()
    expect_hash("atlas/all")
    check_graph({"transfer", "shift", "anomaly", "incident"})
    assert "설비 알람 조회" in txt(".a-chips")
    click(".a-chips button")
    check_graph(procs)
    go("atlas/ems1/shift")
    loc(".a-inspect .a-tabs button").last.click()
    item.locator("button").first.click()
    expect_hash("apis/shift/alert")
    assert attrs(".sLenses [aria-current]", "data-lens") == ["apis"]
    assert loc(".wm-node").count() > 1
    snap("atlas-apis")
    click("[data-lens=atlas]")
    loc(".a-space").wait_for()
    ok("A shared API narrows the procedure set without adding a handoff")
    finish()


def direction():
    # A common destination does not turn other incoming work into a successor.
    load(start="home/regular")
    check_graph({"regular", "analysis"})
    choose("한 단계 더")
    check_graph({"regular", "analysis", "incident"})
    choose("후속만")
    check_graph({"regular", "analysis"})
    choose("모든 연결")
    check_graph({"regular", "analysis", "incident"})
    go("home/analysis")
    choose("한 단계 더")
    choose("선행만")
    check_graph({"analysis", "regular", "incident", "shift", "anomaly"},
                {"regular-analysis", "incident-analysis", "shift-incident", "anomaly-incident"})
    ok("Two-hop traversal respects direction, convergent gates and reverse routes")
    finish()


def positions():
    load(start="apis/regular")
    source = loc(".wm-sources").filter(has=h.page.locator("[data-source=constant]"))
    assert "1곳" in source.locator("[data-source=result]").inner_text()
    assert "39곳" in source.locator("[data-source=constant]").inner_text()
    source.locator("summary").click()
    assert source.locator(".wm-sourceRows button").count() == 39
    source.locator(".wm-sourceRows button").last.click()
    expect_hash("apis/regular/maint39")
    assert "EQP-1040" in txt(".wm-selectedInput")
    go("apis/shift/alert")
    assert loc(".wm-bind").count() == 4 and not loc(".wm-bind .v-used").count()
    choose("실제로 쓴 입력 보기")
    expect_hash("apis/shift/alert/used")
    assert "R041" in txt(".v-mapProof")
    received = " ".join(loc(".wm-bind .v-used").all_text_contents())
    assert "W310" in received and "AL-2048" in received
    loc(".v-mapProof button").last.click()
    expect_hash("history/R041/alert/2")
    assert "W310" in txt(".v-results")
    ok("API dependencies include all 40 positions and distinguish configuration from R041")
    finish()


def search():
    load(start="atlas/all")
    press("/")
    query = loc(".a-query input")
    query.fill("no-such-job-63")
    assert "검색 결과가 없습니다" in txt(".a-finder")
    query.fill("교대전설비점검")
    query.press("Enter")
    expect_hash("atlas/ems1/shift")
    click(".a-search")
    query.fill("설비 알람 조회")
    query.press("ArrowDown")
    assert "2.2" in txt(".a-results [aria-pressed=true]")
    query.press("Enter")
    expect_hash("procedures/shift/alert")
    go("atlas/all")
    click(".a-search")
    query.fill("긴급대응필요")
    query.press("Enter")
    expect_hash("home/shift/shift-incident")
    click(".a-search")
    query.fill("AL-2048")
    query.press("Enter")
    expect_hash("history/R041/alert/1")
    assert "AL-2048" in txt(".v-results")
    ok("Keyboard search, no matches, procedure, API use, condition and a historical value")
    finish()


def filters():
    load(start="atlas/all")
    loc(".a-bar [aria-label='전체 시스템']").select_option("EMS")
    expect_hash("atlas/EMS")
    check_graph(k for k, p in procs.items() if p["system"] == "EMS")
    loc(".a-bar [aria-label='전체 영역']").select_option("ems1")
    expect_hash("atlas/ems1")
    area = {k for k, p in procs.items() if p["area"] == "ems1"}
    check_graph(area)
    assert not loc(".a-wire.member").count()
    for goal in ["ops", "incident", "setup"]:
        click(".a-legend [data-goal=" + goal + "]")
        selected = {k for k in area if goal in procs[k]["purposes"]}
        assert {"work006", "work014"} <= selected
        check_graph(selected)
    click(".a-clear")
    expect_hash("atlas/all")
    check_graph(procs)
    click(".a-controls")
    loc(".a-filterDialog [aria-label='모든 대상']").select_option("equipment")
    click(".a-filterDialog footer .primary")
    equipment = {k for k, p in procs.items() if p.get("equipment")}
    reviewed = {k for k in equipment if procs[k]["equipment"] == "reviewed"}
    assert reviewed and reviewed < equipment
    check_graph(equipment)
    assert f"검토 후보 {len(equipment - reviewed)}개" in txt(".a-chips")
    click(".a-controls")
    loc(".a-subjectNote input").check()
    click(".a-filterDialog footer .primary")
    check_graph(reviewed)
    click(".a-clear")
    click(".a-controls")
    loc(".a-filterDialog [aria-label='모든 절차']").select_option("cross")
    click(".a-filterDialog footer .primary")
    check_graph(set().union(*(links[k] for k in cross)), cross)
    click(".a-controls")
    loc(".a-filterDialog [aria-label='모든 절차']").select_option("isolated")
    click(".a-filterDialog footer .primary")
    isolated = set(procs) - set().union(*links.values())
    check_graph(isolated)
    choose("목록 보기")
    assert loc(".a-row:not(.head)").count() == len(isolated)
    assert loc(".a-row button:disabled").count() == len(isolated)
    choose("지도 보기")
    check_graph(isolated)
    ok("System, area, purpose, proposed and reviewed role, cross-system and isolated filters")
    finish()


def paths():
    return loc(".a-wire").evaluate_all("""lines => Object.fromEntries(lines.map(line =>
        [line.dataset.edge, line.firstElementChild.getAttribute("d")]))""")


def coords(node):
    return node.evaluate("el => [parseFloat(el.style.left),parseFloat(el.style.top)]")


def drag():
    load(start="atlas/all")
    check_graph(procs)
    before = paths()
    # Only start from a genuine hit target, clear of labels and controls.
    targets = loc(".a-procedure").evaluate_all("""nodes => nodes.flatMap(el => {
      const r = el.querySelector("i").getBoundingClientRect()
      const x = r.x + r.width / 2, y = r.y + r.height / 2
      return el.contains(document.elementFromPoint(x, y)) ? [[el.dataset.hit, x, y]] : []
    })""")
    linked = set().union(*links.values())
    key, x, y = next(row for row in targets if row[0] in linked)
    expected_changes = {g for g, endpoints in links.items() if key in endpoints}
    expected_changes.add(procs[key]["area"] + "/" + key)
    button = loc(f".a-procedure[data-hit='{key}']")
    origin = coords(button)
    mouse = h.page.mouse

    def move(abort=False):
        mouse.move(x, y)
        mouse.down()
        mouse.move(x + 42, y + 29, steps=6)
        if abort:
            press("Escape")
        mouse.up()
        settle()

    move()
    changed = paths()
    assert route() == "#atlas/all" and math.dist(origin, coords(button)) > 40
    assert changed.keys() == before.keys()
    assert {g for g in before if before[g] != changed[g]} == expected_changes
    click(".a-tools [aria-label='이동 취소']")
    assert paths() == before
    move(abort=True)
    assert paths() == before
    button.focus()
    press("Shift+ArrowRight")
    assert abs(coords(button)[0] - origin[0] - 24) < 0.1
    click(".a-tools [aria-label='배치 복원']")
    assert paths() == before
    click(".a-tools [aria-label='확대']")
    assert "125%" in txt(".a-tools") and paths() != before
    click(".a-tools [aria-label='화면 맞춤']")
    assert paths() == before
    ok("Pointer drag moves just the linked paths, Escape, undo, keyboard movement, zoom and fit")
    finish()


GEOMETRY = """() => {
  const issues = []
  const stage = document.querySelector('.a-atlas')
  if (stage.clientWidth < stage.closest('main').clientWidth - 2)
    issues.push(['atlas width', stage.clientWidth, stage.closest('main').clientWidth])
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page width')
  for (const el of document.querySelectorAll(
    '.a-atlas, .a-frame, .a-bar, .a-legend, .a-viewport, .a-space, .a-inspect, .a-dock, ' +
    '.a-filterDialog, .a-finder, .a-query, .a-panelTop, .a-tools, .sHeader'
  )) {
    if (!el.checkVisibility({visibilityProperty:true})) continue
    const r = el.getBoundingClientRect()
    if (r.left < -2 || r.right > innerWidth + 2 || r.top < -2 || r.bottom > innerHeight + 2)
      issues.push([el.className, 'outside viewport', r.x, r.y, r.width, r.height])
    if (el.matches('.a-space') && (r.width < 225 || r.height < 145))
      issues.push(['small canvas',r.width,r.height])
    if (el.scrollWidth > el.clientWidth + 3 && getComputedStyle(el).overflowX === 'visible')
      issues.push([el.className, 'width', el.scrollWidth - el.clientWidth])
  }
  for (const el of document.querySelectorAll('.a-procedure')) {
    const x = parseFloat(el.style.left), y = parseFloat(el.style.top)
    const frame = el.closest('.a-space')
    if (!Number.isFinite(x + y) || x < 0 || y < 0 || x > frame.clientWidth || y > frame.clientHeight)
      issues.push([el.dataset.hit, 'invalid position', x, y])
  }
  return issues
}"""


def screens():
    issues = []
    sizes = [(320, 568), (390, 844), (768, 1024), (1024, 768), (1440, 900)]

    def audit(label):
        settle()
        found = h.page.evaluate(GEOMETRY)
        if found:
            issues.append((width, label, found[:4]))
        snap(f"atlas-{width}-{label}")

    load(start="atlas/all")
    for width, height in sizes:
        h.page.set_viewport_size({"width": width, "height": height})
        go("atlas/all")
        check_graph(procs)
        audit("map")
        click(".a-controls")
        loc(".a-filterDialog").wait_for()
        audit("filter")
        press("Escape")
        click(".a-search")
        loc(".a-finder").wait_for()
        audit("search")
        press("Escape")
        open_index()
        audit("index")
        loc(".a-index .a-bridge").filter(has_text=gates["shift-incident"]["condition"]).click()
        expect_hash("home/shift/shift-incident")
        loc(".a-proof").wait_for()
        audit("condition")
        go("atlas/ems1/shift")
        loc(".a-inspect").wait_for()
        audit("detail")
        h.intact()
    finish()
    for issue in issues[:12]:
        print(issue)
    ok(f"Map, filters, search, index, gate and detail at {len(sizes)} sizes", not issues)


def run():
    suites = {f.__name__: f for f in [featured, overview, handoffs, direction, api, positions, search, filters, drag, screens]}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, default=h.DEFAULT_HTML)
    parser.add_argument("--chromium")
    parser.add_argument("--capture", type=Path)
    parser.add_argument("suites", nargs="*", help=", ".join(suites))
    args = parser.parse_args()
    if not __debug__ or set(args.suites) - suites.keys():
        parser.error("Unknown suite or assertions disabled")
    fixtures()
    with h.session(args.html, args.chromium, args.capture):
        for name in args.suites or suites:
            print("Checking", name, flush=True)
            suites[name]()
    print("PASS", len(h.tests), "groups, 0 browser errors, 0 external requests")


if __name__ == "__main__":
    run()
