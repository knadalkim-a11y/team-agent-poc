// A tab-local binary store. Only descriptors, never file bytes or cells, are
// copied into the procedure. Runs receive an authenticated reference after upload.
import {
  openTable,
  openOriginals,
  workbook,
  download,
  RUN_LIMIT,
  encodeFile,
  decodeFile,
} from './files.js'
const OUTPUT_LIMIT = 3 * 1024 * 1024
const memory = new Map()
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const pretty = (n) => n.toLocaleString('ko-KR')
export const size99 = (n) =>
  n < 1024
    ? pretty(n) + ' B'
    : n >= 1048576
      ? (n / 1048576).toFixed(1) + ' MB'
      : (n / 1024).toFixed(1) + ' KB'
import {
  isAsset99,
  assets99,
  fileParam99,
  isFileCall99,
  outputFile99,
  validateFile99,
} from '../domain/connections/fileInputs.js'
export { isAsset99, assets99, fileParam99, isFileCall99, outputFile99, validateFile99 }
export const available99 = (v) => isAsset99(v) && memory.has(v.id)
export const getAsset99 = (v) => (available99(v) ? memory.get(v.id) : null)

export const kind99 = (f) =>
  fileParam99(f) ? '파일 첨부' : f?.enum?.length || f?.options?.length ? '목록 선택' : '직접 입력'
export const template99 = () =>
  new File(
    [
      workbook([
        {
          name: '점검표',
          rows: [
            ['점검 항목', '측정값', '단위', '판정', '비고'],
            ['진동', '2.6', 'mm/s', '정상', ''],
            ['베어링 온도', '82', '°C', '이상', '기준 초과'],
            ['윤활 상태', '양호', '', '정상', ''],
            ['전류', '4.1', 'A', '정상', ''],
            ['센서 신호', '불안정', '', '이상', '연결 확인'],
            ['압력', '0.5', 'MPa', '정상', ''],
          ],
        },
      ]),
    ],
    '설비_점검표.xlsx',
    { type: mime },
  )
export function download99(v) {
  const file = getAsset99(v)
  if (file) download(v.name, file)
}
const normalized = (v) =>
  String(v ?? '')
    .normalize('NFKC')
    .replace(/[\s_-]+/g, '')
    .toLowerCase()
const colName = (row, labels) => row.findIndex((v) => labels.includes(normalized(v)))
const nonblank = (r) => r.some((x) => String(x ?? '').trim())
async function table99(file) {
  if (/\.(log|txt)$/i.test(file.name)) {
    const [meta] = await openOriginals([file], ['log', 'txt'], 1)
    const lines = []
    for (const [line] of (await file.text()).matchAll(/[^\n]+/g)) {
      if (!line.trim()) continue
      lines.push(line.replace(/\r$/, ''))
      if (lines.length > 500) break
    }
    if (!lines.length || lines.length > 500) throw Error('내용이 있는 로그를 500줄 이내로 첨부하세요.')
    return {
      header: ['로그', '판정'],
      data: lines.map((line) => [
        line.slice(0, 1200),
        /error|fail|이상|오류/i.test(line) ? '이상' : '정상',
      ]),
      sheet: '로그',
      codes: meta.codes,
    }
  }
  const t = await openTable(file, { firstOnly: true })
  const first = t.sheets[0]
  if (first.rows.length > 500) throw Error('점검표는 열 이름을 포함해 500행까지 사용할 수 있습니다.')
  if (first.formulas.length)
    throw Error('수식이나 셀 오류가 있어요. 첫 시트를 값으로 붙여넣은 뒤 다시 첨부하세요.')
  const [header, ...data] = first.rows.filter(nonblank)
  if (!header?.length || !data.length)
    throw Error('첫 시트에 열 이름과 데이터가 각각 한 줄 이상 있어야 해요.')
  return { header, data, sheet: first.name }
}
function classify(t) {
  const pos = colName(t.header, [
    '판정',
    '상태',
    '결과',
    '점검결과',
    '점검상태',
    '이상여부',
    '검사결과',
    'status',
    'result',
    'verdict',
  ])
  const findings =
    pos < 0
      ? []
      : t.data.filter((r) =>
          /^(이상|이상있음|불량|부적합|주의|점검필요|오류|불합격|비정상|fail|failed|ng|error|abnormal|warning)$/.test(
            normalized(r[pos]),
          ),
        )
  const unread =
    pos < 0
      ? t.data.length
      : t.data.filter(
          (r) => !/^(정상|이상없음|양호|합격|적합|ok|pass|passed|normal|good)$/.test(normalized(r[pos])),
        ).length - findings.length
  return { findings, unread, statusLabel: t.header[pos] || '' }
}
function store99(file, attrs) {
  const id = 'file99-' + crypto.getRandomValues(new Uint32Array(3)).join('-')
  const v = { id, file99: true, name: file.name, size: file.size, ...attrs }
  memory.set(id, file)
  let all = 0
  for (const f of memory.values()) all += f.size
  while (memory.size > 90 || all > RUN_LIMIT) {
    const key = memory.keys().next().value
    all -= memory.get(key).size
    memory.delete(key)
  }
  return v
}
export async function register99(file, types = ['xlsx', 'csv'], original = false) {
  if (original) {
    await openOriginals([file], ['*'], 1, { forward: true })
    return store99(file, { original: true })
  }
  if (!file || file.size <= 0) throw Error('비어 있는 파일이에요. 내용이 있는 파일을 선택하세요.')
  if (!types.includes(file.name.toLowerCase().split('.').pop()))
    throw Error(types.map((t) => '.' + t).join(', ') + ' 형식의 파일을 선택하세요.')
  const t = await table99(file)
  const { statusLabel } = classify(t)
  return store99(file, { rows: t.data.length, sheet: t.sheet, statusLabel })
}

function safePart(s) {
  return String(s || '')
    .replace(/[^가-힣\w.-]+/g, '_')
    .slice(0, 52)
}
// Only the explicit draft rehearsal uses the offline workbook. A published
// procedure and a tool test use the server paths below.
export async function exchange99(op, values) {
  if (!op.fileMode99) throw Error('내장 점검표에서만 모의 파일을 사용할 수 있습니다.')
  const field = op.inputs.find((f) => f.in === 'file')
  const refs = values[field.name]
  const file = getAsset99(refs?.[0])
  if (!file) throw Error('점검표를 다시 첨부하세요.')
  const t = await table99(file)
  const { findings, unread, statusLabel } = classify(t)
  const count = t.data.length
  const eqIndex = colName(t.header, ['설비id', '설비번호', 'eqid', 'equipmentid'])
  const eqId = String(values.eqId || values.device || (eqIndex >= 0 && t.data[0][eqIndex]) || '')
  const final = op.fileMode99 === 'report'
  const title = final ? '점검 보고서' : '점검 분석표'
  const out = outputFile99(op)
  const name =
    safePart(eqId || file.name.replace(/\.[^.]+$/, '')) +
    '_' +
    (final ? '점검보고서' : '분석표') +
    '.xlsx'
  const bad = unread === count ? '미분류' : String(findings.length) + '건'
  const rows = [
    ['항목', '값'],
    ['설비 ID', eqId || '미지정'],
    ['받은 파일', file.name],
    ['점검 건수', count + '건'],
    ['이상 건수', bad],
    ['판정 미확인', unread + '건'],
    ['판정 열', statusLabel || '없음'],
  ]
  const addId = !!eqId && eqIndex < 0
  const header = addId ? ['설비 ID', ...t.header] : t.header
  const details = { name: '점검 내역', rows: [header, ...t.data.map((r) => (addId ? [eqId, ...r] : r))] }
  const issues = { name: '이상 항목', rows: [header, ...findings.map((r) => (addId ? [eqId, ...r] : r))] }
  const overview = { name: '요약', rows }
  const result = { rows: count, issueCount: findings.length, unread, eqId }
  let received
  if (out) {
    const blob = workbook(final ? [overview, issues, details] : [details, overview])
    if (blob.size > OUTPUT_LIMIT) throw Error('결과가 3 MB를 넘습니다. 점검 행을 줄여 다시 시도하세요.')
    received = store99(new File([blob], name, { type: mime }), { ...result, title, received: true })
  }
  const row = Object.fromEntries(op.fields.map((f) => [f.path, f.file99 ? [received] : result[f.path]]))
  return { row, transfer: { received, status: 200, sent: refs, ...result } }
}

function binary({ name, content }) {
  return new File([decodeFile(content)], name, { type: mime })
}

export async function testWorkbook(bridge, op, args, { draft = false, outputs } = {}) {
  const file = getAsset99(args.files?.[0])
  if (!op.fileMode99 || !file) throw Error('점검표를 다시 첨부하세요.')
  const { result, content } = await bridge.call('files', {
    action: 'preview_checklist',
    ...(draft ? { api: op } : { api_id: op.id, version: op.version }),
    ...(outputs ? { outputs } : {}),
    eqId: args.eqId,
    name: file.name,
    content: await encodeFile(file),
  })
  const receipt = result.transfer99
  if (receipt.received) {
    const ref = store99(binary({ name: receipt.received.name, content }), {
      received: true,
      rows: receipt.rows,
    })
    receipt.received = ref
    result.items[0].row.report = [ref]
  }
  return { result }
}

export async function receiveWorkbook(bridge, asset) {
  if (available99(asset)) return download99(asset)
  const reply = await bridge.call('files', {
    action: 'download',
    run_id: asset.run_id,
    field_id: asset.field_id,
    id: asset.id,
    try_window: bridge.memory.tryWindow,
  })
  download(reply.name, binary(reply))
}

export async function attachPrepared(bridge, run, field, ref, windowKey) {
  const file = getAsset99(ref)
  if (!file) throw Error('선택한 파일이 만료됐습니다. 다시 첨부하세요.')
  return bridge.call('files', {
    action: 'upload',
    run_id: run.id,
    field_id: field.id,
    ...windowKey,
    expected_revision: run.revision,
    name: file.name,
    content: await encodeFile(file),
  })
}
export function clearFiles() {
  memory.clear()
}
