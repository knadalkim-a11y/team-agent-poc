import {
  storedExample105,
  sampleRows105,
  usedAsLimit,
  previewRows,
  previewInputs,
  inputCriteria,
} from './assumptions105.js'
import { screened } from '../connections/plan.js'
import { reviewSources } from '../reviewRefs.js'
// Preview paths against user assumptions only. This does not issue a request or
// change a run. The branch evaluator is shared with draft trials and the mock host.
import { decide, stepsOut, selectedCall, predicates, validatePolicy } from './routing.js'
import { jobTitle, pathIssues, receivesResult100 } from './editor.js'

export const numberType = (f) => ['integer', 'number'].includes(f?.type)
export const typed = (f, v) =>
  numberType(f)
    ? String(v).trim() === ''
      ? ''
      : Number(v)
    : f?.type === 'boolean'
      ? v === 'true' || v === true
      : String(v ?? '')
function sampleFor(rule, f) {
  const x = rule?.value
  if (!rule || rule.rhs) return f?.type === 'boolean' ? true : numberType(f) ? 1 : '시험값'
  if (rule.op === 'lt') return Number(x) - 1
  if (rule.op === 'gt') return Number(x) + 1
  if (['neq', 'notContains'].includes(rule.op))
    return numberType(f) ? Number(x) + 1 : f?.type === 'boolean' ? !x : '다른 값'
  return x
}
export function circumstances(p, j) {
  const route = j.node.route || {}
  const rules = route.judge ? [] : route.rules || []
  const call = selectedCall(p, j.key)
  const { rows: examples, issue } = call?.op?.http101 ? storedExample105(call) : { rows: [] }
  const fields = call
    ? predicates(p, j.key).filter(
        (f) =>
          rules.some((r) => r.field === f.key || (r.rhs?.kind === 'row' && r.rhs.field === f.key)) ||
          usedAsLimit(p, j, call, f.key) ||
          call.l.filters?.some((x) => x.field === f.key || x.other === f.key),
      )
    : []
  const samples = Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.key && examples.length
        ? (examples[0]?.[f.key] ?? '')
        : ((f.key ? undefined : examples.length || undefined) ??
          sampleFor(
            rules.find((r) => r.field === f.key),
            f,
          )),
    ]),
  )
  return { route, rules, fields, samples, call, examples, issue, inputs: inputCriteria(p, j) }
}
function evaluate(p, j, value, env, settings = circumstances(p, j)) {
  const { call, route } = settings
  const input = previewInputs(settings.inputs, value, env)
  if (input.problem) return input
  const result = value?.outcome || 'ok'
  const rows = previewRows(settings, value, result)
  if (rows.problem) return rows
  const { whole, row, count, selected } = rows
  const state = !j.calls.length ? 'ok' : result === 'ok' && !count ? 'empty' : result
  const review = route.judge && (state === 'ok' || (state === 'empty' && route.emptyMode !== 'jump'))
  const choice = value?.judge || 'completed'
  const seed = {
    result: state,
    review,
    row,
    choice,
    count,
    whole,
    values105: input.inputs,
    callId105: call?.l.id,
    response105: result === 'ok' && !whole.length ? 'empty' : result,
  }
  if (review && choice === 'wait') return { ...seed, wait: true }
  const edge = decide(p, j.key, review ? choice : state, selected, env)
  return { ...seed, edge, problem: edge?.problem }
}
// Use the same input and row resolution for full previews and for each
// candidate prefix explored by the task panel.
function comparisonContext(p, previous, inputs = Object.create(null)) {
  return {
    inputs,
    rows: (ref) => {
      const src = previous(ref.job_id)
      const c = p.byId.get(ref.job_id)?.calls.find((c) => c.l.id === ref.connection_id)
      if (!c || src?.result !== 'ok') return []
      return (ref.connection_id === src.callId105 ? src.whole : sampleRows105(c)).filter((row) =>
        screened(c.l, row),
      )
    },
  }
}
export function simulatePath(p, values = {}) {
  const jobs = Object.create(null),
    order = [],
    supply = new Set(),
    emptyCalls = new Map(),
    asked = new Set(),
    trace = {
      jobs,
      order,
      results: [],
      inputs: [],
      block: '',
      wait: '',
      reason: '',
      terminal: '',
      success: false,
    }
  const env = comparisonContext(p, (id) => jobs[id])
  let key = p.steps[0]?.key
  while (key && p.byId.has(key) && !jobs[key]) {
    const j = p.byId.get(key)
    const selected = selectedCall(p, key)?.l.id
    // One job can mix independent calls and iterations. Only calls that
    // consume a confirmed empty collection (or their dependents) are skipped.
    const skipped = new Set()
    const skipsRows = (ref) =>
      ref?.mode === 'each' &&
      !ref.fallback98 &&
      (ref.job_id === key
        ? skipped.has(ref.connection_id)
        : emptyCalls.get(ref.job_id)?.has(ref.connection_id) &&
          receivesResult100(p, { data: supply, done: emptyCalls }, ref))
    for (const a of j.inputs) if (skipsRows(a.src.result)) skipped.add(a.link.id)
    const bypass = skipped.has(selected)
    const r = evaluate(p, j, bypass ? { ...values[key], outcome: 'empty' } : values[key], env)
    order.push(key)
    const s = (jobs[key] = {
      ...r,
      skipped: bypass,
      no: j.no,
      title: j.title,
      label: order.length + '번째',
      to: '',
      inputs: [],
    })
    const missing = (text) => {
      trace.block = key
      trace.reason = text
      s.problem = text
      s.label = '입력 필요'
      return trace
    }
    const issue = validatePolicy(p, key)
    if (issue) return missing(issue)
    if (r.problem) return missing(r.problem)
    for (const v of j.node.inputs || []) if (v.required) asked.add(v.id)
    for (const a of j.inputs) {
      const ref = a.src.result,
        src = ref && p.byId.get(ref.job_id)
      let text = ''
      if (skipsRows(ref)) {
        s.inputs.push((src?.no || '') + ' 결과 0건 → ' + a.label + ' · API 호출 생략')
        continue
      }
      if (ref && ref.job_id !== key) {
        if (supply.has(ref.job_id) && !emptyCalls.get(ref.job_id)?.has(ref.connection_id))
          text =
            (src?.no || '') +
            ' ' +
            (src?.calls.find((c) => c.l.id === ref.connection_id)?.fields.find((f) => f.key === ref.field)
              ?.label || ref.field)
        else if (ref.fallback98 && asked.has(ref.fallback98.input))
          text = '처음 입력한 ' + ref.fallback98.label + ' 사용'
        else
          return missing((src?.title || '이전 작업') + ' 결과에서 ' + a.label + ' 값을 받을 수 없어요.')
      } else if (a.src.shared && !asked.has(a.src.input))
        return missing(a.label + ' 최초 입력이 없는 경로예요.')
      else if (a.src.shared) text = '처음 입력한 ' + (a.src.shared.label || a.label)
      if (text) s.inputs.push(text + ' → ' + a.label)
    }
    for (const check of reviewSources(j.node)) {
      const sourceStep = p.byId.get(check.job_id)
      const call = sourceStep?.calls.find((c) => c.l.id === check.connection_id)
      const label =
        check.label ||
        call?.fields
          .filter((f) => (check.field ? f.key === check.field : check.columns?.includes(f.key)))
          .map((f) => f.label)
          .join(' · ') ||
        call?.title ||
        '조회 결과'
      if (supply.has(check.job_id)) s.inputs.push((sourceStep?.no || '') + ' ' + label)
      else if (check.whenMissing === 'skip') s.inputs.push((check.label || '결과') + ' 생략')
      else if (check.whenMissing === 'note') s.inputs.push('확인 메모로 보완')
      else
        return missing(
          (check.label || '이전 결과') + ' 값이 없어요. 값이 없을 때 처리 방법을 지정하세요.',
        )
    }
    if (r.wait) {
      s.label = '판정 대기'
      trace.wait = key
      trace.reason = '판정 대기 · 다음 작업으로 진행하지 않아요.'
      return trace
    }
    if (r.result === 'ok') supply.add(key)
    if (r.result === 'empty' && selected) skipped.add(selected)
    if (skipped.size) emptyCalls.set(key, skipped)
    s.key = r.edge?.id || 'end'
    s.to = r.edge?.to || ''
    s.label = r.edge?.text
    s.failed = r.result === 'fail'
    trace.inputs.push(...s.inputs.map((v) => j.title + ' · ' + v))
    trace.terminal = key
    if (!s.to) {
      trace.success = s.key === 'end' || s.key === 'ok'
      trace.reason = !trace.success
        ? s.label + ' · 여기서 종료'
        : s.skipped
          ? '경로 확인 완료 · 입력 0건으로 API 호출 생략'
          : '마지막 작업 완료 · ' + j.title + ' 1회'
      return trace
    }
    key = s.to
  }
  trace.block = key
  trace.reason = '도착할 작업의 연결을 확인하세요.'
  return trace
}
export function changesBetween(before, after) {
  const first = Array.from(
    { length: Math.max(before.order.length, after.order.length) },
    (_, i) => i,
  ).find((i) => before.order[i] !== after.order[i])
  if (first != null)
    return {
      label: '첫 차이 · ' + (first + 1) + '번째 작업',
      left: before.jobs[before.order[first]]?.title || '종료',
      right: after.jobs[after.order[first]]?.title || '종료',
      job: after.order[first] || after.terminal,
    }
  for (const id of after.order) {
    const a = before.jobs[id],
      b = after.jobs[id]
    if (
      a?.problem !== b.problem ||
      a?.wait !== b.wait ||
      a?.inputs?.join(' ') !== b.inputs.join(' ') ||
      a?.key !== b.key
    )
      return {
        label: '첫 차이 · ' + b.title,
        left: a?.problem || a?.inputs.join(' · ') || a?.label || '판정 대기',
        right: b.problem || b.inputs.join(' · ') || b.label || '판정 대기',
        job: id,
      }
  }
  return null
}
function choices(j, settings, env) {
  const { fields, rules, route, inputs, samples } = settings
  const cases = [{ outcome: 'ok', judge: 'completed' }]
  if (route.judge) cases.push({ outcome: 'ok', judge: 'action_required' })
  for (const rule of rules) {
    const f = fields.find((t) => t.key === rule.field)
    const ref = rule.rhs
    const limit =
      ref?.kind === 'previous'
        ? env.rows(ref)[0]?.[ref.field]
        : ref?.kind === 'input'
          ? (env.inputs[ref.input] ?? inputs.find((v) => v.id === ref.input)?.sample)
          : ref?.kind === 'row'
            ? samples[ref.field]
            : undefined
    const example = limit == null ? rule : { ...rule, rhs: undefined, value: limit }
    cases.push({ outcome: 'ok', fields: { [rule.field]: sampleFor(example, f) } })
  }
  if (rules.length)
    for (const q of [1, 0, -1, 2, 20, 1000]) {
      cases.push({
        outcome: 'ok',
        fields: Object.fromEntries(
          fields.map((f) => [f.key, numberType(f) ? q : f.type === 'boolean' ? !!q : '기타']),
        ),
      })
    }
  if (j.calls.length) cases.push({ outcome: 'empty' }, { outcome: 'fail' })
  return cases
}
// Reach a selection with a valid set of assumptions, never by overriding a rule.
export function suggestPath(p, target) {
  const q = [p.steps[0]?.key],
    prev = new Map([[q[0], null]])
  for (const id of q) {
    if (id === target) {
      const out = {}
      for (let k = id; prev.get(k);) {
        const last = prev.get(k)
        out[last.id] = last.value
        k = last.id
      }
      return simulatePath(p, out).order.includes(id) ? out : null
    }
    const j = p.byId.get(id)
    if (!j) continue
    // Read only the path to this job. Sibling branches must not supply
    // values, and trying an alternative must not change an earlier prefix.
    const previous = (key) => {
      for (let path = prev.get(id); path; path = prev.get(path.id)) {
        if (path.id === key) return path.result
      }
    }
    const settings = circumstances(p, j)
    const env = comparisonContext(p, previous, prev.get(id)?.inputs)
    for (const value of choices(j, settings, env)) {
      const context = { ...env, inputs: { ...env.inputs } }
      const result = evaluate(p, j, value, context, settings)
      const next = result.edge?.to
      if (next && !prev.has(next)) {
        q.push(next)
        prev.set(next, { id, value, result, inputs: context.inputs })
      }
    }
  }
  return null
}
