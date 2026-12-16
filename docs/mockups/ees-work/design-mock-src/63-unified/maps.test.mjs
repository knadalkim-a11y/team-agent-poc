import test from 'node:test'
import assert from 'node:assert/strict'
import { knowledge as k } from './knowledge.js'
import { orbit, sector, spread } from './layout.js'
import { extraResults } from './search.js'
import { rules } from './model/business.js'
import { families, sections } from './context/context.js'
import { makeMap, transfersFor, inputGroups } from './maps.js'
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
test('Three map perspectives share four workspace menus and keep the tool network separate', () => {
  assert.deepEqual(
    workspaces.map((s) => s.name),
    ['업무 지도', '업무 절차', '실행 기록', '도구'],
  )
  assert.deepEqual(
    perspectives.map((p) => p.name),
    ['전체 업무', '업무 연결', 'API 관계'],
  )
  for (const p of perspectives) {
    assert.equal(where(p.id).id, 'atlas')
    assert.equal(lensOf(p.id), p.id)
  }
  assert.equal(where('map').id, 'tools')
  assert.equal(lensOf('subjects'), 'atlas')
  assert.equal(lensOf('bytopic'), 'atlas')
  assert.deepEqual(parseBoard('atlas', 'EMS', 'fdc1'), ['atlas', 'EMS'])
  assert.deepEqual(parseBoard('apis', 'not-existing', 'xxx'), ['apis', 'shift'])
  assert.deepEqual(parseBoard('apis', '__proto__', 'bogus'), ['apis', 'shift'])
})
test('Every area, subject filter and handoff preserves the procedure when entering API relations', () => {
  const procs = new Set()
  for (const [id, section] of Object.entries(sections)) {
    for (const proc of section.rows) {
      const route = ['atlas', id, proc.id]
      assert.equal(selectedWork(route).proc, proc)
      assert.equal(jump('procedures', route, memory)[1], proc.id)
      const api = mapSwitch('apis', route)
      assert.deepEqual(api, ['apis', proc.id])
      assert.equal(valid(api).focus.proc, proc)
      assert.equal(selectedWork(mapSwitch('atlas', api)).proc, proc)
      assert.equal(mapSwitch('home', route)[1], proc.id)
      procs.add(proc.id)
    }
  }
  assert.equal(procs.size, k.procedures.length)
  for (const family of families) {
    for (const { proc } of family.rows) {
      const route = ['subjects', family.id, proc.id, 'topic']
      assert.equal(selectedWork(route).proc, proc)
      assert.deepEqual(mapSwitch('apis', route), apiRoute(proc.id))
    }
  }
  for (const edge of rules) {
    for (const id of [edge.from, edge.to]) {
      const route = ['home', id, edge.id]
      assert.deepEqual(parseBoard(...route), route)
      assert.deepEqual(mapSwitch('apis', route), apiRoute(id))
    }
  }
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
      assert.deepEqual(chosen.choose(chosen.focus), current)
      assert.deepEqual(chosen.choose(chosen.nodes.find((n) => n.kind === 'proc')), apiRoute(p.id))
      assert.equal(selectedWork(current), pl)
      assert.deepEqual(jump('procedures', current, memory), ['procedures', p.id, pl.job.id])
      assert.deepEqual(jump('tools', current, memory), ['tools', id, 'uses', p.id, pl.job.id])
      assert.deepEqual(jump('atlas', ['procedures', p.id, pl.job.id], { ...memory, map: current }), current)
      assert.deepEqual(parseBoard(...current), current)
      const overview = mapSwitch('atlas', current)
      assert.equal(selectedWork(overview), pl)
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
  assert.deepEqual(g.choose(g.focus), ['apis', 'shift', 'alert', 'used'])
  assert.deepEqual(g.choose(g.nodes.find((n) => n.kind === 'proc')), ['apis', 'shift'])
  for (const node of g.allNodes) assert.deepEqual(parseBoard(...g.choose(node)), g.choose(node))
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

test('The one linked maintenance input is not projected onto every use of its API', () => {
  const m = valid(apiRoute('regular'))
  const pm = m.allNodes.find((n) => n.api.id === 'pm')
  const [field] = pm.fields
  assert.equal(field.key, 'equipmentId')
  assert.equal(field.count, 40)
  const results = field.groups.find((g) => g.kind === 'result').entries
  const fixed = field.groups.find((g) => g.kind === 'constant').entries
  assert.equal(results.length, 1)
  assert.equal(results[0].input.from.job.id, 'eq')
  assert.equal(results[0].place.job.id, 'maint0')
  assert.equal(fixed.length, 39)
  assert.equal(new Set([...fixed, ...results].map((e) => e.place.key)).size, 40)
  const links = (map) => map.links.filter((l) => l.type === 'field').map((l) => l.label)
  assert.deepEqual(links(m), ['설비 ID · 40곳 중 1곳'])
  assert.deepEqual(links(valid(apiRoute('regular', 'maint0'))), links(m))
  for (const { place, input } of fixed) {
    const selected = valid(apiRoute('regular', place.job.id))
    assert.equal(selected.focus.place, place)
    assert.equal(input.ref.kind, 'constant')
    assert.deepEqual(links(selected), [])
  }
})

test('A repeated job with two fields keeps independent source distributions per input', () => {
  const [a, b] = k.byProc.regular.filter((p) => ['maint0', 'maint1'].includes(p.job.id))
  const second = { key: 'level', field: { name: '등급' }, ref: { kind: 'user' } }
  const copies = [a, b].map((p) => ({ ...p, inputs: [...p.inputs, second] }))
  const groups = inputGroups(copies)
  assert.deepEqual(
    groups.map((f) => [f.key, f.count, f.groups.map((g) => [g.kind, g.entries.length])]),
    [
      [
        'equipmentId',
        2,
        [
          ['result', 1],
          ['constant', 1],
        ],
      ],
      ['level', 2, [['user', 2]]],
    ],
  )
})
