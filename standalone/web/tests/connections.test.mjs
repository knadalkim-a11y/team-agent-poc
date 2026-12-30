import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseWork,
  updateConnections,
  catalogForEditor,
  checkApiChanges,
} from '../src/domain/graph/editConnections.js'
import {
  withLinks,
  validateLink,
  newLink,
  screened,
  usedBy,
  sourcesFor,
  connectionRows,
  connectionSummary,
  firstIssue,
} from '../src/domain/connections/plan.js'
import { selectedSystems, scopedGraph } from '../src/domain/graph/systems.js'
import { previewTask, rowsFromExample } from '../src/domain/connections/preview.js'
import { responseOptions, mappedColumns } from '../src/domain/connections/responseFields.js'

const sample = {
  area: [
    {
      name: '1',
      events: [
        { id: 'X', severity: 3 },
        { id: 'Y', severity: 1 },
      ],
      parts: [{ piece: 1 }],
    },
    { name: '2', events: [{ id: 'X', severity: 4 }], parts: [{ piece: 2 }] },
    { name: '3', events: [], parts: [] },
  ],
}
const grain = 'area[].events[]'
const level = grain + '.severity'
const events = responseOptions(JSON.stringify(sample)).find((o) => o.path === grain)
const head = {
  id: 'events',
  version: 1,
  name: '알람 조회',
  method: 'GET',
  inputs: [],
  result_path: grain,
  example: sample,
  fields: mappedColumns(events.columns, []),
}
const child = {
  id: 'assign',
  version: 2,
  name: '담당 팀',
  method: 'GET',
  example: {
    list: [
      { unit: '1', code: 'X', team: '가' },
      { unit: '2', code: 'X', team: '나' },
    ],
  },
  result_path: 'list',
  inputs: ['unit', 'code'].map((name) => ({
    name,
    type: 'string',
    required: true,
    sample_match: { field: name },
  })),
  fields: ['unit', 'code', 'team'].map((path) => ({ path, label: path, type: 'string' })),
}
const a = newLink(head, 'first')
a.filters = [{ field: level, op: 'gte', value: 3 }]
const each = (field, mode = 'each') => ({ result: { job_id: 'j1', connection_id: 'first', field, mode } })
const b = {
  ...newLink(child, 'second'),
  inputs: { unit: each('area[].name'), code: each(grain + '.id') },
}
const j = { id: 'j1', name: '작업', api_connections: [a, b], deps: [] }
const steps = [{ node: j, no: '1.1' }]
const ops = [head, child]
test('A job can retain or reduce its existing chain, but may never gain a second API', () => {
  const def = (links, id = j.id) => ({
    nodes: { [id]: { ...j, id, type: 'j', api_connections: links } },
  })
  const single = def([a]),
    old = def([a, b])
  assert.doesNotThrow(() => checkApiChanges({ nodes: {} }, single))
  assert.doesNotThrow(() => checkApiChanges(old, single))
  assert.doesNotThrow(() => checkApiChanges(old, def([{ ...b, version: 3 }, a])))
  for (const next of [
    def([a, b], 'other'),
    def([a, { ...b, id: 'new' }]),
    def([a, { ...b, operation_id: a.operation_id }]),
    def([a, b, a]),
  ])
    assert.throws(() => checkApiChanges(old, next), /하나만/)
  assert.throws(() => checkApiChanges(single, old), /하나만/)
  const original = structuredClone(single)
  assert.throws(() => updateConnections(single.nodes.j1, { api_connections: [a, b] }, ops), /하나만/)
  assert.deepEqual(single, original)
  single.nodes.j1.api_binding = a
  assert.throws(() => checkApiChanges(original, single), /하나만/)
})
test('Registers everyday text or spreadsheet rows in GSOP order', () => {
  const stages = parseWork(
    '단계\t작업\t수행 내용\t기준\n점검\t조회\t목록을 찾는다\t한 건 이상\n\t확인\n[조치]\n- 조치 기록',
  )
  assert.equal(stages.length, 2)
  assert.deepEqual(
    stages.flatMap((g) => g.jobs.map((v) => v.name)),
    ['조회', '확인', '조치 기록'],
  )
  assert.equal(stages[0].jobs[0].instructions, '목록을 찾는다')
})
test('Infers a grain and scalar ancestor fields without including sibling arrays', () => {
  assert.equal(events.count, 3)
  assert.deepEqual(
    events.columns.map((c) => c.path),
    ['area[].name', grain + '.id', level],
  )
  assert.deepEqual(
    rowsFromExample(head).map((x) => [x['area[].name'], x[grain + '.id']]),
    [
      ['1', 'X'],
      ['1', 'Y'],
      ['2', 'X'],
    ],
  )
  const nested = responseOptions('[{"id":1,"items":[{"qty":10}]}]').find((x) => x.path === '$[].items[]')
  assert.equal(nested.columns[0].path, '$[].id')
  assert.throws(() => responseOptions('{"token":"private"}'))
  assert.throws(() => responseOptions('{"data":[]}'))
  assert.equal(
    responseOptions('[{"common":3,"optional":"Y"},{"common":2.5}]')[0].columns[0].type,
    'number',
  )
})
test('A dry preview matches each API input as a pair and is scoped to its connection', () => {
  const p = previewTask(steps, j, ops)
  assert.deepEqual(
    p.map((r) => [r.received, r.count, r.requests.length]),
    [
      [3, 2, 1],
      [2, 2, 2],
    ],
  )
  assert.deepEqual(
    p[1].items.map((r) => r.row.team),
    ['가', '나'],
  )
  assert.deepEqual(p[1].requests[1].values, { unit: '2', code: 'X' })
  assert.equal(previewTask(steps, j, [head, { ...child, example: null }]).length, 1)
  assert.equal(
    previewTask(steps, j, ops, [{ ...a, filters: [{ field: level, op: 'gt', value: 7 }] }, b])[1].requests
      .length,
    0,
  )
  assert.equal(
    previewTask(steps, j, ops, [a, { ...b, inputs: { ...b.inputs, code: each(grain + '.id', 'one') } }])
      .length,
    1,
  )
})
test('Explicit dependencies survive link changes and auto-generated ones disappear', () => {
  const node = { id: 'j2', name: '후속', deps: ['manual'], mode: 'human' }
  updateConnections(node, withLinks(node, [b]), ops)
  assert.deepEqual(node.deps, ['manual', 'j1'])
  assert.deepEqual(node.connection_deps, ['j1'])
  assert.equal(node.mode, 'tool')
  const both = [...steps, { node, no: '1.2' }]
  assert.ok(usedBy(j, 'first', both).length)
  assert.equal(previewTask(both, node, ops)[0].count, 2)
  updateConnections(node, withLinks(node, []), ops)
  assert.deepEqual(node.deps, ['manual'])
  assert.equal(node.mode, 'human')
})
test('A backward or write binding is rejected and the same operation can be pinned twice', () => {
  assert.ok(validateLink(b, child, []))
  assert.ok(validateLink(b, { ...child, method: 'POST' }, sourcesFor([], j, 1, ops)))
  assert.ok(!validateLink(b, child, sourcesFor([], j, 1, ops)))
  const pinned = catalogForEditor(
    { apis: [{ ...head, state: 'active', can_use: true, version: 2 }], services: [] },
    new Map([['old', head]]),
  )
  assert.deepEqual(
    pinned.map((p) => [p.version, p.selectable]),
    [
      [2, true],
      [1, false],
    ],
  )
  assert.deepEqual(
    previewTask(steps, j, ops, [a, { ...a, id: 'again', filters: [] }]).map((d) => d.count),
    [2, 3],
  )
})
test('Column comparisons allow outside either end of the permitted range', () => {
  const l = {
    match: 'any',
    filters: [
      { field: 'x', op: 'lt', other: 'min' },
      { field: 'x', op: 'gt', other: 'max' },
    ],
  }
  assert.deepEqual(
    [4, 5, 6, 7].map((x) => screened(l, { x, min: 5, max: 6 })),
    [true, false, false, true],
  )
})
test('Scope is permission-limited, keeps shared and unused APIs, and honors a direct link', () => {
  const workflows = ['EMS', 'APC', 'FDC'].map((id) => ({ id, system_id: id }))
  const uses = workflows.map((proc) => ({ proc }))
  const tools = [
    { id: 'common', uses },
    { id: 'fresh', uses: [] },
    { id: 'only', uses: [uses[2]] },
  ]
  const graph = {
    workflows,
    byId: new Map(workflows.map((p) => [p.id, p])),
    tools,
    toolById: new Map(tools.map((t) => [t.id, t])),
    systems: workflows.map((p) => p.id),
    managed_systems: ['EMS', 'FDC'],
    runs: workflows,
    services: [],
  }
  const selection = selectedSystems(graph, ['EMS', 'APC', 'hidden'], {})
  const v = scopedGraph(graph, selection)
  assert.deepEqual(v.managed_systems, ['EMS'])
  assert.equal(v.runs.length, 2)
  assert.deepEqual(
    v.tools.map((t) => t.uses.length),
    [2, 0],
  )
  assert.equal(graph.tools[0].uses.length, 3)
  assert.deepEqual(selectedSystems(graph, selection, { tool: 'only' }), ['FDC'])
  assert.deepEqual(selectedSystems(graph, selection, { id: 'FDC' }), ['FDC'])
  assert.deepEqual(selectedSystems(graph, ['hidden'], {}), graph.systems)
})
test('An explicit read sequence pauses after the first confirmation and never repeats an attempt', async () => {
  const { readSequence } = await import('../src/domain/graph/actions.js')
  const nodes = {
    root: { id: 'root', type: 'p', children: ['stage'] },
    stage: { id: 'stage', type: 't', parent: 'root', children: ['one', 'two', 'three'] },
  }
  const jobs = ['one', 'two', 'three'].map((id, index) => ({
    no: '1.' + (index + 1),
    node: (nodes[id] = {
      type: 'j',
      id,
      parent: 'stage',
      mode: 'tool',
      result_block: 'human_confirm',
      human_confirmation: index === 1,
      api_connections: [a],
    }),
  }))
  const run = {
    definition: { nodes, job_order: 'sequential' },
    can_write: true,
    jobs: Object.fromEntries(jobs.map(({ node }) => [node.id, { status: 'pending', can_execute: true }])),
  }
  assert.deepEqual(
    readSequence(run, jobs, 'one').map((v) => v.id),
    ['one', 'two'],
  )
  assert.equal(readSequence(run, jobs, 'two').length, 0)
  run.jobs.one.status = 'completed'
  assert.deepEqual(
    readSequence(run, jobs, 'two').map((v) => v.id),
    ['two'],
  )
  nodes.two.human_confirmation = false
  assert.equal(readSequence(run, jobs, 'two').length, 2)
  nodes.three.inputs = [{ id: 'owner' }]
  assert.equal(readSequence(run, jobs, 'two').length, 1)
  run.jobs.two.current_attempt = 'attempt-id'
  assert.equal(readSequence(run, jobs, 'two').length, 0)
})

test('Run order bypasses only excluded implicit gates and still requires real sources', async () => {
  const { availableJob, readSequence, requires, outline } = await import('../src/domain/graph/actions.js')
  const ids = ['one', 'two', 'three']
  const nodes = {
    root: { type: 'p', children: ['stage'] },
    stage: { type: 't', parent: 'root', children: ids },
  }
  for (const id of ids)
    nodes[id] = {
      id,
      type: 'j',
      parent: 'stage',
      mode: 'tool',
      api_connections: [{ inputs: {} }],
      result_block: 'human_confirm',
      human_confirmation: id === 'two',
    }
  const definition = { nodes, job_order: 'sequential' }
  const run = {
    definition,
    can_write: true,
    jobs: Object.fromEntries(
      ids.map((id) => [id, { can_execute: true, status: id === 'two' ? 'excluded' : 'pending' }]),
    ),
  }
  const { jobs } = outline(definition)
  assert.deepEqual(requires(definition, nodes.three), ['two'])
  assert.deepEqual(requires(definition, nodes.three, run.jobs), ['one'])
  assert.deepEqual(
    readSequence(run, jobs, 'one').map((v) => v.id),
    ['one', 'three'],
  )
  assert.equal(availableJob(run, 'three'), false)
  run.jobs.one.status = 'completed'
  assert.equal(availableJob(run, 'three'), true)
  run.jobs.two.status = 'blocked'
  assert.equal(availableJob(run, 'three'), false)
  run.jobs.two.status = 'excluded'
  nodes.three.deps = ['two']
  assert.equal(availableJob(run, 'three'), false)
  nodes.three.deps = []
  nodes.three.api_connections[0].inputs = { line: { result: { job_id: 'two' } } }
  assert.equal(availableJob(run, 'three'), false)
  run.jobs.one.status = 'pending'
  assert.deepEqual(
    readSequence(run, jobs, 'one').map((v) => v.id),
    ['one'],
  )
  definition.job_order = 'dependencies'
  assert.equal(availableJob(run, 'three'), false)
  nodes.three.api_connections[0].inputs = {}
  assert.equal(availableJob(run, 'three'), true)
})

test('disconnecting the last read preserves only the human verdict and its two destinations', () => {
  const route = {
    mode: 'branch',
    judge: true,
    otherwise: 'ok',
    otherCaption: '정상',
    rules: [
      {
        field: '@verdict',
        op: 'eq',
        value: 'action_required',
        match: 'any',
        caption: '점검',
        to: 'inspect',
      },
    ],
  }
  const node = {
    id: 'check',
    mode: 'tool',
    inputs: [],
    api_connections: [{ id: 'read', inputs: {} }],
    route: { ...route, connection_id: 'read', emptyMode: 'verify', fail: 'fail', empty: 'empty' },
    local_result: true,
  }
  updateConnections(node, withLinks(node, []), [])
  assert.equal(node.mode, 'human')
  assert.deepEqual(node.route, route)
  assert.equal(node.local_result, undefined)
})

test('Sequential validation resolves the same calls and fields as the connection picker', () => {
  const later = { ...j, id: 'j2', api_connections: [b] }
  const full = [...steps, { no: '2.1', node: later }]
  const [local, next] = connectionRows(full, ops)
  assert.equal(firstIssue(local), '')
  assert.equal(firstIssue(next), '')
  assert.deepEqual(local[1].sources, sourcesFor([], j, 1, ops))
  assert.equal(local[1].sources.length, 1)
  assert.deepEqual(next[0].sources, [sourcesFor(steps, later, 0, ops)[0]])
  assert.equal(
    connectionSummary(b, child, next[0].sources),
    connectionSummary(b, child, sourcesFor(steps, later, 0, ops)),
  )
  assert.match(connectionSummary(b, child, next[0].sources), /1\.1 작업/)
  for (const extra of [{ local_result: true }, { route: { mode: 'end' } }]) {
    const [inside, outside] = connectionRows([{ node: { ...j, ...extra } }, full[1]], ops)
    assert.equal(firstIssue(inside), '')
    assert.equal(outside[0].sources.length, 0)
    assert.match(firstIssue(outside), /1번 API/)
  }
  assert.equal(connectionRows(full.slice().reverse(), ops)[0][0].sources.length, 0)
  assert.equal(connectionRows([{ node: { ...j, api_connections: [b, a] } }], ops)[0][0].sources.length, 0)
  assert.equal(connectionRows(steps, [child])[0][1].sources.length, 0)
  assert.equal(
    connectionRows([{ node: { ...j, api_connections: [{ ...a, version: 2 }, b] } }], ops)[0][1].sources
      .length,
    0,
  )
})

test('One large chain resolves only earlier references without rescanning every available field', () => {
  let reads = 0
  const measured = {
    ...head,
    get fields() {
      reads++
      return head.fields
    },
  }
  const many = Array.from({ length: 80 }, (_, i) => {
    const second = structuredClone(b)
    for (const input of Object.values(second.inputs)) input.result.job_id = 'job' + i
    return { node: { ...j, id: 'job' + i, api_connections: [a, second] } }
  })
  const snapshot = structuredClone(many)
  const chains = connectionRows(many, [measured, child])
  assert.equal(chains.length, 80)
  assert.equal(chains.at(-1)[1].sources[0].job_id, 'job79')
  assert.equal(reads, 80 * a.outputs.length)
  assert.deepEqual(many, snapshot)
})
