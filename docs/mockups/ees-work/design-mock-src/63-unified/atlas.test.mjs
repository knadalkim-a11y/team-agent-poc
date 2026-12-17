import test from 'node:test'
import assert from 'node:assert/strict'
import { knowledge as k } from './knowledge.js'
import { rules } from './model/business.js'
import {
  adj,
  areas,
  byId,
  connections,
  entities,
  findWork,
  goals,
  interpret,
  linkOf,
  other,
  procInfo,
  projection,
  routeForFocus,
  scopeRows,
  sourceOf,
  systems,
} from './atlasModel.js'
import { atlasLayout } from './atlasLayout.js'

const all = scopeRows('all')
const ids = (rows) => new Set(rows.map((p) => p.id))
const routes = (q) => findWork(q).map((hit) => hit.route.join('/'))

test('The full atlas covers the published catalogue and keeps procedures without a handoff', () => {
  assert.equal(all.length, 300)
  assert.deepEqual(ids(all), ids(k.procedures))
  assert.deepEqual(new Set(systems), new Set(['EMS', 'MES', 'FDC']))
  assert.equal(areas.length, 15)
  for (const system of systems) {
    const rows = scopeRows(system)
    assert.equal(rows.length, 100)
    assert.ok(rows.every((p) => p.system === system))
  }
  for (const a of areas) {
    const rows = scopeRows(a.id)
    assert.equal(rows.length, 20)
    for (const p of rows) {
      assert.equal(p.area, a.id)
      assert.equal(procInfo[p.id].area.system, a.system)
      assert.ok(procInfo[p.id].scope.rows.includes(p))
      for (const scope of [a.id, a.system, 'all']) {
        const route = interpret(routeForFocus('atlas', scope, p))
        assert.equal(route.pid, p.id)
        assert.equal(route.scope, scope)
      }
    }
  }
  const linked = scopeRows('all', { relation: 'linked' })
  const isolated = scopeRows('all', { relation: 'isolated' })
  assert.equal(linked.length, 108)
  assert.equal(isolated.length, 192)
  assert.deepEqual(ids([...linked, ...isolated]), ids(all))
  assert.deepEqual(ids(linked), ids(scopeRows('all', {}, 'home')))
  assert.deepEqual(ids(linked), new Set(rules.flatMap((r) => [r.from, r.to])))
  assert.equal(projection(all).inside.length, 92)
  assert.equal(projection(isolated).inside.length, 0)
})

test('A reviewed role, an area suggestion, and a procedure purpose are distinct filters', () => {
  assert.equal(entities.filter((t) => scopeRows('all', { subject: t.id }).length).length, 10)
  assert.equal(
    entities.reduce((sum, t) => sum + scopeRows('all', { subject: t.id }).length, 0),
    312,
  )
  const equipment = scopeRows('all', { subject: 'equipment' })
  const reviewed = scopeRows('all', { subject: 'equipment', reviewed: true })
  assert.equal(equipment.length, 57)
  assert.equal(reviewed.length, 8)
  assert.ok(equipment.includes(byId.work008) && !reviewed.includes(byId.work008))
  assert.ok(reviewed.includes(byId.work009))
  const jigs = scopeRows('all', { subject: 'jig', reviewed: true })
  assert.equal(jigs.length, 8)
  assert.ok(jigs.every((p) => p.system === 'EMS' && !equipment.includes(p)))
  assert.ok(reviewed.includes(byId.shift))
  assert.equal(scopeRows('all', { subject: 'energy', reviewed: true }).length, 0)
  const goalsIn = (scope) =>
    Object.fromEntries(goals.map(({ id }) => [id, scopeRows(scope, { goal: id }).length]))
  assert.deepEqual(goalsIn('all'), { setup: 70, ops: 156, incident: 78 })
  assert.deepEqual(goalsIn('ems1'), { setup: 6, ops: 13, incident: 5 })
  assert.deepEqual(
    scopeRows('ems1', { subject: 'equipment', reviewed: true, goal: 'ops', relation: 'linked' }).map(
      (p) => p.id,
    ),
    ['shift', 'work009'],
  )
})

test('Sharing an API creates no directed handoff or extra neighbours', () => {
  const rows = scopeRows('all', { api: 'shared_shift' })
  assert.equal(rows.length, 250)
  assert.ok(rows.every((p) => k.byProc[p.id].some((t) => t.job.api === 'shared_shift')))
  const data = projection(rows)
  assert.equal(data.inside.length, 58)
  assert.ok(data.inside.every((r) => rules.includes(r)))
  const cooling = scopeRows('ems1', { api: 'ems1_assets_3_readings' })
  assert.deepEqual(ids(cooling), new Set(['work008', 'work009', 'work010', 'work011']))
  assert.equal(projection(cooling).inside.length, 3)
  assert.ok(!connections('work009').has('work011'))
  // The same shared_shift consumer can be isolated, a leaf or a branching procedure.
  const { nodes } = atlasLayout({ rows: all }, 1120, 684)
  const radius = (id) => nodes.find((n) => n.id === id).r
  for (const id of ['work292', 'work008', 'work010', 'work009']) assert.ok(rows.includes(byId[id]))
  assert.ok(radius('work292') < radius('work008'))
  assert.ok(radius('work008') < radius('work010'))
  assert.ok(radius('work010') < radius('work009'))
  for (const p of all) {
    const direct = rules.filter((r) => r.from === p.id || r.to === p.id)
    assert.deepEqual(ids(adj.get(p.id)), ids(direct))
    assert.equal(adj.get(p.id).length, direct.length)
  }
})

test('Area and cross-system projections retain boundary evidence without drawing dangling edges', () => {
  const daily = projection(scopeRows('ems1'))
  assert.equal(daily.keys.size, 20)
  assert.equal(daily.inside.length, 14)
  assert.equal(daily.outside.length, 9)
  assert.ok(daily.inside.includes(linkOf('work009-work010')))
  assert.ok(daily.outside.includes(linkOf('work009-work088')))
  const cross = scopeRows('all', { relation: 'cross' })
  assert.equal(projection(cross, 'cross').inside.length, 9)
  for (const scope of ['all', ...systems, ...areas.map(({ id }) => id)]) {
    for (const relation of ['', 'linked', 'isolated', 'cross']) {
      const rows = scopeRows(scope, { relation })
      const { keys, inside, outside } = projection(rows, relation)
      assert.deepEqual(keys, ids(rows))
      const permitted = rules.filter(
        (r) => relation !== 'cross' || byId[r.from].system !== byId[r.to].system,
      )
      assert.deepEqual(ids(inside), ids(permitted.filter((r) => keys.has(r.from) && keys.has(r.to))))
      assert.deepEqual(ids(outside), ids(permitted.filter((r) => keys.has(r.from) !== keys.has(r.to))))
    }
  }
})

test('One hop and two hops preserve shortest distance, direction and reciprocals', () => {
  assert.deepEqual(Object.fromEntries(connections('work009')), {
    work009: 0,
    work008: 1,
    work010: 1,
    work088: 1,
  })
  assert.deepEqual(Object.fromEntries(connections('work009', 2)), {
    work009: 0,
    work008: 1,
    work010: 1,
    work088: 1,
    work011: 2,
    work087: 2,
    work089: 2,
  })
  assert.deepEqual(Object.fromEntries(connections('work292', 2)), { work292: 0 })
  assert.deepEqual(Object.fromEntries(connections('shift')), { shift: 0, transfer: 1, incident: 1 })
  assert.equal(connections('shift', 2).get('shift'), 0)
  for (const r of rules) {
    assert.equal(other(r, r.from), r.to)
    assert.equal(other(r, r.to), r.from)
    assert.equal(sourceOf(r).proc.id, r.from)
    assert.equal(sourceOf(r).job.id, r.job)
    assert.equal(interpret(['home', r.from, r.id]).edge.id, r.id)
  }
  assert.equal(linkOf('shift-incident').job, 'recheck')
  assert.equal(linkOf('incident-shift').job, 'reply')
  assert.equal(interpret(['home', 'work009', 'shift-incident']).edge, undefined)
})

test('Search resolves area, procedure, job, tool, handoff and exact recorded attempts', () => {
  assert.deepEqual(routes('  '), [])
  assert.deepEqual(routes('냉각장치'), routes(' 냉각 장치 '))
  assert.ok(routes('일상점검').includes('atlas/ems1'))
  assert.ok(routes('냉각 장치 정기 점검').includes('atlas/ems1/work009'))
  assert.ok(routes('설비').includes('filter/equipment'))
  assert.ok(routes('교대 전 설비 점검 2.2').includes('procedures/shift/alert'))
  assert.ok(findWork('2.2').every((h) => h.label.startsWith('2.2 ')))
  assert.ok(routes('40.1').includes('procedures/regular/maint39'))
  assert.ok(routes('/v1/alarms/active').includes('tool/alarm'))
  assert.ok(routes('공급 유량 부족').includes('home/work009/work009-work088'))
  assert.deepEqual(new Set(routes('al-2048')), new Set(['history/R041/alert/1', 'history/R041/events/1']))
  assert.ok(routes('AL-2056').includes('history/R041/alert/2'))
  const hits = findWork('작업 조건 확인', 'ems1', 'work009')
  assert.deepEqual(hits[0].route, ['procedures', 'work009', 'begin'])
  assert.equal(new Set(hits.map((h) => h.key)).size, hits.length)
})

function checkLayout(options, expected, width, height) {
  const { nodes, links } = atlasLayout(options, width, height)
  const visible = ids(nodes)
  assert.equal(visible.size, nodes.length)
  assert.equal(ids(links).size, links.length)
  assert.deepEqual(ids(nodes.filter((n) => n.p)), ids(expected))
  assert.equal(nodes.filter((n) => n.p).length, expected.length)
  for (const n of nodes) {
    assert.ok([n.x, n.y, n.r].every(Number.isFinite) && n.r > 0, n.id)
    assert.ok(n.x >= n.r && n.x <= width - n.r && n.y >= n.r && n.y <= height - n.r, n.id)
    if (n.p) assert.equal(n.p, byId[n.id])
  }
  for (const l of links) {
    assert.ok(visible.has(l.a) && visible.has(l.b) && l.a !== l.b, l.id)
    if (l.r) assert.deepEqual([l.a, l.b], [l.r.from, l.r.to])
  }
  assert.deepEqual(ids(links.filter((l) => l.r)), ids(projection(expected, options.relation).inside))
}

test('Cluster, section, filtered, and empty layouts show every matching procedure exactly once', () => {
  for (const [w, h] of [
    [1120, 684],
    [390, 530],
    [390, 440],
    [342, 360],
    [320, 280],
  ]) {
    for (const scope of ['all', ...systems, ...areas.map((a) => a.id)]) {
      const rows = scopeRows(scope)
      checkLayout({ rows }, rows, w, h)
    }
    for (const relation of ['cross', 'isolated', 'linked']) {
      const rows = scopeRows('all', { relation })
      checkLayout({ rows, relation }, rows, w, h)
    }
    const linked = scopeRows('all', {}, 'home')
    checkLayout({ rows: linked, mode: 'home' }, linked, w, h)
    checkLayout({ rows: [] }, [], w, h)
  }
})

test('Focus layouts include the exact one-hop or two-hop neighbourhood for all 300 procedures', () => {
  for (const p of all) {
    for (const hops of [1, 2]) {
      const expected = [...connections(p.id, hops).keys()].map((id) => byId[id])
      const options = { rows: all, mode: 'home', focus: p.id, hops }
      checkLayout(options, expected, 900, 540)
      checkLayout(options, expected, 330, 480)
    }
  }
})
