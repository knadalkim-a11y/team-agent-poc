import assert from 'node:assert/strict'
import test from 'node:test'
import {
  columnsFromTable,
  optionName,
  wireValues,
  uniqueLabels,
  validateValue,
} from '../src/domain/connections/inputs.js'
import { coverage, freshLink, plan, signature, trialPlan } from '../src/domain/graph/connectionPlan.js'
import { testRead } from '../src/features/builder/testRead.js'
import { makeKey } from '../src/domain/connections/plan.js'
import { repeatPlan } from '../src/domain/connections/preview.js'

const plant = {
  name: 'code',
  label: '공장',
  type: 'string',
  required: true,
  enum: ['P01', 'P02'],
  aliases: [{ value: 'P01', text: '서울 공장' }],
}
const equipment = {
  id: 'api',
  name: '설비 조회',
  version: 3,
  revision: 4,
  method: 'GET',
  inputs: [plant],
  fields: [
    { path: 'device.id', label: '설비 ID', type: 'string' },
    { path: 'status', label: '상태', type: 'string' },
  ],
}
const field = equipment.fields[0]
function source(job) {
  return { job_id: job, connection_id: 'read', key: makeKey(job, 'read'), fields: [field] }
}
const history = {
  id: 'logs',
  version: 1,
  method: 'GET',
  inputs: [{ name: 'key', wire_name: 'id', type: 'string', required: true, label: '설비' }],
  fields: [],
}
const lookup = () => undefined

test('values use original API types, never a friendly alias, blank optional input, or an old trial key', () => {
  const day = { name: 'day', type: 'string', label: '날짜', format: 'date' }
  assert.equal(optionName(plant, 'P01'), '서울 공장 (P01)')
  assert.deepEqual(
    wireValues([plant, day, { name: 'count', type: 'integer' }, { name: 'flag', type: 'boolean' }], {
      code: 'P01',
      count: 0,
      flag: false,
      day: '',
      removed: 'old',
    }),
    { code: 'P01', count: 0, flag: false },
  )
  assert.throws(() => wireValues([plant], { code: '서울 공장' }), /목록/)
  assert.equal(validateValue(day, '2028-02-29'), '')
  assert.match(validateValue(day, '2026-02-29'), /날짜/)
  assert.match(validateValue({ type: 'integer', name: '수량' }, '7'), /정수/)
  assert.deepEqual(uniqueLabels([' 설비 ID ', '설비id', '기종', '']), ['설비 ID', '기종'])
})

test('pasted rows only suggest columns and types, preserving zero-padded IDs', () => {
  const draft = columnsFromTable('id\t사용 여부\tqty\t시간\r\n001\t예\t12\t7.25\n002\t아니요\t0\t5')
  assert.deepEqual(
    draft.map((f) => f.type),
    ['string', 'boolean', 'integer', 'number'],
  )
  assert.equal(draft[1].path, '')
  assert.doesNotMatch(JSON.stringify(draft), /001|7\.25/)
  assert.throws(() => columnsFromTable('id\ttoken\n1\tignored'), /인증/)
  assert.throws(() => columnsFromTable('id\tid\n1\t2'), /같은 이름/)
  assert.throws(() => columnsFromTable('a\tb\nc'), /열 수/)
})

test('the only exact source wins, a tie requires selection, and forward selects one exact edge', () => {
  const a = source('a'),
    b = source('b')
  const op = { ...history, inputs: [{ ...history.inputs[0], value: 'sample' }] }
  const ref = { job_id: 'a', connection_id: 'read', field: field.path, mode: 'each' }
  assert.deepEqual(freshLink(op, [a]).inputs.key, { result: ref })
  const unresolved = freshLink(op, [a, b])
  assert.ok(unresolved.inputs.key.input)
  assert.throws(() => trialPlan(op, unresolved, {}, lookup), /값을 입력하세요/)
  assert.deepEqual(freshLink(op, [a, b], ref).inputs.key, { result: ref })
  assert.deepEqual(freshLink({ ...op, inputs: [{ ...op.inputs[0], required: false }] }, [a]).inputs, {})
  assert.throws(() => trialPlan(op, { inputs: {} }, {}, lookup), /설정/)
  assert.throws(() => trialPlan({ ...op, method: 'POST' }, unresolved, {}, lookup), /조회 API/)
})

test('repeat units group all input fields, retain original indexes and preserve old links', () => {
  const link = freshLink(history, [source('a')])
  const op = {
    ...history,
    inputs: [...history.inputs, { name: 'slot', type: 'integer', required: true }],
  }
  link.inputs.slot = { result: { ...link.inputs.key.result, field: 'slot' } }
  const data = {
    items: [
      ['a', 0],
      ['b', 0],
      ['a', 1],
      ['a', 0],
    ].map(([id, slot]) => ({ row: { [field.path]: id, slot } })),
  }
  const get = () => data
  assert.throws(() => trialPlan(op, link, {}, get), /단위/)
  assert.equal(trialPlan(op, link, {}, get, 100, true).length, 4)
  assert.deepEqual(
    trialPlan(op, { ...link, per: 'unique' }, {}, get).map((r) => r.sourceIndexes),
    [[0, 3], [1], [2]],
  )
  assert.throws(() => trialPlan(op, { ...link, per: 'row' }, {}, get, 3), /100회/)
  assert.deepEqual(
    trialPlan(op, link, {}, () => ({ items: [] })),
    [],
  )
  assert.throws(() => trialPlan(op, link, {}, () => ({ items: [{ row: { slot: 0 } }] })), /비어/)
  const nested = [
    { a: 1, b: 0 },
    { b: 0, a: 1 },
  ].map((id) => ({ row: { [field.path]: id, slot: 0 } }))
  assert.equal(repeatPlan(link, () => ({ items: nested })).unique, 1)
})

test('a preview is transient and selected fields, filters and upstream trial stamps invalidate stale rows', async () => {
  const a = {
    ...freshLink(equipment, []),
    id: 'read',
    filters: [{ field: 'status', op: 'eq', value: '정비' }],
  }
  const b = { ...freshLink(history, [source('a')]), id: 'past' }
  const calls = []
  const submit = async (data) => {
    calls.push(data)
    const items = ['정비', '가동'].map((status) => ({
      row: { status, [field.path]: status === '정비' ? 'A' : 'B' },
    }))
    return { result: { status: 'succeeded', completeness: 'complete', items } }
  }
  const options = {
    bridge: { submit },
    op: equipment,
    link: a,
    trial: { code: 'P02' },
    lookup,
    alive: () => true,
    notify: () => {},
  }
  const result = await testRead(options)
  assert.equal(result.received, 2)
  assert.equal(result.count, 1)
  assert.equal(calls[0].transient, true)
  assert.deepEqual(calls[0].arguments, { code: 'P02' })
  assert.equal(calls[0].expected_revision, 4)
  assert.deepEqual(calls[0].outputs, a.outputs)
  assert.doesNotMatch(JSON.stringify(a), /P02/)
  const jobs = [{ node: { id: 'a', api_connections: [a] } }, { node: { id: 'b', api_connections: [b] } }]
  const downstream = { ...result, signature: signature(b, () => result, {}), trial: {} }
  const records = new Map([
    [makeKey('a', 'read'), result],
    [makeKey('b', 'past'), downstream],
  ])
  const project = () => plan(jobs, [equipment, history], records)
  assert.equal(project().count, 2)
  a.output_labels = { [field.path]: '설비 번호' }
  assert.equal(project().count, 2)
  result.stamp = 'changed'
  assert.equal(project().count, 1)
  a.filters[0].value = '가동'
  assert.equal(project().count, 0)
  await assert.rejects(testRead({ ...options, alive: () => false }), /멈췄/)
  assert.equal(calls.length, 1)
  await assert.rejects(
    testRead({
      ...options,
      bridge: { submit: async () => ({ result: { status: 'succeeded', completeness: 'partial' } }) },
    }),
    /전체 결과/,
  )
})

test('a requested result must exist in the chosen columns or have an explicit human check', () => {
  const link = {
    ...freshLink(equipment, []),
    outputs: [field.path],
    output_labels: { [field.path]: '설비 번호' },
  }
  const node = {
    id: 'a',
    api_connections: [link],
    requested_outputs: ['설비 ID', '설비번호', '상태', '내선번호'],
    manual_outputs: ['내선번호'],
  }
  const result = { items: [{ row: { [field.path]: 'EQ' } }, { row: { [field.path]: null } }] }
  const model = { calls: new Map([[makeKey('a', link.id), { op: equipment, result }]]) }
  const check = () => coverage(node, model)
  assert.deepEqual(check().missing, ['상태', '내선번호'])
  assert.deepEqual(check().partial, ['설비 ID', '설비번호'])
  node.human_confirmation = true
  result.items.pop()
  assert.deepEqual(check().gaps, ['상태'])
})

test('the detailed editor’s single pinned API provides only its selected results', () => {
  const node = {
    id: 'detail',
    api_binding: { operation_id: 'api', version: 3, inputs: {}, outputs: [field.path] },
    requested_outputs: ['설비ID', '상태'],
  }
  const model = plan([{ node }], [equipment], new Map())
  assert.deepEqual(coverage(node, model).missing, ['상태'])
  node.api_binding.version = 2
  assert.deepEqual(coverage(node, model).missing, node.requested_outputs)
})
