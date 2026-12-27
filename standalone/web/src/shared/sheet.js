import { match, typed, valueText } from '../features/connections/plan.js'
import { letter, workbook, download } from './files.js'

const key = (v) =>
  String(v)
    .trim()
    .replace(/[\s_-]/g, '')
    .toLowerCase()
export function sheetPlan(
  sheet,
  columns,
  { header = 1, map = {}, filter = '', equals = '', edits = {}, held = [] } = {},
) {
  const titles = sheet.rows[header - 1] || []
  const width = Math.max(...sheet.rows.map((row) => row.length), 0)
  const labels = Array.from({ length: width }, (_, i) => [
    i,
    letter(i) + ' · ' + (titles[i] || '제목 없음'),
  ])
  const picks = columns.map((c) => {
    if (Object.hasOwn(map, c.key)) return map[c.key]
    const ids = titles.flatMap((t, i) => (key(t) === key(c.label) ? [i] : []))
    return ids.length === 1 ? ids[0] : ''
  })
  const complete = picks.every((v) => v !== '' && Number(v) < width)
  // Formula-only rows still need a decision, even after discarding cached values.
  const formulas = new Set((sheet.formulas || []).map((ref) => Number(ref.match(/\d+$/)?.[0])))
  const rows = sheet.rows.slice(header).flatMap((r, i) => {
    const line = header + i + 1
    if (!formulas.has(line) && !r.some((v) => String(v).trim())) return []
    const include = filter === '' || String(r[filter] ?? '').trim() === equals
    const raw = columns.map((c, k) => edits[line]?.[c.key] ?? r[picks[k]] ?? '')
    const values = Object.fromEntries(
      columns.map((c, k) => [
        c.key,
        typed(c.type === 'boolean' ? String(raw[k]).trim().toLowerCase() : raw[k], c.type),
      ]),
    )
    const valid = complete && columns.every((c) => match(values[c.key], c.type))
    return [
      {
        line,
        include,
        raw,
        values,
        valid,
        hold: held.includes(line),
        original: r,
        before: picks.map((i) => r[i] ?? ''),
      },
    ]
  })
  const active = rows.filter((r) => r.include && !r.hold)
  const missing = active.filter((r) => !r.valid).length
  const usable = active.filter((r) => r.valid).map(({ line, values }) => ({ line, values }))
  const issue =
    active.length > 500
      ? '500행 이하로 범위를 줄여 주세요.'
      : !complete
        ? '입력에 연결할 열을 선택하세요.'
        : missing
          ? missing + '행의 값을 고치거나 보류하세요.'
          : !usable.length
            ? '조회할 행을 선택하세요.'
            : new TextEncoder().encode(JSON.stringify(usable)).length > 240000
              ? '선택한 값이 240 KB를 넘습니다. 범위를 줄여 주세요.'
              : ''
  return {
    labels,
    rows,
    picks,
    missing,
    usable,
    issue,
    unique: new Set(usable.map((row) => JSON.stringify(row.values))).size,
  }
}
// Keep the selected columns for the open editor only. Excluded data is never
// part of the workflow command. A later execution can only recover used rows.
export function localTable(rows) {
  return rows.map(({ line, include, hold, before, raw, values }) => ({
    line,
    before,
    values,
    status: !include
      ? '조건 제외'
      : hold
        ? '보류'
        : before.some((v, i) => v !== raw[i])
          ? '수정 후 조회'
          : '조회',
  }))
}
function sameRows(saved, preview, columns) {
  const used = preview?.filter((r) => !['조건 제외', '보류'].includes(r.status))
  return (
    used?.length === saved.length &&
    saved.every(
      (r, i) =>
        r.line === used[i].line && columns.every((c) => r.values[c.key] === used[i].values[c.key]),
    )
  )
}
export function originLines(request) {
  return [
    ...new Set(
      Object.values(request?.source_rows || {})
        .flat()
        .filter((v) => v.startsWith('line:'))
        .map((v) => +v.slice(5)),
    ),
  ]
}
function asCell(value) {
  const text = valueText(value)
  return text.length > 32000 ? text.slice(0, 31950) + ' … (긴 값은 수행 결과에서 확인)' : text
}
export function resultSheet(groups) {
  const rows = [['API', '조회 번호', '원본 행', '사용한 입력', '결과 순번', '결과 항목', '결과값']]
  for (const group of groups)
    for (const req of group.requests || []) {
      const inputs = Object.entries(req.values || {})
        .map(([k, v]) => (group.input_labels?.[k] || k) + ' = ' + asCell(v))
        .join(' · ')
      const meta = [group.name, req.id, originLines(req).join(', '), asCell(inputs)]
      const items = group.items.filter((r) => r.request_id === req.id)
      if (!items.length)
        rows.push([...meta, 0, '', req.status === 'succeeded' ? '결과 없음' : '확인 필요'])
      let first = true
      for (const [i, item] of items.entries())
        for (const [k, v] of Object.entries(item.row)) {
          rows.push([
            ...(first ? meta : [group.name, req.id, '', '']),
            i + 1,
            group.field_labels?.[k] || k,
            asCell(v),
          ])
          first = false
        }
    }
  return rows
}
// Join on the recorded row IDs, never on a result index or an inferred ID.
export function byLine(group, link, field, saved, preview) {
  const params = Object.keys(link.inputs).filter((k) => link.inputs[k].table?.input === field.id)
  const byRow = new Map()
  for (const req of group.requests)
    for (const key of params) {
      for (const origin of req.source_rows[key] || []) {
        const line = Number(origin.slice(5))
        if (!byRow.has(line)) byRow.set(line, new Map())
        byRow.get(line).set(req.id, req)
      }
    }
  const batch = params.some((k) => link.inputs[k].table.mode === 'batch')
  const columns = field.columns
  const original = sameRows(saved, preview, columns)
  const input = original ? preview : saved
  const output = Object.entries(group.field_labels || {})
  const rows = [
    [
      '원본 행',
      '처리',
      ...(original ? columns.map((c) => '원본 · ' + c.label) : []),
      ...columns.map((c) => '입력 · ' + c.label),
      '조회 번호',
      '조회 결과',
      ...(!batch ? output.map(([, label]) => label) : []),
    ],
  ]
  for (const { line, values, before, status } of input) {
    const requests = [...(byRow.get(line)?.values() || [])]
    const calls = requests.map((r) => r.id)
    const items = group.items.filter((i) => calls.includes(i.request_id))
    const state = ['조건 제외', '보류'].includes(status)
      ? ''
      : !calls.length
        ? '미호출'
        : requests.some((r) => r.status !== 'succeeded')
          ? '호출 확인 필요'
          : batch
            ? '목록으로 조회 · 조회별 결과 참고'
            : !items.length
              ? '결과 없음'
              : items.length > 1
                ? items.length + '건 · 조회별 결과 참고'
                : '1건'
    rows.push([
      line,
      status || '조회',
      ...(original ? before : []),
      ...columns.map((c) => (calls.length ? asCell(values[c.key]) : '')),
      calls.join(', '),
      state,
      ...(!batch && items.length === 1 ? output.map(([k]) => asCell(items[0].row[k])) : []),
    ])
  }
  return rows
}
export function exportSheets(groups, node, inputs = {}, previews = {}) {
  const sheets = [{ name: '조회별 결과', rows: resultSheet(groups) }]
  for (const group of groups) {
    const link = node?.api_connections?.find((l) => l.id === group.id)
    if (!link) continue
    const tables = new Set(
      Object.values(link.inputs)
        .map((src) => src.table?.input)
        .filter(Boolean),
    )
    for (const id of tables) {
      const field = node.inputs?.find((f) => f.id === id)
      if (!field?.columns || !inputs[id]?.length) continue
      sheets.push({
        name: '원본 행별 결과 ' + sheets.length,
        rows: byLine(group, link, field, inputs[id], previews[id]),
      })
    }
  }
  return sheets
}
export function downloadResults(groups, node, inputs, previews, practice = false) {
  const sheets = exportSheets(groups, node, inputs, previews)
  download((practice ? '모의 시험' : '업무 조회') + ' 결과.xlsx', workbook(sheets))
}
