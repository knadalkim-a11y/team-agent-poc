import test from 'node:test'
import assert from 'node:assert/strict'
import { knowledge as k } from './knowledge.js'
import { rules } from './model/business.js'
import {
  begin,
  practice,
  fill,
  rehearse,
  confirm,
  status,
  prerequisiteFor,
  formFor,
  trialPurpose,
  availableHandoffs,
  handoffsFor,
  requestHandoff,
  receiveHandoff,
} from './simulation.js'

const start = (proc) => begin(k.history.published[proc])
const record = (run, jid, form) => confirm(rehearse(form ? fill(run, jid, form) : run, jid), jid)
const normal = { outcome: '이상 없음', note: '관리 범위 확인' }
const alert = { outcome: '조치 필요', decision: '해당', note: '현장에서 기준 초과 확인' }
const withEvidence = () =>
  ['target', 'rules', 'signal', 'compare', 'past'].reduce((r, id) => record(r, id), start('work009'))

test('All published gates require confirmed evidence and cannot be evaluated in a fresh trial', () => {
  for (const { from, job } of rules) {
    const run = start(from)
    assert.ok(run.plan.local.get(job).deps.length, from)
    assert.ok(prerequisiteFor(status(run), job), from)
    assert.throws(() => rehearse(fill(run, job, alert), job), /선행/)
  }
})

test('The first actionable prerequisite of work009 review belongs to its own evidence chain', () => {
  const run = start('work009')
  const state = status(run)
  assert.equal(prerequisiteFor(state, 'review').place.job.id, 'target')
  assert.deepEqual(
    state.states.get('review').hold.map((x) => x.from.job.id),
    ['compare', 'past'],
  )
  const ready = withEvidence()
  assert.equal(status(ready).states.get('review').status, 'ready')
  assert.throws(() => rehearse(fill(ready, 'finish', normal), 'finish'), /선행/)
  const conflict = fill(ready, 'review', { ...normal, decision: '해당' })
  assert.throws(() => rehearse(conflict, 'review'), /이유/)
  const reason = '지금은 정상이나 앞선 교대에서 이탈 확인'
  const corrected = record(conflict, 'review', { reason })
  assert.equal(availableHandoffs(corrected)[0].reason, reason)
  assert.equal(availableHandoffs(record(ready, 'review', { ...normal, decision: '해당 없음' })).length, 0)
})

test('A confirmed judgment enables a separate request and a separate receipt with exact evidence', () => {
  const pending = rehearse(fill(withEvidence(), 'review', alert), 'review')
  assert.throws(() => requestHandoff(pending, 'review'), /요청/)
  const ready = confirm(pending, 'review')
  assert.equal(handoffsFor(ready).length, 0)
  const request = requestHandoff(ready, 'review')
  const [item] = handoffsFor(request)
  assert.equal(item.from, 'work009')
  assert.equal(item.to, 'work010')
  assert.equal(item.caseId, ready.caseId)
  assert.equal(item.status, 'requested')
  assert.deepEqual(
    item.proof.filter((r) => r.direct).map((r) => r.job),
    ['compare', 'past'],
  )
  assert.ok(
    item.proof.every((r) =>
      request.rows.some((row) => r.job === row.jid && row.attempt === r.attempt && row.hash === r.hash),
    ),
  )
  assert.throws(() => requestHandoff(request, 'review'))
  const received = receiveHandoff(request, item.id)
  assert.equal(received.rows, ready.rows)
  assert.equal(handoffsFor(received)[0].status, 'received')
  assert.equal(handoffsFor(received)[0].receipt.requestId, item.id)
  assert.throws(() => receiveHandoff(received, item.id))
  const stale = record(request, 'signal')
  assert.equal(handoffsFor(stale)[0].status, 'stale')
  assert.throws(() => receiveHandoff(stale, item.id))
  const next = record(stale, 'compare')
  assert.deepEqual(formFor(next, 'review'), {})
  const again = requestHandoff(record(next, 'review', alert), 'review')
  assert.deepEqual(
    handoffsFor(again).map((x) => x.status),
    ['stale', 'requested'],
  )
  assert.equal(handoffsFor(again)[1].proof.find((x) => x.job === 'compare').attempt, 2)
  const changed = record(received, 'past')
  assert.equal(handoffsFor(changed)[0].status, 'stale')
  assert.deepEqual(handoffsFor(changed)[0].receipt, handoffsFor(received)[0].receipt)
})

test('T017 retains its historical alert. 5.2 needs the 5.1 handover, and revised evidence flows to all judgments', () => {
  const run = practice()
  assert.equal(prerequisiteFor(status(run), 'finish').place.job.id, 'events')
  assert.throws(() => rehearse(fill(run, 'recheck', alert), 'recheck'), /선행/)
  const acted = record(record(run, 'events'), 'action')
  const judged = record(record(acted, 'record', normal), 'recheck', alert)
  const report = record(judged, 'report', normal)
  assert.equal(prerequisiteFor(status(report), 'finish').place.job.id, 'share')
  const finished = record(record(report, 'share', normal), 'finish', normal)
  assert.ok(status(finished).canComplete)
  const moved = record(finished, 'events')
  for (const id of ['record', 'recheck', 'report', 'share', 'finish'])
    assert.equal(status(moved).states.get(id).status, 'review')
  assert.deepEqual(formFor(record(moved, 'record', normal), 'recheck'), {})
})

test('Execution purpose is locked after the first trial record', () => {
  const multiple = start('work006')
  const chosen = trialPurpose(multiple, 'incident')
  assert.equal(chosen.purpose, 'incident')
  assert.throws(() => trialPurpose(chosen, 'unregistered'))
  assert.throws(() => trialPurpose(record(chosen, 'begin', normal), 'ops'))
})

test('Jig registration and subsequent usage pass the same confirmed jig number into the lookup', () => {
  for (const [proc, expected] of [
    ['work004', 0],
    ['work005', 9800],
    ['work014', 19600],
  ]) {
    const trial = record(record(start(proc), 'target'), 'signal')
    const [target, reading] = trial.rows
    assert.equal(target.outputs.targetId, k.procs[proc].sampleTargetId)
    assert.equal(reading.inputs.targetId, target.outputs.targetId)
    assert.equal(reading.outputs.reading, expected)
  }
})
