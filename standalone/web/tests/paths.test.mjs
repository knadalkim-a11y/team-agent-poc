import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, outline, appendNode } from '../src/domain/graph/actions.js'
import {
  project,
  previewPath,
  pathTo,
  decide,
  stepsOut,
  compare,
  graphReachable,
  transfer,
  validatePolicy,
  writePolicy,
  targets,
  canRoute,
  canExecuteInline,
} from '../src/domain/graph/routing.js'
import {
  evaluateCriteria,
  prepareCriterion,
  proposeCriterion,
  seedTrial,
} from '../src/domain/simulation/criteria.js'
import { formsFor, rehearse, recap, updateTrialForms } from '../src/domain/simulation/rehearsal.js'
import { boundary } from '../src/domain/graph/requestPlan.js'
import { freshLink } from '../src/domain/graph/connectionPlan.js'
import { sourcesFor, withLinks, validateLink, valueText } from '../src/domain/connections/plan.js'
import { updateConnections } from '../src/domain/graph/editConnections.js'
import { sheetPlan, localTable, exportSheets } from '../src/shared/sheet.js'
import {
  parseCSV,
  openOriginals,
  openTable,
  workbook,
  encodeFile,
  decodeFile,
  fileLimits,
  fileReceiver,
} from '../src/shared/files.js'
import { register99 } from '../src/shared/fileExchange99.js'

const op = (id, inputs, fields) => ({
  id,
  version: 1,
  name: id,
  method: 'GET',
  inputs: inputs.map(([name, type = 'string']) => ({ name, label: name, type, required: true })),
  fields: fields.map(([path, type = 'string']) => ({ path, type, label: path })),
})
const state = op('상태', [['eqId']], [['state'], ['eqId'], ['level', 'number'], ['active', 'boolean']])
const alarm = op('알람', [['eqId']], [['code']])
const guide = op('조치', [['code']], [['team']])
const catalog = [state, alarm, guide]
const rule = (field, op, value, to, match = 'any') => ({ field, op, value, to, match })
const link = (api, id, inputs) => ({
  id,
  operation_id: api.id,
  version: 1,
  inputs,
  outputs: api.fields.map((f) => f.path),
})
const from = (job, connection_id, field, mode = 'one') => ({
  result: { job_id: job.id, connection_id, field, mode },
})
function setup() {
  const d = blank('EMS')
  d.job_order = 'sequential'
  d.name = '설비 점검'
  const root = outline(d).root
  const stage = appendNode(d, root.id)
  appendNode(d, stage)
  appendNode(d, stage)
  const [a, b, c, h] = outline(d).jobs.map((j) => j.node)
  function attach(n, l) {
    updateConnections(n, withLinks(n, [l]), catalog)
    n.human_confirmation = false
  }
  attach(a, link(state, 'first', { eqId: { constant: 'EQ-0007' } }))
  attach(b, link(alarm, 'second', { eqId: from(a, 'first', 'eqId') }))
  attach(c, link(guide, 'third', { code: from(b, 'second', 'code') }))
  a.route = {
    mode: 'branch',
    connection_id: 'first',
    empty: h.id,
    fail: h.id,
    otherwise: '',
    rules: [rule('state', 'eq', '이상', b.id)],
  }
  b.route = { mode: 'next', connection_id: 'second', empty: '', fail: '', next: c.id }
  c.route = { mode: 'end' }
  return { d, a, b, c, h, p: project(outline(d), catalog), all: { kind: 'all', key: a.id } }
}

test('An ordered result path carries only bound fields through the pinned operations', () => {
  const { a, b, c, p, all } = setup()
  const forms = formsFor(p, all)
  forms[a.id].calls.first.rows[0].eqId = 'EQ-1111'
  forms[b.id].calls.second.rows[0].code = 'ALM100'
  const x = rehearse(p, all, forms)
  assert.equal(x.issue, '')
  assert.deepEqual(
    x.steps.map((i) => i.key),
    [a.id, b.id, c.id],
  )
  assert.equal(x.calls, 3)
  assert.deepEqual(x.steps[1].calls[0].inputs, [{ eqId: 'EQ-1111' }])
  assert.deepEqual(x.steps[2].calls[0].inputs, [{ code: 'ALM100' }])
  assert.deepEqual(
    x.steps.map((i) => i.fields),
    [['eqId'], ['code'], []],
  )
  const summary = recap(p, boundary(p, all), x)
  assert.equal(summary.transferred, 2)
  assert.doesNotMatch(JSON.stringify(summary), /ALM100|EQ-1111|EQ-0007/)
})
test('Normal, zero, empty and failed do not collapse into one case', () => {
  const { a, h, b, p, all } = setup()
  assert.equal(decide(p, a.id, 'ok', [{ state: '정상' }]).to, '')
  for (const state of ['empty', 'fail']) {
    const forms = formsFor(p, all)
    forms[a.id].calls.first.state = state
    const x = rehearse(p, all, forms)
    assert.equal(x.waiting, h.id)
    assert.deepEqual(x.steps[0].fields, [])
    assert.equal(x.steps[0].edge.id, state)
    const ready = rehearse(p, all, forms, { [h.id]: true })
    assert.equal(ready.calls, 1)
    assert.equal(ready.waiting, '')
  }
  a.route.rules = [rule('level', 'eq', 0, b.id), rule('level', 'lte', 3, h.id)]
  assert.equal(decide(p, a.id, 'ok', [{ level: 0 }]).to, b.id)
  assert.equal(decide(p, a.id, 'ok', [{ level: 3 }]).to, h.id)
  assert.equal(compare(null, rule('level', 'neq', 1, '')), false)
  assert.equal(compare(false, rule('active', 'eq', false, '')), true)
  assert.equal(compare('   ', rule('code', 'notContains', 'ALM', '')), false)
})
test('Row predicates, call selection and count are independent, validation fails closed', () => {
  const { a, h, b, p } = setup()
  a.route.rules = [rule('level', 'gt', 3, b.id, 'all'), rule('', 'gte', 2, h.id)]
  const rows = [{ level: 10 }, { level: 0 }]
  assert.equal(decide(p, a.id, 'ok', rows).to, h.id)
  a.route.rules[0].match = 'any'
  assert.equal(decide(p, a.id, 'ok', rows).to, b.id)
  for (const patch of [
    { op: 'contains' },
    { to: a.id },
    { value: NaN },
    { field: 'removed' },
    { field: '', value: 0.3 },
  ]) {
    a.route.rules = [{ ...rule('level', 'eq', 1, b.id), ...patch }]
    assert.ok(validatePolicy(p, a.id))
  }
  const r = rule('state', 'eq', 'A', b.id)
  a.route.rules = [r, { ...r, value: ' A ', to: h.id }]
  assert.match(validatePolicy(p, a.id), /같은 조건/)
})
test('Trial boundary stands in for upstream values and counts no transfers outside the job', () => {
  const { d, a, b, c, p } = setup()
  const before = structuredClone(d)
  for (const [kind, key, n, outside] of [
    ['job', a.id, 1, b.id],
    ['job', b.id, 1, c.id],
    ['stage', a.id, 1, b.id],
    ['stage', b.id, 2, ''],
  ]) {
    const pick = { kind, key }
    const forms = formsFor(p, pick)
    if (key === b.id) forms[key].values[Object.keys(forms[key].values)[0]] = 'EQ-102'
    const trace = rehearse(p, pick, forms)
    assert.equal(trace.issue, '')
    assert.equal(trace.calls, n)
    assert.equal(trace.outside, outside)
    assert.equal(recap(p, boundary(p, pick), trace).transferred, n - 1)
  }
  assert.deepEqual(d, before)
})
test('Keep a result in its job without erasing the successful control path', () => {
  const { d, a, b, p, all } = setup()
  writePolicy(d, p, a.id, { local: true })
  const next = project(outline(d), catalog)
  assert.deepEqual(transfer(next, a.id, b.id), [])
  assert.equal(decide(next, a.id, 'ok', [{ state: '이상' }]).to, b.id)
  assert.ok(b.api_connections[0].inputs.eqId.input)
  assert.equal(sourcesFor([{ node: a }], b, 0, catalog).length, 0)
  const forms = formsFor(next, all)
  forms[b.id].values[b.inputs[0].id] = 'EQ-2'
  assert.equal(rehearse(next, all, forms).steps[1].calls[0].inputs[0].eqId, 'EQ-2')
  writePolicy(d, next, a.id, { mode: 'end' })
  const stopped = project(outline(d), catalog)
  assert.deepEqual(stepsOut(stopped, a.id), [])
  assert.deepEqual([...graphReachable(stopped)], [a.id])
  assert.equal(rehearse(stopped, all, formsFor(stopped, all)).calls, 1)
})
test('One task can use several APIs. Select the deciding response, not the last one', () => {
  const { d, a, b, all } = setup()
  const extra = link(alarm, 'extra', { eqId: from(a, 'first', 'eqId') })
  a.api_connections.push(extra)
  const p = project(outline(d), catalog)
  assert.equal(p.steps[0].outgoing.length, 1)
  const forms = formsFor(p, all)
  forms[a.id].calls.extra.state = 'empty'
  const x = rehearse(p, all, forms)
  assert.equal(x.calls, 4)
  assert.equal(x.steps[0].edge.to, b.id)
  assert.deepEqual(x.steps[0].calls[1].rows, [])
})
test('Scenario previews use editable counts, honor empty priority and validate long comparisons', () => {
  const { a, b, h, p, all } = setup()
  a.route.rules = [rule('', 'gte', 3, b.id), rule('', 'eq', 1, h.id)]
  for (const [scenario, n] of [
    ['match0', 3],
    ['match1', 1],
    ['other', 2],
  ]) {
    const pick = { ...all, scenario },
      forms = formsFor(p, pick)
    assert.equal(forms[a.id].calls.first.rows.length, n)
    assert.equal(rehearse(p, pick, forms).steps[0].edge.id, scenario)
  }
  assert.equal(decide(p, a.id, 'empty', []).id, 'empty')
  a.route.rules = [rule('state', 'eq', 'x'.repeat(241), b.id)]
  assert.match(validatePolicy(p, a.id), /비교값/)
})

test('An external many-row source becomes one paired table in a scoped run', () => {
  const { d, a, b, c } = setup()
  const op2 = op('알람', [['eqId'], ['level', 'number']], [['code']])
  Object.assign(b.api_connections[0], {
    inputs: { eqId: from(a, 'first', 'eqId', 'each'), level: from(a, 'first', 'level', 'each') },
    per: 'unique',
  })
  const p = project(outline(d), [state, op2, guide])
  const pick = { kind: 'job', key: b.id }
  const forms = formsFor(p, pick)
  const v = forms[b.id].values
  assert.equal(Object.keys(v).length, 1)
  v[Object.keys(v)[0]] = [0, 0, 2].map((level, i) => ({ line: 2 + i, values: { eqId: 'EQ-7', level } }))
  const x = rehearse(p, pick, forms)
  assert.equal(x.issue, '')
  assert.equal(x.outside, c.id)
  assert.deepEqual(x.steps[0].calls[0].inputs, [
    { eqId: 'EQ-7', level: 0 },
    { eqId: 'EQ-7', level: 2 },
  ])
})
test('Sequential drafts can stay editable while using the original decision controls', () => {
  const d = blank('EMS')
  d.job_order = 'sequential'
  const { jobs } = outline(d)
  const job = jobs[0].node
  assert.ok(canExecuteInline(d, jobs))
  const custom = [{ id: 'yes', label: '검수 완료', status: 'completed' }]
  d.judgments = custom
  assert.ok(canRoute(d, jobs))
  assert.equal(canExecuteInline(d, jobs), false)
  job.judgments = []
  assert.ok(canExecuteInline(d, jobs))
  delete d.judgments
  job.judgments = custom
  assert.equal(canExecuteInline(d, jobs), false)
  delete job.judgments
  assert.equal(canExecuteInline({ ...d, mode: 'scheduled' }, jobs), false)
  for (const patch of [
    { schedule: { id: 'a' } },
    { trigger: 'arrival' },
    { completion: { kind: 'delivery' } },
    { result_block: 'change_request' },
  ]) {
    assert.equal(canExecuteInline(d, [{ node: { ...job, ...patch } }]), false)
  }
})
test('Long procedures use display order and stable IDs for both stage and job selection', () => {
  const d = blank('EMS')
  d.job_order = 'sequential'
  for (let i = 0; i < 55; i++) appendNode(d, outline(d).root.id)
  const flow = outline(d)
  const p = project(flow, [])
  assert.ok(canRoute(d, flow.jobs))
  assert.equal(p.stages.length, 56)
  assert.equal(graphReachable(p).size, 56)
  assert.equal(targets(p, p.steps[53].key).length, 3)
  const pick = { kind: 'stage', key: p.steps[30].key }
  assert.equal(rehearse(p, pick, formsFor(p, pick)).waiting, pick.key)
  assert.equal(canRoute({ ...d, job_order: 'parallel' }, flow.jobs), false)
})

const dataSheet = {
  rows: [
    ['2026년 점검'],
    ['공장', '설비 ID', '공정', '횟수'],
    ['A', '0002', '정비', '0'],
    ['B', '0021', '가동', '1'],
    ['C', '0002', '정비', '0'],
    ['D', '', '정비', '3'],
    ['E', '', '정비', '2'],
  ],
}
const columns = [
  { key: 'id', label: '설비 ID', type: 'string' },
  { key: 'count', label: '횟수', type: 'integer' },
]
const choices = { header: 2, filter: '2', equals: '정비', held: [6], edits: { 7: { id: '0007' } } }
test('Only reviewed typed cells and row numbers become input, not headers, held or filtered rows', () => {
  const before = structuredClone(dataSheet)
  const r = sheetPlan(dataSheet, columns, choices)
  assert.equal(r.issue, '')
  assert.equal(r.unique, 2)
  assert.deepEqual(r.usable, [
    { line: 3, values: { id: '0002', count: 0 } },
    { line: 5, values: { id: '0002', count: 0 } },
    { line: 7, values: { id: '0007', count: 2 } },
  ])
  assert.deepEqual(dataSheet, before)
  assert.deepEqual(
    localTable(r.rows).map((r) => r.status),
    ['조회', '조건 제외', '조회', '보류', '수정 후 조회'],
  )
  assert.doesNotMatch(JSON.stringify(localTable(r.rows)), /정비|가동|공장/)
  assert.match(sheetPlan(dataSheet, columns, { ...choices, held: [] }).issue, /고치거나/)
  assert.match(sheetPlan(dataSheet, columns, { ...choices, filter: '3', equals: '-1' }).issue, /선택/)
  assert.match(
    sheetPlan(
      {
        rows: [
          ['설비 ID', '설비 ID'],
          ['A', 'B'],
        ],
      },
      columns.slice(0, 1),
    ).issue,
    /열/,
  )
})
test('Table rehearsal and export retain paired evidence, after filtering and corrections', async () => {
  const { d, a } = setup()
  const api = op('echo', [['eqId'], ['score', 'integer']], [['state']])
  const port = (field) => ({ table: { input: 'table', field, mode: 'each' } })
  const binding = link(api, 'tableRead', { eqId: port('id'), score: port('count') })
  binding.per = 'unique'
  a.api_connections = [binding]
  a.inputs = [{ id: 'table', name: '점검표', required: true, type: 'list', columns }]
  a.route = { mode: 'end' }
  const plan = sheetPlan(dataSheet, columns, choices)
  const p = project(outline(d), [api, ...catalog])
  const pick = { kind: 'job', key: a.id }
  const forms = formsFor(p, pick)
  forms[a.id].values.table = plan.usable
  const x = rehearse(p, pick, forms)
  assert.equal(x.issue, '')
  assert.equal(x.calls, 2)
  const group = x.steps[0].calls[0].evidence
  assert.deepEqual(group.requests[0].source_rows.eqId, ['line:3', 'line:5'])
  assert.deepEqual(group.requests[1].source_rows.score, ['line:7'])
  const exported = exportSheets([group], a, forms[a.id].values, { table: localTable(plan.rows) })
  assert.equal(exported.length, 2)
  assert.equal(exported[1].rows[1].at(-1), exported[1].rows[3].at(-1))
  assert.equal(exported[1].rows[4][1], '보류')
  assert.equal(exported[1].rows[5][1], '수정 후 조회')
  const changed = structuredClone(plan.usable)
  changed[0].values.id = '0006'
  assert.equal(
    exportSheets([group], a, { table: changed }, { table: localTable(plan.rows) })[1].rows.length,
    4,
  )
  const file = workbook(exported)
  assert.equal(new Uint8Array(await file.arrayBuffer())[0], 80)
  const many = Array.from({ length: 101 }, (_, i) => ({
    line: i + 1,
    values: { id: 'E-' + i, count: 0 },
  }))
  forms[a.id].values.table = many
  assert.match(rehearse(p, pick, forms).issue, /100회/)
})
test('Blanked formulas remain reviewable and Excel TRUE and FALSE retain their types', () => {
  const sheet = { rows: [['동작'], ['TRUE'], ['FALSE'], ['']], formulas: ['A4'] }
  const cols = [{ key: 'active', type: 'boolean', label: '동작' }]
  assert.equal(sheetPlan(sheet, cols).missing, 1)
  const result = sheetPlan(sheet, cols, { held: [4] })
  assert.equal(result.issue, '')
  assert.deepEqual(
    result.usable.map((r) => r.values.active),
    [true, false],
  )
})
test('Batch sends a single array and never guesses row alignment from response order', () => {
  const { a, d } = setup()
  const op1 = op('그룹', [['ids', 'array']], [['state']])
  a.api_connections = [
    link(op1, 'list', { ids: { table: { input: 'table', field: 'id', mode: 'batch' } } }),
  ]
  a.inputs = [{ id: 'table', type: 'list', columns: columns.slice(0, 1), required: true }]
  a.route = { mode: 'end' }
  const p = project(outline(d), [op1, ...catalog])
  const pick = { kind: 'job', key: a.id },
    forms = formsFor(p, pick)
  forms[a.id].values.table = Array.from({ length: 130 }, (_, i) => ({
    line: i + 1,
    values: { id: 'E-' + i },
  }))
  const trace = rehearse(p, pick, forms)
  assert.equal(trace.calls, 1)
  const call = trace.steps[0].calls[0]
  assert.equal(call.inputs[0].ids.length, 130)
  const sheets = exportSheets([call.evidence], a, forms[a.id].values)
  assert.match(sheets[1].rows[1].at(-1), /목록으로/)
})
test('CSV parsing, original previews and data-only XLSX work offline', async () => {
  assert.deepEqual(parseCSV('a,b\r\n"0001","a\nb""c"'), [
    ['a', 'b'],
    ['0001', 'a\nb"c'],
  ])
  assert.throws(() => parseCSV('one,two\n"bad'), /따옴표/)
  assert.throws(() => parseCSV('a\n' + '1\n'.repeat(501)), /500/)
  await assert.rejects(openTable(new File(['a'], 'a.exe')), /csv/)
  const report = new File(['ALM101 E001'], 'test.log')
  const info = await openOriginals([report])
  assert.equal(info[0].name, 'test.log')
  assert.equal(info[0].excerpt, 'ALM101 E001')
  await assert.rejects(openOriginals([report, report]), /이름/)
  const file = await workbook([{ name: '테스트', rows: [['값'], ['=1+1'], ['0012']] }]).text()
  assert.doesNotMatch(file, /<f>|externalLink|vbaProject/)
  assert.match(file, /inlineStr/)
  assert.match(file, /0012/)
})
test('Analysis requires a file port, with no file bytes retained by the draft or rehearsal receipts', () => {
  const api = { ...op('로그', [['files', 'array']], [['state']]), method: 'POST' }
  api.inputs[0].in = 'file'
  const l = freshLink(api, [])
  const node = outline(blank('EMS')).jobs[0].node
  updateConnections(node, withLinks(node, [l]), [api])
  assert.equal(node.inputs[0].purpose, 'analysis')
  assert.ok(!validateLink(l, api, []))
  l.inputs.files = { constant: ['secret.log'] }
  assert.ok(validateLink(l, api, []))
  assert.equal(valueText([{ id: 'abc', sha256: 'abc', size: 4, name: '파일.log' }]), '파일.log')
})

function savedCase(p, pick, forms = formsFor(p, pick), approved = {}) {
  const result = rehearse(p, pick, forms, approved)
  assert.equal(result.issue, '')
  const saved = prepareCriterion(proposeCriterion(p, pick, forms, approved, result), '초안', p)
  const restored = JSON.parse(JSON.stringify(saved))
  assert.equal(saved.atSave, 'match')
  assert.equal(evaluateCriteria(p, restored).verdict, 'match')
  return restored
}

test('Verification rejects a different source with the same value without borrowing its old response', () => {
  const { a, b, d, p, all } = setup()
  const forms = formsFor(p, all)
  forms[a.id].calls.first.rows[0].eqId = 'EQ-0007'
  const spec = savedCase(p, all, forms)
  b.api_connections[0].inputs.eqId = { constant: 'EQ-0007' }
  const next = project(outline(d), catalog)
  const changed = evaluateCriteria(next, spec)
  assert.equal(changed.verdict, 'miss')
  assert.equal(changed.details.data.at, b.id)
  assert.equal(changed.details.path.verdict, 'unknown')
  assert.equal(changed.trace.steps.at(-1).calls.length, 0)
  assert.match(changed.reason, /출처|연결/)
  assert.equal(
    evaluateCriteria(next, { ...spec, groups: { ...spec.groups, data: false } }).verdict,
    'unknown',
  )
})
test('Selection uses the matching row and detects a different original row even with identical IDs', () => {
  const { a, b, d, all } = setup()
  b.api_connections[0].inputs.eqId = from(a, 'first', 'eqId', 'each')
  b.api_connections[0].per = 'unique'
  b.route = { mode: 'end' }
  a.route.rules[0].onlyMatches = true
  const p = project(outline(d), catalog)
  const forms = formsFor(p, all)
  forms[a.id].calls.first.rows = ['정상', '이상', '이상'].map((state, i) => ({
    state,
    eqId: 'EQ-7',
    active: false,
    level: i,
  }))
  const spec = savedCase(p, all, forms)
  assert.match(spec.name, /이상 시/)
  const sent = spec.data.find((x) => x.job === b.id)
  assert.deepEqual(sent.values, ['EQ-7'])
  assert.deepEqual(
    sent.sourceRows[0].map((v) => JSON.parse(v).at(-1)),
    [1, 2],
  )
  assert.equal(spec.answers[0].batches96[0].rows[0].active, false)
  assert.equal(spec.answers[0].batches96[0].rows[0].level, 0)
  a.route.rules[0].onlyMatches = false
  const changed = evaluateCriteria(project(outline(d), catalog), spec)
  assert.equal(changed.verdict, 'miss')
  assert.equal(changed.details.data.at, b.id)
  assert.match(changed.reason, /원본 행/)
  assert.equal(changed.trace.steps[1].calls.length, 0)
})
test('Repetition count and partially failed batches are compared independently for the same API', () => {
  const { a, b, d, all } = setup()
  b.api_connections[0].inputs.eqId = from(a, 'first', 'eqId', 'each')
  b.route = { mode: 'end' }
  const p = project(outline(d), catalog)
  const forms = formsFor(p, all)
  forms[a.id].calls.first.rows = ['EQ-7', 'EQ-7', 'EQ-9'].map((eqId) => ({
    state: '이상',
    level: 2,
    active: true,
    eqId,
  }))
  const old = savedCase(p, all, forms)
  assert.equal(old.answers[1].batches96.length, 3)
  const mixed = [{ rows: [{ code: 'first' }] }, { failed: true, rows: [] }]
  forms[b.id].calls.second = { source: 'saved96', state: 'ok', batches96: mixed }
  const failed = savedCase(p, all, forms)
  const replay = evaluateCriteria(p, failed)
  assert.deepEqual(replay.trace.steps[1].calls[0].batches96, mixed)
  assert.equal(replay.trace.steps[1].calls[0].inputs.length, 2)
  assert.equal(replay.trace.steps[1].state, 'fail')
  b.api_connections[0].per = 'unique'
  const changed = evaluateCriteria(project(outline(d), catalog), old)
  assert.equal(changed.verdict, 'miss')
  assert.match(changed.reason, /횟수/)
  assert.match(changed.expected, /3회/)
  assert.match(changed.actual, /2회/)
})
test('No API access, a different version, or an extra selected field never fabricates an answer', () => {
  const { d, p, b, all } = setup()
  const spec = savedCase(p, all)
  const link = b.api_connections[0]
  for (const op of [
    { ...alarm, can_use: false },
    { ...alarm, version: 2 },
    { ...alarm, fields: [...alarm.fields, { path: 'extra', type: 'string', label: '신규' }] },
  ]) {
    link.version = op.version
    link.outputs = op.fields.map((f) => f.path)
    const changed = evaluateCriteria(project(outline(d), [state, op, guide]), spec)
    assert.equal(changed.verdict, 'unknown')
    assert.equal(changed.at, b.id)
    assert.equal(changed.trace.steps.at(-1).calls.length, 0)
  }
})
test('Reusing a saved assumption never saves pinned/private material or recycles stale rows after edits', () => {
  const { p, a, b, c, all } = setup()
  const forms = formsFor(p, all)
  forms[b.id].calls.second.rows[0].code = '기준을 만들 때만 쓴 코드'
  const old = savedCase(p, all, forms)
  const seeded = seedTrial(p, old)
  const aJob = p.byId.get(a.id)
  const next = updateTrialForms(p, boundary(p, all), seeded.forms, aJob, { calls: forms[a.id].calls })
  assert.equal(seeded.forms[b.id].calls.second.source, 'saved96')
  assert.equal(next[b.id].calls.second.source, 'custom')
  assert.ok(!JSON.stringify(next[c.id]).includes('기준을 만들 때만 쓴 코드'))
  assert.equal(next[b.id].calls.second.batches96, undefined)
  assert.notEqual(next[b.id].calls.second.rows[0].code, '기준을 만들 때만 쓴 코드')
  forms[a.id].privateInputs = true
  assert.throws(() => proposeCriterion(p, all, forms, {}, rehearse(p, all, forms)), /연습값/)
  forms[a.id].privateInputs = false
  forms[a.id].calls.first.source = 'pinned'
  assert.throws(() => proposeCriterion(p, all, forms, {}, rehearse(p, all, forms)), /실제 조회 결과/)
  forms[a.id].calls.first.source = 'custom'
  forms[b.id].calls.second.rows[0].code = 'Bearer NOT-FOR-SHARING'
  assert.throws(() => proposeCriterion(p, all, forms, {}, rehearse(p, all, forms)), /인증 정보/)
})
test('A job rehearsal with external stand-ins keeps stable paired rows, not evidence of a hand-off', () => {
  const { d, a, b } = setup()
  const op2 = op('알람', [['eqId'], ['level', 'number']], [['code']])
  Object.assign(b.api_connections[0], {
    inputs: { eqId: from(a, 'first', 'eqId', 'each'), level: from(a, 'first', 'level', 'each') },
    per: 'unique',
  })
  const p = project(outline(d), [state, op2, guide])
  const pick = { kind: 'job', key: b.id }
  const forms = formsFor(p, pick)
  const v = forms[b.id].values
  v[Object.keys(v)[0]] = [0, 0, 2].map((level, i) => ({ line: 2 + i, values: { eqId: 'EQ-7', level } }))
  const spec = savedCase(p, pick, forms)
  assert.ok(spec.data.every((d) => d.substitute))
  assert.deepEqual(spec.data[0].sourceRows, [['line:2', 'line:3'], ['line:4']])
  assert.match(spec.promise, /입력값/)
  assert.doesNotMatch(spec.promise, /전달값/)
})

test('CSV keeps leading zeros and quoted separators and rejects a missing header or unreadable data', async () => {
  const csv = async (value) => openTable(new File([value], '설비.CSV'))
  const table = await csv('\uFEFF번호;내용\r\n001;"이상, 경고"\r\n')
  assert.deepEqual(table.sheets[0].rows, [
    ['번호', '내용'],
    ['001', '이상, 경고'],
  ])
  await assert.rejects(csv('번호'), /열 이름/)
  await assert.rejects(csv('a\0b\n3'), /인코딩/)
  await assert.rejects(csv('a\n' + 'x'.repeat(2001)), /2,000/)
  await assert.rejects(csv(''), /빈 파일/)
  const [log] = await openOriginals([new File(['E-112 E-112 alm246 ' + '가'.repeat(1800)], 'alerts.log')])
  assert.deepEqual(log.codes, ['E-112', 'ALM246'])
  assert.equal(log.truncated, true)
  assert.equal(log.excerpt.length, 1600)
})

test('Damaged original XLSX is rejected before a worksheet is opened or attached', async () => {
  const blob = workbook([{ name: '설비', rows: [['번호'], ['001']] }])
  const bytes = Buffer.from(await blob.arrayBuffer())
  const workbookStart = bytes.indexOf('<workbook ')
  assert.ok(workbookStart > 0)
  bytes[workbookStart] = 0
  const broken = new File([bytes], 'damaged.xlsx')
  await assert.rejects(openTable(broken), /파일을 읽을 수 없/)
  await assert.rejects(openOriginals([broken]), /파일을 읽을 수 없/)
  await assert.rejects(openTable(new File([bytes.subarray(0, 32)], 'partial.xlsx')), /암호나 매크로/)
})

test('Original file delivery identifies the connected API by its bound file parameter', () => {
  const field = {
    id: 'upload',
    type: 'files',
    purpose: 'analysis',
    source: { api_connection_id: 'wrong' },
  }
  const op = { inputs: [{ name: 'document', in: 'file' }] }
  const link = { id: 'send', inputs: { document: { input: field.id } } }
  const wrong = { op, link: { id: 'wrong', inputs: { document: { input: 'other' } } } }
  for (const receiver of [
    { op, link },
    { op, l: link },
  ]) {
    assert.equal(fileReceiver(field, [wrong, receiver]), receiver)
    assert.equal(fileReceiver({ ...field, purpose: 'evidence' }, [receiver]), undefined)
    assert.equal(fileReceiver(field, [wrong]), undefined)
  }
})

test('Files for a remote API stay opaque until upload, including locked XLSX and signed binary data', async () => {
  const files = ['보안.XLSX', '문서.pdf', 'payload'].map((name) => ({
    name,
    size: 8,
    arrayBuffer: () => assert.fail('selection must not read the file'),
  }))
  const names = files.map(({ name, size }) => ({ name, size }))
  const options = { forward: true }
  assert.deepEqual(await openOriginals(files, ['*'], 3, options), names)
  assert.deepEqual(await openOriginals([files[0]], ['xlsx'], 1, options), [names[0]])
  await assert.rejects(openOriginals([files[1]], ['xlsx'], 1, options), /허용 형식/)
  await assert.rejects(openOriginals([files[1]], ['*']), /허용 형식/)
  const locked = new File([Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0)], '잠김.xlsx')
  await assert.rejects(openOriginals([locked]), /암호나 매크로/)
  await assert.rejects(openTable(locked), /암호나 매크로/)
  await assert.rejects(register99(locked), /암호나 매크로/)
})

test('Unrestricted file extensions retain filename, count and size limits', async () => {
  const MiB = 1024 ** 2
  const original = (name, size) => openOriginals([{ name, size }], ['*'], 1, { forward: true })
  assert.equal(fileLimits(['*']), '모든 형식 · 파일당 30 MB 이하')
  for (const name of ['.txt', 'a/b', '앞.\\경로', '완료.', '공백 ', '문서\n001', 'a'.repeat(161)])
    await assert.rejects(original(name, 1), /파일 이름/)
  await assert.rejects(original('binary', 0), /빈 파일/)
  for (const name of [
    'binary',
    '문서.pdf',
    '보안.xlsx',
    '파일.zip',
    '자료.csv',
    '분석.log',
    '자료.txt',
  ]) {
    assert.deepEqual(await original(name, 30 * MiB), [{ name, size: 30 * MiB }])
    await assert.rejects(original(name, 30 * MiB + 1), /30 MB/)
  }
  await assert.rejects(
    openOriginals(
      [
        { name: 'a', size: 1 },
        { name: 'b', size: 1 },
      ],
      ['*'],
      1,
      { forward: true },
    ),
    /1개/,
  )
})

test('All file types may reach 30 MiB, and no oversized selection is read', async () => {
  const MiB = 1024 ** 2
  assert.equal(fileLimits(['xlsx', 'csv', 'txt']), 'XLSX·CSV·TXT · 파일당 30 MB 이하')
  assert.equal(fileLimits(['log']), 'LOG · 파일당 30 MB 이하')
  const original = (file) => openOriginals([file])
  for (const read of [openTable, original, register99]) {
    await assert.rejects(read({ name: '업무.XLSX', size: 30 * MiB + 1 }), /30 MB/)
    await assert.rejects(read({ name: '점검.csv', size: 30 * MiB + 1 }), /30 MB/)
    await assert.rejects(read({ name: '빈.xlsx', size: 0 }), /빈|비어/)
  }
  for (const name of ['설비.LOG', '파일.txt'])
    await assert.rejects(original({ name, size: 30 * MiB + 1 }), /30 MB/)
  const files = ['a.csv', 'b.xlsx'].map((name) => ({ name, size: 30 * MiB }))
  assert.deepEqual(await openOriginals(files, ['*'], 2, { forward: true }), files)
  await assert.rejects(openOriginals([...files, { name: 'c.txt', size: 1 }]), /60 MB/)
})

test('A large text preview keeps only the first 20 codes and honors the independent row limit', async () => {
  const codes = Array.from({ length: 21 }, (_, i) => 'E' + (100 + i))
  const log = new File(['E100 e100 ' + codes.join(' ') + ' E123'.repeat(650000)], '기록.log')
  assert.ok(log.size > 3 * 1024 ** 2)
  const [info] = await openOriginals([log])
  assert.deepEqual(info.codes, codes.slice(0, 20))
  assert.equal(info.excerpt.length, 1600)
  await assert.rejects(register99(new File(['항목\n'.repeat(501)], '기록.log'), ['log']), /500줄/)
})

test('An oversized expanded XLSX is rejected before allocating its worksheet', async () => {
  const bytes = Buffer.from(await workbook([{ name: '설비', rows: [['id'], ['A1']] }]).arrayBuffer())
  const central = bytes.indexOf('PK\x01\x02', 0, 'latin1')
  assert.ok(central > 0)
  bytes.writeUInt32LE(256 * 1024 ** 2, central + 24)
  const bad = new File([bytes], '압축.xlsx')
  await assert.rejects(openTable(bad), /압축 해제 후/)
  await assert.rejects(openOriginals([bad]), /압축 해제 후/)
})

test('The built-in checklist counts the header in its 500 rows, unlike a table import', async () => {
  const csv = new File(['번호\n' + 'EQ-1\n'.repeat(500)], '목록.csv')
  assert.equal((await openTable(csv)).sheets[0].rows.length, 501)
  await assert.rejects(register99(csv), /열 이름을 포함해 500행/)
})

test('Binary attachments survive Base64 chunk and padding boundaries', async () => {
  for (const length of [8190, 8191, 8192, 3 * 1024 ** 2 + 1]) {
    const bytes = Uint8Array.from({ length }, (_, index) => index % 256)
    const content = await encodeFile(new File([bytes], '점검.xlsx'))
    assert.equal(content, Buffer.from(bytes).toString('base64'))
    assert.deepEqual(decodeFile(content), bytes)
  }
})

test('CSV delimiters ignore quoted punctuation and match the workbook service', () => {
  for (const sep of [',', ';', '\t']) {
    const title = '항목,명,설명;참고;기준\t예\n다음 행의 설명'
    assert.deepEqual(
      parseCSV(
        '\uFEFF"' + title + '"' + sep + 'status\r\nPump' + sep + 'normal\r\nValve' + sep + 'fail\r\n',
      ),
      [
        [title, 'status'],
        ['Pump', 'normal'],
        ['Valve', 'fail'],
      ],
    )
  }
})

test('The visual preview follows edges only, including merged failures and nested choices', () => {
  const { d, a, b, c, h } = setup()
  b.route = {
    mode: 'branch',
    connection_id: 'second',
    empty: h.id,
    fail: h.id,
    otherwise: h.id,
    rules: [rule('code', 'eq', 'E104', c.id)],
  }
  c.route = { mode: 'next', connection_id: 'third', next: h.id, empty: h.id, fail: h.id }
  const p = project(outline(d), catalog)
  const before = structuredClone(d)
  const full = previewPath(p, pathTo(p, c.id))
  assert.deepEqual(full.order, [a.id, b.id, c.id, h.id])
  assert.equal(Object.hasOwn(full.jobs[a.id], 'calls'), false)
  assert.deepEqual(previewPath(p, { [a.id]: 'match0', [b.id]: 'other' }).order, [a.id, b.id, h.id])
  for (const outcome of ['empty', 'fail']) {
    const path = previewPath(p, { [a.id]: outcome })
    assert.deepEqual(path.order, [a.id, h.id])
    assert.equal(path.jobs[a.id].key, outcome)
  }
  assert.deepEqual(previewPath(p, { [a.id]: 'other' }).order, [a.id])
  assert.equal(pathTo(p, 'gone'), null)
  assert.equal(pathTo({ steps: [] }, 'gone'), null)
  assert.deepEqual(previewPath({ steps: [] }).order, [])
  assert.deepEqual(d, before)
})
