import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import {
  fromRun,
  fromTrial,
  reviewInfo,
  rowText,
  setColumns,
  chosenFields,
  usableFields,
} from '../src/features/review103/result.js'
import { displayRows } from '../src/domain/fields.js'

function procedure(merge = false) {
  const fields = [
    { key: 'state', label: '가동 상태' },
    { key: 'count', label: '횟수' },
    { key: 'on', label: '가동' },
    { key: 'token', label: 'secret' },
  ]
  const call = {
    l: { id: 'status', outputs: ['state', 'count', 'on', 'token'] },
    title: '상태 조회',
    fields,
  }
  const steps = [
    {
      key: 'source',
      node: {},
      index: 0,
      calls: [call],
      exits: [{ to: 'check' }, ...(merge ? [{ to: 'other' }] : [])],
    },
    {
      key: 'other',
      node: {},
      index: 1,
      calls: [{ ...call, l: { ...call.l, id: 'second' } }],
      exits: merge ? [{ to: 'check' }] : [],
    },
    { key: 'check', node: {}, index: 2, calls: [], exits: [] },
  ]
  return { steps, byId: new Map(steps.map((s) => [s.key, s])), published: true }
}
function evidence() {
  return {
    path: { current: 'check', receipts: [{ job_id: 'source', via: 'next' }] },
    definition: { nodes: { source: {}, check: {}, other: {} } },
    jobs: {
      source: { current_attempt: 'a', status: 'completed' },
      check: { status: 'waiting_confirmation' },
    },
    attempts: [
      {
        id: 'a',
        job_id: 'source',
        status: 'succeeded',
        result: {
          connections: [
            {
              id: 'status',
              status: 'succeeded',
              items: [
                { row: { state: '정상', count: 0, on: false } },
                { row: { state: '이상', count: 33, on: true } },
              ],
            },
          ],
        },
      },
    ],
  }
}
test('103 · only a single upstream job is inferred before an execution, never an arbitrary branch', () => {
  const p = procedure()
  assert.equal(reviewInfo(p, 'check').step.key, 'source')
  const merged = procedure(true)
  assert.equal(reviewInfo(merged, 'check'), null)
  assert.equal(fromRun(merged, 'check', evidence()).step.key, 'source')
  merged.steps[2].node.review_hidden = true
  assert.equal(fromRun(merged, 'check', evidence()), null)
})
test('103 · repeated values, zero and false survive field selection, credentials stay hidden', () => {
  const p = procedure(),
    r = evidence()
  const info = reviewInfo(p, 'check')
  const sel = setColumns(info.source, info.call, ['count', 'on'])
  assert.deepEqual(sel.columns, ['count', 'on'])
  p.steps[2].node.review_source = sel
  const result = fromRun(p, 'check', r)
  assert.equal(result.rows.length, 2)
  assert.equal(rowText(result.rows[0], result.fields[0]), '0')
  assert.equal(rowText(result.rows[0], result.fields[1]), '아니요')
  assert.deepEqual(displayRows(result.rows, sel), [
    { count: 0, on: false },
    { count: 33, on: true },
  ])
  assert(!usableFields(info.call).some((k) => k.key === 'token'))
  const once = setColumns(sel, info.call, ['state'])
  assert.equal(once.field, 'state')
  assert.equal(chosenFields(info.call, once).length, 1)
  assert.equal(chosenFields(info.call, setColumns(once, info.call, [])).length, 3)
})
test('103 · an explicit result skipped on the normal branch is never replaced by another API', () => {
  const p = procedure(true)
  p.steps[2].node.review_source = { job_id: 'other', connection_id: 'second' }
  const a = fromRun(p, 'check', evidence())
  assert.match(a.reason, /실행하지 않았/)
  assert.deepEqual(a.rows, [])
  assert.equal(a.other.step.key, 'source')
  assert.equal(a.other.rows[0].state, '정상')
})
test('103 · old attempts, missing results, withheld evidence, and local-only values do not leak', () => {
  const p = procedure(),
    r = evidence()
  r.jobs.check.current_attempt = 'approval'
  r.attempts.push({
    job_id: 'check',
    id: 'approval',
    snapshot: { prerequisite_sources: { source: { attempt_id: 'old', status: 'completed' } } },
  })
  assert.deepEqual(fromRun(p, 'check', r).rows, [])
  r.jobs.check.current_attempt = null
  r.attempts[0].evidence_access = 'restricted'
  assert.match(fromRun(p, 'check', r).reason, /계정/)
  assert.deepEqual(fromRun(p, 'check', r).rows, [])
  p.steps[0].node.local_result = true
  assert.equal(fromRun(p, 'check', r), null)
})
test('103 · standalone review does not fetch another run or the last successful attempt', () => {
  const p = procedure(),
    r = evidence()
  r.path.receipts = []
  r.unit84 = { kind: 'job', keys: ['check'] }
  const info = fromRun(p, 'check', r)
  assert.deepEqual(info.rows, [])
  assert.match(info.reason, /전체 실행/)
  r.path.current = 'source'
  assert.equal(fromRun(p, 'check', r), null)
})
test('103 · a failed call differs from a valid empty response in both kinds of trials', () => {
  const p = procedure(),
    r = evidence()
  for (const [via, message] of [
    ['fail', /실패/],
    ['empty', /0건/],
  ]) {
    r.path.receipts[0].via = via
    const info = fromRun(p, 'check', r)
    assert.match(info.reason, message)
    assert.equal(info.rows.length, 0)
    const item = { key: 'check', wait: true }
    const trace = { steps: [{ key: 'source', calls: [], edge: { kind: via } }, item] }
    assert.match(fromTrial(p, item, trace).reason, message)
  }
})
test('103 · editor uses the selected call from this trace and ignores all later data', () => {
  const p = procedure()
  const item = { key: 'check', wait: true }
  const wrong = { evidence: { id: 'other' }, rows: [{ state: '다른 조회' }] }
  const right = { evidence: { id: 'status' }, rows: [{ state: '정상' }] }
  const step = { key: 'source', calls: [right, wrong] }
  assert.equal(fromTrial(p, item, { steps: [step, item] }).rows[0].state, '정상')
  assert.deepEqual(fromTrial(p, item, { steps: [item, step] }).rows, [])
  assert.equal(fromTrial(p, item, { steps: [step] }), null)
})
