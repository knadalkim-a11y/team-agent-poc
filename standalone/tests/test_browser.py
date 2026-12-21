"""Exercise the shipped web bundle through a real browser and two HTTP servers, on loopback only."""

import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ADMIN = "lead@example.test"
CHROME = os.environ.get("EES_CHROMIUM") or shutil.which("chromium")
pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")
PROCEDURE = "지그 보전 이력 검토"


def audit(page, name):
    # Run against live markup including all open dialogs. The audit library is never shipped.
    if not page.evaluate("() => Boolean(window.axe)"):
        script = ROOT / "web" / "node_modules" / "axe-core" / "axe.min.js"
        page.evaluate("() => {" + script.read_text(encoding="utf8") + "\n}")
    page.evaluate("document.fonts.ready")
    page.evaluate(
        "() => Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition || (a instanceof CSSAnimation && a.animationName === 'arrive')).map(a => a.finished))"
    )
    issues = page.evaluate("""async () => {
        const result = await window.axe.run(document, {
          runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
        })
        return result.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.html.slice(0,150), n.failureSummary])])
    }""")
    assert not issues, (name, issues)


def screenshot(page, name):
    audit(page, name)
    location = os.environ.get("EES_TEST_SHOTS")
    if location:
        folder = Path(location)
        folder.mkdir(parents=True, exist_ok=True)
        page.evaluate("document.fonts.ready")
        page.screenshot(path=folder / (name + ".png"), animations="disabled")


@contextmanager
def transport():
    calls = []

    class Jig(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            calls.append((url.path, parse_qs(url.query)))
            if url.path not in {"/jigs", "/checks", "/nested"}:
                self.send_error(404)
                return
            data = {"code": "JIG-203"} if url.path == "/jigs" else {"assessment": "보전 완료"}
            if url.path == "/nested":
                data = {
                    "machines": [
                        {"name": "EQ-01", "events": [{"code": "A01"}]},
                        {"name": "EQ-02", "events": [{"code": "A01"}]},
                    ]
                }
            body = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            calls.append(("unexpected", self.path))
            self.send_error(403)

    with ThreadingHTTPServer(("127.0.0.1", 0), Jig) as http:
        thread = threading.Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}", calls
        finally:
            http.shutdown()
            thread.join(timeout=3)


class Server:
    def __init__(self, root: Path):
        self.data = root / "data"
        self.console = root / "server.log"
        self.password = secrets.token_urlsafe(24)
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("EES_") and k != "PYTHONPATH"}
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            self.port = listener.getsockname()[1]
        self.origin = f"http://127.0.0.1:{self.port}"
        subprocess.run(
            [
                sys.executable,
                "-m",
                "ees",
                "init",
                "--data",
                self.data,
                "--admin-email",
                ADMIN,
                "--name",
                "보전 관리자",
                "--password-stdin",
            ],
            input=self.password + "\n",
            encoding="utf-8",
            cwd=ROOT,
            env=self.env,
            check=True,
        )
        self.process = None

    def start(self):
        self.stop()
        with self.console.open("a", encoding="utf-8") as out:
            self.process = subprocess.Popen(
                [sys.executable, "-m", "ees", "serve", "--data", self.data, "--port", str(self.port)],
                cwd=ROOT,
                env=self.env,
                stdout=out,
                stderr=out,
            )
        deadline = time.monotonic() + 18
        with httpx.Client(base_url=self.origin, trust_env=False, timeout=1) as client:
            while self.process.poll() is None and time.monotonic() < deadline:
                try:
                    if client.get("/api/health").is_success:
                        return
                except httpx.HTTPError:
                    time.sleep(0.08)
        raise AssertionError(self.console.read_text(encoding="utf-8")[-1200:])

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            self.process.wait(timeout=15)


@pytest.fixture
def app(tmp_path):
    assert (ROOT / "web" / "dist" / "index.html").is_file(), "Build the React client first"
    server = Server(tmp_path)
    errors = []
    try:
        server.start()
        with sync_playwright() as play:
            browser = play.chromium.launch(executable_path=CHROME, headless=True)
            context = browser.new_context(
                viewport={"width": 1440, "height": 960}, locale="ko-KR", timezone_id="Asia/Seoul"
            )
            page = context.new_page()
            page.set_default_timeout(6000)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on(
                "request",
                lambda req: (
                    errors.append("unexpected origin")
                    if not req.url.startswith((server.origin + "/", "data:", "blob:"))
                    else None
                ),
            )
            page.goto(server.origin)
            try:
                yield page, server
            finally:
                browser.close()
            assert not errors, errors
    finally:
        server.stop()


def button(page, label, scope="body"):
    page.locator(scope).get_by_role("button", name=label, exact=True).first.click()


def field(page, label, value):
    page.locator(f'[aria-label="{label}"]:is(input,textarea)').first.fill(value)


def login(page, email, password):
    page.fill('input[name="email"]', email)
    page.fill('input[name="current"]', password)
    button(page, "로그인")


def space(page, name):
    page.locator("main .bar").wait_for()
    page.evaluate("() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))")
    if not page.locator("aside.rail").is_visible():
        button(page, "메뉴 펼치기")
    page.locator(f'[data-space="{name}"]').click()


def inspect(page, kind):
    # Same cookie and CSRF path as the UI. Return business data, never login credentials.
    return page.evaluate(
        """async (endpoint) => {
      const headers = {'x-ees-request':'workspace'}
      const session = await (await fetch('/api/session', {headers})).json()
      headers['x-ees-csrf'] = session.csrf
      const response = await fetch('/api/' + endpoint, {headers})
      if (!response.ok) throw Error(response.status)
      return response.json()
    }""",
        kind,
    )


def configure(page, server, url):
    button(page, "관리 설정")
    button(page, "서비스 연결")
    button(page, "서비스 연결 추가")
    page.fill('input[name="name"]', "지그 유지보전")
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    service = inspect(page, "admin")["services"][0]["id"]
    server.env["EES_WORK_API_SERVICES"] = json.dumps({service: {"base_url": url}})
    server.start()
    page.reload()
    page.locator(".app").wait_for()
    return service


def register_tools(page, service, base):
    space(page, "tools")
    apis = [
        (
            "지그 정보 조회",
            "/jigs",
            "관리 번호로 현장의 지그 코드를 조회합니다.",
            "관리 번호",
            "no",
            "지그 코드",
            "code",
        ),
        (
            "최근 보전 내역 조회",
            "/checks",
            "지그 코드로 최근 점검 결과를 조회합니다.",
            "지그 코드",
            "id",
            "보전 상태",
            "assessment",
        ),
    ]
    for name, path, desc, label, key, output, result in apis:
        button(page, "API 등록", ".bar")
        field(page, "API 이름", name)
        page.locator('.aTool select[aria-label="서비스"]').select_option(service)
        field(page, "요청 주소", base + path)
        field(page, "용도", desc)
        button(page, "입력 0", ".aTabs")
        button(page, "입력 추가")
        field(page, "표시명", label)
        field(page, "입력 이름", key)
        page.locator(".aPort input[type=checkbox]").first.check()
        button(page, "결과 0", ".aTabs")
        button(page, "결과 추가")
        field(page, "표시명", output)
        field(page, "필드 경로", result)
        screenshot(page, "tool")
        button(page, "명세 저장")
        expect(page.locator(".aTool")).to_have_count(0)
    return [item[0] for item in apis]


def author(page, apis):
    space(page, "guide")
    button(page, "절차 등록", ".bar")
    button(page, "EMS", ".sheet")
    field(page, "절차 이름", PROCEDURE)
    field(page, "업무 설명", "지그 관리 번호로 대상을 식별하고 최근 보전 상태를 확인합니다.")
    button(page, "첫 작업 편집")
    button(page, "단계 편집", ".aPaper")
    field(page, "단계 이름", "대상 확인과 이력 검토")
    page.locator(".aRoadBody section button:last-child").last.click()
    for i, title in enumerate(("관리 번호 조회", "최근 보전 상태 확인")):
        if i:
            button(page, "작업 추가", ".aInserts")
        field(page, "작업 이름", title)
        # This regression intentionally exercises existing per-row/single-operation drafts.
        page.locator(".u71-other > summary").click()
        button(page, "단일 API 선택")
        page.locator('dialog input[placeholder="API 이름, 주소 또는 용도"]').fill(apis[i])
        expect(page.locator("dialog .jump")).to_have_count(1)
        page.locator("dialog .jump").click()
        page.locator(".aWire select").first.wait_for()
    binding = page.locator(".aWire select").first
    expect(binding).to_contain_text("관리 번호 조회")
    binding.select_option(binding.locator("option").last.get_attribute("value"))
    expect(page.locator(".aWire small").first).to_contain_text("확정 결과")
    binding.evaluate("el => el.closest('.aWire').scrollIntoView({block: 'center'})")
    screenshot(page, "binding")
    button(page, "초안 저장", ".bar")
    expect(page.locator(".aBanner small").first).to_contain_text("저장한 초안")
    button(page, "시험", ".bar")
    button(page, "시험 시작", ".aPrep")
    page.locator(".aPaper").wait_for()
    assert not inspect(page, "workspace")["runs"]
    button(page, "편집으로", ".bar")
    button(page, "게시", ".bar")
    button(page, "게시하기", "dialog")
    expect(page.locator(".bookTitle")).to_contain_text(PROCEDURE)
    screenshot(page, "procedure")


def execute(page):
    button(page, "수행 준비")
    button(page, "업무 시작", ".aPrep")
    field(page, "관리 번호 *", "230")
    button(page, "입력 저장")
    button(page, "API 실행")
    expect(page.locator(".aResult td").first).to_contain_text("JIG-203")
    button(page, "완료", ".aChoices")
    button(page, "결과 확정")
    button(page, "다음 작업")
    button(page, "API 실행")
    expect(page.locator(".aResult td").first).to_contain_text("보전 완료")
    expect(page.locator(".aSource").first).to_contain_text("JIG-203")
    screenshot(page, "execution")
    button(page, "완료", ".aChoices")
    button(page, "결과 확정")
    button(page, "수행 마치기", ".bar")
    button(page, "마치기", "dialog")
    page.locator(".attempts").first.wait_for()


def verify_data_flow_views(page):
    # The history graph uses saved attempts. The API map uses published bindings.
    button(page, "시도 관계도")
    expect(page.locator(".legend .fieldLine")).to_be_visible()
    expect(page.locator(".legend .fieldLine")).to_contain_text("확인된 입력 출처 1건")
    screenshot(page, "attempt-graph")
    button(page, "기록 보기")
    space(page, "records")
    expect(page.locator("button.logRow .runProgress")).to_have_text("2 / 2개 완료")
    space(page, "guide")
    page.locator(".jobRow").filter(has_text="최근 보전 상태 확인").click()
    button(page, "업무 흐름")
    button(page, "API 관계", ".bar")
    row = page.locator(".nodeDetail .edgeRow")
    expect(row.locator(".edgeKind")).to_have_text("입력")
    expect(row.locator("small")).to_have_attribute("title", "code → id")
    expect(row.locator("small")).to_have_text("지그 코드", use_inner_text=True)
    expect(page.locator('.wire[data-direction="in"]')).to_have_count(1)
    expect(page.locator(".legend .directionKey:visible")).to_have_count(2)
    screenshot(page, "api-in")
    row.click()
    expect(row.locator(".edgeKind")).to_have_text("전달")
    expect(row).to_contain_text("최근 보전 상태 확인")
    expect(page.locator('.wire[data-direction="out"]')).to_have_count(1)
    expect(page.locator('.wire[data-direction="in"]')).to_have_count(0)
    page.set_viewport_size({"width": 320, "height": 620})
    detail = page.locator(".mapDetail")
    expect(detail).to_be_visible()
    detail.locator(".detailList .tabs").scroll_into_view_if_needed()
    assert detail.evaluate("""el => {
      const edge = el.querySelector('.detailScroll').getBoundingClientRect().bottom
      const bar = el.querySelector('.detailFoot').getBoundingClientRect().top
      return edge <= bar && el.querySelector('.detailList .tabs').getBoundingClientRect().bottom <= bar
    }""")
    audit(page, "small-api-detail")
    page.set_viewport_size({"width": 1440, "height": 960})
    space(page, "tools")
    button(page, "도구 관계도")
    screenshot(page, "tool-graph")
    button(page, "도구 정보")
    expect(page.locator(".toolPanel")).to_be_visible()


def test_end_to_end_workflow(app):
    page, server = app
    with transport() as (base, calls):
        page.locator("input[name=email]").wait_for()
        screenshot(page, "login")
        login(page, ADMIN, server.password)
        page.locator(".app").wait_for()
        service = configure(page, server, base)
        apis = register_tools(page, service, base)
        author(page, apis)
        assert not calls
        execute(page)
        assert calls == [("/jigs", {"no": ["230"]}), ("/checks", {"id": ["JIG-203"]})]
        (run,) = inspect(page, "workspace")["runs"]
        assert run["status"] == "completed"
        path = "workspace?run_id=" + run["id"]
        saved = inspect(page, path)["run"]
        first, second = sorted(saved["attempts"], key=lambda row: row["created_at"])
        assert second["snapshot"]["arguments"] == {"id": "JIG-203"}
        ref = second["snapshot"]["argument_sources"]["id"]
        assert first["id"] == ref["attempt_id"] and first["job_id"] == ref["job_id"]
        assert "run=" + run["id"] in page.url
        server.start()
        page.reload()
        page.locator(".attempts").first.wait_for()
        assert saved["attempts"] == inspect(page, path)["run"]["attempts"]
        screenshot(page, "record")
        verify_data_flow_views(page)
        # The lessons stay reachable after publication, independent of configured services.
        space(page, "practice")
        button(page, "설비 일상 점검", ".exTabs")
        expect(page.locator(".exCounts")).to_contain_text("기록 없음 2대")
        assert inspect(page, "workspace")["runs"] == [run]
        assert inspect(page, path)["run"]["attempts"] == saved["attempts"]
        assert len(calls) == 2


def test_builtin_examples_from_empty_workspace_to_personal_review(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".practiceInvite").wait_for()
    screenshot(page, "practice-entry")
    initial = {kind: inspect(page, kind) for kind in ["graph", "workspace", "catalog"]}
    requests = []
    page.on("request", lambda req: requests.append((req.method, req.url.removeprefix(server.origin))))
    button(page, "예시로 해보기")
    counts = page.locator(".exCounts")
    expect(counts).to_contain_text("빈 방 2곳")
    assert page.url == server.origin + "/examples"
    assert sorted(path for _, path in requests if path.startswith("/api/practice/")) == [
        "/api/practice/rooms",
        *(f"/api/practice/rooms/{room}/availability?hour=14" for room in ("201", "202", "301", "302")),
    ]
    current = page.locator('.exFlow [aria-current="step"]')
    expect(current).to_have_count(1)
    expect(current).to_contain_text("회의실 조회")
    screenshot(page, "practice-rooms")
    trace = page.locator(".exTrace")
    trace.locator(":scope > summary").click()
    target = page.get_by_label("조회 대상")
    expect(trace).to_contain_text("roomId = 201")
    target.select_option("101호")
    expect(trace).to_contain_text("두 번째 API는 호출하지 않았습니다")
    expect(trace).not_to_contain_text("availability")
    target.select_option("301호")
    expect(trace).to_contain_text("301호 · 14:00–15:00 사용 가능")
    people = page.get_by_label("참석 인원")
    people.focus()
    people.select_option("10")
    expect(counts).to_contain_text("빈 방 없음")
    expect(people).to_be_focused()
    button(page, "16시로 변경")
    expect(counts).to_contain_text("빈 방 1곳")
    expect(page.get_by_label("회의 시간")).to_have_value("16")
    page.reload()
    expect(counts).to_contain_text("빈 방 2곳")
    expect(people).to_have_value("6")
    button(page, "회의실 고르기")
    expect(current).to_contain_text("담당자 확인")
    expect(page.locator(".exOutput h2")).to_be_focused()
    page.get_by_role("radio", name="301호", exact=False).check()
    button(page, "안내문 보기")
    expect(page.locator(".exMessage")).to_contain_text("301호")
    button(page, "실습 완료")
    expect(current).to_have_count(0)
    expect(page.locator(".exFlow > li.done")).to_have_count(2)
    expect(trace.locator("select")).to_have_value("301호")
    button(page, "설비 일상 점검", ".exFoot")
    expect(counts).to_contain_text("기록 없음 2대")
    screenshot(page, "practice-equipment")
    button(page, "점검표 대조하기")
    expect(page.locator(".exOutput")).to_contain_text("08:53 기록 있음")
    expect(page.get_by_label("EQ-03")).to_have_value("전산 기록 확인 요청")
    expect(page.get_by_label("EQ-06")).to_have_value("현장 점검 여부 확인")
    page.get_by_label("EQ-06").select_option("인수인계 때 재확인")
    button(page, "확인 내용 보기")
    expect(page.locator(".exDecision").last).to_contain_text("인수인계 때 재확인")
    button(page, "실습 완료")
    button(page, "다시 해보기")
    page.get_by_label("생산 라인").select_option("B")
    page.get_by_label("근무조").select_option("night")
    expect(counts).to_contain_text("모두 기록 있음")
    button(page, "결과 확인")
    expect(page.locator(".exOutput h2")).to_have_text("실습 완료")
    expect(page.locator(".exOutput")).to_contain_text("대조할 대상이 없습니다")
    space(page, "guide")
    button(page, "예시로 해보기")
    expect(counts).to_contain_text("빈 방 2곳")
    space(page, "tools")
    button(page, "예시로 해보기")
    expect(counts).to_contain_text("빈 방 2곳")
    space(page, "map")
    expect(page.locator(".practiceInvite")).to_be_visible()
    assert all(method == "GET" for method, _ in requests)
    assert initial == {kind: inspect(page, kind) for kind in initial}


def test_example_nested_data_navigation_and_phone_recovery(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "practice")
    button(page, "설비 알람 대응", ".exTabs")
    counts = page.locator(".exCounts")
    expect(counts).to_contain_text("조치 방법 4건")
    assert page.url == server.origin + "/examples?view=alarms"
    page.reload()
    expect(page.locator(".exOutput table tbody tr")).to_have_count(4)
    trace = page.locator(".exTrace")
    trace.locator(":scope > summary").click()
    expect(trace).to_contain_text("EQ-01/alarms/A01")
    expect(trace).to_contain_text("접점 마모 점검")
    page.get_by_label("조회 대상").select_option("EQ-02 · A01")
    expect(trace).to_contain_text("EQ-02/alarms/A01")
    expect(trace).to_contain_text("배선·커넥터 확인")
    trace.get_by_text("전체 응답 보기", exact=True).click()
    expect(trace.locator(".exRaw").first).to_contain_text('"eqId": "EQ-05"')
    audit(page, "practice-nested-input")
    trace.get_by_text("전체 응답 보기", exact=True).click()
    trace.get_by_text("응답 데이터 보기", exact=True).click()
    expect(trace.locator(".exRaw").last).to_contain_text('"team": "보전 2조"')
    screenshot(page, "practice-pair")
    button(page, "예시로 해보기")
    expect(page.locator('.exFlow [aria-current="step"]')).to_contain_text("알람 확인")
    page.get_by_label("담당자 판단").select_option(index=1)
    button(page, "확인하고 계속")
    expect(page.locator('.exFlow [aria-current="step"]')).to_contain_text("후속 조치")
    expect(page.locator(".exOutput")).to_contain_text("보전 담당자와 추가 검토")
    button(page, "실습 완료")
    button(page, "LOT 검증", ".exFoot")
    expect(counts).to_contain_text("검토 대상 4개")
    button(page, "예시로 해보기")
    button(page, "확인하고 계속")
    expect(page.locator("tr").filter(has_text="LOT-104")).to_contain_text("+5℃검토 대기")
    expect(page.locator(".exOutput")).to_contain_text("재측정 요청 3개, 검토 대기 1개")
    page.get_by_role("combobox", name="후속 조치").select_option(index=1)
    button(page, "실습 완료")
    expect(page.locator(".exOutput")).to_contain_text("공정 조건부터 다시 검토")
    page.go_back()
    expect(counts).to_contain_text("조치 방법 4건")
    button(page, "메뉴 접기")
    page.set_viewport_size({"width": 1024, "height": 820})
    screenshot(page, "practice-collapsed")
    page.set_viewport_size({"width": 390, "height": 844})
    page.route("**/api/practice/equipment/EQ-03/checks?*", lambda route: route.abort(), times=1)
    button(page, "설비 일상 점검", ".exTabs")
    expect(page.locator(".exFailure")).to_contain_text("조회가 끝나지 않아")
    expect(page.locator(".exLayout")).not_to_contain_text("기록 없음")
    expect(counts).to_have_count(0)
    button(page, "다시 시도")
    expect(counts).to_contain_text("기록 없음 2대")
    screenshot(page, "practice-equipment-390")
    button(page, "절차 보기")
    page.get_by_label("근무조").select_option("night")
    expect(counts).to_contain_text("기록 없음 1대")
    expect(page.locator(".exFlow")).to_be_visible()
    button(page, "절차 접기")
    button(page, "점검표 대조하기")
    screenshot(page, "practice-review-390")
    button(page, "조건 변경")
    button(page, "빈 회의실 찾기", ".exTabs")
    expect(counts).to_contain_text("빈 방 2곳")
    screenshot(page, "practice-rooms-390")
    trace.locator(":scope > summary").click()
    for width in (320, 390, 768, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("""[...document.querySelectorAll('.exCanvas,.bar,.exTabs,.exWire,.exOutput')]
            .every(e=>e.scrollWidth <= e.clientWidth + 1)"""), width


def test_people_permissions_first_login_and_two_tabs(app):
    page, server = app
    login(page, ADMIN, server.password)
    button(page, "관리 설정")
    button(page, "구성원 추가")
    page.locator(".adminSheet input[name=name]").fill("설비 담당자")
    email = "equipment@example.test"
    page.locator(".adminSheet input[name=email]").fill(email)
    button(page, "저장", ".directorySubmit")
    password = page.locator(".copyValue code").inner_text()
    button(page, "확인했습니다")
    expect(page.locator(".adminRow")).to_have_count(2)
    button(page, "그룹")
    button(page, "그룹 추가")
    page.locator(".adminSheet input[name=name]").fill("설비 보전")
    page.get_by_label("설비 담당자", exact=False).check()
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    button(page, "공장")
    button(page, "공장 추가")
    page.locator(".adminSheet input[name=name]").fill("1공장")
    page.locator("textarea[name=attributes]").fill('{"line":"A"}')
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    button(page, "업무 권한")
    button(page, "업무 권한 추가")
    page.locator("select[name=principal_kind]").select_option("group")
    page.locator("select[name=principal_id]").select_option(label="설비 보전")
    page.locator("input[name=roles][value=manager]").check()
    screenshot(page, "access")
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    button(page, "닫기", ".sheetHead")
    # An already open tab must not make calls using the next user's browser cookie.
    second = page.context.new_page()
    second.goto(server.origin)
    second.locator(".app").wait_for()
    page.locator(".profile").click()
    button(page, "로그아웃")
    page.locator("input[name=email]").wait_for()
    second.locator("input[name=email]").wait_for()
    login(page, email, password)
    page.locator("input[name=repeat]").wait_for()
    fresh = secrets.token_urlsafe(6)
    expect(page.locator(".identityForm")).not_to_contain_text("12자")
    assert page.locator(".identityForm input[minlength], .identityForm input[maxlength]").count() == 0
    page.fill("input[name=current]", password)
    page.fill("input[name=password]", fresh)
    page.fill("input[name=repeat]", fresh)
    button(page, "비밀번호 변경")
    page.locator(".app").wait_for()
    second.close()
    assert inspect(page, "graph")["managed_systems"] == ["EMS"]
    expect(page.get_by_role("button", name="관리 설정")).to_have_count(0)
    space(page, "tools")
    expect(page.get_by_role("button", name="API 등록")).to_have_count(0)
    space(page, "guide")
    button(page, "절차 등록", ".bar")
    field(page, "절차 이름", "설비 일상점검")
    # Cancelling browser navigation must leave the editor and text intact.
    page.once("dialog", lambda d: d.dismiss())
    page.go_back()
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_value("설비 일상점검")
    button(page, "이전 화면")
    prompt = page.get_by_role("alertdialog")
    expect(prompt).to_contain_text("저장하지 않고 이동할까요?")
    expect(prompt.get_by_role("button", name="취소")).to_be_focused()
    page.keyboard.press("Escape")
    expect(prompt).not_to_be_visible()
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_value("설비 일상점검")
    button(page, "이전 화면")
    button(page, "입력 버리고 이동", "dialog.confirmation")
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_count(0)
    assert not inspect(page, "workspace")["workflows"]


def test_navigation_search_and_graph_controls(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "guide")
    button(page, "절차 등록", ".bar")
    button(page, "EMS", "dialog")
    field(page, "절차 이름", "설비 일상점검")
    button(page, "첫 작업 편집")
    field(page, "작업 이름", "점검표 확인")
    remove = page.locator('.aPaper button[aria-label="삭제"]')
    remove.click()
    expect(page.get_by_role("alertdialog")).to_contain_text("점검표 확인")
    audit(page, "confirm-delete")
    page.keyboard.press("Escape")
    expect(remove).to_be_focused()
    expect(page.get_by_label("작업 이름", exact=True)).to_have_value("점검표 확인")
    remove.click()
    button(page, "초안에서 삭제", ".confirmation")
    expect(page.get_by_label("작업 이름", exact=True)).to_have_count(0)
    button(page, "실행 취소", ".bar")
    expect(page.get_by_label("작업 이름", exact=True)).to_have_value("점검표 확인")
    button(page, "게시", ".bar")
    button(page, "게시하기", "dialog")
    expect(page.locator(".bookTitle")).to_contain_text("설비 일상점검")
    button(page, "설비 일상점검 즐겨찾기 추가")
    expect(page.locator(".pins").first).to_contain_text("설비 일상점검")
    button(page, "GSOP 읽기")
    expect(page.locator("section.reader")).to_contain_text("점검표 확인")
    page.reload()
    expect(page.locator("section.reader")).to_contain_text("점검표 확인")
    expect(page.locator(".pins").first).to_contain_text("설비 일상점검")
    space(page, "map")
    proc = page.locator('.vertex[data-node^="proc:"]').first
    proc.wait_for()
    audit(page, "map")
    proc.focus()
    page.keyboard.press("ArrowRight")
    expect(page.get_by_role("button", name="이동 취소")).to_be_visible()
    button(page, "이동 취소")
    button(page, "확대")
    button(page, "한눈에 보기")
    box = proc.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 48, y + 72, steps=10)
    page.mouse.up()
    assert abs(proc.bounding_box()["y"] - box["y"]) > 12
    button(page, "이동 취소")
    page.keyboard.press("Control+k")
    page.locator(".finder input").fill("점검표 확인")
    expect(page.get_by_role("option", name="점검표 확인", exact=False)).to_be_visible()
    audit(page, "finder")
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_contain_text("점검표 확인")
    assert "job=" in page.url
    page.go_back()
    expect(page.locator(".vertex").first).to_be_visible()
    page.go_forward()
    expect(page.locator(".bookTitle")).to_contain_text("설비 일상점검")
    for width in [320, 390, 640, 765, 1024, 1280, 1920]:
        page.set_viewport_size({"width": width, "height": 850})
        if width == 320:
            panel = page.get_by_role("dialog", name="작업 안내")
            expect(panel).to_contain_text("점검표 확인")
            panel.get_by_role("button", name="닫기", exact=True).click()
            expect(panel).not_to_be_visible()
        for target in ("map", "tools", "records", "guide"):
            space(page, target)
            expect(page.locator("main h1").first).to_be_visible()
            assert page.evaluate("""() => {
              const bar=document.querySelector('main .bar')
              return document.documentElement.scrollWidth <= window.innerWidth &&
                bar.scrollWidth <= bar.clientWidth + 2
            }"""), (target, width)


def publish_fixture(page, name, count=1):
    """Build scale fixtures through the same authenticated commands as the editor."""
    nodes = {"p": {"id": "p", "name": name, "type": "p", "children": [], "parent": None, "deps": []}}
    previous = None
    for number in range(1, count + 1):
        stage = f"stage-{number}"
        nodes[stage] = {
            "id": stage,
            "name": f"{number}구역 설비",
            "parent": "p",
            "type": "t",
            "children": [],
            "deps": [],
        }
        nodes["p"]["children"].append(stage)
        for index, label in enumerate(("이력", "판정")):
            key = f"job-{number}-{index}"
            nodes[key] = {
                "id": key,
                "name": f"{number}구역 보전 {label}",
                "type": "j",
                "parent": stage,
                "children": [],
                "deps": [previous] if previous else [],
                "mode": "human",
                "result_block": "human_confirm",
                "human_confirmation": True,
            }
            nodes[stage]["children"].append(key)
            previous = key
    return page.evaluate(
        """async definition => {
        const headers = { 'x-ees-request': 'workspace', 'content-type': 'application/json' }
        headers['x-ees-csrf'] = (await (await fetch('/api/session', {headers})).json()).csrf
        const send = async (action, expected_revision, extra) => {
          const response = await fetch('/api/command', { method:'POST', headers,
            body:JSON.stringify({action, request_id:crypto.randomUUID(), expected_revision, ...extra}) })
          const data = await response.json()
          if (!response.ok) throw Error(data.error?.message)
          return data
        }
        const {workflow_id,revision} = await send('create_workflow', 0, {definition,system_id:definition.system_id})
        await send('validate_workflow', revision, {workflow_id})
        await send('publish_workflow', revision, {workflow_id})
        return workflow_id
    }""",
        {"name": name, "category": "ops", "system_id": "EMS", "nodes": nodes, "execution_scope": "system"},
    )


def test_long_graph_and_phone_drilldown(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    key = publish_fixture(page, "정기 보전 점검", 40)
    for i in range(9):
        publish_fixture(page, f"{i + 1}구역 지그 일상점검")
    page.reload()
    expect(page.locator(".vertex")).to_have_count(11)
    page.locator('button[data-node="proc:' + key + '"]').click()
    button(page, "업무 연결", ".bar")
    expect(page.locator(".vertex")).to_have_count(120)
    expect(page.locator(".mapDetail")).to_contain_text("40.2 40구역 보전 판정")
    final = page.locator('[data-node="j:job-40-1"]')
    final.click()
    expect(page.locator(".nodeDetail")).to_contain_text("40.2 40구역 보전 판정")
    expect(page.locator(".detailList .jump.active")).to_be_in_viewport()
    button(page, "절차 열기", ".mapDetail .actions")
    expect(page.locator(".taskTitle")).to_contain_text("40구역 보전 판정")
    button(page, "GSOP 읽기")
    expect(page.locator(".reader")).to_contain_text("40구역 보전 판정")
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(server.origin + "/map")
    page.locator(".vertex.system").first.click()
    expect(page.locator(".vertex .nodeLabel")).to_have_count(10)
    page.locator('button[title^="1구역 지그 일상점검"]').first.click()
    button(page, "업무 연결", ".detailFoot")
    expect(page.locator(".mapDetail")).to_have_count(0)
    page.locator('[data-node="j:job-1-1"]').click()
    expect(page.locator(".nodeDetail")).to_contain_text("1구역 보전 판정")
    audit(page, "phone-selection")
    button(page, "상세 닫기")
    expect(page.locator(".mapDetail")).to_have_count(0)
    button(page, "절차 정보 펼치기")
    expect(page.locator(".mapDetail")).to_be_visible()


def test_author_review_and_confirm_in_browser(app, monkeypatch):
    from .test_models import model_gateway

    page, server = app
    with model_gateway(monkeypatch) as (gateway, token):
        server.env.update(
            {
                key: os.environ[key]
                for key in ("EES_LLM_ENDPOINT", "EES_LLM_MODEL", "EES_LLM_ACTORS", "EES_LLM_API_KEY")
            }
        )
        server.start()
        page.reload()
        login(page, ADMIN, server.password)
        space(page, "guide")
        button(page, "절차 등록", ".bar")
        button(page, "EMS", "dialog")
        field(page, "절차 이름", "지그 점검 보고서")
        button(page, "첫 작업 편집")
        field(page, "작업 이름", "보고서 검토")
        field(page, "수행 내용", "입력한 점검 정보를 바탕으로 간단한 보고서를 작성합니다.")
        page.locator(".u71-other > summary").click()
        button(page, "AI 검토")
        button(page, "게시", ".bar")
        button(page, "게시하기", "dialog")
        expect(page.locator(".bookTitle")).to_contain_text("지그 점검 보고서")
        button(page, "수행 준비")
        button(page, "업무 시작", ".aPrep")
        assert not gateway.seen
        button(page, "작업 실행")
        body = page.locator('textarea[aria-label="검토 본문"]')
        expect(body).to_have_value("확인한 지그의 보전 내역을 검토해 주세요.")
        assert len(gateway.seen) == 1
        assert token not in page.content()
        body.fill("확인한 지그의 보전 이력에 특이 사항이 없습니다.")
        button(page, "검토 본문 저장")
        expect(page.get_by_role("button", name="검토 본문 저장")).to_be_disabled()
        expect(body).to_have_value("확인한 지그의 보전 이력에 특이 사항이 없습니다.")
        expect(page.locator(".aProposal p")).to_have_text("확인한 지그의 보전 내역을 검토해 주세요.")
        page.locator(".aProposal").evaluate("el=>el.scrollIntoView({block:'start'})")
        screenshot(page, "model-review")
        button(page, "완료", ".aChoices")
        button(page, "결과 확정")
        button(page, "수행 마치기", ".bar")
        button(page, "마치기", "dialog")
        page.locator(".attempts").wait_for()
        assert len(gateway.seen) == 1


def test_task_connections_and_personal_confirmation(app):
    page, server = app
    with transport() as (base, calls):
        login(page, ADMIN, server.password)
        service = configure(page, server, base)
        names = register_tools(page, service, base)
        space(page, "guide")
        button(page, "절차 등록", ".bar")
        button(page, "EMS", "dialog")
        field(page, "절차 이름", "검사 지그 예방 점검")
        field(
            page,
            "작업 목록",
            "[예방 점검]\n점검 대상 지그와 보전 이력 확인\n추가 교정 대상 확인\n[후속 조치]\n보전 계획 기록",
        )
        screenshot(page, "gsop-entry")
        button(page, "절차 만들기")
        expect(page.locator(".u71-card")).to_have_count(3)

        def connect(name):
            button(page, "API 연결", ".c71-panel")
            field(page, "API 검색", name)
            page.locator(".c71-options button").first.click()

        connect(names[0])
        field(page, "관리 번호", "230")
        button(page, "API 연결하기", "dialog")
        connect(names[1])
        button(page, "1번 API의 지그 코드 사용", "dialog")
        screenshot(page, "gsop-source")
        button(page, "API 연결하기", "dialog")
        page.get_by_label("확인할 내용", exact=True).fill("보전 이력이 없는 지그를 현장 기록과 대조해 주세요.")
        page.get_by_label("확인할 때 메모 필수").check()
        screenshot(page, "gsop-edit")
        page.locator(".u71-card").nth(1).click()
        connect(names[1])
        button(page, "1.1 작업의 지그 코드 사용", "dialog")
        button(page, "API 연결하기", "dialog")
        page.get_by_role("switch", name="담당자 확인").click()
        button(page, "초안 저장", ".bar")
        expect(page.locator(".u71-status")).to_contain_text("저장했습니다")
        assert not calls
        button(page, "게시", ".bar")
        button(page, "게시하기", "dialog")
        expect(page.locator(".bookTitle")).to_contain_text("검사 지그 예방 점검")
        expect(page.locator(".c71-chain-list").first).to_contain_text(names[1])
        screenshot(page, "gsop-guide")
        button(page, "수행 준비")
        button(page, "업무 시작", ".aPrep")
        assert not calls
        button(page, "연결된 API 실행")
        expect(page.locator(".c71-table")).to_contain_text("보전 완료")
        assert calls == [("/jigs", {"no": ["230"]}), ("/checks", {"id": ["JIG-203"]})]
        expect(page.locator(".u71-runinfo")).to_contain_text("현장 기록")
        button(page, "완료", ".aChoices")
        expect(page.get_by_role("button", name="결과 확정", exact=True)).to_be_disabled()
        field(page, "확인 내용 (필수)", "보전 이력 확인")
        screenshot(page, "gsop-confirm")
        button(page, "결과 확정")
        button(page, "다음 작업")
        button(page, "연결된 API 실행")
        expect(page.locator(".c71-table")).to_contain_text("보전 완료")
        button(page, "다음 작업")
        button(page, "완료", ".aChoices")
        button(page, "판정 기록")
        button(page, "수행 마치기", ".bar")
        button(page, "마치기", "dialog")
        page.locator(".attempts").first.wait_for()
        assert len(calls) == 3
        server.start()
        page.reload()
        page.locator(".attempts").first.wait_for()
        screenshot(page, "gsop-record")
        state = inspect(page, "workspace")
        (entry,) = state["runs"]
        run = inspect(page, "workspace?run_id=" + entry["id"])["run"]
        assert run["status"] == "completed"
        attempts = sorted(run["attempts"], key=lambda a: a["created_at"])
        assert len(attempts[0]["result"]["connections"]) == 2
        assert next(iter(attempts[1]["snapshot"]["argument_sources"].values()))["attempt_id"] == attempts[0]["id"]
        assert len(calls) == 3


def test_register_api_from_editor_and_run_until_confirmation(app):
    page, server = app
    with transport() as (base, calls):
        login(page, ADMIN, server.password)
        service = configure(page, server, base)
        space(page, "guide")
        page.locator(".u71-scope").click()
        button(page, "EMS 이것만 선택")
        screenshot(page, "system-filter")
        button(page, "적용", "dialog")
        page.reload()
        expect(page.locator(".u71-scope")).to_contain_text("EMS")
        button(page, "절차 등록", ".bar")
        field(page, "절차 이름", "설비 조치 검토")
        field(page, "작업 목록", "[점검]\n설비 확인\n알람 대조\n[후속 조치]\n교대조 기록")
        button(page, "절차 만들기")
        for i, (name, path, sample) in enumerate(
            (
                ("설비 조회", "/jigs", {"code": "JIG-203"}),
                (
                    "설비별 알람 조회",
                    "/nested",
                    {
                        "machines": [
                            {"name": "EQ-01", "events": [{"code": "A01"}]},
                            {"name": "EQ-02", "events": [{"code": "A01"}]},
                        ]
                    },
                ),
            )
        ):
            page.locator(".u71-card").nth(i).click()
            button(page, "API 연결", ".c71-panel")
            button(page, "새 API 등록", "dialog")
            field(page, "API 이름", name)
            page.locator('.aTool select[aria-label="서비스"]').select_option(service)
            field(page, "요청 주소", base + path)
            field(page, "용도", name + " 결과를 확인합니다.")
            button(page, "결과 0", ".aTabs")
            field(page, "예시 응답 JSON", json.dumps(sample, ensure_ascii=False))
            if i:
                page.locator('select[aria-label="한 건의 기준"]').select_option("machines[].events[]")
                screenshot(page, "nested-registration")
            button(page, "결과 " + str(i + 1) + "개 적용")
            button(page, "명세 저장")
            expect(page.locator(".c71-dialog")).to_contain_text(name)
            button(page, "API 연결하기", "dialog")
            if not i:
                page.get_by_role("switch", name="담당자 확인").click()
            else:
                page.get_by_label("확인할 내용", exact=True).fill(
                    "설비 2대에 같은 알람이 발생했는지 확인해 주세요."
                )
                expect(page.locator(".c71-sample")).to_contain_text("2건")
                page.locator(".c71-sample").click()
                expect(page.locator(".c71-table")).to_contain_text("EQ-02")
                page.keyboard.press("Escape")
        assert calls == []
        button(page, "게시", ".bar")
        button(page, "게시하기", "dialog")
        button(page, "수행 준비")
        button(page, "업무 시작", ".aPrep")
        button(page, "연속 조회")
        screenshot(page, "continue-confirm")
        assert calls == []
        button(page, "연속 조회 시작", ".confirmation")
        expect(page.locator(".c71-table")).to_contain_text("EQ-02")
        expect(page.locator(".aChoices")).to_be_visible()
        screenshot(page, "continue-stopped")
        assert calls == [("/jigs", {}), ("/nested", {})]
        entry = inspect(page, "workspace")["runs"][0]
        snapshot = inspect(page, "workspace?run_id=" + entry["id"])["run"]
        assert sorted(j["status"] for j in snapshot["jobs"].values()) == [
            "completed",
            "pending",
            "waiting_confirmation",
        ]


def signup_form(page, email, password):
    button(page, "회원가입")
    page.locator("input[name=name]").fill("김지현")
    page.locator("input[name=email]").fill(email)
    page.locator("input[name=password]").fill(password)
    page.locator("input[name=repeat]").fill(password)


def test_signup_review_with_group_and_per_system_access(app):
    page, server = app
    email = "member@example.test"
    secret = secrets.token_urlsafe(6)
    guest = page.context.browser.new_page(viewport={"width": 1366, "height": 768}, locale="ko-KR")
    guest.set_default_timeout(6000)
    guest.goto(server.origin)
    screenshot(guest, "signup-login")
    signup_form(guest, email, secret)
    guest.locator("input[name=repeat]").fill(secret + "1")
    button(guest, "가입 신청")
    expect(guest.get_by_role("alert")).to_contain_text("일치하지 않습니다")
    guest.locator("input[name=repeat]").fill(secret)
    button(guest, "가입 신청")
    expect(guest.get_by_role("alert")).to_contain_text("하나 이상")
    for system in ("EMS", "APC"):
        guest.get_by_role("checkbox", name=system, exact=True).check()
    guest.get_by_role("checkbox", name="FDC", exact=True).check()
    guest.get_by_role("checkbox", name="FDC", exact=True).uncheck()
    expect(guest.get_by_role("alert")).to_have_count(0)
    guest.locator("input[name=name]").focus()
    screenshot(guest, "signup")
    guest.set_viewport_size({"width": 390, "height": 844})
    screenshot(guest, "signup-phone")
    button(guest, "가입 신청")
    expect(guest.locator("h1")).to_have_text("가입 신청을 보냈습니다")
    screenshot(guest, "signup-sent")
    button(guest, "로그인으로 돌아가기")
    login(guest, email, secret)
    expect(guest.locator("h1")).to_have_text("가입 승인 대기 중입니다")
    expect(guest.locator(".app")).to_have_count(0)
    screenshot(guest, "signup-pending")
    login(page, ADMIN, server.password)
    button(page, "관리 설정")
    expect(page.locator(".signupCount")).to_have_text("1")
    button(page, "그룹")
    button(page, "그룹 추가")
    page.locator(".adminSheet input[name=name]").fill("EMS 담당자")
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    button(page, "업무 권한")
    button(page, "업무 권한 추가")
    page.locator("select[name=principal_kind]").select_option("group")
    page.locator("select[name=principal_id]").select_option(label="EMS 담당자")
    page.locator("input[name=roles][value=manager]").check()
    button(page, "저장", ".directorySubmit")
    expect(page.locator(".adminRow")).to_have_count(1)
    page.get_by_role("button", name="가입 승인").click()
    expect(page.locator(".adminRow")).to_contain_text(email)
    screenshot(page, "signup-list")
    page.locator(".adminRow").click()
    expect(page.get_by_role("button", name="승인", exact=True)).to_be_disabled()
    expect(page.locator(".reviewGroup")).to_contain_text("조회 · 수행 · 절차 관리")
    page.get_by_role("checkbox", name="EMS 담당자").check()
    expect(page.get_by_label("EMS 업무 권한")).to_have_count(0)
    page.get_by_label("APC 업무 권한").select_option("1")
    expect(page.locator(".directorySubmit")).to_contain_text("2개 중 2개")
    screenshot(page, "signup-review")
    page.set_viewport_size({"width": 390, "height": 844})
    screenshot(page, "signup-review-phone")
    button(page, "승인", ".directorySubmit")
    expect(page.locator(".directoryNote")).to_contain_text("승인했습니다")
    expect(page.locator(".signupCount")).to_have_count(0)
    button(guest, "로그인으로 돌아가기")
    login(guest, email, secret)
    guest.locator(".app").wait_for()
    graph = inspect(guest, "graph")
    assert graph["managed_systems"] == ["EMS"] and set(graph["systems"]) == {"EMS", "APC"}
    guest.close()


def test_signup_rejection_and_second_attempt_without_group(app):
    page, server = app
    email = "operator@example.test"
    secret = secrets.token_urlsafe(6)
    guest = page.context.browser.new_page(viewport={"width": 320, "height": 620}, locale="ko-KR")
    guest.set_default_timeout(6000)
    guest.goto(server.origin)
    signup_form(guest, email, secret)
    guest.get_by_role("checkbox", name="EMS", exact=True).check()
    button(guest, "가입 신청")
    button(guest, "로그인으로 돌아가기")
    login(page, ADMIN, server.password)
    button(page, "관리 설정")
    page.get_by_role("button", name="가입 승인").click()
    page.locator(".adminRow").click()
    button(page, "반려", ".directorySubmit")
    button(page, "신청 반려")
    expect(page.locator(".directoryNote")).to_contain_text("반려했습니다")
    expect(page.locator(".signupCount")).to_have_count(0)
    signup_form(guest, email, secret)
    guest.get_by_role("checkbox", name="EMS", exact=True).check()
    button(guest, "가입 신청")
    button(guest, "로그인으로 돌아가기")
    button(page, "정보 새로고침")
    page.locator(".adminRow").click()
    page.get_by_label("EMS 업무 권한").select_option("2")
    screenshot(page, "signup-direct")
    button(page, "승인", ".directorySubmit")
    expect(page.locator(".directoryNote")).to_contain_text("승인했습니다")
    login(guest, email, secret)
    guest.locator(".app").wait_for()
    graph = inspect(guest, "graph")
    assert not graph["managed_systems"] and graph["systems"] == ["EMS"]
    guest.close()
