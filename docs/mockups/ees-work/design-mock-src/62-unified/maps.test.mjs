import test from 'node:test'
import assert from 'node:assert/strict'
import { knowledge as k } from './knowledge.js'
import { rules } from './model/business.js'
import { families, sections } from './context/context.js'
import { makeMap, transfersFor } from './maps.js'
import {
  apiRoute,
  workspaces,
  perspectives,
  where,
  lensOf,
  parseBoard,
  jump,
  mapSwitch,
  selectedWork,
} from './navigation.js'
const memory = {
  guide: ['procedures', 'quality'],
  records: ['records', 'verified'],
  tools: ['tools', 'alarm'],
  map: ['atlas', 'all'],
}

function valid(route) {
  const m = makeMap(route)
  const ids = new Set(m.nodes.map((n) => n.id))
  assert.equal(ids.size, m.nodes.length, 'duplicate node in ' + route.join('/'))
  assert.ok(m.focus, 'missing focus in ' + route.join('/'))
  for (const l of m.links) {
    assert.ok(ids.has(l.a) && ids.has(l.b) && l.a !== l.b)
  }
  for (const n of m.nodes) {
    assert.ok(n.name && n.where.every(Number.isFinite))
  }
  return m
}
test('Four map perspectives under the original four workspace menus, with a separate tool network', () => {
  assert.deepEqual(
    workspaces.map((s) => s.name),
    ['업무 지도', '업무 절차', '실행 기록', '도구'],
  )
  assert.deepEqual(
    perspectives.map((p) => p.name),
    ['전체 업무', '업무 연결', '대상별 보기', 'API 관계'],
  )
  for (const p of perspectives) {
    assert.equal(where(p.id).id, 'atlas')
    assert.equal(lensOf(p.id), p.id)
  }
  assert.equal(where('map').id, 'tools')
  const view = valid(['atlas', 'all'])
  assert.equal(view.nodes.length, 18)
  assert.equal(view.links.filter((l) => l.type === 'member').length, 15)
  assert.ok(view.links.some((l) => l.type === 'both' && l.a === 'ems1' && l.b === 'ems2'))
  for (const n of view.nodes) assert.equal(valid(view.choose(n)).pick, n.id)
  for (const sys of ['EMS', 'MES', 'FDC']) assert.equal(valid(['atlas', sys]).nodes.length, 6)
  assert.deepEqual(parseBoard('atlas', 'EMS', 'fdc1'), ['atlas', 'EMS'])
  assert.deepEqual(parseBoard('apis', 'not-existing', 'xxx'), ['apis', 'shift'])
  assert.deepEqual(parseBoard('apis', '__proto__', 'bogus'), ['apis', 'shift'])
})
test('All 15 areas and 300 procedure routes resolve through the same branch and guide', () => {
  const procs = new Set()
  for (const [id, section] of Object.entries(sections)) {
    const initial = valid(['atlas', id])
    for (const n of initial.nodes.filter((n) => n.item)) {
      const sub = valid(initial.choose(n))
      assert.equal(sub.item, n.item)
      for (const leaf of sub.nodes.filter((x) => x.proc)) {
        const route = sub.choose(leaf)
        const graph = valid(route)
        assert.equal(graph.focus.proc, leaf.proc)
        assert.equal(selectedWork(route).proc, leaf.proc)
        assert.equal(jump('procedures', route, memory)[1], leaf.proc.id)
        assert.deepEqual(mapSwitch('apis', route), ['apis', leaf.proc.id])
        assert.equal(mapSwitch('home', route)[1], leaf.proc.id)
        procs.add(leaf.id)
      }
    }
    assert.equal(section.rows.length, 20)
  }
  assert.equal(procs.size, k.procedures.length)
  assert.equal(procs.size, 300)
})
test('A role, a purpose, and a procedure always remain distinct even when they share a name or ID', () => {
  let all = 0
  for (const family of families) {
    for (const { proc, role } of family.rows) {
      const route = ['subjects', family.id, proc.id]
      const m = valid(route)
      assert.equal(m.focus.proc, proc)
      assert.equal(m.focus.role, role)
      for (const n of m.nodes) assert.equal(valid(m.choose(n)).pick, n.id)
      assert.equal(mapSwitch('apis', route)[1], proc.id)
      all++
    }
  }
  assert.equal(all, 312)
})
test('Only declared handoffs appear. Every procedure is reachable, including unconnected examples', () => {
  const seen = new Set()
  for (const p of k.procedures) {
    const m = valid(['home', p.id])
    for (const l of m.links) {
      if (l.type === 'member') {
        assert.ok(!l.rule)
        assert.equal(m.scope, sections[p.area].forProc[p.id].name)
        assert.equal(sections[p.area].forProc[l.b], sections[p.area].forProc[p.id])
        continue
      }
      assert.ok(rules.includes(l.rule))
      assert.equal(l.rule.from, l.a)
      assert.equal(l.rule.to, l.b)
      seen.add(l.rule)
    }
    if (!m.adjacent.length) assert.equal(m.nodes.length, sections[p.area].forProc[p.id].rows.length)
  }
  assert.equal(seen.size, rules.length)
})
test('All 2070 API jobs retain their source field, target job, call position and route', () => {
  let uses = 0,
    fields = 0
  const apis = new Set()
  for (const p of k.procedures) {
    const m = valid(apiRoute(p.id))
    const rows = k.byProc[p.id].filter((a) => a.tid)
    assert.equal(m.nodes.length, 1 + new Set(rows.map((t) => t.job.api)).size)
    const outgoing = rows.flatMap((t) => t.consumers.map((c) => [t.job.id, c.key, c.to.id, c.input]))
    const incoming = transfersFor(p.id).map((t) => [t.from.job.id, t.key, t.to.job.id, t.input])
    assert.deepEqual(incoming.sort(), outgoing.sort())
    fields += incoming.length
    for (const pl of rows) {
      const id = pl.job.api
      const current = apiRoute(p.id, pl.job.id)
      const chosen = valid(current)
      assert.equal(chosen.focus.place, pl)
      assert.equal(selectedWork(current), pl)
      assert.deepEqual(jump('procedures', current, memory), ['procedures', p.id, pl.job.id])
      assert.deepEqual(jump('tools', current, memory), ['tools', id, 'uses', p.id, pl.job.id])
      assert.deepEqual(
        jump('atlas', ['procedures', p.id, pl.job.id], { ...memory, map: current }),
        current,
      )
      assert.deepEqual(parseBoard(...current), current)
      const overview = mapSwitch('atlas', current)
      assert.equal(valid(overview).anchored, pl)
      assert.deepEqual(parseBoard(...overview), overview)
      assert.deepEqual(mapSwitch('apis', overview), current)
      assert.deepEqual(mapSwitch('apis', mapSwitch('home', current), { [p.id]: pl.job.id }), current)
      uses++
      apis.add(id)
    }
  }
  assert.equal(apis.size, 500)
  assert.equal(uses, 2070)
  assert.equal(fields, 2019)
  assert.equal(valid(apiRoute('regular', 'maint39')).focus.positions.length, 40)
})
test('The API view shows example outputs first, then the selected call’s inputs and outputs', () => {
  const sample = valid(apiRoute('shift'))
  const fields = (m) => m.links.filter((l) => l.type === 'field').map((l) => l.label)
  assert.deepEqual(fields(sample), ['알람 ID', '알람 코드'])
  assert.deepEqual(fields(valid(apiRoute('shift', 'alert'))), [
    '설비 ID',
    '최소 등급',
    '알람 ID',
    '알람 코드',
  ])
})
import { orbit, sector, spread } from './layout.js'
import { extraResults } from './search.js'
test('arbitrary operation counts fit a bounded neighbourhood with every choice reachable', () => {
  for (const n of [1, 2, 4, 5, 8, 12, 35, 43, 500]) {
    const keys = Array.from({ length: n }, (_, i) => String(i))
    const seen = new Set()
    for (const key of keys) {
      const { shown } = sector(keys, key)
      assert.ok(shown.includes(key) && shown.length <= 7)
      const spots = shown.map((x, i) => {
        seen.add(x)
        const p = orbit(i, shown.length)
        assert.ok(p.every((t) => Number.isFinite(t) && t >= 0 && t <= 100))
        assert.ok(Number.isFinite(spread(i, n)))
        return p.join('/')
      })
      assert.equal(new Set(spots).size, spots.length)
    }
    assert.equal(seen.size, n)
  }
})
test('record view follows distinct calls and exact fields, including repetitions', () => {
  const g = valid(['apis', 'shift', 'alert', 'used'])
  assert.equal(g.used, true)
  assert.equal(g.transfers.length, 8)
  assert.ok(g.transfers.every((t) => t.proof.origin))
  const deliveries = g.transfers.filter((t) => t.from.job.id === 'alert')
  assert.deepEqual(
    deliveries.map((x) => [x.key, x.proof.origin.attempt, x.proof.receiver.id]),
    [
      ['alarmId', 1, 'events'],
      ['alarmCode', 2, 'action'],
    ],
  )
  assert.deepEqual(parseBoard('apis', 'regular', 'maint39', 'used'), ['apis', 'regular', 'maint39'])
  assert.equal(where('ledger').id, 'records')
  assert.equal(where('play').id, 'records')
  assert.equal(where('compose').id, 'procedures')
  assert.deepEqual(jump('records', ['home', 'incident'], memory), ['ledger'])
  assert.equal(extraResults('AL-2056')[0].route.join('/'), 'history/R041/alert/2')
  assert.equal(extraResults('1.2', 'work009')[0].route.join('/'), 'procedures/work009/target')
})
