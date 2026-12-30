import test from 'node:test'
import assert from 'node:assert/strict'
import {
  completedSteps,
  executionMarks,
  currentProgress,
  readableCalls,
} from '../src/shared/dataflow/progress.js'
import {
  simulationNarrative,
  runNarrative,
  archivedNarrative,
  playbackDelay,
} from '../src/features/simulation/narrative.js'
import { jobState, settled, apiStatus, jobNote } from '../src/features/graph/jobStatus.js'
import { trialBoard, trialStatus } from '../src/domain/simulation/trialBoard.js'
import { makeKey } from '../src/domain/connections/plan.js'

function view() {
  const steps = ['lookup', 'normal', 'review', 'end'].map((key, index) => ({
    key,
    index,
    no: '1.' + (index + 1),
    title: key,
    node: { confirmation_note_required: key === 'review' },
    inputs: [{ link: { id: 'get' }, name: 'asset', label: '설비', src: {} }],
  }))
  return { steps, byId: new Map(steps.map((s) => [s.key, s])), title: '설비 점검' }
}
function active() {
  const run = {
    status: 'open',
    jobs: { lookup: { current_attempt: 'a2' }, normal: { current_attempt: 'b' }, review: {} },
    path: {
      current: 'review',
      receipts: [
        { job_id: 'normal', attempt_id: 'b' },
        { job_id: 'lookup', attempt_id: 'a1', to: 'normal' },
        { job_id: 'lookup', attempt_id: 'a2', via: 'match', to: 'review', caption: '이상' },
      ],
    },
  }
  const call = {
    id: 'c',
    jobKey: 'lookup',
    api: 'get',
    title: '조회',
    open: true,
    actual: { status: 'succeeded' },
    inputs: [
      { label: '공장', value: '서울' },
      { label: '설비', value: 'A', ref: true },
    ],
    outputs: [{ label: '상태', value: '이상' }],
  }
  return {
    p: view(),
    display: { run, unit: { keys: ['lookup', 'review'] }, waiting: true },
    target: true,
    completed: [call],
  }
}

test('재시도 전 기록과 범위 밖 작업을 제외하고 현재 확인을 기다리는 위치까지만 표시한다', () => {
  const unit = active()
  const saved = structuredClone(unit)
  const beats = runNarrative(unit)
  assert.deepEqual(
    beats.map((b) => b.detail),
    ['설비 A → 상태 이상', '이상 → 1.3 review', '담당자가 근거를 남길 차례입니다.'],
  )
  assert.deepEqual(
    [...executionMarks(unit.display)].map(([id, m]) => [id, m.state]),
    [
      ['lookup', 'done'],
      ['review', 'waiting'],
    ],
  )
  assert.equal(currentProgress(unit).status, '확인 대기')
  assert.deepEqual(unit, saved)
  unit.motion = { call: { key: 'review' } }
  assert.equal(runNarrative(unit).length, 2)
  assert.equal(executionMarks(unit.display, unit.motion).get('review').running, true)
  assert.equal(currentProgress(unit).job.key, 'review')
  delete unit.motion
  unit.display.waiting = false
  unit.display.inputKey = 'review'
  assert.match(runNarrative(unit).at(-1).detail, /입력/)
  assert.equal(currentProgress(unit).status, '입력 대기')
  unit.display.ready = true
  assert.equal(runNarrative(unit).at(-1).detail, '입력값이 준비되었습니다.')
  assert.equal(currentProgress(unit).status, '수행 대기')
  delete unit.display.ready
  unit.display.run.status = 'cancelled'
  assert.equal(executionMarks(unit.display).size, 0)
  assert.deepEqual(runNarrative(unit), [])
  assert.equal(currentProgress(unit).status, '취소')
})

test('입출력 확인은 열람 가능한 두 호출이 모두 완료된 경우에만 연결을 따라간다', () => {
  const unit = active()
  const [a] = unit.completed
  const second = { ...a, id: 'b', jobKey: 'review', actual: { status: 'failed' } }
  const pending = [
    a,
    { ...a, id: 'x', open: false },
    { ...a, id: 's', actual: { status: 'skipped' } },
    { ...a, id: 'b', actual: null },
  ]
  const calls = completedSteps(pending)
  assert.deepEqual(calls, [a])
  const transfer = { link: { origin: 'c', dest: 'b' } }
  assert.equal(readableCalls(calls, transfer), false)
  assert.equal(readableCalls(calls, { id: 'c' }), true)
  assert.equal(readableCalls(calls, { job: 'review' }), false)
  assert.equal(readableCalls([], null), false)
  unit.completed = completedSteps([...pending, second])
  assert.equal(readableCalls(unit.completed, transfer), true)
  const beats = runNarrative(unit)
  assert.equal(beats.filter((b) => b.api).length, 2)
  assert.equal(beats[2].detail, '설비 A → 조회 실패')
  assert.equal(beats[2].tone, 'warning')
  unit.display.example90 = true
  assert.deepEqual(runNarrative(unit), [])
  assert.equal(currentProgress(unit), null)
})

test('단독 호출은 경로 이동이 없어도 한 번 표시하고 미확인 종료는 경로를 이어 그리지 않는다', () => {
  const unit = active()
  const { run } = unit.display
  run.path = { current: '', receipts: [] }
  unit.display.waiting = false
  unit.display.trial = true
  run.status = 'completed'
  assert.equal(runNarrative(unit).length, 1)
  assert.equal(currentProgress(unit).status, '초안 실행 완료')
  run.path.receipts = [
    { job_id: 'lookup', via: 'api' },
    { job_id: 'lookup', via: 'empty', problem: '결과 없음' },
    { job_id: 'review', incomplete: true, reason: '근거 부족', to: 'lookup' },
  ]
  assert.deepEqual(
    runNarrative(unit).map((b) => b.detail),
    ['설비 A → 상태 이상', '확인 결과 기록', '근거 부족'],
  )
  const marks = executionMarks(unit.display)
  assert.equal(marks.get('lookup').state, 'empty')
  assert.equal(marks.get('review').label, '미확인')
  run.outcome = { state: 'incomplete' }
  assert.equal(currentProgress(unit).status, '미확인')
})

test('시뮬레이션은 차이가 난 호출에서 멈추며 뒤 API의 응답을 노출하지 않는다', () => {
  const p = view()
  const first = {
    evidence: { id: 'get' },
    title: '조회',
    inputs: [{ asset: 'A' }],
    fields: [{ key: 'token', label: '토큰' }],
    rows: [{ token: 'masked-value' }],
  }
  const step = {
    key: 'lookup',
    calls: [first, { ...first, evidence: { id: 'second' } }],
    edge: { to: 'review', text: '이상' },
  }
  const trace = { steps: [step, { key: 'review', calls: [], wait: true }] }
  const issue = simulationNarrative(p, {
    trace,
    at: 'lookup',
    api: 'get',
    verdict: 'miss',
    reason: '경로 변경',
  })
  assert.deepEqual(
    issue.map((b) => b.detail),
    ['설비 A → 토큰 숨김', '경로 변경'],
  )
  assert.equal(issue.at(-1).stop, true)
  step.calls = [first]
  assert.equal(simulationNarrative(p, { trace }).at(-1).tone, 'wait')
  Object.assign(trace.steps[1], { checked: true, edge: { text: '확인 불가' } })
  assert.match(simulationNarrative(p, { trace }).at(-1).detail, /미점검/)
  trace.steps[1].edge = { to: 'end' }
  trace.steps.push({ key: 'end', calls: [] })
  assert.deepEqual(
    simulationNarrative(p, { trace })
      .slice(-2)
      .map((x) => x.detail),
    ['담당자 확인을 가정 → 1.4 end', '여기서 종료'],
  )
  assert.equal(playbackDelay({ title: '조회', detail: '완료' }), 3200)
  assert.equal(playbackDelay({ title: '조회', detail: '가'.repeat(100) }, 2), 3100)
})

test('과거 기록은 당시에 저장한 요청과 응답만 설명하고 시도 불일치나 열람 제한이 있으면 재생하지 않는다', () => {
  const output = {
    name: '설비',
    requests: [{ values: { id: 'A' } }],
    input_labels: { id: '번호' },
    field_labels: { x: '값' },
    items: [{ row: { x: 0 } }],
  }
  const record = {
    status: 'completed',
    byId: new Map([
      ['a', { id: 'a', no: '1', name: '조회' }],
      ['b', { id: 'b', no: '2', name: '검토' }],
    ]),
    attempts: [
      { id: 'x', job_id: 'a', outputs84: [output] },
      { id: 'y', job_id: 'b', status: 'succeeded' },
    ],
    receipts: [
      { attempt_id: 'x', job_id: 'a', to: 'b', caption: '정상' },
      { attempt_id: 'y', job_id: 'b' },
    ],
  }
  assert.deepEqual(
    archivedNarrative(record).map((x) => x.detail),
    ['번호 A → 값 0', '정상 → 2 검토', '확인 기록을 남겼습니다.'],
  )
  output.requests.push({ values: { id: 'B' } })
  output.status = 'failed'
  record.receipts[1].incomplete = true
  const beats = archivedNarrative(record)
  assert.equal(beats[0].detail, '2건 입력 → 조회 실패')
  assert.equal(beats[2].tone, 'warning')
  record.attempts[1].restricted = true
  assert.deepEqual(archivedNarrative(record), [])
  record.attempts[1] = { id: 'y', job_id: 'a' }
  assert.deepEqual(archivedNarrative(record), [])
  assert.deepEqual(archivedNarrative({ ...record, status: 'open' }), [])
})

test('입력 확인, 경로 건너뜀, 확인 대기와 단일 API 완료를 작업 완료와 구별한다', () => {
  const p = view()
  const scope = { kind: 'all', entry: 'lookup', list: p.steps, keys: new Set(p.byId.keys()) }
  const call = { evidence: { id: 'get' }, rows: [] }
  const step = { key: 'lookup', calls: [call], state: 'empty', edge: { id: 'empty', to: 'review' } }
  const trace = { steps: [step, { key: 'review', wait: true, calls: [] }], waiting: 'review' }
  const project = (show) => trialBoard(p, scope, trace, show, step, '전체')
  assert.equal(jobState(project(false), 'lookup'), '입력 확인')
  const board = project(true)
  assert.equal(jobState(board, 'lookup'), '결과 없음')
  assert.equal(jobState(board, 'normal'), '건너뜀')
  assert.equal(jobState(board, 'review'), '확인 대기')
  assert.equal(jobState(board, 'end'), '대기')
  assert.equal(board.jobs.review.to, '')
  assert.equal(settled(board.jobs.review), false)
  assert.equal(settled(board.jobs.lookup), true)
  const id = makeKey('lookup', 'get')
  assert.equal(apiStatus(id, board.answers[id], board), '0건')
  assert.equal(trialStatus(p, { ...trace, incomplete: true }), '미점검 종료')
  trace.steps = [step]
  trace.waiting = ''
  assert.equal(trialStatus(p, { ...trace, recovered: true }), '대체 확인 완료')
  Object.assign(scope, {
    kind: 'api',
    id: 'lookup',
    connectionId: 'get',
    list: [p.steps[0]],
    keys: new Set(['lookup']),
  })
  const single = project(true)
  assert.equal(single.onlyApi, id)
  assert.equal(jobState(single, 'review'), '범위 밖')
  assert.equal(jobState(single, 'lookup'), 'API 시험')
  assert.equal(settled(single.jobs.lookup), false)
  assert.equal(apiStatus('other', null, single), '범위 밖')
  assert.equal(jobNote({ apis: [call], confirm: true }, false), 'API 1개 · 담당자 확인')
  assert.equal(jobNote({ apis: [], step: p.steps[0], route: { judge: true } }), '담당자 판정')
})
