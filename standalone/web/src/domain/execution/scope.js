import { fileParam99, validateFile99 } from '../connections/fileInputs.js'
import { needsFallback } from '../fields.js'
// The three entry points use stable published IDs. A partial run never mutates
// the published GSOP, skips gates within its bounds or completes the entire GSOP.
import { selectedFor } from '../graph/impact.js'
import { optionValue, outline, graphChecks } from '../graph/actions.js'
import { project, stepsOut } from '../graph/routing.js'
import { entryFields, boundary, replacement, requests } from '../graph/requestPlan.js'
import { makeKey, readMethod } from '../connections/plan.js'
import { validateValue } from '../connections/inputs.js'

export const scopeLabel = { all: '전체', stage: '단계', job: '작업', api: 'API' }
export const pickKey = (v) => JSON.stringify([v?.kind, v?.key, v?.connectionId || '', v?.entry || ''])
export const hasInputValue = (x) =>
  x != null && (typeof x !== 'string' || !!x.trim()) && (!Array.isArray(x) || !!x.length)
export const emptyLabel = (v) =>
  v == null
    ? '미기록'
    : typeof v === 'boolean'
      ? v
        ? '예'
        : '아니요'
      : Array.isArray(v)
        ? v.map(emptyLabel).join(', ')
        : typeof v === 'object'
          ? v.name || JSON.stringify(v)
          : String(v)
export function openPlan(definition, ops) {
  const p = project(outline(definition), ops)
  p.entries = new Set([p.steps[0]?.key])
  for (const j of p.steps)
    for (const e of stepsOut(p, j.key))
      if (e.to && p.byId.get(e.to)?.stage !== j.stage) p.entries.add(e.to)
  return p
}
export const stageForJob = (p, key) => p.stages[p.byId.get(key).stage - 1]
const getSource = (p, r) => p.byId.get(r?.job_id)?.calls.find((c) => c.l.id === r.connection_id)
function example(call, a) {
  const field = a.f
  const v =
    (call?.op?.local ? call.op.test_values?.[a.name] : undefined) ??
    field?.enum?.[0] ??
    field?.options?.[0]?.id ??
    field?.value
  if (v == null) return ''
  if (field?.type === 'array' && !Array.isArray(v)) return [v]
  if (['number', 'integer'].includes(field?.type)) return Number(v)
  if (field?.type === 'boolean') return v === true || v === 'true'
  return v
}
export function nextApi(r, key) {
  const j = r?.jobs[key]
  if (!j || j.status === 'waiting_confirmation') return ''
  const last = r.attempts.find((a) => a.id === j.current_attempt)
  return (
    (j.status === 'api_pending'
      ? last?.result?.next_connection_id
      : r.definition.nodes[key]?.api_connections?.[0]?.id) || ''
  )
}
export function canJoin(p, pick, r) {
  const s = p.byId.get(pick?.key)
  const key = r?.path?.current
  if (!s || !key || r.status !== 'open' || r.unit84 || !r.can_write) return false
  if (pick.kind === 'stage') return p.byId.get(key)?.stage === s.stage
  return key === s.key && (pick.kind === 'job' || nextApi(r, key) === pick.connectionId)
}
export function planScope(p, pick, ongoing = null) {
  if (!scopeLabel[pick.kind] || !p.byId.has(pick.key)) throw Error('단계, 작업 또는 API를 선택하세요.')
  const scope = boundary(p, pick)
  const stage = stageForJob(p, pick.key)
  const entries = stage.steps.filter((j) => p.entries.has(j.key))
  if (!entries.length) entries.push(stage.steps[0])
  const entry =
    pick.kind === 'all'
      ? p.steps[0].key
      : ongoing
        ? ongoing.path.current
        : pick.kind === 'stage'
          ? (entries.find((j) => j.key === pick.entry) || entries[0]).key
          : pick.key
  if (!scope.keys.has(entry)) throw Error('현재 작업이 선택한 범위에 없습니다.')
  const accessible = new Set(pick.kind === 'all' ? scope.keys : [entry])
  for (const j of scope.list) {
    if (!accessible.has(j.key)) continue
    if (pick.kind === 'stage')
      for (const e of stepsOut(p, j.key)) if (scope.keys.has(e.to)) accessible.add(e.to)
  }
  const list = scope.list.filter((j) => accessible.has(j.key))
  const keys = new Set(list.map((j) => j.key))
  const fieldMap = new Map(),
    constants = [],
    transfers = [],
    calls = []
  const chosen = { ...scope, list, keys, entry }
  const keep = !!ongoing
  for (const job of list) {
    const old = ongoing?.jobs?.[job.key]
    const used =
      old?.current_attempt &&
      ongoing.attempts.find((a) => a.id === old.current_attempt)?.result?.connections
    const fields = entryFields(p, job, chosen)
    for (const f of fields) {
      if (fieldMap.has(f.id)) continue
      const args = job.inputs.filter(
        (a) =>
          a.src.input === f.id ||
          a.src.table?.input === f.id ||
          (a.src.result && replacement(job, a.link, a.name, a.src.result) === f.id),
      )
      const a = args[0],
        call = job.calls.find((c) => c.l.id === a?.link.id)
      if (
        keep &&
        (a?.src.result ||
          a?.src.shared ||
          (args.length && args.every((x) => used?.some((c) => c.id === x.link.id))))
      )
        continue
      const origin = a?.src.shared || a?.src.result
      const producer = origin && getSource(p, origin)
      const original =
        job.node.inputs?.find((x) => x.id === f.id) ||
        (a?.src.shared && p.byId.get(a.src.shared.job_id)?.node.inputs?.find((x) => x.id === f.id))
      const item = {
        ...f,
        label: f.name,
        name: f.name,
        jobKey: job.key,
        required: !!(
          original?.required ||
          f.required ||
          args.some((x) => x.f?.required !== false) ||
          origin
        ),
        sourceTitle: producer?.title || f.origin || '',
        sourceJob: origin?.job_id || '',
        sourceField: origin?.field || '',
        sourceLink: origin?.connection_id || '',
        shared: !!a?.src.shared,
        sourceMode: a?.src.result?.mode,
        forCall: call?.title || job.title,
        call99: call?.l.id || original?.source?.api_connection_id,
        param99: a?.name,
        procedureInput99: !!original,
        ...(fileParam99(f) && call?.op?.fileMode99
          ? {
              type: 'files',
              purpose: 'analysis',
              extensions: f.extensions || a?.f?.extensions || ['xlsx', 'csv'],
              max_files: 1,
              prepareFile: true,
            }
          : {}),
      }
      if (original && (original.scope || 'run') !== 'run') continue
      if (original && scopedInput(original) && !item.prepareFile) {
        fieldMap.set(f.id, { ...item, ...original, name: item.name, example: [] })
        continue
      }
      if (call?.op?.local && original?.type === 'text' && !item.enum?.length) delete item.options
      if (original?.type === 'single') {
        item.type = 'single'
        item.options = original.options
      } else if (item.type === 'text' || !item.type) item.type = 'string'
      if (original?.blank99 || original?.quick99) item.example = ''
      else if (item.columns && f.trial_source) {
        item.sourceKeys = Object.fromEntries(args.map((a) => [a.name, a.src.result?.field]))
        item.name = f.columns.map((k) => k.label).join(' · ')
        item.example = [
          { line: 1, values: Object.fromEntries(args.map((q) => [q.name, example(call, q)])) },
        ]
      } else if (item.columns || item.type === 'files') {
        item.example = []
      } else
        item.example =
          ongoing?.inputs?.[f.id] ??
          ((call?.op?.local && original?.example) ||
            (a ? example(call, a) : (original?.default_value ?? '')))
      fieldMap.set(f.id, item)
    }
    for (const c of job.calls) {
      if (used?.some((u) => u.id === c.l.id)) continue
      if (!c.op || !readMethod(c.op))
        throw Error('이 범위에 실행할 수 없는 API가 있습니다. API 연결을 확인하세요.')
      calls.push({ ...c, key: job.key })
      for (const arg of job.inputs.filter((a) => a.link.id === c.l.id)) {
        const src = arg.src
        if (Object.hasOwn(src, 'constant'))
          constants.push({ name: arg.label, value: src.constant, title: c.title })
        const ref = src.result || src.shared
        if (!ref) continue
        if (!keep && (pick.kind === 'api' || !keys.has(ref.job_id))) continue
        const from = getSource(p, ref)
        const label = from?.fields.find((f) => f.path === ref.field)?.label || arg.label
        const exists = keep && !!ongoing.jobs[ref.job_id]?.current_attempt
        const values = exists
          ? selectedFor(ongoing, job.key, ref)?.items?.map((i) => i.row[ref.field])
          : []
        transfers.push({
          from: src.shared ? '처음 입력' : from?.title,
          to: c.title,
          name: arg.label,
          label,
          value: src.shared ? ongoing?.inputs[src.input] : values?.length ? values : null,
          mode: ref.mode,
        })
      }
    }
  }
  // A manual task may require the same work identifier even without an API of its own.
  for (const j of list) {
    const ref = j.node.context_input
    if (!ref || keep || fieldMap.has(ref.input) || pick.kind === 'api') continue
    const src = p.byId.get(ref.job_id)
    const param = src?.node.inputs?.find((x) => x.id === ref.input)
    if (!param || ['file', 'files', 'list', 'password'].includes(param.type)) continue
    const a = src.inputs.find((x) => x.src.input === ref.input)
    const call = src.calls.find((c) => c.l.id === a?.link.id)
    const name = param.label || a?.label || param.name || ref.input
    fieldMap.set(param.id, {
      ...param,
      type: !param.type || param.type === 'text' ? 'string' : param.type,
      jobKey: j.key,
      name,
      label: name,
      sourceTitle: src.title,
      shared: true,
      required: true,
      example: a ? example(call, a) : (param.default_value ?? ''),
    })
  }
  const fields = [...fieldMap.values()].map((field) => {
    if (field.type !== 'single' || scopedInput(field)) return field
    const options = (field.options || []).map((option) => {
      const id = optionValue(option)
      return { id, name: option?.name || option?.label || String(id) }
    })
    return { ...field, options, enum: options.map((o) => o.id) }
  })
  const values = Object.fromEntries(fields.map((f) => [f.id, structuredClone(f.example)]))
  const job = p.byId.get(entry)
  const title =
    pick.kind === 'all'
      ? '전체 절차'
      : pick.kind === 'stage'
        ? stage.name
        : pick.kind === 'api'
          ? list[0].calls[0].title
          : job.title
  const unit = {
    kind: pick.kind,
    key: pick.kind === 'stage' ? stage.steps[0].key : entry,
    entry,
    connectionId: scope.connectionId,
    stage: stage.key,
    keys: [...keys],
    title,
    label: pick.kind === 'all' ? '절차 전체' : scopeLabel[pick.kind] + ' 단독',
    no: pick.kind === 'stage' ? String(job.stage).padStart(2, '0') : job.no,
  }
  return {
    unit,
    scope: chosen,
    fields,
    values,
    calls,
    constants,
    transfers,
    list,
    job,
    title,
    entries,
    stage,
  }
}
// Offer an explicit copy only from the most recent real run in this procedure.
// Use the same output selection as normal execution and never reuse trial values.
export function priorValue(f, last) {
  const r = last?.run
  return !r || r.trial || r.status !== 'completed' ? null : referencedValue(f, r)
}
export function liveValue(f, r) {
  return r?.status === 'open' && !r.trial && r.can_write ? referencedValue(f, r) : null
}
function referencedValue(f, r) {
  if (!f.sourceJob || f.type === 'files') return null
  if (f.shared) {
    const value = r.inputs[f.id]
    return hasInputValue(value) ? { value, label: '직전 수행 값 ' + emptyLabel(value) + ' 사용' } : null
  }
  const result = selectedFor(r, f.jobKey, { job_id: f.sourceJob, connection_id: f.sourceLink })
  if (!result?.items.length || result.status === 'failed') return null
  const items = result.items
  if (f.sourceMode === 'each' || f.sourceMode === 'batch') {
    if (items.length > 100) return null
    let value
    if (f.sourceMode === 'each') {
      if (!f.columns || !f.sourceKeys) return null
      value = items.map(({ row }, i) => ({
        line: i + 1,
        values: Object.fromEntries(f.columns.map((c) => [c.key, row[f.sourceKeys[c.key]]])),
      }))
      if (value.some((v) => Object.values(v.values).some((i) => !hasInputValue(i)))) return null
    } else {
      value = items.map((i) => i.row[f.sourceField])
      if (value.some((i) => !hasInputValue(i))) return null
    }
    const prefix = result.scope?.only
      ? '직전 수행 ' + result.scope.selected + '건 중 조건에 맞는 '
      : '직전 수행 결과 '
    return { value, label: prefix + items.length + '건 사용' }
  }
  if (items.length !== 1) return null
  const value = items[0].row[f.sourceField]
  return hasInputValue(value) ? { value, label: '직전 수행 값 ' + emptyLabel(value) + ' 사용' } : null
}
// Run-specific choices require permission checks against the real run.
export function scopedInput(f) {
  return (
    (f.type === 'files' && !f.prepareFile) ||
    (!f.columns && ['person', 'datetime', 'multi', 'list', 'json_object'].includes(f.type)) ||
    (f.type === 'single' && f.options_source && f.options_source !== 'manual')
  )
}
// Browser file handles survive a trial in this tab. Uploaded references only
// belong to the run that issued them and cannot be reused by a new execution.
export function preparedValues(plan, draft = {}, received = {}) {
  const values = { ...plan.values, ...draft }
  for (const field of plan.fields) {
    if (!field.prepareFile && Object.hasOwn(received, field.id)) values[field.id] = received[field.id]
  }
  return values
}
export function validateScope(plan, values) {
  for (const f of plan.fields) {
    const v = values[f.id]
    if (f.prepareFile) {
      const issue = validateFile99(f, v)
      if (issue) return issue
      continue
    }
    // Non-file, job-scoped choices are still captured at their own step.
    if (scopedInput(f)) continue
    if (f.required && !hasInputValue(v)) return f.name + ' 값을 입력하세요.'
    if (f.type === 'single') {
      if (hasInputValue(v) && !f.options.some((o) => o.id === v))
        return f.name + ' 목록에서 값을 선택하세요.'
    } else if (f.columns) {
      if (
        !Array.isArray(v) ||
        v.length > 100 ||
        v.some((x) => !x?.values || f.columns.some((c) => !hasInputValue(x.values[c.key])))
      )
        return f.name + '의 모든 행에 값을 입력하세요. 최대 100행까지 사용할 수 있습니다.'
    } else if (f.type !== 'files') {
      const issue = validateValue(f, v)
      if (issue) return issue
    }
  }
  return ''
}
export function planRequests(r, key, l, op, lookup, remaining) {
  const step = { key }
  const cache = new Map()
  const external = r.unit84
  const scope = { kind: external?.kind || 'all', keys: new Set(external?.keys || Object.keys(r.jobs)) }
  for (const src of Object.values(l.inputs)) {
    const ref = src.result
    if (!ref || scope.kind === 'api' || !scope.keys.has(ref.job_id)) continue
    const group = makeKey(ref.job_id, ref.connection_id)
    if (!cache.has(group)) {
      const data = lookup(ref)
      if (!data && !ref.fallback98) throw Error('이전 API에서 가져올 결과가 없습니다.')
      cache.set(group, data)
    }
  }
  try {
    return requests(step, { l, op }, scope, { values: r.inputs }, cache, remaining)
  } catch (e) {
    throw Error(
      e.message && /[가-힣]/.test(e.message) ? e.message : '연결된 입력의 값과 건수를 확인하세요.',
    )
  }
}
export function pendingDecisions(r) {
  const node = r?.definition.nodes[r?.path?.current]
  if (!node) return null
  const j = r.jobs[node.id]
  if (j.status !== 'waiting_confirmation' && node.api_connections?.length) return null
  const checks = graphChecks(node)
  const latest = j.timeline?.filter((e) => e.attempt === j.current_attempt).at(-1)
  const result = r.attempts.find((a) => a.id === j.current_attempt)?.result?.connections
  const source = result?.find((c) => c.id === node.route?.connection_id) || result?.at(-1)
  const empty = source && !source.items.length && node.route?.emptyMode !== 'valid'
  return {
    node,
    checks,
    held: latest?.held ? latest : null,
    needsNote: !!(
      needsFallback(r, node) ||
      node.confirmation_note_required ||
      empty ||
      (r.outcome?.pending && !checks.length)
    ),
  }
}
export function callsForRun(r) {
  if (!r) return []
  // A record API can return attempts sorted by job id. The effective path is
  // authoritative and includes the pending task even before its receipt exists.
  const sequence = new Map((r.path?.receipts || []).map((r, i) => [r.job_id, i]))
  if (r.path?.current) sequence.set(r.path.current, sequence.size)
  return r.attempts
    .filter((a) => !a.evidence_access && r.jobs[a.job_id]?.current_attempt === a.id)
    .sort(
      (a, b) =>
        (sequence.get(a.job_id) ?? Infinity) - (sequence.get(b.job_id) ?? Infinity) ||
        String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')),
    )
    .flatMap((a) => (a.result?.connections || []).map((c) => ({ ...c, key: a.job_id, attempt: a.id })))
}
export function insideScope(u, key) {
  return !!key && u.keys.includes(key)
}
