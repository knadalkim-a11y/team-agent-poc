import assert from 'node:assert/strict'
import test from 'node:test'
import { hrefFor, lessons, parseLocation } from '../src/app/routes.js'
import {
  updateConnections,
  catalogForEditor,
  issuesFor,
} from '../src/features/builder/editConnections.js'
import { argumentsFor, rowsFromExample } from '../src/features/connections/preview.js'
import { connectionSummary, screened, withLinks } from '../src/features/connections/plan.js'
import { indexGraph } from '../src/features/procedures/model.js'
import { selectedSystems } from '../src/features/procedures/systems.js'

test('training deep links contain only the allowlisted lesson, never work keys or choices', () => {
  for (const view of lessons) {
    const route = { space: 'guide', alias: view }
    const href = hrefFor({ ...route, id: 'work', run: 'run', people: 10, view })
    assert.equal(href, view === 'rooms' ? '/examples' : '/examples?view=' + view)
    const url = new URL(href, 'https://example.test')
    url.searchParams.set('job', 'job')
    url.searchParams.set('reader', '1')
    assert.deepEqual(parseLocation(url), route)
  }
  assert.deepEqual(parseLocation({ pathname: '/examples', search: '?view=constructor&run=secret' }), {
    space: 'guide',
    alias: 'rooms',
  })
})

const each = (field) => ({ result: { field, mode: 'each' } })

test('a bookmark opens an ordinary publication even outside the saved system scope', () => {
  const graph = indexGraph({
    systems: ['EMS', 'APC'],
    workflows: [
      { id: 'proc-ems', alias: 'equipment', name: '현장 점검', system_id: 'EMS', version: 4, stages: [] },
    ],
    services: [],
    apis: [],
    versions: [],
    runs: [],
  })
  const { alias } = parseLocation({ pathname: '/examples', search: '?view=equipment&v=1&id=private' })
  const { id, version } = graph.workflows.find((p) => p.alias === alias)
  const route = { space: 'guide', id, version }
  assert.deepEqual(selectedSystems(graph, ['APC'], route), ['EMS'])
  assert.equal(hrefFor(route), '/procedures?id=proc-ems&v=4')
})

test('a saved selection remains a selection when the author edits a filter or confirmation', () => {
  const op = { id: 'api-list', version: 1, inputs: [{ name: 'line', type: 'string' }] }
  const choice = {
    id: 'line',
    type: 'single',
    source: { api_operation_id: op.id, api_connection_id: 'equipment' },
    options: [
      { id: 'A', name: 'A라인' },
      { id: 'B', name: 'B라인' },
    ],
  }
  const node = { id: 'find', inputs: [choice], human_confirmation: false }
  const link = {
    id: 'equipment',
    operation_id: op.id,
    version: 1,
    inputs: { line: { input: 'line' } },
    filters: [{ field: 'status', op: 'eq', value: '가동' }],
  }
  updateConnections(node, withLinks(node, [link]), [op])
  assert.deepEqual(node.inputs, [choice])
  assert.equal(node.human_confirmation, false)
  updateConnections(node, withLinks(node, []), [op])
  assert.deepEqual(node.inputs, [])
})

test('reusable contract selection follows the normal use and version checks', () => {
  const op = {
    id: 'api-1',
    name: '설비 목록 조회',
    service_id: 'svc',
    test_values: { line: 'A' },
    state: 'active',
    version: 2,
    can_use: true,
  }
  const catalog = {
    apis: [op, { ...op, id: 'api-2', state: 'withdrawn' }, { ...op, id: 'api-3', can_use: false }],
    services: [{ id: 'svc', name: '조회 서비스' }],
  }
  const current = catalogForEditor(catalog, new Map([['older', { ...op, version: 1 }]]))
  assert.deepEqual(
    current.map((i) => [i.id, i.version, i.selectable]),
    [
      ['api-1', 2, true],
      ['api-1', 1, false],
    ],
  )
  assert.equal(current[0].service, '조회 서비스')
})

test('a repeated alarm code remains paired with its own parent equipment in the editor', () => {
  const base = 'result.equipment[]',
    key = base + '.eqId',
    alarm = base + '.alarms[]',
    code = alarm + '.code'
  const rows = rowsFromExample({
    result_path: alarm,
    fields: [{ path: key }, { path: code }],
    example: {
      result: {
        equipment: [
          { eqId: 'EQ-01', alarms: [{ code: 'A01' }] },
          { eqId: 'EQ-02', alarms: [{ code: 'A01' }] },
          { eqId: 'EQ-03', alarms: [] },
        ],
      },
    },
  })
  const data = { items: rows.map((row) => ({ row })) }
  const inputs = { eq_id: each(key), code: each(code) }
  assert.deepEqual(
    argumentsFor(inputs, () => data, 2),
    [
      { eq_id: 'EQ-01', code: 'A01' },
      { eq_id: 'EQ-02', code: 'A01' },
    ],
  )
  assert.throws(() => argumentsFor(inputs, () => data, 1))
  assert.throws(() => argumentsFor(inputs, () => ({ items: [{ row: { [code]: 'A01' } }] }), 2))
  assert.deepEqual(
    argumentsFor(inputs, () => ({ items: [] }), 2),
    [],
  )
})

test('each LOT is compared to its own inclusive limits, with an empty result permitted', () => {
  const link = {
    match: 'any',
    filters: [
      { field: 'temp', op: 'lt', other: 'min' },
      { field: 'temp', op: 'gt', other: 'max' },
    ],
  }
  const rows = [
    { temp: 200, min: 200, max: 210 },
    { temp: 210, min: 200, max: 210 },
    { temp: 200, min: 201, max: 210 },
    { temp: 210, min: 201, max: 209 },
  ]
  assert.deepEqual(
    rows.filter((row) => screened(link, row)),
    rows.slice(2),
  )
  assert.equal(
    screened({ filters: [{ field: 'available', op: 'eq', value: true }] }, { available: false }),
    false,
  )
})

test('summary names the supplying API with the selected field and the filter value', () => {
  const op = {
    inputs: [{ name: 'asset' }],
    fields: [{ path: 'recorded', type: 'boolean', label: '전산 등록' }],
  }
  const origin = {
    job_id: 'find',
    connection_id: 'list',
    name: '설비 목록 조회',
    position: 1,
    no: '1.1',
    fields: [{ path: 'eqId', label: '설비 ID' }],
  }
  const link = {
    inputs: { asset: { result: { job_id: 'find', connection_id: 'list', field: 'eqId', mode: 'each' } } },
    filters: [{ field: 'recorded', op: 'eq', value: false }],
  }
  assert.equal(
    connectionSummary(link, op, [origin]),
    '1.1 작업 · 1번 설비 목록 조회 → 설비 ID별 · 전산 등록 ‘아니요’만 선택',
  )
})

test('the editor identifies mixed sources before sending a save request', () => {
  const bound = (operation_id) => ({
    node: { id: operation_id, name: operation_id, api_binding: { operation_id, version: 1 } },
  })
  const ops = [
    { id: 'local', version: 1, local: true },
    { id: 'external', version: 1 },
  ]
  const human = { node: { id: 'manual', mode: 'human' } }
  assert.deepEqual(issuesFor([bound('local'), human], ops), [])
  assert.deepEqual(issuesFor([bound('external'), human], ops), [])
  for (const other of [bound('external'), { node: { id: 'review', mode: 'ai' } }]) {
    const [issue] = issuesFor([bound('local'), other], ops)
    assert.equal(issue.id, 'local')
    assert.match(issue.message, /다른 절차/)
  }
})

test('a new run prompt inherits labeled choices but accepts the original API wire ID', () => {
  const options = [
    { id: 'day', name: '주간' },
    { id: 'night', name: '야간' },
  ]
  const op = {
    id: 'api',
    version: 1,
    name: '설비 점검 이력 조회',
    inputs: [{ name: 'shift', label: '근무조', type: 'string', options }],
  }
  const node = { id: 'task', inputs: [] }
  const links = [
    { id: 'checks', operation_id: 'api', version: 1, inputs: { shift: { input: 'run-shift' } } },
  ]
  updateConnections(node, withLinks(node, links), [op])
  assert.deepEqual(node.inputs[0].options, options)
  assert.equal(node.inputs[0].type, 'single')
  assert.equal(node.inputs[0].id, 'run-shift')
})
