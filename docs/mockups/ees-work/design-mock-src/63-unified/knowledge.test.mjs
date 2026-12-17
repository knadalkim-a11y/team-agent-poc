import test from 'node:test'
import assert from 'node:assert/strict'
import {
  knowledge as k,
  graphSnapshot,
  materialize,
  buildKnowledge,
  address,
  exampleRun,
} from './knowledge.js'
import {
  compatibility,
  meaning,
  actionFor,
  portAddress,
  rolesAt,
  subjectEvidence,
  topicAt,
} from './semantics.js'
import { scopeOf, scopes } from './scopes.js'
import {
  fieldImpact,
  origins,
  examples,
  publishedOnly,
  visibleGraph,
  otherVersions,
  oldPlan,
  actualPlan,
  versionFor,
} from './evidence.js'
import { stamp, ordered } from './plans.js'
import { opening, catalogue, validate, changeTask, manual, removeJob, choices } from './editor.js'
import { template, operationOf, toValue } from './operation.js'
import {
  begin,
  status,
  inputsFor,
  rehearse,
  confirm,
  complete,
  fill,
  selectResult,
  practice,
  amend,
} from './simulation.js'

const current = k.history.published.shift
const copy = (value) => structuredClone(value)
const rows = (g, key) => g.edges.filter((e) => e.relation === key)
const count = (g, key) => g.nodes.filter((n) => n.type === key).length
const plan = (p) => buildKnowledge([p], k.apis).history.published[p.id]

test('every published placement has a stable versioned identity, a criterion and an explicit area', () => {
  assert.equal(k.procedures.length, 300)
  assert.equal(k.placements.length, 3000)
  assert.equal(k.positions.size, k.history.positions.size)
  assert.equal(scopeOf.size, 300)
  assert.equal(Object.keys(scopes).length, 83)
  assert.equal(Object.values(scopes).flat().length, 300)
  assert.equal(k.placements.filter((p) => !p.tid).length, 930)
  for (const p of k.placements) {
    assert.ok(scopeOf.get(p.proc.id).startsWith(p.proc.area + '_'))
    assert.equal(k.history.positions.get(p.id), p)
    assert.equal(k.positions.get(p.key), p)
    assert.ok(p.id.includes('@' + p.proc.version + ':'))
    assert.ok(p.criterion?.trim() && p.criterion !== p.job.description)
    assert.doesNotMatch(p.criterion, /API의 응답을 확인하면/)
    assert.equal(p.requirements.length, new Set(p.requirements.map((x) => x.from)).size)
  }
  assert.equal(k.bindings.length, 2019)
  assert.equal(k.dependencies.length, 3506)
  assert.ok(k.bindings.every((b) => b.check.status === 'verified'))
  assert.equal(current.local.get('alert').deps.length, 1)
  assert.equal(current.local.get('alert').requirements.length, 3)
  assert.equal(current.local.get('prep').consumers.length, 0)
})
test('explicit pointer selects the current revision and archived receipts survive a switch', () => {
  const old = copy(oldPlan.proc),
    now = copy(current.proc)
  const index = buildKnowledge([now, old, copy(old)], k.apis, {}, { shift: 2 })
  assert.equal(index.procs.shift.version, 2)
  assert.equal(index.history.versions.size, 2)
  assert.equal(index.history.positions.size, 24)
  assert.equal(index.positions.size, 12)
  assert.equal(index.bindings.length, 5)
  assert.equal(index.history.versions.get('shift@3').bindings.length, 6)
  assert.equal(versionFor(copy(examples.R040)), oldPlan)
  assert.equal(versionFor(copy(examples.R041)), actualPlan)
  assert.equal(origins(examples.R040, examples.R040.calls[0])[0].kind, 'user')
  assert.throws(() => buildKnowledge([old, now], k.apis), /게시/)
  assert.throws(() => buildKnowledge([old, now], k.apis, {}, { shift: 9 }), /publication/)
  assert.throws(
    () => buildKnowledge([now, { ...now, name: 'changed' }], k.apis, {}, { shift: 3 }),
    /Conflicting/,
  )
  assert.equal(buildKnowledge([old, now], k.apis, {}, { shift: null }).placements.length, 0)
  assert.throws(() => materialize(index, exampleRun), /게시본/)
  const changed = copy(examples.R041)
  changed.procedure.name += '!'
  assert.throws(() => versionFor(changed), /일치/)
  assert.throws(() => materialize(k, changed), /게시본/)
})
test('one API may have several criteria and many positions without becoming one shared business action', () => {
  assert.equal(Object.keys(k.apis).length, 500)
  assert.equal(k.list.length, 501)
  const uses = k.byApi.alarm.flatMap((x) => x.uses)
  assert.equal(uses.length, 4)
  assert.equal(new Set(uses.map((x) => x.criterion)).size, 4)
  assert.equal(k.byApi.alarm.length, 2)
  assert.equal(actionFor(uses.find((x) => x.job.task)), 'assess')
  assert.equal(actionFor(current.local.get('alert')), 'read')
  assert.equal(actionFor(current.local.get('record')), 'record')
  assert.equal(k.tasks.pm.uses.length, 40)
  assert.equal(k.tasks.pm.pids.length, 1)
  assert.equal(k.tasks.shared_shift.pids.length, 250)
  const altered = copy(current.proc)
  altered.stages[0].jobs[1].apiVersion = 91
  assert.throws(() => plan(altered), /Unknown task/)
})
test('inherited stage gates expand, duplicate evidence is coalesced, order is independent and cycles are rejected', () => {
  const p = copy(current.proc)
  p.stages[1].deps = ['s0']
  p.stages[1].jobs[1].deps = ['prep', 'eq', 'eq']
  p.stages.reverse()
  const r = plan(p)
  const alert = r.local.get('alert')
  assert.equal(alert.requirements.length, 3)
  const eq = alert.requirements.find((x) => x.from.job.id === 'eq')
  assert.deepEqual(
    eq.evidence.map((x) => x.source),
    ['definition', 'inherited', 'binding'],
  )
  assert.ok(r.places.indexOf(eq.from) > r.places.indexOf(alert))
  assert.ok(r.order.indexOf(eq.from) < r.order.indexOf(alert))
  assert.equal(r.bindings.length, 6)
  p.stages.at(-1).deps = ['s1']
  assert.throws(() => plan(p), /순환/)
  const inherited = copy(current.proc)
  inherited.stages[0].deps = ['events']
  assert.throws(() => plan(inherited), /순환/)
})
test('branch joins scale with jobs and dependencies, independent of the number of paths', () => {
  const n = 180
  const chain = Array.from({ length: n }, () => [{ requirements: [] }, { requirements: [] }])
  for (let i = 1; i < n; i++)
    for (const t of chain[i]) t.requirements = chain[i - 1].map((from) => ({ from }))
  assert.equal(ordered(chain.flat().reverse()).length, 360)
  chain[0][1].requirements = [{ from: chain.at(-1)[0] }]
  assert.throws(() => ordered(chain.flat()), /순환/)
})
test('wire names, field scope and units are checked separately from primitive type', () => {
  assert.equal(compatibility('alarm', 'alarmId', 'history', 'alarmId').status, 'verified')
  assert.equal(compatibility('alarm', 'alarmCode', 'guide', 'code').status, 'verified')
  assert.equal(compatibility('equipment', 'equipmentId', 'history', 'alarmId').status, 'blocked')
  assert.equal(compatibility('alarm', 'alarmCode', 'history', 'alarmId').status, 'blocked')
  assert.equal(compatibility('state', 'state', 'history', 'alarmId').status, 'review')
  assert.equal(
    compatibility('ems1_assets_3_readings', 'reading', 'ems1_assets_2_checks_1', 'value').status,
    'blocked',
  )
  assert.equal(meaning('alarm', 'output', 'alarmId', 2), undefined)
  const apis = {
    A: { outputs: { x: { type: 'number', unit: '°C', path: 'v' } }, result_path: '$.rows' },
    B: { inputs: { y: { type: 'number', unit: 'K', in: 'query', wire_name: 'reading' } } },
  }
  assert.match(compatibility('A', 'x', 'B', 'y', apis).message, /단위/)
  assert.deepEqual(portAddress('A', 'output', 'x', apis), { resultPath: '$.rows', path: 'v' })
  assert.deepEqual(portAddress('B', 'input', 'y', apis), { location: 'query', wire: 'reading' })
  const wrong = copy(current.proc)
  wrong.stages[1].jobs[2].inputs.alarmId = { kind: 'result', job: 'eq', key: 'equipmentId' }
  assert.throws(() => plan(wrong), /서로 다른/)
})
test('role evidence belongs to its revision, including distinct roles of a single topic', () => {
  assert.equal(subjectEvidence(current.proc)[0].status, 'reviewed')
  assert.equal(subjectEvidence(k.procs.work009)[0].status, 'reviewed')
  assert.equal(subjectEvidence(k.procs.work008)[0].status, 'candidate')
  const p = copy(current.proc)
  p.scopes = [
    { id: 'equipment', role: '가동 대상' },
    { id: 'equipment', role: '비교 설비' },
  ]
  const index = buildKnowledge([p], k.apis)
  const graph = materialize(index, null)
  assert.equal(rows(graph, 'INVOLVES').length, 2)
  const eq = index.history.published.shift.local.get('eq')
  assert.equal(topicAt(eq), undefined)
  eq.job.role = '비교 설비'
  assert.equal(topicAt(eq).role, '비교 설비')
})
test('A human or a service can assess information and each has a specific role', () => {
  for (const place of k.placements) {
    assert.ok(rolesAt(place).length, place.id)
    assert.notEqual(actionFor(place), 'unspecified', place.id)
    if (place.job.id === 'compare') {
      assert.equal(actionFor(place), 'assess')
      assert.equal(topicAt(place).id, 'assessment')
    }
    if (place.job.id === 'owner') assert.equal(topicAt(place).id, 'team')
  }
  const recheck = current.local.get('recheck')
  assert.equal(actionFor(recheck), 'assess')
  assert.equal(topicAt(recheck).id, 'alarm')
  assert.equal(topicAt({ proc: current.proc, job: { id: 'other', api: 'alarm' } }), undefined)
  assert.deepEqual(rolesAt({ ...recheck, job: { ...recheck.job, roles: [] } }), [])
  const review = k.history.published.work006.local.get('review')
  assert.equal(actionFor(review), 'replace')
  assert.deepEqual(
    rolesAt(review).map((t) => t.id),
    ['jig', 'assessment'],
  )
  assert.equal(k.procs.work006.standardId, k.procs.work014.standardId)
  assert.notEqual(k.procs.work006.sampleTargetId, k.procs.work014.sampleTargetId)
  assert.deepEqual(k.procs.work006.purposes, ['ops', 'setup', 'incident'])
})
test('the receiver consumes the exact attempt and output, never the current result of the same operation', () => {
  const r = examples.R041
  const first = origins(r, r.byKey.get('events/1'))[0]
  const second = origins(r, r.byKey.get('action/1'))[0]
  assert.deepEqual(
    [first.origin.key, first.value, first.latest.key, second.origin.key, second.value],
    ['alert/1', 'AL-2048', 'alert/2', 'alert/2', 'W310'],
  )
  assert.equal(first.hash, stamp(first.origin.outputs))
  const forged = copy(r)
  const input = forged.byKey.get('events/1').inputs[0]
  input.value = 'AL-2056'
  assert.throws(() => origins(forged, forged.byKey.get('events/1')), /일치/)
  assert.throws(() => materialize(k, forged), /일치/)
})
test('current graph has no orphan, untyped, duplicate or unreferenced relations, exports no execution values', () => {
  const g = graphSnapshot(),
    nodes = new Map(g.nodes.map((n) => [n.id, n]))
  assert.equal(nodes.size, g.nodes.length)
  assert.equal(g.edges.length, new Set(g.edges.map((e) => e.id)).size)
  assert.equal(count(g, 'stage'), 938)
  assert.equal(count(g, 'concept'), 205)
  assert.equal(count(g, 'service'), 22)
  assert.equal(rows(g, 'BINDS').length, 2019)
  assert.equal(rows(g, 'PRECEDES').length, 3506)
  assert.equal(rows(g, 'CONSUMED').length, 8)
  assert.equal(rows(g, 'REVIEW_FIELD').length, 1)
  assert.deepEqual([...new Set(g.edges.map((e) => e.relation))].sort(), Object.keys(g.relations).sort())
  for (const e of g.edges) {
    const rule = g.relations[e.relation]
    assert.equal(nodes.get(e.source)?.type, rule.source)
    assert.equal(nodes.get(e.target)?.type, rule.target)
    assert.ok(e.evidence && g.evidenceTypes[e.basis])
    if (e.input || e.output) {
      assert.equal(nodes.get(e.input)?.type, 'input')
      assert.equal(nodes.get(e.output)?.type, 'output')
    }
  }
  assert.doesNotMatch(JSON.stringify(g), /AL-2048|AL-2056|W310|EQP-1042|P-120/)
  assert.equal(stamp(g), stamp(materialize()))
})
test('field impact separates direct flows, later jobs, human review, unbound uses and historical proof', () => {
  const code = fieldImpact('alarm', 'alarmCode')
  assert.deepEqual(
    [code.uses.length, code.direct.length, code.read.length, code.actual.length, code.unbound.length],
    [4, 1, 1, 1, 3],
  )
  assert.equal(code.actual[0].value, 'W310')
  assert.equal(fieldImpact('alarm', 'alarmId').direct.length, 2)
  const eq = fieldImpact('equipment', 'equipmentId')
  assert.equal(eq.direct.length, 6)
  assert.equal(eq.follow.length, 2)
  const scopes = otherVersions(
    'alarm',
    'alarmCode',
    { draft: validate(opening('draft', true), catalogue()) },
    { t: practice() },
  )
  assert.equal(scopes.saved.length, 1)
  assert.equal(scopes.booked[0].links.length, 1)
  assert.equal(scopes.history[0].links.length, 0)
  assert.equal(scopes.trial[0].received.length, 0)
})
test('visibility precedes counting, including hidden operations, parent versions, attempts and field endpoints', () => {
  const denied = (x) => x !== address.procedure(k.procs.shift)
  const allowed = visibleGraph(denied)
  assert.ok(!allowed.nodes.some((n) => n.id.includes('shift@3') && !n.id.startsWith('api:')))
  assert.ok(!allowed.nodes.some((n) => n.id === 'run:R041' || n.id.startsWith('attempt:R041')))
  assert.equal(fieldImpact('alarm', 'alarmCode', denied).direct.length, 0)
  assert.equal(fieldImpact('alarm', 'alarmCode', (x) => x !== 'run:R041').actual.length, 0)
  assert.equal(
    fieldImpact('alarm', 'alarmCode', (x) => x !== 'output:alarm@1:alarmCode'),
    null,
  )
  const selected = visibleGraph((x) => x !== 'api:alarm@1')
  assert.ok(
    !selected.nodes.some((n) => n.id === 'position:shift@3:alert' || n.id === 'attempt:R041:alert/1'),
  )
  const definitions = visibleGraph(publishedOnly)
  assert.equal(rows(definitions, 'CONSUMED').length, 0)
  assert.equal(rows(definitions, 'BINDS').length, 2019)
  for (const graph of [definitions, allowed, selected]) {
    const ids = new Set(graph.nodes.map((x) => x.id))
    for (const e of graph.edges)
      assert.ok([e.source, e.target, e.input, e.output].filter(Boolean).every((id) => ids.has(id)))
  }
})
test('all current definitions can be edited in isolation, including a forty-stage procedure', () => {
  const resources = catalogue()
  for (const published of k.procedures) {
    const draft = opening(published.id)
    const res = validate(draft, resources)
    assert.ok(res.plan, JSON.stringify(res.issues))
    assert.equal(draft.version, published.version + 1)
    assert.equal(res.plan.bindings.length, k.history.published[published.id].bindings.length)
    assert.notEqual(res.plan.places[0].id, k.byProc[published.id][0].id)
  }
  assert.equal(opening('regular').stages.length, 40)
})
test('manual-first editing, safe deletion and multi-field draft registration', () => {
  const proc = opening()
  const cfg = template()
  cfg.variant = true
  cfg.outputs.push({
    key: 'alarmCode',
    type: 'string',
    name: '유형',
    example: 'W204',
    concept: 'code',
    unit: '',
  })
  const resources = catalogue({ form: cfg })
  const { tool } = resources
  assert.equal(tool.tasks.length, 2)
  assert.equal(tool.operation.outputs.temperature.example, 24.6)
  assert.equal(proc.stages[0].jobs[0].api, undefined)
  proc.stages[0].jobs.push(changeTask(manual('second'), tool.task))
  const result = validate(proc, resources)
  assert.equal(result.issues.length, 0)
  assert.equal(result.plan.local.get('second').criterion, cfg.criterion)
  assert.equal(k.apis[tool.api], undefined)
  const sample = opening('draft', true)
  const job = sample.stages[1].jobs[1]
  assert.equal(choices(k.apis, sample, job, 'equipmentId')[0].ref.job, 'job2')
  removeJob(sample, 'job2')
  assert.ok(validate(sample, catalogue()).issues.length > 0)
  assert.equal(job.inputs.equipmentId.job, '')
  assert.ok(operationOf({ ...cfg, operation: 'alarm' }).error)
  assert.ok(operationOf({ ...cfg, operation: 'constructor' }).error)
  assert.ok(operationOf({ ...cfg, path: 'https://invalid.example.org' }).error)
  assert.ok(operationOf({ ...cfg, inputs: [...cfg.inputs, ...cfg.inputs] }).error)
  assert.ok(toValue({ name: '수량', type: 'integer' }, '1.5').error)
})
test('practice distinguishes historical values, a failed lookup, reconfirmation, and frozen completion', () => {
  let r = practice()
  const before = status(r).states.get('events')
  assert.equal(before.status, 'review')
  assert.equal(before.row.inputs.alarmId, 'AL-2048')
  assert.equal(inputsFor(r, before.place)[0].value, 'AL-2056')
  assert.throws(() => confirm(r, 'events'))
  assert.throws(() => complete(r))
  r = rehearse(r, 'events', true)
  assert.equal(status(r).states.get('events').status, 'failure')
  r = confirm(rehearse(r, 'events'), 'events')
  const deliveries = r.rows.filter((t) => t.jid === 'events')
  assert.deepEqual(
    deliveries.map((t) => t.sources.alarmId.attempt),
    [1, 2, 2],
  )
  assert.equal(deliveries.at(-1).outputs.eventTime, '07:47')
  while (!status(r).canComplete) {
    const job = status(r).next.place.job
    if (!job.api) r = fill(r, job.id, { outcome: '이상 없음', note: '완료' })
    r = confirm(rehearse(r, job.id), job.id)
  }
  r = complete(r)
  assert.equal(r.done, true)
  assert.throws(() => rehearse(r, 'eq'))
  assert.equal(fill(r, 'eq', {}), r)
  assert.notEqual(begin(current, k.apis, 'practice', 1).id, r.id)
})
test('inputs carry the exact confirmed selection even for equal values, changes propagate until reviewed', () => {
  let run = begin(current)
  assert.throws(() => rehearse(run, 'alert'), /선행/)
  run = rehearse(run, 'eq')
  assert.throws(() => confirm(run, 'eq'), /선택/)
  assert.throws(() => selectResult(run, 'eq', 99))
  run = confirm(selectResult(run, 'eq', 1), 'eq')
  run = confirm(rehearse(run, 'base'), 'base')
  run = confirm(rehearse(run, 'run'), 'run')
  run = confirm(rehearse(fill(run, 'prep', { note: '기록', outcome: '이상 없음' }), 'prep'), 'prep')
  run = confirm(rehearse(run, 'alert'), 'alert')
  run = confirm(rehearse(run, 'events'), 'events')
  const old = run
  run = confirm(selectResult(amend(run, 'eq'), 'eq', 2), 'eq')
  assert.equal(status(run).review.length, 3)
  const s = status(run).states.get('base')
  assert.equal(s.status, 'confirmed')
  assert.equal(s.retained[0].reason, 'model')
  const latest = inputsFor(run, s.place)[0]
  assert.equal(s.row.inputs.model, latest.value)
  assert.equal(s.row.sources.model.selected, 1)
  assert.equal(latest.source.selected, 2)
  assert.equal(latest.source.correctedFrom, 1)
  assert.equal(status(old).review.length, 0)
  assert.throws(() => rehearse(run, 'events'))
})

test('a human handoff judgment is local to an attempt and does not start another workflow', () => {
  let source = practice()
  for (const job of ['events', 'action']) source = confirm(rehearse(source, job), job)
  source = confirm(
    rehearse(fill(source, 'record', { outcome: '조치 필요', note: '경보 확인' }), 'record'),
    'record',
  )
  const run = rehearse(
    fill(source, 'recheck', { decision: '해당', outcome: '조치 필요', note: '교대 전 확인' }),
    'recheck',
  )
  const row = run.rows.at(-1)
  assert.equal(row.outputs.handoff, '긴급 대응 필요 · 해당')
  assert.equal(row.confirmed, false)
  assert.equal(run.rows.length, source.rows.length + 1)
  assert.equal(run.plan, current)
})
