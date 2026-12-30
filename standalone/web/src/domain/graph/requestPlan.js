// Build input fields and row-to-request mappings for a procedure, stage, job or API.
// The caller supplies the current run or sample values and decides whether to send anything.
import { inputsWithPrerequisites } from './actions.js'
import { jobOf } from './routing.js'
import { wireValues } from '../connections/inputs.js'
import { makeKey, sendsNull } from '../connections/plan.js'
import { argumentsFor, repeatPlan } from '../connections/preview.js'

export function onlyCall(job, connectionId) {
  const call = job?.calls.find((c) => c.l.id === connectionId)
  if (!call) throw Error('실행할 API 연결을 선택하세요.')
  const inputs = job.inputs.filter((a) => a.link.id === connectionId)
  const refs = inputs.map((a) => a.src.input || a.src.table?.input)
  return {
    ...job,
    calls: [call],
    inputs,
    node: {
      ...job.node,
      inputs: inputsWithPrerequisites(job.node.inputs || [], refs),
      api_connections: [call.l],
    },
  }
}

export function boundary(p, { kind, key, connectionId }) {
  const job = jobOf(p, key) || (kind === 'all' ? p.steps[0] : null)
  if (!job || !['all', 'stage', 'job', 'api'].includes(kind)) throw Error('실행 범위를 선택하세요.')
  if (kind === 'api') {
    const isolated = onlyCall(job, connectionId)
    return {
      kind,
      entry: key,
      id: key,
      connectionId,
      keys: new Set([key]),
      list: [isolated],
      title: job.no + ' · ' + isolated.calls[0].title,
    }
  }
  const stage = p.stages[job.stage - 1]
  const list = kind === 'job' ? [job] : kind === 'stage' ? stage.steps : p.steps
  return {
    kind,
    entry: list[0].key,
    keys: new Set(list.map((j) => j.key)),
    list,
    id: kind === 'job' ? job.key : stage.key,
    title:
      kind === 'job'
        ? job.no + ' ' + job.title
        : kind === 'stage'
          ? job.stage + '단계 ' + stage.name
          : '전체 절차',
  }
}
const types = {
  string: '시험값',
  integer: 1,
  number: 1,
  boolean: true,
  array: ['A'],
  object: { value: 1 },
}
export const fieldSample = (f) =>
  f.enum?.[0] ?? f.options?.[0]?.id ?? (f.format === 'date' ? '2026-01-01' : (types[f.type] ?? '시험값'))
export function replacement(job, link, name, ref) {
  if (ref.mode === 'each') return JSON.stringify([job.key, link.id, ref.job_id, ref.connection_id])
  return JSON.stringify([job.key, link.id, name])
}
function appendInputColumn(fields, id, origin, job, arg, makeSample) {
  if (!fields.has(id))
    fields.set(id, {
      id,
      origin,
      trial_source: { name: origin },
      type: 'list',
      required: true,
      name:
        job.calls.length > 1
          ? job.calls.find((c) => c.l.id === arg.link.id).title + ' · 반복 입력'
          : '반복 입력',
      columns: [],
      ...(makeSample && { sample: [{ line: 1, values: {} }] }),
    })
  const f = fields.get(id)
  f.columns.push({ key: arg.name, label: arg.label, type: arg.f?.type })
  if (makeSample) f.sample[0].values[arg.name] = makeSample(arg.f || {})
}

function outsideScope(scope, ref) {
  return !!ref && (scope.kind === 'api' || !scope.keys.has(ref.job_id))
}

// Only the legacy criterion reader opts in to generated sample values.
export function entryFields(p, job, scope, makeSample) {
  const fields = new Map()
  for (const field of job.node.inputs || []) {
    const arg = job.inputs.find((x) => x.src.input === field.id)
    if (field.columns || field.type === 'files' || !arg)
      fields.set(field.id, { ...field, name: field.name || field.label || field.id })
    else
      fields.set(field.id, {
        ...arg.f,
        id: field.id,
        ...(makeSample && { sample: makeSample(arg.f || {}) }),
        name: arg.label,
        ...(field.type === 'single'
          ? { type: 'single', options: field.options, enum: field.options?.map((o) => o.id || o) }
          : field.type === 'text' && !arg.f?.enum?.length
            ? { options: undefined }
            : {}),
        ...(field.blank99 || field.quick99 ? { blank99: true } : {}),
      })
  }
  for (const arg of job.inputs) {
    if (outsideScope(scope, arg.src.shared)) {
      fields.set(arg.src.input, {
        ...arg.f,
        id: arg.src.input,
        name: arg.label,
        origin: jobOf(p, arg.src.shared.job_id)?.title,
        ...(makeSample && { sample: makeSample(arg.f || {}) }),
      })
    }
    const ref = arg.src.result
    if (!outsideScope(scope, ref)) continue
    const id = replacement(job, arg.link, arg.name, ref)
    const origin = jobOf(p, ref.job_id)?.title
    if (ref.mode === 'each') appendInputColumn(fields, id, origin, job, arg, makeSample)
    else
      fields.set(id, {
        ...arg.f,
        id,
        name: arg.label,
        ...(makeSample && { sample: makeSample(arg.f || {}) }),
        origin,
      })
  }
  return [...fields.values()]
}

function requestSources(job, c, scope, form) {
  const sources = {}
  const tables = new Map()
  for (const [name, src] of Object.entries(c.l.inputs)) {
    const external = outsideScope(scope, src.result)
    const id = external ? replacement(job, c.l, name, src.result) : src.input
    const t =
      src.table ||
      (external && src.result.mode === 'each' ? { input: id, field: name, mode: 'each' } : null)
    if (t) {
      if (!tables.has(t.input))
        tables.set(t.input, {
          items: (form.values[t.input] || []).map((r) => ({ row: r.values, line: r.line })),
        })
      sources[name] = { result: { ...t, job_id: null, connection_id: t.input } }
    } else if (id) {
      const v = form.values[id]
      const field = c.op.inputs.find((p) => p.name === name)
      if (!sendsNull(field, v) && (v === '' || v == null || (Array.isArray(v) && !v.length))) {
        // Omit an unused optional HTTP input. A missing previous result is still an error.
        if (!external && !src.result && c.op.http101 && field?.required === false && field.in !== 'path')
          continue
        throw Error('사용할 입력을 확인하세요.')
      }
      // File previews are local to the form. Never use the contents as an argument.
      const file = field?.in === 'file'
      sources[name] = { constant: file && !v.every((x) => x?.file99) ? v.map((x) => x.name) : v }
    } else sources[name] = src
  }
  return { sources, tables }
}

function validateSourceRows(c, sources, lookup) {
  for (const [name, s] of Object.entries(sources)) {
    const ref = s.result
    if (!ref) continue
    const row = lookup(ref)?.items?.findIndex((it) => !String(it.row[ref.field] ?? '').trim())
    if (row >= 0) {
      const label = c.op.inputs.find((p) => p.name === name)?.label || name
      throw Error(
        (ref.job_id === null ? '입력 표 ' : '앞 결과 ') +
          (row + 1) +
          '행에 ' +
          label +
          ' 값이 없습니다. 값이 있는 행만 선별하세요. ' +
          (c.title || c.l.label || c.op.name) +
          ' API는 호출하지 않았습니다.',
      )
    }
  }
}

export function requests(job, c, scope, form, cache, remaining) {
  const { sources, tables } = requestSources(job, c, scope, form)
  function lookup(ref) {
    if (ref.job_id === null) return tables.get(ref.connection_id)
    const source = cache.get(makeKey(ref.job_id, ref.connection_id))
    return source?.forJob === job.key ? source.transfer : source
  }
  for (const [name, src] of Object.entries(sources)) {
    const ref = src.result
    if (ref?.fallback98 && !lookup(ref)?.items?.length) {
      const v = form.values[ref.fallback98.input]
      if (v != null && v !== '') sources[name] = { constant: v }
    }
  }
  validateSourceRows(c, sources, lookup)
  const plan = c.l.per === 'unique' ? repeatPlan({ inputs: sources }, lookup) : null
  return argumentsFor(sources, lookup, remaining, c.l.per, c.op.inputs).map((values, i) => {
    const origins = {}
    for (const [name, src] of Object.entries(sources)) {
      const ref = src.result
      if (!ref) continue
      const data = lookup(ref)
      const indexes = ref.mode === 'each' ? plan?.groups[i].indexes || [i] : data.items.map((_, n) => n)
      // Keep the IDs that actually supplied the request, before any later
      // sorting. Equal values and response positions cannot establish origin.
      origins[name] = indexes
        .map((index) => (ref.job_id === null ? 'line:' + data.items[index].line : data.items[index].id))
        .filter(Boolean)
    }
    // Keep the precise row(s) feeding this request, also for a single stage run.
    // Only mode=each consumes these indexes. Single and batch references are independent.
    const sourceIndexes = plan?.groups[i]?.indexes || [i]
    return {
      id: c.l.id + '.' + (i + 1),
      values: wireValues(c.op.inputs, values),
      source_rows: origins,
      sourceIndexes,
    }
  })
}
// Identity includes the origin, field and cardinality. A coincidentally equal
// value must never authorize replaying another connection's response.
export function inputIdentity(link, source) {
  const r = source?.result
  const kind = r
    ? 'result'
    : source?.shared
      ? 'shared'
      : source?.input
        ? 'input'
        : source?.table
          ? 'table'
          : 'constant'
  return {
    kind,
    signature: r
      ? [r.job_id, r.connection_id, r.field, r.mode, link.per || '']
      : source?.shared
        ? [source.input, source.shared.job_id, kind, source.shared.connection_id, source.shared.name]
        : [source?.input || null, null, kind],
  }
}
