import assert from 'node:assert/strict'
import test from 'node:test'
import { outline, appendNode, blank } from '../src/features/procedures/actions.js'
import { project } from '../src/features/builder/paths.js'
import { formsFor, rehearse } from '../src/features/simulation/rehearsal.js'
import {
  evaluateCriteria,
  prepareCriterion,
  proposeCriterion,
  comparisonCache,
  coverageText,
  validateCriterion,
} from '../src/features/simulation/criteria.js'
import { scenarioBoard } from '../src/features/simulation/scenario.js'

function manual() {
  const d = blank('EMS')
  d.job_order = 'sequential'
  const stage = outline(d).stages[0].node.id
  appendNode(d, stage)
  appendNode(d, stage)
  const jobs = outline(d).jobs.map(({ node }, i) => {
    node.mode = 'human'
    node.name = ['전원 차단 확인', '잔압 확인', '점검표 인계'][i]
    return node
  })
  return { d, jobs, view: () => project(outline(d), []) }
}
function capture(p, approved = {}, partial = {}, modify = () => {}) {
  const pick = { kind: 'all', key: p.steps[0].key, ...partial }
  const forms = formsFor(p, pick)
  modify(forms)
  const trace = rehearse(p, pick, forms, approved)
  assert.equal(trace.issue, '')
  return prepareCriterion(proposeCriterion(p, pick, forms, approved, trace), '초안', p)
}
test('a wait in the first task covers only that checkpoint, even after a change in the last task', () => {
  const { jobs, view } = manual()
  const spec = capture(view())
  assert.match(spec.name, /전원 차단 확인 대기까지/)
  jobs[2].confirmation_note_required = true
  const p = view()
  const result = evaluateCriteria(p, spec)
  assert.equal(result.verdict, 'match')
  assert.deepEqual(result.coverage.remaining, [jobs[1].id, jobs[2].id])
  assert.match(coverageText(p, result), /1\.1 .*대기까지.*2개 미검증/)
  const board = scenarioBoard(p, result, jobs[0].id, 0)
  assert.equal(board.jobs[jobs[1].id].untested, true)
  assert.equal(board.other.size, 0)
  assert.equal(evaluateCriteria(p, { ...spec, require: [jobs[2].id] }).verdict, 'unknown')
  assert.equal(evaluateCriteria(p, { ...spec, forbid: [jobs[2].id] }).verdict, 'unknown')
  const checked = Object.fromEntries(jobs.map((j) => [j.id, 'completed']))
  const full = capture(p, checked)
  assert.match(full.name, /잔압 확인.*점검표 인계.*완료/)
  assert.deepEqual(evaluateCriteria(p, full).coverage.remaining, [])
  jobs[2].confirmation_note_required = false
  assert.equal(evaluateCriteria(view(), full).details.human.verdict, 'miss')
})
test('rename preserves the initial verdict and time after an actual mismatch', () => {
  const { jobs, view } = manual()
  const spec = capture(view())
  jobs[0].confirmation_note_required = true
  assert.equal(evaluateCriteria(view(), spec).verdict, 'miss')
  const next = prepareCriterion({ ...spec, name: '이름 변경' }, '초안', view())
  assert.equal(next.atSave, 'match')
  assert.equal(next.created, spec.created)
  assert.equal(next.id, spec.id)
  assert.deepEqual(next.human, spec.human)
  assert.ok(validateCriterion({ ...next, groups: { path: false, data: true, human: false } }))
})
test('a task-only check retains its own boundary and does not claim whole workflow coverage', () => {
  const { jobs, view } = manual()
  const p = view()
  const spec = capture(p, {}, { kind: 'job', key: jobs[1].id })
  const result = evaluateCriteria(p, spec)
  assert.equal(result.coverage.scope, 'job')
  assert.deepEqual(result.coverage.remaining, [])
  assert.equal(result.coverage.outside.length, 2)
  assert.match(scenarioBoard(p, result, jobs[1].id, 0).summary, /대기까지 일치/)
  const confirmed = capture(p, { [jobs[1].id]: 'completed' }, { kind: 'job', key: jobs[1].id })
  assert.doesNotMatch(scenarioBoard(p, evaluateCriteria(p, confirmed), jobs[1].id, 0).summary, /대기까지/)
  assert.equal(result.details.data.verdict, 'off')
  assert.equal(scenarioBoard(p, result, jobs[1].id, 0).scope.size, 1)
})
test('criterion choice and explanation replay do not recompute comparisons, but drafts and assumptions do', () => {
  const { view } = manual(),
    p = view(),
    saved = view()
  const a = capture(p),
    b = capture(p)
  let checks = 0
  const compare = comparisonCache((model, spec) => {
    checks++
    return evaluateCriteria(model, spec)
  })
  compare(p, a)
  compare(p, b)
  compare(saved, a)
  compare(p, b)
  compare(p, a)
  compare(saved, a)
  assert.equal(checks, 3)
  compare(view(), a)
  compare(p, { ...a, groups: { ...a.groups, human: false } })
  compare(p, a, 'completed')
  assert.equal(checks, 6)
})
