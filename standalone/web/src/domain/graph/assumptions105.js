import { rowsFromExample } from '../connections/preview.js'
import { match, typed, screened } from '../connections/plan.js'
import { fieldSample } from './requestPlan.js'
import { identify } from './operands105.js'

export function storedExample105(c) {
  const op = c?.op
  if (!op || op.example == null) return { rows: [] }
  try {
    return { rows: rowsFromExample({ ...op, fields: c.fields || op.fields }, { keepMissing: true }) }
  } catch {
    return {
      rows: [],
      issue: op.http101
        ? '등록한 응답의 목록 경로를 읽을 수 없어요. API에서 응답 항목을 다시 확인하세요.'
        : '',
    }
  }
}
export function sampleRows105(c) {
  return storedExample105(c).rows
}
// A starting value is set once at its source, even if multiple later
// branches use it. Comparing with a prior list is intentionally unavailable.
export function inputCriteria(p, j) {
  const choices = new Map()
  for (const task of p.steps) {
    const route = task.node.route
    const api = task.calls.find((c) => c.l.id === route?.connection_id)
    for (const r of route?.rules || []) {
      if (r.rhs?.kind !== 'input' || r.rhs.job_id !== j.key) continue
      const lhs = r.field ? api?.fields.find((f) => f.key === r.field) : { key: '', type: 'integer' }
      const x = identify(p, task.key, route, lhs, r.rhs)
      if (!x || choices.has(x.ref.input)) continue
      const field = x.field
      const raw = field.example
      const sample = raw == null || raw === '' ? fieldSample(field) : typed(raw, field.type)
      choices.set(x.ref.input, { ...field, sample, label: x.label })
    }
  }
  return [...choices.values()]
}
export function usedAsLimit(p, j, c, key) {
  return p.steps.some((step) =>
    step.node.route?.rules?.some(
      (r) =>
        r.rhs?.kind === 'previous' &&
        r.rhs.job_id === j.key &&
        r.rhs.connection_id === c?.l.id &&
        r.rhs.field === key,
    ),
  )
}
export function previewInputs(p, j, value, env) {
  const inputs = {}
  for (const f of inputCriteria(p, j)) {
    const v = typed(value?.inputs?.[f.id] ?? f.sample, f.type)
    if (!match(v, f.type)) return { problem: f.label + ' 시작 입력을 확인하세요.' }
    inputs[f.id] = v
    env.inputs[f.id] = v
  }
  return { inputs }
}
export function previewRows({ call, examples, fields, samples, issue }, value, result) {
  if (!call || result !== 'ok') return { whole: [], selected: [], count: 0, row: {} }
  if (issue) return { problem: issue }
  const size = examples.length || (call.op?.http101 && call.op?.example != null ? 0 : 1)
  const count = Number(value?.fields?.[''] ?? samples[''] ?? size)
  if (!Number.isSafeInteger(count) || count < 0 || count > 1000)
    return { problem: '가정할 결과 건수는 0부터 1,000까지 입력하세요.' }
  const whole = []
  for (let i = 0; i < count; i++) {
    const base = examples[i] || examples[0] || {}
    const row = Object.fromEntries(
      call.fields.map((f) => [f.key, Object.hasOwn(base, f.key) ? base[f.key] : fieldSample(f)]),
    )
    for (const f of fields) {
      if (!f.key) continue
      const v = typed(
        value?.rows105?.[i]?.[f.key] ??
          (i === 0 ? value?.fields?.[f.key] : undefined) ??
          (Object.hasOwn(base, f.key) ? base[f.key] : samples[f.key]),
        f.type,
      )
      if (!match(v, f.type))
        return {
          missingRow105: i,
          missingKey105: f.key,
          problem: (count > 1 ? i + 1 + '번째 행의 ' : '') + f.label + ' 가정값을 확인하세요.',
        }
      row[f.key] = v
    }
    whole.push(row)
  }
  const selected = whole.filter((row) => screened(call.l, row))
  return { whole, selected, count: selected.length, row: whole[0] || {} }
}

// Only the in-memory trial receives assumptions. This does not carry checks,
// notes, approvals, prior requests, or server state.
export function handoff105(trace) {
  return Object.fromEntries(
    trace.order.map((k) => {
      const x = trace.jobs[k]
      return [
        k,
        {
          call: x.callId105,
          inputs: x.values105,
          state: x.response105,
          rows: x.whole,
          edge: x.edge?.id,
          to: x.edge?.to,
          text: x.edge?.text,
          matched: x.edge?.matched_rows?.indices,
        },
      ]
    }),
  )
}
export function applyPreview105(p, forms, payload) {
  if (!payload) return forms
  for (const [key, data] of Object.entries(payload)) {
    const form = forms[key]
    if (!form) continue
    for (const [id, v] of Object.entries(data.inputs || {})) {
      if (Object.hasOwn(form.values, id)) form.values[id] = v
    }
    const id = data.call
    if (!id || !form.calls[id] || !data.state) continue
    const old = form.calls[id]
    const rows = data.rows?.length ? data.rows.map((row) => ({ ...row })) : old.rows
    form.calls[id] = { source: 'custom', state: data.state, rows, fromPreview105: true }
  }
  return forms
}

// Compare only evaluated API decisions. The person still makes the actual
// choice in a manual step. A pending or unvisited decision is not a mismatch.
export function previewConflict105(p, trace, payload) {
  if (!payload) return null
  for (const item of trace.steps) {
    const requested = payload[item.key]
    const actual = item.edge
    if (!requested?.call || !requested.edge || !actual || p.byId.get(item.key)?.node.route?.judge)
      continue
    if (actual.id !== requested.edge || actual.to !== requested.to)
      return {
        key: item.key,
        name: p.byId.get(item.key)?.title,
        expected: requested.text,
        current: actual.text,
        message: '미리보기와 시험의 경로가 달라요.',
      }
    if (JSON.stringify(actual.matched_rows?.indices) !== JSON.stringify(requested.matched))
      return {
        key: item.key,
        name: p.byId.get(item.key)?.title,
        message: '같은 조건이지만 일치하는 행이 미리보기와 달라요.',
      }
  }
  return null
}
