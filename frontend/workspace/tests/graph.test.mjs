import assert from 'node:assert/strict'
import test from 'node:test'
import { affectedJobs, filterProcedures, indexGraph, receipts } from '../src/model.js'
import { layout, overview, related, actual, usage } from '../src/layout.js'

const op = {
  id: 'op',
  version: 1,
  name: '설비 알람 조회',
  method: 'GET',
  path: '/alarms',
  fields: [{ path: 'alarm.id', label: '알람 ID' }],
  inputs: [{ name: 'id', label: 'ID' }],
}
const node = (id, api = true) => ({
  id,
  name: '작업 ' + id,
  mode: api ? 'tool' : 'human',
  deps: [],
  ...(api ? { api: { id: 'op', version: 1, inputs: [], outputs: ['alarm.id'] } } : {}),
})
const task = node('a')
const follow = node('b')
follow.deps = ['a']
follow.api.inputs = [{ name: 'id', kind: 'result', field: 'alarm.id', job_id: 'a' }]
const human = { ...node('c', false), deps: ['b'] }
const proc = {
  id: 'p',
  version: 3,
  name: '점검',
  system_id: 'EMS',
  category: 'ops',
  stages: [
    { id: 'prep', name: '준비', jobs: [task] },
    { id: 'check', name: '확인', jobs: [follow, human] },
  ],
}
const payload = {
  services: [],
  apis: [{ ...op, name: '새 명세', version: 2 }],
  versions: [op],
  workflows: [proc],
  runs: [],
}

test('operation use, membership, field consumption and a prerequisite are separate', () => {
  const data = indexGraph(payload)
  const first = data.workflows[0]
  assert.equal(first.jobs.length, 3)
  assert.equal(first.count, 1)
  assert.equal(first.calls.length, 2)
  assert.equal(first.jobs[0].op.name, op.name)
  assert.equal(data.tools[0].version, 2)
  assert.equal(data.tools[0].uses.length, 2)
  assert.deepEqual(
    affectedJobs(first.jobs[0])
      .flat()
      .map((job) => job.id),
    ['b'],
  )
  assert.deepEqual(
    overview([first]).links.map((item) => item.type),
    ['belongs'],
  )
  assert.deepEqual(
    related(first, true).links.map((item) => item.type),
    ['use', 'use', 'field'],
  )
  assert.equal(related(first, false).links.at(-1).type, 'requires')
  assert.equal(usage(data.tools[0]).nodes.length, 3)
  assert.equal(filterProcedures([first], { query: '확인 알람' }).length, 1)
  assert.equal(filterProcedures([first], { category: 'incident' }).length, 0)
})
test('different workflow and API publications never substitute for an unavailable one', () => {
  const data = indexGraph({ ...payload, versions: [], runs: [{ workflow_id: 'p', version: 2 }] })
  assert.equal(data.workflows[0].flows.length, 0)
  assert.equal(data.workflows[0].count, 0)
  assert.equal(data.tools[0].uses.length, 0)
  assert.equal(data.runs[0].published, false)
})
test('two retries, one evidence edge from the first attempt, no fallback', () => {
  const attempts = [
    { id: 'a1', job_id: 'a', number: 1, sources: [] },
    { id: 'a2', job_id: 'a', number: 2, sources: [] },
    {
      id: 'b1',
      job_id: 'b',
      number: 1,
      sources: [{ name: 'id', field: 'alarm.id', job_id: 'a', attempt_id: 'a1', number: 1 }],
    },
  ]
  const { record } = indexGraph({ ...payload, record: { ...proc, id: 'run', workflow_id: 'p', attempts } })
  assert.equal(receipts(record)[0].from.id, 'a1')
  assert.equal(actual(record).links.at(-1).a, 'a:a1')
  attempts[0].restricted = true
  assert.deepEqual(receipts(record), [])
  attempts.shift()
  assert.deepEqual(receipts(record), [])
})
test('all 300 publications and 81 jobs across 40 stages stay in the graph at narrow and wide sizes', () => {
  const roster = Array.from({ length: 300 }, (_, i) => ({
    ...proc,
    id: 'p' + i,
    system_id: ['EMS', 'FDC', 'MES'][i % 3],
  }))
  const stages = Array.from({ length: 40 }, (_, i) => ({
    id: 's' + i,
    name: '단계 ' + i,
    jobs: Array.from({ length: i === 0 ? 3 : 2 }, (_, j) => node(i + '-' + j, false)),
  }))
  const many = indexGraph({ ...payload, workflows: [{ ...proc, stages }] })
  const structure = related(many.workflows[0], false)
  assert.equal(structure.nodes.length, 121)
  const chart = overview(roster)
  assert.equal(chart.nodes.length, 303)
  for (const [w, h] of [
    [360, 510],
    [1024, 620],
    [1920, 1080],
  ])
    for (const graph of [chart, structure]) {
      const points = layout(graph, w, h)
      assert.equal(points.size, graph.nodes.length)
      for (const item of points.values()) {
        assert.ok(item.x > 0 && item.x < w && item.y > 0 && item.y < h && item.r > 0)
      }
      for (const edge of graph.links) assert.ok(points.has(edge.a) && points.has(edge.b))
    }
})
test('stage numbers stay ordered in both layouts and repeated calls have distinct labels', () => {
  const stages = Array.from({ length: 40 }, (_, i) => ({
    id: 's' + i,
    name: '준비',
    jobs: [node('a' + i), node('b' + i)],
  }))
  const multi = indexGraph({ ...payload, workflows: [{ ...proc, stages }] })
  const current = multi.workflows[0]
  const calls = usage(multi.tools[0]).nodes.filter((n) => n.numbered)
  assert.equal(new Set(calls.map((n) => n.job.no)).size, 80)
  assert.equal(related(current, true).nodes.filter((n) => n.numbered).length, 80)
  const map = related(current, false)
  for (const [width, height] of [
    [320, 460],
    [900, 630],
  ]) {
    const positions = layout(map, width, height)
    let prev = null
    for (const stage of stages) {
      const center = positions.get('s:' + stage.id)
      if (prev) assert.ok(center.y > prev.y || (center.y === prev.y && center.x > prev.x))
      for (const job of stage.jobs) assert.ok(positions.get('j:' + job.id).y > center.y)
      prev = center
    }
  }
  const two = layout(related(indexGraph(payload).workflows[0], false), 900, 630)
  assert.equal(two.get('s:prep').y, two.get('j:a').y)
  assert.ok(two.get('s:check').y > two.get('s:prep').y)
})
