"""React Flow editing and workbook round trips in the signed-in production build."""

from zipfile import ZipFile

import pytest
from playwright.sync_api import expect

from ees.starters import _checklist, _inspection, _procedures

from .test_browser import ADMIN, CHROME, button, inspect, login, publish_definition, screenshot, space
from .test_browser import app as app

pytestmark = pytest.mark.skipif(not CHROME, reason="Set EES_CHROMIUM to a Chromium executable")


def test_trial_and_recorded_run_use_own_workbooks(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="설비 점검표 검토").click()
    button(page, "전체 실행", ".bar")
    panel = page.locator(".whole89")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0082")
    button(page, "예시 엑셀 첨부", ".whole89")
    expect(panel.locator(".pickedFile99").first).to_be_visible()
    button(page, "시험 실행", ".whole89")
    expect(panel).to_contain_text("시험 완료")
    expect(panel).to_contain_text("받은 파일을 그대로 전달")
    expect(panel).to_contain_text("점검 6건 · 이상 2건")
    assert not inspect(page, "graph")["runs"]
    expect(panel.locator(".download99")).to_have_count(2)
    screenshot(page, "flow100-trial")
    button(page, "실제 수행", ".whole89")
    expect(panel).to_contain_text("실행 기록에 저장")
    expect(panel).to_contain_text("받은 파일을 그대로 전달")
    expect(panel.locator(".download99")).to_have_count(2)
    with page.expect_download() as download:
        panel.locator(".download99").last.click()
    receipt = download.value
    assert receipt.suggested_filename.startswith("EQ-0082")
    with ZipFile(receipt.path()) as book:
        assert "이상 항목" in book.read("xl/workbook.xml").decode()
        assert "EQ-0082" in book.read("xl/worksheets/sheet1.xml").decode()
    (run,) = inspect(page, "graph")["runs"]
    assert run["status"] == "completed"
    screenshot(page, "flow100-live")


def test_reopen_uploaded_workbook_at_human_review(app):
    page, server = app
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec = _checklist()
    spec["name"] = spec["nodes"]["root"]["name"] = "담당자가 확인하는 점검표"
    spec["nodes"]["check"]["human_confirmation"] = True
    key = publish_definition(page, spec)
    page.goto(server.origin + "/procedures?id=" + key)
    button(page, "전체 실행", ".bar")
    panel = page.locator(".whole89")
    panel.get_by_label("설비 ID", exact=True).fill("EQ-0083")
    button(page, "예시 엑셀 첨부", ".whole89")
    expect(panel.locator(".pickedFile99").first).to_be_visible()
    button(page, "실제 수행", ".whole89")
    expect(panel).to_contain_text("담당자 확인 대기")
    button(page, "나중에 이어서", ".whole89")
    (active,) = inspect(page, "graph")["runs"]
    page.reload()
    button(page, "이어서 수행", ".bar")
    expect(panel.locator(".decide84")).to_be_visible()
    expect(panel.get_by_role("button", name="예시 엑셀 첨부")).to_have_count(0)
    for item in panel.locator(".tick84 input").all():
        item.check()
    panel.locator("textarea").fill("검토 완료")
    button(page, "확인 완료", ".whole89")
    expect(panel).to_contain_text("실행 기록에 저장")
    expect(panel.locator(".download99")).to_have_count(2)
    (done,) = inspect(page, "graph")["runs"]
    assert done["id"] == active["id"] and done["status"] == "completed"


def test_register_workbook_without_saving_a_test_file(app):
    page, server = app
    login(page, ADMIN, server.password)
    space(page, "tools")
    button(page, "HTTP 도구 등록", ".bar")
    button(page, "상세 등록", ".direct109")
    button(page, "파일 API")
    name = "교대 입고 점검표"
    page.get_by_label("API 이름", exact=True).fill(name)
    page.get_by_label("요청 경로 · POST", exact=True).fill("/api/practice/incoming")
    page.get_by_label("설비 ID", exact=True).fill("EQ-0019")
    page.locator("input[type=file]").first.set_input_files(
        {
            "name": "교대인계.csv",
            "mimeType": "text/csv",
            "buffer": "설비,판정\n테스트시료,정상\n배출,이상\n".encode(),
        }
    )
    expect(page.locator(".pickedFile99").first).to_be_visible()
    button(page, "시험 조회", ".register-work")
    result = page.locator(".received99")
    expect(result).to_contain_text("점검 2건 · 이상 1건")
    screenshot(page, "flow100-register")
    button(page, "API 등록", ".received99")
    expect(page.locator(".register-work")).to_contain_text("파일 API 등록 완료")
    (api,) = [a for a in inspect(page, "catalog")["api_catalog"]["apis"] if a["name"] == name]
    assert api["fileMode99"] == "analyze"
    assert all(x not in str(api) for x in ("교대인계.csv", "테스트시료", "EQ-0019"))
    assert not inspect(page, "graph")["runs"]


def center(el):
    rect = el.bounding_box()
    assert rect
    return rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2


def draw(page, source, target):
    page.mouse.move(*center(source))
    page.mouse.down()
    page.mouse.move(*target, steps=20)
    page.mouse.move(*target)
    page.mouse.up()


def test_build_from_empty_graph_and_preserve_positions_in_published_version(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
    title = "인수인계 작업 확인"
    page.get_by_label("절차 이름", exact=True).fill(title)
    page.get_by_label("시스템", exact=True).select_option("EMS")
    area = page.locator(".canvas79")
    expect(area.locator(".task100")).to_have_count(0)
    rect = area.bounding_box()
    add = page.locator(".actions100").get_by_role("button", name="작업 추가", exact=True)
    names = ["일지 확인", "담당자 서명"]
    for name, x, y in zip(names, [0.28, 0.72], [0.25, 0.72], strict=True):
        draw(page, add, (rect["x"] + rect["width"] * x, rect["y"] + rect["height"] * y))
        edit = page.get_by_label("흐름에서 작업 이름 입력", exact=True)
        edit.fill(name)
        edit.press("Enter")
        expect(area.locator(".nodeHeader79").filter(has_text=name)).to_be_visible()
    source, dest = (area.locator(".task100").filter(has_text=n) for n in names)
    expect(area.locator(".lineInk100")).to_have_count(0)
    draw(page, source.locator(".out100").first, center(dest.locator(".nodeHeader79")))
    expect(area.locator(".lineInk100")).to_have_count(1)
    button(page, "실행 취소")
    expect(area.locator(".lineInk100")).to_have_count(0)
    page.keyboard.press("Control+Shift+z")
    expect(area.locator(".lineInk100")).to_have_count(1)
    source.locator(".nodeHeader79").click()
    button(page, "여러 작업 선택", ".actions100")
    dest.locator(".nodeHeader79").click()
    expect(area.locator(".checked100")).to_have_count(2)
    button(page, "단계로 묶기", ".actions100")
    page.get_by_label("단계 이름", exact=True).fill("인계 검토")
    button(page, "단계 만들기", ".freePanel100")
    expect(area.locator(".groupTitle100")).to_contain_text("인계 검토")
    button(page, "GSOP 읽기", ".toolbar79")
    expect(page.locator(".gsop100 article > button strong")).to_have_text(names)
    button(page, "GSOP 읽기", ".toolbar79")
    positions = {el.get_attribute("data-key100"): center(el) for el in area.locator(".task100").all()}
    assert len(positions) == 2
    screenshot(page, "flow100-authored")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(title)
    entry = next(w for w in inspect(page, "graph")["workflows"] if w["name"] == title)
    doc = inspect(page, "workspace?workflow_id=" + entry["id"])["workflow"]["published"]
    points = doc["canvas100"]["xy"]
    assert set(points) == set(positions)
    first, last = sorted(points, key=lambda k: points[k]["y"])
    assert points[first]["x"] < points[last]["x"]
    assert positions[first][0] < positions[last][0]
    assert doc["canvas100"]["entry"] == first
    page.reload()
    expect(area.locator(".lineInk100")).to_have_count(1)
    for key, xy in positions.items():
        assert center(area.locator(f'[data-key100="{key}"]'))[0] - rect["x"] == pytest.approx(
            xy[0] - rect["x"], abs=20
        )
    button(page, "GSOP 읽기", ".bar")
    expect(page.locator(".reader .readTitle")).to_contain_text(names)
    assert not inspect(page, "graph")["runs"]


def test_nested_decisions_rejoin_once_and_follow_the_selected_gsop(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    button(page, "절차 등록")
    title = "입고 검사와 출하 판정"
    page.get_by_label("절차 이름", exact=True).fill(title)
    page.get_by_label("시스템", exact=True).select_option("EMS")
    field = page.get_by_label("첫 작업 이름", exact=True)
    field.fill("성적서 검토")
    field.press("Enter")

    def branch(source, yes, no, merge):
        page.locator(".indexRow100").filter(has=page.get_by_text(source, exact=True)).first.click()
        button(page, "분기 추가", ".actions100")
        if source == "성적서 검토":
            for idx, (verdict, job) in zip(("첫", "두"), (yes, no), strict=True):
                page.get_by_label(f"{idx} 번째 조건", exact=True).fill(verdict)
                page.get_by_label(f"{idx} 번째 경로 작업", exact=True).fill(job)
            page.get_by_label("합류 후 공통 작업", exact=True).fill(merge)
            button(page, "분기 적용", ".inspector79")
            expect(page.locator(".task100")).to_have_count(4)
            return
        button(page, "기존 작업으로 분기 연결", ".inspector79")
        for i, (verdict, job) in enumerate((yes, no), 1):
            page.get_by_label(f"경로 {i} 판정 이름", exact=True).fill(verdict)
            page.get_by_label(f"경로 {i} 작업 이름", exact=True).fill(job)
        page.get_by_label("합류할 곳", exact=True).select_option("new")
        page.get_by_label("공통 작업 이름", exact=True).fill(merge)
        button(page, "분기 만들기", ".act98")
        expect(page.locator(".act98")).to_have_count(0)
        button(page, "자동 정렬", ".actions100")
        button(page, "화면에 맞추기", ".footCanvas100")

    branch("성적서 검토", ("보완", "검사표 대조"), ("통과", "담당자 승인"), "출하 등록")
    branch("검사표 대조", ("재검", "재검 요청"), ("적합", "품질팀 확인"), "보완 내역 정리")
    expect(page.locator(".task100")).to_have_count(7)
    expect(page.locator(".lineInk100")).to_have_count(8)
    expect(page.locator(".join100")).to_have_count(2)
    cases = [
        (["보완", "재검"], ["성적서 검토", "검사표 대조", "재검 요청", "보완 내역 정리", "출하 등록"]),
        (["보완", "적합"], ["성적서 검토", "검사표 대조", "품질팀 확인", "보완 내역 정리", "출하 등록"]),
        (["통과"], ["성적서 검토", "담당자 승인", "출하 등록"]),
    ]
    button(page, "GSOP 읽기", ".toolbar79")
    page.locator(".only100 input").check()
    for i, (_, expected) in enumerate(cases):
        if i:
            page.get_by_label(
                ("검사표 대조" if i == 1 else "성적서 검토") + " 읽을 경로", exact=True
            ).select_option("other")
        expect(page.locator(".gsop100 article strong")).to_have_text(expected)
    button(page, "GSOP 읽기", ".toolbar79")
    button(page, "초안 저장", ".toolbar79")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".bookTitle")).to_contain_text(title)
    for labels, expected in cases:
        page.reload()
        button(page, "전체 실행", ".bar")
        button(page, "시험 실행", ".whole89")
        for i, step in enumerate(expected):
            target = page.locator(".task100").filter(has=page.get_by_text(step, exact=True))
            expect(target).to_contain_text("확인 대기")
            if i < len(labels):
                page.get_by_label("담당자 판정", exact=True).select_option(label=labels[i])
                button(page, "판정 기록", ".whole89")
            else:
                button(page, "확인 완료", ".whole89")
        expect(page.locator(".whole89")).to_contain_text("시험 완료")
        expect(page.locator(".line100.lit100")).to_have_count(len(expected) - 1)
    assert not inspect(page, "graph")["runs"]


def test_empty_collection_preview_skips_query_and_returns_to_normal(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator(".library .jump").filter(has_text="빈 회의실 찾기").click()
    expect(page.locator(".bookTitle")).to_have_text("빈 회의실 찾기")
    button(page, "편집", ".bar")
    button(page, "경로 미리보기")
    choices = page.locator('.predict98 select[aria-label$="API 결과"]')
    expect(choices).to_have_count(2)
    choices.first.select_option("empty")
    expect(choices).to_have_count(1)
    expect(page.locator(".trail98")).to_contain_text("0건")
    expect(page.get_by_text("경로 확인 완료 · 입력 0건으로 API 호출 생략")).to_be_visible()
    choices.first.select_option("ok")
    expect(choices).to_have_count(2)
    expect(page.locator(".trail98")).not_to_contain_text("호출 생략")
    assert not inspect(page, "graph")["runs"]


def test_legacy_factory_stage_cannot_be_ungrouped_in_the_editor(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec = _inspection()
    spec["name"] = spec["nodes"]["root"]["name"] = "조건 보호 확인"
    spec["execution_scope"] = "factory"
    spec["nodes"]["response"]["condition"] = {"field": "line", "op": "eq", "value": "A"}
    key = publish_definition(page, spec)
    page.goto(server.origin + "/procedures?id=" + key)
    expect(page.locator(".bookTitle")).to_have_text(spec["name"])
    button(page, "편집", ".bar")
    page.locator(".groupTitle100").filter(has_text="상태별 대응").click()
    expect(page.get_by_text("실행 조건이나 선행 작업을 유지하기 위해", exact=False)).to_be_visible()
    expect(page.get_by_role("button", name="단계 풀기", exact=True)).to_be_disabled()
    expect(page.locator(".chooseMembers100 input:enabled")).to_have_count(0)
    expect(page.locator(".groupTitle100")).to_have_count(3)
    assert (
        inspect(page, "workspace?workflow_id=" + key)["workflow"]["draft"]["nodes"]["response"]["condition"]
        == spec["nodes"]["response"]["condition"]
    )


def test_legacy_scalar_chain_can_be_renamed_and_republished_with_its_guidance(app):
    page, server = app
    page.emulate_media(reduced_motion="reduce")
    login(page, ADMIN, server.password)
    page.locator("main .bar").wait_for()
    spec = dict(_procedures())["equipment"]
    nodes = spec["nodes"]
    spec["name"] = nodes["root"]["name"] = "기존 설비 단건 점검"
    nodes["find"]["api_connections"][0]["filters"] = [{"field": "items[].eqId", "op": "eq", "value": "EQ-0007"}]
    nodes["check"]["api_connections"][0]["inputs"]["eq_id"]["result"]["mode"] = "one"
    nodes["select"]["instructions"] = "현장 표지판의 설비 번호와 대조하세요."
    key = publish_definition(page, spec)
    page.goto(server.origin + "/procedures?id=" + key)
    expect(page.locator(".bookTitle")).to_have_text(spec["name"])
    button(page, "편집", ".bar")
    page.locator(".groupTitle100").filter(has_text=nodes["select"]["name"]).click()
    expect(page.get_by_text("작성한 단계 안내를 보존", exact=False)).to_be_visible()
    expect(page.get_by_role("button", name="단계 풀기", exact=True)).to_be_disabled()
    page.get_by_label("단계 이름", exact=True).fill("설비 번호 확인")
    button(page, "변경 적용", ".freePanel100")
    expect(page.locator(".groupTitle100").filter(has_text="설비 번호 확인")).to_be_visible()
    button(page, "초안 저장", ".toolbar79")
    expect(page.locator(".live-feedback")).to_contain_text("저장했습니다")
    button(page, "게시 검토", ".toolbar79")
    button(page, "게시하기", ".replace83")
    expect(page.locator(".publishedPaths")).to_be_visible()
    saved = inspect(page, "workspace?workflow_id=" + key)["workflow"]["published"]["nodes"]
    assert saved["select"]["name"] == "설비 번호 확인"
    assert saved["select"]["instructions"] == nodes["select"]["instructions"]
    for job in ("find", "check"):
        assert "route" not in saved[job]
        assert saved[job]["api_connections"] == nodes[job]["api_connections"]
