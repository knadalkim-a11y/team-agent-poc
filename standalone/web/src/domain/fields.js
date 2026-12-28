import { hasResult, reviewSources, evidenceRows, sourceReceipt } from './reviewRefs.js'
import { sensitive } from './dataflow/wires.js'

// Deliberately display references only. They never participate in scheduling, API requests,
// or a decision. Evaluate them against the current run or a saved attempt, never a prior run.
export const optionalSource = (source) => source?.whenMissing === 'skip' || source?.whenMissing === 'note'
export function displayRows(rows, source) {
  if (Array.isArray(source?.columns) && source.columns.length)
    return (rows || [])
      .filter((r) => source.columns.some((k) => r?.[k] != null && r[k] !== ''))
      .map((r) => Object.fromEntries(source.columns.map((k) => [k, r[k]])))
  if (!source?.field) return rows || []
  return (rows || [])
    .filter(
      (row) =>
        row != null &&
        Object.hasOwn(row, source.field) &&
        row[source.field] !== null &&
        row[source.field] !== undefined &&
        row[source.field] !== '',
    )
    .map((row) => ({ [source.field]: row[source.field] }))
}
// With a historical snapshot, never fall back to the latest attempt.
function sourceAttempt(run, source, item) {
  const job = run.jobs[source.job_id]
  const saved = item?.snapshot?.prerequisite_sources?.[source.job_id]
  const id = saved?.attempt_id || (!item && job?.current_attempt)
  const attempt = id && run.attempts.find((a) => a.id === id && a.job_id === source.job_id)
  return { id, attempt, status: saved?.status || job?.status }
}

export function readSourceRows(run, source, item) {
  if (!run || !source) return {}
  const { id, attempt, status } = sourceAttempt(run, source, item)
  if (attempt?.evidence_access) return { restricted: true }
  if (status !== 'completed') return {}
  const result = attempt?.result?.connections?.find(
    (c) => c.id === source.connection_id && c.status !== 'failed',
  )
  if (!result) return {}
  const rows = displayRows(
    result.items.map((i) => i.row ?? i),
    source,
  )
  return { result, rows, id }
}
export const needsFallback = (run, node) =>
  reviewSources(node).some((ref) => {
    if (ref.whenMissing !== 'note') return false
    const data = readSourceRows(run, ref)
    if (!data.result || (data.result.status && data.result.status !== 'succeeded')) return true
    const receipt = sourceReceipt(run.path?.receipts, ref.job_id, data.id)
    const rows = evidenceRows(
      data.result.items.map((x) => x.row ?? x),
      ref,
      receipt?.matched_rows,
    )
    // Pre-graph records display any available single field. Live graph
    // reviews require the same selected cells as the server and the trial.
    if (!run.path && !Array.isArray(ref.columns) && !node.confirmation_items?.some((item) => item.basis))
      return !displayRows(rows, ref).length
    return !hasResult(rows, ref)
  })
export const gapText = (source) =>
  source?.whenMissing === 'note'
    ? '이 경로에는 전달된 값이 없습니다. 확인한 내용을 메모로 남기세요.'
    : source?.whenMissing === 'skip'
      ? '이 경로에는 전달된 값이 없어 생략합니다.'
      : '이번 수행 범위에 앞 작업의 결과가 없습니다.'
export const shortValue = (value) => {
  if (typeof value === 'boolean') return value ? '예' : '아니요'
  if (Array.isArray(value)) return value.length + '건'
  if (typeof value === 'object' && value) return value.name || '상세 값'
  return String(value ?? '')
}
export function visibleInput(field) {
  return !!(
    field?.id &&
    !field.secret &&
    !field.sensitive &&
    !field.writeOnly &&
    !['password', 'secret', 'files', 'file', 'object', 'array', 'list'].includes(field.type) &&
    !sensitive.test([field.id, field.name, field.label].join(' '))
  )
}
export function runTarget(run, fields = [], values = {}) {
  const choose = (list, vals) => {
    const all = list.filter(
      (f) =>
        visibleInput(f) && vals?.[f.id] !== undefined && vals[f.id] !== null && String(vals[f.id]).trim(),
    )
    const one = all.find((f) => /(?:ID|번호|코드|대상)$/i.test(f.label || f.name || '')) || all[0]
    if (!one) return null
    return { name: one.label || one.name || one.id, value: shortValue(vals[one.id]) }
  }
  // A linked input is shown in the context of the first job that collected it.
  const nodes = run?.definition?.nodes
  const context = nodes?.[run?.path?.current]?.context_input
  const assigned = nodes?.[context?.job_id]?.inputs?.find((f) => f.id === context?.input)
  if (assigned && visibleInput(assigned)) return choose([assigned], { ...values, ...run?.inputs })
  const labels = Object.values(run?.definition?.nodes || {}).flatMap((n) => n.inputs || [])
  return choose(fields, { ...values, ...run?.inputs }) || choose(labels, run?.inputs)
}
