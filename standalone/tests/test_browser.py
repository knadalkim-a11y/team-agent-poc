"""Exercise the shipped web bundle through a real browser and two HTTP servers, on loopback only."""

import json
import os
import re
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

from ees.service import Work

from .legacy_connections import legacy_draft
from .test_api76 import plant_doc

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
    # The canvas uses ResizeObserver for measurements and a separate pass
    # to center the transformed viewport. Audit the stable interactive state.
    if page.locator(".free100").count():
        page.evaluate("""async () => {
            let last, stable = 0
            for (let i = 0; stable < 4 && i < 60; i++) {
                await new Promise(done => requestAnimationFrame(done))
                const el = document.querySelector('.free100')
                if (!el) return
                const pose = el.className + el.clientWidth + el.clientHeight + el.style.cssText
                  + el.querySelector('.react-flow__viewport')?.style.transform
                stable = pose === last ? stable + 1 : 0
                last = pose
            }
        }""")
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


def open_spec_editor(page):
    button(page, "상세 요청 설정")
    button(page, "OpenAPI 불러오기", ".direct109")
    button(page, "예시와 결과 열 설정", "dialog.viewDialog109[open]")


def open_manual_registration(page):
    open_spec_editor(page)
    button(page, "직접 입력", ".reg-bar")


def manual_session(page, *, resume=False):
    """Exercise the GSOP step-by-step runner, including historical and manual-only procedures."""
    header = page.locator(".procedureActions")
    header.wait_for()
    read = header.get_by_role("button", name="GSOP 읽기", exact=True)
    if not read.count():
        if resume:
            page.locator(".liveJump").click()
        else:
            button(page, "전체 실행", ".procedureActions")
        return
    if read.get_attribute("aria-expanded") != "true":
        read.click()
    expect(page.locator(".reader")).to_be_visible()
    button(page, "한 작업씩 수행", ".reader")


def expand_outline(page):
    # The approved library keeps its inline tree folded until the user asks.
    toggle = page.locator(".library .expand97")
    expect(toggle).to_be_visible()
    if toggle.get_attribute("aria-expanded") == "false":
        toggle.click()
    expect(page.locator("#outline97")).to_be_visible()


def procedure_action(page, label):
    expect(page.get_by_role("button", name="절차 더보기")).to_have_count(0)
    button(page, label, "main")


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
    expect(page.locator(".adminRow").filter(has_text="지그 유지보전")).to_have_count(1)
    services = inspect(page, "admin")["services"]
    service = next(row["id"] for row in services if row["name"] == "지그 유지보전")
    page.locator(".adminRow").filter(has_text="지그 유지보전").click()
    page.locator(".connectionHelp summary").click()
    expect(page.locator(".connectionHelp code")).to_contain_text("connect-ees-api.ps1")
    expect(page.locator(".connectionHelp code")).to_contain_text(service)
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
    for i, (name, path, desc, label, key, output, result) in enumerate(apis):
        if i:
            button(page, "새 도구", ".bar")
        open_manual_registration(page)
        button(page, "서비스 경로로 등록", ".reg-bar")
        page.locator(".other87 summary").click()
        button(page, "상세 명세", ".other87")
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
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    button(page, "일괄 작성")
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
    button(page, "초안 실행", ".bar")
    button(page, "초안 실행", ".aPrep")
    page.locator(".aPaper").wait_for()
    assert not inspect(page, "workspace")["runs"]
    button(page, "편집으로", ".bar")
    expect(page.locator(".aWire").first).to_be_visible()
    button(page, "게시", ".bar")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(PROCEDURE)
    screenshot(page, "procedure")


def execute(page):
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    field(page, "관리 번호 *", "230")
    button(page, "입력 저장")
    button(page, "API 실행")
    expect(page.locator(".aResult td").first).to_contain_text("JIG-203")
    button(page, "완료", ".aChoices")
    button(page, "결과 확정")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    button(page, "API 실행")
    expect(page.locator(".aResult td").first).to_contain_text("보전 완료")
    expect(page.locator(".aSource").first).to_contain_text("JIG-203")
    screenshot(page, "execution")
    button(page, "완료", ".aChoices")
    button(page, "결과 확정")
    button(page, "수행 마치기", ".bar")
    button(page, "마치기", ".replace83")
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
    expand_outline(page)
    page.locator(".jobRow").filter(has_text="최근 보전 상태 확인").click()
    procedure_action(page, "업무 연결")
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
    button(page, "도구 목록", ".bar")
    page.locator(".toolLibrary .jump").filter(has_text="지그 정보 조회").click()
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
        # Publishing a custom workflow does not displace the pre-registered catalog.
        page.goto(server.origin + "/examples?view=equipment")
        expect(page.locator(".bookTitle")).to_contain_text("설비 일상 점검")
        assert len(inspect(page, "graph")["workflows"]) == 7
        assert inspect(page, "workspace")["runs"] == [run]
        assert inspect(page, path)["run"]["attempts"] == saved["attempts"]
        assert len(calls) == 2


def run_selected(page, label, value):
    page.get_by_role("combobox", name=label).select_option(label=value)
    button(page, "입력 저장")
    button(page, "연결된 API 실행")


def end_selected(page, note, manual=False, required=False):
    button(page, "완료", ".aChoices")
    field(page, ("확인 메모 (필수)" if manual else "확인 근거 (필수)") if required else "확인 내용", note)
    button(page, "판정 기록" if manual else "결과 확정")
    button(page, "수행 마치기", ".bar")
    button(page, "마치기", ".replace83")
    page.locator(".attempts").first.wait_for()


def test_installed_catalog_uses_the_normal_map_editor_and_ledger(app):
    page, server = app
    login(page, ADMIN, server.password)
    expect(page.locator(".bookTitle")).to_contain_text("교대 전 설비 점검")
    space(page, "map")
    expect(page.locator(".vertex")).to_have_count(9)
    expect(page.locator("body")).not_to_contain_text("예시")
    page.locator('[data-node^="proc:"]').filter(has_text="설비 일상 점검").wait_for()
    graph = inspect(page, "graph")
    assert len(graph["workflows"]) == 6 and len(graph["apis"]) == 11 and not graph["runs"]
    assert not any("예시" in item["name"] for item in graph["workflows"] + graph["apis"])
    screenshot(page, "workspace-map")

    space(page, "tools")
    button(page, "도구 목록", ".bar")
    cards = page.locator(".toolLibrary .jump")
    expect(cards).to_have_count(11)
    expect(page.locator(".toolLibrary")).not_to_contain_text("예시")
    cards.filter(has_text="설비 목록 조회").click()
    expect(page.locator(".toolPanel")).to_contain_text("설비 일상 점검")
    screenshot(page, "workspace-tools")
    expect(page.get_by_label("생산 라인 시험값", exact=True)).to_have_value("A")
    button(page, "시험 조회")
    expect(page.locator(".tool88")).to_contain_text("조회 완료 · 6건")
    expect(page.locator(".tableClip88 tbody tr")).to_have_count(5)
    button(page, "6건 모두 보기", ".tool88")
    expect(page.locator(".tool88")).to_contain_text("EQ-06")
    screenshot(page, "workspace-api")
    page.get_by_label("생산 라인 시험값", exact=True).select_option("B")
    button(page, "시험 조회")
    expect(page.locator(".tool88")).to_contain_text("EQ-11")
    assert not inspect(page, "graph")["runs"]
    space(page, "guide")
    expect(page.get_by_role("button", name="절차 목록 접기")).to_be_visible()
    rows = page.locator(".library .jump")
    expect(rows).to_have_count(6)
    expect(page.locator(".library")).not_to_contain_text("예시")
    rows.filter(has_text="설비 일상 점검").click()
    expect(page.locator(".bookTitle")).to_contain_text("설비 일상 점검")
    button(page, "절차 목록 접기")
    button(page, "API 연결", ".publishedPaths")
    expect(page.locator(".taskStep.chosen")).to_have_count(0)
    page.locator(".chooseStep").first.click()
    button(page, "작업 상세")
    expect(page.locator(".jobFacts85")).to_contain_text("조회 후 진행")
    expect(page.locator(".jobFacts85")).not_to_contain_text("담당자 확인 · 조회 후 진행")
    button(page, "닫기", ".infoTask84")
    published_url = page.url
    screenshot(page, "workspace-guide")

    button(page, "절차 목록 펼치기")
    expand_outline(page)
    procedure_action(page, "절차 복제")
    field(page, "새 절차 이름", "주간 설비 점검")
    screenshot(page, "workspace-copy")
    button(page, "복제하고 편집")
    page.locator(".fold85 summary").filter(has_text="작업 관리").click()
    button(page, "기존 도구와 판정 설정", ".inspector79")
    expect(page.locator(".u71-card")).to_have_count(2)
    expect(page.locator("main")).to_contain_text("결과 연결 1개")
    expect(page.locator("main")).to_contain_text("주간 설비 점검")
    screenshot(page, "workspace-editor")
    assert len(inspect(page, "graph")["workflows"]) == 6
    page.goto(published_url)
    manual_session(page)
    expect(page.locator(".aPrep")).to_contain_text("내장 데이터를 조회합니다")
    button(page, "업무 시작")
    run_selected(page, "생산 라인", "A라인")
    expect(page.locator(".c71-result")).to_contain_text("6건 중 4건 선별")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    run_selected(page, "근무조", "주간")
    expect(page.locator(".c71-result")).to_contain_text("4회 조회 · 4건 중 2건 선별")
    expect(page.locator(".c71-table tbody tr")).to_have_count(2)
    expect(page.locator(".c71-table td")).to_have_text(
        ["EQ-03", "아니요", "08:53", "EQ-06", "아니요", "기록 없음"]
    )
    page.locator(".c71-result").scroll_into_view_if_needed()
    screenshot(page, "workspace-results")
    page.locator(".full83:not([open]) > summary").click()
    button(page, "요청별로 보기")
    expect(page.locator(".c71-calllist")).to_contain_text("EQ-04")
    button(page, "조회 내역 접기")
    assert not page.locator('[data-space="records"] .count').count()
    end_selected(page, "현장 기록 대조 완료")
    (record,) = inspect(page, "graph")["runs"]
    assert record["name"] == "설비 일상 점검" and record["status"] == "completed"
    assert record["local"]
    path = "workspace?run_id=" + record["id"]
    original = inspect(page, path)["run"]
    assert len(original["attempts"]) == 2
    screenshot(page, "workspace-record")
    server.start()
    page.reload()
    page.locator(".attempts").first.wait_for()
    assert original["attempts"] == inspect(page, path)["run"]["attempts"]
    assert [p["id"] for p in inspect(page, "graph")["workflows"]] == [p["id"] for p in graph["workflows"]]


@pytest.mark.parametrize("prompt", [False, True], ids=["constant", "at_run"])
def test_use_a_registered_provider_in_a_new_gsop(app, prompt):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    button(page, "일괄 작성")
    field(page, "절차 이름", "라인별 설비 운전 상태")
    field(page, "작업 목록", "[확인]\n설비 상태 확인")
    button(page, "절차 만들기")
    button(page, "API 연결", ".c71-panel")
    field(page, "API 검색", "설비 목록 조회")
    page.locator(".c71-options button").filter(has_text="설비 목록 조회").click()
    line = page.get_by_role("combobox", name="생산 라인", exact=True)
    expect(line).to_contain_text("A라인")
    line.select_option(label="B라인")
    expect(line).to_have_value("B")
    if prompt:
        page.get_by_label("생산 라인 입력 방식").select_option(label="실행 시 입력")
    else:
        screenshot(page, "workspace-reuse")
    button(page, "API 연결하기", "dialog")
    button(page, "초안 저장", ".bar")
    expect(page.locator(".aBanner small").first).to_contain_text("저장한 초안")
    button(page, "게시", ".bar")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("라인별 설비 운전 상태")
    manual_session(page)
    button(page, "업무 시작")
    if prompt:
        run_selected(page, "생산 라인", "B라인")
    else:
        button(page, "연결된 API 실행")
    expect(page.locator(".c71-table tbody tr")).to_have_count(5)
    expect(page.locator(".c71-table")).to_contain_text("EQ-11")
    end_selected(page, "B라인 설비 확인")
    graph = inspect(page, "graph")
    assert len(graph["workflows"]) == 7 and len(graph["apis"]) == 11
    assert len(graph["runs"]) == 1 and graph["runs"][0]["local"]


def test_legacy_links_nested_calls_and_empty_results_on_phone(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    page.goto(server.origin + "/examples?view=alarms")
    expect(page.locator(".bookTitle")).to_contain_text("설비 알람 대응")
    assert urlsplit(page.url).path == "/procedures"
    button(page, "API 연결", ".publishedPaths")
    page.locator(".chooseStep").first.click()
    # Both fields go to the next API in the very same task.
    uses = page.locator(".chosen .stepUse")
    expect(uses).to_have_count(2)
    expect(page.locator(".stepField")).to_have_count(0)
    uses.first.press("Enter")
    expect(page.locator(".stepField")).to_have_text("필드 2개")
    page.locator(".stepField").click()
    page.locator(".fieldChoices").get_by_text("설비 ID", exact=True).click()
    expect(page.locator(".chosen .stepField")).to_contain_text("설비 ID")
    expect(page.locator(".jobRow[data-wire]")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(page.locator(".chosen .stepField")).to_have_text("필드 2개")
    uses.last.click()
    expect(uses.last).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".stepUseLine").first.locator(".stepField")).to_have_text("필드 2개")
    screenshot(page, "guide-alarm-internal")
    button(page, "작업 상세")
    expect(page.locator(".miniPlan86 > div > b")).to_have_count(2)
    button(page, "닫기", ".infoTask84")
    screenshot(page, "workspace-alarm")
    manual_session(page)
    button(page, "업무 시작")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-table tbody tr")).to_have_count(4)
    expect(page.locator(".c71-table tbody tr").nth(0)).to_contain_text("접점 마모 점검")
    expect(page.locator(".c71-table tbody tr").nth(1)).to_contain_text("배선·커넥터 확인")
    page.locator(".full83:not([open]) > summary").click()
    button(page, "1. 설비 알람 조회", ".c71-tabs")
    expect(page.locator(".c71-result")).to_contain_text("8건 중 4건 선별")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    end_selected(page, "설비별 조치 지침과 담당 조직 대조", manual=True)
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(server.origin + "/examples?view=lots")
    expect(page.locator(".bookTitle")).to_contain_text("LOT 온도 검증")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, "workspace-390")
    manual_session(page)
    button(page, "업무 시작")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-result")).to_contain_text("9건 중 4건 선별")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    button(page, "연결된 API 실행")
    expect(page.locator(".c71-result")).to_contain_text("검토 대기")
    page.locator(".c71-table").scroll_into_view_if_needed()
    screenshot(page, "workspace-results-390")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    end_selected(page, "LOT-104 검토 대기")
    page.goto(server.origin + "/examples")
    expect(page.locator(".bookTitle")).to_contain_text("빈 회의실 찾기")
    manual_session(page)
    button(page, "업무 시작")
    run_selected(page, "참석 인원", "12명")
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    run_selected(page, "회의 시작 시각", "14시")
    expect(page.locator(".c71-result")).to_contain_text("1건 중 0건 선별")
    expect(page.locator(".c71-table")).to_have_count(0)
    end_selected(page, "회의 시간 조정 필요", required=True)
    assert len(inspect(page, "graph")["runs"]) == 3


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
    expect(page.locator(".toolLibrary")).to_be_visible()
    for width in (1440, 800):
        page.set_viewport_size({"width": width, "height": 960})
        if width == 800:
            expect(page.get_by_role("button", name="도구 검색", exact=True)).to_be_visible()
        expect(page.get_by_role("button", name="새 도구", exact=True)).to_have_count(0)
        expect(page.locator(".toolWorkspaceEditor")).to_have_count(0)
    page.set_viewport_size({"width": 1440, "height": 960})
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    field(page, "절차 이름", "설비 일상점검")
    # Cancelling browser navigation must leave the editor and text intact.
    page.once("dialog", lambda d: d.dismiss())
    page.go_back()
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_value("설비 일상점검")
    button(page, "업무 절차", ".workbar")
    prompt = page.get_by_role("alertdialog")
    expect(prompt).to_contain_text("저장하지 않고 이동할까요?")
    expect(prompt.get_by_role("button", name="취소")).to_be_focused()
    page.keyboard.press("Escape")
    expect(prompt).not_to_be_visible()
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_value("설비 일상점검")
    button(page, "업무 절차", ".workbar")
    button(page, "입력 버리고 이동", "dialog.confirmation")
    expect(page.locator('input[aria-label="절차 이름"]')).to_have_count(0)
    workflows = inspect(page, "workspace")["workflows"]
    assert {item["name"] for item in workflows} == {
        "설비 일상 점검",
        "설비 알람 대응",
        "설비 이상 점검",
        "교대 전 설비 점검",
    }
    assert all(item["published_version"] == 1 for item in workflows)


def test_account_displays_loaded_version_and_server_deployment(app):
    page, server = app
    loaded = "c7ca39d43210" + "a" * 28
    page.locator('meta[name="ees-workflow-sha"]').evaluate("(tag, sha) => tag.content = sha", loaded)
    headers = {"x-ees-workflow": loaded, "x-ees-deployed-at": "2026-12-30T09:18:42Z"}
    page.route("**/api/health", lambda route: route.fulfill(json={"ok": True}, headers=headers))
    with page.expect_response("**/api/health"):
        login(page, ADMIN, server.password)
    account = page.locator(".profile")
    expect(account).to_have_attribute("title", re.compile(r"현재 버전  c7ca39d43210.*18:18:42 KST", re.S))
    account.click()
    info = page.locator(".profileMenu .deployment")
    expect(info).to_contain_text("현재 버전")
    expect(info.locator("dd")).to_have_text(["c7ca39d43210", "2026. 12. 30. 18:18:42 KST"])
    screenshot(page, "account-deployment")

    headers.update({"x-ees-workflow": "b" * 40, "x-ees-deployed-at": "2026-12-30T09:21:06Z"})
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(info.locator("dt")).to_have_text(["화면 버전", "서버 버전", "서버 배포 시각"])
    expect(info.locator("dd")).to_have_text(["c7ca39d43210", "b" * 12, "2026. 12. 30. 18:21:06 KST"])
    page.set_viewport_size({"width": 360, "height": 740})
    expect(info).to_be_in_viewport(ratio=1)
    assert info.evaluate("el => el.scrollWidth <= el.clientWidth")
    screenshot(page, "account-deployment-mobile")

    headers.clear()
    headers["x-ees-workflow"] = loaded
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(info.locator("dd")).to_have_text(["c7ca39d43210", "기록 없음"])
    button(page, "닫기", ".sheetHead")
    button(page, "메뉴 펼치기")
    page.locator(".profile").click()
    expect(info).to_contain_text("기록 없음")


def test_new_version_waits_for_draft_save_and_explicit_reload(app):
    page, server = app
    commit = os.environ.get("GITHUB_SHA") or "a" * 40

    def health(route):
        route.fulfill(json={"ok": True}, headers={"x-ees-workflow": commit})

    # The local test server lacks the commit header added by the Windows launcher.
    page.route("**/api/health", health)
    with page.expect_response("**/api/health"):
        login(page, ADMIN, server.password)
    button(page, "절차 등록")
    button(page, "전체 그래프")
    title = "교대 전 인수인계"
    name = page.get_by_label("절차 이름", exact=True)
    name.fill(title)
    notice = page.get_by_role("status", name="버전 안내")
    expect(notice).not_to_be_visible()

    commit = "b" * 40
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(notice).to_contain_text("새 버전이 준비됐습니다.")
    notice.get_by_role("button", name="버전 안내 닫기").click()
    with page.expect_response("**/api/health"):
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(notice).not_to_be_visible()
    commit = "c" * 40
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(notice).to_be_visible()
    expect(name).to_have_value(title)
    reload_button = notice.get_by_role("button", name="새로고침", exact=True)
    reload_button.click()
    expect(notice).to_contain_text("작성 중인 내용을 먼저 저장해 주세요.")
    expect(name).to_have_value(title)
    screenshot(page, "workflow-version-notice")
    # The phone layout adds a second row of controls below the graph.
    desktop = page.viewport_size
    page.set_viewport_size({"width": 390, "height": 844})
    expect(notice).to_be_in_viewport(ratio=1)
    screenshot(page, "workflow-version-notice-mobile")
    assert notice.evaluate(
        "el => el.getBoundingClientRect().top >= document.querySelector('.footCanvas100').getBoundingClientRect().bottom"
    )
    page.set_viewport_size(desktop)

    page.get_by_label("시스템", exact=True).select_option("EMS")
    task = page.get_by_label("첫 작업 이름", exact=True)
    task.fill("점검 기록 확인")
    task.press("Enter")
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    with page.expect_event("load"):
        reload_button.click()
    page.locator("main .bar").wait_for()
    assert any(w.get("draft", {}).get("name") == title for w in inspect(page, "workspace")["workflows"])


def test_navigation_search_and_graph_controls(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    button(page, "일괄 작성")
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
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("설비 일상점검")
    button(page, "설비 일상점검 즐겨찾기 추가")
    expect(page.locator(".rail")).to_be_visible()
    expect(page.locator(".pins").first).to_contain_text("설비 일상점검")
    procedure_action(page, "GSOP 읽기")
    expect(page.locator("section.reader")).to_contain_text("점검표 확인")
    page.reload()
    expect(page.locator("section.reader")).to_contain_text("점검표 확인")
    expect(page.locator(".rail")).to_be_visible()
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
            page.locator(".chosen79 .nodeHeader79").first.click()
            button(page, "작업 실행")
            panel = page.locator(".unitPanel84")
            expect(panel).to_contain_text("점검표 확인")
            panel.get_by_role("button", name="실행 패널 닫기", exact=True).click()
            expect(panel).not_to_be_visible()
        for target in ("map", "tools", "records", "guide"):
            space(page, target)
            expect(page.locator("main h1").first).to_be_visible()
            assert page.evaluate("""() => {
              const bar=document.querySelector('main .bar')
              return document.documentElement.scrollWidth <= window.innerWidth &&
                bar.scrollWidth <= bar.clientWidth + 2
            }"""), (target, width)


def publish_fixture(page, name, count=1, *, sequential=False, first_connection=None):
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
            if index == 0 and first_connection:
                nodes[key].update(mode="tool", api_connections=[first_connection])
            nodes[stage]["children"].append(key)
            previous = key
    definition = {
        "name": name,
        "category": "ops",
        "system_id": "EMS",
        "nodes": nodes,
        "execution_scope": "system",
    }
    if sequential:
        definition["job_order"] = "sequential"
    return publish_definition(page, definition)


def submit_fixture(page, action, revision=0, **values):
    return page.evaluate(
        """async command => {
          const headers = { 'x-ees-request': 'workspace', 'content-type': 'application/json' }
          headers['x-ees-csrf'] = (await (await fetch('/api/session', {headers})).json()).csrf
          const response = await fetch('/api/command', { method:'POST', headers,
            body:JSON.stringify({request_id: crypto.randomUUID(), ...command}) })
          const data = await response.json()
          if (!response.ok) throw Error(data.error?.message)
          return data
        }""",
        dict(action=action, expected_revision=revision, **values),
    )


def publish_definition(page, definition, *, legacy_server=None):
    saved = (
        legacy_draft(Work(legacy_server.data), definition)
        if legacy_server
        else submit_fixture(page, "create_workflow", definition=definition, system_id=definition["system_id"])
    )
    key, revision = saved["workflow_id"], saved["revision"]
    submit_fixture(page, "validate_workflow", revision, workflow_id=key)
    submit_fixture(page, "publish_workflow", revision, workflow_id=key)
    return key


def publish_jig_flow(page, *, extra_field=False):
    """Register the design example through the application, without invoking its APIs."""
    labels = {
        "line": "라인",
        "lineCode": "라인 코드",
        "targetId": "대상 ID",
        "classCode": "분류 코드",
        "maxUses": "허용 횟수",
        "ruleId": "기준 ID",
        "useCount": "사용 횟수",
        "ruleMatch": "등록 기준",
        "lastCheck": "이전 점검",
        "owner": "담당자",
        "nextShift": "다음 근무조",
    }
    stages = [
        (
            "대상 선정",
            [
                ("지그와 담당 라인 확인", "지그 번호와 담당 라인을 확인합니다.", [], []),
                (
                    "지그 선택",
                    "담당 라인에서 등록할 지그를 선택합니다.",
                    ["line"],
                    ["lineCode", "targetId", "classCode"],
                ),
                (
                    "수명 기준 조회",
                    "지그 종류별 허용 사용 횟수를 조회합니다.",
                    ["classCode"],
                    ["maxUses", "ruleId"],
                ),
            ],
        ),
        (
            "등록",
            [
                ("사용 횟수 조회", "선택한 지그의 누적 사용 횟수를 불러옵니다.", ["targetId"], ["useCount"]),
                ("등록 기준 대조", "사용 횟수를 등록 기준과 비교합니다.", ["useCount", "ruleId"], ["ruleMatch"]),
                ("이전 점검 이력 조회", "이전 점검에서 이상이 있었는지 확인합니다.", ["targetId"], ["lastCheck"]),
            ],
        ),
        (
            "결과 인계",
            [
                ("담당자 확인", "관리 구역의 담당자를 찾습니다.", [], ["owner"]),
                ("지그 정보 등록", "점검 결과를 확인하고 지그를 등록합니다.", [], []),
                ("다음 근무조 확인", "같은 라인의 다음 근무조를 찾습니다.", ["lineCode"], ["nextShift"]),
                ("결과 인계", "등록 결과를 다음 근무조에 인계합니다.", [], []),
            ],
        ),
    ]
    title = "검사 지그 등록"
    nodes = {"p": dict(id="p", type="p", name=title, children=[], parent=None, deps=[])}
    producers = {}
    service = None
    for i, (stage_name, jobs) in enumerate(stages, 1):
        stage = f"stage-{i}"
        nodes[stage] = dict(id=stage, name=stage_name, type="t", parent="p", children=[], deps=[])
        nodes["p"]["children"].append(stage)
        for j, (name, instructions, inputs, outputs) in enumerate(jobs, 1):
            key = f"job-{i}-{j}"
            if extra_field and key == "job-2-3":
                inputs = [*inputs, "lineCode"]
            nodes[stage]["children"].append(key)
            job = dict(
                id=key,
                name=name,
                type="j",
                parent=stage,
                children=[],
                deps=[],
                instructions=instructions,
                mode="tool" if outputs else "human",
                result_block="human_confirm",
                human_confirmation=True,
            )
            nodes[key] = job
            if not outputs:
                continue
            api_name, path = {
                "job-1-2": ("일상 점검 대상 조회", "v1/ems1/targets"),
                "job-1-3": ("검사 지그 수명 기준 조회", "v1/ems1/assets/2/rules"),
            }.get(key, (name, key))
            api = {
                "name": api_name,
                "purpose": instructions,
                "method": "GET",
                "url": f"https://ems.example/{path}",
                "inputs": [
                    dict(name=v, label=labels[v], type="string", required=True, **{"in": "query"}) for v in inputs
                ],
                "fields": [dict(path=v, type="string", label=labels[v]) for v in outputs],
            }
            if service:
                api["service_id"] = service
            saved = submit_fixture(
                page, "api_save", api=api, **({} if service else {"service_name": "검사 지그"})
            )["api"]
            service = saved["service_id"]
            bindings = {}
            for field_name in inputs:
                if field_name == "line":
                    bindings[field_name] = {"constant": "PRIVATE-LINE-A"}
                else:
                    source = producers[field_name]
                    if source not in job["deps"]:
                        job["deps"].append(source)
                    bindings[field_name] = {
                        "result": dict(job_id=source, connection_id="link", field=field_name, mode="one")
                    }
            producers.update({output: key for output in outputs})
            job["api_connections"] = [
                dict(id="link", operation_id=saved["id"], version=1, inputs=bindings, outputs=outputs)
            ]
    return publish_definition(
        page,
        dict(
            name=title,
            category="setup",
            system_id="EMS",
            nodes=nodes,
            execution_scope="system",
            job_order="sequential",
        ),
    )


def test_procedure_focus_and_field_fan_out(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    key = publish_jig_flow(page)
    url = server.origin + f"/procedures?id={key}&v=1"
    page.set_viewport_size({"width": 1024, "height": 757})
    page.goto(url)
    button(page, "API 연결", ".publishedPaths")
    cards = page.locator(".taskStep")
    selected = page.locator(".taskStep.chosen")
    fields = page.locator(".stepField")
    expect(cards).to_have_count(10)
    expect(page.locator(".jobRow")).to_have_count(10)
    expect(page.locator(".library")).to_be_visible()
    button(page, "메뉴 펼치기")
    expect(page.locator(".rail")).to_be_visible()
    button(page, "메뉴 닫기", ".rail")
    expect(page.locator(".rail, .infoTask84, .stepField, .taskStep.chosen")).to_have_count(0)
    expect(page.locator(".orderWire")).to_have_attribute("d", re.compile("^M "))
    screenshot(page, "guide-overview")
    expand_outline(page)
    page.locator(".jobRow").nth(1).click()
    expect(selected).to_contain_text("등록할 지그")
    expect(page.locator(".jobRow[data-wire]")).to_have_count(4)
    expect(fields).to_have_text(["분류 코드", "대상 ID", "대상 ID", "라인 코드"])
    expect(page.locator(".taskWires > g")).to_have_count(3)
    screenshot(page, "guide-fan-out")
    # Dragging from an unselected card must scroll, never activate it.
    box = cards.nth(4).locator(".chooseStep").bounding_box()
    page.mouse.move(box["x"] + 70, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] + 70, box["y"] - 395, steps=12)
    page.mouse.up()
    expect(selected).to_contain_text("등록할 지그")
    page.locator(".returnStep").click()
    expect(selected.locator(".chooseStep")).to_be_focused()
    expect(selected).to_be_in_viewport()
    fields.nth(1).click()
    expect(fields).to_have_count(2)
    expect(fields.first).to_contain_text("targetId")
    expect(page.locator(".taskWires > g")).to_have_count(1)
    page.keyboard.press("Escape")
    expect(fields).to_have_count(4)
    page.keyboard.press("Escape")
    expect(fields).to_have_count(0)
    expect(selected).to_have_count(0)
    third = cards.nth(2).locator(".chooseStep")
    third.focus()
    page.keyboard.press("Enter")
    expect(third).to_be_focused()
    expect(fields).to_have_text(["분류 코드", "기준 ID"])
    button(page, "작업 상세")
    detail = page.locator(".infoTask84")
    detail.locator(".apiTech86 > summary").click()
    expect(detail).to_contain_text("허용 횟수")
    expect(detail).to_contain_text("/v1/ems1/assets/2/rules")
    expect(detail).not_to_contain_text("classCode")
    button(page, "필드명", ".infoTask84")
    expect(detail).to_contain_text("classCode")
    page.keyboard.press("Escape")
    expect(detail).not_to_be_visible()
    expect(page.locator(".stepDetail")).to_be_focused()
    page.reload()
    button(page, "API 연결", ".publishedPaths")
    expect(selected).to_contain_text("허용 사용 횟수")
    expect(page.locator(".spaceStrip")).to_be_visible()
    page.keyboard.press("/")
    search = page.locator(".library input")
    expect(search).to_be_focused()
    search.fill("검사 지그 등록")
    expect(page.locator(".library .jump")).to_have_count(1)
    screenshot(page, "guide-with-panels")
    button(page, "작업 흐름 넓게 보기")
    expect(page.locator(".structure")).not_to_be_visible()
    expect(page.locator(".library")).not_to_be_visible()
    expect(page.locator(".rail")).not_to_be_visible()
    page.keyboard.press("Escape")
    expect(search).to_have_value("검사 지그 등록")
    expect(page.locator(".spaceStrip")).to_be_visible()
    button(page, "절차 목록 접기")
    for width in (1440, 1024, 736, 540, 390, 320):
        page.set_viewport_size({"width": width, "height": 757})
        expect(page.locator(".library, .structure")).not_to_be_visible()
        assert page.locator(".flowViewport").evaluate("""el => {
          const right=el.getBoundingClientRect().left+el.clientWidth
          return el.scrollWidth<=el.clientWidth && [...el.querySelectorAll('.stepField')].every(chip=>{
            const box=chip.getBoundingClientRect()
            return box.left>chip.closest('.taskStep').getBoundingClientRect().right && box.right<=right
          })
        }"""), width
    button(page, "절차 구성")
    page.locator(".procedureDrawer .jobRow").nth(1).click()
    expect(page.locator(".procedureDrawer")).to_have_count(0)
    expect(fields).to_have_count(4)
    screenshot(page, "guide-phone")
    button(page, "작업 상세")
    expect(detail).not_to_contain_text("PRIVATE-LINE-A")
    expect(detail).to_contain_text("고정값")
    screenshot(page, "guide-phone-detail")
    button(page, "닫기", ".infoTask84")
    expect(detail).not_to_be_visible()
    assert not inspect(page, "graph")["runs"]
    page.goto(server.origin + f"/procedures?id={key}&v=2&job=job-1-2&detail=1")
    expect(page.locator("main")).to_contain_text("선택한 판은 현재 게시되어 있지 않습니다")
    expect(page.locator(".taskStep,.infoTask84,.stepField")).to_have_count(0)
    button(page, "현재 게시본 보기")
    button(page, "API 연결", ".publishedPaths")
    expect(cards).to_have_count(10)
    expect(selected).to_have_count(0)


def test_multiple_fields_between_same_jobs(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    key = publish_jig_flow(page, extra_field=True)
    page.goto(server.origin + f"/procedures?id={key}&job=job-1-2&v=1")
    button(page, "API 연결", ".publishedPaths")
    fields = page.locator(".stepField")
    expect(fields).to_have_text(["분류 코드", "대상 ID", "필드 2개", "라인 코드"])
    fields.nth(2).click()
    choices = page.get_by_role("dialog", name="연결 필드 선택")
    expect(choices.locator(".jump")).to_have_count(2)
    choices.get_by_text("라인 코드", exact=True).click()
    expect(fields).to_have_text(["라인 코드lineCode", "라인 코드lineCode"])
    expect(page.locator(".taskWires > g")).to_have_count(1)
    fields.first.click()
    expect(fields).to_have_count(4)
    # Finder and browser history change the job without going through the tree.
    fields.nth(1).click()
    expect(fields).to_have_count(2)
    page.keyboard.press("Control+k")
    page.locator(".finder input").fill("수명 기준 조회")
    page.keyboard.press("Enter")
    expect(page.locator(".taskStep.chosen")).to_contain_text("허용 사용 횟수")
    expect(fields).to_have_text(["분류 코드", "기준 ID"])
    fields.last.click()
    expect(fields).to_have_count(1)
    page.go_back()
    expect(fields).to_have_text(["분류 코드", "대상 ID", "필드 2개", "라인 코드"])


def test_long_graph_and_phone_drilldown(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    key = publish_fixture(page, "정기 보전 점검", 40)
    for i in range(9):
        publish_fixture(page, f"{i + 1}구역 지그 일상점검")
    page.goto(server.origin + "/map")
    expect(page.locator(".vertex.system")).to_have_count(3)
    expect(page.locator(".vertex")).to_have_count(19)  # 16 procedures in 3 systems
    page.locator('button[data-node="proc:' + key + '"]').click()
    button(page, "업무 연결", ".bar")
    expect(page.locator(".longTools82")).to_contain_text("40단계")
    button(page, "전체 노드", ".longTools82")
    expect(page.locator(".vertex")).to_have_count(120)
    expect(page.locator(".mapDetail")).to_contain_text("40.2 40구역 보전 판정")
    final = page.locator('[data-node="j:job-40-1"]')
    final.click()
    expect(page.locator(".nodeDetail")).to_contain_text("40.2 40구역 보전 판정")
    expect(page.locator(".detailList .jump.active")).to_be_in_viewport()
    button(page, "절차 열기", ".mapDetail .actions")
    expect(page.locator(".taskStep.chosen")).to_be_in_viewport()
    expand_outline(page)
    expect(page.locator(".jobRow[aria-current]")).to_be_in_viewport()
    expect(page.locator(".taskStep")).to_have_count(80)
    expect(page.locator(".stepField")).to_have_count(0)
    page.locator(".taskStep.chosen .chooseStep").press("Home")
    expect(page.locator(".chooseStep").first).to_be_in_viewport()
    page.locator(".returnStep").click()
    expect(page.locator(".taskStep.chosen .chooseStep")).to_be_focused()
    button(page, "작업 상세")
    expect(page.locator(".infoTask84")).to_contain_text("40구역 보전 판정")
    button(page, "닫기", ".infoTask84")
    procedure_action(page, "GSOP 읽기")
    expect(page.locator(".reader")).to_contain_text("40구역 보전 판정")
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(server.origin + "/map")
    page.locator('[data-node="system:EMS"]').click()
    expect(page.locator(".vertex .nodeLabel")).to_have_count(14)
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
        procedure_action(page, "절차 등록")
        button(page, "전체 그래프")
        button(page, "목록으로 입력", ".onboard101")
        page.get_by_label("시스템", exact=True).select_option("EMS")
        button(page, "일괄 작성")
        field(page, "절차 이름", "지그 점검 보고서")
        button(page, "첫 작업 편집")
        field(page, "작업 이름", "보고서 검토")
        field(page, "수행 내용", "입력한 점검 정보를 바탕으로 간단한 보고서를 작성합니다.")
        page.locator(".u71-other > summary").click()
        button(page, "AI 검토")
        button(page, "게시", ".bar")
        button(page, "게시하기", ".replace83")
        expect(page.locator(".bookTitle")).to_contain_text("지그 점검 보고서")
        manual_session(page)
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
        button(page, "마치기", ".replace83")
        page.locator(".attempts").wait_for()
        assert len(gateway.seen) == 1


def test_task_connections_and_personal_confirmation(app):
    page, server = app
    with transport() as (base, calls):
        login(page, ADMIN, server.password)
        service = configure(page, server, base)
        names = register_tools(page, service, base)
        space(page, "guide")
        procedure_action(page, "절차 등록")
        button(page, "전체 그래프")
        button(page, "목록으로 입력", ".onboard101")
        page.get_by_label("시스템", exact=True).select_option("EMS")
        button(page, "일괄 작성")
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
        expect(page.locator(".c71-panel").get_by_role("button", name="API 연결", exact=True)).to_have_count(0)
        page.get_by_label("확인할 내용", exact=True).fill("보전 이력이 없는 지그를 현장 기록과 대조해 주세요.")
        page.get_by_label("확인할 때 메모 필수").check()
        screenshot(page, "gsop-edit")
        page.locator(".u71-card").nth(1).click()
        connect(names[1])
        button(page, "1.1 작업의 지그 코드 사용", "dialog")
        screenshot(page, "gsop-source")
        button(page, "API 연결하기", "dialog")
        page.get_by_role("switch", name="담당자 확인").click()
        button(page, "초안 저장", ".bar")
        expect(page.locator(".u71-status")).to_contain_text("저장했습니다")
        assert not calls
        button(page, "게시", ".bar")
        button(page, "게시하기", ".replace83")
        expect(page.locator(".bookTitle")).to_contain_text("검사 지그 예방 점검")
        # A pre-114 procedure may also have a second use in the first job.
        # Keep the original guide, wire, personal review and history coverage.
        legacy = next(
            w["draft"]
            for w in inspect(page, "workspace")["workflows"]
            if w.get("draft", {}).get("name") == "검사 지그 예방 점검"
        )
        linked = [n["api_connections"] for n in legacy["nodes"].values() if n.get("api_connections")]
        first = next(links for links in linked if "no" in links[0]["inputs"])
        second = next(links for links in linked if "id" in links[0]["inputs"])
        assert len(first) == len(second) == 1
        first.append(dict(second[0], id="legacy-check"))
        legacy["name"] += " 이전 판"
        next(n for n in legacy["nodes"].values() if n["type"] == "p")["name"] = legacy["name"]
        key = publish_definition(page, legacy, legacy_server=server)
        page.goto(server.origin + f"/procedures?id={key}&v=1")
        expect(page.locator(".bookTitle")).to_contain_text(legacy["name"])
        expand_outline(page)
        procedure_action(page, "절차 복제")
        notice = page.get_by_role("dialog", name="절차 복제")
        expect(notice).to_contain_text("보전 이력 확인")
        expect(notice).to_contain_text("복제할 수 없습니다")
        expect(notice.get_by_role("button", name="복제하고 편집")).to_have_count(0)
        button(page, "확인", "dialog")
        button(page, "API 연결", ".publishedPaths")
        page.locator(".chooseStep").first.click()
        switch = page.get_by_role("switch", name="API 펼치기")
        expect(switch).to_be_checked()
        uses = page.locator(".chosen .stepUse")
        uses.first.click()
        expect(page.locator(".stepField")).to_have_text(["지그 코드", "지그 코드"])
        expect(page.locator(".taskWires [data-source]")).to_have_count(1)
        expect(page.locator(".taskWires [data-receiver]")).to_have_count(2)
        expect(page.locator(".related .stepUse")).to_have_count(1)
        expect(page.locator(".jobRow[data-wire]")).to_have_count(1)
        page.locator(".related .stepUse").click()
        expect(page.locator(".jobRow[aria-current=step]")).to_contain_text("추가 교정 대상 확인")
        expect(uses.first).to_have_attribute("aria-pressed", "true")
        expect(page.locator(".stepField")).to_have_text("지그 코드")
        page.locator(".related .stepUse").press("Enter")
        expect(page.locator(".jobRow[aria-current=step]")).to_contain_text("보전 이력 확인")
        expect(uses.first).to_have_attribute("aria-pressed", "true")
        uses.last.click()
        expect(page.locator(".chosen .stepField")).to_have_text("지그 코드")
        expect(page.locator(".related .stepUse")).to_have_count(0)
        switch.click()
        api = page.get_by_label("연결을 볼 API")
        expect(page.locator(".stepField")).to_have_count(0)
        api.select_option(index=0)
        expect(page.locator(".stepField")).to_have_text("지그 코드")
        api.select_option(index=2)
        expect(page.locator(".stepField")).to_have_count(0)
        api.select_option(index=1)
        expect(page.locator(".stepField")).to_have_text("지그 코드")
        switch.click()
        expect(uses.first).to_have_attribute("aria-pressed", "true")
        expect(page.locator(".stepField")).to_have_count(2)
        assert not calls
        button(page, "작업 상세")
        page.locator(".infoTask84 .apiTech86 > summary").click()
        expect(page.locator(".c71-chain-list").first).to_contain_text(names[1])
        button(page, "닫기", ".infoTask84")
        screenshot(page, "gsop-guide")
        manual_session(page)
        button(page, "업무 시작", ".aPrep")
        assert not calls
        button(page, "연결된 API 실행")
        expect(page.locator(".c71-table")).to_contain_text("보전 완료")
        assert calls == [("/jigs", {"no": ["230"]}), ("/checks", {"id": ["JIG-203"]})]
        expect(page.locator(".u71-runinfo")).to_contain_text("현장 기록")
        button(page, "완료", ".aChoices")
        expect(page.get_by_role("button", name="결과 확정", exact=True)).to_be_disabled()
        field(page, "확인 근거 (필수)", "보전 이력 확인")
        screenshot(page, "gsop-confirm")
        button(page, "결과 확정")
        button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
        button(page, "연결된 API 실행")
        expect(page.locator(".c71-table")).to_contain_text("보전 완료")
        button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
        button(page, "완료", ".aChoices")
        button(page, "판정 기록")
        button(page, "수행 마치기", ".bar")
        button(page, "마치기", ".replace83")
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
        expect(page.locator(".rail")).to_be_visible()
        page.locator(".u71-scope").click()
        button(page, "EMS 이것만 선택")
        screenshot(page, "system-filter")
        button(page, "적용", "dialog")
        page.reload()
        expect(page.locator(".rail")).to_be_visible()
        expect(page.locator(".u71-scope")).to_contain_text("EMS")
        procedure_action(page, "절차 등록")
        button(page, "전체 그래프")
        button(page, "목록으로 입력", ".onboard101")
        button(page, "일괄 작성")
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
            open_manual_registration(page)
            button(page, "서비스 경로로 등록", ".reg-bar")
            page.locator(".other87 summary").click()
            button(page, "상세 명세", ".other87")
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
                expect(page.locator(".c71-sample")).to_have_count(0)
                expect(page.locator(".c71-panel")).not_to_contain_text("EQ-02")
        assert calls == []
        button(page, "게시", ".bar")
        button(page, "게시하기", ".replace83")
        manual_session(page)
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
    # An inaccessible APC bookmark must not offer to start the first EMS workflow.
    guest.set_viewport_size({"width": 1366, "height": 768})
    guest.goto(server.origin + "/examples?view=lots")
    expect(guest.locator(".procedureLinkHelp")).to_contain_text("요청한 절차를 열 수 없습니다")
    expect(guest.locator(".bookTitle")).to_have_text("절차 목록")
    expect(guest.locator(".prepareProcedure, .publishedPaths")).to_have_count(0)
    expect(guest.locator(".library .jump")).to_have_count(4)
    expect(guest.locator(".library")).not_to_contain_text("LOT 온도 검증")
    screenshot(guest, "workspace81-bookmark-denied")
    guest.set_viewport_size({"width": 360, "height": 740})
    guest.reload()
    expect(guest.locator(".procedureLinkHelp")).to_be_visible()
    expect(guest.locator(".prepareProcedure")).to_have_count(0)
    guest.locator(".library .jump").filter(has_text="설비 이상 점검").click()
    expect(guest.locator(".bookTitle")).to_have_text("설비 이상 점검")
    expect(guest.locator(".procedureLinkHelp, .editProcedure")).to_have_count(0)
    expect(guest.locator(".prepareProcedure")).to_be_visible()
    assert not inspect(guest, "graph")["runs"]
    guest.close()


def open_76(page, server, base):
    page.set_viewport_size({"width": 1440, "height": 900})
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    service = submit_fixture(page, "api_service_save", service={"name": "EMS"})["service"]["id"]
    server.env["EES_WORK_API_SERVICES"] = json.dumps({service: {"base_url": base}})
    server.start()
    page.reload()
    page.locator(".app").wait_for()
    space(page, "tools")
    return service


def register_plant(page, *, devices=False):
    doc = plant_doc()
    if devices:
        doc["paths"]["/devices"] = doc["paths"].pop("/equipment")
        doc["paths"]["/devices"]["get"]["summary"] = "설비 목록 조회"
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    page.get_by_label("OpenAPI 문서 선택").set_input_files(
        {"name": "ems.json", "mimeType": "application/json", "buffer": json.dumps(doc).encode()}
    )
    button(page, "입력과 결과 설정")
    page.locator(".other87 summary").click()
    button(page, "설비, 보전 기록 등 · 표 한 줄의 의미 변경")
    field(page, "표 한 줄의 의미 변경", "설비")
    page.get_by_label("표 한 줄의 의미 변경", exact=True).press("Enter")
    page.get_by_label("공장 시험값").select_option(label="서울 공장 (P01)")


def test_openapi_read_without_echo_in_browser(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    register_plant(page)
    assert not hits
    screenshot(page, "live-plant")
    button(page, "시험 조회", ".request87")
    expect(page.locator(".received87")).to_contain_text("EQ-104")
    expect(page.locator(".received87")).to_contain_text("가동 상태")
    expect(page.locator(".received87")).to_contain_text("설비명")
    expect(page.locator(".received87")).to_contain_text("EQ-107")
    expect(page.locator(".received87")).not_to_contain_text("must-never-leave-provider")
    screenshot(page, "live-plant-result")
    page.get_by_label("공장 시험값").select_option("P02")
    expect(page.locator(".received87")).not_to_contain_text("EQ-104")
    expect(page.get_by_role("button", name="목록에 등록")).to_have_count(0)
    button(page, "시험 조회", ".request87")
    expect(page.locator(".received87")).to_contain_text("EQ-302")
    page.set_viewport_size({"width": 400, "height": 840})
    screenshot(page, "live-plant-phone")
    button(page, "목록에 등록")
    button(page, "도구 목록으로", ".received87")
    assert hits == ["/ems/equipment?plantCd=P01", "/ems/equipment?plantCd=P02"]
    page.set_viewport_size({"width": 1440, "height": 900})
    button(page, "도구 목록", ".bar")
    expect(page.locator(".toolLibrary")).to_contain_text("공장별 정비 설비 조회")


def downstream_apis(page, service):
    for name, path, root, field, label in [
        ("설비별 보전 기록 조회", "/history", "items", "task", "보전 내용"),
        ("보전 담당자 연락처 조회", "/contact/{eqId}", "", "owner", "담당자"),
    ]:
        submit_fixture(
            page,
            "api_save",
            api={
                "service_id": service,
                "method": "GET",
                "name": name,
                "purpose": name,
                "url": path,
                "result_path": root,
                "unit": "보전 기록" if root else "담당자",
                "inputs": [
                    {
                        "name": "eqId",
                        "type": "string",
                        "in": "query" if root else "path",
                        "label": "설비 ID",
                        "required": True,
                    }
                ],
                "fields": [
                    {"path": "eqId", "type": "string", "label": "설비 ID"},
                    {"path": field, "type": "string", "label": label},
                    {
                        "path": "day" if root else "extension",
                        "type": "string",
                        "label": "보전일" if root else "내선번호",
                    },
                ],
            },
        )


def start_76(page):
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field(page, "절차 이름", "정비 설비 인계")
    field(page, "1단계 이름", "정비 대상 확인")
    field(page, "1.1 작업", "정비 중인 설비 선별")
    page.get_by_label("1.1 작업", exact=True).press("Enter")
    field(page, "1.2 작업", "설비별 보전 기록 확인")
    page.locator(".write-options button").filter(has_text="필요한 결과").last.click()
    field(page, "필요한 결과 항목", "보전일, 보전 내용")
    button(page, "완료", ".goals-form")
    button(page, "단계 추가", ".author-main")
    field(page, "2단계 이름", "교대 인계")
    field(page, "2.1 작업", "설비별 담당자 연락처 확인")
    page.locator(".write-options button").filter(has_text="필요한 결과").last.click()
    field(page, "필요한 결과 항목", "담당자, 내선번호")
    button(page, "완료", ".goals-form")
    page.get_by_label("2.1 작업", exact=True).press("Enter")
    field(page, "2.2 작업", "다음 근무자에게 인계")
    page.locator(".write-options button").filter(has_text="담당자 확인").last.click()
    field(page, "2.2 완료 기준", "설비별 연락처와 보전 현황을 인계합니다.")
    screenshot(page, "live-start")
    button(page, "편집기에서 열기")
    expect(page.locator(".mapInner79 .card80")).to_have_count(4)
    expect(page.locator(".mapInner79 .chosen79")).to_contain_text("다음 근무자에게 인계")
    first = page.locator('[data-job="1.1"] .nodeHeader79')
    first.focus()
    expect(first).to_be_in_viewport()
    first.click()
    screenshot(page, "live-first")
    button(page, "API 연결", ".inspector79")
    page.locator(".pick-name").filter(has_text="설비 목록 조회").filter(has_text="EMS").click()
    page.get_by_label("공장 호출값", exact=True).select_option("P01")
    button(page, "선별", ".inspector79")
    button(page, "조건 추가", ".inspector79")
    page.get_by_label("선별 1 항목", exact=True).select_option(label="가동 상태")
    field(page, "가동 상태 비교값", "정비")
    button(page, "선별", ".inspector79")
    button(page, "API 호출", ".inspector79")
    expect(page.locator(".live-result")).to_contain_text("EQ-104")
    expect(page.locator(".live-result")).to_contain_text("EQ-101")
    button(page, "표로 보기", ".reply110")
    expect(page.locator(".live-result")).not_to_contain_text("EQ-101")
    screenshot(page, "live-filter")
    button(page, "작업에 연결", ".inspector79")
    expect(page.locator(".inspector79")).to_contain_text("다음 작업에 전달")


def forward_76(page, target):
    button(page, "다음 작업에 전달", ".inspector79")
    page.get_by_label("보낼 결과", exact=True).select_option(label="설비 ID")
    page.get_by_label("전달 방법", exact=True).select_option("api")
    button(page, "API 찾기", ".forward")
    page.locator(".pick-name").filter(has_text=target).click()


@pytest.mark.parametrize("unique", [True, False], ids=["distinct", "per_record"])
def test_76_multiple_reads_and_manual_handoff(app, provider, unique):
    page, server = app
    base, hits = provider
    service = open_76(page, server, base)
    downstream_apis(page, service)
    register_plant(page, devices=True)
    button(page, "시험 조회", ".request87")
    button(page, "목록에 등록")
    button(page, "도구 목록으로", ".received87")
    button(page, "도구 목록", ".bar")
    page.locator(".toolLibrary").filter(has_text="설비 목록 조회").wait_for()
    page.keyboard.press("Escape")
    start_76(page)
    if unique:
        button(page, "원본 JSON", ".reply110")
        page.locator('.reply110 .field110[title="설비 ID 사용"]').filter(has_text="EQ-104").first.click()
        button(page, "다음 API", ".selection110")
        expect(page.locator(".intent110")).to_contain_text("설비 ID")
        button(page, "API 찾기", ".forward")
        page.locator(".pick-name").filter(has_text="설비별 보전 기록 조회").click()
    else:
        forward_76(page, "설비별 보전 기록 조회")
    screenshot(page, "live-history")
    button(page, "요청 확인", ".inspector79")
    button(page, "API 호출 2회", ".confirmLookup86")
    expect(page.locator(".reply110 .correlate110")).to_contain_text("EQ-104")
    button(page, "다음 요청", ".reply110")
    expect(page.locator(".reply110 .correlate110")).to_contain_text("EQ-107")
    expect(page.locator(".endpoint110")).to_contain_text("EQ-107")
    button(page, "표로 보기", ".reply110")
    page.locator(".allRequests110 summary").click()
    expect(page.locator(".inspector79 .pairTop87")).to_contain_text("5건")
    expect(page.locator(".inspector79 .pairArea87 tbody tr")).to_have_count(5)
    expect(page.locator(".inspector79 .pairArea87 th[scope=rowgroup]").first).to_contain_text("EQ-104")
    expect(page.locator(".inspector79 .pairArea87 th[scope=rowgroup]").last).to_contain_text("EQ-107")
    button(page, "작업에 연결", ".inspector79")
    forward_76(page, "보전 담당자 연락처 조회")
    expect(page.locator(".repeat-choice")).to_contain_text("보전 기록 5건 · 설비 2대")
    expect(page.locator(".inspector79").get_by_role("button", name="API 호출")).to_be_disabled()
    screenshot(page, "live-units")
    count = 2 if unique else 5
    page.get_by_role("radio", name=re.compile("설비별로" if unique else "보전 기록마다")).check()
    button(page, "요청 확인", ".inspector79")
    button(page, f"API 호출 {count}회", ".confirmLookup86")
    button(page, "표로 보기", ".reply110")
    page.locator(".allRequests110 summary").click()
    expect(page.locator(".inspector79 .pairTop87")).to_contain_text(f"{count}건")
    button(page, "작업에 연결", ".inspector79")
    expect(page.locator(".mapBar79")).to_contain_text(f"API 호출 {count + 3}회")
    screenshot(page, "live-units-" + str(count))
    # Editing an input clears the downstream results while retaining the saved wiring.
    button(page, "API 펼치기")
    button(page, "API 접기")
    button(page, "API 펼치기")
    api = page.locator(".nodeApi91 .inspect91")
    api.first.focus()
    expect(api.first).to_be_in_viewport()
    api.first.click()
    page.get_by_label("공장 호출값", exact=True).select_option("P02")
    expect(page.locator(".mapBar79")).not_to_contain_text("API 호출")
    api.nth(1).focus()
    expect(api.nth(1)).to_be_in_viewport()
    api.nth(1).click()
    expect(page.locator(".inspector79 .sourceHelp85")).to_contain_text(
        "연결된 값을 쓰려면 아래 API부터 조회하세요."
    )
    expect(page.locator(".inspector79 .prior85")).to_be_enabled()
    expect(page.get_by_role("button", name="API 호출", exact=True)).to_have_count(0)
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("정비 설비 인계")
    assert len(hits) == count + 4
    hits.clear()
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    run_selected(page, "공장", "서울 공장 (P01)")
    for _ in range(2):
        button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
        button(page, "연결된 API 실행")
    expect(page.locator(".c71-head").filter(has_text="원본 5건")).to_contain_text(f"{count}회 조회")
    page.locator(".full83:not([open]) > summary").click()
    button(page, "요청별로 보기")
    if unique:
        expect(page.locator(".c71-calllist")).to_contain_text("EQ-104 · 원본 3건")
        expect(page.locator(".c71-calllist")).to_contain_text("EQ-107 · 원본 2건")
    screenshot(page, "live-requests-" + str(count))
    button(page, re.compile(r"^다음 작업 · \d+\.\d+ "), ".aFoot")
    expect(page.locator(".aChoices")).to_be_visible()
    assert len(hits) == count + 3
    assert hits[:3] == ["/ems/devices?plantCd=P01", "/ems/history?eqId=EQ-104", "/ems/history?eqId=EQ-107"]
    assert hits[3:] == ["/ems/contact/EQ-104"] * (1 if unique else 3) + ["/ems/contact/EQ-107"] * (
        1 if unique else 2
    )
    end_selected(page, "인계 완료", manual=True)
    server.start()
    page.reload()
    page.locator(".attempts").first.wait_for()
    run_id = inspect(page, "workspace")["runs"][0]["id"]
    run = inspect(page, "workspace?run_id=" + run_id)["run"]
    results = [a["result"] for a in run["attempts"] if a["result"] and a["result"].get("connections")]
    calls = {r["connections"][0]["name"]: r["connections"][0] for r in results}
    assert calls["설비 목록 조회"]["received"] == 8
    assert len(calls["설비 목록 조회"]["items"]) == 2
    assert len(calls["설비별 보전 기록 조회"]["items"]) == 5
    final = calls["보전 담당자 연락처 조회"]
    assert len(final["requests"]) == count
    assert sorted(len(r["source_rows"]["eqId"]) for r in final["requests"]) == ([2, 3] if unique else [1] * 5)
    assert len(hits) == count + 3


def test_manual_registration_detects_and_pins_selected_columns(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    screenshot(page, "live-register")
    field(page, "API 이름", "설비별 조회")
    field(page, "요청 경로", "/equipment")
    button(page, "입력 추가")
    field(page, "입력 1 전송 이름", "plantCd")
    button(page, "plantCd 입력 이름 변경")
    field(page, "plantCd 입력 이름 변경", "공장 코드")
    page.get_by_label("plantCd 입력 이름 변경", exact=True).press("Enter")
    field(page, "공장 코드 시험값", "P01")
    assert not hits
    screenshot(page, "live-manual")
    button(page, "시험 조회", ".request87")
    expect(page.get_by_label("설비 ID 사용")).to_be_checked()
    result = page.locator(".received87")
    expect(result).not_to_contain_text("apiKey")
    page.get_by_label("name 사용").uncheck()
    page.get_by_label("상태 사용").uncheck()
    button(page, "설비 ID 열 이름 변경")
    field(page, "설비 ID 열 이름 변경", "설비 번호")
    page.get_by_label("설비 ID 열 이름 변경", exact=True).press("Enter")
    expect(result).to_contain_text("설비 번호")
    expect(result).to_contain_text("EQ-107")
    expect(result.locator("th.omit87")).to_have_count(2)
    expect(result).to_contain_text("1개 열 사용")
    page.set_viewport_size({"width": 1000, "height": 780})
    screenshot(page, "live-manual-tablet")
    button(page, "목록에 등록")
    button(page, "도구 목록으로", ".received87")
    button(page, "도구 목록", ".bar")
    expect(page.locator(".toolLibrary")).to_contain_text("설비별 조회")
    assert hits == ["/ems/equipment?plantCd=P01"]
    saved = next(op for op in inspect(page, "catalog")["api_catalog"]["apis"] if op["name"] == "설비별 조회")
    assert [(f["label"], f["path"]) for f in saved["fields"]] == [("설비 번호", "items[].eqId")]
    metadata = next(op for op in inspect(page, "graph")["apis"] if op["name"] == "설비별 조회")
    assert "P01" not in json.dumps(metadata)
    assert "EQ-107" not in json.dumps(metadata)


def connect_plant_from_task(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field(page, "절차 이름", "설비 인계 준비")
    field(page, "1단계 이름", "설비 상태 파악")
    field(page, "1.1 작업", "정비 설비 확인")
    button(page, "필요한 결과", ".write-options")
    field(page, "필요한 결과 항목", "설비 ID, 가동 상태")
    button(page, "완료", ".goals-form")
    screenshot(page, "live-wanted")
    button(page, "API 연결", ".write-options")
    expect(page.locator(".mapInner79 .chosen79")).to_contain_text("결과 필요")
    screenshot(page, "live-choose")
    button(page, "새 API 등록", ".pickHead104")
    register_plant(page)
    button(page, "시험 조회", ".register-work")
    button(page, "목록에 등록", ".register-work")
    button(page, "이 작업 연결 설정", ".register-work")
    expect(page.locator(".inspector79")).to_contain_text("공장별 정비 설비 조회")
    expect(page.get_by_label("공장 호출값", exact=True)).to_have_value("P01")
    page.get_by_label("공장 호출값", exact=True).select_option("P02")
    button(page, "API 호출", ".inspector79")
    expect(page.locator(".live-result")).to_contain_text("EQ-302")
    button(page, "작업에 연결", ".inspector79")
    expect(page.locator(".mapInner79 .chosen79")).to_contain_text("결과 2개 연결")
    expect(page.locator(".toolbar79")).to_contain_text("설비 인계 준비")
    return page, hits


def test_register_from_task_keeps_workflow_and_never_pins_test_arguments(app, provider):
    page, hits = connect_plant_from_task(app, provider)
    screenshot(page, "live-linked")
    for width in (1000, 400):
        page.set_viewport_size({"width": width, "height": 840})
        expect(page.get_by_role("button", name="초안 저장", exact=True)).to_be_visible()
        screenshot(page, f"live-linked-{width}")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 1440, "height": 900})
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    doc = next(
        w["draft"]
        for w in inspect(page, "workspace")["workflows"]
        if w.get("draft", {}).get("name") == "설비 인계 준비"
    )
    assert "EQ-302" not in json.dumps(doc)
    job = next(n for n in doc["nodes"].values() if n["type"] == "j")
    assert job["requested_outputs"] == ["설비 ID", "가동 상태"]
    assert set(job["api_connections"][0]["inputs"]["plantCd"]) == {"input"}
    assert hits == ["/ems/equipment?plantCd=P01", "/ems/equipment?plantCd=P02"]

    # Later live rows can differ from the successful trials. Show the missing field on the attempt.
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    run_selected(page, "공장", "P04")
    expect(page.locator(".aList .aMessage.err").first).to_contain_text("비어 있는 필수 결과 · 설비 ID")
    assert hits[2:] == ["/ems/equipment?plantCd=P04"]


def test_gap_can_be_saved_but_must_be_covered_before_publication(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    space(page, "guide")
    procedure_action(page, "절차 등록")
    button(page, "전체 그래프")
    button(page, "목록으로 입력", ".onboard101")
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field(page, "절차 이름", "작업자 연락망 확인")
    field(page, "1.1 작업", "연락처 확인")
    button(page, "필요한 결과", ".write-options")
    field(page, "필요한 결과 항목", "내선번호")
    button(page, "완료", ".goals-form")
    button(page, "편집기에서 열기")
    expect(page.locator(".live-gap")).to_contain_text("내선번호")
    screenshot(page, "live-gap")
    button(page, "게시 검토", ".toolbar79")
    expect(page.locator(".replace83 .aMessage.err")).to_contain_text("내선번호")
    expect(page.get_by_role("button", name="게시하기")).to_be_disabled()
    button(page, "돌아가기", ".replace83")
    button(page, "직접 확인으로 지정", ".live-gap")
    expect(page.locator(".card80")).to_contain_text("직접 확인 · 내선번호")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text("작업자 연락망 확인")
    manual_session(page)
    button(page, "업무 시작", ".aPrep")
    expect(page.locator(".aText").filter(has_text="직접 확인할 항목")).to_contain_text("내선번호")
    end_selected(page, "구내 연락처 확인 완료", manual=True, required=True)
    assert not hits


def test_table_only_infers_columns_and_a_write_is_never_sent_by_a_trial(app, provider):
    page, server = app
    base, hits = provider
    open_76(page, server, base)
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    button(page, "표 붙여넣기")
    field(page, "열 이름과 시험용 행", "eqId\towner\nEX-001\t합성 인물")
    screenshot(page, "live-sheet")
    button(page, "입력과 결과 설정")
    expect(page.locator(".register-work")).not_to_contain_text("합성 인물")
    expect(page.locator(".sheet87")).to_contain_text("eqId / owner")
    field(page, "API 이름", "담당자 변경")
    field(page, "요청 경로", "/update")
    page.get_by_label("요청 방식", exact=True).select_option("POST")
    button(page, "요청 미리보기")
    expect(page.locator(".received87")).to_contain_text("POST")
    expect(page.locator(".request87").get_by_role("button", name="API 호출")).to_have_count(0)
    screenshot(page, "live-no-send")
    button(page, "목록에 등록")
    button(page, "도구 목록으로", ".received87")
    button(page, "도구 목록", ".bar")
    expect(page.locator(".toolLibrary")).to_contain_text("담당자 변경")
    apis = inspect(page, "catalog")["api_catalog"]["apis"]
    saved = next(op for op in apis if op["name"] == "담당자 변경")
    assert not hits and "EX-001" not in str(saved)
    assert saved["method"] == "POST" and [f["path"] for f in saved["fields"]] == ["eqId", "owner"]


def test_first_service_setup_keeps_target_on_operator_pc(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    open_manual_registration(page)
    button(page, "서비스 경로로 등록", ".reg-bar")
    field(page, "서비스 이름", "보전 시스템")
    button(page, "서비스 등록")
    page.locator(".connectionHelp summary").click()
    expect(page.locator(".connectionHelp")).to_contain_text("EES_WORKFLOW_API_SERVICES")
    expect(page.locator(".connectionHelp code")).to_contain_text("connect-ees-api.ps1")
    expect(page.locator(".request87").get_by_role("button", name="시험 조회")).to_be_disabled()
    screenshot(page, "live-first-service")
    service = next(s for s in inspect(page, "admin")["services"] if s["name"] == "보전 시스템")
    assert not service["configured"]
    assert service["id"] in page.locator(".connectionHelp code").inner_text()


def test_live_procedure_and_closed_history(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "guide")
    rows = page.locator(".library .jump")
    expect(rows).to_have_count(6)
    rows.filter(has_text="설비 일상 점검").click()
    expect(page.locator(".bookTitle")).to_have_text("설비 일상 점검")
    expect(page.locator(".procedureActions")).to_contain_text("편집")
    expect(page.locator(".procedureMenu")).to_have_count(0)
    expect(page.get_by_role("button", name="절차 더보기")).to_have_count(0)
    screenshot(page, "procedure-list")
    origin = page.url
    button(page, "편집", ".bar")
    expect(page.locator(".board79")).to_be_visible()
    expect(page.locator(".routeSummary85")).to_contain_text("실행 조건")
    screenshot(page, "procedure-editor")
    button(page, "업무 절차로", ".toolbar79")
    expect(page.locator(".bookTitle")).to_have_text("설비 일상 점검")
    # Two tabs preparing the same publication must not create two runs.
    other = page.context.new_page()
    other.set_default_timeout(6000)
    other.goto(origin)
    manual_session(other)
    other.locator(".aPrep").wait_for()
    manual_session(page)
    button(page, "업무 시작")
    run_selected(page, "생산 라인", "A라인")
    expect(page.locator(".c71-result")).to_contain_text("6건 중 4건 선별")
    button(other, "업무 시작")
    expect(other.locator(".aPrep")).to_contain_text("이어서 수행")
    expect(other.locator(".aPrep .btn.primary")).to_have_count(0)
    button(page, "메뉴 펼치기")
    expect(page.locator('[data-space="guide"] .count')).to_have_text("1")
    button(page, "메뉴 접기")
    other.locator(".aPrep").get_by_role("button", name=re.compile("이어서 수행")).click()
    expect(other.locator(".runtime81 [data-tree=true]")).to_contain_text("2.1")
    other.close()
    button(page, "업무 절차", ".bar")
    expect(page.locator(".liveStrip")).to_contain_text("1 / 2개 완료")
    expect(page.locator(".liveJump")).to_contain_text("2.1 설비별 미등록 기록 확인")
    expect(rows.first).to_contain_text("진행 중")
    button(page, "API 연결", ".publishedPaths")
    expect(page.locator(".taskStep[data-live=current]")).to_have_count(1)
    expect(page.locator(".jobRow .jobDone")).to_have_count(1)
    expect(page.get_by_role("button", name="수행 준비")).to_have_count(0)
    page.locator(".onlyLive").click()
    expect(rows).to_have_count(1)
    page.locator(".onlyLive").click()
    screenshot(page, "procedure-progress")
    expect(page.locator(".rail")).to_be_visible()
    expect(page.locator('[data-space="guide"] .count')).to_have_text("1")
    expect(page.locator('[data-space="records"] .count')).to_have_count(0)
    button(page, "절차 실행 기록")
    expect(page.locator(".ledger")).to_be_visible()
    expect(page.locator("button.logRow")).to_have_count(0)
    expect(page.locator(".ledger .tabs")).not_to_contain_text("진행 중")
    (live,) = inspect(page, "graph")["runs"]
    page.goto(server.origin + "/records?run=" + live["id"])
    expect(page.locator(".liveStrip")).to_be_visible()
    assert urlsplit(page.url).path == "/procedures"
    manual_session(page, resume=True)
    expect(page.locator(".runtime81 [data-tree=true]")).to_contain_text("2.1")
    button(page, "메뉴 펼치기")
    expect(page.locator('[data-space="guide"]')).to_have_attribute("aria-current", "page")
    button(page, "메뉴 접기")
    run_selected(page, "근무조", "주간")
    end_selected(page, "설비 이상 없음")
    expect(page.locator(".receiptHead")).to_contain_text(live["id"])
    space(page, "guide")
    expect(page.get_by_role("button", name="이어서 수행")).to_have_count(0)
    rows.filter(has_text="설비 일상 점검").click()
    manual_session(page)
    button(page, "업무 시작")
    button(page, "수행 취소")
    field(page, "취소 사유", "확인용 회차 종료")
    button(page, "취소 기록", ".replace83")
    expect(page.locator(".receiptHead")).to_contain_text("취소")
    space(page, "records")
    reports = page.locator("button.logRow")
    expect(reports).to_have_count(2)
    expect(reports.first).to_have_attribute("data-status", "cancelled")
    screenshot(page, "procedure-history")
    page.locator(".ledger .tabs button").filter(has_text="종료").click()
    expect(reports).to_have_count(1)
    expect(reports.first).to_contain_text(live["id"][:8])
    expect(reports.first.locator("small[title]")).to_have_attribute("title", live["id"])
    page.locator(".ledger .tabs button").filter(has_text="취소").click()
    expect(reports).to_have_count(1)
    expect(reports.first).not_to_contain_text(live["id"][:8])
    reports.first.click()
    button(page, "저장 기록 열기")
    expect(page.locator(".rail [data-space=records]")).to_have_attribute("aria-current", "page")
    expect(page.get_by_role("button", name="수행 취소")).to_have_count(0)
    assert len(inspect(page, "graph")["runs"]) == 2


def test_previous_publication_and_view_only_live_procedure(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".app").wait_for()
    title = "점검 결과 확인"
    key = publish_fixture(page, title)
    run = submit_fixture(page, "start_run", 2, workflow_id=key, version=1, inputs={})
    run_id = run["run_id"]
    submit_fixture(page, "validate_workflow", 2, workflow_id=key)
    posted = submit_fixture(page, "publish_workflow", 2, workflow_id=key)
    path = server.origin + f"/procedures?id={key}&v=2"
    page.goto(path)
    expect(page.locator(".liveStrip")).to_contain_text("게시 1판으로 진행 중 · 현재 2판")
    expect(page.locator(".taskStep[data-live], .jobRow .jobState")).to_have_count(0)
    expect(page.get_by_role("button", name="이어서 수행")).to_have_count(0)
    expect(page.locator(".liveJump")).to_be_visible()
    expect(page.get_by_role("button", name="수행 준비")).to_have_count(0)
    expect(page.locator(".rail")).to_be_visible()
    button(page, "관리 설정")
    button(page, "구성원 추가")
    page.locator(".adminSheet input[name=name]").fill("점검 참관자")
    email = "observe@example.test"
    page.locator(".adminSheet input[name=email]").fill(email)
    button(page, "저장", ".directorySubmit")
    password = page.locator(".copyValue code").inner_text()
    button(page, "확인했습니다")
    member = next(u for u in inspect(page, "admin")["users"] if u["email"] == email)
    submit_fixture(
        page,
        "save_access",
        principal_kind="user",
        principal_id=member["id"],
        roles=["viewer"],
        system_id="EMS",
        factory_id="*",
    )
    viewer = page.context.browser.new_page()
    viewer.set_default_timeout(6000)
    try:
        viewer.goto(server.origin)
        login(viewer, email, password)
        fresh = secrets.token_urlsafe(6)
        viewer.locator("input[name=repeat]").wait_for()
        viewer.fill("input[name=current]", password)
        viewer.fill("input[name=password]", fresh)
        viewer.fill("input[name=repeat]", fresh)
        button(viewer, "비밀번호 변경")
        viewer.locator(".app").wait_for()
        viewer.goto(path)
        expect(viewer.locator(".liveStrip")).to_contain_text("현재 2판")
        expect(viewer.locator(".editProcedure")).to_have_count(0)
        viewer.locator(".library .jump").filter(has_text=title).click()
        expect(viewer.locator(".bar")).to_contain_text("회차 조회")
        expect(viewer.locator(".aCancel")).to_have_count(0)
        button(viewer, "업무 절차", ".bar")
        expect(viewer.locator(".liveJump")).to_be_visible()
        expect(viewer.get_by_role("button", name="진행 보기")).to_have_count(0)
        submit_fixture(page, "unpublish_workflow", posted["revision"], workflow_id=key)
        viewer.goto(server.origin + "/procedures")
        old = viewer.locator(".library .jump").filter(has_text=title)
        expect(old).to_contain_text("게시 중지")
        old.click()
        expect(viewer.locator(".bar")).to_contain_text("회차 조회")
        expect(viewer.locator(".aCancel")).to_have_count(0)
        assert inspect(viewer, "graph")["runs"][0]["id"] == run_id

        # The current publication also opens directly for a viewer, without
        # exposing a continuation, the input form or cancellation as actions.
        current = next(w for w in inspect(page, "graph")["workflows"] if w["name"] == "교대 전 설비 점검")
        active = submit_fixture(
            page, "start_run", workflow_id=current["id"], version=current["version"], inputs={"eq": "EQ-0007"}
        )["run"]
        submit_fixture(page, "execute_job", active["revision"], run_id=active["id"], job_id="lookup")
        viewer.goto(server.origin + "/procedures")
        viewer.locator(".library .jump").filter(has_text=current["name"]).click()
        panel = viewer.locator(".whole89")
        expect(panel).to_contain_text("조회 권한으로 열었습니다")
        expect(panel.get_by_role("button", name="계속 수행")).to_have_count(0)
        expect(panel.get_by_role("button", name="수행 취소")).to_have_count(0)
        assert len(inspect(page, "workspace?run_id=" + active["id"])["run"]["attempts"]) == 1
    finally:
        viewer.close()
    page.goto(server.origin + "/procedures")
    page.locator(".library .jump").filter(has_text=title).click()
    button(page, "수행 취소")
    field(page, "취소 사유", "게시 중지로 종료")
    button(page, "취소 기록", ".replace83")
    expect(page.locator(".receiptHead")).to_contain_text(run_id)
    space(page, "guide")
    expect(page.locator(".library .jump").filter(has_text=title)).to_have_count(0)
