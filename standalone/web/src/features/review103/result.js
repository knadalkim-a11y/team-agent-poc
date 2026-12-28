// Presentation-only lookups. Nothing here starts a request, changes the route, or
// borrows an attempt from another execution.
import { stepsOut } from '../../domain/graph/routing.js'
import { readableValue, sensitive } from '../../domain/dataflow/wires.js'
import { makeKey } from '../../domain/connections/plan.js'

const allowed = (f) =>
  !f.secret && !f.sensitive && !f.writeOnly && !sensitive.test([f.path, f.key, f.label].join(' '))
export const usableFields = (call) =>
  call?.op?.can_use === false
    ? []
    : (call?.fields || []).filter(
        (f) => allowed(f) && (!call?.l?.outputs || call.l.outputs.includes(f.path || f.key)),
      )
export const columnId = (f) => f.path || f.key
export function chosenFields(call, source) {
  const fields = usableFields(call)
  if (source?.field) return fields.filter((f) => columnId(f) === source.field)
  return source?.columns?.length ? fields.filter((f) => source.columns.includes(columnId(f))) : fields
}
export function setColumns(source, call, keys) {
  const { field, columns, label, ...same } = source
  const fields = usableFields(call).filter((f) => keys.includes(columnId(f)))
  if (!fields.length || fields.length === usableFields(call).length) return same
  if (fields.length === 1) return { ...same, field: columnId(fields[0]), label: fields[0].label }
  return {
    ...same,
    columns: fields.map(columnId),
    label: fields[0].label + ' 외 ' + (fields.length - 1) + '개',
  }
}
export function asReview(step, call, auto = false) {
  if (!step || step.node?.local_result || !usableFields(call).length) return null
  return { job_id: step.key, connection_id: call.l.id, ...(auto ? { auto103: true } : {}) }
}
const usableCalls = (s) =>
  s?.node?.local_result ? [] : s?.calls?.filter((c) => usableFields(c).length) || []
const predecessors = new WeakMap()
export function incomingSources(p, key) {
  if (!p?.steps) return []
  if (!predecessors.has(p)) {
    const index = new Map()
    for (const s of p.steps)
      for (const edge of stepsOut(p, s.key)) {
        const dest = p.byId.get(edge.to)
        if (!dest || dest.index <= s.index) continue
        if (!index.has(edge.to)) index.set(edge.to, new Set())
        index.get(edge.to).add(s)
      }
    predecessors.set(p, index)
  }
  return [...(predecessors.get(p).get(key) || [])]
}
export function reviewInfo(p, key, from, automatic = false, assigned) {
  const task = p?.byId.get(key),
    source = !automatic && (assigned || task?.node?.review_source)
  if (!task || (!source && task.node.review_hidden)) return null
  if (source) {
    const step = p.byId.get(source.job_id)
    if (!step || step.index >= task.index || step.node.local_result) return null
    const call = usableCalls(step).find((c) => c.l.id === source.connection_id)
    return call ? { step, call, source } : null
  }
  if (task.calls.length) return null
  const owners = from !== undefined ? [p.byId.get(from)] : incomingSources(p, key)
  if (owners.length !== 1) return null
  const step = owners[0],
    calls = usableCalls(step)
  if (!step || !calls.length || step.index >= task.index) return null
  const call = calls.at(-1)
  return { step, call, source: asReview(step, call, true) }
}
export function rowText(row, f) {
  const v = row?.[columnId(f)]
  const val = readableValue(columnId(f) + ' ' + f.label, v)
  if (val !== '') return val
  if (Array.isArray(v)) return v.length + '건'
  if (v != null && typeof v === 'object') return '상세 결과'
  return '값 없음'
}
function fact(info, raw, why = '') {
  if (!info) return null
  const fields = chosenFields(info.call, info.source)
  let rows = raw || []
  if (!fields.length) why = '설정한 결과 항목이 없습니다. 연결을 확인하세요.'
  if (why) rows = []
  else if (!rows.length) why = '조회 결과가 0건입니다.'
  else if (!rows.some((r) => fields.some((f) => rowText(r, f) !== '값 없음')))
    why = '선택한 항목에 값이 없습니다.'
  return {
    ...info,
    fields,
    rows: why ? [] : rows,
    reason: why,
    api: makeKey(info.step.key, info.call.l.id),
  }
}
export function focusEvidence(info, match, received, caption) {
  if (
    !info ||
    info.reason ||
    match?.connection_id !== info.source.connection_id ||
    match.total !== info.rows.length ||
    !match.indices?.length ||
    match.indices.some((i) => !Number.isInteger(i) || i < 0 || i >= info.rows.length)
  )
    return info
  return { ...info, indices: match.indices, condition: caption, received: received ?? info.rows.length }
}
export const zeroReason = (received) =>
  received > 0 ? '조회 ' + received + '건 · 선별 후 0건입니다.' : '조회 결과가 0건입니다.'
function reason(via) {
  return via === 'fail'
    ? 'API 호출에 실패해 받은 값이 없습니다.'
    : via === 'empty'
      ? '조회 결과가 0건입니다.'
      : ''
}
export function fromRun(p, key, r, automatic = false, assigned) {
  if (!r || !p?.byId?.has(key)) return null
  const history = r.path?.receipts || []
  const idx = history.findIndex((e) => e.job_id === key)
  if (idx < 0 && r.path?.current !== key && !r.jobs[key]?.current_attempt) return null
  const before = history[(idx < 0 ? history.length : idx) - 1]
  const info = reviewInfo(p, key, before?.job_id, automatic, assigned)
  if (!info) return null
  const { source, step } = info
  const node = r.definition?.nodes?.[step.key]
  if (!node || node.local_result) return null
  const job = r.jobs?.[step.key],
    receiver = r.jobs?.[key]
  const own =
    receiver?.current_attempt &&
    r.attempts.find((a) => a.id === receiver.current_attempt && a.job_id === key)
  const pinned = own?.snapshot?.prerequisite_sources?.[step.key]
  const bound = assigned && own?.snapshot?.prerequisite_sources
  if (bound && !Object.hasOwn(bound, step.key))
    return fact(info, [], '이 확인 시점에 기록된 조회 결과가 없습니다.')
  const id = pinned ? pinned.attempt_id : job?.current_attempt
  const a = id && r.attempts?.find((x) => x.id === id && x.job_id === step.key)
  if (a?.evidence_access) return fact(info, [], '현재 계정으로 이 결과를 볼 수 없습니다.')
  const receipt = history.slice(0, idx < 0 ? history.length : idx).find((e) => e.job_id === step.key)
  const c = a?.result?.connections?.find((c) => c.id === source.connection_id)
  const bad =
    (receipt?.via === 'empty' &&
    (!node.route?.connection_id || node.route.connection_id === source.connection_id || !c?.items?.length)
      ? zeroReason(c?.received)
      : receipt?.via === 'fail'
        ? reason(receipt.via)
        : '') ||
    (c?.status === 'failed' || a?.status === 'failed' ? '호출에 실패해 받은 값이 없습니다.' : '')
  if (bad) return fact(info, [], bad)
  if (!receipt && !pinned?.attempt_id) {
    const other =
      !assigned && !automatic && before && before.job_id !== step.key ? fromRun(p, key, r, true) : null
    return {
      ...fact(
        info,
        [],
        r.unit84 && !r.unit84.keys?.includes(step.key)
          ? '이 작업만 실행하면 이전 조회가 포함되지 않습니다. 전체 실행에서 시험해 보세요.'
          : '이번 경로에서 이 API를 실행하지 않았습니다.',
      ),
      other: other?.rows.length ? other : null,
    }
  }
  if (!a || !c || (pinned?.status || job?.status) !== 'completed' || c.status !== 'succeeded')
    return fact(info, [], '확정된 조회 결과가 없습니다.')
  return focusEvidence(
    fact(
      info,
      (c.items || []).map((item) => item.row ?? item),
    ),
    !receipt?.attempt_id || receipt.attempt_id === id ? receipt?.matched_rows : null,
    c.received,
    receipt?.caption,
  )
}
export function fromTrial(p, item, trace, automatic = false, assigned) {
  if (!item?.wait) return null
  const index = trace.steps.findIndex((t) => t.key === item.key)
  if (index < 0) return null
  const prior = trace.steps.slice(0, index)
  const info = reviewInfo(p, item.key, prior.at(-1)?.key, automatic, assigned)
  if (!info) return null
  const prev = prior.find((t) => t.key === info.step.key)
  const ref = prev?.calls?.find((c) => c.evidence?.id === info.source.connection_id)
  const why =
    (prev?.edge?.kind === 'empty' &&
    (!info.step.node.route?.connection_id ||
      info.step.node.route.connection_id === info.source.connection_id ||
      !ref?.rows?.length)
      ? zeroReason(ref?.evidence?.received)
      : prev?.edge?.kind === 'fail'
        ? reason(prev.edge.kind)
        : '') ||
    (ref?.failed
      ? 'API 호출에 실패해 받은 값이 없습니다.'
      : !ref
        ? !prior.length
          ? '이 작업만 시험하면 앞 작업의 결과가 없습니다. 전체 절차로 시험해 보세요.'
          : '이번 시험에서는 이 API를 실행하지 않았습니다.'
        : '')
  const other = !assigned && !automatic && !prev && prior.length ? fromTrial(p, item, trace, true) : null
  return {
    ...focusEvidence(
      fact(info, ref?.rows, why),
      prev?.edge?.matched_rows,
      ref?.evidence?.received,
      prev?.edge?.text,
    ),
    other: other?.rows.length ? other : null,
  }
}
