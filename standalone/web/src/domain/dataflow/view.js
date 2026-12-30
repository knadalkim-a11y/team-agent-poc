// The inspector is a projection of the current graph. It never starts an execution.
import { issueLabel } from './wires.js'
import { transferRows } from './describe.js'
export function selectedJob(view, calls) {
  if (!view) return null
  return calls.find((c) => c.id === (view.id || view.focus))?.jobKey || view.job || null
}
export function callsInView(view, calls, display) {
  if (!view) return []
  const { link, id, job } = view
  if (link)
    return [calls.find((c) => c.id === link.origin), calls.find((c) => c.id === link.dest)].filter(
      Boolean,
    )
  if (id) return calls.filter((c) => c.id === id)
  if (job) return calls.filter((c) => c.jobKey === job)
  const done = calls.filter((c) => c.actual)
  return display && done.length ? done : calls
}
function matchingIds(target, rows, requests) {
  // Match both sides through row and request identifiers, including after a filter.
  // Values do not identify requests. Two requests may legitimately have equal inputs.
  const rowSet = new Set(rows),
    requestSet = new Set(requests)
  const rowIds = [],
    requestIds = new Set()
  for (const [row, ids] of target.sentTo) {
    if (rowSet.size && !rowSet.has(row)) continue
    for (const req of ids)
      if (!requestSet.size || requestSet.has(req)) {
        if (rowIds.at(-1) !== row) rowIds.push(row)
        requestIds.add(req)
      }
  }
  return { rowIds, requestIds }
}

export function connectionInView(source, field, recipient, arg, focus, rows = [], requests = []) {
  if (
    !source?.open ||
    !recipient?.open ||
    !field ||
    !arg ||
    arg.origin !== source.id ||
    arg.ref?.field !== field.key
  )
    return null
  const target = field.targets.find((t) => t.id === recipient.id && t.key === arg.key)
  if (!target) return null
  const { rowIds, requestIds } = matchingIds(target, rows, requests)
  if ((source.actual || recipient.actual) && !rowIds.length) return null
  return {
    id: focus,
    job: focus === source.id ? source.jobKey : recipient.jobKey,
    link: {
      origin: source.id,
      dest: recipient.id,
      field: field.key,
      input: arg.key,
      sourceName: field.label,
      destName: arg.label,
      rows: rowIds,
      requests: [...requestIds],
    },
  }
}
export function selectLink(calls, from, to, wire) {
  const src = calls.find((c) => c.jobKey === from && c.api === wire.sourceId)
  const dest = calls.find((c) => c.jobKey === to && c.api === wire.receiverId)
  if (!src || !dest) return null
  const field = src.outputs.find((f) => f.key === wire.field)
  const arg = dest.inputs.find((a) => a.key === wire.input)
  return connectionInView(src, field, dest, arg, dest.id)
}
const short = (v) => (String(v).length > 36 ? String(v).slice(0, 35) + '…' : v)
function outcomeSummary(a) {
  if (issueLabel(a?.status))
    return {
      label: issueLabel(a.status),
      value: a.status === 'failed' ? '응답 없음' : '결과 확인 필요',
      warn: true,
    }
  if (a?.status === 'skipped') return { label: '호출 생략', value: '전달값 없음', quiet: true }
  if (a && a.received > a.count)
    return { label: a.received + '건 중', value: a.count + '건 선별', quiet: a.count === 0 }
  if (a?.count === 0) return { label: '결과 없음', value: '0건', quiet: true }
}

function routeSummary(j, open, receipt) {
  const route = j.node?.route
  const rule = route?.rules?.[receipt?.rule - 1] || route?.rules?.[0]
  const ruleCall = rule && open.find((c) => c.api === route.connection_id)
  const condition = ruleCall?.outputs.find((f) => f.key === rule?.field)
  if (condition && ruleCall?.actual?.count === 1 && condition.value) {
    return {
      condition,
      one: { label: condition.label, value: short(condition.value), key: condition.key },
    }
  }

  return { condition }
}

function plannedSummary(open, fields, condition) {
  const from = open[0].inputs[0]?.label
  const first = condition?.label || fields[0].label
  return {
    label: from || '결과',
    value: first + (fields.length > 1 ? ' 외 ' + (fields.length - 1) + '개' : ''),
    planned: true,
    between: !!from,
  }
}

function repeatedSummary(call) {
  const a = call.actual
  // A short per-request breakdown is more helpful than repeating the total.
  if (a.requests.length <= 2) {
    const groups = transferRows(call)
    const keys = groups.map((g) => g.inputs.find((f) => f.origin && f.value)?.value)
    if (
      keys.every((v) => v && v.length <= 12 && v !== '숨김' && v !== '값 없음') &&
      new Set(keys).size === keys.length
    )
      return {
        label: '',
        value: groups.map((g, i) => keys[i] + ' ' + g.rows.length + '건').join(' · '),
      }
  }
  return { label: '요청 ' + a.requests.length + '회', value: '결과 ' + a.count + '건' }
}

function forwardedSummary(a, fields) {
  const send = fields.flatMap((f) => f.targets).filter((t) => t.sentTo.size)
  const forwarded = new Set(send.flatMap((t) => Array.from(t.sentTo.keys())))
  if (
    forwarded.size === a.count &&
    fields[0]?.value &&
    fields[0].targets.length &&
    !fields[0].value.includes('숨김')
  )
    return { label: fields[0].label, value: short(fields[0].value) }
  return forwarded.size && forwarded.size < a.count
    ? { label: '조회 ' + a.count + '건', value: forwarded.size + '건 전달' }
    : { label: '조회 결과', value: a.count + '건' }
}

function primarySummary(call, fields) {
  const primary =
    fields.find(
      (f) =>
        f.value &&
        !['숨김', '값 없음'].includes(f.value) &&
        !call.inputs.some((v) => v.label === f.label && v.value === f.value),
    ) || fields[0]
  return { label: primary.label, value: short(primary.value || '값 없음'), key: primary.key }
}

export function transferSummary(j, calls, display, receipt) {
  const open = calls.filter((c) => c.open)
  if (!open.length) return null
  const issued = open.filter((c) => c.actual)
  const call = (issued.length ? issued : open).at(-1)
  if (display && !issued.length)
    return { label: '', value: call.pending ? '아직 호출 전' : '이번 실행에서 호출 안 함', quiet: true }
  const a = call.actual,
    fields = call.outputs
  const outcome = outcomeSummary(a)
  if (outcome) return outcome
  if (!fields.length) return null
  const { condition, one } = routeSummary(j, open, receipt)
  if (one) return one
  if (!a) return plannedSummary(open, fields, condition)
  if (a.requests?.length > 1) return repeatedSummary(call)
  if (a.count > 1) return forwardedSummary(a, fields)
  return primarySummary(call, fields)
}
