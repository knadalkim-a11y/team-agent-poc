import test from 'node:test'
import assert from 'node:assert/strict'
import { connected } from './gsop.mjs'
import { starterApis } from './examples.mjs'
import { compute } from './engine.mjs'

for (const [id, counts, calls] of [
  ['jig', [[6, 11], [3]], 13],
  ['alarm', [[4, 4]], 5],
  ['lot', [[4, 4]], 5],
]) {
  test('71 · ' + id + ' · ordered calls, evidence and a confirmation stop', () => {
    const doc = connected(id),
      p = compute(doc, starterApis())
    assert.equal(p.problem, '')
    assert.equal(p.calls, calls)
    assert.deepEqual(
      p.steps.filter((s) => s.connections).map((s) => s.connections.map((r) => r.count)),
      counts,
    )
    assert.equal(p.steps[0].job.human_confirmation, true)
    assert.equal(p.steps.at(-1).job.kind, 'manual')
    if (id === 'alarm')
      assert.deepEqual(
        p.steps[0].connections[1].requests.map((r) => [r.values.eqId, r.values.code]),
        [
          ['EQ-01', 'A01'],
          ['EQ-02', 'A01'],
          ['EQ-03', 'B02'],
          ['EQ-04', 'C30'],
        ],
      )
    if (id === 'jig')
      assert.equal(
        p.steps[0].connections[1].requests.find((r) => r.received === 0).values.jigId,
        'JIG-701',
      )
  })
}
test('71 · empty selection never sends a request for a made-up ID', () => {
  const doc = connected('jig')
  doc.stages[0].jobs[0].api_connections[0].filters[0].value = 100000
  const p = compute(doc, starterApis())
  assert.equal(p.calls, 1)
  assert.equal(p.steps[0].connections[1].requests.length, 0)
  assert.equal(p.steps[1].connections[0].requests.length, 0)
})
test('71 · the source connection cannot be moved behind its consumer', () => {
  const doc = connected('jig')
  doc.stages[0].jobs[0].api_connections.reverse()
  assert.ok(compute(doc, starterApis()).problem)
})
test('71 · a failed call cannot be represented as a successful empty delivery', () => {
  const doc = connected('jig'),
    catalog = starterApis()
  const key = compute(doc, catalog).steps[0].requests[0].key
  const p = compute(doc, catalog, new Set([key]))
  assert.equal(p.steps[0].connections[0].status, 'failed')
  assert.equal(p.calls, 1)
  assert.equal(p.steps[0].connections.length, 1)
  assert.equal(p.steps[1].connections[0].requests.length, 0)
})
