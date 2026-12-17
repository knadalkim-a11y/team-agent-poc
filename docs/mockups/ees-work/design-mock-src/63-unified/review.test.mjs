import { test } from 'node:test'
import assert from 'node:assert/strict'
import { knowledge as k, buildKnowledge } from './knowledge.js'
import {
  begin,
  compareSelection,
  confirm,
  fill,
  formFor,
  practice,
  rehearse,
  selectResult,
  status,
} from './simulation.js'

const confirmLookup = (run, id) => confirm(rehearse(run, id), id)
const baseline = () => confirmLookup(practice(), 'events')
const step = (run, id) => status(run).states.get(id)
const reviewIds = (run) => status(run).review.map((s) => s.place.job.id)

function exercise(proc, type = 'current') {
  const plan = buildKnowledge([proc], k.apis).history.published.shift
  const run = begin(plan, k.apis, type)
  return confirmLookup(confirm(selectResult(rehearse(run, 'eq'), 'eq', 0), 'eq'), 'base')
}

test('T017 retains the original alarm receipt and separates outstanding reviews from new ones', () => {
  const original = practice()
  const row = step(original, 'events').row
  assert.equal(row.inputs.alarmId, 'AL-2048')
  assert.equal(row.sources.alarmId.attempt, 1)
  assert.equal(step(original, 'events').moved[0].now.outputs.alarmId, 'AL-2056')
  for (const [index, total, added] of [
    [0, 1, 0],
    [3, 3, 2],
    [1, 4, 3],
  ]) {
    const choice = compareSelection(original, 'eq', index)
    assert.equal(choice.review.length, total)
    assert.equal(choice.added.length, added)
  }
  const after = confirmLookup(original, 'events')
  assert.equal(step(after, 'events').row.inputs.alarmId, 'AL-2056')
  assert.equal(step(after, 'events').row.sources.alarmId.attempt, 2)
  assert.deepEqual(reviewIds(after), [])
  assert.deepEqual(reviewIds(original), ['events'])
  assert.equal(
    after.rows.find((r) => r.jid === 'events'),
    row,
  )
})

test('same row, same model on a different unit, and a different model have distinct impacts', () => {
  const run = baseline()
  const receipts = structuredClone(run.rows)
  const same = compareSelection(run, 'eq', 0)
  const peer = compareSelection(run, 'eq', 3)
  const other = compareSelection(run, 'eq', 1)
  assert.deepEqual(run.rows, receipts)
  assert.equal(same.after.rows.length, run.rows.length + 1)
  assert.equal(step(same.after, 'eq').row.correctedFrom, 1)
  assert.equal(same.kept.length, 4)
  assert.deepEqual(reviewIds(same.after), [])
  assert.equal(step(same.after, 'run').retained[0].reason, 'sameRow')
  assert.equal(peer.kept.length, 1)
  assert.deepEqual(reviewIds(peer.after), ['run', 'alert', 'events'])
  assert.equal(step(peer.after, 'base').retained[0].reason, 'model')
  assert.equal(step(peer.after, 'base').row.sources.model.selected, 0)
  assert.equal(step(peer.after, 'run').moved[0].reason, 'value')
  assert.equal(step(peer.after, 'events').hold[0].from.job.id, 'alert')
  assert.throws(() => rehearse(peer.after, 'events'), /선행/)
  assert.deepEqual(reviewIds(other.after), ['base', 'run', 'alert', 'events'])
  assert.equal(step(other.after, 'base').moved[0].reason, 'value')
  assert.equal(other.after.current, 'base')
  assert.throws(() => compareSelection({ ...run, archived: true }, 'eq', 0))
  assert.throws(() => compareSelection(run, 'eq', -1))
})

test('a fresh list is a different source even when its selected values are identical', () => {
  const original = baseline()
  const repeat = compareSelection(compareSelection(original, 'eq', 0).after, 'eq', 0).after
  assert.equal(step(repeat, 'eq').row.listAttempt, 1)
  assert.equal(step(repeat, 'eq').row.attempt, 3)
  assert.equal(step(repeat, 'base').row.sources.model.attempt, 1)
  assert.deepEqual(reviewIds(repeat), [])
  const newList = confirm(selectResult(rehearse(repeat, 'eq'), 'eq', 0), 'eq')
  assert.equal(step(newList, 'eq').row.listAttempt, 4)
  assert.equal(step(newList, 'base').moved[0].reason, 'source')
  assert.deepEqual(reviewIds(newList), ['base', 'run', 'alert', 'events'])
  assert.deepEqual(reviewIds(compareSelection(newList, 'eq', 0).after), reviewIds(newList))
})

test('model-only reuse is scoped to the published revision and excluded for explicit prerequisites', () => {
  const proc = structuredClone(k.procs.shift)
  assert.deepEqual(reviewIds(compareSelection(exercise(proc, 'preview'), 'eq', 3).after), ['base'])
  assert.deepEqual(reviewIds(compareSelection(exercise({ ...proc, version: 4 }), 'eq', 3).after), [
    'base',
  ])
  proc.stages.flatMap((s) => s.jobs).find((j) => j.id === 'base').deps = ['eq']
  const strict = exercise(proc)
  assert.equal(step(compareSelection(strict, 'eq', 0).after, 'base').moved[0].reason, 'condition')
  assert.equal(step(compareSelection(strict, 'eq', 3).after, 'base').moved[0].reason, 'condition')
})

test('manual decisions and inherited stage conditions require a new check and preserve old notes', () => {
  const proc = structuredClone(k.procs.shift)
  proc.stages.flatMap((s) => s.jobs).find((j) => j.id === 'recheck').deps = ['eq']
  proc.stages.find((s) => s.jobs.some((j) => j.id === 'run')).deps = ['eq']
  const run = confirmLookup(exercise(proc), 'run')
  const decision = { note: '직접 확인한 기록', outcome: '이상 없음', decision: '해당', reason: '교대 시 미처리 알람 확인 필요' }
  const checked = confirmLookup(fill(run, 'recheck', decision), 'recheck')
  const next = compareSelection(checked, 'eq', 0).after
  assert.equal(step(next, 'run').moved[0].reason, 'condition')
  assert.equal(step(next, 'recheck').moved[0].reason, 'manual')
  assert.deepEqual(formFor(next, 'recheck'), {})
  assert.throws(() => rehearse(next, 'recheck'), /판정/)
  const entry = fill(next, 'recheck', { outcome: '조치 필요' })
  assert.throws(() => rehearse(entry, 'recheck'), /한 줄/)
  const resolved = confirmLookup(fill(entry, 'recheck', { note: '다시 확인한 기록' }), 'recheck')
  assert.equal(step(resolved, 'recheck').row.outputs.note, '다시 확인한 기록')
  assert.equal(resolved.rows.find((r) => r.jid === 'recheck').outputs.note, decision.note)
})

test('T017 checks a freshly recorded manual prerequisite and never reuses an undocumented input', () => {
  const run = baseline()
  const judged = confirmLookup(run, 'prep')
  assert.deepEqual(reviewIds(judged), ['alert', 'events'])
  assert.equal(step(judged, 'alert').moved[0].reason, 'manual')
  assert.equal(step(judged, 'events').hold[0].from.job.id, 'alert')
  const missing = { ...run, rows: run.rows.map((r) => (r.jid === 'base' ? { ...r, sources: {} } : r)) }
  const next = compareSelection(missing, 'eq', 0).after
  assert.equal(step(next, 'base').moved[0].reason, 'source')
  assert.deepEqual(reviewIds(next), ['base', 'alert', 'events'])
})
