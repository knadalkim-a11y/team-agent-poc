import { hasId, resultIds, matchedRows } from './lineage.js'
import { rowCountHint, issueLabel, sensitive } from './wires.js'

// Keep the shape of the request distinct from the values recorded by a particular call.
// A name alone never implies that two APIs passed data to one another.
export function formatFieldValue(name, value) {
  if (sensitive.test(name)) return '숨김'
  if (value === null || value === undefined || value === '') return '값 없음'
  if (Array.isArray(value))
    return value.length < 4
      ? value.map((v) => formatFieldValue(name, v)).join(', ') || '0건'
      : value.length + '개'
  if (value?.file99 && value.name) return value.name
  if (typeof value === 'object') return '항목 ' + Object.keys(value).length + '개'
  if (typeof value === 'boolean') return value ? '예' : '아니요'
  return String(value)
}
const identity = (job, id) => JSON.stringify([job, id])
const isPresent = (o, k) => Object.hasOwn(o || {}, k)
function privateField(f, key, label) {
  return !!(
    f?.secret ||
    f?.sensitive ||
    f?.writeOnly ||
    sensitive.test([key, label, f?.label, f?.wire_name].join(' '))
  )
}

// Workflow records contain selected columns, never a replayable HTTP exchange.
// Copy the same allowlisted values as the table, not the evidence or file handles.
function savedValue(v) {
  if (Array.isArray(v)) return v.map(savedValue)
  if (v && typeof v === 'object') return v.file99 && typeof v.name === 'string' ? v.name : '숨김'
  return v
}
export function recordedValue(field, value) {
  const hidden = field.hidden || privateField(field, field.key, field.label)
  const json = hidden ? '숨김' : savedValue(value)
  return { json, value: formatFieldValue('', json) }
}
export function recordedObject(row) {
  return Object.fromEntries(row.filter((f) => f.json !== undefined).map((f) => [f.key, f.json]))
}
export function tableRow(fields, row) {
  return fields.map((f) => {
    const field = { ...f, key: f.path }
    return { ...field, ...recordedValue(field, row[f.path]) }
  })
}
export function copyTable(fields, rows) {
  if (!fields.length || !rows.length) return null
  // Only serialize projected columns on demand, even for a large response.
  return {
    label: '표 JSON',
    value: () =>
      JSON.stringify(
        rows.map((row) => recordedObject(tableRow(fields, row))),
        null,
        2,
      ),
  }
}

function awaitingCall(display, key) {
  // An open run can still reach this API. A skipped path or a finished
  // job with no evidence is different from a job awaiting its first call.
  const run = display?.run
  const job = run?.jobs?.[key]
  return !!(
    display?.whole &&
    run?.status === 'open' &&
    run.path?.current &&
    !run.path.skipped?.includes(key) &&
    (run.path.current === key || job?.status === 'pending') &&
    (!job?.current_attempt || job.status === 'api_pending')
  )
}

function inputDescription(a, actual) {
  const key = a.name
  const label = actual?.input_labels?.[key] || a.label || key
  const hidden = privateField(a.f, key, label) || sensitive.test(a.src.result?.field || '')
  const isConstant = isPresent(a.src, 'constant')
  const requests = actual?.requests || []
  const values = requests.filter((q) => isPresent(q.values, key)).map((q) => q.values[key])
  const many = [...new Set(values.map((v) => formatFieldValue(key + ' ' + label, v)))]
  const value = actual
    ? many.length <= 3
      ? many.join(', ')
      : many.length + '개'
    : isConstant
      ? formatFieldValue(key + ' ' + label, a.src.constant)
      : ''
  return {
    key,
    label,
    hidden,
    value: hidden && value ? '숨김' : value,
    required: a.f?.required,
    ref: a.src.result,
    field99: a.src.input,
    raw99: a.src,
    attachment99: a.f?.in === 'file',
    hint: isConstant
      ? '고정값'
      : a.src.shared
        ? '처음 입력'
        : a.src.table
          ? '파일에서'
          : a.f?.in === 'file'
            ? '파일 첨부'
            : a.f?.enum?.length
              ? '목록 선택'
              : '직접 입력',
    missing: actual && !values.length,
  }
}

function outputDescription(field, c, actual) {
  const key = field.path
  const label = actual?.field_labels?.[key] || field.label || key
  const rows = actual?.items || []
  let value = ''
  // Cards show a single value, or at most three short values of the first
  // column. Keep the full rows for the inspector without formatting them here.
  if (rows.length === 1) value = formatFieldValue(key + ' ' + label, rows[0].row?.[key])
  else if (rows.length > 1 && rows.length < 4 && field === c.fields[0]) {
    const compact = rows.map((it) => formatFieldValue(key + ' ' + label, it.row?.[key])).join(', ')
    if (compact.length < 26) value = compact
  }
  const hidden = privateField(field, key, label)
  return {
    key,
    label,
    hidden,
    value: hidden && value ? '숨김' : value,
    file99: field.file99,
    targets: [],
  }
}

function callLabel({ open, running, actual, pending, display }) {
  if (running) return '조회 중'
  if (!open) return '권한 필요'
  const issue = issueLabel(actual?.status)
  if (issue) return issue
  if (actual?.status === 'skipped') return '호출 생략'
  if (actual) return actual.count + '건'
  if (pending) return '호출 전'
  return display ? '미실행' : ''
}

function describeCall(j, c, { byKey, restricted, display, motion }) {
  const k = identity(j.key, c.l.id)
  const found = byKey.get(k)
  const open =
    !restricted.has(j.key) && !!c.op && !c.op.restricted && c.op.can_use !== false && !c.l.restricted
  const actual =
    open && found && found.version === c.l.version && found.operation_id === c.l.operation_id
      ? found
      : null
  const pending = !!open && !found && awaitingCall(display, j.key)
  const running = motion?.call?.key === j.key && motion.call.id === c.l.id
  const args = j.inputs.filter((a) => a.link.id === c.l.id)
  const inputs = open ? args.map((arg) => inputDescription(arg, actual)) : []
  const outputs = open ? c.fields.map((field) => outputDescription(field, c, actual)) : []
  const status = callLabel({ open, running, actual, pending, display })
  return {
    id: k,
    jobKey: j.key,
    no: j.no,
    title: c.title,
    api: c.l.id,
    method: open ? c.op.method : '',
    inputs,
    outputs,
    open,
    actual,
    status,
    running,
    pending,
  }
}

function lineage(source, ref, input, dest, separate) {
  const fromRows = resultIds(source.actual, ref.field)
  // The provenance printed in the panel is attached to this request, field and row.
  // Equal strings (or matching row numbers on two unrelated calls) are not evidence.
  const sentTo = new Map()
  for (const q of separate ? [] : dest.actual?.requests || []) {
    for (const id of matchedRows(q, input.key, fromRows)) {
      if (!sentTo.has(id)) sentTo.set(id, [])
      sentTo.get(id).push(q.id)
    }
  }
  return { fromRows, sentTo }
}

function attachSource(dest, input, { index, display, inScope }) {
  const ref = input.ref
  if (!ref) return
  const source = index.get(identity(ref.job_id, ref.connection_id))
  const field = source?.outputs.find((f) => f.key === ref.field)
  if (field?.hidden) {
    input.hidden = true
    if (input.value) input.value = '숨김'
  }
  const separate = display?.unit?.kind === 'api' || (inScope && !inScope.has(ref.job_id))
  const unverified = separate ? '직접 입력' : '출처 미확인'
  if (!field) {
    input.hint = dest.actual ? unverified : '이전 결과'
    return
  }
  const { fromRows, sentTo } = lineage(source, ref, input, dest, separate)
  const sent = !!sentTo.size
  if (dest.actual && !sent) {
    input.hint = dest.actual.requests?.length ? unverified : '전달 안 됨'
    return
  }
  if (display && !dest.actual) {
    input.hint = dest.pending ? '호출 전' : '미실행'
    return
  }
  input.origin = source.id
  input.from = field.label
  input.hint = source.title + ' · ' + field.label
  input.mode = rowCountHint(ref, field.label)
  input.sent = sent
  input.validRows = fromRows
  if (sent || !display)
    field.targets.push({ id: dest.id, name: dest.title, label: input.label, key: input.key, sentTo })
}

export function describeTransfer(plan, logs, display, motion) {
  const byKey = new Map(logs.map((x) => [identity(x.key, x.id), x]))
  const restricted = new Set(
    (display?.run?.attempts || [])
      .filter((a) => a.evidence_access && display.run.jobs?.[a.job_id]?.current_attempt === a.id)
      .map((a) => a.job_id),
  )
  const context = { byKey, restricted, display, motion }
  const steps = plan.steps.flatMap((j) => j.calls.map((c) => describeCall(j, c, context)))
  const index = new Map(steps.map((step) => [step.id, step]))
  const inScope = display?.unit?.keys && new Set(display.unit.keys)
  const graph = { index, display, inScope }
  for (const dest of steps) for (const input of dest.inputs) attachSource(dest, input, graph)
  // A conditional branch can visit jobs in a different order than the definition.
  const rank = new Map(logs.map((x, i) => [identity(x.key, x.id), i]))
  return display
    ? steps.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity))
    : steps
}

export function previewTransfer(call, output) {
  const actual = call.actual
  if (!call.open) return { label: '조회 권한 필요' }
  if (actual?.status === 'skipped') return { label: output ? '호출 생략' : '전달값 없음' }
  if (output && issueLabel(actual?.status)) return { label: issueLabel(actual.status) }
  if (output && actual?.count === 0) return { label: actual.received > 0 ? '선별 후 0건' : '결과 없음' }
  const list = (output ? call.outputs : call.inputs).filter((f) => !f.missing)
  if (!list.length) return { label: output ? '반환 항목 없음' : actual ? '보낸 값 없음' : '입력 없음' }
  const many = output && actual?.count > 1
  const front = list.slice(0, 3)
  return { fields: front, extra: list.length - front.length, amount: many ? actual.count : 0 }
}

export function transferRows(call) {
  const reqs = call.actual?.requests || []
  const groups = reqs.map((req) => ({
    key: req.id,
    rows: [],
    status: req.status,
    http: req.http_status,
    received: req.received,
    inputs: call.inputs
      .filter((f) => isPresent(req.values, f.key))
      .map((f) => {
        const rows = matchedRows(req, f.key, f.validRows)
        return {
          ...f,
          origin: rows.length ? f.origin : undefined,
          hint: f.origin && !rows.length ? '출처 미확인' : f.hint,
          request: req.id,
          rows,
          ...recordedValue(f, req.values[f.key]),
        }
      }),
  }))
  const byRequest = new Map(groups.filter((g) => hasId(g.key)).map((g) => [g.key, g]))
  const separate = { key: 'unpaired', rows: [], inputs: [], unknown: true }
  for (const item of call.actual?.items || []) {
    const group = byRequest.get(item.request_id) || separate
    group.rows.push(
      call.outputs.map((f) => ({
        ...f,
        row: item.id,
        ...recordedValue(f, isPresent(item.row, f.key) ? item.row[f.key] : undefined),
        targets: f.targets
          .filter((t) => t.sentTo.has(item.id))
          .map((t) => ({ ...t, requests: t.sentTo.get(item.id) })),
      })),
    )
  }
  if (separate.rows.length) groups.push(separate)
  return groups
}
