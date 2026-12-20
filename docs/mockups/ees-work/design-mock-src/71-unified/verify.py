"""Test the actual single-file artifact. Intercept its navigation without opening a server."""

import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from tests.test_browser import CHROME, audit

HTML = Path(__file__).resolve().parents[2] / "design-mock-71-unified.html"
ORIGIN = "http://127.0.0.1:39071"
SIZES = [
    "1440x900",
    "1280x720",
    "1040x810",
    "900x760",
    "768x840",
    "600x780",
    "390x844",
    "320x620",
    "844x390",
]


def exercise(browser, w, h, args):
    p = browser.new_page(
        viewport={"width": w, "height": h},
        locale="ko-KR",
        timezone_id="Asia/Seoul",
        offline=True,
        has_touch=w < 866,
        reduced_motion="no-preference" if args.motion else "reduce",
    )
    loc = p.locator
    p.set_default_timeout(5200)
    errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.on("console", lambda e: errs.append(e.text[:300]) if e.type == "error" else None)
    p.on(
        "request",
        lambda r: (
            errs.append("external " + r.url[:80])
            if not (
                r.url.startswith(("blob:", "data:"))
                or (r.is_navigation_request() and r.url.startswith(ORIGIN + "/"))
            )
            else None
        ),
    )
    p.route(
        ORIGIN + "/**",
        lambda r: r.fulfill(path=HTML, content_type="text/html; charset=utf-8"),
    )

    def load(path=""):
        p.goto(ORIGIN + "/" + path)
        loc(".k-root").wait_for()
        p.evaluate("document.fonts.ready")
        assert not errs, errs

    def ready():
        p.evaluate(
            "() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))"
        )
        assert not errs, errs

    def snap(tag):
        ready()
        p.mouse.move(0, 0)
        bad = p.evaluate(
            """() => [...document.querySelectorAll('html,body,.g-paper,.g-top,.g-iname,.g-stagetop,.g-document,.g-settings,.g-dialog .sheetContent,.g-next,.g-rows,.g-bottom,.g-dialogfoot,.k-mobile,.g-rule,.n-studio,.n-sbody,.n-tabs,.n-picker,.n-params,.w-try,.w-bind,.w-connect,.w-flow,.w-startpaper,.w-questions,.w-tryfoot,.w-define,.w-defpreview,.w-stage,.w-runsteps,.w-functionbar,.w-practice,.w-connectlead,.w-runtitle,.n-studio-foot,.w-firstform,.c71-dialog .sheetContent,.c71-flow,.c71-panel,.c71-review,.c71-choose,.c71-actions,.c71-filters,.c71-pair,.c71-head,.c71-result')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.scrollWidth,el.clientWidth])"""
        )
        assert not bad, (w, tag, bad)
        if args.shots:
            p.screenshot(
                path=args.shots / (tag + "-" + str(w) + ".png"), animations="disabled"
            )
        if args.axe:
            audit(p, tag + "-" + str(w))

    def button(text, base="body"):
        loc(base).get_by_role("button", name=text, exact=True).first.click()

    def close():
        p.keyboard.press("Escape")
        expect(loc("dialog[open]")).to_have_count(0)

    def field(k):
        return p.get_by_label(k, exact=True).first

    def sel(k, v):
        field(k).select_option(v)

    def paper():
        if not loc(".g-card").first.is_visible():
            loc(".g-tabs button").first.click()

    def job(n):
        paper()
        loc(".g-card").nth(n).click()
        expect(loc(".g-iname")).to_be_visible()

    def menu(k):
        if not loc(".k-nav:visible").count():
            button("메뉴 펼치기")
        loc('.k-nav[data-space="' + k + '"]:visible').click()
        ready()

    def add(kind):
        paper()
        loc(".g-stagetop .g-quiet").first.click()
        loc("dialog .w-tech > summary").click()
        button(kind, "dialog")
        button("작업 추가", "dialog")
        ready()

    def tab(i):
        loc(".n-tabs button").nth(i).click()

    def run(mode="", check=""):
        button("시험 실행", ".g-top")
        if mode:
            loc("dialog").get_by_label("시험 상황", exact=True).select_option(mode)
        if check:
            snap(check)
        button("모의 실행 시작", "dialog")

    def report(n, status="시험 실행 완료"):
        expect(loc(".w-runtitle h3")).to_have_text(status)
        if n:
            expect(loc(".g-report tbody tr")).to_have_count(n)

    def open_menu():
        button("절차 더보기", ".g-top")

    def save_reload():
        button("초안 저장", ".g-top")
        expect(loc(".g-save")).to_contain_text("저장됨")
        p.reload()
        open_menu()
        button("저장한 초안", "dialog")
        loc(".g-library button").first.click()
        ready()

    def done():
        button("작업 완료", "dialog")

    print(w, "blank to reviewed GSOP", flush=True)
    load("blank.html")
    snap("blank")
    button("절차 만들기")
    expect(loc(".w-error")).to_contain_text("이름")
    field("절차 이름").fill("지그 주간 점검")
    field("작업 목록").fill(
        "단계\t작업\t수행 내용\t완료 기준\n점검\t지그 선정\n\t지그 보전 이력 확인\n확인\t보전 여부 판단\t이력을 검토하세요.\t확인 서명"
    )
    field("업무 설명").fill("주간 운영 회의 전에 점검")
    snap("paste")
    button("절차 만들기")
    expect(loc('.g-card[data-kind="manual"]')).to_have_count(3)
    snap("manual")
    job(0)

    def add_api(name):
        button("API 연결", ".c71-panel")
        field("API 검색").fill(name)
        loc(".c71-options button").first.click()

    add_api("검사 지그 목록 조회")
    button("조건 추가", "dialog")
    field("1번 조건 항목").select_option(label="사용 횟수")
    field("1번 조건 값").fill("500")
    expect(loc(".c71-recap")).to_contain_text("12건 중 6건")
    snap("first-api")
    button("API 연결하기", "dialog")
    add_api("지그 보전 이력 조회")
    button("1번 API의 지그 ID 사용", "dialog")
    expect(loc(".c71-recap")).to_contain_text("6회 조회")
    snap("field-map")
    button("API 연결하기", "dialog")
    loc(".c71-choose").first.click()
    expect(loc("dialog").get_by_text("순서 내리기")).to_be_disabled()
    button("연결 해제", "dialog")
    expect(loc("dialog")).to_contain_text("먼저 변경")
    close()
    field("확인할 내용").fill("담당자 확인 표본")
    field("확인할 때 메모 필수").check()
    snap("custom-linked")
    save_reload()
    job(0)
    expect(loc(".c71-item")).to_have_count(2)
    run()
    expect(loc("dialog")).to_contain_text("담당자 확인 표본")
    expect(loc("dialog").get_by_role("button", name="확인 후 계속")).to_be_disabled()
    field("담당자 메모").fill("추가 검토 필요")
    button("보류로 기록", "dialog")
    report(0, "확인 보류")
    expect(loc("dialog")).to_contain_text("이후 작업은 수행하지 않았습니다")
    expect(loc("dialog")).to_contain_text("모의 데이터 · 조회 7회")
    snap("held")
    close()
    load("jig.html")
    snap("editor")
    button("API 연결", ".c71-panel")
    snap("picker")
    loc(".c71-options button").filter(has_text="시스템 상태 조회").first.click()
    button("API 연결하기", "dialog")
    expect(loc(".c71-item")).to_have_count(3)
    loc(".c71-choose").last.click()
    button("순서 올리기", "dialog")
    expect(loc(".c71-choose").nth(1)).to_contain_text("시스템 상태")
    loc(".c71-choose").nth(1).click()
    button("연결 해제", "dialog")
    button("연결 해제", "dialog")
    expect(loc(".c71-item")).to_have_count(2)
    loc(".c71-sample").nth(1).click()
    button("요청별로 보기", "dialog")
    expect(loc(".c71-calllist")).to_contain_text("JIG-701")
    loc(".c71-calllist button").last.click()
    expect(loc(".c71-table")).to_have_count(0)
    snap("empty-call")
    close()
    job(1)
    expect(loc(".c71-choose")).to_contain_text("1.1의 1번")
    snap("next")
    open_menu()
    button("흐름 보기", "dialog")
    snap("flow")
    close()
    run(check="execution")
    expect(loc("dialog")).to_contain_text("담당자 확인이 필요합니다")
    expect(loc("dialog")).to_contain_text("JIG-701")
    snap("confirmation")
    button("확인 후 계속", "dialog")
    done()
    report(0)
    expect(loc("dialog")).to_contain_text("조회 13회")
    snap("complete")
    close()
    run("fail")
    button("확인 후 계속", "dialog")
    expect(loc("dialog")).to_contain_text("조회 실패")
    snap("failure")
    button("실패 1건 재시도", "dialog")
    done()
    report(0)
    expect(loc("dialog")).to_contain_text("재시도 성공")
    close()
    for path in ("alarm", "lot"):
        load(path + ".html")
        snap(path)
        loc(".c71-switch").click()
        run()
        done()
        report(0)
        expect(loc("dialog")).to_contain_text("조회 5회")
        close()
    if args.full:
        load("jig.html")
        button("절차 등록", ".g-top")
        button("등록하기", "dialog")
        loc("dialog").get_by_text("업무 절차에서 보기", exact=True).click()
        expect(loc(".bookTitle")).to_contain_text("검사 지그 예방 점검")
        if not loc(".c71-chain-list").count():
            button("1.1 점검 대상 지그와 보전 이력 확인")
        expect(loc("body")).to_contain_text("지그 보전 이력 조회")
        snap("registered-guide")
        load("map.html")
        expect(loc(".k-node-proc").first).to_be_visible()
        snap("map")
        print(w, "catalog", flush=True)
        load("functions.html")
        snap("functions")
        button("API 관리", ".g-top")
        snap("catalog")
        button("API 등록", ".g-top")
        snap("register")
        loc(".n-start-options button").nth(1).click()
        expect(field("결과 한 행의 기준")).to_have_value("warehouses[].sensors[]")
        snap("schema")
        button("등록", ".n-studio-foot")
        button("업무 기능으로 등록")
        loc("dialog").get_by_label("업무 기능 이름").fill("구역별 센서 온도 확인")
        loc("dialog").get_by_label("대상 이름").fill("센서")
        loc("dialog").get_by_label("대상을 구분하는 값").select_option(label="센서 ID")
        snap("define")
        button("업무 기능 등록", "dialog")
        expect(loc(".w-functionbar")).to_contain_text("구역별 센서 온도 확인")
        field("선별 항목").select_option(label="온도")
        field("선별 기준값").fill("60")
        expect(loc(".w-output")).to_contain_text("S-03")
        expect(loc(".w-output")).not_to_contain_text("S-04")
        snap("custom")
        button("이 기능으로 시작")
        run()
        report(2)
        snap("customdone")
        close()
        print(w, "manual only and long sequence", flush=True)
        load("blank.html")
        button("예시 채우기")
        snap("filled")
        button("절차 만들기")
        run()
        for _ in range(3):
            done()
        report(0)
        close()
        load("blank.html")
        field("절차 이름").fill("현장 설비 점검")
        field("작업 목록").fill(
            "\n".join(
                f"[{i + 1}차 확인]\n작업 {i * 2 + 1}\n작업 {i * 2 + 2}"
                for i in range(32)
            )
        )
        button("절차 만들기")
        expect(loc(".g-card")).to_have_count(64)
        job(63)
        expect(loc(".g-iname")).to_contain_text("작업 64")
        snap("long")
    assert not errs, errs
    print(w, h, "passed", flush=True)
    p.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--motion", action="store_true")
    parser.add_argument("--axe", action="store_true")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("sizes", nargs="*")
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME)
        for size in args.sizes or SIZES:
            exercise(b, *map(int, size.split("x")), args)
        b.close()
