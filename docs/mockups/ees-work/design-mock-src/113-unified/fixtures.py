"""Generate the 113 offline file samples from the same production rows as 112."""

import base64
import csv
import io
import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path

import fitz
from fontTools import subset
from fontTools.ttLib import TTFont as Font
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

HERE = Path(__file__).resolve().parent
DATE = "2026-12-30"
INK = "#142A47"
GRAY = "#536A88"
LINE = "#D9E4F1"
GREEN = "#007A60"
AMBER = "#A54D0D"
BLUE = "#2255DB"


def fonts(sheets):
    sys.path.insert(0, str(HERE.parents[4] / "scripts"))
    from build_design_mock import load_fonts

    wheel = os.getenv("EES_MOCK_WHEEL")
    folder = os.getenv("EES_MOCK_FONTS")
    data = load_fonts(folder, wheel)["NotoSansKR-Variable.ttf"]
    font = Font(io.BytesIO(data), recalcTimestamp=False)
    glyphs = HERE.joinpath("fixtures.py").read_text(encoding="utf-8") + str(sheets)
    subsetter = subset.Subsetter()
    subsetter.populate(text=glyphs)
    subsetter.subset(font)
    for name, weight in (("Body", 440), ("Bold", 710)):
        stream = io.BytesIO()
        face = instantiateVariableFont(font, {"wght": weight})
        for record in face["name"].names:
            if record.nameID == 6:
                record.string = ("EESReport-" + name).encode(record.getEncoding())
        face.save(stream)
        stream.seek(0)
        pdfmetrics.registerFont(TTFont(name, stream))


def report(sheet, totals):
    stream = io.BytesIO()
    rows = sheet["rows"]
    width, height = 620, 806
    canvas = Canvas(stream, pagesize=(width, height), invariant=True, pageCompression=1)
    canvas.setTitle("일일 생산 보고서")
    canvas.setAuthor("EES Workflow")

    def txt(x, y, content, size=11, color=INK, bold=False, right=False):
        canvas.setFillColor(HexColor(color))
        canvas.setFont("Bold" if bold else "Body", size)
        draw = canvas.drawRightString if right else canvas.drawString
        draw(x, height - y, str(content))

    def box(x, y, w, h, color, radius=0):
        canvas.setFillColor(HexColor(color))
        canvas.roundRect(x, height - y - h, w, h, radius, stroke=0, fill=1)

    box(0, 0, width, 5, BLUE)
    txt(32, 34, "EES   /   생산 관리", 11, BLUE, True)
    txt(588, 34, "1공장    ·    2026. 12. 30.", 11, GRAY, True, True)
    txt(32, 75, "일일 생산 보고서", 26, INK, True)
    txt(
        588,
        73,
        f"목표 달성 라인   {sum(row[6] >= 1 for row in rows)} / {len(rows)}",
        11,
        GREEN,
        True,
        True,
    )

    box(32, 95, 556, 77, "#EEF4FC", 9)
    for i, (label, n) in enumerate(totals.items()):
        x = 51 + i * 139
        if i:
            box(x - 19, 111, 1, 45, "#D4DFEF")
        txt(x, 120, label, 10.5, GRAY, True)
        txt(
            x,
            150,
            f"{n:,}" if i < 3 else f"{n:.1f}%",
            20,
            GREEN if i == 3 else INK,
            True,
        )

    txt(32, 211, "라인별 달성률", 15, INK, True)
    for x, color, label in [(460, GREEN, "목표 달성"), (532, AMBER, "목표 미달")]:
        box(x, 203, 8, 8, color, 4)
        txt(x + 12, 211, label, 9.5, GRAY)
    txt(32, 230, "1공장   ·   2026. 12. 30.", 9.5, GRAY)
    for x, pct in [(126, "95%"), (310, "100%"), (495, "105%")]:
        txt(x, 251, pct, 9.5, GRAY, True)
    box(324, 260, 1, 174, "#97ABC6")
    for i, (line, *_, ratio) in enumerate(rows):
        y = 269 + 22 * i
        color = GREEN if ratio >= 1 else AMBER
        edge = 324 + (ratio - 1) * 3700
        txt(33, y + 4, line, 10.5, INK, True)
        box(139, y - 0.5, 370, 1, "#E5ECF4")
        if ratio == 1:
            box(320, y - 4, 8, 8, color, 4)
        else:
            box(min(324, edge), y - 4, abs(edge - 324), 8, color, 3)
        txt(588, y + 4, f"{ratio:.1%}", 10.5, color, True, True)

    box(32, 456, 556, 1, LINE)
    txt(32, 486, "라인별 생산 내역", 15, INK, True)
    txt(588, 486, "수량 단위   개", 10, GRAY, False, True)
    box(32, 500, 556, 27, "#203956", 3)
    columns = [44, 122, 264, 343, 421, 498, 576]
    for i, (header, x) in enumerate(zip(sheet["headers"], columns)):
        txt(x, 518, header, 10.3, "#FFFFFF", True, i >= 2)
    for i, data in enumerate(rows):
        y = 527 + i * 26
        if i % 2:
            box(32, y, 556, 26, "#F2F6FA")
        for j, (value, x) in enumerate(zip(data, columns)):
            text = value if j < 2 else f"{value:,}" if j < 6 else f"{value:.1%}"
            color = INK if j != 6 else GREEN if value >= 1 else AMBER
            txt(x, y + 17, text, 10.5, color, j == 6, j >= 2)
    box(32, 757, 556, 1, LINE)
    txt(32, 779, "EES Workflow    /    시안용 예시 데이터", 9, GRAY)
    txt(588, 779, "1  /  1", 9, GRAY, True, True)
    canvas.save()

    pdf = stream.getvalue()
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        page = doc[0]
        preview = page.get_pixmap(matrix=fitz.Matrix(1.75, 1.75)).tobytes("png")
        chart = page.get_pixmap(
            matrix=fitz.Matrix(2, 2), clip=fitz.Rect(10, 181, 610, 455)
        ).tobytes("png")
    return pdf, preview, chart


def encode(data):
    return base64.b64encode(data).decode("ascii")


def main():
    sample = json.loads(
        subprocess.check_output(
            [sys.executable, HERE.parent / "112-unified" / "sample.py"]
        )
    )
    sheets = sample["sheets"]
    fonts(sheets)
    target, count, defects = (
        sum(row[i] for row in sheets[0]["rows"]) for i in [2, 3, 5]
    )
    totals = {
        "목표 수량": target,
        "생산 수량": count,
        "불량 수량": defects,
        "달성률": round(count / target * 100, 1),
    }
    pdf, preview, chart = report(sheets[0], totals)
    table = io.StringIO(newline="")
    csv.writer(table).writerows([sheets[1]["headers"], *sheets[1]["rows"]])
    xlsx = sample["body"]["data"]
    files = {}

    def add(key, name, mime, data, **extra):
        files[key] = dict(name=name, mime=mime, base64=encode(data), **extra)

    add(
        "xlsx",
        xlsx["fileName"],
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        base64.b64decode(xlsx["fileData"], validate=True),
    )
    add("csv", f"불량내역_{DATE}.csv", "text/csv", table.getvalue().encode("utf-8-sig"))
    add(
        "pdf", f"생산보고서_{DATE}.pdf", "application/pdf", pdf, preview=encode(preview)
    )
    add("png", "라인별_달성률.png", "image/png", chart)
    summary = {"조회일": DATE, "공장": "1공장", **totals}
    add(
        "json",
        "실적요약.json",
        "application/json",
        json.dumps(summary, ensure_ascii=False, indent=2).encode(),
    )
    buf, entries = io.BytesIO(), []
    with zipfile.ZipFile(buf, "w") as archive:
        for key in ["xlsx", "csv"]:
            item = files[key]
            data = base64.b64decode(item["base64"])
            info = zipfile.ZipInfo(item["name"], (2026, 12, 30, 9, 0, 0))
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
            entries.append({"name": info.filename, "size": len(data)})
    add("zip", "생산자료.zip", "application/zip", buf.getvalue(), entries=entries)
    print(json.dumps({"sheets": sheets, "files": files}, ensure_ascii=False))


if __name__ == "__main__":
    main()
