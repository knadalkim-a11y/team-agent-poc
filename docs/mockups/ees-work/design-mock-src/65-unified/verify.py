"""Offline checks for the comparison HTML. Run from the repository with PYTHONPATH=standalone."""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from tests.test_browser import CHROME, audit

HTML = Path(__file__).resolve().parents[2] / "design-mock-65-unified.html"
# Route interception supplies the HTML bytes even when the local browser disallows file://.
DOCUMENT = "http://127.0.0.1:39065/review.html"
ROUTES = {
    "guide": "/procedures?id=shift&v=3&job=alert",
    "map": "/map",
    "apis": "/map?view=apis&id=shift&job=alert&v=3&detail=1",
    "tools": "/tools?tool=alarm&id=shift&v=3&job=alert",
    "record": "/records?run=r14&job=alert",
    "gsop": "/procedures?id=shift&job=alert&reader=1",
    "long": "/procedures?id=regular&v=2&job=check39",
}


def verify(browser, path, capture, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        locale="ko-KR",
        timezone_id="Asia/Seoul",
        offline=True,
        has_touch=width < 768,
        reduced_motion="reduce",
    )
    errors = []
    page.set_default_timeout(8000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on(
        "console",
        lambda event: errors.append(event.text) if event.type == "error" else None,
    )
    page.on(
        "request",
        lambda request: (
            errors.append(request.url[:100])
            if not request.url.startswith(("blob:", "data:"))
            and request.url != DOCUMENT
            else None
        ),
    )
    page.route(
        DOCUMENT,
        lambda route: route.fulfill(path=path, content_type="text/html; charset=utf-8"),
    )
    page.goto(DOCUMENT)
    loc = page.locator

    def button(label, scope="body"):
        loc(scope).get_by_role("button", name=label, exact=True).first.click()

    def ready():
        loc("main[aria-busy=false]").wait_for()
        page.evaluate("document.fonts.ready")
        page.evaluate(
            "() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))"
        )

    def go(name):
        page.goto(DOCUMENT + "#" + ROUTES[name])
        ready()

    def shot(name):
        page.mouse.move(2, 2)
        ready()
        audit(page, name)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            width,
            name,
        )
        if capture and width in (390, 1440):
            page.screenshot(path=capture / f"{name}-{width}.png", animations="disabled")
        assert not errors, errors

    def choose(version):
        position = page.url
        loc(f'#comparison button[value="{version}"]').click()
        expect(loc("#comparison [aria-pressed=true]")).to_have_attribute(
            "value", str(version)
        )
        assert page.url == position

    ready()
    expect(loc(".taskTitle")).to_contain_text("발생 알람 조회")
    shot("guide")
    choose(63)
    if width == 1440:
        shot("guide63")
    choose(65)
    button("필드명")
    expect(loc(".flowAxis")).to_contain_text("minLevel")
    choose(63)
    expect(loc(".flowAxis")).to_contain_text("equipmentId")
    choose(65)
    button("표시명")
    if width == 1440:
        button("업무 흐름")
        shot("connections")
        button("API 관계", ".bar")
        shot("apis")
        edges = loc(".edgeRow")
        expect(edges.locator(".edgeKind")).to_have_text(
            ["입력", "입력", "전달", "전달"]
        )
        expect(edges.locator("small")).to_have_text(
            ["설비 ID", "최소 등급 → 알람 등급", "알람 ID", "알람 코드"],
            use_inner_text=True,
        )
        assert loc(".nodeDetail").evaluate("el=>el.scrollHeight===el.clientHeight")
        expect(loc(".wire[data-direction=in]")).to_have_count(2)
        expect(loc(".wire[data-direction=out]")).to_have_count(2)
        choose(63)
        expect(loc(".edgeKind:visible")).to_have_count(0)
        shot("apis63")
        page.keyboard.press("Alt+2")
        expect(loc("html")).to_have_attribute("data-edition", "65")
        edges.first.click()
        expect(loc(".nodeDetail")).to_contain_text("1.2 점검 설비 조회")
        loc(".nodeDetail .edgeRow").filter(has_text="발생 알람 조회").click()
        expect(edges).to_have_count(4)
        node = loc('button[data-node="j:alert"]')
        box = node.bounding_box()
        start = box["x"]
        page.mouse.move(start + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down()
        page.mouse.move(start + 140, box["y"] - 105, steps=10)
        page.mouse.up()
        moved = node.bounding_box()["x"]
        assert moved > start + 55
        choose(63)
        assert abs(node.bounding_box()["x"] - moved) < 1
        choose(65)
        button("이동 취소")
        assert abs(node.bounding_box()["x"] - start) < 1
        node.press("ArrowRight")
        assert node.bounding_box()["x"] >= start + 7
        node.press("Control+z")
        assert abs(node.bounding_box()["x"] - start) < 1
        button("확대")
        expect(loc(".mapCanvas .controls")).to_contain_text("125%")
        button("한눈에 보기")
        button("절차 열기", ".mapDetail")
        loc(".flowMain").click()
        shot("tools")
        button("도구 관계도")
        shot("tool-graph")
        button("도구 정보")
        button("도구 등록")
        choose(63)
        choose(65)
        shot("tool-register")
        button("닫기", "dialog")
        loc('[data-space="records"]').click()
        shot("ledger")
        loc("button.logRow").last.click()
        loc(".receiptIndex button").filter(has_text="발생 알람 조회").click()
        shot("record")
        button("시도 관계도")
        shot("attempts")
        expect(loc(".legend .fieldLine")).to_contain_text("확인된 입력 출처 6건")
        button("기록 보기")
        loc('[data-space="map"]').click()
        shot("map")
        loc('[data-space="guide"]').click()
        loc(".jobRow").filter(has_text="발생 알람 조회").click()
        button("GSOP 읽기")
        shot("gsop")
        loc(".indexRows .jump").filter(has_text="설비 정기 점검").click()
        expect(loc(".structure .stage")).to_have_count(40)
        loc(".stageTitle").last.click()
        loc(".stage").last.locator(".jobRow").last.click()
        expect(loc(".taskTitle")).to_contain_text("40.2")
        shot("long")
        choose(63)
        choose(65)
        expect(loc(".stage").last.locator(".jobRow").last).to_be_in_viewport()
    else:
        for name in ("map", "apis", "tools", "record", "gsop", "long"):
            go(name)
            shot(name)
            if name == "gsop":
                assert loc(".readerBar strong").first.evaluate(
                    "el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length===1}"
                )
            if name == "apis" and width <= 390:
                loc(".edgeRow").last.click()
                expect(loc(".nodeDetail")).to_contain_text("3.1 조치 기준 조회")
                shot("select")
        expect(loc(".taskTitle")).to_contain_text("40.2")
    assert not errors, errors
    page.close()
    print(f"{width}×{height} OK", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--html", type=Path, default=HTML)
    parser.add_argument("--chromium", default=CHROME)
    parser.add_argument("--shots", type=Path)
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        client = pw.chromium.launch(executable_path=args.chromium)
        try:
            for size in [
                (1440, 900),
                (320, 620),
                (390, 844),
                (600, 830),
                (768, 874),
                (920, 738),
                (1000, 822),
                (1280, 800),
                (1920, 1080),
            ]:
                verify(client, args.html, args.shots, *size)
        finally:
            client.close()
