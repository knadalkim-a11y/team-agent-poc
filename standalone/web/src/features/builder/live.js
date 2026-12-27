import { forLink } from '../execution/selection.js'
import { newId, blank, outline } from '../procedures/actions.js'
import { appendWork } from './editConnections.js'
import {
  makeKey,
  pin,
  linksOf,
  outputFields,
  screened,
  readMethod,
  join,
  compatibleFields,
  connName,
} from '../connections/plan.js'
import { argumentsFor, repeatPlan } from '../connections/preview.js'
import { wireValues, same } from '../connections/inputs.js'

export function fromStart(form, targetId) {
  const d = blank(form.system)
  Object.assign(d, { name: form.name, category: form.axis, job_order: 'sequential' })
  const tasks = form.stages.flatMap((s) => s.tasks)
  appendWork(
    d,
    form.stages.map((s) => ({
      name: s.name,
      jobs: s.tasks.map((t) => ({ name: t.name, instructions: t.note || '', rule: t.criterion || '' })),
    })),
    true,
  )
  const { jobs } = outline(d)
  let target = jobs[0].node.id
  jobs.forEach(({ node }, index) => {
    const t = tasks[index]
    if (t.id === targetId) target = node.id
    if (t.wanted?.length) node.requested_outputs = t.wanted
    node.human_confirmation = !!t.confirm
  })
  return { d, target }
}

export const keyOf = (r) => makeKey(r.job_id, r.connection_id)

// Search may suggest a similar field. Coverage always uses an exact label on a selected output.
export function coverage(node, model) {
  const selected = linksOf(node).flatMap((link) => {
    const call = model.calls.get(makeKey(node.id, link.id))
    return outputFields(link, call?.op).map((f) => ({
      ...f,
      original: call?.op?.fields.find((p) => p.path === f.path)?.label,
      blank: !!call?.result?.items.some(
        ({ row }) => row[f.path] == null || String(row[f.path]).trim() === '',
      ),
    }))
  })
  const binding = node.api_binding
  if (binding && !node.api_connections) selected.push(...outputFields(binding, pin(model.ops, binding)))
  const manual = node.human_confirmation ? node.manual_outputs || [] : []
  const missing = [],
    partial = []
  for (const label of node.requested_outputs || []) {
    if (manual.includes(label)) continue
    const found = selected.filter((f) => same(label, f.label) || same(label, f.original))
    if (!found.length) missing.push(label)
    else if (found.every((f) => f.blank)) partial.push(label)
  }
  return { manual, missing, partial, gaps: [...missing, ...partial] }
}

export function freshLink(op, prior, forward) {
  const link = {
    id: newId('c'),
    operation_id: op.id,
    version: op.version,
    inputs: {},
    outputs: op.fields.map((f) => f.path),
    filters: [],
    match: 'all',
  }
  for (const p of op.inputs) {
    if (p.in === 'file') {
      link.inputs[p.name] = { input: newId('v') }
      continue
    }
    const exact = prior.flatMap((src) =>
      compatibleFields(src, p)
        .filter(
          (f) =>
            (!forward || (forward.field === f.path && keyOf(forward) === src.key)) &&
            (same(p.wire_name || p.name, f.path.split('.').at(-1)) ||
              (!!p.label && same(p.label, f.label))),
        )
        .map((f) => [src, f]),
    )
    if (exact.length === 1 && (p.required || forward)) link.inputs[p.name] = join(...exact[0], p)
    else if (p.required) link.inputs[p.name] = { input: newId('v') }
  }
  return link
}

// Only input values explicitly supplied for this trial reach the network.
// Trial replies are ephemeral, invalidated if any source, filter, selection or argument changes.
export function signature(link, lookup, trial = {}) {
  const sources = Object.values(link.inputs).flatMap((x) =>
    x.result ? [lookup(x.result)?.stamp ?? null] : [],
  )
  const { output_labels, label, ...contract } = link
  return JSON.stringify([contract, trial, sources])
}
export function plan(jobs, ops, records) {
  const calls = new Map(),
    results = new Map()
  const byId = new Map(jobs.map((j) => [j.node.id, j.node]))
  const lookup = (ref, target) => forLink(results.get(keyOf(ref)), byId.get(ref.job_id), target, ref)
  let count = 0,
    uses = 0
  for (const step of jobs) {
    linksOf(step.node).forEach((l, index) => {
      const op = pin(ops, l)
      const key = makeKey(step.node.id, l.id)
      const record = records.get(key)
      const valid =
        record && record.signature === signature(l, (ref) => lookup(ref, step.node.id), record.trial)
      const result = valid ? record : null
      if (result) {
        results.set(key, result)
        count += result.requests.length
      }
      uses += Object.values(l.inputs).filter((x) => x.result).length
      calls.set(key, { step, index, l, op, result })
    })
  }
  return { calls, results, steps: jobs, count, uses, lookup, ops }
}

export function trialPlan(op, link, trial, lookup, remaining = 100, existing = false) {
  if (!readMethod(op)) throw Error('조회 API만 시험 조회할 수 있습니다.')
  const inputs = {}
  for (const p of op.inputs) {
    const v = link.inputs[p.name]
    if (!v && p.required) throw Error((p.label || p.name) + ' 값을 설정하세요.')
    if (!v) continue
    if (v.table || p.in === 'file') throw Error('작업 설정을 적용한 후 시험 실행에서 파일을 선택하세요.')
    if (v.input) {
      if (trial[p.name] == null || trial[p.name] === '') {
        if (!p.required) continue
        throw Error(p.label + ' 시험값을 입력하세요.')
      }
      inputs[p.name] = { constant: trial[p.name] }
    } else if (v.result) {
      const data = lookup(v.result)
      if (!data) {
        const issue = Error('입력값을 제공하는 API를 먼저 시험 조회하세요.')
        issue.waitingFor = v.result
        throw issue
      }
      const missing = data.items.findIndex((it) => !String(it.row[v.result.field] ?? '').trim())
      if (missing >= 0)
        throw Error(
          '앞 결과 ' +
            (missing + 1) +
            '행에 ' +
            (p.label || p.name) +
            ' 값이 비어 있습니다. 앞 작업에서 값이 있는 행만 선별하세요. 이 API는 호출하지 않았습니다.',
        )
      if (v.result.mode === 'one' && data.items.length > 1)
        throw Error('한 건만 보내려면 결과를 한 건으로 좁히세요.')
      inputs[p.name] = v
    } else inputs[p.name] = v
  }
  const groups = repeatPlan(link, lookup)
  if (groups?.unique < groups?.total && !link.per && !existing)
    throw Error('같은 입력이 있습니다. 조회 단위를 선택하세요.')
  const args = argumentsFor(inputs, lookup, remaining, link.per)
  return args.map((args, i) => ({
    values: wireValues(op.inputs, args),
    sourceIndexes: link.per === 'unique' ? groups?.groups[i]?.indexes : groups ? [i] : [],
  }))
}

export async function testRead({ bridge, op, link, trial, lookup, remaining, existing, notify, alive }) {
  const requests = trialPlan(op, link, trial, lookup, remaining, existing)
  const items = []
  let received = 0
  for (const [i, req] of requests.entries()) {
    if (!alive()) throw Error('시험 조회를 멈췄습니다.')
    notify(i + 1, requests.length)
    const { result } = await bridge.submit({
      action: 'api_test',
      transient: true,
      api_id: op.id,
      version: op.version,
      expected_revision: op.revision ?? op.version,
      arguments: req.values,
      outputs: link.outputs,
    })
    if (!alive()) throw Error('시험 조회를 멈췄습니다.')
    if (result.status !== 'succeeded' || !['complete', 'empty'].includes(result.completeness))
      throw Error('전체 결과를 받지 못했습니다. 범위를 좁혀서 다시 조회하세요.')
    const id = 'trial-' + i
    const rows = result.items.filter((item) => screened(link, item.row))
    Object.assign(req, { id, status: 'succeeded', received: result.items.length, count: rows.length })
    received += result.items.length
    if (items.length + rows.length > 1000)
      throw Error('결과가 많습니다. 조회 대상을 1,000건 이내로 선별하세요.')
    for (const { row } of rows) items.push({ id: id + '.' + items.length, request_id: id, row })
  }
  return {
    id: link.id,
    stamp: newId('trial'),
    signature: signature(link, lookup, trial),
    trial,
    requests,
    items,
    count: items.length,
    received,
    status: requests.length ? 'succeeded' : 'skipped',
    name: connName(link, op),
    input_labels: Object.fromEntries(op.inputs.map((p) => [p.name, p.label || p.name])),
    field_labels: Object.fromEntries(outputFields(link, op).map((f) => [f.path, f.label])),
  }
}
