import test from 'node:test'
import assert from 'node:assert/strict'
import { address, graphSnapshot, knowledge as k } from './knowledge.js'
import { guideFor } from './guide/guide.js'
import { dispatch, related, ruleFor, rules } from './model/business.js'
import { AREAS } from './model/plant.js'
import { decisionFor } from './simulation.js'

test('Each conditional handoff starts at one explicit manual decision and has a published receiver', () => {
  const origins = new Set()
  const pairs = new Set()
  for (const rule of rules) {
    const { id, from, job, to, condition, meaning } = rule
    assert.ok(k.procs[from] && k.procs[to], id)
    assert.notEqual(from, to, id)
    const trigger = k.history.published[from].local.get(job)
    assert.ok(trigger && !trigger.job.api, id)
    assert.ok(condition.trim() && meaning.trim(), id)
    assert.equal(id, from + '-' + to)
    assert.ok(!origins.has(trigger.id), 'More than one condition for ' + trigger.id)
    assert.ok(!pairs.has(id), 'Duplicate direction ' + id)
    origins.add(trigger.id)
    pairs.add(id)
    assert.ok(guideFor(from).gates.includes(rule))
    assert.ok(guideFor(to).incoming.includes(rule))
    const run = { plan: k.history.published[from], type: 'current' }
    assert.equal(decisionFor(run, job), rule)
    assert.equal(decisionFor({ ...run, type: 'preview' }, job), undefined)
  }
})

test('All daily checks have a path, each area has internal and external handoffs, and gaps stay visible', () => {
  const daily = k.procedures.filter((p) => p.area === 'ems1')
  assert.equal(daily.length, 20)
  for (const proc of daily) assert.ok(related(proc.id).length, proc.id)
  for (const id of Object.keys(AREAS)) {
    const source = (r) => k.procs[r.from].area === id
    const target = (r) => k.procs[r.to].area === id
    assert.ok(rules.some((r) => source(r) && target(r)), id)
    assert.ok(rules.some((r) => source(r) !== target(r)), id)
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
    assert.equal(gates.find((gate) => gate.id === id)?.name, r.condition)
    assert.equal(choices.find((e) => e.target === id)?.source, address.position(k.procs[r.from], r.job))
    assert.equal(starts.find((e) => e.source === id)?.target, address.procedure(k.procs[r.to]))
  }
  const observed = g.edges.filter((x) => x.relation === 'EVALUATES')
  assert.deepEqual(observed.map((e) => e.target), ['gate:' + dispatch])
  assert.equal(g.edges.filter((x) => x.relation === 'RECEIVED_AS').length, 1)
})
