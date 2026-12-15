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
import { filterGraph, baseLayout } from './layout.js'
import { arrange } from './spatial.js'
import { directory as all, shared, groups, regions, pageView } from './directory.js'
import { traceImpact } from './traceImpact.js'
import { shiftRun, resolveRun, traceRun } from './execution.js'

const g = collect(PROCEDURES)
const types = Object.keys(kinds)
test('the overview is derived from registered procedures and consumed fields', () => {
  assert.equal(g.nodes.length, 32)
  assert.equal(g.edges.length, 46)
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
  assert.deepEqual(Object.keys(g.index).sort(), Object.keys(arrange(g.nodes, g.edges)).sort())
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
  assert.equal(count, 17)
  assert.equal(g.table.regular.length, 81)
  assert.equal(g.table.regular.at(-1).no, '40.2')
  assert.equal(g.index.pm.uses[0].jobs.length, 40)
})
test('sharing an API does not infer sharing data between procedures', () => {
  assert.deepEqual(
    g.index.alarm.uses.map((x) => x.source),
    ['shift', 'incident', 'transfer', 'anomaly'],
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
      ['alarm', 2],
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
          const layout = baseLayout(view.nodes, w, h, focus, view.edges)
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

test('the full inventory has three systems and disjoint groups of 20 real procedure definitions', () => {
  const byKind = (k) => all.nodes.filter((n) => n.kind === k)
  assert.equal(regions.length, 3)
  assert.equal(groups.length, 15)
  assert.ok(groups.every((group) => group.items.length === 20))
  assert.ok(regions.every((s) => s.areas.length === 5 && s.items.length === 100))
  assert.equal(new Set(groups.flatMap((g) => g.items.map((n) => n.id))).size, 300)
  assert.equal(byKind('proc').length, 300)
  assert.equal(Object.values(all.table).flat().length, 3000)
  assert.equal(byKind('api').length, 500)
  assert.equal(Object.keys(APIS).length, 500)
  assert.equal(byKind('field').length, 496)
  assert.equal(new Set(all.nodes.map((n) => n.id)).size, all.nodes.length)
  assert.equal(new Set(all.edges.map((e) => e.id)).size, all.edges.length)
  for (const [id, jobs] of Object.entries(all.table)) {
    const prior = new Set()
    for (const j of jobs) {
      assert.ok(!prior.has(j.id))
      if (j.api) {
        const api = apiOf(j)
        assert.deepEqual(Object.keys(j.inputs), Object.keys(api.inputs))
        for (const [key, ref] of Object.entries(j.inputs)) {
          if (ref.kind === 'result') {
            assert.ok(prior.has(ref.job), id + ' ' + j.id)
            const s = source(jobs, j, key)
            assert.equal(s.origin.procedure, id)
            assert.equal(s.output.type, api.inputs[key].type)
            assert.ok(
              all.index[s.origin.api + '.' + ref.key].connections.some(
                (r) => r.from === s.origin && r.to === j && r.input === key,
              ),
            )
          }
        }
      }
      prior.add(j.id)
    }
  }
})
test('sharing by area preserves actual callers, without converting them into bindings', () => {
  assert.deepEqual([shared.nodes.length, shared.edges.length], [27, 43])
  assert.equal(shared.neighbors.shared_shift.length, 15)
  assert.equal(shared.index.shared_shift.uses.length, 250)
  assert.deepEqual(
    shared.neighbors.alarm.map((n) => n.id),
    ['ems1', 'ems2', 'mes1', 'fdc1'],
  )
  assert.equal(shared.bindings.length, 0)
  for (const e of shared.edges) {
    assert.ok(e.uses.length)
    assert.ok(e.uses.every((u) => all.index[u.source].area === e.source && u.target === e.target))
    assert.equal(shared.neighbors[e.target].length, shared.index[e.target].areaCount)
  }
})
test('page every direct neighbourhood, no missing consumers or dangling endpoints', () => {
  for (const n of all.nodes) {
    const actual = new Set([n.id])
    const expected = new Set([
      n.id,
      ...all.neighbors[n.id].map((o) => o.id),
      ...boundEdges(all, n.id).map((e) => e.target),
    ])
    let offset = 0
    do {
      const page = pageView(all, n.id, null, offset)
      assert.ok(page.nodes.length <= 14)
      for (const p of page.nodes) actual.add(p.id)
      for (const e of page.edges) assert.ok(page.included.has(e.source) && page.included.has(e.target))
      const layout = baseLayout(page.nodes, 800, 700, n.id, page.edges)
      for (const v of Object.values(layout.coords)) assert.ok(v.every(Number.isFinite))
      offset += page.pageSize
      if (offset >= page.total) break
    } while (true)
    assert.deepEqual(actual, expected)
  }
})
test('only the chosen path and alternative shared tools are included in a global relationship search', () => {
  const ids = pathBetween('work001', 'work292', all)
  const shown = pageView(all, 'work001', ids)
  assert.equal(ids.length, 5)
  for (const [w, h] of [
    [1140, 800],
    [390, 755],
  ]) {
    const { coords, portrait } = baseLayout(shown.nodes, w, h, '', shown.edges, ids)
    const ordered = ids.map((id) => coords[id][Number(portrait)])
    assert.deepEqual(
      ordered,
      [...ordered].sort((a, b) => a - b),
    )
  }
  const alternatives = pageView(all, 'work002', ['work002', 'ems1_targets', 'work003'])
  assert.ok(alternatives.nodes.length > 3)
  assert.ok(
    alternatives.nodes
      .slice(3)
      .every(
        (n) => n.kind === 'api' && ['work002', 'work003'].every((id) => all.neighbors[id].includes(n)),
      ),
  )
})
test('the positioning solver derives repeatable coordinates and requires bounded input', () => {
  const first = arrange(shared.nodes, shared.edges)
  assert.deepEqual(arrange(shared.nodes, shared.edges), first)
  assert.throws(() => arrange(all.nodes, all.edges), /area/)
  const subset = g.nodes.filter((n) => n.kind === 'api')
  assert.equal(new Set(Object.values(arrange(subset, [])).map((a) => a.join(','))).size, subset.length)
  for (const group of [shared, g]) {
    const coordinates = arrange(group.nodes, group.edges)
    assert.ok(
      Object.values(coordinates).every(
        (row) => row.length === 2 && row.every((x) => isFinite(x) && x >= 0 && x <= 1),
      ),
    )
  }
})
test('direct field use and downstream review are counted separately for all 496 consumed fields', () => {
  const check = traceImpact(all, all.index['equipment.equipmentId'])
  assert.deepEqual([check.cases.length, check.direct, check.review], [3, 6, 2])
  assert.deepEqual(
    check.cases[0].review.map((j) => j.id),
    ['events', 'action'],
  )
  const alarm = traceImpact(all, all.index['alarm.alarmId'])
  assert.deepEqual(
    alarm.cases.map((c) => c.proc.id),
    ['shift', 'incident'],
  )
  for (const field of all.nodes.filter((n) => n.kind === 'field')) {
    const trace = traceImpact(all, field)
    assert.equal(trace.cases.flatMap((c) => c.direct).length, field.connections.length)
    for (const c of trace.cases) {
      const ids = c.columns.flat().map((j) => j.id)
      assert.equal(new Set(ids).size, ids.length)
      for (const r of c.links) {
        assert.equal(r.from.procedure, c.proc.id)
        assert.equal(r.to.procedure, c.proc.id)
        const v = r.to.inputs[r.input]
        assert.equal(v.job, r.from.id)
        assert.equal(v.key, r.key)
        if (r.depth === 1) assert.equal(field.id, r.from.api + '.' + r.key)
      }
    }
  }
})
test('a later retry keeps prior call evidence immutable and identifies the exact historical source', () => {
  assert.equal(shiftRun.calls.length, 7)
  assert.equal(resolveRun('alert').attempt, 2)
  const first = resolveRun('alert', 1),
    later = resolveRun('alert', 2)
  assert.equal(first.outputs.alarmId, 'AL-2048')
  assert.equal(later.outputs.alarmId, 'AL-2056')
  assert.equal(resolveRun('events').inputs[0].value, 'AL-2048')
  assert.equal(resolveRun('events').inputs[0].producer, first)
  assert.equal(resolveRun('events').inputs[0].latest, later)
  assert.equal(resolveRun('action').inputs[0].value, 'W310')
  assert.equal(resolveRun('action').inputs[0].producer, later)
  assert.equal(resolveRun('action').inputs[0].latest, undefined)
  assert.deepEqual(first.consumers, [{ target: 'events/1', name: 'alarmId', source: 'alarmId' }])
  assert.deepEqual(later.consumers, [{ target: 'action/1', name: 'code', source: 'alarmCode' }])
  assert.throws(
    () =>
      traceRun(PROCEDURES.shift, [
        { id: 'action', attempt: 1, inputs: { code: { from: 'alert/2', key: 'alarmCode' } } },
      ]),
    /snapshot/,
  )
})
