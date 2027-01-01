"""Two fictitious workbooks for the offline registration screen."""

import base64
import io
import json
import zipfile
from datetime import datetime

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


def make_book(report):
    rows = [
        ["점검 항목", "측정값", "단위", "상한"],
        ["모터 진동", 5.8, "mm/s", 4.5],
        ["베어링 온도", 86, "°C", 80],
        ["구동 전류", 11, "A", 15],
        ["배관 압력", 0.6, "MPa", 0.8],
        ["절연 저항", 64, "MΩ", 75],
    ]
    if report:
        rows[0].append("판정")
        for row in rows[1:]:
            row.append("이상" if row[1] > row[3] else "정상")
    doc = Workbook()
    doc.properties.creator = "EES Workflow"
    doc.properties.created = datetime(2027, 1, 2)
    sheet = doc.active
    sheet.title = "분석표" if report else "점검표"
    for row in rows:
        sheet.append(row)
    for col, cell in enumerate(sheet[1], 1):
        sheet.column_dimensions[get_column_letter(col)].width = 20
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="2859CE")
    stream = io.BytesIO()
    doc.save(stream)
    data = io.BytesIO()
    with zipfile.ZipFile(stream) as source, zipfile.ZipFile(data, "w") as target:
        for name in source.namelist():
            content = source.read(name)
            if name == "docProps/core.xml":
                import re

                content = re.sub(
                    rb"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ",
                    b"2027-01-02T00:00:00Z",
                    content,
                )
            target.writestr(
                zipfile.ZipInfo(name), content, compress_type=zipfile.ZIP_DEFLATED
            )
    return dict(
        name="분석표.xlsx" if report else "설비점검표.xlsx",
        rows=rows,
        size=len(data.getvalue()),
        data=base64.b64encode(data.getvalue()).decode(),
    )


print(
    json.dumps(
        dict(source=make_book(False), report=make_book(True)), ensure_ascii=False
    )
)
