import { letter, workbook } from './files.mjs'
export const examples = [
  {
    key: 'status',
    title: '설비 이상 점검',
    label: '설비 상태별 분기',
    category: '운영',
    help: '가동 상태가 정상이면 마치고, 이상이 있으면 알람 이력을 조회합니다.',
  },
  {
    key: 'sheet',
    title: '설비 점검 결과 취합',
    label: '엑셀에서 값 읽기',
    category: '운영',
    help: '점검표에서 미완료 설비를 골라 보전 이력을 조회합니다.',
  },
  {
    key: 'raw',
    title: '설비 이상 로그 분석',
    label: '원본 파일 보내기',
    category: '장애대응',
    help: '분석 API에 파일과 설비 ID를 보내고 오류별 조치 이력을 찾습니다.',
  },
  {
    key: 'proof',
    title: '설비 점검표 인계',
    label: '확인용 파일 첨부',
    category: '운영',
    help: 'API 전송 없이 파일을 첨부하고 담당자가 확인합니다.',
  },
]
export const sampleSheets = [
  {
    name: '일상점검',
    rows: [
      ['설비 번호', '설비명', '점검일', '점검 상태', '라인'],
      ['0007', '조립기 07', '2026-12-20', '미완료', 'A-01'],
      ['0007', '조립기 07', '2026-12-20', '미완료', 'A-01'],
      ['0007', '조립기 07', '2026-12-21', '미완료', 'A-01'],
      ['0010', '검사기 10', '2026-12-20', '완료', 'B-02'],
      ['', '이송기 08', '2026-12-21', '미완료', 'B-02'],
      ['0012', '검사기 12', '2026-12-21', '미완료', 'B-02'],
    ],
  },
  {
    name: '정기점검',
    rows: [
      ['설비 번호', '설비명', '점검일', '점검 상태', '라인'],
      ['0022', '검사기 22', '2026-12-17', '미완료', 'C-03'],
      ['0017', '이송기 17', '2026-12-18', '미완료', 'B-02'],
      ['0022', '검사기 22', '2026-12-19', '완료', 'C-03'],
      ['0024', '조립기 24', '2026-12-21', '완료', 'A-01'],
    ],
  },
]
export const book = {
  name: '설비_점검표.xlsx',
  sheets: sampleSheets,
  size: workbook(sampleSheets).size,
  sample: true,
}
const logs = [
  '08:35:42 EQ-0007 INFO Cycle started\n08:36:14 EQ-0007 ERROR E104 Position deviation\n08:36:16 EQ-0007 WARN E207 Sensor timeout\n08:36:53 EQ-0007 INFO Reset requested',
  '08:36:17 EQ-0007 ERROR E207 Sensor timeout\n08:36:49 EQ-0007 ERROR E310 Servo overload',
]
export const logSamples = logs.map((excerpt, i) => ({
  name: ['설비_이벤트.log', '제어기_진단.log'][i],
  excerpt,
  size: new TextEncoder().encode(excerpt).length,
  codes: i ? ['E207', 'E310'] : ['E104', 'E207'],
  sample: true,
}))
export function trainingFiles(p) {
  const isExcel = p.types.includes('xlsx')
  const table = { name: book.name, size: book.size, sample: true }
  if (p.kind === 'proof' && isExcel) return [table]
  if (p.types.includes('log')) return logSamples
  if (p.types.includes('txt'))
    return logSamples.map((f) => ({ ...f, name: f.name.replace(/\.log$/, '.txt') }))
  if (p.types.includes('csv')) {
    const excerpt = '설비 ID,오류 코드\nEQ-0007,E104\nEQ-0007,E207'
    return [
      {
        name: '설비_진단.csv',
        excerpt,
        codes: ['E104', 'E207'],
        size: new TextEncoder().encode(excerpt).length,
        sample: true,
      },
    ]
  }
  return [table]
}
export const ops = {
  history: {
    title: '설비별 보전 이력 조회',
    label: '보전 이력',
    outputs: ['최근 보전일', '조치 내용', '담당반'],
    date: true,
    batch: true,
  },
  alarm: {
    title: '설비 알람 조회',
    label: '알람',
    outputs: ['알람 코드', '발생 원인', '위험도'],
    date: true,
    batch: false,
  },
  owner: {
    title: '설비 담당자 조회',
    label: '담당자',
    outputs: ['담당반', '담당자', '내선번호'],
    date: false,
    batch: false,
  },
}
export const handling = [
  ['unique', '같은 값은 한 번', '함께 보내는 값이 모두 같으면 결과를 공유합니다.'],
  ['row', '행마다 조회', '같은 값이 반복되어도 원본 행마다 따로 조회합니다.'],
  ['batch', '목록으로 한 번', '조건을 한 목록으로 묶어 일괄 조회 API에 보냅니다.'],
]
export const idLabels = [
  '설비 번호',
  '설비번호',
  '설비 ID',
  '설비ID',
  '설비 코드',
  '설비코드',
  '장비 ID',
  '설비',
  'EQP_ID',
  'equipment_id',
  'equipmentId',
  'ID',
  '장비번호',
  '호기',
  '설비 아이디',
  '기기번호',
]
export const dayLabels = [
  '점검일',
  '일자',
  '점검 일자',
  '기준일',
  '날짜',
  '조회일',
  '점검일자',
  'date',
  'checked_at',
  'checkDate',
]
const normalize = (s) =>
  String(s ?? '')
    .trim()
    .replace(/[ _-]/g, '')
    .toLowerCase()
export const idOf = (kind) =>
  kind === 'status' ? 'branch' : kind === 'raw' ? 'logs' : kind === 'proof' ? 'evidence' : 'work'
export const kindFrom = (id) =>
  [
    '',
    'branch',
    'status',
    'job',
    'condition',
    'rules',
    'stage',
    'end',
    'normal',
    'failure',
    'empty',
  ].includes(id)
    ? 'status'
    : id === 'logs'
      ? 'raw'
      : id === 'evidence'
        ? 'proof'
        : 'sheet'
export function base(kind = 'sheet') {
  const ex = examples.find((e) => e.key === kind)
  return {
    kind,
    routes: {},
    equipment: 'EQ-0007',
    code: 'E104',
    title: ex.title,
    label: kind === 'sheet' ? '설비 점검표' : kind === 'raw' ? '설비 로그' : '점검 증빙',
    category: ex.category,
    sheet: '일상점검',
    header: 1,
    id: '설비 번호',
    date: '점검일',
    filter: '점검 상태',
    equals: '미완료',
    op: 'history',
    unit: 'unique',
    fields: ['최근 보전일', '조치 내용'],
    confirm: true,
    exportFile: true,
    note: '',
    max: 3,
    types: kind === 'raw' ? ['log', 'txt', 'csv', 'xlsx'] : ['xlsx', 'csv', 'log', 'txt'],
    sendReport: true,
    attach: false,
    rawApi: '진단 로그 분석',
    format: 'multipart',
    idRequired: true,
    source: 'manual',
    analysisName: '오류 코드',
    rawPart: 'files',
  }
}
export function demo(kind = 'sheet', empty = false) {
  return {
    book: !empty && kind === 'sheet' ? book : null,
    files:
      empty || kind === 'status'
        ? []
        : kind === 'sheet'
          ? []
          : kind === 'raw'
            ? logSamples.slice(0, 1)
            : [{ name: book.name, size: book.size, sample: true }],
    equipment: empty || kind !== 'raw' ? '' : 'EQ-0007',
    fixes: {},
    hold: [],
    evidence: [],
    comment: '',
    sample: !empty,
  }
}
export function tableInfo(b, conf) {
  const sheet = b?.sheets.find((s) => s.name === conf.sheet)
  if (!sheet)
    return {
      columns: [],
      records: [],
      error: b ? '시트 이름이 다릅니다. 사용할 시트를 선택해 주세요.' : '점검표를 먼저 선택해 주세요.',
    }
  const list = sheet.rows[conf.header - 1] || [],
    header = list.map((v) => (v ?? '').trim())
  const maxLen = Math.max(header.length, ...sheet.rows.slice(conf.header).map((r) => r.length))
  const columns = Array.from({ length: maxLen }, (_, j) => ({
    key: header[j] || '',
    code: letter(j),
    j,
  })).filter((c) => c.key)
  const duplicate = columns.filter((c, i) => columns.findIndex((a) => a.key === c.key) !== i)
  const records = sheet.rows
    .slice(conf.header)
    .map((vals, i) => ({ line: i + conf.header + 1, vals }))
    .filter((r) => r.vals.some((v) => !!v))
  const error = duplicate.length
    ? '열 이름이 겹칩니다. ' + duplicate[0].key + ' 열의 이름을 구분해 주세요.'
    : !columns.length
      ? '열 이름이 있는 행을 선택해 주세요.'
      : !records.length
        ? '열 이름 아래에 데이터가 없습니다.'
        : ''
  return { columns, records, error, formulas: sheet.formulas || [], unnamed: maxLen - columns.length }
}
export function suggest(b, sheet = b.sheets[0].name, header = 1) {
  const { columns, records } = tableInfo(b, { sheet, header })
  const find = (names) =>
    names.map((n) => columns.find((c) => normalize(c.key) === normalize(n))?.key).find(Boolean) || ''
  const id = find(idLabels),
    date = find(dayLabels),
    status = find(['점검 상태', '진행 상태', '상태', 'status'])
  const filter = records.some((r) => r.vals[columns.find((c) => c.key === status)?.j] === '미완료')
    ? status
    : ''
  return { sheet, header, id, date, filter, equals: filter ? '미완료' : '' }
}
export function suggestBook(b, p) {
  const sheet =
    b.sheets.find((s) => s.name === p.sheet) ?? b.sheets.find((s) => s.rows.length > 1) ?? b.sheets[0]
  const header = Math.max(
    1,
    sheet.rows.findIndex((r) => r.some((v) => idLabels.some((n) => normalize(v) === normalize(n)))) + 1,
  )
  return suggest(b, sheet.name, header)
}
function cleanDate(raw) {
  let value = String(raw || '').replace(/\s/g, '')
  const m = /^(\d{4})[-./]?(\d{1,2})[-./]?(\d{1,2})\.?$/.exec(value)
  if (!m) return ''
  const s = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0')
  const date = new Date(s + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s ? s : ''
}
export function plan(p, d) {
  const info = tableInfo(d.book, p),
    { columns, records } = info
  const col = (k) => columns.find((c) => c.key === k)
  const value = (r, key) => String(r.vals[col(key)?.j] ?? '').trim()
  const date = ops[p.op].date && p.date
  const schemaError =
    info.error ||
    (!col(p.id)
      ? '설비 ID로 쓸 열을 골라 주세요.'
      : date && !col(date)
        ? '기준일로 쓸 열을 확인해 주세요.'
        : p.id === date
          ? '설비 ID와 기준일은 서로 다른 열을 골라 주세요.'
          : p.filter && !col(p.filter)
            ? '선별할 열이 없습니다. 조건을 확인해 주세요.'
            : p.filter && !p.equals
              ? '선별할 값을 선택해 주세요.'
              : '')
  const all = records.map((r) => {
    const allowed = !p.filter || value(r, p.filter) === p.equals
    const original = value(r, p.id),
      rawDay = date ? value(r, date) : ''
    const id = String(d.fixes[r.line]?.id ?? original).trim(),
      day = date ? cleanDate(d.fixes[r.line]?.day ?? rawDay) : ''
    const issue = !id
      ? '설비 ID 누락'
      : id.length > 72
        ? '설비 ID 길이 초과'
        : date && !day
          ? rawDay
            ? '기준일 형식 오류'
            : '기준일 누락'
          : ''
    const status = !allowed ? 'out' : issue ? (d.hold.includes(r.line) ? 'hold' : 'issue') : 'ready'
    return { ...r, original, id, rawDay, day, issue, status, corrected: !!d.fixes[r.line], allowed }
  })
  const rows = all.filter((r) => r.allowed),
    out = all.filter((r) => !r.allowed),
    valid = rows.filter((r) => r.status === 'ready'),
    missing = rows.filter((r) => r.status === 'issue'),
    hold = rows.filter((r) => r.status === 'hold')
  const tuples = new Map()
  for (const v of valid) {
    const key = JSON.stringify([v.id, v.day])
    if (!tuples.has(key)) tuples.set(key, [])
    tuples.get(key).push(v)
  }
  const groups =
    p.unit === 'batch'
      ? valid.length
        ? [valid]
        : []
      : p.unit === 'row'
        ? valid.map((v) => [v])
        : [...tuples.values()]
  groups.forEach((group, i) =>
    group.forEach((v) => {
      v.call = i + 1
    }),
  )
  const counts = { unique: tuples.size, row: valid.length, batch: valid.length ? 1 : 0 }
  const number = groups.length
  const error =
    schemaError ||
    (p.unit === 'batch' && !ops[p.op].batch
      ? '이 API는 목록을 받지 않습니다. 조회 단위를 바꿔 주세요.'
      : !rows.length
        ? '선별 조건에 맞는 행이 없습니다.'
        : missing.length
          ? missing.length + '행의 필수 값을 확인해 주세요.'
          : !valid.length
            ? '조회할 수 있는 행이 없습니다.'
            : number > 100
              ? '작업당 100회까지 조회할 수 있습니다. 범위를 줄여 주세요.'
              : !p.fields.length
                ? '결과 열을 하나 이상 선택해 주세요.'
                : '')
  return {
    ...info,
    all,
    rows,
    out,
    valid,
    missing,
    hold,
    schemaError,
    error,
    counts,
    groups,
    number,
    value,
    col,
    date,
  }
}
export function rawPlan(p, d) {
  const files = d.files,
    isRaw = p.kind === 'raw'
  const codes = [...new Set(files.flatMap((f) => f.codes || []))]
  const equipment = d.equipment.trim()
  const error = !files.length
    ? '파일을 먼저 골라 주세요.'
    : files.length > p.max
      ? '파일 수가 설정을 초과합니다.'
      : files.some((f) => !p.types.includes(f.name.split('.').pop().toLowerCase()))
        ? '허용한 형식의 파일로 교체해 주세요.'
        : isRaw && !equipment
          ? '설비 ID를 입력해 주세요.'
          : equipment.length > 72
            ? '설비 ID를 72자 이내로 입력해 주세요.'
            : ''
  return { files, codes, error, equipment, number: isRaw && files.length ? 1 : 0 }
}
export function response(v) {
  const hash = Array.from(v.id + v.day).reduce((n, c) => n + c.charCodeAt(0), 0)
  const work = ['센서 위치 조정', '구동부 윤활', '벨트 장력 조정', '이송축 점검', '전원부 점검']
  const ref = new Date((v.day || '2026-12-22') + 'T00:00:00Z')
  ref.setUTCDate(ref.getUTCDate() - ((hash % 8) + 1))
  return {
    '최근 보전일': ref.toISOString().slice(0, 10),
    '조치 내용': work[hash % 5],
    담당반: ['보전 1반', '보전 2반', '설비기술반'][hash % 3],
    '알람 코드': ['E104', 'E207', 'E310'][hash % 3],
    '발생 원인': ['위치 편차', '센서 응답 지연', '서보 과부하'][hash % 3],
    위험도: ['관심', '주의', '경고'][hash % 3],
    담당자: ['김보전', '오지훈', '박서연'][hash % 3],
    내선번호: String(2000 + (hash % 100)),
  }
}
export function diagnosis(code) {
  return (
    {
      E104: ['위치 편차', '기준점 재설정'],
      E207: ['센서 응답 지연', '센서 커넥터 확인'],
      E310: ['서보 과부하', '이송축 간섭 확인'],
    }[code] || ['등록된 설명 없음', '담당자 직접 확인']
  )
}
export function exportRows(p, t) {
  return [
    [
      '원본 행',
      ...t.columns.map((c) => c.key),
      '처리 상태',
      '조회 번호',
      '전송한 설비 ID',
      ...(t.date ? ['전송한 기준일'] : []),
      ...p.fields,
    ],
    ...t.all.map((r) => {
      const ok = r.status === 'ready'
      return [
        r.line,
        ...t.columns.map((c) => r.vals[c.j] ?? ''),
        ok
          ? r.corrected
            ? '수정 후 조회'
            : '조회 완료'
          : r.status === 'out'
            ? '조건 제외'
            : '보류 · ' + r.issue,
        ok ? r.call : '',
        ok ? r.id : '',
        ...(t.date ? [ok ? r.day : ''] : []),
        ...p.fields.map((f) => (ok ? response(r)[f] : '')),
      ]
    }),
  ]
}
export function resetRows(d) {
  return { ...d, fixes: {}, hold: [] }
}
export const setOperation = (p, op) => ({
  ...p,
  op,
  fields: ops[op].outputs.slice(0, 2),
  unit: p.unit === 'batch' && !ops[op].batch ? 'unique' : p.unit,
})
export const contractNames = {
  sheet: '설비별 보전 이력 조회',
  raw: '진단 로그 분석',
  proof: '확인용 파일',
}
export const isTable = (p) => p.kind === 'sheet'
export const displayApi = (p) =>
  p.kind === 'raw'
    ? p.rawApi
    : p.kind === 'proof'
      ? '담당자 확인'
      : ops[p.op].title + (p.unit === 'batch' ? ' · 일괄' : '')
