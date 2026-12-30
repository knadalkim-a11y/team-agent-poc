"""Local, opt-in paired measurement. Never opens an operator DB or an installed instance.

Run from standalone after building both revisions:
python -m tests.measure_flow96 --baseline /path/to/old/standalone --pairs 20 --output measurements.jsonl
For all 79 hand-offs in the manual procedure, add --cases long --moves 79.
Use --cases short to compare the same confirmation steps in a three-stage procedure.
Use --cases linked to include one built-in equipment status read per stage.
Optional --network 10 20 limits each new session to 10 Mbps and 20 ms latency.
"""

import argparse
import json
import shutil
import statistics
import tempfile
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import sync_playwright

from ees import starters

from . import test_browser as ui

CONTEXT = {"viewport": {"width": 1366, "height": 768}, "locale": "ko-KR", "timezone_id": "Asia/Seoul"}
STAGES = {"short": 3, "long": 40, "linked": 40}
TITLES = {
    "normal": "설비 이상 점검",
    "short": "정기 보전 점검 3단계",
    "long": "정기 보전 점검 40단계",
    "linked": "상태 조회 포함 40단계",
}

# Start at navigation or a browser click. Stop only when the expected content
# has been committed and the browser has had two animation frames to paint.
OBSERVER = """
const title = __TITLE__, sequential = __SEQUENTIAL__
performance.setResourceTimingBufferSize(2000)
window.timeResult = (selector, text) => {
  window.measured = new Promise(resolve => {
    let pressed
    const start = () => {
      const origin = selector ? performance.now() : 0
      function ready() {
        if (selector) {
          const match = document.querySelector(selector)
          return match && (!text || match.textContent.includes(text))
            && (!selector.includes('.toolbar79') || document.querySelector('.mapInner79 [data-target] .nodeHeader79'))
        }
        return document.querySelector('.bookTitle')?.textContent.trim() === title
          && (sequential ? document.querySelector('.publishedPaths [data-task],.taskStep')
            : document.querySelectorAll('.quickGraph84 [data-task]').length === 5)
          && document.querySelector('.bar button')
      }
      const check = () => {
        if (!ready()) return
        observer.disconnect()
        const dom = performance.now() - origin
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const now = performance.now()
          const result = {dom, frame: now - origin}
          if (pressed !== undefined) result.fromPress = now - pressed
          resolve(result)
        }))
      }
      const observer = new MutationObserver(check)
      observer.observe(document, {subtree:true, childList:true, characterData:true, attributes:true,
        attributeFilter:['aria-label','data-mode','class']})
      check()
    }
    if (!selector) return start()
    // Track the whole gesture too. Static editor files can load before click.
    if (selector.includes('.toolbar79')) {
      window.addEventListener('pointerdown', () => { pressed = performance.now() }, {once:true, capture:true})
    }
    window.addEventListener('click', start, {once:true, capture:true})
  })
}
window.timeResult()
"""
SETTLE = """async () => {
    await document.fonts.ready
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
}"""


def signed_in(browser, server):
    context = browser.new_context(**CONTEXT)
    page = context.new_page()
    page.goto(server.origin)
    ui.login(page, ui.ADMIN, server.password)
    page.locator(".library .jump").filter(has_text=TITLES["normal"]).first.wait_for()
    return context, page


@contextmanager
def pair(browser, baseline, root, cases):
    """Clone a stopped synthetic database so IDs and published versions match."""
    servers = {}
    seed = ui.Server(root)
    try:
        seed.start()
        context, page = signed_in(browser, seed)
        work = ui.inspect(page, "workspace?system_id=EMS")["workflows"]
        keys = {"normal": next(item["id"] for item in work if item["name"] == TITLES["normal"])}
        for case, count in STAGES.items():
            if case not in cases:
                continue
            status = starters._link("state", {"device": {"constant": "EQ-0007"}}) if case == "linked" else None
            keys[case] = ui.publish_fixture(page, TITLES[case], count, sequential=True, first_connection=status)
        context.close()
        seed.stop()
        for label, project in (("before", baseline), ("after", ui.ROOT)):
            directory = root / label
            directory.mkdir()
            server = ui.Server(directory)
            server.data = shutil.copytree(seed.data, directory / "fixture")
            server.password = seed.password
            servers[label] = server
            with patch.object(ui, "ROOT", project):
                server.start()
            context, _ = signed_in(browser, server)
            server.session = context.storage_state()
            context.close()
        yield servers, keys
    finally:
        seed.stop()
        for server in servers.values():
            server.stop()


def elapsed(page):
    return page.evaluate("""() => Promise.race([window.measured,
        new Promise((_,reject) => setTimeout(() => reject(Error('No matching screen')), 15000))])""")


def click(page, locator, selector, text=""):
    page.evaluate("args => window.timeResult(...args)", [selector, text])
    locator.first.click()
    return elapsed(page)


def resources(page):
    return page.evaluate("""() => {
      const parts = performance.getEntriesByType('resource')
      function sum(ext) {
        const files = parts.filter(r => new URL(r.name).pathname.endsWith(ext))
        return {requests:files.filter(r => r.transferSize).length,
                raw:files.reduce((n,r) => n + r.decodedBodySize,0),
                bytes:files.reduce((n,r) => n + (r.transferSize ? r.encodedBodySize : 0),0)}
      }
      return {css:sum('.css'),js:sum('.js')}
    }""")


def measure(browser, server, key, case, moves, network):
    sequential = case in STAGES
    job_count = 2 * STAGES[case] if sequential else 5
    context = browser.new_context(storage_state=server.session, **CONTEXT)
    page = context.new_page()
    page.set_default_timeout(15000)
    if network:
        mbps, latency = network
        cdp = context.new_cdp_session(page)
        cdp.send("Network.enable")
        cdp.send(
            "Network.emulateNetworkConditions",
            {
                "offline": False,
                "latency": latency,
                "downloadThroughput": mbps * 125_000,
                "uploadThroughput": mbps * 125_000,
            },
        )
    errors = []
    page.on("pageerror", lambda _: errors.append("page error"))

    def watch(request):
        if not request.url.startswith((server.origin + "/", "data:", "blob:")):
            errors.append("unexpected origin")
        elif request.method == "POST":
            # Only the temporary test server's saved draft can be executed.
            data = request.post_data_json
            read = request.url == server.origin + "/api/trial" and data.get("workflow_id") == key
            run = request.url == server.origin + "/api/command" and data.get("action") in {
                "try_open",
                "execute_job",
                "review_job",
            }
            if not data.get("try_window") or not (read or run):
                errors.append("unexpected write")

    page.on("request", watch)
    page.add_init_script(
        OBSERVER.replace("__TITLE__", json.dumps(TITLES[case])).replace("__SEQUENTIAL__", json.dumps(sequential))
    )

    def button(scope, name):
        return page.locator(scope).get_by_role("button", name=name, exact=True)

    row = {}
    try:
        for load in ("cold", "warm"):
            if load == "warm":
                page.goto("about:blank")
            page.goto(f"{server.origin}/procedures?id={key}&v=1", wait_until="commit")
            row[load] = elapsed(page)
            page.evaluate(SETTLE)
            page.wait_for_load_state("load")
            row[load + "Res"] = resources(page)
        row["nodes"] = page.locator(".publishedPaths [data-task]").count()
        if not sequential:
            if page.locator(".quickGraph84 .inspect91").count() != 3:
                button(".publishedPaths", "API 펼치기").click()
                page.locator(".quickGraph84 .inspect91").nth(2).wait_for()
            row["details"] = click(
                page, page.locator("[data-task=collect] .jobResult91"), ".readout91[data-mode=job]", "실행 전"
            )
            page.evaluate(SETTLE)
        start = ".toolbar79 :is(.runDraft, .simulate80)"
        row["edit"] = click(page, button(".bar", "편집"), start)
        page.locator(start).wait_for()
        page.evaluate(SETTLE)
        row["editRes"] = resources(page)
        row["editNodes"] = page.locator(".mapInner79 [data-target]").count()
        assert row["nodes"] == row["editNodes"] == job_count
        current = page.locator(".runDraft").count()
        panel = ".editorExecution .whole89" if current else ".trial81"
        launch = "전체 실행" if current else "전체 절차 시험"
        row["panel"] = click(page, page.locator(start), panel, launch)
        page.evaluate(SETTLE)
        if current and not sequential:
            page.locator(panel).get_by_label("설비 ID", exact=True).fill("EQ-0007")
        row["engine"] = "saved-draft" if current else "legacy-simulation"
        row["run"] = click(page, button(panel, launch), panel, "담당자 확인 대기" if current else "다시 시험")
        if sequential:
            row["moves"] = []
            for i in range(1, min(job_count, moves + 1)):
                n, label = i // 2 + 1, "판정" if i % 2 else "이력"
                title = f"{n}.{i % 2 + 1} {n}구역 보전 {label}"
                target = ".editorExecution .whole89" if current else ".trial81 .detail78 h3"
                row["moves"].append(click(page, button(panel, "확인 완료"), target, title))
        assert not errors, errors
        return row
    finally:
        context.close()


def report(case, rows):
    for side in ("before", "after"):
        data = [r[side] for r in rows]
        print(case, side, len(rows), "pairs", flush=True)
        print("  execution engine:", data[0]["engine"])
        for key in ("cold", "warm", "details", "edit", "panel", "run", "moves"):
            if key not in data[0]:
                continue
            series = (
                [statistics.median(v["frame"] for v in row[key]) for row in data]
                if key == "moves"
                else [row[key]["frame"] for row in data]
            )
            p90 = statistics.quantiles(series, n=10, method="inclusive")[8]
            print(f"  {key} p50={statistics.median(series):.1f}ms p90={p90:.1f}ms")
        print(f"  edit from pointerdown p50={statistics.median(r['edit']['fromPress'] for r in data):.1f}ms")
        print("  cold CSS decoded bytes", statistics.median(r["coldRes"]["css"]["raw"] for r in data))
        for metric in ("requests", "bytes"):
            cold = [sum(part[metric] for part in r["coldRes"].values()) for r in data]
            editor = [sum(part[metric] for part in r["editRes"].values()) for r in data]
            print(
                f"  JS + CSS {metric}: cold {statistics.median(cold)}, warm through edit {statistics.median(editor)}"
            )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--pairs", type=int, default=20)
    parser.add_argument(
        "--moves", type=int, default=4, help="maximum hand-offs to measure per sequential procedure (1–79)"
    )
    parser.add_argument("--cases", nargs="+", choices=tuple(TITLES), default=["long", "normal"])
    parser.add_argument("--network", type=int, nargs=2, metavar=("MBPS", "LATENCY_MS"))
    args = parser.parse_args()
    if args.network and (args.network[0] <= 0 or args.network[1] < 0):
        parser.error("Network speed must be positive, latency must not be negative.")
    if not 1 <= args.moves <= 79:
        parser.error("--moves must be between 1 and 79.")
    old = args.baseline.resolve()
    if args.pairs < 2 or not ui.CHROME or old == ui.ROOT:
        parser.error("Provide two different builds, EES_CHROMIUM and at least two pairs.")
    for folder in (old, ui.ROOT):
        if not (folder / "web/dist/index.html").is_file():
            parser.error(f"Build the web client in {folder} first.")
    with (
        args.output.open("x", encoding="utf-8") as log,
        tempfile.TemporaryDirectory() as temp,
        sync_playwright() as pw,
    ):
        browser = pw.chromium.launch(executable_path=ui.CHROME, headless=True)
        with pair(browser, old, Path(temp), args.cases) as (servers, keys):
            for case in args.cases:
                rows = []
                for i in range(-1, args.pairs):
                    row = {"case": case, "i": i, "network": args.network}
                    for side in ("before", "after") if i % 2 == 0 else ("after", "before"):
                        row[side] = measure(browser, servers[side], keys[case], case, args.moves, args.network)
                    if i >= 0:  # a single unrecorded warm-up pair
                        rows.append(row)
                        print(json.dumps(row), file=log, flush=True)
                    print(
                        case,
                        i,
                        "edit ms",
                        *(round(row[t]["edit"]["frame"]) for t in ("before", "after")),
                        flush=True,
                    )
                report(case, rows)
        browser.close()


if __name__ == "__main__":
    main()
