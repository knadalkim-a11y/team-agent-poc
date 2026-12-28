import { lessonResponse } from '../src/domain/simulation/inspectionSamples.js'
import {
  evaluateCriteria,
  prepareCriterion,
  proposeCriterion,
} from '../src/domain/simulation/criteria.js'
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import {
  project,
  decide,
  multiRows,
  operandsFor,
  predicates,
  validatePolicy,
  conditionLabel,
} from '../src/domain/graph/routing.js'
import { evaluateRule } from '../src/domain/graph/operands105.js'
import { rowSelection, forLink } from '../src/domain/graph/selection.js'
import { pendingDecisions } from '../src/domain/execution/scope.js'
import { simulatePath, suggestPath } from '../src/domain/graph/sim98.js'
import { applyPreview105, handoff105 } from '../src/domain/graph/assumptions105.js'
import { formsFor, rehearse } from '../src/domain/simulation/rehearsal.js'
import { fromBody101, request101, renameParam102, valueError101 } from '../src/features/tools/http101.js'
import { reviewBrief } from '../src/features/review103/brief.js'
import { selectedFor } from '../src/domain/graph/impact.js'

const batch = [
  { code: 'A', n: 1, limit: 4 },
  { code: 'B', n: 3, limit: 8 },
  { code: 'C', n: 0, limit: 0 },
  { code: 'D', n: 12, limit: 7 },
]
const local = { kind: 'row', field: 'limit' }
const input = { kind: 'input', job_id: 'budget', input: 'start' }
const prior = { kind: 'previous', job_id: 'budget', connection_id: 'read', field: 'n' }
const all = { kind: 'all', key: 'budget' }
function source(rhs = local, intermediate = false) {
  const call = (id, fields) => ({
    id: 'read',
    operation_id: id,
    version: 1,
    outputs: fields,
    inputs: {},
    filters: [],
  })
  const op = (id, name, example, fields, result_path = '') => ({
    id,
    name,
    method: 'GET',
    version: 1,
    http101: true,
    can_use: true,
    inputs: [],
    example,
    result_path,
    fields,
  })
  const n = { path: 'n', type: 'integer', label: '미처리 건수' }
  const ops = [
    op('ref', '기준 조회', { n: 8 }, [{ ...n, label: '한도' }]),
    op(
      'batch',
      '대기내역',
      batch,
      [{ path: 'code', type: 'string', label: '접수 번호' }, n, { ...n, path: 'limit', label: '목표' }],
      '$[]',
    ),
  ]
  const steps = [
    {
      id: 'budget',
      name: '한도 확인',
      human_confirmation: false,
      inputs: [
        {
          id: 'start',
          name: '처음 선택한 기준',
          type: 'number',
          example: 8,
          required: true,
          scope: 'run',
        },
      ],
      api_connections: [call('ref', ['n'])],
      route: { mode: 'next', connection_id: 'read', next: 'source', fail: '', empty: '' },
    },
    {
      id: 'source',
      name: '내역 조회',
      human_confirmation: false,
      api_connections: [call('batch', ['code', 'n', 'limit'])],
      route: {
        mode: 'branch',
        connection_id: 'read',
        rules: [{ field: 'n', op: 'gt', match: 'any', rhs, to: 'approve' }],
        otherwise: 'joint',
        fail: '',
        empty: 'approve',
      },
    },
    {
      id: 'approve',
      name: '이상 내역 확인',
      review_source: {
        job_id: 'source',
        connection_id: 'read',
        columns: ['code', 'n'],
        whenMissing: 'note',
      },
      confirmation_items: [{ id: 'x', name: '초과 사유 검토' }],
      route: { mode: 'next', next: 'joint' },
    },
    { id: 'joint', name: '기록', route: { mode: 'end' } },
  ]
  if (intermediate) {
    steps[1].route.rules[0].to = 'arrive'
    steps.splice(2, 0, { id: 'arrive', name: '도착 확인', route: { mode: 'next', next: 'approve' } })
  }
  const stage = { id: 'group', name: '업무' }
  return project(
    { stages: [{ node: stage }], jobs: steps.map((node, i) => ({ stage, node, no: '0' + (i + 1) })) },
    ops,
  )
}
const get = (p) => p.byId.get('source').node.route
test('105 · fixed cutoffs, equal limits, negative values, zero and false have distinct meanings', () => {
  const p = source(),
    r = get(p).rules[0]
  for (const [op, indices] of [
    ['gt', [3]],
    ['lt', [0, 1]],
    ['gte', [2, 3]],
    ['lte', [0, 1, 2]],
    ['eq', [2]],
    ['neq', [0, 1, 3]],
  ]) {
    r.op = op
    const e = decide(p, 'source', 'ok', batch)
    assert.deepEqual(e.matched_rows?.indices, indices)
    assert.equal(e.to, 'approve')
  }
  assert.equal(
    evaluateRule([{ flag: false, needed: false }], {
      op: 'eq',
      field: 'flag',
      rhs: { kind: 'row', field: 'needed' },
    }).matches,
    true,
  )
  assert.equal(evaluateRule([{ x: -1 }], { op: 'lt', field: 'x', value: 0 }).matches, true)
  r.match = 'all'
  assert.equal(decide(p, 'source', 'ok', batch).id, 'other')
  assert.equal(decide(p, 'source', 'empty', []).id, 'empty')
  assert.equal(decide(p, 'source', 'fail', []).id, 'fail')
})
test('105 · source identity and compatibility survive renames and block missing or ambiguous values', () => {
  const p = source(prior),
    s = get(p)
  const rule = s.rules[0]
  assert.equal(validatePolicy(p, 'source'), '')
  assert.equal(decide(p, 'source', 'ok', batch, { rows: () => [{ n: 12 }] }).id, 'other')
  for (const rows of [[], [{ n: 3 }, { n: 19 }], [{ n: '3' }], [{ n: null }], [{}]]) {
    assert.equal(decide(p, 'source', 'ok', batch, { rows: () => rows }).kind, 'missing')
  }
  p.steps[0].calls[0].fields[0].label = '팀별 상한'
  assert.match(conditionLabel(rule, p, 'source'), /팀별 상한/)
  p.steps[0].calls[0].op.result_path = 'rows[]'
  assert.match(validatePolicy(p, 'source'), /비교 기준/)
  rule.rhs = input
  assert.equal(validatePolicy(p, 'source'), '')
  for (const value of ['', undefined, NaN, {}, true, '  ']) {
    const e = decide(p, 'source', 'ok', batch, { inputs: { start: value } })
    assert.equal(e.kind, 'missing')
    assert.equal(e.to, '')
  }
  assert.equal(decide(p, 'source', 'ok', batch, { inputs: { start: '8' } }).to, 'approve')
  p.steps[0].node.inputs[0].secret = true
  assert.match(validatePolicy(p, 'source'), /비교 기준/)
  const choices = operandsFor(
    p,
    'source',
    s,
    predicates(p, 'source').find((f) => f.key === 'n'),
  )
  assert.deepEqual(
    choices.map((x) => x.ref),
    [local],
  )
})
test('105 · missing values in any row do not silently fall back or generate a false match', () => {
  const p = source()
  for (const bad of [null, '', {}, '4', NaN, false]) {
    const e = decide(p, 'source', 'ok', [...batch, { n: 2, limit: bad }])
    assert.equal(e.kind, 'missing')
    assert.equal(e.to, '')
  }
})
test('105 · direct output transfer uses the winning row only, without modifying evidence', () => {
  const p = source(),
    rule = get(p).rules[0]
  rule.onlyMatches = true
  const rows = { id: 'read', items: batch.map((row) => ({ row })), received: 8 }
  const edge = decide(p, 'source', 'ok', batch)
  const limited = rowSelection(rows, rule, edge.matched_rows)
  assert.equal(limited.items.length, 1)
  assert.equal(limited.items[0].row.code, 'D')
  assert.equal(limited.scope.total, 8)
  assert.equal(rows.items.length, 4)
  const run = {
    jobs: { source: { current_attempt: 'a' } },
    attempts: [{ id: 'a', result: { connections: [rows] } }],
    path: {
      receipts: [
        { job_id: 'source', to: 'approve', via: 'match', rule: 1, matched_rows: edge.matched_rows },
      ],
    },
    definition: { nodes: { source: p.steps[1].node } },
  }
  const ref = { job_id: 'source', connection_id: 'read' }
  assert.equal(selectedFor(run, 'approve', ref).items.length, 1)
  assert.equal(selectedFor(run, 'joint', ref).items.length, 4)
  assert.equal(forLink(rows, p.steps[1].node, 'approve', ref).count, 1)
  assert.equal(JSON.stringify(edge.matched_rows).includes('D'), false)
})
test('105 · a nested POST request becomes editable, preserves numbers and booleans and refuses unsupported shapes', () => {
  const start = {
    method: 'POST',
    url: 'http://demo.example.test/query',
    origin101: 'http://demo.example.test',
    inputs: [],
    values: {},
  }
  const body = { limit: 0, filter: { code: 'AA', nested: { ready: false, x: 3.5 } } }
  const form = fromBody101(start, JSON.stringify(body))
  assert.deepEqual(request101(form, form.values).body, body)
  const swapped = renameParam102(
    form,
    form.inputs.findIndex((f) => f.name === 'filter.code'),
    'filter.code2',
  )
  assert.equal(request101(swapped, swapped.values).body.filter.code2, 'AA')
  for (const raw of [
    '{"rows":[1]}',
    '{"filter":{"apiKey":"value"}}',
    '{"filter":{}}',
    '{"v":null}',
    '{"a.b":1}',
  ])
    assert.throws(() => fromBody101(start, raw))
})

function throughPreview(p, values = {}, approvals = {}) {
  const preview = simulatePath(p, values)
  assert.equal(preview.block, '', preview.reason)
  const data = handoff105(preview)
  const forms = applyPreview105(p, formsFor(p, all), data)
  const trial = rehearse(p, all, forms, approvals)
  assert.equal(trial.issue, '')
  return { preview, forms, trial, data }
}

test('105 · preview and trial preserve a single match, decisions stay manual, and the common step runs once', () => {
  const p = source()
  const { trial, forms, preview } = throughPreview(p)
  assert.equal(trial.waiting, 'approve')
  assert.deepEqual(preview.order, ['budget', 'source', 'approve', 'joint'])
  assert.deepEqual(
    trial.steps.map((s) => s.key),
    preview.order.slice(0, 3),
  )
  let evidence = reviewBrief(p, 'approve', { trace: trial }).info
  assert.deepEqual(
    evidence.rows.map((r) => r.code),
    ['D'],
  )
  assert.equal(evidence.allRows.length, 4)
  const next = rehearse(p, all, forms, { approve: true, joint: true })
  assert.deepEqual(
    next.steps.map((s) => s.key),
    preview.order,
  )
  const skip = throughPreview(p, { source: { rows105: { 3: { n: 0 } } } })
  assert.equal(skip.trial.waiting, 'joint')
  assert.equal(skip.forms.source.calls.read.rows[3].n, 0)
  assert.deepEqual(
    skip.trial.steps.map((s) => s.key),
    skip.preview.order,
  )
})
test('105 · true zero, filter to zero and call failure keep different evidence', () => {
  const p = source()
  const empty = throughPreview(p, { source: { outcome: 'empty' } })
  const failed = throughPreview(p, { source: { outcome: 'fail' } })
  assert.equal(empty.trial.waiting, 'approve')
  assert.equal(empty.trial.steps[2].proofRequired, true)
  assert.equal(empty.trial.steps[1].calls[0].evidence.received, 0)
  assert.equal(failed.trial.steps.at(-1).state, 'fail')
  assert.equal(failed.trial.steps.at(-1).calls[0].evidence.received, 0)
  p.steps[1].calls[0].l.filters.push({ field: 'n', op: 'gt', value: 13 })
  const filtered = throughPreview(p)
  assert.equal(filtered.trial.steps.at(-1).proofRequired, true)
  assert.equal(filtered.trial.steps[1].calls[0].evidence.received, 4)
  assert.match(reviewBrief(p, 'approve', { trace: filtered.trial }).info.reason, /조회 4건 · 선별 후 0건/)
})
test('105 · start input and earlier result are independent, including zero', () => {
  for (const [ref, form] of [
    [prior, 'fields'],
    [input, 'inputs'],
  ]) {
    const p = source(ref)
    const named = form === 'fields' ? 'n' : 'start'
    for (const n of [0, 10, 13]) {
      const { trial, preview } = throughPreview(p, { budget: { [form]: { [named]: n } } })
      assert.equal(trial.waiting, n === 13 ? 'joint' : 'approve')
      assert.deepEqual(
        trial.steps.map((s) => s.key),
        preview.order.slice(0, 3),
      )
      if (n !== 13) assert.deepEqual(trial.steps[1].edge.matched_rows.indices, n === 0 ? [0, 1, 3] : [3])
    }
  }
})
test('105 · a match after row 20 is neither truncated nor mislabelled', () => {
  for (const size of [21, 37, 500]) {
    const p = source()
    p.steps[1].calls[0].op.example = Array.from({ length: size }, (_, i) => ({
      n: i,
      limit: size - 2,
      code: 'R' + (i + 1),
    }))
    const base = rehearse(p, all, formsFor(p, all))
    assert.equal(base.waiting, 'approve')
    const { trial } = throughPreview(p)
    const proof = reviewBrief(p, 'approve', { trace: trial }).info
    assert.equal(proof.allRows.length, size)
    assert.deepEqual(
      proof.rows.map((r) => r.code),
      ['R' + size],
    )
    assert.deepEqual(proof.indices, [size - 1])
  }
})
import { previewConflict105 } from '../src/domain/graph/assumptions105.js'
import { plan, signature } from '../src/domain/graph/connectionPlan.js'
import { makeKey } from '../src/domain/connections/plan.js'

test('105 · a missing value on a literal rule is not an unmatched value', () => {
  const p = source()
  const s = get(p)
  s.rules[0] = { field: 'code', match: 'any', op: 'eq', value: 'D', to: 'approve' }
  for (const bad of [null, undefined, false, ' ', {}, 3]) {
    const e = decide(p, 'source', 'ok', [batch[3], { code: bad }])
    assert.equal(e.kind, 'missing')
    assert.match(e.problem, /2번째 행의 접수 번호/)
  }
  p.steps[1].calls[0].op.example = [...batch, { n: 3, limit: 2 }]
  const t = simulatePath(p)
  assert.equal(t.block, 'source')
  assert.match(t.reason, /5번째 행/)
  assert.equal(simulatePath(p, { source: { rows105: { 4: { code: 'E' } } } }).block, '')
})
test('105 · no warning for pending decisions, explicit warning for a changed route or changed rows', () => {
  const p = source()
  const { trial, data } = throughPreview(p)
  assert.equal(previewConflict105(p, trial, data), null)
  const changed = throughPreview(p, { source: { fields: { n: 29 } } }).trial
  assert.match(previewConflict105(p, changed, data).message, /행이/)
  const skipped = throughPreview(p, { source: { rows105: { 3: { n: 0 } } } }).trial
  assert.match(previewConflict105(p, skipped, data).message, /경로가/)
  assert.ok(!JSON.stringify(data).includes('approval'))
})
test('105 · passing matching rows uses a valid stable input ID even with a different HTTP key', () => {
  const p = source(input)
  const base = p.steps[0].calls[0]
  base.op.inputs = [{ name: 'threshold', type: 'integer', in: 'query', required: true }]
  base.l.inputs.threshold = { input: 'start' }
  get(p).rules[0].onlyMatches = true
  const trial = { threshold: '5' }
  const rec = (call, rows, t = {}) => ({
    items: rows.map((row) => ({ row })),
    stamp: 'local',
    requests: [],
    trial: t,
    signature: signature(call.l, () => null, t),
  })
  const first = rec(base, [{ n: 7 }], trial)
  const second = rec(p.steps[1].calls[0], batch)
  const records = new Map([
    [makeKey('budget', 'read'), first],
    [makeKey('source', 'read'), second],
  ])
  const ref = { job_id: 'source', connection_id: 'read', field: 'code' }
  assert.deepEqual(
    plan(p.steps, p.ops, records)
      .lookup(ref, 'approve')
      .items.map((it) => it.row.code),
    ['D'],
  )
  first.signature = 'stale'
  assert.equal(plan(p.steps, p.ops, records).lookup(ref, 'approve'), null)
})

test('105 · a check for a different previous field invalidates the saved human expectation', () => {
  function graph(field) {
    const p = source()
    p.byId.get('approve').node.confirmation_items[0].basis = [
      { job_id: 'source', connection_id: 'read', field },
    ]
    return p
  }
  const p = graph('n')
  const { forms, trial } = throughPreview(p)
  const spec = prepareCriterion(proposeCriterion(p, all, forms, {}, trial), '초안', p)
  assert.equal(evaluateCriteria(p, spec).verdict, 'match')
  assert.equal(evaluateCriteria(graph('code'), spec).details.human.verdict, 'miss')
})

test('105 · an exercise uses the current renamed input for each request and never a prior status', () => {
  const op = { lesson101: 'status', inputs: [{ name: 'device', lessonKey102: 'eqId' }, { name: 'line' }] }
  assert.equal(lessonResponse(op, { device: 'EQ-0007' }).state, '이상')
  assert.equal(lessonResponse(op, { device: 'EQ-0001' }).state, '정상')
  assert.deepEqual(lessonResponse(op, { device: 'EQ-0001', line: 'A' }), [])
  assert.deepEqual(lessonResponse(op, { device: 'EQ-0000' }), [])
})

test('105 · a nested record is a usable prior value but a list is not, even with one row', () => {
  const p = source(prior)
  const op = p.steps[0].calls[0].op
  op.result_path = 'data.limit'
  op.example = { data: { limit: { n: 8 } } }
  assert.equal(multiRows(p, 'budget'), false)
  assert.equal(validatePolicy(p, 'source'), '')
  const trial = rehearse(p, all, formsFor(p, all))
  assert.equal(trial.issue, '')
  assert.equal(trial.waiting, 'approve')
  op.example.data.limit = [{ n: 8 }]
  assert.equal(multiRows(p, 'budget'), true)
  assert.match(validatePolicy(p, 'source'), /비교 기준/)
  op.result_path = ''
  op.example = [{ n: 8 }]
  assert.match(validatePolicy(p, 'source'), /비교 기준/)
})

test('105 · a trial requires a note only for missing data on the rows shown for review', () => {
  for (const intermediate of [false, true]) {
    const p = source(local, intermediate)
    for (const missing of [0, 3]) {
      const forms = formsFor(p, all)
      const answer = forms.source.calls.read
      answer.rows = batch.map((row, i) => (i === missing ? { ...row, code: '' } : row))
      const trial = rehearse(p, all, forms, { arrive: true })
      assert.equal(trial.issue, '')
      assert.equal(trial.waiting, 'approve')
      assert.deepEqual(trial.steps[1].edge.matched_rows.indices, [3])
      assert.equal(trial.steps.at(-1).proofRequired, missing === 3)
      assert.equal(trial.steps.at(-1).missingHandover, missing === 3)
    }
  }
})

test('105 · structured document fields preserve JSON types and reject incomplete or sensitive input', () => {
  const filter = { type: 'object', name: 'filter', in: 'body', required: true }
  const ids = { type: 'array', name: 'ids', in: 'query', required: true }
  const op = { url: '/lookup', method: 'POST', inputs: [filter, ids] }
  for (const v of ['{', '[]', '{"password":"x"}', '{"constructor":true}', '[1,2]', 'null']) {
    assert.ok(valueError101(filter, v))
    assert.deepEqual(request101(op, { filter: v }).args, {})
  }
  const record = { pending: false, min: 0, depth: { ids: [1, 2] } }
  for (const val of [record, JSON.stringify(record)]) {
    assert.equal(valueError101(filter, val), '')
    const built = request101(op, { filter: val, ids: '[1,2]' })
    assert.deepEqual(built.body, { filter: record })
    assert.deepEqual(built.args, { filter: record, ids: [1, 2] })
    assert.equal(built.url, '/lookup?ids=1&ids=2')
  }
  const list = { ...ids, in: 'body', whole_body: true }
  for (const values of [[], [record]]) {
    assert.equal(valueError101(list, values), '')
    assert.deepEqual(request101({ ...op, inputs: [list] }, { ids: values }).body, values)
  }
})

test('105 · a live confirmation after a handoff follows the source attempt and its connection', () => {
  const p = source(local, true)
  const node = p.byId.get('approve').node
  const items = batch.map((r, i) => ({ row: { ...r, code: i === 0 ? null : r.code } }))
  const match = { connection_id: 'read', total: items.length, indices: [3] }
  const receipt = { job_id: 'source', attempt_id: 'chosen', to: 'arrive', matched_rows: match }
  const run = {
    definition: { nodes: Object.fromEntries(p.steps.map((s) => [s.key, s.node])) },
    path: {
      current: 'approve',
      receipts: [
        { ...receipt, attempt_id: 'old', matched_rows: { ...match, indices: [0] } },
        receipt,
        { job_id: 'arrive', attempt_id: 'checked', to: 'approve' },
      ],
    },
    jobs: {
      source: { current_attempt: 'chosen', status: 'completed' },
      approve: { status: 'waiting_confirmation' },
    },
    attempts: [
      {
        id: 'chosen',
        job_id: 'source',
        result: { connections: [{ id: 'read', status: 'succeeded', items }] },
      },
    ],
  }
  assert.equal(pendingDecisions(run).needsNote, false)
  const values = () => reviewBrief(p, node.id, { run }).info
  assert.equal(values().mustExplain, false)
  assert.deepEqual(
    values().rows.map((row) => row.code),
    ['D'],
  )
  match.indices = [0, 3]
  assert.equal(pendingDecisions(run).needsNote, true)
  assert.equal(values().mustExplain, true)
  match.indices = [3]
  match.connection_id = 'other'
  assert.equal(pendingDecisions(run).needsNote, true)
  match.connection_id = 'read'
  receipt.attempt_id = 'old'
  assert.equal(pendingDecisions(run).needsNote, true)
})

test('105 · the path handoff preserves nullable evidence without weakening comparison validation', () => {
  const p = source()
  const c = p.byId.get('source').calls[0]
  const code = c.fields.find((f) => f.key === 'code')
  code.nullable = true
  c.op.example = batch.map((row, i) => (i === 3 ? { ...row, code: null } : row))
  const { trial, forms } = throughPreview(p)
  assert.equal(trial.waiting, 'approve')
  assert.equal(trial.steps.at(-1).proofRequired, true)
  assert.equal(trial.steps[1].calls[0].rows[3].code, null)
  code.nullable = false
  assert.match(rehearse(p, all, forms).issue, /가정값/)
  const condition = c.fields.find((f) => f.key === 'n')
  condition.nullable = true
  code.nullable = true
  forms.source.calls.read.rows[3].n = null
  assert.match(rehearse(p, all, forms).issue, /미처리 건수/)
})

test('105 · suggestions replay the actual path using the earlier API response or start value', () => {
  for (const rhs of [prior, input]) {
    const p = source(rhs)
    const s = get(p)
    s.empty = ''
    assert.ok(simulatePath(p).order.includes('approve'))
    for (const target of ['approve', 'joint']) {
      const path = suggestPath(p, target)
      assert.ok(path, target)
      const preview = simulatePath(p, path)
      assert.ok(preview.order.includes(target))
      assert.equal(preview.block, '')
    }
    assert.equal(suggestPath(p, 'not-a-job'), null)
    // The limit can be well outside the generic sample choices.
    p.steps[0].calls[0].op.example = { n: 8200 }
    p.steps[0].node.inputs[0].example = 8200
    const proposal = suggestPath(p, 'approve')
    assert.ok(proposal)
    const trace = simulatePath(p, proposal)
    assert.ok(trace.order.includes('approve'))
    assert.equal(trace.jobs.source.whole[0].n, 8201)
  }
})
