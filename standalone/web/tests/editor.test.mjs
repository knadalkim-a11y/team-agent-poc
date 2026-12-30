import { outcomeOf } from '../src/domain/outcomes.js'
import {
  canJoin,
  pendingDecisions,
  openPlan,
  planScope,
  priorValue,
  validateScope,
} from '../src/domain/execution/scope.js'
import { runSelection } from '../src/features/execution/session.js'
import { presentRecord, presentRun } from '../src/domain/execution/receipts.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendNode,
  blank,
  choiceInputs,
  nextReadId,
  outline,
  readSequence,
} from '../src/domain/graph/actions.js'
import {
  alternatives,
  attachRoute,
  duplicateNode,
  graph,
  incomingJobs,
  pathIssues,
} from '../src/domain/graph/editor.js'
import { commonContinuation, grouped, project, stepsOut } from '../src/domain/graph/routing.js'
import { formsFor, rehearse } from '../src/domain/simulation/rehearsal.js'
import { boundary, entryFields } from '../src/domain/graph/requestPlan.js'

const op = (id, arg, field) => ({
  id,
  name: id,
  version: 1,
  method: 'GET',
  inputs: [{ name: arg, label: arg, type: 'string', required: true }],
  fields: [{ path: field, label: field, type: 'string' }],
})
const catalog = [op('status', 'id', 'state'), op('source', 'id', 'code'), op('detail', 'code', 'name')]
const use = (idx, src) => {
  const operation = catalog[idx]
  return {
    id: operation.id,
    operation_id: operation.id,
    version: 1,
    inputs: { [operation.inputs[0].name]: src },
    outputs: [operation.fields[0].path],
  }
}
const bind = (job_id, connection_id, field) => ({ result: { job_id, connection_id, field, mode: 'one' } })
const view = (d) => project(outline(d), catalog)
function setup() {
  const d = blank('EMS')
  d.job_order = 'sequential'
  const root = outline(d).root
  const stage = appendNode(d, root.id)
  appendNode(d, stage)
  appendNode(d, stage)
  appendNode(d, root.id)
  const [first, left, middle, right, finish] = outline(d).jobs.map(({ node }) => node)
  const source = { constant: 'EQ-0007' }
  Object.assign(first, {
    mode: 'tool',
    human_confirmation: false,
    api_connections: [use(0, source)],
    route: {
      mode: 'branch',
      connection_id: 'status',
      rules: [{ field: 'state', op: 'eq', value: 'alarm', match: 'any', to: left.id }],
      otherwise: middle.id,
      empty: right.id,
      fail: right.id,
    },
  })
  Object.assign(left, {
    mode: 'tool',
    human_confirmation: false,
    api_connections: [use(1, source), use(2, bind(left.id, 'source', 'code'))],
    route: { mode: 'next', connection_id: 'detail', next: finish.id, empty: '', fail: '' },
  })
  for (const job of [middle, right]) job.route = { mode: 'next', next: finish.id }
  return { d, stage, first, left, middle, right, finish }
}

test('Four outcomes enter three lanes and rejoin once, without implying concurrent work', () => {
  const { d, stage, first, left, middle, right, finish } = setup()
  const p = view(d),
    f = graph(p)
  const { lanes, join } = alternatives(f).layouts.get(stage)
  assert.deepEqual(
    lanes.map((l) => l.edges.map((e) => e.id)),
    [['match0'], ['other'], ['empty', 'fail']],
  )
  assert.deepEqual(incomingJobs(join), [left.id, middle.id, right.id])
  assert.equal(join.id, finish.id)
  assert.deepEqual(pathIssues(p), [])
  for (const [state, value, via] of [
    ['ok', 'alarm', left],
    ['ok', 'normal', middle],
    ['empty', null, right],
    ['fail', null, right],
  ]) {
    const all = { kind: 'all', key: first.id }
    const forms = formsFor(p, all)
    Object.assign(forms[first.id].calls.status, { state, rows: value ? [{ state: value }] : [] })
    const trace = rehearse(p, all, forms, { [via.id]: true, [finish.id]: true })
    assert.equal(trace.issue, '')
    assert.deepEqual(
      trace.steps.map((j) => j.key),
      [first.id, via.id, finish.id],
    )
    assert.equal(trace.calls, via === left ? 3 : 1)
  }
})

test('Redacted guide folds only paths that actually share a continuation', () => {
  const { d, first, left, finish } = setup()
  const p = view(d)
  for (const step of p.steps) step.exits = stepsOut(p, step.key)
  p.published = true
  const groups = grouped(p, first.id)
  assert.equal(commonContinuation(p, groups), finish.id)
  p.byId.get(left.id).exits[1].to = groups[1].to
  assert.equal(commonContinuation(p, groups), '')
})

test('Changing an outcome preserves adjacent edges, declines backward wires, and detects isolated jobs', () => {
  const { d, first, left, middle, right, finish } = setup()
  const p = view(d)
  const before = structuredClone(first.route)
  assert.equal(attachRoute(d, p, first.id, 'match0', first.id), false)
  assert.equal(attachRoute(d, p, left.id, 'ok', first.id), false)
  assert.equal(attachRoute(d, p, left.id, 'other', finish.id), false)
  assert.equal(attachRoute(d, p, first.id, 'match0', middle.id), true)
  before.rules[0].to = middle.id
  assert.deepEqual(first.route, before)
  assert.deepEqual(
    pathIssues(view(d)).map((i) => i.id),
    [left.id],
  )
  assert.equal(attachRoute(d, view(d), first.id, 'other', left.id), true)
  assert.deepEqual(pathIssues(view(d)), [])
  assert.equal(attachRoute(d, view(d), first.id, 'fail', finish.id), true)
  assert.equal(first.route.empty, right.id)
  assert.equal(alternatives(graph(view(d))).layouts.size, 0)
})

test('Evidence can include empty results but cannot originate from failures or an unvisited lane', () => {
  const { d, first, left, right, finish } = setup()
  right.review_source = { job_id: first.id, connection_id: 'status' }
  finish.review_source = { job_id: left.id, connection_id: 'source' }
  assert.deepEqual(
    pathIssues(view(d)).map((i) => i.id),
    [right.id, finish.id],
  )
  first.route.fail = ''
  assert.deepEqual(
    pathIssues(view(d)).map((i) => i.id),
    [finish.id],
  )
  delete finish.review_source
  Object.assign(finish, { mode: 'tool', api_connections: [use(2, bind(left.id, 'source', 'code'))] })
  assert.deepEqual(
    pathIssues(view(d)).map((i) => i.link),
    ['detail'],
  )
  finish.api_connections[0].inputs.code = { constant: 'A' }
  assert.deepEqual(pathIssues(view(d)), [])
})

test('Copying a stage keeps machine arguments, person references, and exits scoped by stable IDs', () => {
  const { d, stage, left, middle, finish } = setup()
  left.inputs = [{ id: 'asset', label: '설비', type: 'text' }]
  left.api_connections[0].inputs.id = { input: 'asset' }
  left.route.next = middle.id
  middle.review_source = { job_id: left.id, connection_id: 'source' }
  middle.deps = [left.id]
  const before = structuredClone(left)
  const copy = duplicateNode(d, stage)
  const [a, b] = d.nodes[copy].children.map((k) => d.nodes[k])
  assert.deepEqual(left, before)
  assert.notEqual(a.inputs[0].id, 'asset')
  assert.equal(a.api_connections[0].inputs.id.input, a.inputs[0].id)
  assert.equal(a.api_connections[1].inputs.code.result.job_id, a.id)
  assert.equal(a.route.next, b.id)
  assert.deepEqual(b.deps, [a.id])
  assert.equal(b.review_source.job_id, a.id)
  assert.equal(b.route.next, finish.id)
})

test('A connection rehearsal substitutes earlier sibling outputs and cannot advance a job', () => {
  const { d, left } = setup()
  const p = view(d)
  const one = { kind: 'api', key: left.id, connectionId: 'detail' }
  const scope = boundary(p, one)
  assert.throws(() => boundary(p, { ...one, connectionId: 'status' }))
  const fields = entryFields(p, scope.list[0], scope)
  assert.equal(fields.length, 1)
  assert.ok(!Object.hasOwn(fields[0], 'sample'))
  const form = formsFor(p, one)
  form[left.id].values[fields[0].id] = 'AL-704'
  const trace = rehearse(p, one, form)
  assert.equal(trace.issue, '')
  assert.equal(trace.calls, 1)
  assert.deepEqual(
    trace.steps.map((j) => j.key),
    [left.id],
  )
  assert.deepEqual(trace.steps[0].calls[0].inputs, [{ code: 'AL-704' }])
  assert.deepEqual(Object.keys(form[left.id].calls), ['detail'])
})

test('A running graph can resume only the current read. Files, stale evidence and user decisions block batches', () => {
  const { d, first, left } = setup()
  first.inputs = [{ id: 'eq', type: 'text' }]
  const jobs = outline(d).jobs
  const run = {
    definition: d,
    can_write: true,
    jobs: Object.fromEntries(
      jobs.map(({ node }) => [node.id, { can_execute: true, status: 'pending', missing_inputs: [] }]),
    ),
  }
  const firstState = run.jobs[first.id]
  Object.assign(firstState, { status: 'api_pending', current_attempt: 'one' })
  const plan = () => readSequence(run, jobs, first.id, true)
  assert.deepEqual(readSequence(run, jobs, first.id), [])
  assert.deepEqual(
    plan().map((x) => x.id),
    [first.id, left.id],
  )
  firstState.result_stale = true
  assert.deepEqual(plan(), [])
  Object.assign(firstState, { result_stale: false, path_ready: false })
  assert.deepEqual(plan(), [])
  Object.assign(firstState, { path_ready: true })
  first.inputs[0].type = 'files'
  assert.deepEqual(plan(), [])
  first.inputs[0].type = 'text'
  first.human_confirmation = true
  assert.deepEqual(
    plan().map((x) => x.id),
    [first.id],
  )
  assert.equal(plan()[0].wait, true)
})

test('API rehearsal keeps only the chosen input and its transitive choice context in authored order', () => {
  const { d, left } = setup()
  left.inputs = [
    { id: 'plant', type: 'text' },
    { id: 'notes', type: 'text' },
    { id: 'line', type: 'single', depends_on: 'plant' },
    { id: 'asset', type: 'single', depends_on: ['line'] },
  ]
  left.api_connections[0].inputs.id = { input: 'notes' }
  left.api_connections[1].inputs.code = { input: 'asset' }
  const p = view(d)
  const scope = boundary(p, { kind: 'api', key: left.id, connectionId: 'detail' })
  const job = scope.list[0]
  const fields = job.node.inputs
  assert.deepEqual(
    entryFields(p, job, scope).map((f) => f.id),
    ['plant', 'line', 'asset'],
  )
  assert.deepEqual(choiceInputs(fields[1], fields, { plant: 'P01' }), { inputs: { plant: 'P01' } })
  assert.deepEqual(choiceInputs(fields[2], fields, { line: 'L1' }), { inputs: { line: 'L1' } })
  assert.equal(job.inputs.length, 1)
  assert.equal(job.inputs[0].src.input, 'asset')
  assert.equal(left.inputs.length, 4)
})

test('Duplicating a job or stage rebinds local deadlines but keeps dates from outside', () => {
  const { d, first, stage, left, middle, right } = setup()
  first.inputs = [{ id: 'upstream', type: 'datetime' }]
  left.inputs = [{ id: 'start', type: 'datetime' }]
  const due = (input) => ({ input, offset_days: 2, timezone: 'Asia/Seoul', calendar: 'business' })
  left.deadline = due('start')
  middle.deadline = due('start')
  right.deadline = due('upstream')
  const copy = d.nodes[duplicateNode(d, stage)]
  const [a, b, c] = copy.children.map((id) => d.nodes[id])
  assert.notEqual(a.inputs[0].id, 'start')
  assert.deepEqual(a.deadline, due(a.inputs[0].id))
  assert.deepEqual(b.deadline, due(a.inputs[0].id))
  assert.deepEqual(c.deadline, due('upstream'))
  const alone = d.nodes[duplicateNode(d, left.id)]
  assert.deepEqual(alone.deadline, due(alone.inputs[0].id))
  assert.deepEqual(d.nodes[duplicateNode(d, middle.id)].deadline, due('start'))
  assert.deepEqual(left.deadline, due('start'))
})

test('Only a matching live checkpoint can resume the second API, retries start at the first', () => {
  const { left } = setup()
  const attempt = { id: 'key', result: { next_connection_id: 'detail' } }
  const next = (status, fields = {}) =>
    nextReadId(
      { status, can_execute: true, current_attempt: 'key', ...fields },
      left.api_connections,
      attempt,
    )
  assert.equal(next('api_pending'), 'detail')
  assert.equal(next('api_pending', { current_attempt: 'other' }), '')
  assert.equal(next('api_pending', { result_stale: true }), '')
  for (const status of ['review_required', 'failed', 'pending']) {
    assert.equal(next(status), 'source')
    assert.equal(next(status, { can_execute: false }), '')
  }
  assert.equal(next('review_required', { result_stale: true }), 'source')
  for (const status of ['unknown', 'running', 'excluded', 'completed', 'waiting_confirmation'])
    assert.equal(next(status), '')
})

test('86 selects one entry, one job or one pinned connection without borrowing live inputs', () => {
  const { d, left, middle, right, finish } = setup()
  const p = openPlan(d, catalog)
  const pick = { kind: 'api', key: left.id, connectionId: 'detail' }
  const api = planScope(p, pick)
  assert.deepEqual(api.unit.keys, [left.id])
  assert.deepEqual(
    api.calls.map((x) => x.l.id),
    ['detail'],
  )
  assert.equal(api.fields.length, 1)
  const field = api.fields[0]
  assert.equal(field.sourceLink, 'source')
  assert.equal(api.values[field.id], '')
  assert.ok(validateScope(api, api.values))
  assert.equal(validateScope(api, { [field.id]: 'TRIAL-CODE' }), '')
  assert.equal(priorValue(field, { run: { status: 'completed', trial: true } }), null)
  const job = planScope(p, { kind: 'job', key: left.id })
  assert.equal(job.calls.length, 2)
  assert.deepEqual(job.fields, [])
  const stage = planScope(p, { kind: 'stage', key: left.id, entry: middle.id })
  assert.deepEqual(stage.unit.keys, [middle.id])
  assert.deepEqual(
    stage.entries.map((j) => j.key),
    [left.id, middle.id, right.id],
  )
  assert.ok(!stage.unit.keys.includes(finish.id))
  assert.throws(() => planScope(p, { ...pick, connectionId: 'deleted' }))
})

test('86 follows the server revision, sends only the selected next API, never restarts the procedure', async () => {
  const { d, left, finish } = setup()
  const p = openPlan(d, catalog)
  const pick = { kind: 'api', key: left.id, connectionId: 'detail' }
  let live = {
    id: 'r',
    workflow_id: 'w',
    definition: d,
    status: 'open',
    version: 4,
    revision: 22,
    can_write: true,
    inputs: {},
    path: { current: left.id, receipts: [] },
    jobs: { [left.id]: { status: 'api_pending', current_attempt: 'first', can_execute: true } },
    attempts: [
      {
        id: 'first',
        job_id: left.id,
        result: {
          next_connection_id: 'detail',
          connections: [{ id: 'source', status: 'succeeded', items: [{ row: { code: 'EQ-57' } }] }],
        },
      },
    ],
  }
  assert.ok(canJoin(p, pick, live))
  assert.equal(canJoin(p, { ...pick, connectionId: 'source' }, live), false)
  const commands = []
  const bridge = {
    inspect: async () => ({ run: live }),
    submit: async (body) => {
      commands.push(body)
      live = {
        ...live,
        revision: 23,
        path: { current: finish.id, receipts: [{ job_id: left.id, via: 'next', to: finish.id }] },
        jobs: { ...live.jobs, [left.id]: { status: 'completed' } },
        attempts: [...live.attempts, { id: 'second', job_id: left.id }],
      }
    },
  }
  const request = { workflow_id: 'w', version: 4, revision: 22, run_id: 'r', pick, inputs: {} }
  await assert.rejects(() => runSelection(bridge, { p }, { ...request, revision: 21 }))
  await assert.rejects(() =>
    runSelection(bridge, { p }, { ...request, pick: { ...pick, connectionId: 'source' } }),
  )
  assert.equal(commands.length, 0)
  const result = await runSelection(bridge, { p }, request)
  assert.deepEqual(commands, [
    {
      action: 'execute_job',
      job_id: left.id,
      connection_id: 'detail',
      run_id: 'r',
      expected_revision: 22,
    },
  ])
  assert.equal(result.run.path.current, finish.id)
  assert.ok(result.full)
  await assert.rejects(() => runSelection(bridge, { p }, request))
  assert.equal(commands.length, 1)
})

test('86 does not copy restricted evidence or prepare an automatic retry', async () => {
  const { d, first } = setup(),
    p = openPlan(d, catalog)
  const run = {
    id: 'r',
    workflow_id: 'w',
    definition: d,
    status: 'open',
    version: 1,
    revision: 1,
    can_write: true,
    inputs: {},
    path: { current: first.id, receipts: [] },
    jobs: { [first.id]: { can_execute: true, status: 'pending' } },
    attempts: [],
  }
  const calls = []
  const result = await runSelection(
    {
      inspect: async () => ({ run }),
      submit: async (body) => {
        calls.push(body)
        throw Error('접속 중단')
      },
    },
    { p },
    {
      workflow_id: 'w',
      version: 1,
      revision: 1,
      run_id: 'r',
      pick: { kind: 'job', key: first.id },
      inputs: {},
    },
  )
  assert.equal(result.issue, '접속 중단')
  assert.ok(result.paused)
  assert.equal(calls.length, 1)
  const hidden = {
    id: 'hidden',
    job_id: first.id,
    evidence_access: 'denied',
    result: { connections: [{ name: 'SECRET' }] },
  }
  const record = { id: run.id, stages: [{ jobs: [{ id: first.id }] }], attempts: [{ id: hidden.id }] }
  presentRecord(record, presentRun({ ...run, attempts: [hidden] }))
  assert.equal(JSON.stringify(record).includes('SECRET'), false)
  assert.equal(record.attempts[0].inputs83, undefined)
})

test('whole-job handoff never invents a checklist from inactive legacy settings', () => {
  const node = {
    id: 'manual',
    mode: 'human',
    result_block: 'human_confirm',
    confirmation_items: [{ id: 'old' }],
  }
  const run = {
    definition: { nodes: { manual: node } },
    path: { current: 'manual' },
    jobs: { manual: {} },
    attempts: [],
  }
  assert.deepEqual(pendingDecisions(run).checks, [])
  node.result_block = 'checklist'
  assert.deepEqual(pendingDecisions(run).checks, node.confirmation_items)
})
test('completion of a dependency workflow follows confirmed progress without fake route receipts', () => {
  const r = {
    definition: { name: '교대 점검' },
    status: 'open',
    progress: { remaining: 0, total: 2, completed: 2 },
  }
  assert.equal(outcomeOf(r).state, 'completed')
  assert.equal(outcomeOf({ ...r, progress: { remaining: 1, completed: 1, total: 2 } }).state, 'open')
  assert.equal(
    outcomeOf({ ...r, progress: { remaining: 0, completed: 1, total: 2, confirmed_partial: 1 } }).state,
    'completed',
  )
  assert.equal(outcomeOf({ ...r, status: 'cancelled' }).state, 'cancelled')
  assert.equal(outcomeOf({ ...r, path: { receipts: [] } }).state, 'incomplete')
  assert.equal(
    outcomeOf({ ...r, progress: null, jobs: { a: { status: 'completed' }, b: { status: 'excluded' } } })
      .state,
    'completed',
  )
})
test('native choices in an isolated job retain identifiers, names and numeric zero', () => {
  const { d, finish } = setup()
  finish.inputs = [
    {
      id: 'shift',
      label: '근무조',
      type: 'single',
      options: ['day', 'night', { id: 0, name: '지정 안 함' }],
      required: true,
    },
  ]
  const pick = { kind: 'job', key: finish.id }
  const plan = planScope(openPlan(d, catalog), pick)
  const f = plan.fields.find((x) => x.id === 'shift')
  assert.deepEqual(
    f.options.map((o) => o.id),
    ['day', 'night', 0],
  )
  assert.equal(f.options[2].name, '지정 안 함')
  assert.equal(validateScope(plan, { shift: 'day' }), '')
  assert.equal(validateScope(plan, { shift: 0 }), '')
  assert.ok(validateScope(plan, { shift: 'old' }))
})

test('redacting a private result does not turn a missed inspection into a success', () => {
  const example = () => ({
    status: 'completed',
    jobs: { lookup: {} },
    attempts: [{ id: 'secret', job_id: 'lookup', evidence_access: 'denied' }],
    definition: { name: '설비 점검', nodes: { lookup: { name: '조회' } } },
    path: { receipts: [{ job_id: 'lookup', attempt_id: 'secret', via: 'private' }] },
  })
  for (const problem of [{ problem: '조회 0건' }, { unresolved: true }]) {
    const r = example()
    Object.assign(r.path.receipts[0], problem)
    const redacted = presentRun(r)
    assert.equal(redacted.outcome.state, 'incomplete')
    assert.equal(redacted.outcome.label, '미점검')
    assert.equal(redacted.outcome.pending, true)
    assert.ok(!JSON.stringify(redacted).includes('조회 0건'))
    assert.deepEqual(presentRun(redacted).outcome, redacted.outcome)
  }
  const success = example()
  assert.equal(presentRun(success).outcome.state, 'completed')
  const resolved = example()
  Object.assign(resolved.path.receipts[0], { problem: '조회 0건', resolved_by: 'other' })
  assert.equal(presentRun(resolved).outcome.state, 'recovered')
  assert.ok(!JSON.stringify(resolved).includes('조회 0건'))
})

test('the editor identifies a conflicting verdict and offers the local remedy before publication', () => {
  const { d, middle, right, finish, first } = setup()
  const custom = [{ id: 'custom', label: '검수 완료', status: 'completed' }]
  middle.route = {
    mode: 'branch',
    judge: true,
    rules: [
      {
        field: '@verdict',
        op: 'eq',
        match: 'any',
        value: 'action_required',
        caption: '조치',
        to: right.id,
      },
    ],
    otherwise: finish.id,
    otherCaption: '인계',
  }
  const checks = () =>
    pathIssues(view(d), false, custom).filter((x) => x.message.includes('사용자 정의 판정'))
  assert.deepEqual(
    checks().map((x) => x.id),
    [middle.id],
  )
  assert.match(checks()[0].message, /다음 작업/)
  middle.judgments = []
  assert.deepEqual(checks(), [])
  finish.review_source = {
    job_id: first.id,
    connection_id: 'status',
    field: 'state',
    whenMissing: 'note',
  }
  assert.deepEqual(
    checks().map((x) => x.id),
    [finish.id],
  )
  assert.match(checks()[0].message, /결과가 있을 때만 표시/)
  finish.review_source.whenMissing = 'skip'
  assert.deepEqual(checks(), [])
})
