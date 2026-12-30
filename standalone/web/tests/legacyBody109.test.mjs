import assert from 'node:assert/strict'
import test from 'node:test'
import { initial109, prepare109 } from '../src/features/tools/request109.js'
import { addBodyItem109, bodyPatch109, bodyPreview109 } from '../src/features/tools/requestBody109.js'
import { editJson109, links109, readJson109 } from '../src/features/tools/jsonBody109.js'
import { request101 } from '../src/features/tools/http101.js'

const route = { id: 'svc', ready: true, kind: 'none', read: true }
const api = (inputs) => ({
  name: '조회',
  method: 'POST',
  url: 'https://example.test/search',
  service_id: route.id,
  read_only_post: true,
  http101: true,
  inputs: inputs.map((p) => ({ in: 'body', required: true, type: 'string', ...p })),
})
const edit = (draft, text) => {
  const next = editJson109(draft.bodyItems[0], text)
  return { ...draft, ...bodyPatch109([next], 'json', 'manual') }
}
const plan = (draft, op) => prepare109(draft, op, route)

test('Named HTTP inputs keep their wire paths, IDs, labels and constraints across migration and reopen', () => {
  const current = api([
    {
      name: 'device',
      wire_name: 'params.ids',
      label: '대상 설비',
      constraints: { minLength: 2 },
      hint: '조회할 설비를 입력하세요.',
    },
    { name: 'ratio', wire_name: 'params.ratio', label: '비율', type: 'number' },
    { name: 'active', wire_name: 'active', label: '가동', type: 'boolean', required: false },
  ])
  const draft = initial109(current)
  assert.deepEqual(JSON.parse(draft.body), { params: { ids: '', ratio: '' }, active: '' })
  assert.throws(() => plan(draft, current), /대상 설비/)
  const example = { params: { ids: 'TRIAL-A', ratio: 0 }, active: false, limit: 12 }
  const first = plan(edit(draft, JSON.stringify(example)), current)
  assert.deepEqual(first.op.inputs, current.inputs)
  assert.deepEqual(first.values, { device: 'TRIAL-A', ratio: 0, active: false })
  assert.equal(JSON.stringify(first.op).includes('TRIAL-A'), false)
  assert.deepEqual(first.op.request_settings.body, { limit: 12 })
  assert.deepEqual(request101(first.op, first.values).body, example)
  const next = initial109(first.op)
  assert.deepEqual(JSON.parse(next.body), { limit: 12, params: { ids: '', ratio: '' }, active: '' })
  const second = plan(edit(next, JSON.stringify(example)), first.op)
  assert.deepEqual(second.op.inputs, current.inputs)
  assert.deepEqual(second.values, first.values)
  assert.deepEqual(second.op.request_settings, first.op.request_settings)
})

test('Optional JSON fields are not hardcoded, null, zero and false are distinct from an omitted input', () => {
  const current = api([
    { name: 'item', wire_name: 'data.item', label: '품목', required: false, required_with_body: true },
    {
      name: 'qty',
      wire_name: 'data.n',
      label: '수량',
      required: false,
      type: 'integer',
      constraints: { nullable: true },
    },
  ])
  const draft = initial109(current)
  const empty = plan(draft, current)
  assert.deepEqual(empty.values, {})
  assert.deepEqual(empty.op.inputs, current.inputs)
  assert.equal(Object.hasOwn(empty.op.request_settings, 'body'), false)
  assert.equal(empty.body, undefined)
  assert.equal(empty.headers['Content-Type'], undefined)
  assert.deepEqual(bodyPreview109(draft).parts, [])
  const omitted = plan(edit(draft, '{"data":{"item":"A"}}'), current)
  assert.deepEqual(omitted.op.inputs, current.inputs)
  assert.deepEqual(omitted.values, { item: 'A' })
  assert.throws(() => plan(edit(draft, '{"data":{"item":"","n":0}}'), current), /품목/)
  const filled = plan(edit(draft, '{"data":{"item":"A","n":null}}'), current)
  assert.deepEqual(filled.values, { item: 'A', qty: null })
  assert.equal(filled.headers['Content-Type'], 'application/json')
  assert.deepEqual(filled.body, { data: { item: 'A', n: null } })
  assert.deepEqual(filled.op.inputs, current.inputs)
  assert.equal(Object.hasOwn(filled.op.request_settings, 'body'), false)
})

test('Temporary edits cannot turn saved runtime inputs into fixed trial values', () => {
  const current = api([{ name: 'id', wire_name: 'job.id', label: '번호', type: 'integer' }])
  const draft = edit(initial109(current), '{}')
  assert.throws(() => plan(edit(draft, 'null'), current), /JSON 객체/)
  assert.throws(() => plan(draft, current), /번호/)
  const invalid = edit(draft, '{"job":{"id":"PRIVATE-TRIAL"}}')
  assert.throws(() => plan(invalid, current), /번호/)
  assert.throws(() => plan(edit(draft, '{"job":{"id":[1]}}'), current), /번호/)
  const edited = edit(invalid, '{"job":{"id":17}}')
  const field = edited.bodyItems[0]
  const rows = readJson109(field.value, field.links)
  field.links = links109(rows.map((row) => ({ ...row, source: 'prior', alias: '이전 번호' })))
  const out = plan(edited, current)
  assert.deepEqual(out.op.inputs, [{ ...current.inputs[0], label: '이전 번호', prior: true }])
  assert.deepEqual(out.values, { id: 17 })
  assert.equal(JSON.stringify(out.op).includes('17'), false)
})

test('Object and array inputs remain one argument per wire path including nested validation', () => {
  const current = api([
    {
      name: 'where',
      wire_name: 'params.filter',
      label: '필터',
      type: 'object',
      constraints: { required: ['plant'] },
    },
    { name: 'targets', wire_name: 'ids', label: '대상 목록', type: 'array' },
  ])
  const draft = initial109(current)
  const body = { params: { filter: { plant: 'TRIAL-A' }, limit: 3 }, ids: ['A001', 'A002'] }
  const next = edit(draft, JSON.stringify(body))
  assert.equal(next.bodyItems[0].links.length, 2)
  const out = plan(next, current)
  assert.deepEqual(out.op.inputs, current.inputs)
  assert.deepEqual(out.values, { where: body.params.filter, targets: body.ids })
  assert.deepEqual(out.op.request_settings.body, { params: { limit: 3 } })
  assert.deepEqual(request101(out.op, out.values).body, body)
  assert.doesNotMatch(JSON.stringify(out.op), /TRIAL-A|A001|A002/)
  assert.throws(
    () => plan(edit(draft, '{"params":{"filter":{"plant":1,"plant":2}},"ids":[]}'), current),
    /중복/,
  )
  assert.throws(() => plan(edit(draft, '{"params":{"filter":{}},"ids":[]}'), current), /plant/)
})

test('Whole JSON object and array inputs never persist their trial body or a dummy wrapper', () => {
  for (const [type, body] of [
    ['array', [{ id: 'TRIAL-A' }]],
    ['object', { task: { id: 'TRIAL-A' } }],
  ]) {
    const current = api([
      { name: 'payload', wire_name: 'request', label: '요청', type, whole_body: true },
    ])
    const draft = initial109(current)
    assert.equal(draft.body, '')
    assert.throws(() => plan(draft, current), /요청/)
    const changed = edit(draft, JSON.stringify(body))
    const rows = readJson109(changed.body, changed.bodyItems[0].links)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].label, 'request')
    assert.deepEqual(rows[0].path, [])
    const first = plan(changed, current)
    assert.deepEqual(first.values, { payload: body })
    assert.deepEqual(first.body, body)
    assert.deepEqual(first.op.inputs, current.inputs)
    assert.equal(Object.hasOwn(first.op.request_settings, 'body'), false)
    assert.doesNotMatch(JSON.stringify(first.op), /TRIAL-A/)
    const reopened = initial109(first.op)
    assert.equal(reopened.body, '')
    assert.deepEqual(plan(edit(reopened, JSON.stringify(body)), first.op).op.inputs, current.inputs)
    assert.throws(() => plan(edit(reopened, 'null'), first.op), /요청/)
  }
})

test('Reopening a direct JSON POST and adding a file preserves the named JSON part and fixed structure', () => {
  const current = {
    ...api([{ name: 'input', wire_name: 'filter.machine', label: '설비 ID' }]),
    request_settings: { timeout: 40, body: { filter: {}, limit: 3 } },
  }
  const d = edit(initial109(current), '{"filter":{"machine":"TRIAL-X"},"limit":3}')
  Object.assign(d, addBodyItem109(d, 'file'))
  const planned = prepare109(
    d,
    current,
    { ...route, path: '/search', method: 'POST', origin: 'https://example.test' },
    null,
    new File(['x'], 'dummy.txt'),
  )
  assert.equal(planned.op.request_settings.json_part, 'payload')
  assert.deepEqual(planned.op.request_settings.body, current.request_settings.body)
  assert.deepEqual(planned.values, { input: 'TRIAL-X' })
  assert.equal(JSON.stringify(planned.op).includes('TRIAL-X'), false)
  assert.deepEqual(
    planned.op.inputs.find((p) => p.in === 'body'),
    current.inputs[0],
  )
})
