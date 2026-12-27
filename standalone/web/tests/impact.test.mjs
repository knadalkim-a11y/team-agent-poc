import test from 'node:test'
import { priorValue, liveValue, planRequests, validateScope } from '../src/features/execution/scope.js'
import assert from 'node:assert/strict'
import {
  buildTransfer,
  countHint,
  neighborsOf,
  planForRun,
  routedUsage,
  sampleScope,
  selectedFor,
} from '../src/features/execution/impact.js'

function inspection() {
  const example = [
    { code: 'A', status: '이상' },
    { code: 'B', status: '정상' },
    { code: 'A', status: '이상' },
  ]
  const source = { l: { id: 'list' }, op: { fields: [{ path: 'code' }, { path: 'status' }], example } }
  const op = {
    id: 'get',
    name: '이력',
    version: 2,
    method: 'GET',
    inputs: [{ name: 'id', type: 'string', label: '설비' }],
  }
  const ref = { job_id: 'find', connection_id: 'list', field: 'code', mode: 'each' }
  const link = {
    id: 'details',
    operation_id: 'get',
    version: 2,
    inputs: { id: { result: ref } },
    per: 'unique',
  }
  const node = { id: 'check', api_connections: [link] }
  const rule = { field: 'status', op: 'eq', match: 'any', value: '이상', onlyMatches: true, to: node.id }
  const route = { connection_id: 'list', mode: 'branch', rules: [rule] }
  const connection = {
    id: 'list',
    name: '설비',
    field_labels: { code: '설비 번호' },
    received: 4,
    items: example.map((row) => ({ row })),
  }
  const run = {
    jobs: { find: { current_attempt: 'a' }, check: { status: 'pending' } },
    attempts: [{ id: 'a', result: { connections: [connection] } }],
    definition: { nodes: { find: { route }, check: node } },
    path: { current: 'check', receipts: [{ job_id: 'find', via: 'match', rule: 1, to: 'check' }] },
    inputs: {},
  }
  return { ref, run, source, op, node, link, rule, route, connection }
}

test('분기에서 일치한 두 행은 중복을 제거해 한 번 조회하고 다른 작업에는 원래 세 행을 유지한다', () => {
  const { ref, run, op, node, connection } = inspection()
  const before = structuredClone(run)
  const [plan] = planForRun(run, node, [op])
  assert.deepEqual(plan.values, ['A', 'A'])
  assert.equal(plan.field, '설비 번호')
  assert.equal(plan.requests, 1)
  assert.equal(
    countHint(plan),
    '조회 4건 · 선별 3건 · 조건 일치 2건 · 일치 항목만 2건 전달 · 중복 제외 1회 조회',
  )
  assert.equal(selectedFor(run, 'other', ref).items.length, 3)
  assert.equal(selectedFor(run, 'find', ref, [connection]).items.length, 3)
  assert.deepEqual(planForRun(run, node, [op], 'other'), [])
  assert.deepEqual(planForRun(run, node, [{ ...op, version: 3 }]), [])
  assert.deepEqual(run, before)
  run.jobs.check.status = 'waiting_confirmation'
  assert.deepEqual(planForRun(run, node, [op]), [])
})

test('같은 예시라도 전체 일치와 일부 일치, 일괄 전달과 건별 전달은 따로 계산한다', () => {
  const { source, link, ref, rule } = inspection()
  assert.equal(sampleScope(source, rule, link).calls, 1)
  assert.equal(sampleScope(source, rule, { ...link, per: 'row' }).calls, 2)
  const missed = sampleScope(source, { ...rule, match: 'all' }, link)
  assert.equal(missed.calls, 0)
  assert.match(countHint(missed), /선택되지 않습니다/)
  ref.mode = 'batch'
  const batch = sampleScope(source, { ...rule, onlyMatches: false }, link)
  assert.equal(batch.sent, 3)
  assert.match(countHint({ ...batch, mode: ref.mode }), /한 번에 1회/)
  assert.equal(sampleScope({ op: {} }, rule, link), null)
  assert.equal(
    sampleScope({ ...source, op: { ...source.op, result_path: 'missing[]' } }, rule, link),
    null,
  )
})

test('API 조건과 실제 다음 작업의 입력 연결이 일치할 때만 전달 근거를 표시한다', () => {
  const { source, link, rule, route, run, op, node, ref } = inspection()
  const check = { calls: [{ l: link, title: '이력 조회' }] }
  const p = { byId: new Map([['check', check]]) }
  const find = { key: 'find', node: { route }, calls: [source] }
  const edge = { to: 'check', rule }
  const [item] = buildTransfer(p, find, edge)
  assert.deepEqual(item.fields, ['code'])
  assert.equal(item.scope, '조건 일치만')
  assert.equal(item.hint.calls, 1)
  assert.deepEqual(buildTransfer(p, find, { ...edge, judge: true }), [])
  ref.mode = 'one'
  assert.match(planForRun(run, node, [op])[0].error, /한 건/)
  ref.job_id = 'other'
  assert.deepEqual(buildTransfer(p, find, edge), [])
  const outcome = { via: 'match', field: 'status', connection_id: 'list', to: 'check' }
  const target = { origin: { path: 'code' } }
  const job = { outcomes: [outcome], api: { connection_id: 'list', filters: [rule] }, targets: [target] }
  assert.deepEqual(routedUsage(job, 'status'), { match: [outcome], filter: rule, uses: [] })
  assert.deepEqual(routedUsage(job, 'code').uses, [target])
  assert.deepEqual(neighborsOf(job, p), [{ ...outcome, label: '조건 충족', target: check }])
})

test('직전 실수행과 현재 회차의 값은 같은 분기 선별을 따르며 시험값과 파일은 가져오지 않는다', () => {
  const { run, connection, link, op } = inspection()
  const field = {
    jobKey: 'check',
    sourceJob: 'find',
    sourceLink: 'list',
    sourceField: 'code',
    sourceMode: 'each',
    columns: [{ key: 'id' }],
    sourceKeys: { id: 'code' },
    id: 'devices',
    name: '설비',
  }
  Object.assign(run, { status: 'open', can_write: true })
  const rows = liveValue(field, run)
  assert.deepEqual(rows.value, [
    { line: 1, values: { id: 'A' } },
    { line: 2, values: { id: 'A' } },
  ])
  assert.match(rows.label, /3건 중 조건에 맞는 2건/)
  assert.equal(validateScope({ fields: [field] }, { devices: rows.value }), '')
  assert.match(validateScope({ fields: [field] }, { devices: [{ values: { id: '' } }] }), /모든 행/)
  assert.equal(liveValue({ ...field, type: 'files' }, run), null)
  assert.equal(priorValue(field, { run }), null)
  run.status = 'completed'
  assert.equal(liveValue(field, run), null)
  const batch = { ...field, sourceMode: 'batch' }
  assert.deepEqual(priorValue(batch, { run }).value, ['A', 'A'])
  assert.equal(priorValue({ ...field, sourceMode: 'one' }, { run }), null)
  assert.equal(priorValue(field, { run: { ...run, trial: true } }), null)
  const requests = planRequests(run, 'check', link, op, (ref) => selectedFor(run, 'check', ref), 100)
  assert.deepEqual(
    requests.map((r) => r.values),
    [{ id: 'A' }],
  )
  assert.throws(() => planRequests(run, 'check', link, op, () => null, 100), /가져올 결과/)
  connection.items[0].row.code = ''
  assert.equal(priorValue(field, { run }), null)
  assert.equal(priorValue(batch, { run }), null)
  run.inputs.devices = 0
  assert.equal(priorValue({ ...field, shared: true }, { run }).value, 0)
})
