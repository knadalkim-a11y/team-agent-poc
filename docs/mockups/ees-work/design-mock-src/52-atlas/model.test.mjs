import test from 'node:test'
import assert from 'node:assert/strict'
import {
  APIS,
  PROCEDURES,
  collect,
  flatten,
  apiOf,
  nextUses,
  source,
  edgeBetween,
  pathBetween,
  boundEdges,
  kinds,
} from './model.js'
import { filterGraph, baseLayout, POSITIONS } from './layout.js'

const g = collect(PROCEDURES)
const types = Object.keys(kinds)
test('the overview is derived from registered procedures and consumed fields', () => {
  assert.equal(g.nodes.length, 32)
  assert.equal(g.edges.length, 45)
  assert.deepEqual(
    types.map((k) => g.nodes.filter((n) => n.kind === k).length),
    [8, 12, 9, 3],
  )
  assert.equal(new Set(g.edges.map((e) => e.id)).size, g.edges.length)
  for (const e of g.edges) {
    assert.ok(g.index[e.source] && g.index[e.target])
    assert.equal(edgeBetween(g, e.target, e.source), e)
    assert.ok(g.neighbors[e.source].includes(g.index[e.target]))
    assert.ok(g.neighbors[e.target].includes(g.index[e.source]))
  }
  assert.deepEqual(Object.keys(g.index).sort(), Object.keys(POSITIONS).sort())
})
test('job references are typed and point to prior results in this procedure', () => {
  let count = 0
  for (const [id, proc] of Object.entries(PROCEDURES)) {
    const jobs = flatten(proc)
    const seen = new Set()
    for (const j of jobs) {
      assert.equal(j.procedure, id)
      assert.ok(!seen.has(j.id))
      if (j.api) {
        assert.deepEqual(Object.keys(j.inputs), Object.keys(APIS[j.api].inputs))
        for (const [input, v] of Object.entries(j.inputs)) {
          const s = source(jobs, j, input)
          assert.ok(s.value)
          if (v.kind === 'result') {
            assert.ok(seen.has(v.job))
            assert.equal(s.origin.procedure, id)
            assert.equal(apiOf(j).inputs[input].type, s.output.type)
            const rows = nextUses(jobs, s.origin, v.key)
            assert.ok(rows.some((u) => u.to.id === j.id && u.input === input))
            count++
          }
        }
      }
      seen.add(j.id)
    }
    assert.ok(seen.has(proc.entry))
  }
  assert.equal(count, 16)
  assert.equal(g.table.regular.length, 81)
  assert.equal(g.table.regular.at(-1).no, '40.2')
  assert.equal(g.index.pm.uses[0].jobs.length, 40)
})
test('sharing an API does not infer sharing data between procedures', () => {
  assert.deepEqual(
    g.index.alarm.uses.map((x) => x.source),
    ['shift', 'incident', 'anomaly'],
  )
  const rows = g.index['alarm.alarmId'].connections
  assert.deepEqual(
    rows.map((x) => x.from.procedure),
    ['shift', 'incident'],
  )
  assert.ok(rows.every((r) => r.from.procedure === r.to.procedure))
  assert.deepEqual(
    boundEdges(g, 'alarm.alarmId').map((e) => [e.target, e.connections.length]),
    [['history', 2]],
  )
  assert.deepEqual(
    boundEdges(g, 'equipment.equipmentId').map((e) => [e.target, e.connections.length]),
    [
      ['state', 2],
      ['alarm', 1],
      ['pm', 1],
      ['recipe', 1],
    ],
  )
  assert.equal(boundEdges(g, 'equipment.equipmentId', 'EMS').length, 3)
  assert.equal(boundEdges(g, 'equipment.equipmentId', 'FDC').length, 0)
  assert.ok(!edgeBetween(g, 'alarm.alarmId', 'history'))
  assert.equal(g.index['alarm.alarmCode'].connections[0].input, 'code')
})
test('system, node type and focus filters consistently remove dangling edges', () => {
  for (const sys of ['all', 'EMS', 'MES', 'FDC']) {
    for (const focus of ['', ...Object.keys(g.index)]) {
      for (const kinds of [types, ['proc'], ['proc', 'api'], ['field']]) {
        const view = filterGraph(g, sys, kinds, focus, 'equipment.equipmentId')
        for (const e of view.edges) assert.ok(view.included.has(e.source) && view.included.has(e.target))
        for (const [w, h] of [
          [920, 844],
          [390, 695],
          [320, 520],
        ]) {
          const layout = baseLayout(view.nodes, w, h, focus)
          for (const n of view.nodes) {
            const [x, y] = layout.coords[n.id]
            assert.ok(x > 0 && y > 0 && x < w && y < h, n.name)
          }
        }
      }
    }
  }
})
test('the shortest path search explores registered relations in both directions', () => {
  assert.deepEqual(pathBetween('missing', 'shift', g), [])
  assert.deepEqual(pathBetween('alarm', 'alarm', g), ['alarm'])
  for (const a of g.nodes)
    for (const b of g.nodes) {
      const path = pathBetween(a.id, b.id, g)
      assert.equal(path.at(0), a.id)
      assert.equal(path.at(-1), b.id)
      assert.equal(path.length, new Set(path).size)
      assert.equal(path.length, pathBetween(b.id, a.id, g).length)
      path.slice(1).forEach((id, i) => assert.ok(edgeBetween(g, path[i], id)))
    }
})
