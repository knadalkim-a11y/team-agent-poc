import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankResult, fromResponse, responseDraft } from '../src/features/tools/sample104.js'
import {
  addReviewValue,
  checkRefs,
  fromCall,
  hasResult,
  keysOf,
  packSources,
  pointsTo,
  removeOrigin,
  reviewSources,
  valueRef,
  withBasis,
} from '../src/domain/reviewRefs.js'
import { reviewBrief } from '../src/features/review103/brief.js'
import { usableFields } from '../src/features/review103/result.js'

test('104 · a new arbitrary response round-trips numbers, booleans and business labels', () => {
  const records = [
    { reference: 'P-9', units: 0, released: false },
    { reference: 'P-12', units: 21, released: true },
  ]
  const grid = fromResponse(JSON.stringify(records), [{ path: '$[].released', label: '출고 가능' }])
  assert.ok(grid.list)
  assert.equal(grid.items[2].values[0], 'false')
  const result = responseDraft(grid)
  assert.deepEqual(JSON.parse(result.text), records)
  assert.equal(result.labels.get('released'), '출고 가능')
  assert.ok(Array.isArray(JSON.parse(responseDraft(fromResponse('[{"one":"line"}]')).text)))
  assert.ok(!Array.isArray(JSON.parse(responseDraft(fromResponse('{"one":"line"}')).text)))
})
test('104 · raw JSON stays available for nested, sparse, mixed, or optional fields', () => {
  for (const value of [
    { events: [{ qty: 1 }] },
    [],
    [{ a: 'a' }, {}],
    { o: null },
    [{ v: 1 }, { v: 'two' }],
    { 'a.b': 4 },
  ]) {
    assert.equal(fromResponse(JSON.stringify(value)), null)
  }
})
test('104 · no duplicate field names or business labels, empty required values, or credential keys', () => {
  const row = { key: 'units', label: '수량', type: 'number', values: ['0'] }
  const issue = (items) => responseDraft({ items }).issue
  assert.ok(issue([blankResult()]))
  assert.equal(issue([row]), undefined)
  assert.ok(issue([row, row]))
  assert.ok(issue([row, { ...row, key: 'qty' }]))
  for (const key of ['__proto__', 'secret', 'accessToken', 'authorization', 'a.b'])
    assert.ok(issue([{ ...row, key }]))
  for (const invalid of ['NaN', 'word', ' ', 'Infinity'])
    assert.ok(issue([{ ...row, values: [invalid] }]))
  assert.ok(issue([{ ...row, type: 'boolean', values: ['0'] }]))
})
const a = { job_id: 'prepare', connection_id: 'invoke', field: 'count' }
const b = { job_id: 'order', connection_id: 'invoke', field: 'count' }
test('104 · two APIs with identical field names stay independent in a single comparison', () => {
  const n = {
    review_source: packSources([a, b]),
    confirmation_items: [withBasis({ name: '서로 같은지 확인' }, [a, b])],
  }
  assert.notEqual(valueRef(a), valueRef(b))
  assert.ok(pointsTo(a, a) && !pointsTo(a, b))
  assert.deepEqual(checkRefs({ basis: b }), [b])
  n.review_source = addReviewValue(
    n,
    { ...a, field: 'state' },
    { fields: [{ key: 'count', label: '수량' }] },
  )
  assert.deepEqual(keysOf(fromCall(n, 'prepare', 'invoke')), ['count', 'state'])
  assert.deepEqual(keysOf(fromCall(n, 'order', 'invoke')), ['count'])
  removeOrigin(n, 'prepare')
  assert.deepEqual(reviewSources(n), [b])
  assert.deepEqual(checkRefs(n.confirmation_items[0]), [b])
  removeOrigin(n, 'order')
  assert.equal(n.review_source, undefined)
  assert.equal(n.review_hidden, true)
  assert.deepEqual(n.confirmation_items, [{ name: '서로 같은지 확인' }])
})
test('104 · missing policy distinguishes zero and false from a partial result set', () => {
  const ref = { columns: ['count', 'released'] }
  assert.ok(hasResult([{ count: 0, released: false }], ref))
  assert.ok(!hasResult([], ref))
  for (const v of [{ count: 0 }, { count: 9, released: null }, { count: ' ', released: true }]) {
    assert.ok(!hasResult([{ count: 0, released: false }, v], ref))
  }
})
function demo() {
  const results = [a, b].map((ref, index) => ({
    index,
    key: ref.job_id,
    no: '0' + (index + 1),
    node: {},
    calls: [
      {
        title: '조회',
        op: {},
        l: { id: 'invoke', outputs: ['count', 'apiKey'] },
        fields: [
          { key: 'count', label: '수량' },
          { key: 'apiKey', label: '접근 키' },
          { key: 'omit', label: '기타' },
        ],
      },
    ],
  }))
  const node = { review_source: packSources([{ ...a, whenMissing: 'note' }, b]), review_draft: true }
  const steps = [...results, { index: 2, key: 'verify', node, calls: [] }]
  const p = { steps, byId: new Map(steps.map((s) => [s.key, s])) }
  const trace = {
    steps: [
      ...results.map((x, i) => ({
        key: x.key,
        calls: [{ evidence: { id: 'invoke' }, rows: [{ count: i, apiKey: 'hidden' }] }],
      })),
      { key: 'verify', wait: true },
    ],
  }
  return { p, trace }
}
test('104 · same-label values are attributed to their actual API and task, never another branch', () => {
  const { p, trace } = demo()
  const brief = reviewBrief(p, 'verify', { trace })
  assert.deepEqual(
    brief.lines.map((x) => x.value),
    ['0', '1'],
  )
  assert.equal(brief.note, '01 조회 · 수량 0 · 02 조회 · 수량 1')
  assert.deepEqual(
    usableFields(p.steps[0].calls[0]).map((x) => x.key),
    ['count'],
  )
  trace.steps.shift()
  const later = reviewBrief(p, 'verify', { trace })
  assert.equal(later.fallback, true)
  assert.equal(later.note, '')
  assert.deepEqual(
    later.lines.map((x) => x.value),
    ['1'],
  )
  assert.equal(reviewBrief(p, 'verify', { trace: { steps: [] } }), null)
})
test('104 · losing access does not reveal or reassign evidence, and cannot bypass a required note', () => {
  const { p, trace } = demo()
  p.steps[0].calls[0].op.can_use = false
  const brief = reviewBrief(p, 'verify', { trace })
  assert.ok(brief.fallback)
  assert.equal(brief.note, '')
  assert.equal(brief.groups[0].rows.length, 0)
  assert.deepEqual(
    brief.lines.map((x) => x.value),
    ['1'],
  )
  assert.match(brief.groups[0].reason, /권한/)
})
