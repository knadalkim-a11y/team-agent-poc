import assert from 'node:assert/strict'
import test from 'node:test'
import { routeLinks, taskLinks, taskSummary } from '../src/features/procedures/taskLinks.js'
import {
  affectedJobs,
  filterProcedures,
  indexGraph,
  receipts,
  procedureRuns,
  currentJob,
} from '../src/features/procedures/model.js'
import { scopedGraph, selectedSystems } from '../src/features/procedures/systems.js'
import { publishedPaths, graphReachable, grouped, transfer } from '../src/features/builder/paths.js'
import {
  layout,
  overview,
  related,
  actual,
  usage,
  overviewLabels,
  wrapEdge,
  linkCurve,
} from '../src/features/knowledge/layout.js'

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
  const { record } = indexGraph({
    ...payload,
    record: { ...proc, id: 'run', workflow_id: 'p', attempts },
  })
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

test('overview fits labels to free space around every system, without obscuring other nodes', () => {
  const roster = ['EMS', 'APC', 'FDC', 'EGIS'].flatMap((system_id, i) =>
    Array.from({ length: [10, 4, 5, 3][i] }, (_, n) => ({
      id: system_id + '-' + n,
      name: '지그 정기점검 ' + n,
      system_id,
      category: 'ops',
    })),
  )
  for (const [w, h] of [
    [390, 658],
    [1219, 790],
    [1820, 910],
  ]) {
    const points = layout(overview(roster), w, h)
    const labels = overviewLabels(points, w, h)
    assert.equal(points.size, 26)
    assert.ok(labels.size >= (w > 400 ? 21 : 10), [w, labels.size])
    const boxes = Array.from(points.values(), ({ x, y, r }) => ({
      left: x - r,
      top: y - r,
      right: x + r,
      bottom: y + r,
    }))
    for (const { rect } of labels.values()) {
      assert.ok(rect.left >= 0 && rect.top >= 0 && rect.right <= w && rect.bottom <= h)
      assert.ok(
        !boxes.some(
          (b) => rect.left < b.right && rect.right > b.left && rect.top < b.bottom && rect.bottom > b.top,
        ),
      )
      boxes.push(rect)
    }
  }
})

test('only a forward handoff between rows takes the inter-row lane', () => {
  const a = { cluster: true, x: 820, y: 70, row: 0, r: 12, slot: 1 }
  const b = { cluster: true, x: 46, y: 170, row: 1, r: 12, slot: 0 }
  const lane = wrapEdge(a, b)
  assert.ok(lane.y > a.y + a.r && lane.y < b.y - 55)
  assert.match(lane.d, / H /)
  assert.ok(!wrapEdge(b, a))
  assert.ok(!wrapEdge(a, { ...b, row: 0 }))
  assert.ok(!wrapEdge(a, { ...b, slot: 1 }))
})

test('diametric result wires keep field labels off the procedure in API and record views', () => {
  const hub = { x: 420, y: 336, r: 30 }
  const endpoint = (x, y) => ({ x, y, r: 22 })
  const a = endpoint(420, 64),
    b = endpoint(420, 608)
  const named = linkCurve(a, b, 24, hub)
  assert.ok(named.x > hub.x + hub.r + 40)
  assert.ok(Math.abs(named.y - hub.y) < 3)
  assert.ok(linkCurve(a, b, 76, hub).x > named.x + 20)
  const left = endpoint(105, 336),
    right = endpoint(735, 336)
  for (const [start, end] of [
    [left, right],
    [right, left],
  ]) {
    assert.ok(linkCurve(start, end, 24, hub).y < hub.y - hub.r - 15)
  }
  assert.deepEqual(linkCurve(a, right, 24, hub), linkCurve(a, right, 24))
  assert.doesNotMatch(linkCurve(a, a, 24, hub).d, /Infinity|NaN/)
})

test('procedure view only traces authorized direct fields, independently of order and prerequisites', () => {
  const another = { ...follow, id: 'b2' }
  const next = {
    ...follow,
    id: 'remote',
    deps: ['b'],
    api: { ...follow.api, inputs: [{ ...follow.api.inputs[0], job_id: 'b' }] },
  }
  const restricted = { ...follow, id: 'blocked', api: { restricted: true } }
  const jobs = [task, follow, human, another, next, restricted]
  const p = indexGraph({
    ...payload,
    workflows: [{ ...proc, stages: [{ id: 'all', name: '확인', jobs }] }],
  }).workflows[0]
  assert.equal(taskLinks(null).peers.size, 0)
  const links = taskLinks(p.byId.get('a'))
  assert.deepEqual([...links.peers.keys()], ['b', 'b2'])
  assert.equal(links.bundles.length, 1)
  assert.deepEqual(links.bundles[0].ids, ['b', 'b2'])
  assert.equal(links.peers.get('b').label, '알람 ID')
  assert.equal(taskLinks(p.byId.get('c')).peers.size, 0)
  assert.equal(taskLinks(p.byId.get('blocked')).peers.size, 0)
  const mid = taskLinks(p.byId.get('b'))
  assert.equal(mid.peers.get('a').incoming, true)
  assert.equal(mid.peers.get('remote').incoming, false)
  assert.equal(mid.bundles.length, 2)
})

test('repeat uses are distinct even with equal output paths and several inputs on a single peer', () => {
  const call = (id, inputs = []) => ({ connection_id: id, ...task.api, inputs })
  const input = (name, job_id, connection_id) => ({
    name,
    job_id,
    connection_id,
    kind: 'result',
    field: 'alarm.id',
  })
  const jobs = [
    { ...node('a', false), connections: [call('one'), call('two', [input('id', 'a', 'one')])] },
    {
      ...node('b', false),
      deps: ['a'],
      connections: [call('one', [input('id', 'a', 'one'), input('other', 'a', 'two')])],
    },
    { ...node('c', false), deps: ['a'], connections: [call('one', [input('id', 'a', 'one')])] },
  ]
  jobs[0].connections[0].output_labels = { 'alarm.id': '인계할 알람' }
  const contract = { ...op, inputs: [...op.inputs, { name: 'other', label: '다른 ID' }] }
  const p = indexGraph({
    ...payload,
    versions: [contract],
    workflows: [{ ...proc, stages: [{ id: 'st', name: '알람', jobs }] }],
  }).workflows[0]
  const [a, b] = p.jobs
  assert.equal(a.uses[0].targets.length, 3)
  assert.equal(a.uses[0].targets[0].origin.label, '인계할 알람')
  assert.equal(a.uses[1].targets[0].origin.label, '알람 ID')
  assert.equal(contract.fields.find((f) => f.path === 'alarm.id').label, '알람 ID')
  assert.equal(a.targets.length, 3)
  const all = taskLinks(a)
  assert.equal(all.peers.get('b').label, '필드 2개')
  assert.equal(all.peers.size, 2)
  const keys = [...all.peers.get('b').fields.keys()]
  const single = taskLinks(a, { field: keys[0] })
  assert.equal(single.field.path, 'alarm.id')
  assert.deepEqual(single.bundles[0].ids, ['b', 'c'])
  assert.deepEqual([...taskLinks(a, { call: a.uses[1].id }).peers.keys()], ['b'])
  assert.equal(taskLinks(b, { field: keys[1] }).peers.get('a').edges[0].dest.name, 'other')

  // All calls show the distinct API rows of other jobs but do not draw
  // internal transfers until a call is selected.
  const open = taskLinks(a, {}, true)
  assert.deepEqual([...open.endpoints.keys()], ['b~one', 'c~one'])
  assert.deepEqual(open.bundles[0].centers, ['a~one', 'a~two'])
  assert.equal(open.endpoints.get('b~one').label, '필드 2개')
  const first = taskLinks(a, { call: 'a~one' }, true)
  assert.equal(first.bundles.length, 1)
  assert.equal(first.endpoints.get('b~one').color, open.endpoints.get('c~one').color)
  assert.deepEqual(first.bundles[0].ids, ['a~two', 'b~one', 'c~one'])
  assert.deepEqual([...first.peers.keys()], ['b', 'c'])
  assert.equal(first.endpoints.get('a~two').label, '인계할 알람')
  const second = taskLinks(a, { call: 'a~two' }, true)
  assert.equal(second.endpoints.get('a~one').incoming, true)
  assert.equal(second.endpoints.get('a~one').color, first.endpoints.get('a~two').color)
  assert.equal(second.endpoints.get('b~one').incoming, false)
  assert.equal(second.endpoints.get('b~one').label, '알람 ID')
  assert.deepEqual([...taskLinks(a, { call: 'a~two', field: keys[0] }, true).endpoints.keys()], ['a~one'])
  assert.deepEqual([...taskLinks(b, { call: 'b~one' }, true).endpoints.keys()], ['a~one', 'a~two'])
})

test('call rows omit missing, restricted and unselected outputs and never infer edges from order', () => {
  const jobs = [
    {
      ...node('a', false),
      connections: [
        { connection_id: 'hidden', restricted: true },
        { connection_id: 'omitted', ...task.api, outputs: [] },
        ...['hidden', 'omitted', 'missing'].map((connection_id, i) => ({
          ...task.api,
          connection_id: 'consumer' + i,
          inputs: [{ ...follow.api.inputs[0], connection_id }],
        })),
      ],
    },
  ]
  const [a] = indexGraph({
    ...payload,
    workflows: [{ ...proc, stages: [{ id: 'st', name: '알람', jobs }] }],
  }).workflows[0].jobs
  for (const use of a.uses) {
    const links = taskLinks(a, { call: use.id }, true)
    assert.equal(links.endpoints.size, 0)
    if (!use.op) assert.equal(links.active, undefined)
  }
})

test('job summaries use registered text with full instructions left intact', () => {
  assert.equal(taskSummary(human), human.name)
  const job = {
    ...human,
    instructions: '  설비 2.1의 상태를 확인합니다. 수리 기록도 검토합니다.\n다음 단계',
  }
  assert.equal(taskSummary(job), '설비 2.1의 상태를 확인합니다.')
  assert.match(job.instructions, /다음 단계$/)
  assert.equal(taskSummary({ ...job, instructions: '1. 설비 확인. 다음 단계' }), '1. 설비 확인.')
  assert.equal(taskSummary({ ...human, instructions: ' \n ' }), human.name)
})

test('routing follows physical card positions and keeps inbound and outbound ends distinct', () => {
  const center = { x: 200, y: 300, height: 64 }
  const positions = new Map([
    ['center', center],
    ['before', { x: 200, y: 50 }],
    ['after', { x: 200, y: 480 }],
    ['input', { x: 200, y: 605 }],
  ])
  const groups = [
    { key: 'id', incoming: false, centers: ['center'], ids: ['after', 'before'] },
    { key: 'line', incoming: true, centers: ['center'], ids: ['input'] },
  ]
  const paths = routeLinks(groups, positions, 298)
  assert.equal(paths.length, 3)
  assert.equal(new Set(paths.map((p) => p.key)).size, 3)
  const ports = paths.flatMap((p) => p.ports)
  const outside = ports.filter((p) => p.id !== 'center')
  assert.deepEqual(
    outside
      .filter((p) => p.receives)
      .map((p) => p.y)
      .sort((a, b) => a - b),
    [50, 480],
  )
  assert.equal(outside.find((p) => !p.receives).y, 605)
  const starts = ports.filter((p) => p.id === 'center')
  assert.equal(new Set(starts.map((p) => p.y)).size, 3)
  assert.ok(starts.every((p) => p.y > 268 && p.y < 332))
  assert.ok(paths.every((p) => p.x > 260 && p.x < 298))
})

test('a common output branches to exact rows and a distant connection can reuse the lane', () => {
  const points = new Map(
    ['a1', 'a2', 'b1', 'b2', 'b3', 'c1'].map((id, i) => [id, { x: 220, y: 50 + 44 * i, height: 40 }]),
  )
  const groups = [
    { key: 'x', centers: ['b1', 'b2'], ids: ['a1'], incoming: true },
    { key: 'y', centers: ['b3'], ids: ['c1'], incoming: false },
    { key: 'z', centers: ['b1'], ids: ['a2'], incoming: true },
  ]
  const paths = routeLinks(groups, points, 400)
  assert.equal(paths.length, 3)
  assert.equal(new Set(paths.map((p) => p.x)).size, 2)
  const fork = paths.find((p) => p.ports.length === 3)
  assert.deepEqual(
    fork.ports.filter((p) => p.receives).map((p) => p.id),
    ['b1', 'b2'],
  )
  assert.equal(fork.ports[0].id, 'a1')
  assert.ok(paths.every((p) => p.ports.every((port) => Math.abs(port.y - points.get(port.id).y) < 20)))
  assert.deepEqual(routeLinks(groups, new Map(), 400), [])
})

test('a small screen with many distinct fields keeps every endpoint beside the cards', () => {
  const center = { x: 200, y: 50, height: 63 }
  const groups = Array.from({ length: 100 }, (_, i) => ({
    key: String(i),
    centers: ['center'],
    incoming: false,
    ids: [String(i)],
  }))
  const points = new Map(groups.map(({ key }, i) => [key, { x: 200, y: 140 + 90 * i }]))
  points.set('center', center)
  const paths = routeLinks(groups, points, 298)
  assert.equal(paths.length, 1)
  assert.equal(paths[0].ports.filter((p) => p.receives).length, 100)
  assert.ok(paths[0].x > 260 && paths[0].x < 298)
  assert.equal(paths[0].color, 'bundle')
})

test('live runs are grouped by procedure after scoping, while history follows closing time', () => {
  const active = {
    workflow_id: proc.id,
    version: 3,
    system_id: 'EMS',
    status: 'running',
    id: 'r1',
    job_states: { a: 'failed', b: 'excluded', c: 'pending' },
    current_job: 'c',
  }
  const other = { ...active, workflow_id: 'withdrawn', system_id: 'FDC', id: 'private' }
  const older = { ...active, id: 'r0', version: 2 }
  const done = { ...active, id: 'done', status: 'completed', closed_at: '2026-12-10T09:11:13Z' }
  const stopped = { ...active, id: 'stopped', status: 'cancelled', updated_at: '2026-12-11T01:02:03Z' }
  const raw = indexGraph({
    ...payload,
    systems: ['EMS', 'FDC'],
    managed_systems: ['EMS'],
    runs: [active, done, other, stopped, older],
  })
  const data = procedureRuns(scopedGraph(raw, ['EMS']))
  assert.deepEqual([...data.ongoing.keys()], ['p'])
  assert.deepEqual(
    data.ongoing.get('p').map((r) => r.id),
    ['r1', 'r0'],
  )
  assert.deepEqual(
    data.history.map((r) => r.id),
    ['stopped', 'done'],
  )
  assert.deepEqual(selectedSystems(raw, ['EMS'], { id: 'withdrawn' }), ['FDC'])
  const first = data.byId.get('p')
  const [run, previous] = data.ongoing.get('p')
  assert.equal(currentJob(first, run).id, 'c')
  assert.equal(currentJob(first, { ...run, current_job: '' }), null)
  assert.equal(currentJob(first, previous), null)
  assert.equal(currentJob(first, { ...run, workflow_id: 'other' }), null)
  assert.equal(
    currentJob(first, {
      ...run,
      current_job: null,
      job_states: { a: 'completed', b: 'pending', c: 'running' },
    }).id,
    'c',
  )
  assert.equal(procedureRuns(null), null)
})

test('the public execution map takes its paths and field handoffs from different authorized sources', () => {
  const branch = structuredClone(proc)
  branch.stages[0].jobs[0].outcomes = [
    { via: 'match', rule: 1, to: 'b' },
    { via: 'otherwise', to: '' },
    { via: 'empty', to: 'c' },
    { via: 'fail', to: 'c' },
  ]
  branch.stages[1].jobs[0].outcomes = [{ via: 'end', to: '' }]
  branch.stages[1].jobs[1].outcomes = [{ via: 'next', to: '' }]
  const project = () => publishedPaths(indexGraph({ ...payload, workflows: [branch] }).workflows[0])
  const paths = project()
  assert.deepEqual([...graphReachable(paths)], ['a', 'b', 'c'])
  assert.deepEqual(
    grouped(paths, 'a').map((g) => [g.to, g.list.map((e) => e.text)]),
    [
      ['b', ['조건 1']],
      ['', ['그 외 결과']],
      ['c', ['결과 없음', '호출 실패']],
    ],
  )
  assert.deepEqual(grouped(paths, 'b'), [])
  assert.deepEqual(grouped(paths, 'c'), [])
  assert.deepEqual(transfer(paths, 'a', 'b'), ['알람 ID'])
  assert.deepEqual(transfer(paths, 'a', 'c'), [])
  branch.stages[0].jobs[0].api = { restricted: true }
  const restricted = project()
  assert.deepEqual(transfer(restricted, 'a', 'b'), [])
  assert.deepEqual(restricted.steps[0].inputs, [])
  assert.equal(restricted.steps[0].restricted, true)
})

test('active path omits alternatives only for the exact open publication, without altering server totals', () => {
  const branch = structuredClone(proc)
  branch.stages[0].jobs[0].outcomes = [
    { via: 'match', rule: 1, to: 'b' },
    { via: 'otherwise', to: 'c' },
  ]
  branch.stages[1].jobs[0].outcomes = [{ via: 'end', to: '' }]
  branch.stages[1].jobs[1].outcomes = [{ via: 'end', to: '' }]
  const run = {
    id: 'now',
    workflow_id: 'p',
    version: 3,
    current_job: 'b',
    status: 'active',
    job_states: { a: 'completed', b: 'pending', c: 'pending' },
    completed: 1,
    total: 3,
  }
  const project = (changes = {}) =>
    indexGraph({
      ...payload,
      workflows: [branch],
      runs: [{ ...run, ...changes }],
    }).runs[0]
  const current = project()
  assert.equal(current.total, 3)
  assert.equal(current.pathTotal, 2)
  assert.deepEqual([...current.other], ['c'])
  assert.equal(project({ version: 2 }).pathTotal, undefined)
  assert.equal(project({ current_job: 'missing' }).pathTotal, undefined)
  assert.equal(project({ current_job: 'a' }).pathTotal, undefined)
  assert.equal(
    project({ job_states: { ...run.job_states, c: 'excluded' }, total: 2 }).pathTotal,
    undefined,
  )
  branch.stages[1].jobs[0].outcomes = [{ via: 'next', to: 'c' }]
  assert.equal(project().pathTotal, undefined)
  assert.equal(run.job_states.c, 'pending')
})

test('only the original authorized built-in publication has instructional branch text', () => {
  const branch = structuredClone(proc)
  Object.assign(branch, { version: 1, alias: 'inspection' })
  Object.assign(branch.stages[0].jobs[0], {
    id: 'lookup',
    outcomes: [{ via: 'match', rule: 1, to: 'b' }],
  })
  branch.stages[1].jobs[0].outcomes = [{ via: 'end', to: '' }]
  branch.stages[1].jobs[1].outcomes = [{ via: 'end', to: '' }]
  function label(changes, versions = [{ ...op, local: true }]) {
    const p = indexGraph({ ...payload, workflows: [{ ...branch, ...changes }], versions }).workflows[0]
    return publishedPaths(p).steps[0].exits[0].text
  }
  assert.equal(label({}), '가동 상태 = 이상')
  assert.equal(label({ alias: undefined }), '조건 1')
  assert.equal(label({ version: 2 }), '조건 1')
  assert.equal(label({}, []), '조건 1')
  assert.equal(label({}, [op]), '조건 1')
})
