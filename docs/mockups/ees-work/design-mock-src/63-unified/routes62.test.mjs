import test from 'node:test'
import assert from 'node:assert/strict'
import { address, graphSnapshot, knowledge as k } from './knowledge.js'
import { guideFor } from './guide/guide.js'
import { dispatch, link, related, ruleFor, rulesFor, rules } from './model/business.js'
import { AREAS } from './model/plant.js'
import { decisionFor } from './simulation.js'

test('Each conditional handoff starts at one explicit manual decision and has a published receiver', () => {
  const identifiers = new Set()
  for (const rule of rules) {
    const { id, from, job, to, condition, meaning } = rule
    assert.ok(k.procs[from] && k.procs[to], id)
    assert.notEqual(from, to, id)
    const trigger = k.history.published[from].local.get(job)
    assert.ok(trigger && !trigger.job.api, id)
    assert.ok(condition.trim() && meaning.trim(), id)
    assert.ok(id && !identifiers.has(id), 'Duplicate rule ' + id)
    identifiers.add(id)
    assert.ok(Number.isInteger(rule.version) && rule.version > 0)
    assert.equal(rule.fromVersion, k.procs[from].version)
    assert.equal(rule.toVersion, k.procs[to].version)
    assert.equal(ruleFor(from, to, id), rule)
    assert.ok(guideFor(from).gates.includes(rule))
    assert.ok(guideFor(to).incoming.includes(rule))
    const run = { plan: k.history.published[from], type: 'current' }
    assert.equal(decisionFor(run, job), rule)
    assert.equal(decisionFor({ ...run, type: 'preview' }, job), undefined)
  }
})

test('Parallel rules require their own ids and may pin different revisions of either procedure', () => {
  const base = ruleFor('shift', 'incident')
  const extra = link('shift', 'recheck', 'incident', '반복 발생', '이전 교대 이력을 전달합니다.', {
    id: 'shift-repeat',
    version: 2,
    fromVersion: 2,
    toVersion: 4,
  })
  const registry = [base, extra]
  assert.deepEqual(rulesFor('shift', 'incident', registry), registry)
  assert.equal(ruleFor('shift', 'incident', undefined, registry), undefined)
  assert.equal(ruleFor('shift', 'incident', 'shift-repeat', registry), extra)
  assert.deepEqual([extra.version, extra.fromVersion, extra.toVersion], [2, 2, 4])
  assert.deepEqual([base.id, base.version, base.fromVersion, base.toVersion], ['shift-incident', 1, 3, 5])
})

test('All daily checks have a path, each area has internal and external handoffs, and gaps stay visible', () => {
  const daily = k.procedures.filter((p) => p.area === 'ems1')
  assert.equal(daily.length, 20)
  for (const proc of daily) assert.ok(related(proc.id).length, proc.id)
  for (const id of Object.keys(AREAS)) {
    const source = (r) => k.procs[r.from].area === id
    const target = (r) => k.procs[r.to].area === id
    assert.ok(
      rules.some((r) => source(r) && target(r)),
      id,
    )
    assert.ok(
      rules.some((r) => source(r) !== target(r)),
      id,
    )
  }
  assert.equal(ruleFor('work009', 'work010').job, 'review')
  assert.equal(ruleFor('work009', 'work088').job, 'finish')
  assert.equal(ruleFor('work010', 'work009'), undefined)
  assert.equal(ruleFor('work009', 'work011'), undefined)
  assert.deepEqual(related('work292'), [])
})

test('Only declared gates join procedure revisions and a proposed route never creates a receipt', () => {
  const g = graphSnapshot()
  const gates = g.nodes.filter((x) => x.type === 'gate')
  const choices = g.edges.filter((x) => x.relation === 'ASSESSES')
  const starts = g.edges.filter((x) => x.relation === 'MAY_START')
  assert.equal(gates.length, rules.length)
  assert.equal(choices.length, rules.length)
  assert.equal(starts.length, rules.length)
  for (const r of rules) {
    const id = 'gate:' + r.id
    const gate = gates.find((gate) => gate.id === id)
    assert.equal(gate?.name, r.condition)
    assert.deepEqual(
      [gate.version, gate.fromVersion, gate.toVersion],
      [r.version, r.fromVersion, r.toVersion],
    )
    assert.equal(choices.find((e) => e.target === id)?.source, address.position(k.procs[r.from], r.job))
    assert.equal(starts.find((e) => e.source === id)?.target, address.procedure(k.procs[r.to]))
  }
  const observed = g.edges.filter((x) => x.relation === 'EVALUATES')
  assert.deepEqual(
    observed.map((e) => e.target),
    ['gate:' + dispatch],
  )
  assert.equal(g.edges.filter((x) => x.relation === 'RECEIVED_AS').length, 1)
})
