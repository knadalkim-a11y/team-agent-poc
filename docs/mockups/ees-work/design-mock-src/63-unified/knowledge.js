import { indexPlan, revisions, stamp } from './plans.js'
import { technicalRule, portAddress } from './semantics.js'
import { extend, roleStatus, serviceKey } from './extension.js'
// Read-only projection of the currently published procedure revisions.
// Local aliases are convenient for routes. Knowledge IDs include the revision.
import { APIS, ALL_PROCEDURES, SYSTEMS } from './model/model.js'
import { categories, objects } from './model/plant.js'
import { addBusiness, limits } from './model/business.js'
import { shiftRun } from './model/execution.js'
import { terms, verbs, relations, evidenceTypes } from './contract.js'
export { terms, verbs, relations, evidenceTypes }

export const lenses = {
  purpose: { name: '업무 목적', key: 'category', groups: Object.values(categories) },
  system: {
    name: '시스템',
    key: 'system',
    groups: Object.values(SYSTEMS).map((s) => ({ ...s, id: s.name })),
  },
  object: { name: '업무 분야', key: 'object', groups: Object.values(objects) },
  task: { name: '작업 배치' },
  flow: { name: '데이터 흐름' },
}
export const variants = {
  watchAlarm: {
    api: 'alarm',
    apiVersion: 1,
    version: 1,
    name: '감시 알람 선별',
    description: '발생한 알람 중 센서 감시 대상에 해당하는 코드를 확인합니다.',
    rule: '알람 코드를 감시 목록과 대조하고 일치 여부를 기록해야 완료됩니다.',
  },
}
export const taskOf = (job) => job?.task || job?.api
export const address = {
  procedure: (p) => 'workflow:' + p.id + '@' + p.version,
  stage: (p, s) => 'stage:' + p.id + '@' + p.version + ':' + s,
  position: (p, j) => 'position:' + p.id + '@' + p.version + ':' + j,
  api: (id, a) => 'api:' + id + '@' + a.version,
  task: (t) => 'task:' + t.id + '@' + t.version + ':' + t.api + '@' + t.apiVersion,
  field: (id, a, name, direction) => direction + ':' + id + '@' + a.version + ':' + name,
  attempt: (run, key) => 'attempt:' + run + ':' + key,
}
export const exampleRun = { id: 'R041', ...shiftRun }
const unique = (values) => [...new Set(values)]
export const tasksFor = (id, index = knowledge) => index.byApi[id] || []
export const axesFor = (uses) => unique(uses.map((x) => x.proc.category))
export const workflowsFor = (uses) => unique(uses.map((x) => x.proc.id))
export const positionKey = (pid, jid) => pid + '~' + jid
export const selectPlace = (task, at) =>
  task.uses.find((x) => x.key === at) || task.uses.find((x) => x.proc.id === at) || task.uses[0]
export const byPurpose = (uses) =>
  Object.values(categories)
    .map((c) => ({ ...c, uses: uses.filter((x) => x.proc.category === c.id) }))
    .filter((c) => c.uses.length)

/** @param {Record<string,typeof variants.watchAlarm>} [exceptions] */
export function buildKnowledge(source, apis, exceptions = variants, pointers) {
  const definitions = Object.values(source)
  if (!pointers && new Set(definitions.map((p) => p.id)).size !== definitions.length)
    throw Error('게시한 버전을 지정하세요.')
  const current = pointers ?? Object.fromEntries(definitions.map((p) => [p.id, p.version]))
  const tasks = Object.create(null),
    byApi = Object.create(null),
    byProc = Object.create(null)
  const placements = [],
    positions = new Map(),
    bindings = [],
    dependencies = []
  // One default per operation revision. A different criterion needs an explicit definition.
  for (const [id, a] of Object.entries(apis)) {
    tasks[id] = {
      id,
      api: id,
      apiVersion: a.version,
      version: 1,
      name: a.name,
      description: a.description,
      rule: technicalRule(id, a),
      base: true,
      uses: [],
      operation: a,
    }
    byApi[id] = [tasks[id]]
  }
  for (const [id, t] of Object.entries(exceptions)) {
    const operation = apis[t.api]
    if (
      !operation ||
      operation.version !== t.apiVersion ||
      tasks[id] ||
      !t.rule?.trim() ||
      !t.name?.trim() ||
      !Number.isInteger(t.version) ||
      t.version < 1
    )
      throw Error('Invalid task definition ' + id)
    tasks[id] = { ...t, id, base: false, uses: [], operation }
    byApi[t.api].push(tasks[id])
  }
  const history = revisions(definitions, current, (proc) => {
    if (
      !Object.hasOwn(categories, proc.category) ||
      !Object.hasOwn(objects, proc.object) ||
      !Object.hasOwn(SYSTEMS, proc.system)
    )
      throw Error('Unresolved dimension ' + proc.id)
    return indexPlan(proc, apis, tasks, address)
  })
  const procs = Object.create(null)
  const procedures = []
  for (const plan of Object.values(history.published)) {
    const { proc, places } = plan
    procs[proc.id] = proc
    procedures.push(proc)
    byProc[proc.id] = places
    dependencies.push(...plan.dependencies)
    bindings.push(...plan.bindings)
    for (const place of places) {
      if (place.tid) tasks[place.tid].uses.push(place)
      placements.push(place)
      positions.set(place.key, place)
    }
  }
  const list = Object.values(tasks)
  for (const task of list) {
    task.pids = workflowsFor(task.uses)
    task.axes = axesFor(task.uses)
    task.search = [
      task.id,
      task.name,
      task.api,
      task.operation.service,
      task.operation.path,
      ...Object.keys(task.operation.inputs),
      ...Object.keys(task.operation.outputs),
      ...task.uses.map((x) => x.job.name),
    ]
      .join(' ')
      .toLowerCase()
  }
  return {
    history,
    procs,
    apis,
    tasks,
    list,
    byApi,
    byProc,
    placements,
    positions,
    bindings,
    dependencies,
    procedures,
  }
}
export const knowledge = buildKnowledge(ALL_PROCEDURES, APIS)
export const selectionFor = (pid, jid, index = knowledge) => index.positions.get(positionKey(pid, jid))
export const taskForProc = (pid, current, index = knowledge) => {
  const rows = index.byProc[pid]?.filter((r) => r.tid) || []
  return rows.find((x) => x.tid === current) || rows.find((x) => x.job.id === x.proc.entry) || rows[0]
}
// The same grouping rule feeds all three overviews. Counts of unique procedure
// revisions never double-count repeated calls to the same task in one procedure.
export function groupLens(index, lens, task, scope = {}) {
  const { groups, key } = lenses[lens]
  const all = index.procedures.filter((p) => inScope(p, scope))
  return groups.map((group) => {
    const procs = all.filter((p) => p[key] === group.id)
    const uses = task.uses.filter((x) => x.proc[key] === group.id && inScope(x.proc, scope))
    return { ...group, procs, uses, linked: workflowsFor(uses) }
  })
}
export const inScope = (p, scope) =>
  ['category', 'system', 'object'].every((k) => !scope[k] || scope[k] === 'all' || scope[k] === p[k])
export const scopeUses = (task, scope) => task.uses.filter((x) => inScope(x.proc, scope))
export const labelFor = (p) =>
  categories[p.category].name + ' · ' + p.system + ' · ' + objects[p.object].name
export const purposeName = (p) => categories[p.category]?.name
export const stepLabel = (x) => x.job.no + ' ' + x.job.name

// Rebuildable, directed property graph. Evidence links keep their reference;
// execution values remain in the separate snapshot and are never exported.
export function materialize(index = knowledge, run = exampleRun) {
  const nodes = [],
    edges = [],
    known = new Map(),
    edgeKeys = new Set()
  const add = (id, type, name, attrs = {}) => {
    if (known.has(id) || !terms[type]) throw Error('Duplicate or untyped node ' + id)
    nodes.push({ id, type, name, ...attrs })
    known.set(id, type)
  }
  const relate = (source, relation, target, evidence, attrs = {}) => {
    const id = [source, relation, target, attrs.role || '', attrs.input || '', attrs.output || ''].join('|')
    const rule = relations[relation]
    if (edgeKeys.has(id)) return
    if (!rule || known.get(source) !== rule.source || known.get(target) !== rule.target || !evidence)
      throw Error('Invalid edge ' + id)
    if (
      (relation === 'BINDS' || relation === 'CONSUMED') &&
      (known.get(attrs.input) !== 'input' || known.get(attrs.output) !== 'output')
    )
      throw Error('Unresolved port ' + id)
    if (relation === 'INVOLVES') attrs.basis = roleStatus(index, source, attrs.role) || 'scenario'
    edges.push({ id, source, relation, target, basis: rule.basis, evidence, ...attrs })
    edgeKeys.add(id)
  }
  for (const name of ['purpose', 'system', 'object'])
    for (const g of lenses[name].groups) add(name + ':' + g.id, name, g.name)
  for (const [id, op] of Object.entries(index.apis)) {
    const key = address.api(id, op)
    add(key, 'api', op.name, {
      version: op.version,
      operationId: id,
      service: op.service,
      serviceId: serviceKey(id, op),
      method: op.method,
      path: op.path,
    })
    for (const side of ['input', 'output']) {
      for (const [keyName, f] of Object.entries(op[side + 's'])) {
        const port = address.field(id, op, keyName, side)
        add(port, side, f.name, {
          key: keyName,
          dataType: f.type,
          ...portAddress(id, side, keyName, index.apis),
        })
        relate(key, side === 'input' ? 'HAS_INPUT' : 'HAS_OUTPUT', port, key + '.' + side + 's.' + keyName)
      }
    }
  }
  for (const t of index.list) {
    add(address.task(t), 'task', t.name, {
      version: t.version,
      mode: t.base ? 'default' : 'explicit',
      criterion: t.rule,
    })
    relate(
      address.task(t),
      'CALLS',
      address.api(t.api, t.operation),
      t.base ? 'operation_id + version' : 'task_definition.api',
      { basis: t.base ? 'derived' : 'scenario' },
    )
  }
  for (const p of index.procedures) {
    const id = address.procedure(p)
    add(id, 'workflow', p.name, {
      workflowId: p.id,
      version: p.version,
      hash: index.history.published[p.id].hash,
      ...limits(p),
    })
    for (const purpose of new Set([p.category, ...(p.purposes || [])])) {
      const primary = purpose === p.category
      relate(id, 'CLASSIFIED_AS', 'purpose:' + purpose, id + (primary ? '.category' : '.purposes'), {
        primary,
      })
    }
    relate(id, 'MANAGED_BY', 'system:' + p.system, id + '.system_id')
    relate(id, 'ABOUT', 'object:' + p.object, id + '.object', { basis: 'scenario' })
    for (const [i, s] of p.stages.entries()) {
      const stage = address.stage(p, s.id)
      add(stage, 'stage', s.name, { order: i + 1 })
      relate(id, 'HAS_STAGE', stage, id + '.stages.' + s.id)
    }
    for (const x of index.byProc[p.id]) {
      add(x.id, 'position', x.job.name, {
        order: x.job.no,
        jobId: x.job.id,
        manual: !x.tid,
        criterion: x.criterion,
        inputs: x.inputs.map(({ key, ref }) => ({ name: key, source: ref.kind })),
      })
      relate(address.stage(p, x.job.stage), 'HAS_POSITION', x.id, x.id + '.parent')
      if (x.tid)
        relate(
          x.id,
          'USES_TASK',
          address.task(index.tasks[x.tid]),
          x.id + (x.job.task ? '.task' : '.api_binding'),
          { basis: x.job.task && x.job.task !== x.job.api ? 'scenario' : 'derived' },
        )
    }
  }
  for (const { from, to, evidence } of index.dependencies)
    relate(from.id, 'PRECEDES', to.id, to.id + '.' + evidence[0].ref, {
      basis: evidence[0].source,
      origins: evidence,
    })
  const pin = (x, key, kind) => address.field(x.job.api, index.apis[x.job.api], key, kind)
  for (const { from, to, input, output, check } of index.bindings) {
    relate(from.id, 'BINDS', to.id, to.id + '.api_binding.inputs.' + input + '.result', {
      confirmed: true,
      semantic: check.status,
      output: pin(from, output, 'output'),
      input: pin(to, input, 'input'),
    })
  }
  if (run) {
    const owner = index.history.published[run.procedure.id]
    if (!owner || owner.hash !== stamp(run.procedure))
      throw Error('회차의 게시본과 그래프의 기준이 다릅니다.')
    const rid = 'run:' + run.id
    add(rid, 'run', run.procedure.name + ' #' + run.id.replace(/^R/, ''), { example: true })
    relate(rid, 'SNAPSHOT_OF', address.procedure(run.procedure), rid + '.snapshot')
    for (const call of run.calls) {
      const aid = address.attempt(run.id, call.key)
      const here = selectionFor(run.procedure.id, call.id, index)
      if (
        !here ||
        here.job.api !== call.job.api ||
        address.procedure(here.proc) !== address.procedure(run.procedure)
      )
        throw Error('Unresolved snapshot ' + aid)
      add(aid, 'attempt', call.job.name + ' ' + call.attempt + '차', {
        attempt: call.attempt,
        time: call.time,
        resultRef: stamp(call.outputs),
      })
      relate(rid, 'HAS_ATTEMPT', aid, rid + '.attempts.' + call.key)
      relate(aid, 'EXECUTES', here.id, aid + '.job_id')
      for (const i of call.inputs.filter((i) => i.producer)) {
        const origin = selectionFor(run.procedure.id, i.producer.id, index)
        const input = here.inputs.find((f) => f.key === i.name)
        if (
          !origin ||
          !input ||
          input.from !== origin ||
          input.ref.key !== i.ref.key ||
          i.producer !== run.byKey.get(i.ref.from) ||
          i.producer.outputs[i.ref.key] !== i.value
        )
          throw Error('수신 입력과 확정 결과의 출처가 일치하지 않습니다.')
        relate(
          address.attempt(run.id, i.producer.key),
          'CONSUMED',
          aid,
          aid + '.snapshot.argument_sources.' + i.name,
          {
            resultRef: stamp(i.producer.outputs),
            output: pin(origin, i.ref.key, 'output'),
            input: pin(here, i.name, 'input'),
          },
        )
      }
    }
  }
  if (index.procedures.length) addBusiness(index, run, address, add, relate)
  extend(index, address, add, relate, known)
  return {
    schema: 'ees-workflow-63.1',
    synthetic: true,
    terms,
    verbs,
    relations,
    evidenceTypes,
    nodes,
    edges,
  }
}
let snapshot
export const graphSnapshot = () => (snapshot ||= materialize())
