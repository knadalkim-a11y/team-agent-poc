import { runLinked, operations } from './linked.mjs'
import { workResult } from './work.mjs'
import { uid, columns, project, types, validType, localDate } from './schema.mjs'
export const makeId = uid
export const defaults = {
  work: '업무 기능',
  linked: 'API 연결',
  manual: '새 작업',
  api: 'API 호출',
  filter: '조건 선별',
  summary: '결과 취합',
  transform: '값 계산',
  join: '결과 연결',
}
export const kinds = {
  manual: '직접 수행',
  api: 'API 호출',
  filter: '조건 선별',
  summary: '결과 취합',
  transform: '값 계산',
  join: '결과 연결',
}
export const modes = {
  once: '한 번 실행',
  each: '항목마다 반복',
  one: '한 건 선택',
  batch: '목록 일괄 전달',
}
export const groups = { run: '호출별 한 행', group: '같은 값으로 묶기', rows: '결과 행 그대로' }
export const funcs = {
  count: '건수',
  sum: '합계',
  avg: '평균',
  min: '최솟값',
  max: '최댓값',
  unique: '고유 값 수',
}
export const formulas = { sub: '빼기', add: '더하기', mul: '곱하기', div: '나누기', join: '문자 연결' }
export const signs = { sub: '−', add: '+', mul: '×', div: '÷', join: '연결' }
const field = (key, label, type = 'string') => ({ key, label, type })
const find = (fields, k) => fields?.find((f) => f.key === k)
export const showVal = (v) =>
  v === null || v === undefined || v === ''
    ? '—'
    : typeof v === 'boolean'
      ? v
        ? '예'
        : '아니요'
      : Array.isArray(v)
        ? v.join(', ')
        : String(v)
export function valueOf(text, type) {
  if (text === null || text === undefined || String(text).trim() === '') return null
  if (type === 'number') return Number(text)
  if (type === 'boolean')
    return text === 'true' || text === true ? true : text === 'false' || text === false ? false : null
  if (type === 'array') {
    try {
      const parsed = JSON.parse(text)
      return Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  return String(text)
}
const comparisons = { eq: '같음', neq: '다름' }
const blanks = { empty: '값 없음', exists: '값 있음' }
export const ops = (t) =>
  ({
    number: { gte: '이상', gt: '초과', lte: '이하', lt: '미만', ...comparisons },
    string: { ...comparisons, contains: '포함', starts: '시작', ends: '끝남' },
    boolean: comparisons,
    date: { gte: '이날부터', lte: '이날까지', recent: '최근 N일', ...comparisons },
  })[t] || comparisons
export const allOps = (t) => ({ ...ops(t), ...blanks })
export function rule(f, v = '', op) {
  return {
    id: uid(),
    field: f?.key || '',
    op: op || Object.keys(ops(f?.type))[0],
    value: String(v === '' && f?.type === 'boolean' ? 'true' : v),
    other: '',
  }
}
export const compare = (a, op, b) => {
  if (op === 'empty') return a == null || a === ''
  if (op === 'exists') return a != null && a !== ''
  if (a == null || b == null) return false
  switch (op) {
    case 'eq':
      return a === b
    case 'neq':
      return a !== b
    case 'gte':
      return a >= b
    case 'gt':
      return a > b
    case 'lte':
      return a <= b
    case 'lt':
      return a < b
    case 'contains':
      return String(a).toLowerCase().includes(String(b).toLowerCase())
    case 'starts':
      return String(a).startsWith(String(b))
    case 'ends':
      return String(a).endsWith(String(b))
    case 'recent': {
      const gap = (Date.parse(localDate) - Date.parse(String(a).slice(0, 10))) / 86400000
      return gap >= 0 && gap < Number(b)
    }
    default:
      return false
  }
}
export function describe(c, fields) {
  const f = find(fields, c.field),
    right = c.other ? find(fields, c.other)?.label : c.value
  const op = allOps(f?.type)[c.op] || ''
  return (
    (f?.label || '항목') +
    ' ' +
    (blanks[c.op]
      ? op
      : c.op === 'recent'
        ? '최근 ' + right + '일'
        : (right === '' ? '…' : showVal(valueOf(right, c.other ? 'string' : f?.type))) + ' ' + op)
  )
}
export const blank = (system = 'EMS') => ({
  system,
  id: uid(),
  name: '',
  desc: '',
  category: '운영',
  stages: [{ id: uid(), name: '첫 번째 단계', jobs: [createJob('manual')] }],
})
export const ref = (a) => (a ? a.id + '@' + a.version : '')
export function createJob(kind, source = '', name = '') {
  return {
    id: uid(),
    name: name || defaults[kind],
    kind,
    source,
    gate: '',
    when: 'some',
    instructions: '',
    criteria: '',
    ...{
      manual: {},
      api: { api: '', mode: source ? 'each' : 'once', args: {}, pick: '' },
      filter: { match: 'all', rules: [rule()], omit: [] },
      summary: { group: 'group', by: '', metrics: [], columns: [] },
      transform: { left: '', op: 'sub', right: '', constant: '', alias: '계산값' },
      join: { rightId: '', left: '', right: '', keep: true },
    }[kind],
  }
}
export function allJobs(d) {
  return d.stages.flatMap((stage, si) =>
    stage.jobs.map((job, ji) => ({ stage, si, ji, job, number: si + 1 + '.' + (ji + 1) })),
  )
}
export const sources = (entries, kind) =>
  kind === 'manual' ? [] : entries.filter((s) => s.job.kind !== 'manual')
export function wire(api, input, mode = 'once') {
  const args = {}
  for (const p of api?.inputs || []) {
    const candidates = (input?.fields || []).filter(
      (f) =>
        (mode === 'batch' ? p.type === 'array' : p.type === f.type) &&
        (f.key === p.match || f.label === p.label),
    )
    const target = candidates.length === 1 ? candidates[0] : candidates.find((f) => f.key === p.match)
    args[p.key] =
      target && mode !== 'once'
        ? { from: 'field', key: target.key }
        : { from: p.required || p.value !== '' ? 'fixed' : 'omit', value: p.value }
  }
  return args
}
export const metric = (func = 'count', key = '', label = '건수') => ({ id: uid(), func, key, label })
export function configure(job, input, api) {
  const source = input?.job.id || '',
    fields = input?.fields || [],
    f = fields[0]
  const r = { ...job, source }
  if (job.kind === 'api') {
    r.api = ref(api)
    r.mode =
      source && api?.inputs.length
        ? api?.inputs.some((p) => p.type === 'array')
          ? 'batch'
          : 'each'
        : 'once'
    r.pick = ''
    r.args = wire(api, input, r.mode)
  } else if (job.kind === 'filter') {
    const a = fields.find((x) => x.type === 'number') || f
    r.rules = [rule(a, '')]
    r.omit = []
  } else if (job.kind === 'summary') {
    r.group = input?.job.kind === 'api' && ['each', 'one'].includes(input?.job.mode) ? 'run' : 'group'
    r.by = f?.key || ''
    r.metrics = [metric()]
    r.columns = (r.group === 'run' ? input.input?.fields || [] : fields).slice(0, 5).map((v) => v.key)
  } else if (job.kind === 'transform') {
    const numeric = fields.filter((f) => f.type === 'number')
    r.left = (numeric[0] || f)?.key || ''
    r.right = numeric[1]?.key || ''
    r.constant = '0'
    r.op = numeric.length ? 'sub' : 'join'
  } else if (job.kind === 'join') r.left = f?.key || ''
  return r
}
function requireThat(ok, msg) {
  if (!ok) throw Error(msg)
}
export const base = () => ({
  fields: [],
  rows: [],
  calls: 0,
  requests: [],
  problem: '',
  matches: [],
  skipped: false,
})
export function sampleCall(api, values) {
  let path = api.path
  const q = [],
    body = {}
  for (const p of api.inputs)
    if (Object.hasOwn(values, p.key)) {
      const v = values[p.key]
      if (p.where === 'path') path = path.replaceAll('{' + p.key + '}', encodeURIComponent(v))
      else if (p.where === 'body') body[p.key] = v
      else
        for (const entry of Array.isArray(v) ? v : [v])
          q.push(encodeURIComponent(p.key) + '=' + encodeURIComponent(entry))
    }
  return (
    api.method +
    ' ' +
    path +
    (q.length ? '?' + q.join('&') : '') +
    (Object.keys(body).length ? '  ' + JSON.stringify(body) : '')
  )
}
export const requestRows = (api, rows, values) =>
  rows.filter((row) =>
    api.inputs.every((p) => {
      if (!p.match || !Object.hasOwn(values, p.key)) return true
      const v = values[p.key]
      return Array.isArray(v)
        ? v.includes(row.vals[p.match])
        : compare(row.vals[p.match], p.compare || 'eq', v)
    }),
  )
function invoke(j, api, input, fail, skip, bindings) {
  const list = project(api),
    own = columns(api)
  const each = ['each', 'one'].includes(j.mode)
  const parent = each
    ? input.fields.map((f) => ({ ...f, key: 'in:' + f.key, label: '입력 · ' + f.label }))
    : []
  const fields = [...own, ...parent]
  const targets =
    j.mode === 'once'
      ? [[]]
      : j.mode === 'one'
        ? input.rows.filter((r) => r.key === j.pick).map((x) => [x])
        : j.mode === 'each'
          ? input.rows.map((r) => [r])
          : input.rows.length
            ? [input.rows]
            : []
  if (!skip && j.mode === 'one' && input?.rows.length)
    requireThat(targets.length, '조회할 항목을 하나 선택하세요.')
  const mapped = api.inputs.filter((p) => j.args[p.key]?.from === 'field')
  if (j.mode !== 'once') requireThat(mapped.length, '이전 결과에서 가져올 API 입력을 연결하세요.')
  if (j.mode === 'batch')
    requireThat(
      mapped.some((p) => p.type === 'array'),
      '목록을 받는 API 입력에 필드를 연결하세요.',
    )
  for (const p of api.inputs) {
    const link = j.args[p.key]
    if (!link || link.from === 'omit') {
      requireThat(!p.required, p.label + ' 입력이 필요합니다.')
      continue
    }
    if (link.from === 'field') {
      const f = find(input?.fields, link.key)
      requireThat(
        f && ((j.mode === 'batch' && p.type === 'array') || (j.mode !== 'batch' && p.type === f.type)),
        p.label + ' 입력에 맞는 결과 항목을 선택하세요.',
      )
    } else {
      const provided =
        link.from === 'prompt' ? (bindings?.[j.id + '|' + p.key] ?? link.value) : link.value
      const v = valueOf(provided, p.type)
      requireThat(
        (v !== null && validType(v, p.type) && !(p.type === 'array' && !v.length)) ||
          (!p.required && String(provided ?? '').trim() === ''),
        p.label + '의 ' + (p.type === 'array' ? 'JSON 목록' : types[p.type]) + ' 값을 입력하세요.',
      )
    }
  }
  const rows = [],
    requests = []
  if (!skip)
    for (const set of targets) {
      const original = set[0]
      const values = {}
      for (const p of api.inputs) {
        const b = j.args[p.key]
        if (!b || b.from === 'omit') continue
        const val =
          b.from === 'field'
            ? j.mode === 'batch'
              ? set.map((r) => r.vals[b.key])
              : original?.vals[b.key]
            : valueOf(b.from === 'prompt' ? (bindings?.[j.id + '|' + p.key] ?? b.value) : b.value, p.type)
        if (b.from === 'field')
          requireThat(
            val != null && val !== '' && (!Array.isArray(val) || val.every((v) => v != null && v !== '')),
            p.label + ' 값이 없는 항목이 있습니다. 조건으로 제외하거나 입력을 다시 연결하세요.',
          )
        if (val != null) values[p.key] = val
      }
      const key = j.id + '|' + (each ? original.key : j.mode)
      const failed = fail.has(key)
      const url = sampleCall(api, values)
      const request = {
        key,
        index: requests.length + 1,
        values,
        url,
        failed,
        from: set,
        results: [],
        name: api.name,
        version: api.version,
      }
      requests.push(request)
      const data = failed ? [] : requestRows(api, list, values)
      requireThat(rows.length + data.length <= 3000, '결과가 3,000행을 넘습니다. 선별 조건을 좁히세요.')
      for (const item of data) {
        const vals = { ...item.vals }
        if (each) for (const f of input.fields) vals['in:' + f.key] = original.vals[f.key]
        const row = { key: key + '>' + item.key, vals, trail: item.trail, request: key, parents: set }
        request.results.push(row)
        rows.push(row)
      }
    }
  return { fields, rows, requests, api, calls: requests.length, skipped: !requests.length }
}
function filtered(j, input) {
  const fields = input.fields
  const predicates = j.rules.map((r) => {
    const f = find(fields, r.field)
    requireThat(f && allOps(f.type)[r.op], '선별할 항목과 조건을 지정하세요.')
    const rhs = r.other ? find(fields, r.other) : null
    const type = r.op === 'recent' ? 'number' : f.type
    const val = valueOf(r.value, type)
    requireThat(
      blanks[r.op] ||
        (r.other
          ? rhs?.type === f.type
          : val != null && validType(val, type) && (r.op !== 'recent' || val > 0)),
      '비교할 값의 형식과 범위를 확인하세요.',
    )
    return (row) => compare(row.vals[f.key], r.op, r.other ? row.vals[r.other] : val)
  })
  const matches = input.rows.filter((row) =>
    predicates[j.match === 'all' ? 'every' : 'some']((pred) => pred(row)),
  )
  return { fields, matches, rows: matches.filter((r) => !j.omit.includes(r.key)) }
}
function aggregate(list, m) {
  if (m.func === 'count') return list.length
  const vals = list.map((r) => r.vals[m.key]).filter((v) => v != null)
  if (m.func === 'unique') return new Set(vals).size
  if (!vals.length) return null
  if (m.func === 'max' || m.func === 'min')
    return vals.reduce((a, b) => (m.func === 'max' ? (a > b ? a : b) : a < b ? a : b))
  const sum = vals.reduce((a, b) => a + b, 0)
  return Math.round((sum / (m.func === 'avg' ? vals.length : 1)) * 10000) / 10000
}
function summarize(j, input) {
  const fields = input.fields
  if (j.group === 'rows') {
    const visible = j.columns.map((k) => find(fields, k))
    requireThat(visible.length && visible.every(Boolean), '표시할 열을 다시 선택하세요.')
    return { fields: visible, rows: input.rows.map((r) => ({ ...r, parents: [r] })) }
  }
  const by = find(fields, j.by),
    run = j.group === 'run'
  requireThat(run ? input.job.kind === 'api' : by, '취합 기준 항목을 선택하세요.')
  const labelFields = run
    ? ['each', 'one'].includes(input.job.mode)
      ? input.input?.fields || []
      : []
    : [by]
  const leading = run ? j.columns.map((k) => find(labelFields, k)).filter(Boolean) : [by]
  const out = leading.map((f) => ({ ...f, key: 'by:' + f.key }))
  if (run && !leading.length) out.push(field('request', '호출 번호', 'number'))
  const seen = new Set(out.map((f) => f.label))
  for (const m of j.metrics) {
    const f = find(fields, m.key)
    requireThat(
      m.func === 'count' || (f && (['unique', 'max', 'min'].includes(m.func) || f.type === 'number')),
      '집계 항목과 계산 방법을 확인하세요.',
    )
    requireThat(m.label.trim() && !seen.has(m.label.trim()), '겹치지 않는 결과 열 이름을 입력하세요.')
    seen.add(m.label.trim())
    out.push(field('metric:' + m.id, m.label, ['max', 'min'].includes(m.func) ? f.type : 'number'))
  }
  if (run) out.push(field('outcome', '호출 상태'))
  const groups = []
  if (run) {
    for (const req of input.requests)
      groups.push({ rows: req.results, source: req.from[0], key: req.key, req })
  } else {
    const map = new Map()
    for (const row of input.rows) {
      const v = row.vals[j.by]
      if (!map.has(v)) map.set(v, { rows: [], source: row, key: j.id + '|' + row.key })
      map.get(v).rows.push(row)
    }
    groups.push(...map.values())
  }
  return {
    fields: out,
    rows: groups.map(({ rows, source, key, req }) => {
      const vals = {}
      for (const f of leading) vals['by:' + f.key] = source?.vals[f.key]
      if (run && !leading.length) vals.request = req.index
      for (const m of j.metrics) vals['metric:' + m.id] = req?.failed ? null : aggregate(rows, m)
      if (run) vals.outcome = req.failed ? '실패' : rows.length ? '완료' : '결과 없음'
      return { key, vals, parents: rows, request: req?.key }
    }),
  }
}
function transform(j, input) {
  const a = find(input.fields, j.left),
    b = find(input.fields, j.right)
  requireThat(
    a && j.alias.trim() && !input.fields.some((f) => f.label === j.alias.trim()),
    '기준 항목과 새 열 이름을 확인하세요.',
  )
  const str = j.op === 'join',
    type = str ? 'string' : 'number'
  const constant = valueOf(j.constant, type)
  requireThat(
    (str || a.type === 'number') &&
      (j.right ? b && (str || b.type === 'number') : constant != null && validType(constant, type)),
    '계산할 두 항목 또는 고정값을 확인하세요.',
  )
  const key = 'calc:' + j.id
  return {
    fields: [...input.fields, field(key, j.alias, type)],
    rows: input.rows.map((row) => {
      const x = row.vals[a.key],
        y = b ? row.vals[b.key] : constant
      const value =
        x == null || y == null
          ? null
          : {
              sub: () => x - y,
              add: () => x + y,
              mul: () => x * y,
              div: () => (y === 0 ? null : x / y),
              join: () => String(x) + ' ' + String(y),
            }[j.op]()
      return {
        key: row.key,
        vals: { ...row.vals, [key]: typeof value === 'number' ? Number(value.toFixed(6)) : value },
        parents: [row],
      }
    }),
  }
}
function joined(j, input, other) {
  const left = find(input.fields, j.left),
    right = find(other?.fields, j.right)
  requireThat(
    other && other !== input && !other.problem && left && right && left.type === right.type,
    '연결할 다른 작업과 같은 자료형의 기준 열을 선택하세요.',
  )
  const fields = [
    ...input.fields,
    ...other.fields.map((f) => ({ ...f, key: 'other:' + f.key, label: '연결 · ' + f.label })),
  ]
  const rows = []
  for (const row of input.rows) {
    const match = other.rows.filter(
      (x) => x.vals[j.right] != null && x.vals[j.right] === row.vals[j.left],
    )
    if (j.keep && !match.length) match.push(null)
    requireThat(rows.length + match.length <= 3000, '연결 결과가 너무 많습니다. 연결 기준을 확인하세요.')
    for (const m of match) {
      const vals = { ...row.vals }
      for (const f of other.fields) vals['other:' + f.key] = m?.vals[f.key] ?? null
      rows.push({ key: row.key + '+' + (m?.key || '-'), vals, parents: m ? [row, m] : [row] })
    }
  }
  return { fields, rows, other }
}
export function compute(doc, catalog, fail = new Set(), bindings = {}) {
  const steps = [],
    ops = operations(catalog, doc.system)
  for (const entry of allJobs(doc)) {
    const j = entry.job,
      options = sources(steps, j.kind)
    const evidence =
      j.kind === 'manual'
        ? j.evidence == null
          ? steps.findLast((s) => s.job.kind !== 'manual')
          : steps.find((s) => s.job.id === j.evidence && s.job.kind !== 'manual')
        : null
    const input = j.kind === 'manual' ? evidence : options.find((s) => s.job.id === j.source)
    const gate = steps.find((s) => s.job.id === j.gate)
    const api = catalog.find((a) => ref(a) === j.api && a.system === doc.system)
    const out = { ...entry, ...base(), api, input, gate }
    try {
      requireThat(j.name.trim(), '작업 이름을 입력하세요.')
      requireThat(
        !j.gate || (gate && !gate.problem && gate.job.kind !== 'manual'),
        '분기 기준 작업을 확인하세요.',
      )
      requireThat(
        j.kind !== 'manual' || !j.evidence || !!evidence,
        '직접 수행할 때 참고할 결과를 다시 선택하세요.',
      )
      const skip = !!gate && (j.when === 'some' ? !gate.rows.length : !!gate.rows.length)
      if (
        j.kind !== 'manual' &&
        j.kind !== 'linked' &&
        !(j.kind === 'work' && !j.source) &&
        !(j.kind === 'api' && j.mode === 'once')
      ) {
        requireThat(input, '앞선 작업에서 사용할 결과를 선택하세요.')
        requireThat(!input.problem, input.number + ' 작업의 설정을 먼저 확인하세요.')
      }
      if (j.kind === 'linked') {
        Object.assign(
          out,
          runLinked({
            job: j,
            previous: steps,
            catalog: ops,
            fail,
            skip,
            bindings,
            sampleCall,
            requestRows,
          }),
        )
        out.input = steps.find((x) => j.deps?.includes(x.job.id))
      } else if (j.kind === 'work') {
        Object.assign(
          out,
          workResult({
            j,
            input,
            catalog,
            fail,
            skip,
            bindings,
            sampleCall,
            requestRows,
            filterRows: filtered,
            describe,
            compare,
            valueOf,
            system: doc.system,
          }),
        )
      } else if (j.kind === 'api') {
        requireThat(api, '등록된 API를 선택하세요.')
        Object.assign(out, invoke(j, api, input, fail, skip, bindings))
      } else if (j.kind === 'filter') Object.assign(out, filtered(j, input))
      else if (j.kind === 'summary') Object.assign(out, summarize(j, input))
      else if (j.kind === 'transform') Object.assign(out, transform(j, input))
      else if (j.kind === 'join')
        Object.assign(
          out,
          joined(
            j,
            input,
            options.find((x) => x.job.id === j.rightId),
          ),
        )
      if (skip) Object.assign(out, { skipped: true, rows: [], matches: [], reason: '분기 조건 불충족' })
    } catch (e) {
      out.problem = e.message
    }
    steps.push(out)
  }
  const issue = steps.find((s) => s.problem)
  const invalidStage = doc.stages.find((s) => !s.name.trim() || !s.jobs.length)
  const calls = steps.reduce((a, s) => a + s.calls, 0)
  const problem = !doc.name.trim()
    ? '절차 이름을 입력하세요.'
    : invalidStage
      ? '빈 단계에 작업을 추가하세요.'
      : !steps.length
        ? '작업을 추가하세요.'
        : issue
          ? issue.number + ' · ' + issue.problem
          : calls > 500
            ? '500회를 초과합니다. 시안에서 실행할 항목을 줄여 주세요.'
            : ''
  return {
    steps,
    issue,
    invalidStage,
    problem,
    calls,
    output: steps.findLast((s) => s.job.kind !== 'manual'),
    last: steps.at(-1),
  }
}
export function pasteStages(raw, current) {
  const stages = []
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    const cells = line.split('\t').map((x) => x.trim())
    const [group, title, instructions = '', criteria = ''] = cells.length === 1 ? ['', cells[0]] : cells
    if (!title) continue
    const name = group || stages.at(-1)?.name || current || '첫 번째 단계'
    if (stages.at(-1)?.name !== name) stages.push({ id: uid(), name, jobs: [] })
    stages.at(-1).jobs.push({ ...createJob('manual', '', title), instructions, criteria })
  }
  return stages
}
