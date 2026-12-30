"""Build a synthetic API fixture for the offline prototype. No company data."""
import base64
import io
import json
import zipfile
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

columns=['생산 라인','품목 코드','목표 수량','생산 수량','양품 수량','불량 수량','달성률']
source=[
 ('L-01','AX-210',1250,1280,7),
 ('L-02','AX-240',1100,1100,4),
 ('L-03','BX-108',980,951,6),
 ('L-04','BX-110',1050,1092,3),
 ('L-05','CM-325',900,914,2),
 ('L-06','CM-340',1150,1137,5),
 ('L-07','DX-501',1200,1236,8),
 ('L-08','DX-520',1000,1024,3),
]
sheets=[
 {'name':'라인별 실적','headers':columns,'rows':[[a,b,c,d,d-e,e,d/c] for a,b,c,d,e in source]},
 {'name':'불량 내역','headers':['생산 라인','품목 코드','표면 불량','치수 불량','기타','합계'],'rows':[
 [a,b,e//2,(e+1)//3,e-e//2-(e+1)//3,e] for a,b,c,d,e in source]},
]
book=Workbook()
book.properties.creator='EES Workflow'
book.properties.created=datetime(2026,12,30,9)
book.remove(book.active)
for tab in sheets:
    ws=book.create_sheet(tab['name'])
    ws.append(tab['headers'])
    for record in tab['rows']:
        ws.append(record)
    for i,row in enumerate(ws.rows):
        ws.row_dimensions[i+1].height=26
        for j,cell in enumerate(row):
            cell.font=Font(name='맑은 고딕',size=11,color='193557' if i else 'FFFFFF',bold=not i)
            cell.fill=PatternFill('solid',fgColor='096650' if not i else 'F0F8F6' if not i%2 else 'FFFFFF')
            cell.alignment=Alignment(vertical='center',horizontal='right' if i and j>1 else 'left',indent=1)
            if i and j>1:cell.number_format='0.0%' if j==6 else '#,##0'
            ws.column_dimensions[cell.column_letter].width=18
    ws.freeze_panes='C2'
    ws.auto_filter.ref=ws.dimensions
    ws.sheet_view.showGridLines=False
buf=io.BytesIO()
book.save(buf)
fixed=io.BytesIO()
with zipfile.ZipFile(buf) as src, zipfile.ZipFile(fixed,'w') as out:
    for item in src.infolist():
        data=src.read(item)
        if item.filename=='docProps/core.xml':
            import re
            data=re.sub(b'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]+Z',b'2026-12-30T09:00:00Z',data)
        item.date_time=(2026,12,30,9,0,0)
        out.writestr(item,data)
raw=fixed.getvalue()
print(json.dumps(dict(sheets=sheets,body={'status':'OK','data':{'fileName':'생산실적_2026-12-30.xlsx','fileData':base64.b64encode(raw).decode()}}),ensure_ascii=False))
