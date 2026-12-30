"""Canvas 100. Tests use synthetic procedures on the real authenticated store."""

import base64
import sqlite3
from copy import deepcopy
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pytest

from ees import starters, workbooks
from ees.app import create_app
from ees.engine import api_http, attachments
from ees.engine.authoring import WorkflowError
from ees.engine.validation import definition_check
from ees.engine.workflow_commands import _copy_definition_nodes
from ees.storage import WORK, transaction

from .legacy_workbooks import install_legacy_workbooks
from .test_accounts import EMAIL, HOST, activate, add_user, client_for, send, sign_in
from .test_starters import get, offline, workflow
from .test_starters import profile as profile

CSV = "점검 항목,상태\n센서,정상\n흡착,이상\n출하,미확인".encode()
BODY = {"name": "교대점검.csv", "content": base64.b64encode(CSV).decode("ascii")}
MODEL = "api-ees-99-analyze"
UPLOAD_LIMIT = 30 * 1024 * 1024


def layout():
    doc = dict(starters._inspection(), id="p-100")
    doc["canvas100"] = {
        "entry": "lookup",
        "xy": {
            "lookup": {"x": -128, "y": 604, "w": 344},
            "collect": {"x": 72, "y": -90},
        },
        "flat": False,
        "bends": {},
    }
    return doc


def test_moving_work_never_changes_control_flow_or_saved_inputs():
    original = layout()
    assert definition_check(original)[0] == []
    before = deepcopy(original)
    other = _copy_definition_nodes(deepcopy(original))
    assert original == before
    assert not set(other["nodes"]) & set(original["nodes"])
    entry = other["canvas100"]["entry"]
    arms = other["nodes"][entry]["route"]
    destination = arms["rules"][0]["to"]
    assert other["canvas100"]["xy"][entry] == {"x": -128, "y": 604, "w": 344}
    assert other["canvas100"]["xy"][destination] == {"x": 72, "y": -90}
    incoming = other["nodes"][destination]["api_connections"][0]["inputs"]["eq_id"]["result"]
    assert incoming["job_id"] == entry and incoming["field"] == "eqId"
    assert definition_check(other)[0] == []


@pytest.mark.parametrize(
    "fragment",
    [
        {"entry": "collect"},
        {"entry": "initial"},
        {"flat": 1},
        {"xy": None},
        {"xy": {"ghost": {"x": 1, "y": 2}}},
        {"xy": {"lookup": {"x": True, "y": 2}}},
        {"xy": {"lookup": {"x": 0, "y": float("inf")}}},
        {"xy": {"lookup": {"x": 0, "y": 2, "w": "invalid"}}},
        {"xy": {"lookup": {"x": 0, "y": 2, "w": 0}}},
        {"xy": {"lookup": {"x": 0, "y": 2, "h": 12}}},
        {"execute": ["collect"]},
    ],
)
def test_reject_malformed_or_execution_bearing_positions(fragment):
    doc = layout()
    doc["canvas100"].update(fragment)
    assert definition_check(doc)[0]


def test_fallback_is_limited_to_a_required_input_that_was_actually_requested():
    doc = layout()
    source = doc["nodes"]["lookup"]
    source["route"].update(empty="collect", fail="collect")
    ref = doc["nodes"]["collect"]["api_connections"][0]["inputs"]["eq_id"]["result"]
    assert definition_check(doc)[0]
    ref["fallback98"] = {"job": "lookup", "input": "device", "label": "처음 입력한 설비 ID"}
    assert definition_check(doc)[0] == []
    clone = _copy_definition_nodes(deepcopy(doc))
    assert definition_check(clone)[0] == []
    source["inputs"][0]["required"] = False
    assert definition_check(doc)[0]
    source["inputs"][0]["required"] = True
    ref["fallback98"]["job"] = "normal"
    assert definition_check(doc)[0]


def test_first_sheet_values_and_explicit_unclassified_count_are_preserved():
    stats, name, raw = workbooks.process("analyze", "EQ-A_9", BODY["name"], CSV)
    assert stats == {"eqId": "EQ-A_9", "rows": 3, "issueCount": 1, "unread": 1}
    assert workbooks.table(name, raw)[1] == ["EQ-A_9", "센서", "정상"]
    second, filename, report = workbooks.process("report", None, name, raw)
    assert second == stats and filename == "EQ-A_9_점검보고서.xlsx"
    assert ["판정 미확인", "1건"] in workbooks.table(filename, report)
    with ZipFile(BytesIO(report)) as z:
        assert "흡착" in z.read("xl/worksheets/sheet2.xml").decode()
        assert "센서" not in z.read("xl/worksheets/sheet2.xml").decode()
    counts, a, b = workbooks.process("values", "", "결과.csv", "항목,결과\n팬,정상".encode("cp949"))
    assert counts["rows"] == 1 and not a and not b


@pytest.mark.parametrize("delimiter", [";", "\t", ","])
def test_checklist_csv_uses_the_preview_delimiter_outside_quotes(delimiter):
    header = '"항목,명,설명;참고;기준\t예\n다음 행의 설명"'
    raw = f"{header}{delimiter}status\r\nPump{delimiter}normal\r\nValve{delimiter}fail\r\n"
    for encoding in ("utf-8-sig", "cp949"):
        stats, name, data = workbooks.process("analyze", "EQ-7", "장비.csv", raw.encode(encoding))
        assert stats == {"eqId": "EQ-7", "rows": 2, "issueCount": 1, "unread": 0}
        assert workbooks.table(name, data)[2] == ["EQ-7", "Valve", "fail"]
        assert workbooks.process("report", None, name, data)[0] == stats


@pytest.fixture(scope="module")
def xlsx_boundary_books(tmp_path_factory):
    folder = tmp_path_factory.mktemp("xlsx")
    original, oversized = folder / "점검표.xlsx", folder / "초과.xlsx"
    seed = workbooks._write([("점검표", [["점검 항목", "판정"], ["센서", "정상"], ["진동", "이상"]])])
    with ZipFile(BytesIO(seed)) as source:
        parts = {name: source.read(name) for name in source.namelist()}

    # ZIP_STORED keeps XML whitespace byte-for-byte without changing any cell or adding trailing ZIP data.
    def write(path, padding=0):
        with ZipFile(path, "w") as book:
            for name, data in parts.items():
                if name == "xl/worksheets/sheet1.xml":
                    data += b" " * padding
                book.writestr(name, data)

    write(original)
    padding = UPLOAD_LIMIT - original.stat().st_size
    write(original, padding)
    write(oversized, padding + 1)
    assert original.stat().st_size == UPLOAD_LIMIT and oversized.stat().st_size == UPLOAD_LIMIT + 1
    return original, oversized


def test_xlsx_upload_accepts_30_mib_and_the_run_still_has_a_60_mib_limit(xlsx_boundary_books):
    original, oversized = xlsx_boundary_books
    name = "점검표.XLSX"
    encoded = base64.b64encode(original.read_bytes()).decode("ascii")
    assert len(encoded) + 8192 == attachments.UPLOAD_BODY
    _, raw = attachments._decode({"name": name, "content": encoded}, ("xlsx",))
    workbooks.check_original(raw)
    assert workbooks.process("values", "EQ", name, raw)[0]["issueCount"] == 1
    assert len(raw) == UPLOAD_LIMIT
    with pytest.raises(WorkflowError, match="30 MB"):
        attachments._decode({"name": name, "content": encoded + "AA=="}, ("xlsx",))
    with pytest.raises(WorkflowError, match="30 MB"):
        workbooks.table(name, oversized.read_bytes())

    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    try:

        def store(filename, content):
            return attachments._store(db, "run", "field", "actor", filename, content)

        first = store(name, raw)
        assert store("두 번째.bin", raw)["size"] == UPLOAD_LIMIT
        assert store(name, raw) == first
        with pytest.raises(WorkflowError, match="60 MB"):
            store("초과.txt", b"x")
        assert db.execute("SELECT SUM(size) FROM work_attachments").fetchone()[0] == 60 * 1024 * 1024
    finally:
        db.close()


def test_text_and_opaque_uploads_share_30_mib_limit():
    assert workbooks.MAX_UPLOAD == UPLOAD_LIMIT
    assert workbooks.MAX == 3 * 1024 * 1024  # Parsed worksheet values and generated reports stay bounded.
    # Reuse one encoded string. Each block represents three bytes, with no padding.
    encoded = "YWJj" * (UPLOAD_LIMIT // 3)
    for name in ("문서.CSV", "trace.log", "notes.txt", "document.bin"):
        original = name.endswith(".bin")
        extensions = ["*"] if original else attachments.EXTENSIONS
        body = {"name": name, "content": encoded}
        assert len(attachments._decode(body, extensions, original=original)[1]) == UPLOAD_LIMIT
        with pytest.raises(WorkflowError, match="30 MB"):
            attachments._decode({**body, "content": encoded + "YQ=="}, extensions, original=original)


def test_xlsx_without_preview_still_requires_an_intact_bounded_workbook(xlsx_boundary_books):
    original, _ = xlsx_boundary_books
    damaged = bytearray(original.read_bytes())
    damaged[len(damaged) // 2] ^= 1
    with pytest.raises(WorkflowError, match="손상") as error:
        workbooks.check_original(damaged)
    assert error.value.code == "file_type"
    # Declared expansion is checked before any XML is opened.
    raw = bytearray(workbooks._write([("시트", [["id"], ["1"]])]))
    offset = raw.index(b"PK\x01\x02") + 24
    raw[offset : offset + 4] = (256 * 1024 * 1024).to_bytes(4, "little")
    with pytest.raises(WorkflowError, match="압축 해제"):
        workbooks.check_original(raw)
    with pytest.raises(WorkflowError):
        workbooks.check_original(b"PK\x03\x04not a workbook")


def replace_part(raw, target, value):
    output = BytesIO()
    with ZipFile(BytesIO(raw)) as source, ZipFile(output, "w", ZIP_DEFLATED) as dest:
        for name in source.namelist():
            dest.writestr(name, value if name == target else source.read(name))
    return output.getvalue()


def test_only_bounded_plain_cell_values_are_used_to_build_fresh_reports():
    # Formula-looking text remains literal, workbook metadata never goes through.
    _, name, raw = workbooks.process("analyze", "EQ-7", "점검.csv", b"item,status\n=2+2,normal")
    assert "=2+2" in workbooks.table(name, raw)[1]
    with ZipFile(BytesIO(raw)) as z:
        assert b"<f>" not in z.read("xl/worksheets/sheet1.xml")
    invalids = [
        ("x.xlsx", b"plain"),
        ("x.csv", b"name\n"),
        ("x.csv", b"a\n" + b"value\n" * 500),
        ("x.csv", b"a\n" + b"v," * 50 + b"v"),
        ("x.csv", b"c\n\x00bad"),
        ("x.csv", b"c\n" + b"a" * workbooks.MAX),
        ("x.log", CSV),
        (name, replace_part(raw, "xl/workbook.xml", b"<!DOCTYPE sheets><sheets/>")),
        (name, replace_part(raw, "xl/workbook.xml", b'<sheets><sheet state="hidden"/></sheets>')),
        (name, replace_part(raw, "xl/_rels/workbook.xml.rels", b"<Relationships/>")),
        (
            name,
            replace_part(
                raw, "xl/worksheets/sheet1.xml", b"<r><sheetData><row><c><f>2+2</f></c></row></sheetData></r>"
            ),
        ),
    ]
    for bad, content in invalids:
        with pytest.raises(WorkflowError):
            workbooks.table(bad, content)


@pytest.mark.anyio
async def test_tool_preview_requires_management_and_writes_no_run_or_file(profile, monkeypatch):
    root, password = profile
    install_legacy_workbooks(root)
    monkeypatch.setattr(api_http, "invoke_analysis", offline)
    app = create_app(root, HOST)
    async with client_for(app) as c, client_for(app) as peer:
        await sign_in(c, EMAIL, password)
        await activate(peer, await add_user(c))
        catalog = (await get(c, "catalog"))["api_catalog"]
        legacy = [op for op in catalog["apis"] if workbooks.registered(op)]
        assert len(legacy) == 2
        for op in legacy:
            assert op["method"] == "POST" and op["local"]
            with pytest.raises(WorkflowError) as blocked:
                await api_http.invoke_http(op, {}, {})
            assert blocked.value.code == "file_confirmation_required"
        new = {k: v for k, v in legacy[0].items() if k not in ("id", "version", "revision")}
        await send(c, "api_save", api=dict(new, name="새 점검표"), expected_revision=0, status=400)
        req = dict(action="preview_checklist", api_id=MODEL, version=1, eqId="EQ-1000", **BODY)
        assert (await peer.post("/api/files", json=req)).status_code == 403
        for change in (
            {"api_id": {}},
            {"version": True},
            {"outputs": ["password"]},
            {"outputs": []},
            {"eqId": ""},
            {"api_id": "api-ees-v1-state"},
        ):
            res = await c.post("/api/files", json={**req, **change})
            assert 400 <= res.status_code < 500 and BODY["content"] not in res.text
        res = await c.post("/api/files", json=req)
        assert res.is_success and res.json()["content"]
        assert res.json()["result"]["transfer99"]["issueCount"] == 1
        res = await c.post("/api/files", json={**req, "outputs": ["rows"]})
        assert res.json()["result"]["items"][0]["row"] == {"rows": 3} and not res.json()["content"]
        assert not (await get(c, "graph"))["runs"]
        with transaction(root / WORK) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE name='work_attachments'").fetchone():
                assert not db.execute("SELECT 1 FROM work_attachments").fetchone()


@pytest.mark.anyio
@pytest.mark.parametrize("trial", [False, True])
async def test_two_workbook_calls_share_one_authentic_result_only_inside_that_run(profile, monkeypatch, trial):
    root, password = profile
    install_legacy_workbooks(root)
    monkeypatch.setattr(api_http, "invoke_analysis", offline)
    app = create_app(root, HOST)
    async with client_for(app) as c, client_for(app) as peer:
        await sign_in(c, EMAIL, password)
        await activate(peer, await add_user(c))
        key = app.state.work.starters["sheet"]
        w = await workflow(c, key)
        token = {"try_window": "try-1234567890abcdefghijkmnopqrstuv"} if trial else {}
        mode = {"pick": {"kind": "all", "key": "check"}, "trial": True} if trial else {"graph_run": True}
        eq = {"machine": "EQ-2345"}
        r = (
            await send(
                c,
                "start_scope" if trial else "start_run",
                **token,
                **mode,
                workflow_id=key,
                version=1,
                expected_revision=w["revision"],
                inputs=eq,
            )
        )["run"]

        async def snapshot():
            if not trial:
                return (await get(c, "workspace?run_id=" + r["id"]))["run"]
            res = await c.post("/api/trial", json=dict(**token, published=True, run_id=r["id"]))
            return res.json()["try"]

        payload = dict(
            action="upload",
            field_id="sheet_input",
            run_id=r["id"],
            expected_revision=r["revision"],
            **token,
            **BODY,
        )
        opaque = dict(payload, name="문서.xlsx", content=base64.b64encode(b"\xd0\xcf\x11\xe0\x00").decode())
        assert (await c.post("/api/files", json=opaque)).status_code == 400
        attached = (await c.post("/api/files", json=payload)).json()
        await send(
            c,
            "save_inputs",
            **token,
            run_id=r["id"],
            expected_revision=r["revision"],
            inputs={**eq, "sheet_input": [attached]},
        )
        sent_from = attached
        for k in ("check", "makeReport"):
            r = await snapshot()
            assert r["status"] == "open" and r["path"]["current"] == k
            await send(
                c,
                "execute_job",
                job_id=k,
                **token,
                run_id=r["id"],
                expected_revision=r["revision"],
                confirm_file_send=True,
            )
            r = await snapshot()
            attempt = next(a for a in r["attempts"] if a["job_id"] == k)
            receipt = attempt["result"]["connections"][-1]["requests"][0]["transfer99"]
            assert receipt["rows"] == 3 and receipt["issueCount"] == 1 and receipt["unread"] == 1
            assert receipt["sent"][0]["id"] == sent_from["id"]
            assert receipt["sent"][0]["sha256"] == sent_from["sha256"]
            sent_from = receipt["received"]
            body = dict(action="download", **token, **sent_from)
            assert not (await peer.post("/api/files", json=body)).is_success
            assert not (await c.post("/api/files", json={**body, "id": attached["id"]})).is_success
            if trial:
                assert not (
                    await c.post("/api/files", json={**body, "try_window": "try-different-1234567890abcdefghijk"})
                ).is_success
            response = await c.post("/api/files", json=body)
            assert response.status_code == 200
            rows = workbooks.table(sent_from["name"], base64.b64decode(response.json()["content"]))
        assert ["설비 ID", "EQ-2345"] in rows
        assert len((await get(c, "graph"))["runs"]) == int(not trial)
