import test from 'node:test'
import assert from 'node:assert/strict'
import { APIS, ALL_PROCEDURES, PROCEDURES, flatten } from './model.js'
import { newRegistration, registrationPreview } from './draft.js'
import {
  knowledge as k,
  address,
  buildKnowledge,
  exampleRun,
  groupLens,
  materialize,
  graphSnapshot,
  selectionFor,
  variants,
  byPurpose,
  workflowsFor,
  scopeUses,
  inScope,
  selectPlace,
  taskForProc,
  tasksFor,
  terms,
  relations,
  evidenceTypes,
} from './knowledge.js'
const { nodes, edges } = graphSnapshot()
const index = new Map(nodes.map((n) => [n.id, n]))
const edgesOf = (kind) => edges.filter((e) => e.relation === kind)
const byType = (name) => nodes.filter((n) => n.type === name)
const editShift = (edit) => {
  const p = structuredClone(PROCEDURES.shift)
  const alert = p.stages[1].jobs.find((j) => j.id === 'alert')
  edit(p, alert)
  return buildKnowledge({ shift: p }, APIS)
}
test('the three independent classifications each partition 300 published revisions', () => {
  for (const [key, expected] of Object.entries({
    purpose: [68, 154, 78],
    system: [100, 100, 100],
    object: [120, 100, 80],
  })) {
    const groups = groupLens(k, key, k.tasks.alarm)
    assert.deepEqual(
      groups.map((x) => x.procs.length),
      expected,
    )
    assert.equal(new Set(groups.flatMap((x) => x.procs)).size, 300)
    assert.equal(new Set(groups.flatMap((x) => x.uses)).size, 3)
  }
  const scope = { category: 'setup', system: 'MES', object: 'process' }
  assert.deepEqual(
    scopeUses(k.tasks.alarm, scope).map((x) => x.key),
    ['transfer~alert'],
  )
  for (const group of groupLens(k, 'system', k.tasks.alarm, scope)) {
    assert(group.procs.every((p) => inScope(p, scope)))
    assert(group.uses.every((x) => group.procs.includes(x.proc)))
  }
  assert.deepEqual(
    groupLens(k, 'purpose', k.tasks.shared_shift).map((g) => g.linked.length),
    [57, 129, 64],
  )
})
test('same operation and version share a default task with three independent bindings and one exception', () => {
  const [base, special] = tasksFor('alarm')
  assert(base.base && !special.base)
  assert.equal(base.operation, special.operation)
  assert.notEqual(base.rule, special.rule)
  assert.deepEqual(special.pids, ['anomaly'])
  assert.deepEqual(
    byPurpose(base.uses).map((g) => [g.id, g.uses[0].proc.id]),
    [
      ['setup', 'transfer'],
      ['ops', 'shift'],
      ['incident', 'incident'],
    ],
  )
  assert.equal(new Set(base.uses.map((x) => x.job.name)).size, 3)
  assert.equal(new Set(base.uses.map((x) => x.id)).size, 3)
  const setup = selectionFor('transfer', 'alert'),
    ops = selectionFor('shift', 'alert'),
    incident = selectionFor('incident', 'alert')
  assert.deepEqual(
    [setup, ops, incident].map((x) => x.inputs.map((i) => i.ref.kind)),
    [
      ['result', 'constant'],
      ['result', 'result'],
      ['user', 'constant'],
    ],
  )
  assert.deepEqual(
    [setup, ops, incident].map((x) => x.consumers.length),
    [0, 2, 1],
  )
  assert.deepEqual(
    ops.consumers.map((c) => [c.key, c.input]),
    [
      ['alarmId', 'alarmId'],
      ['alarmCode', 'code'],
    ],
  )
  assert.equal(ops.inputs[1].from.job.id, 'base')
  assert.equal(ops.inputs[1].ref.key, 'minLevel')
  assert.equal(setup.inputs[0].from.proc.id, 'transfer')
  assert.equal(incident.inputs[0].from, undefined)
})
test('reusing one task forty times in one procedure is distinct from sharing it with forty procedures', () => {
  assert.equal(k.list.length, 501)
  assert.equal(k.list.filter((t) => t.pids.length > 1).length, 207)
  assert.equal(k.placements.length, 3000)
  assert.equal(k.positions.size, 3000)
  assert.equal(k.placements.filter((x) => !x.tid).length, 930)
  assert.equal(k.placements.filter((x) => x.tid).length, 2070)
  const repeated = k.tasks.pm
  assert.deepEqual(workflowsFor(repeated.uses), ['regular'])
  assert.equal(repeated.uses.length, 40)
  assert.equal(selectPlace(repeated, 'regular~maint39').job.no, '40.1')
  assert.equal(taskForProc('regular', 'pm'), repeated.uses[0])
  assert.equal(new Set(repeated.uses.map((x) => x.id)).size, 40)
  assert.equal(k.tasks.shared_shift.pids.length, 250)
  assert.equal(k.tasks.shared_shift.uses.length, 250)
  assert(k.procedures.every((p) => taskForProc(p.id)))
})
test('a manual prerequisite alone never creates a value binding, and a read alone never invents a prerequisite', () => {
  const alarm = selectionFor('transfer', 'alert')
  assert.equal(alarm.consumers.length, 0)
  assert(edgesOf('PRECEDES').some((e) => e.source === alarm.id && e.target.endsWith(':record')))
  assert(!edgesOf('BINDS').some((e) => e.source === alarm.id))
  const prep = selectionFor('shift', 'prep')
  assert(!edgesOf('USES_TASK').some((e) => e.source === prep.id))
  assert(edgesOf('PRECEDES').some((e) => e.source === prep.id))
  assert(!edgesOf('PRECEDES').some((e) => e.source.endsWith(':eq')))
  assert.equal(edgesOf('PRECEDES').length, 4)
  assert.equal(edgesOf('BINDS').length, 2019)
  for (const b of k.bindings) {
    assert.equal(b.from.proc, b.to.proc)
    const ref = b.to.job.inputs[b.input]
    assert.equal(ref.job, b.from.job.id)
    assert.equal(ref.key, b.output)
    assert(
      b.from.consumers.some((c) => c.input === b.input && c.key === b.output && c.to.id === b.to.job.id),
    )
  }
})
test('different operation identifiers, revisions or placement revisions never merge by name or path', () => {
  const a = APIS.alarm
  const mock = buildKnowledge({}, { alarm: a, alias: { ...a } }, {})
  assert.equal(mock.list.length, 2)
  assert.notEqual(address.task(mock.tasks.alarm), address.task(mock.tasks.alias))
  const changed = buildKnowledge({}, { alarm: { ...a, version: 2 } }, {})
  assert.notEqual(address.task(mock.tasks.alarm), address.task(changed.tasks.alarm))
  assert.notEqual(address.api('alarm', a), address.api('alarm', changed.apis.alarm))
  const old = selectionFor('shift', 'alert')
  const rev = editShift((p) => p.version++)
  const current = selectionFor('shift', 'alert', rev)
  assert.notEqual(old.id, current.id)
  assert.equal(old.tid, current.tid)
  assert.throws(() => materialize(rev, exampleRun), /Invalid edge|snapshot/)
})
test('invalid identities, dimensions and field references are rejected', () => {
  const spec = variants.watchAlarm
  assert.throws(() => buildKnowledge({}, APIS, { watchAlarm: { ...spec, apiVersion: 42 } }), /Invalid task/)
  assert.throws(() => buildKnowledge({}, APIS, { watchAlarm: { ...spec, rule: '' } }), /Invalid task/)
  assert.throws(() => buildKnowledge({}, APIS, { alarm: spec }), /Invalid task/)
  assert.throws(() => editShift((p) => (p.object = 'unverified')), /dimension/)
  assert.throws(() => editShift((_, j) => (j.id = 'eq')), /Duplicate position/)
  for (const invalid of [
    { task: 'state' },
    { taskVersion: 99 },
    { apiVersion: 99 },
    { task: 'unknown' },
    { api: undefined, task: 'alarm' },
  ]) {
    assert.throws(() => editShift((_, j) => Object.assign(j, invalid)), /Unknown task binding/)
  }
  assert.throws(() => editShift((_, j) => (j.deps = ['events'])), /dependency/)
  assert.throws(() => editShift((_, j) => (j.inputs.extra = { kind: 'user' })), /Unexpected input/)
  assert.throws(() => editShift((_, j) => delete j.inputs.level), /Missing input/)
  assert.throws(() => editShift((_, j) => (j.inputs.level.kind = 'guess')), /Unknown input source/)
  for (const [job, key] of [
    ['events', 'alarmId'],
    ['eq', 'doesNotExist'],
    ['prep', 'model'],
    ['alert', 'alarmCode'],
  ]) {
    assert.throws(
      () => editShift((_, j) => (j.inputs.level = { kind: 'result', job, key })),
      /Invalid source/,
    )
  }
  const incompatible = structuredClone(APIS)
  incompatible.alarm.inputs.level.type = 'integer'
  assert.throws(() => buildKnowledge({ shift: PROCEDURES.shift }, incompatible), /Invalid source/)
})
test('all directed edges have unique endpoints of the declared kinds, traceable evidence and port identities', () => {
  assert.equal(nodes.length, 10953)
  assert.equal(edges.length, 15152)
  assert.equal(nodes.length, index.size)
  assert.equal(new Set(edges.map((e) => e.id)).size, edges.length)
  assert.deepEqual(new Set(nodes.map((n) => n.type)), new Set(Object.keys(terms)))
  assert.deepEqual(new Set(edges.map((e) => e.relation)), new Set(Object.keys(relations)))
  assert.equal(byType('stage').length, 938)
  assert.equal(byType('input').length, 793)
  assert.equal(byType('output').length, 4904)
  assert.equal(byType('attempt').length, 7)
  for (const e of edges) {
    const spec = relations[e.relation]
    assert.equal(index.get(e.source).type, spec.source)
    assert.equal(index.get(e.target).type, spec.target)
    assert(e.evidence && evidenceTypes[e.basis])
    if (['BINDS', 'CONSUMED'].includes(e.relation)) {
      assert.equal(index.get(e.output).type, 'output')
      assert.equal(index.get(e.input).type, 'input')
      assert.equal(index.get(e.output).dataType, index.get(e.input).dataType)
    }
  }
})
test('the same two retries have distinct confirmed data consumers', () => {
  const key = (id) => address.attempt('R041', id)
  const history = edgesOf('CONSUMED')
  assert.equal(history.length, 8)
  const first = history.filter((e) => e.source === key('alert/1'))
  const next = history.filter((e) => e.source === key('alert/2'))
  assert.deepEqual(
    first.map((e) => [e.target, e.output, e.input]),
    [[key('events/1'), 'output:alarm@1:alarmId', 'input:history@1:alarmId']],
  )
  assert.deepEqual(
    next.map((e) => [e.target, e.output, e.input]),
    [[key('action/1'), 'output:alarm@1:alarmCode', 'input:guide@1:code']],
  )
  assert.equal(
    edgesOf('EXECUTES').filter((e) => e.target === address.position(PROCEDURES.shift, 'alert')).length,
    2,
  )
})
test('a rebuilt projection is deterministic, serializable, and independent of execution payloads', () => {
  const json = JSON.stringify(graphSnapshot())
  assert.equal(JSON.stringify(materialize(buildKnowledge(ALL_PROCEDURES, APIS))), json)
  assert.equal(JSON.parse(json).nodes.length, nodes.length)
  for (const value of ['AL-2048', 'AL-2056', 'W310', 'EQP-1042', 'FAB-01', 'PM-820', 'CRIT', 'WARN'])
    assert(!json.includes(value))
  const definition = materialize(k, null)
  assert(!definition.nodes.some((n) => n.type === 'attempt' || n.type === 'run'))
  assert(!definition.edges.some((e) => e.relation === 'CONSUMED'))
})
test('registration preview uses the same contracts as the graph without changing published usage', () => {
  const form = newRegistration()
  const existing = registrationPreview(form, false, true)
  assert.equal(existing.previous, 3)
  assert.equal(existing.task.id, 'alarm')
  assert.equal(existing.job.api, 'alarm')
  assert.equal(flatten(existing.proc).length, 1)
  assert.equal(existing.graph.edges.filter((e) => e.relation === 'USES_TASK').length, 1)
  assert.equal(registrationPreview(form, true, false).tasks.length, 1)
  const special = registrationPreview({ ...form, variant: true }, true, true)
  assert.equal(special.task.base, false)
  assert.equal(special.tasks.length, 2)
  assert.equal(special.api, form.operation)
  assert.equal(special.job.task, special.task.id)
  assert.equal(k.tasks.alarm.uses.length, 3)
  assert(!k.tasks[form.operation])
  for (const invalid of [
    { operation: 'alarm' },
    { operation: 'constructor' },
    { path: 'https://example.test' },
    { input: 'a.b' },
    { output: '' },
    { variant: true, criterion: ' ' },
  ])
    assert(registrationPreview({ ...form, ...invalid }, true, false).error)
})
