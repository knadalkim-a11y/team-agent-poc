// Each revision is indexed before any dependency is resolved. A stage may
// require an earlier or later *displayed* stage. Only the effective DAG matters.
import { flatten } from './model/model.js'
import { compatibility, criterion } from './semantics.js'

export function stamp(value) {
  // Compact deterministic fixture fingerprint, never a security or integrity check.
  const s = JSON.stringify(value)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0')
}
export function ordered(places) {
  const count = new Map(places.map((x) => [x, x.requirements.length]))
  const next = new Map(places.map((x) => [x, []]))
  for (const t of places) for (const { from } of t.requirements) next.get(from).push(t)
  const queue = places.filter((x) => !count.get(x))
  for (let i = 0; i < queue.length; i++) {
    for (const target of next.get(queue[i])) {
      const n = count.get(target) - 1
      count.set(target, n)
      if (!n) queue.push(target)
    }
  }
  if (queue.length !== places.length) throw Error('순환하는 선행 조건이 있습니다.')
  return queue
}
export function indexPlan(proc, apis, tasks, address) {
  const jobs = flatten(proc),
    local = new Map(),
    stages = new Map()
  const bindings = [],
    dependencies = []
  const hash = stamp(proc)
  for (const stage of proc.stages) {
    if (stages.has(stage.id)) throw Error('Duplicate stage ' + stage.id)
    stages.set(stage.id, stage)
  }
  const places = jobs.map((job) => {
    if (local.has(job.id) || stages.has(job.id)) throw Error('Duplicate position ' + job.id)
    const tid = job.task || job.api
    const version = apis[job.api]?.version
    if (
      tid &&
      (!tasks[tid] ||
        tasks[tid].api !== job.api ||
        tasks[tid].apiVersion !== version ||
        (job.apiVersion != null && job.apiVersion !== version) ||
        (job.taskVersion != null && job.taskVersion !== tasks[tid].version))
    )
      throw Error('Unknown task binding ' + job.id)
    const x = {
      proc,
      job,
      hash,
      key: proc.id + '~' + job.id,
      id: address.position(proc, job.id),
      tid,
      apiVersion: version,
      inputs: [],
      consumers: [],
      deps: [],
      requirements: [],
    }
    local.set(job.id, x)
    x.criterion = criterion(x, tasks[tid])
    return x
  })
  for (const to of places) {
    const job = to.job,
      stage = stages.get(job.stage)
    const required = new Map()
    const requireFrom = (from, source, ref) => {
      if (!from) throw Error('Unresolved dependency ' + ref)
      let edge = required.get(from)
      if (!edge) {
        edge = { from, to, evidence: [] }
        required.set(from, edge)
        dependencies.push(edge)
      }
      if (!edge.evidence.some((e) => e.source === source && e.ref === ref))
        edge.evidence.push({ source, ref })
    }
    for (const [parent, source] of [
      [job, 'definition'],
      [stage, 'inherited'],
    ]) {
      for (const ref of parent.deps || []) {
        const ids = stages.has(ref) ? stages.get(ref).jobs.map((j) => j.id) : [ref]
        for (const id of ids) requireFrom(local.get(id), source, parent.id + '.deps.' + ref)
      }
    }
    to.deps = [...required.keys()]
    if (to.tid) {
      const op = apis[job.api]
      if (Object.keys(job.inputs || {}).some((k) => !Object.hasOwn(op.inputs, k)))
        throw Error('Unexpected input ' + job.id)
      for (const [key, field] of Object.entries(op.inputs)) {
        const ref = job.inputs?.[key]
        if (!ref) throw Error('Missing input ' + key)
        if (!['result', 'user', 'constant', 'context'].includes(ref.kind))
          throw Error('Unknown input source ' + key)
        const i = { key, field, ref }
        if (ref.kind === 'result') {
          const from = local.get(ref.job)
          const output = apis[from?.job.api]?.outputs[ref.key]
          if (!output || ref.confirmed === false) throw Error('Invalid source ' + ref.job + '.' + ref.key)
          const check = compatibility(from.job.api, ref.key, job.api, key, apis)
          if (check.status === 'blocked') throw Error(check.message)
          i.ref = { ...ref, confirmed: true }
          i.from = from
          i.output = output
          i.check = check
          from.consumers.push({ input: key, to: job, key: ref.key, from: from.job })
          bindings.push({ from, to, output: ref.key, input: key, check })
          requireFrom(from, 'binding', job.id + '.inputs.' + key)
        }
        to.inputs.push(i)
      }
    }
    to.requirements = [...required.values()]
  }
  return { proc, places, local, hash, order: ordered(places), bindings, dependencies }
}

// Historical snapshots never populate the current-only aliases used by route helpers.
export function revisions(definitions, pointers, resolve) {
  const versions = new Map(),
    published = Object.create(null),
    positions = new Map()
  for (const p of definitions) {
    const id = p.id + '@' + p.version
    if (versions.has(id)) {
      if (versions.get(id).hash !== stamp(p)) throw Error('Conflicting version ' + id)
      continue
    }
    const plan = resolve(p)
    versions.set(id, plan)
    for (const x of plan.places) positions.set(x.id, x)
    if (pointers[p.id] === p.version) published[p.id] = plan
  }
  for (const [pid, v] of Object.entries(pointers))
    if (v != null && !published[pid]) throw Error('Missing publication ' + pid)
  return { versions, published, positions }
}
