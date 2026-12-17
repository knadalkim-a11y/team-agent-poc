import {
  knowledge as k,
  exampleRun,
  selectionFor,
  buildKnowledge,
  address,
  graphSnapshot,
} from './knowledge.js'
import { stamp } from './plans.js'
import { readingEvidence, meaning, portAddress } from './semantics.js'
import { traceRun } from './model/execution.js'

// Archived version with a manual code input. The latest pointer never rewrites a run.
const old = structuredClone(k.procs.shift)
old.version = 2
const job = (id) => old.stages.flatMap((s) => s.jobs).find((t) => t.id === id)
job('action').inputs.code = { kind: 'user', value: 'W212' }
job('action').description = '담당자가 입력한 코드로 표준 조치 방법을 확인합니다.'
const archived = buildKnowledge([old], k.apis)
const prior = {
  id: 'R040',
  ...traceRun(old, [
    {
      id: 'action',
      attempt: 1,
      time: '19:08:22',
      ms: 96,
      inputs: { code: 'W212' },
      outputs: { guide: '압력 스위치 확인', group: '설비운영팀' },
    },
  ]),
}
export const examples = { R041: exampleRun, R040: prior }
const registry = new Map([...k.history.versions, ...archived.history.versions])
export function versionFor(run) {
  const proc = run.procedure
  const plan = registry.get(proc.id + '@' + proc.version)
  if (!plan || plan.hash !== stamp(proc)) throw Error('회차와 게시본이 일치하지 않습니다.')
  return plan
}
export const oldPlan = versionFor(prior)
export const actualPlan = versionFor(exampleRun)
export const atPosition = (p) => k.history.positions.get(p?.id)
export const planVersion = (p) => p.proc.name + ' · 게시 ' + p.proc.version + '판'
export const jobTitle = (p) => p.job.no + ' ' + p.job.name
export const callKey = (run, c) => address.attempt(run.id, c.key)
export const timeLabel = (c) => c.attempt + '차 · ' + c.time

export function origins(run, receiver) {
  const plan = versionFor(run)
  if (run.byKey.get(receiver.key) !== receiver) throw Error('회차와 게시본이 일치하지 않습니다.')
  const target = plan.local.get(receiver.id)
  return receiver.inputs.map((i) => {
    const input = target.inputs.find((f) => f.key === i.name)
    const origin = i.producer
    if (!origin) return { target, input, run, receiver, value: i.value, kind: input.ref.kind }
    if (
      origin !== run.byKey.get(i.ref.from) ||
      origin.id !== input.from?.job.id ||
      i.ref.key !== input.ref.key ||
      origin.outputs[i.ref.key] !== i.value
    )
      throw Error('원천 시도와 수신 입력이 일치하지 않습니다.')
    const last = run.byJob.get(origin.id).at(-1)
    return {
      target,
      input,
      source: input.from,
      origin,
      receiver,
      run,
      value: i.value,
      kind: 'result',
      key: i.ref.key,
      latest: last !== origin ? last : null,
      hash: stamp(origin.outputs),
    }
  })
}
export const traces = Object.values(examples).flatMap((run) => run.calls.flatMap((c) => origins(run, c)))
export const usesFor = (place) =>
  traces.filter((r) => r.source?.id === place.id || r.target.id === place.id)
export const traceCalls = (place) =>
  Object.values(examples).flatMap((run) =>
    run.calls
      .filter((c) => versionFor(run).local.get(c.id)?.id === place.id)
      .map((c) => ({ run, call: c })),
  )
export const bindingRows = (p) =>
  k.history.published[p.proc.id]?.bindings.filter((b) => b.from === p || b.to === p) || []
export function fieldImpact(id, key, permit = () => true) {
  const op = k.apis[id]
  if (!op?.outputs[key] || !permit(address.api(id, op))) return null
  const output = address.field(id, op, key, 'output')
  if (!permit(output)) return null
  const ok = (p) =>
    permit(address.procedure(p.proc)) &&
    permit(address.stage(p.proc, p.job.stage)) &&
    permit(p.id) &&
    permit(address.task(k.tasks[p.tid])) &&
    permit(address.api(p.job.api, k.apis[p.job.api]))
  const uses = k.byApi[id].flatMap((t) => t.uses).filter(ok)
  const direct = k.bindings.filter(
    (b) =>
      b.from.job.api === id &&
      b.output === key &&
      ok(b.from) &&
      ok(b.to) &&
      permit(address.field(b.to.job.api, k.apis[b.to.job.api], b.input, 'input')),
  )
  const read = readingEvidence.flatMap((r) => {
    const p = selectionFor(r.pid, r.jid)
    return r.key === key && p?.job.api === id && ok(p) ? [{ ...r, place: p }] : []
  })
  const actual = traces.filter(
    (t) =>
      t.source &&
      t.key === key &&
      t.source.job.api === id &&
      ok(t.source) &&
      ok(t.target) &&
      permit(address.field(t.target.job.api, k.apis[t.target.job.api], t.input.key, 'input')) &&
      permit('run:' + t.run.id) &&
      permit(callKey(t.run, t.origin)) &&
      permit(callKey(t.run, t.receiver)),
  )
  // A reachable downstream job is a review candidate, not a proven transmission of this field.
  const reached = new Set(direct.map((t) => t.to)),
    follow = []
  const queue = Array.from(reached)
  for (const parent of queue)
    for (const c of parent.consumers) {
      const p = selectionFor(parent.proc.id, c.to.id)
      if (
        reached.has(p) ||
        !ok(p) ||
        !permit(address.field(parent.job.api, k.apis[parent.job.api], c.key, 'output')) ||
        !permit(address.field(p.job.api, k.apis[p.job.api], c.input, 'input'))
      )
        continue
      reached.add(p)
      queue.push(p)
      follow.push({ parent, place: p, key: c.key })
    }
  return {
    op,
    key,
    api: id,
    output,
    uses,
    direct,
    read,
    actual,
    follow,
    info: meaning(id, 'output', key),
    address: portAddress(id, 'output', key),
    field: op.outputs[key],
    unbound: uses.filter((p) => !p.consumers.some((t) => t.key === key)),
  }
}

// Compute the permitted subgraph before grouping. Simulated client-side
// projections illustrate the policy; an actual system enforces it at source.
const forward = new Set([
  'HAS_STAGE',
  'HAS_POSITION',
  'HAS_INPUT',
  'HAS_OUTPUT',
  'HAS_ATTEMPT',
  'ASSESSES',
  'OBSERVED',
  'BASIS_FOR',
  'REQUESTED',
  'SENT',
  'RECEIVED_AS',
  'REPORTED',
  'CHECKED_BY',
])
const backward = new Set([
  'USES_TASK',
  'CALLS',
  'EXECUTES',
  'SNAPSHOT_OF',
  'MAY_START',
  'ROLE_OF',
  'SERVED_BY',
  'EVALUATES',
])
export function visibleGraph(allowed, graph = graphSnapshot()) {
  const hidden = new Set(),
    owned = new Map()
  function depend(root, child) {
    if (!owned.has(root)) owned.set(root, [])
    owned.get(root).push(child)
  }
  for (const n of graph.nodes) {
    if (!allowed(n.id)) hidden.add(n.id)
    if (n.parent) depend(n.parent, n.id)
  }
  for (const e of graph.edges) {
    if (forward.has(e.relation)) depend(e.source, e.target)
    if (backward.has(e.relation)) depend(e.target, e.source)
    if (e.relation === 'BINDS' || e.relation === 'CONSUMED') {
      depend(e.input, e.target)
      depend(e.output, e.source)
    }
  }
  // Set iterators also visit newly appended entries. Each ID is processed once.
  for (const root of hidden) for (const child of owned.get(root) || []) hidden.add(child)
  const nodes = graph.nodes.filter((n) => !hidden.has(n.id))
  const ids = new Set(nodes.map((n) => n.id))
  const edges = graph.edges.filter((e) =>
    [e.source, e.target, e.input, e.output].filter(Boolean).every((x) => ids.has(x)),
  )
  return { ...graph, nodes, edges }
}
const privateRuns = new Set([
  'run',
  'attempt',
  'asset',
  'observation',
  'decision',
  'request',
  'case',
  'report',
  'verification',
])
export const publishedOnly = (id) => !privateRuns.has(id.split(':')[0])

// Scope of a possible field change. Trial receipts, drafts and schedule examples
// use their own pinned definitions. These do not increase live usage counts.
const scheduled = [{ id: 'S019', plan: actualPlan, when: '다음 교대 19:40' }]
export function otherVersions(id, key, drafts = {}, runs = {}) {
  const uses = (plan) =>
    plan?.places.some((p) => p.job.api === id && p.apiVersion === k.apis[id]?.version)
  const read = (plan) => plan.bindings.filter((b) => b.from.job.api === id && b.output === key)
  const saved = Object.values(drafts).flatMap((d) =>
    uses(d?.plan) ? [{ plan: d.plan, links: read(d.plan) }] : [],
  )
  const trial = Object.values(runs).flatMap((run) => {
    if (!run || !uses(run.plan)) return []
    const received = run.rows.filter((r) =>
      Object.values(r.sources).some((s) => s.output === key && run.plan.local.get(s.job).job.api === id),
    )
    return [{ run, links: read(run.plan), received }]
  })
  const booked = scheduled.flatMap((item) =>
    uses(item.plan) ? [{ ...item, links: read(item.plan) }] : [],
  )
  const history = Object.values(examples).flatMap((run) => {
    const plan = versionFor(run)
    if (plan === k.history.published[plan.proc.id] || !uses(plan)) return []
    return [{ plan, run, links: read(plan) }]
  })
  return { saved, trial, booked, history }
}
