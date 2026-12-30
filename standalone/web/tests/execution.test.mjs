import assert from 'node:assert/strict'
import test from 'node:test'
import { taskReview, decisionState, reviewReminder } from '../src/domain/execution/taskReview.js'
import { appendNode, blank, outline } from '../src/domain/graph/actions.js'
import { runSelection, loadPublication, resumePacket } from '../src/features/execution/session.js'
import { presentRecord, presentRun } from '../src/domain/execution/receipts.js'
import { openPlan, callsForRun } from '../src/domain/execution/scope.js'
import { restoreWhole, pendingFields } from '../src/domain/execution/procedureRun.js'
import { forwardedFiles } from '../src/domain/execution/fileSend.js'

function fixture() {
  const definition = blank('EMS')
  definition.job_order = 'sequential'
  definition.name = '설비 점검'
  appendNode(definition, outline(definition).stages[0].node.id)
  const [first, last] = outline(definition).jobs.map(({ node }) => node)
  first.name = '설비 조회'
  last.name = '담당자 확인'
  const op = {
    id: 'get',
    version: 1,
    method: 'GET',
    name: '상태 조회',
    inputs: [],
    fields: [{ path: 'state', label: '상태', type: 'string' }],
  }
  const api = { id: 'get', operation_id: 'get', version: 1, inputs: {}, outputs: ['state'] }
  Object.assign(first, {
    mode: 'tool',
    api_connections: [api],
    route: { mode: 'next', next: last.id, empty: '', fail: '' },
  })
  const jobs = [first, last].map(({ id, name }) => ({ id, name }))
  const proc = {
    id: 'work',
    version: 2,
    system_id: 'EMS',
    graph_execution: true,
    jobs,
    stages: [{ jobs }],
  }
  const base = { p: openPlan(definition, [op]), proc, supported: true, revision: 5 }
  const cmd = { pick: { key: first.id, kind: 'all' }, workflow_id: proc.id, version: 2, inputs: {} }
  const run = {
    id: 'r',
    workflow_id: proc.id,
    status: 'open',
    definition,
    can_write: true,
    revision: 1,
    version: 2,
    path: { current: first.id, receipts: [] },
    inputs: {},
    attempts: [],
    jobs: Object.fromEntries(jobs.map(({ id }) => [id, { status: 'pending', can_execute: true }])),
  }
  return { definition, op, first, last, base, cmd, run }
}

test('전체 수행은 서버의 다음 작업에서 담당자 판정을 기다리고 올바른 수정 번호로만 이어간다', async () => {
  const { run, first, last, cmd, base } = fixture()
  const sent = []
  const bridge = {
    inspect: async () => ({ run }),
    submit: async (body) => {
      sent.push(body)
      if (body.action === 'execute_job') {
        run.path.receipts.push({ job_id: first.id, via: 'next', to: last.id })
        run.path.current = last.id
        run.attempts.push({ id: 'a', job_id: first.id })
        run.revision++
      }
      if (body.action === 'review_job') {
        run.path.current = ''
        run.revision++
      }
      return { run }
    },
  }
  const start = await runSelection(bridge, base, cmd)
  assert.equal(start.waiting, true)
  assert.equal(start.added, 1)
  assert.equal(restoreWhole(base.p, run).waiting, true)
  assert.equal(resumePacket(run).waiting, true)
  const packet = { ...cmd, run_id: run.id, revision: run.revision }
  await assert.rejects(
    runSelection(bridge, base, { ...packet, decision: { key: first.id, verdict: 'completed' } }),
    /진행 상태/,
  )
  assert.equal(sent.length, 2)
  const result = await runSelection(bridge, base, {
    ...packet,
    decision: { key: last.id, verdict: 'completed' },
  })
  assert.equal(result.issue, '')
  assert.deepEqual(
    sent.map((s) => [s.action, s.expected_revision]),
    [
      ['start_run', 5],
      ['execute_job', 1],
      ['review_job', 2],
      ['close_run', 3],
    ],
  )
  assert.equal(sent[0].graph_run, true)
})

test('초안 실행은 실제 호출을 격리하고 팀 회차를 시작하거나 종료하지 않는다', async () => {
  const { run, first, cmd, base } = fixture()
  const sent = []
  const bridge = {
    memory: {},
    inspect: async (key, opts) => {
      assert.equal(key, 'trial')
      assert.equal(opts.try_window, bridge.memory.tryWindow)
      return { try: run }
    },
    submit: async (body) => {
      sent.push(body)
      if (body.action === 'execute_job') {
        run.path = { current: '', receipts: [{ job_id: first.id, via: 'end' }] }
        run.revision++
      }
      return { run }
    },
  }
  await assert.rejects(runSelection(bridge, base, { ...cmd, trial: true }))
  assert.equal(sent.length, 0)
  const editor = { window: 'window-only-for-draft', hash: 'current-definition' }
  bridge.memory.tryWindow = editor.window
  Object.assign(run, { trial: true, version: 0, try: { draft_hash: editor.hash } })
  const result = await runSelection(bridge, { ...base, editor }, { ...cmd, version: 0 })
  assert.deepEqual(
    sent.map((m) => m.action),
    ['try_open', 'execute_job'],
  )
  assert.deepEqual(sent[0].editor_pick, cmd.pick)
  assert.equal(sent[0].draft_hash, editor.hash)
  assert.equal(sent[0].expected_revision, base.revision)
  assert.equal(result.trial, true)
  assert.ok(sent.every((m) => m.try_window && m.try_window === bridge.memory.tryWindow))
  assert.equal(result.run.status, 'completed')
  assert.equal(run.status, 'open')
  assert.equal(result.run.outcome.state, 'completed')
})

test('분석 파일은 현재 작업에서만 저장하고 확인한 회차에만 전송한다', async () => {
  const { run, base, first, cmd } = fixture()
  first.inputs = [{ id: 'log', type: 'files', name: '로그', required: true, purpose: 'analysis' }]
  const request = { ...cmd, run_id: run.id, revision: run.revision }
  const sent = []
  const bridge = {
    inspect: async () => ({ run }),
    submit: async (body) => {
      sent.push(body)
      if (body.action === 'save_inputs') run.inputs = body.inputs
      if (body.action === 'execute_job') run.path.current = ''
      run.revision++
      return { run }
    },
  }
  const wait = await runSelection(bridge, base, request)
  assert.deepEqual(wait.files, first.inputs)
  assert.equal(sent.length, 0)
  const attach = { key: first.id, files: {} }
  await assert.rejects(runSelection(bridge, base, { ...request, attach }), /필수 파일/)
  assert.equal(sent.length, 0)
  attach.files.log = ['ref']
  await runSelection(bridge, base, { ...request, attach })
  assert.deepEqual(
    sent.map((s) => s.action),
    ['save_inputs', 'execute_job', 'close_run'],
  )
  assert.deepEqual(sent[0].inputs, { log: ['ref'] })
  assert.equal(sent[1].confirm_file_send, true)
  assert.equal(sent[1].expected_revision, 2)
  run.path.current = first.id
  run.jobs[first.id].status = 'waiting_confirmation'
  assert.deepEqual(pendingFields(run), [])
})

function fileFlow() {
  const { run, first, last, base, cmd, definition, op } = fixture()
  const analysis = {
    id: 'analyze',
    name: '점검표 분석',
    service: '설비',
    url: '/analyze',
    version: 2,
    method: 'POST',
    inputs: [{ name: 'reports', label: '점검표', type: 'files', in: 'file' }],
    fields: [],
  }
  const origin = { job_id: first.id, connection_id: 'get', field: '@file/0' }
  const refs = [
    { ...origin, selection: { by: 'name', name: 'B.pdf' } },
    { ...origin, selection: { by: 'position', index: 0 } },
  ]
  const link = {
    id: 'send',
    operation_id: analysis.id,
    version: analysis.version,
    inputs: { reports: { files: refs } },
    outputs: [],
  }
  Object.assign(last, { mode: 'tool', api_connections: [link] })
  base.p = openPlan(definition, [op, analysis])
  run.path.current = last.id
  run.jobs[first.id] = { status: 'completed', current_attempt: 'new' }
  const files = ['A', 'B'].map((id) => ({
    id,
    run_id: run.id,
    received: true,
    named: true,
    name: id + '.pdf',
  }))
  const attempt = (id, list) => ({
    id,
    job_id: first.id,
    status: 'succeeded',
    result: { connections: [{ id: 'get', files: { '@file/0': list } }] },
  })
  run.attempts.push(attempt('old', [{ ...files[0], name: 'old.pdf' }]), attempt('new', files))
  const sent = []
  const bridge = {
    inspect: async () => ({ run }),
    submit: async (body) => {
      sent.push(body)
      if (body.action === 'execute_job') run.path.current = ''
      run.revision++
      return { run }
    },
  }
  const request = { ...cmd, run_id: run.id, revision: run.revision, resume: true }
  return { run, first, last, bridge, base, request, files, refs, analysis, sent }
}

test('앞 작업 파일은 대상과 순서를 확인하고 매번 승인한 뒤에만 보낸다', async () => {
  const { run, last, bridge, base, request, sent } = fileFlow()
  const noPrompt = await runSelection(bridge, base, { ...request, confirm_file_send: true })
  assert.equal(noPrompt.paused, true)
  let count = 0
  const answer = (choice) => async (title, detail, accept) => {
    count++
    assert.match(title, /원본 파일/)
    assert.equal(detail, 'B.pdf, A.pdf → 설비 · 점검표 분석 · /analyze')
    assert.equal(accept, '원본 파일 전송')
    return choice
  }
  const stopped = await runSelection(bridge, base, request, undefined, answer(false))
  assert.match(stopped.issue, /취소/)
  assert.equal(stopped.inputKey, last.id)
  assert.equal(run.revision, 1)
  assert.deepEqual(sent, [])
  const approved = await runSelection(bridge, base, request, undefined, answer(true))
  assert.equal(count, 2)
  assert.equal(approved.paused, false)
  assert.deepEqual(
    sent.map((s) => s.action),
    ['execute_job', 'close_run'],
  )
  assert.equal(sent[0].job_id, last.id)
  assert.equal(sent[0].expected_revision, 1)
  assert.equal(sent[0].confirm_file_send, true)
  assert.equal(sent[1].confirm_file_send, undefined)
  assert.ok(!JSON.stringify(sent).includes('B.pdf'))
})

test('출처가 오래됐거나 모호하거나 전송 대상을 확인하지 못할 때 호출하지 않는다', async () => {
  for (const invalidate of [
    ({ run, first }) => {
      run.jobs[first.id].result_stale = true
    },
    ({ files }) => {
      files[0].run_id = 'other'
    },
    ({ files }) => {
      files[1].named = false
    },
    ({ files }) => {
      files[0].name = 'B.pdf'
    },
    ({ refs }) => {
      refs[1].selection.index = 2
    },
    ({ refs }) => {
      refs[1].selection.index = 1
    },
    ({ run }) => {
      run.attempts[1].evidence_access = 'denied'
    },
    ({ analysis }) => {
      analysis.version++
    },
  ]) {
    const f = fileFlow()
    invalidate(f)
    let prompts = 0
    const blocked = await runSelection(f.bridge, f.base, f.request, undefined, () => {
      prompts++
      return true
    })
    assert.ok(blocked.paused && blocked.issue)
    assert.equal(prompts, 0)
    assert.deepEqual(f.sent, [])
  }
})

test('전체 파일 목록과 이미 수행한 API를 구분하며 실패 뒤에는 다시 승인받는다', async () => {
  const { run, last, bridge, base, request, refs, analysis } = fileFlow()
  refs.pop()
  delete refs[0].selection
  const send = last.api_connections[0]
  last.api_connections.push({ id: 'next', inputs: {} })
  assert.match(forwardedFiles(run, last, [analysis], send.id)[0], /^A.pdf, B.pdf/)
  const failed = await runSelection(
    {
      ...bridge,
      submit: async () => {
        throw Error('전송 실패')
      },
    },
    base,
    request,
    undefined,
    () => true,
  )
  assert.equal(failed.issue, '전송 실패')
  const retried = await runSelection(bridge, base, request, undefined, () => false)
  assert.match(retried.issue, /취소/)
  run.attempts.push({ id: 'partial', job_id: last.id, result: { next_connection_id: 'next' } })
  run.jobs[last.id] = { status: 'api_pending', current_attempt: 'partial' }
  assert.deepEqual(forwardedFiles(run, last, [analysis]), [])
})

test('게시된 판과 공장 권한을 확인하고 카탈로그 인증 오류와 단순 조회 실패를 구분한다', async () => {
  const { base, op, definition } = fixture()
  const ws = {
    workflow: { revision: 8, published: definition, published_version: 2 },
    factories: [{ id: 'F1' }, { id: 'F2' }],
    capabilities: { start_access: { system_id: 'EMS', factory_ids: ['F2'], system: true } },
  }
  const unavailable = { status: 503 }
  const bridge = {
    inspect: async (name) => {
      if (name === 'state') return ws
      throw unavailable
    },
  }
  const load = () => loadPublication(bridge, base.proc, new Map([['get', op]]))
  const detail = await load()
  assert.equal(detail.canStart, true)
  assert.deepEqual(detail.factories, [{ id: 'F2' }])
  assert.equal(detail.proc.jobs[0].outcomes[0].to, detail.proc.jobs[1].id)
  assert.equal(base.proc.jobs[0].outcomes, undefined)
  assert.equal(detail.ops[0].selectable, false)
  unavailable.status = 401
  await assert.rejects(load(), (e) => e.status === 401)
  unavailable.status = 503
  ws.workflow.published_version = 3
  await assert.rejects(load(), /게시된 판/)
})

test('기록의 근거와 입력 출처는 같은 회차와 허용된 시도에서만 가져온다', () => {
  const { run, first, last } = fixture()
  run.unit84 = { kind: 'job', keys: [first.id] }
  first.api_connections[0].inputs = {
    id: { input: 'device' },
    from: { result: { job_id: last.id } },
    fixed: { constant: false },
    sheet: { table: {} },
  }
  first.inputs = [{ id: 'device', trial_source: true }]
  const call = {
    id: 'get',
    name: '조회',
    requests: [{ values: { id: 'A', from: ['x', 'y'], fixed: false, sheet: 0 } }],
    field_labels: { state: '상태' },
  }
  run.jobs[first.id] = {
    status: 'completed',
    current_attempt: 'a',
    timeline: [{ attempt: 'a', verdict: 'completed' }],
  }
  run.jobs[last.id] = {
    current_attempt: 'b',
    timeline: [{ attempt: 'b', verdict: 'unchecked', note: '점검 예정' }],
  }
  run.attempts = [
    { id: 'b', job_id: last.id, evidence_access: 'restricted' },
    { id: 'a', job_id: first.id, result: { connections: [call] } },
  ]
  run.path = {
    current: '',
    receipts: [
      { job_id: first.id, via: 'next', attempt_id: 'a', to: last.id },
      { job_id: last.id, via: 'private', problem: '가림', attempt_id: 'b' },
    ],
  }
  presentRun(run)
  assert.equal(run.path.receipts[0].outside84, last.id)
  assert.equal(run.path.receipts[1].problem, undefined)
  assert.equal(run.path.receipts[1].unresolved, true)
  assert.deepEqual(
    callsForRun(run).map((c) => c.attempt),
    ['a'],
  )
  const record = {
    id: 'other',
    stages: [{ jobs: [{ id: first.id }] }],
    attempts: run.attempts.map(({ id, job_id }) => ({ id, job_id })),
  }
  presentRecord(record, run)
  assert.equal(record.receipts, undefined)
  record.id = run.id
  presentRecord(record, run)
  assert.equal(record.attempts[0].inputs83, undefined)
  const a = record.attempts[1]
  assert.deepEqual(
    a.inputs83.map((v) => [v.label, v.value]),
    [
      ['단독 입력', 'A'],
      ['조회 결과', 'x, y'],
      ['고정값', 'false'],
      ['표에서 가져옴', '0'],
    ],
  )
  assert.equal(a.outputs84[0].fields.state, '상태')
  assert.equal(a.verdicts[0].label, '완료')
})

test('담당자 판정은 현재 시도의 보류 항목을 복원하고 확인 불가와 분기 선택을 구분한다', () => {
  const { run, last } = fixture()
  const job = run.jobs[last.id]
  Object.assign(job, {
    current_attempt: 'new',
    status: 'waiting_confirmation',
    timeline: [
      { attempt: 'new', held: true, check_ids: ['a'] },
      { attempt: 'old', held: true, check_ids: ['b'] },
    ],
  })
  Object.assign(last, {
    result_block: 'checklist',
    confirmation_items: [{ id: 'a' }, { id: 'b' }],
    route: { judge: true, otherCaption: '정상', rules: [{ caption: '조치 요청' }] },
  })
  const original = structuredClone(run)
  const review = (selection, ticks = {}) => taskReview(run, last, null, selection, ticks)
  const current = review('')
  assert.deepEqual(
    current.judgments.map((j) => j.label),
    ['정상', '조치 요청', '판정 보류', '확인 불가'],
  )
  assert.deepEqual(current.checkedSteps, ['a'])
  assert.equal(current.remainingChecks, 1)
  assert.equal(review('1').holds, false)
  assert.equal(review('2').holds, true)
  assert.deepEqual(review('1', { a: false, b: true }).checkedSteps, ['b'])
  assert.equal(review('3').requireProof, true)
  assert.deepEqual(run, original)
  job.status = 'completed'
  assert.deepEqual(review('0', { b: true }).checkedSteps, ['a'])
})

test('확인에 필요한 근거는 연결된 응답, 빈 값 정책, 사용자 정의 판정을 따른다', () => {
  const { run, first } = fixture()
  const attempt = {
    result: {
      connections: [
        { id: 'get', items: [] },
        { id: 'other', items: [1] },
      ],
    },
  }
  first.result_block = 'human_confirm'
  first.route.connection_id = 'get'
  const review = () => taskReview(run, first, attempt, '0', {})
  assert.equal(review().graphReview, true)
  assert.equal(review().requireProof, true)
  first.route.emptyMode = 'valid'
  assert.ok(!review().requireProof)
  first.judgments = [{ status: 'action_required', label: '보고' }]
  assert.equal(review().graphReview, false)
  assert.equal(review().holds, true)
  assert.equal(review().decision.label, '보고')
})

test('판정은 현재 회차에서 항목별 첫 기록만 사용하고 보류 후 재확인을 허용한다', () => {
  const node = { mode: 'tool', result_block: 'item_verdict' }
  const job = {
    current_attempt: 'current',
    status: 'waiting_confirmation',
    can_decide: true,
    decisions: [
      { attempt_id: 'old', item_id: 'b' },
      { attempt_id: 'current', item_id: 'a', verdict: 'unknown' },
      { attempt_id: 'current', item_id: 'a', verdict: 'completed' },
    ],
  }
  const attempt = { id: 'current', status: 'succeeded', result: { items: [{ id: 'a' }, { id: 'b' }] } }
  const info = { checks: [], priorHold: false }
  const evaluate = (extra = {}) =>
    decisionState({ job, node, attempt, selection: '', ticks: {}, canDo: true, ...extra }, info)
  assert.equal(evaluate().shouldDecide, true)
  assert.equal(evaluate().hasVerdict, false)
  assert.equal(evaluate().approved.get('a').verdict, 'unknown')
  assert.equal(evaluate({ ticks: { b: 'completed' } }).hasVerdict, true)
  assert.equal(evaluate({ canDo: false }).shouldDecide, false)
  assert.equal(evaluate({ job: { ...job, result_stale: true } }).approved.size, 0)
  assert.equal(evaluate({ job: { ...job, result_stale: true } }).shouldDecide, false)
  node.result_block = 'list_confirm'
  assert.equal(evaluate().hasVerdict, true)
  assert.equal(evaluate().shouldDecide, false)
  info.priorHold = true
  assert.equal(evaluate().shouldDecide, true)
  info.checks = ['remaining']
  assert.equal(evaluate().shouldDecide, false)
  info.graphReview = true
  assert.equal(evaluate().shouldDecide, true)
  assert.equal(evaluate({ job: { ...job, failure_handled: true } }).shouldDecide, false)
})

test('변경 요청은 검증된 실제 처리 결과에만 판정을 열고 필요한 확인을 순서대로 알린다', () => {
  const node = { mode: 'tool', result_block: 'change_request' }
  const job = { current_attempt: 'v1', status: 'waiting_confirmation', can_decide: true, decisions: [] }
  const attempt = { id: 'v1', status: 'succeeded', result: { effect_verified: true } }
  const info = { checks: [], remainingChecks: 2, requireProof: true }
  const input = { job, node, attempt, canDo: true, selection: '0', ticks: {} }
  assert.equal(decisionState(input, info).shouldDecide, true)
  assert.equal(decisionState({ ...input, trial: true }, info).shouldDecide, false)
  assert.equal(decisionState({ ...input, attempt: { ...attempt, id: 'old' } }, info).shouldDecide, false)
  assert.equal(decisionState({ ...input, attempt: { ...attempt, result: {} } }, info).shouldDecide, false)
  assert.equal(reviewReminder(info, false, ''), '남은 확인 항목 2개')
  info.remainingChecks = 0
  assert.equal(reviewReminder(info, false, ''), '판정을 선택하세요.')
  assert.equal(reviewReminder(info, true, ''), '메모를 남기세요.')
  assert.equal(reviewReminder({ ...info, incomplete: true }, true, ''), '사유를 남기세요.')
  assert.equal(reviewReminder(info, true, '확인함'), '')
})

test('an older server or a different draft cannot silently execute a team run', async () => {
  const { run, cmd, base } = fixture()
  const sent = []
  const bridge = {
    submit: async (body) => {
      sent.push(body.action)
      return { run }
    },
  }
  const editor = { window: 'draft-window', hash: 'new' }
  await assert.rejects(runSelection(bridge, { ...base, editor }, cmd))
  Object.assign(run, { trial: true, version: 0, try: { draft_hash: 'old' } })
  await assert.rejects(runSelection(bridge, { ...base, editor }, cmd))
  assert.deepEqual(sent, ['try_open', 'try_open'])
})
