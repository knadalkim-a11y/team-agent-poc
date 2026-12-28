import { listResult } from '../connections/preview.js'
import { match, typed } from '../connections/plan.js'
import { visibleInput } from '../fields.js'

const numeric = (t) => t === 'integer' || t === 'number'
const compatible = (a, b) => a === b || (numeric(a) && numeric(b))
const promptType = { text: 'string', single: 'string', number: 'number', boolean: 'boolean' }
const allowed = (a, b) =>
  ['string', 'number', 'integer', 'boolean'].includes(b?.type) &&
  compatible(a.type, b.type) &&
  visibleInput({ ...b, id: b.key || b.id })
export const sourceKey = (ref) =>
  ref ? JSON.stringify([ref.kind, ref.job_id, ref.connection_id, ref.field, ref.input]) : ''
const isMany = (call) =>
  listResult(call.op) ||
  Object.values(call.l.inputs || {}).some((v) => (v.result || v.table)?.mode === 'each')

// This function must stay independent of routing. Building an edge caption must
// never walk its own graph or evaluate a condition against an example.
export function candidates(p, k, route, lhs, origin = null) {
  const j = p.byId.get(k)
  if (!j || !lhs) return []
  const list = []
  const add = (ref, f, group, detail = '') => {
    if (!allowed(lhs, f)) return
    list.push({
      ref,
      key: sourceKey(ref),
      label: f.label || f.name,
      type: f.type,
      group,
      detail,
      field: f,
    })
  }
  const current = j.calls.find((c) => c.l.id === route?.connection_id)
  if (lhs.key)
    for (const f of current?.fields || []) {
      if (f.key !== lhs.key) add({ kind: 'row', field: f.key }, f, '같은 결과의 값')
    }
  for (const src of p.steps) {
    if (src.index > j.index) break
    if (origin && src.key !== origin) continue
    for (const f of src.node.inputs || []) {
      const arg = src.inputs.find((a) => a.src.input === f.id)
      if (
        !visibleInput(f) ||
        f.columns ||
        !promptType[f.type] ||
        (arg?.f && !visibleInput({ ...arg.f, id: f.id }))
      )
        continue
      add(
        { kind: 'input', job_id: src.key, input: f.id },
        {
          ...f,
          type: arg?.f?.type || promptType[f.type],
          label: f.name || f.label || arg?.label,
          example: f.example ?? arg?.f?.example,
        },
        '시작 입력',
        src.no + ' ' + src.title,
      )
    }
    if (src === j || src.node.local_result) continue
    for (const call of src.calls) {
      if (isMany(call)) continue
      for (const f of call.fields)
        add(
          { kind: 'previous', job_id: src.key, connection_id: call.l.id, field: f.key },
          f,
          '이전 작업의 결과',
          src.no + ' ' + src.title + (src.calls.length > 1 ? ' · ' + call.title : ''),
        )
    }
  }
  return list
}

export function identify(p, k, s, lhs, ref) {
  return ref && candidates(p, k, s, lhs, ref.job_id || k).find((c) => c.key === sourceKey(ref))
}
export function sourceLabel(p, k, s, lhs, ref) {
  const item = identify(p, k, s, lhs, ref)
  if (!item) return '비교 기준 다시 선택'
  return (
    (ref.kind === 'row' ? '' : ref.kind === 'input' ? '시작 입력 · ' : p.byId.get(ref.job_id).no + ' ') +
    item.label
  )
}

export function compare(value, r) {
  if (value == null || (typeof value === 'string' && !value.trim())) return false
  const a = typeof value === 'string' ? value.trim() : value
  const b = typeof r.value === 'string' ? r.value.trim() : r.value
  switch (r.op) {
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
      return String(a).includes(b)
    case 'notContains':
      return !String(a).includes(b)
    default:
      return false
  }
}

// One decision per edge. Store selected row positions, never copies of data.
// Missing dynamic inputs are not evidence for the fallback route.
export function evaluateRule(rows, rule, env = {}, lhs, operand) {
  const ref = rule.rhs
  const values = rule.field ? rows : [{ count: rows.length }]
  const indices = []
  let threshold = rule.value
  const label = operand?.label || '비교 기준'
  const ok = (v, t) =>
    t ? match(v, t) : ['string', 'number', 'boolean'].includes(typeof v) && match(v, typeof v)
  if (ref?.kind === 'input') {
    const raw = env.inputs?.[ref.input]
    threshold = operand && typeof raw === 'string' ? typed(raw, operand.type) : raw
  } else if (ref?.kind === 'previous') {
    const data = env.rows?.(ref) || []
    if (data.length !== 1)
      return {
        problem:
          label + ' 값이 ' + data.length + '건이에요. 이전 조회 결과가 한 건이어야 비교할 수 있어요.',
      }
    threshold = data[0]?.[ref.field]
  }
  for (const [idx, row] of values.entries()) {
    const a = rule.field ? row?.[rule.field] : rows.length
    const b = ref?.kind === 'row' ? row?.[ref.field] : threshold
    const at = rule.field && rows.length > 1 ? String(idx + 1) + '번째 행의 ' : ''
    if ((ref || lhs) && !ok(a, lhs?.type))
      return {
        problem: at + (lhs?.label || '분기 항목') + ' 값이 없거나 형식이 달라요. 해당 값을 확인하세요.',
      }
    if (ref) {
      if (!ok(b, operand?.type) || typeof a !== typeof b)
        return {
          problem:
            at +
            label +
            ' 값이 없거나 형식이 달라요. ' +
            (ref.kind === 'input' ? '시작 입력을 채워주세요.' : '앞선 조회 결과를 확인하세요.'),
        }
    }
    if (compare(a, { op: rule.op, value: b })) indices.push(idx)
  }
  return {
    matches: indices.length > 0 && (rule.match !== 'all' || indices.length === values.length),
    indices,
  }
}

export const comparisonJobs = (node) =>
  (node.route?.rules || []).flatMap((rule) => (rule.rhs?.job_id ? [rule.rhs.job_id] : []))
