"""EES checklist processor. Only values in the first visible sheet are used.

No network, desktop application, shared filesystem or macros. Return values and
an optional fresh XLSX. The caller owns authorization, retention and delivery.
"""

import csv
import io
import re
import unicodedata
import zipfile
import zlib
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape

from .engine.authoring import WorkflowError, _fail

SERVICE = "svc-ees-workbooks-v1"
PREFIX = "api-ees-99-"
MODES = ("analyze", "report", "values")
NAMESPACE = "http://schemas.openxmlformats.org/"
MAIN = NAMESPACE + "spreadsheetml/2006/main"
OFFICE = NAMESPACE + "officeDocument/2006/relationships"
PACKAGE = NAMESPACE + "package/2006/"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml."
MAX = 3 * 1024 * 1024
MAX_XLSX = 30 * 1024 * 1024
MAX_EXPANDED = 256 * 1024 * 1024
MAX_XML = 32 * 1024 * 1024
SHEET_LIMIT = "첫 시트에 열 이름을 포함해 500행, 50열, 3 MB 이내의 값만 넣어 주세요."
INVALID = "시트의 형식과 내용을 확인해 주세요. XLSX 또는 CSV 파일의 첫 시트에 값으로 붙여넣어 주세요."
ZIP_ERRORS = (
    ValueError,
    LookupError,
    OSError,
    EOFError,
    zipfile.BadZipFile,
    zlib.error,
    RuntimeError,
    OverflowError,
)


def upload_limit(name):
    return MAX_XLSX if name.lower().endswith(".xlsx") else MAX


def registered(op):
    return (
        op.get("service_id") == SERVICE
        and op.get("method") == "POST"
        and op.get("fileMode99") in MODES
        and (op.get("id") or "").startswith(PREFIX)
    )


def _need(condition, message=INVALID):
    if not condition:
        _fail("checklist_invalid", message)


class _SheetTree(ET.TreeBuilder):
    """Bound XML nodes as well as archive bytes. Do not accept DTDs."""

    def __init__(self):
        super().__init__()
        self.count = self.depth = 0

    def doctype(self, *args):
        _fail("checklist_invalid", INVALID)

    def start(self, tag, attrs):
        self.count += 1
        self.depth += 1
        _need(self.count <= 120_000 and self.depth <= 40 and len(attrs) < 100, SHEET_LIMIT)
        return super().start(tag, attrs)

    def end(self, tag):
        self.depth -= 1
        return super().end(tag)


def _xml(book, filename):
    info = book.getinfo(filename)
    _need(info.file_size <= MAX_XML, "압축을 푼 시트가 너무 큽니다. 필요한 값만 새 파일에 복사해 주세요.")
    with book.open(info) as source:
        root = ET.parse(source, parser=ET.XMLParser(target=_SheetTree())).getroot()
        _need(source.tell() == info.file_size)
        return root


def _text(element):
    return "".join(v.text or "" for v in element.iterfind(".//{*}t"))


def _first_sheet(book):
    entries = book.infolist()
    _need(len(entries) <= 512 and len({entry.filename for entry in entries}) == len(entries))
    _need(sum(e.file_size for e in entries) <= MAX_EXPANDED, "압축 해제 후 파일이 너무 큽니다.")
    for entry in entries:
        _need(entry.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED) and not entry.flag_bits & 1)
        _need(
            not re.search(
                r"vbaproject|macrosheets|activex|externalLinks|embeddings|\.\.[/\\]", entry.filename, re.I
            )
        )
    sheets = _xml(book, "xl/workbook.xml").iterfind(".//{*}sheet")
    sheet = next((s for s in sheets if s.get("state", "visible") == "visible"), None)
    _need(sheet is not None, "표시된 시트에 열 이름과 점검 내역을 넣어 주세요.")
    rels = _xml(book, "xl/_rels/workbook.xml.rels")
    target = next(
        (
            item.attrib["Target"]
            for item in rels
            if item.get("Id") == sheet.attrib["{" + OFFICE + "}id"]
            and item.get("TargetMode", "Internal") == "Internal"
        ),
        None,
    )
    _need(target is not None)
    match = re.fullmatch(r"(?:/?xl/)?(worksheets/[A-Za-z0-9_-]+\.xml)", target)
    _need(match)
    info = book.getinfo("xl/" + match[1])
    _need(info.file_size > 0)
    return info.filename


def check_original(raw):
    """Validate the package even if a large sheet was too big for a browser preview."""
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as book:
            _first_sheet(book)
            # testzip reads in chunks. Never build a tree of the original's rows.
            _need(book.testzip() is None, "손상된 XLSX 파일입니다. 새 파일로 다시 저장하세요.")
    except WorkflowError as error:
        _fail("file_type", error.message if error.message != INVALID else "XLSX 형식을 확인하세요.")
    except (*ZIP_ERRORS, ET.ParseError):
        _fail("file_type", "XLSX 형식을 확인하세요.")


def _worksheet(book):
    filename = _first_sheet(book)
    strings = []
    if "xl/sharedStrings.xml" in book.namelist():
        strings = [_text(node) for node in _xml(book, "xl/sharedStrings.xml").iterfind("{*}si")]
    data = _xml(book, filename)
    for row in data.iterfind(".//{*}sheetData/{*}row"):
        current = []
        for cell in row.iterfind("{*}c"):
            kind = cell.get("t", "n")
            _need(cell.find("{*}f") is None and kind != "e", "수식과 셀 오류를 제거하고 값만 첨부하세요.")
            column = len(current) + 1
            if "r" in cell.attrib:
                ref = re.fullmatch(r"([A-Z]{1,3})[0-9]+", cell.attrib["r"])
                _need(ref)
                column = 0
                for char in ref[1]:
                    column = column * 26 + ord(char) - 64
            _need(len(current) < column <= 50, SHEET_LIMIT)
            current.extend([""] * (column - len(current) - 1))
            value = cell.findtext("{*}v", default="")
            if kind == "s":
                index = int(value)
                _need(0 <= index < len(strings))
                value = strings[index]
            elif kind == "inlineStr":
                value = _text(cell)
            current.append(value)
        yield current


def _bounded(rows):
    result = []
    length = 0
    for number, row in enumerate(rows, 1):
        _need(number <= 500 and len(row) <= 50, SHEET_LIMIT)
        if any(item.strip() for item in row):
            for item in row:
                _need(len(item) <= 32767 and not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", item))
                length += len(item.encode())
                _need(length <= MAX, SHEET_LIMIT)
            result.append(row)
    _need(len(result) >= 2, "첫 시트에 열 이름과 데이터가 각각 한 줄 이상 있어야 합니다.")
    return result


def _delimiter(text):
    """Mirror files.js parseCSV: first record, outside quotes, stable tie order."""
    counts = {",": 0, "\t": 0, ";": 0}
    quoted = False
    for char in text:
        if not quoted and char in "\r\n":
            break
        if char == '"':
            quoted = not quoted
        elif not quoted and char in counts:
            counts[char] += 1
    return max(counts, key=counts.get)


def table(name, raw):
    _need(0 < len(raw) <= upload_limit(name), "XLSX는 30 MB, CSV는 3 MB 이하인 파일을 선택하세요.")
    try:
        if name.lower().endswith(".xlsx"):
            with zipfile.ZipFile(io.BytesIO(raw)) as book:
                return _bounded(_worksheet(book))
        _need(name.lower().endswith(".csv"))
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("cp949")
        return _bounded(csv.reader(io.StringIO(text, newline=""), delimiter=_delimiter(text), strict=True))
    except (*ZIP_ERRORS, ET.ParseError, csv.Error, StopIteration):
        _fail("checklist_invalid", INVALID)


def _col(n):
    return ("A" if n >= 26 else "") + chr(65 + n % 26)


def _write(sheets):
    """Write inline text cells even for values starting with '='. Copy no links or formulas."""
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as book:
        names, rels, types = [], [], []
        for index, (label, rows) in enumerate(sheets, 1):
            dst = f"worksheets/sheet{index}.xml"
            names.append(f'<sheet name="{label}" sheetId="{index}" r:id="rId{index}"/>')
            rels.append(f'<Relationship Id="rId{index}" Type="{OFFICE}/worksheet" Target="{dst}"/>')
            types.append(f'<Override PartName="/xl/{dst}" ContentType="{XLSX}worksheet+xml"/>')
            content = [
                f'<worksheet xmlns="{MAIN}"><cols><col min="1" max="50" width="22" customWidth="1"/></cols><sheetData>'
            ]
            for num, line in enumerate(rows, 1):
                content.append(f'<row r="{num}">')
                content.extend(
                    f'<c r="{_col(i)}{num}" t="inlineStr"><is><t xml:space="preserve">{escape(item)}</t></is></c>'
                    for i, item in enumerate(line)
                )
                content.append("</row>")
            book.writestr("xl/" + dst, "".join(content) + "</sheetData></worksheet>")
        book.writestr(
            "[Content_Types].xml",
            f'<Types xmlns="{PACKAGE}content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            f'<Override PartName="/xl/workbook.xml" ContentType="{XLSX}sheet.main+xml"/>'
            + "".join(types)
            + "</Types>",
        )
        book.writestr(
            "_rels/.rels",
            f'<Relationships xmlns="{PACKAGE}relationships"><Relationship Id="rId1" Type="{OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        )
        book.writestr(
            "xl/workbook.xml",
            f'<workbook xmlns="{MAIN}" xmlns:r="{OFFICE}"><sheets>' + "".join(names) + "</sheets></workbook>",
        )
        book.writestr(
            "xl/_rels/workbook.xml.rels",
            f'<Relationships xmlns="{PACKAGE}relationships">' + "".join(rels) + "</Relationships>",
        )
    _need(stream.tell() <= MAX, "생성할 결과 파일이 3 MB를 초과했습니다. 점검 행을 줄여 주세요.")
    return stream.getvalue()


def _norm(value):
    return re.sub(r"[\s_-]", "", unicodedata.normalize("NFKC", value)).lower()


def _value(row, index):
    return row[index] if 0 <= index < len(row) else ""


def process(mode, eq, name, raw):
    _need(mode in MODES)
    header, *rows = table(name, raw)
    labels = [_norm(c) for c in header]
    status = next(
        (
            i
            for i, s in enumerate(labels)
            if s
            in (
                "판정",
                "상태",
                "결과",
                "점검결과",
                "점검상태",
                "이상여부",
                "검사결과",
                "status",
                "result",
                "verdict",
            )
        ),
        -1,
    )
    equipment = next((i for i, s in enumerate(labels) if s in ("설비id", "설비번호", "eqid", "equipmentid")), -1)
    eq = eq or _value(rows[0], equipment)
    _need(
        isinstance(eq, str) and len(eq) <= 128 and not re.search(r"[\x00-\x1f\ufffe\uffff]", eq),
        "설비 ID를 확인하세요.",
    )
    failures = {
        "이상",
        "이상있음",
        "불량",
        "부적합",
        "주의",
        "점검필요",
        "오류",
        "불합격",
        "비정상",
        "fail",
        "failed",
        "ng",
        "error",
        "abnormal",
        "warning",
    }
    normal = {"정상", "이상없음", "양호", "합격", "적합", "ok", "pass", "passed", "normal", "good"}
    findings, unread = [], 0
    for row in rows:
        result = _norm(_value(row, status))
        if result in failures:
            findings.append(row)
        elif result not in normal:
            unread += 1
    stats = {"rows": len(rows), "issueCount": len(findings), "unread": unread, "eqId": eq}
    if mode == "values":
        return stats, "", b""
    final = mode == "report"
    summary = (
        "요약",
        [
            ["항목", "값"],
            ["설비 ID", eq or "미지정"],
            ["받은 파일", name],
            ["점검 건수", f"{len(rows)}건"],
            ["이상 건수", "미분류" if unread == len(rows) else f"{len(findings)}건"],
            ["판정 미확인", f"{unread}건"],
            ["판정 열", _value(header, status) or "없음"],
        ],
    )
    if eq and equipment < 0 and max(map(len, [header, *rows])) < 50:
        header = ["설비 ID", *header]
        for row in rows:
            row.insert(0, eq)
    detail = ("점검 내역", [header, *rows])
    issues = ("이상 항목", [header, *findings])
    filename = re.sub(r"[^가-힣a-zA-Z0-9_.-]+", "_", eq or name.rsplit(".", 1)[0])[:52].lstrip(".") or "설비"
    suffix = "점검보고서" if final else "분석표"
    return stats, f"{filename}_{suffix}.xlsx", _write([summary, issues, detail] if final else [detail, summary])
