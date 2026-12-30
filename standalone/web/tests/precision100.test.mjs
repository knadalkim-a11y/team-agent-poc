import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filterSample100, registrationTrial, testRead } from '../src/features/builder/testRead.js'
import { contextChoices, pathIssues, receivesResult100, graph } from '../src/domain/graph/editor.js'
import { geometry100, overlaps, placeLines100 } from '../src/features/canvas100/geometry100.js'
import { visibleInput, runTarget } from '../src/domain/fields.js'
import { bundledDeviceInput } from '../src/domain/simulation/inspectionSamples.js'
import {
  updateConnections,
  suggestedId,
  catalogForEditor,
  attachFirst,
} from '../src/domain/graph/editConnections.js'
import { outline } from '../src/domain/graph/actions.js'
import { project } from '../src/domain/graph/routing.js'
import { init100, compile100, stageGroups100, next100 } from '../src/domain/graph/free100.js'
import { freshLink } from '../src/domain/graph/connectionPlan.js'
import { prepare } from '../src/features/tools/registration.js'
import { makeKey, validateLink, newLink, join } from '../src/domain/connections/plan.js'
import { choices98 } from '../src/domain/graph/data98.js'
import { openPlan, validateScope } from '../src/domain/execution/scope.js'
import { restoreWhole, stepPlan, wholePlan } from '../src/domain/execution/procedureRun.js'
import { argumentsFor } from '../src/domain/connections/preview.js'
const seed = JSON.parse(readFileSync(new URL('./fixtures/reference100.json', import.meta.url), 'utf8'))
const ops = seed.catalog.apis
const original = (k) => structuredClone(seed.books.find((x) => x.id === k).published)
const op = ops.find((o) => o.name === '설비 상태 조회')
const state = () => structuredClone(original('shift').nodes.lookup.api_connections[0])
const makeTrial = async (link, rows, answer = {}, lookup = () => null, trial = { device: 'EQ-0007' }) => {
  const calls = []
  const result = await testRead({
    bridge: {
      submit: async (data) => {
        calls.push(data)
        return {
          result: {
            status: 'succeeded',
            completeness: 'complete',
            items: rows(data).map((row) => ({ row })),
            ...answer,
          },
        }
      },
    },
    op,
    link,
    lookup,
    trial,
    remaining: 100,
    existing: false,
    notify: () => {},
    alive: () => true,
  })
  return { result, calls }
}
const row = (state, eqId = 'EQ-0007') => ({ state, eqId, vibration: 12 })
test('Filter-only changes reuse the same response without resubmitting, and can bring hidden rows back', async () => {
  const link = state()
  link.filters = [{ field: 'state', op: 'eq', value: '정상' }]
  const { result, calls } = await makeTrial(link, () => [row('정상'), row('숨긴값')])
  assert.equal(result.items.length, 1)
  assert(!JSON.stringify(result).includes('숨긴값'))
  const all = filterSample100(result, { ...link, filters: [] }, () => null, result.trial)
  assert.deepEqual(
    all.items.map((i) => i.row.state),
    ['정상', '숨긴값'],
  )
  assert.notEqual(result.stamp, all.stamp)
  const none = filterSample100(
    all,
    { ...link, filters: [{ ...link.filters[0], value: '없음' }] },
    () => null,
    result.trial,
  )
  assert.equal(none.count, 0)
  assert.equal(none.received, 2)
  assert.deepEqual(
    none.requests.map((r) => r.count),
    [0],
  )
  assert.equal(calls.length, 1)
})
test('New inputs, versions, output fields, unknown prior results, files or large responses invalidate reuse', async () => {
  const link = state()
  const { result } = await makeTrial(link, () => [row('정상')])
  const test = (x, y = link, t = x.trial) => filterSample100(x, y, () => null, t)
  assert.equal(test(result, link, { device: 'EQ-0029' }), null)
  for (const variant of [
    { version: 3 },
    { operation_id: 'unrelated' },
    { outputs: ['state'] },
    { inputs: { device: { constant: '1234' } } },
  ]) {
    assert.equal(test(result, { ...link, ...variant }), null)
  }
  assert.equal(test(structuredClone(result)), null)
  const file = await makeTrial(link, () => [row('정상')], { transfer99: { files: [] } })
  assert.equal(test(file.result), null)
  const large = { ...link, filters: [{ field: 'state', op: 'eq', value: '이상' }] }
  const excess = await makeTrial(large, () => Array.from({ length: 1001 }, () => row('정상')))
  assert.equal(test(excess.result, large), null)
})
test('Re-screened multi-call results retain row-to-request identity, and an upstream retry invalidates them', async () => {
  const link = state()
  link.inputs.device = { result: { job_id: 'job1', connection_id: 'src', field: 'eq', mode: 'each' } }
  const prev = { stamp: 'a', items: [{ row: { eq: 'EQ-0001' } }, { row: { eq: 'EQ-0007' } }] }
  const lookup = () => prev
  const { result, calls } = await makeTrial(
    link,
    (v) => [row(v.arguments.device === 'EQ-0007' ? '이상' : '정상', v.arguments.device)],
    {},
    lookup,
    {},
  )
  link.filters = [{ field: 'state', op: 'eq', value: '이상' }]
  const next = filterSample100(result, link, lookup, {})
  assert.equal(calls.length, 2)
  assert.deepEqual(
    next.requests.map((r) => r.count),
    [0, 1],
  )
  assert.equal(next.items[0].request_id, next.requests[1].id)
  assert.equal(next.items[0].row.eqId, 'EQ-0007')
  prev.stamp = 'b'
  assert.equal(filterSample100(result, link, lookup, {}), null)
})
test('A text identifier remains editable across edits and reverts to a list only on request', () => {
  assert.equal(suggestedId(op.inputs[0]), true)
  assert.equal(suggestedId({ ...op.inputs[0], enum: ['a', 'b'] }), false)
  assert.equal(suggestedId(ops.find((o) => o.name === '회의실 목록 조회').inputs[0]), false)
  const node = { id: 'example', inputs: [] },
    link = state()
  updateConnections(node, { api_connections: [link] }, ops)
  assert.equal(node.inputs[0].type, 'text')
  assert.equal(node.inputs[0].blank99, true)
  assert.equal(node.inputs[0].name, '설비 ID')
  link.inputs.device.initialExample = true
  updateConnections(node, { api_connections: [link] }, ops)
  assert.equal(node.inputs[0].example, 'EQ-0007')
  link.inputs.device = { input: 'eq', inputStyle: 'single' }
  updateConnections(node, { api_connections: [link] }, ops)
  assert.equal(node.inputs[0].type, 'single')
  link.inputs.device.inputStyle = 'text'
  updateConnections(node, { api_connections: [link] }, ops)
  assert.equal(node.inputs[0].type, 'text')
})

test('Only required visible inputs offered at a join, including failed result paths', () => {
  const d = init100(original('shift'))
  const initial = d.nodes.lookup.inputs[0]
  d.nodes.lookup.inputs.push(
    { ...initial, id: 'file', type: 'files' },
    { ...initial, id: 'optional', required: false },
    { ...initial, id: 'secret', secret: true },
    { ...initial, id: 'table', type: 'list' },
  )
  d.nodes.collect.inputs = [{ id: 'onlyOnOneArm', name: '전산 판정', type: 'text', required: true }]
  const p = project(outline(d), ops)
  for (const k of ['review', 'collect', 'record']) {
    assert.deepEqual(
      contextChoices(p, k).map((c) => c.input),
      ['eq'],
    )
  }
  assert.equal(contextChoices(p, 'lookup').length, 0)
  d.nodes.record.context_input = { job_id: 'collect', input: 'onlyOnOneArm' }
  assert.ok(
    pathIssues(project(outline(d), ops)).some(
      (x) => x.id === 'record' && x.message.includes('처음 입력값'),
    ),
  )
  const t = {
    definition: original('shift'),
    inputs: { x: 'spurious', eq: 'EQ-FAIL' },
    path: { current: 'review' },
  }
  assert.deepEqual(runTarget(t, [{ id: 'x', label: '구분' }]), { name: '설비 ID', value: 'EQ-FAIL' })
  assert.equal(visibleInput({ id: 'secret', label: '비밀번호' }), false)
})
test('Only confirmed zero-row list and file flows skip the next call. Missing and failed results stay blocked', () => {
  for (const k of ['rooms', 'lots', 'equipment', 'sheet']) {
    const d = init100(original(k))
    // This case exercises the explicit shared success/zero policy.
    const [source, target] = outline(d).jobs.map((j) => j.node)
    source.route = next100(source, target.id, target.id)
    const p = project(outline(d), ops)
    const dest = p.steps[1]
    const a = dest.inputs.find((a) => a.src.result),
      ref = a.src.result
    const facts = pathIssues(p, true)
    assert.equal(receivesResult100(p, facts.get(dest.key), ref), true)
    assert.equal(pathIssues(p).length, 0, k)
    assert.equal(argumentsFor({ t: a.src }, () => ({ items: [] }), 100).length, 0)
    assert.equal(receivesResult100(p, undefined, ref), false)
    if (k !== 'sheet')
      assert.equal(receivesResult100(p, facts.get(dest.key), { ...ref, mode: 'one' }), false)
    d.nodes[p.steps[0].key].route.fail = dest.key
    const bad = project(outline(d), ops)
    assert.equal(receivesResult100(bad, pathIssues(bad, true).get(dest.key), ref), false)
    assert.ok(pathIssues(bad).length)
  }
})
test('Generated IDs are equivalent to the built-in ID only on its local device binding', () => {
  const field = { id: 'v-12345', name: '설비 ID', type: 'text', source: { api_connection_id: 's' } }
  const l = { id: 's', inputs: { device: { input: field.id } } }
  const step = { calls: [{ op, l }] }
  assert.equal(bundledDeviceInput(step, field), true)
  for (const f of [
    { ...field, id: 'device' },
    { ...field, secret: true },
    { ...field, type: 'files' },
    { ...field, source: { api_connection_id: 'other' } },
  ])
    assert.equal(bundledDeviceInput(step, f), false)
  assert.equal(bundledDeviceInput({ calls: [{ op: { ...op, local: false }, l }] }, field), false)
  assert.equal(bundledDeviceInput({ calls: [{ op: { ...op, version: 2 }, l }] }, field), false)
})
test('All seven procedures reopen as editable without breaking any saved data dependencies', () => {
  for (const book of seed.books) {
    const before = JSON.stringify(book.published)
    const d = init100(book.published)
    const p = project(outline(compile100(d)), ops)
    assert.equal(JSON.stringify(book.published), before)
    assert.deepEqual(pathIssues(p), [], book.id)
    assert.deepEqual(
      p.steps.map((j) => j.title),
      outline(book.published).jobs.map((j) => j.node.name),
    )
  }
})
test('A card in manual layout can grow after adding a second API without hiding the next card or the line', () => {
  const d = init100(original('sheet'))
  const p = project(outline(d), ops),
    f = graph(p),
    groups = stageGroups100(p)
  const [a, b] = p.steps.map((j) => j.key)
  const xy = { [a]: { x: 24, y: 24, w: 248 }, [b]: { x: 24, y: 215, w: 248 } }
  for (const h of [72, 190, 329, 760]) {
    const sizes = { [a]: { w: 248, h }, [b]: { w: 248, h: 88 } }
    const v = geometry100({ f, groups, xy, sizes })
    assert.equal(v.rects[b].x, 24)
    assert.ok(v.rects[b].y - v.rects[a].y - h >= 110)
    assert.ok(!overlaps(v.blocks[0], v.blocks[1]))
    assert.equal(placeLines100(v)[0].e.to, b)
    assert.equal(xy[b].y, 215)
    const drag = geometry100({ f, groups, xy, sizes, delta: { [b]: { x: 127, y: 155 } } })
    assert.equal(drag.rects[b].y, 155)
  }
})

import { align100 } from '../src/features/canvas100/align100.js'
import { transferState100 } from '../src/features/canvas100/delivery100.js'

test('Snap a selection together only within the screen-pixel limit and never onto an overlapping column', () => {
  const items = {
    a: { x: 0, y: 0, w: 120, h: 80 },
    b: { x: 10, y: 300, w: 120, h: 80 },
    c: { x: 10, y: 430, w: 120, h: 80 },
  }
  const offset = { x: -4, y: 0 }
  const near = align100(items, ['b', 'c'], offset, 1)
  assert.deepEqual(near.delta, { x: -10, y: 0 })
  assert.deepEqual(
    near.guides.map((g) => g.axis),
    ['x'],
  )
  assert.deepEqual(offset, { x: -4, y: 0 })
  assert.deepEqual(align100(items, ['b', 'c'], offset, 2).guides, [])
  assert.deepEqual(align100(items, ['b', 'c'], { x: -6, y: -300 }, 1).guides, [])
})
test('A graph receipt uses actual input rows, never a number that happens to appear at the start of a value', () => {
  const entry = { l: { id: 'query' }, title: '입고 목록' },
    check = { l: { id: 'verify' }, title: '입고 검토' }
  const ref = { job_id: 'a', connection_id: 'query', field: 'lot', mode: 'each' }
  const arg = { label: '번호', name: 'id', link: check.l, src: { result: ref } }
  const p = {
    byId: new Map([
      ['a', { calls: [entry] }],
      ['b', { calls: [check], inputs: [arg] }],
    ]),
  }
  const source = { jobKey: 'a', api: 'query', open: true, outputs: [{ key: 'lot', label: 'LOT ID' }] }
  const input = { key: 'id', label: '조회 대상', sent: true, validRows: new Set(['r0', 'r1']) }
  const target = { jobKey: 'b', api: 'verify', open: true, inputs: [input], actual: { requests: [] } }
  const unit = { p, ioCalls: [source, target] },
    edge = { from: 'a', to: 'b', data: ['LOT ID'] }
  const req = (r, id) => ({ source_rows: { id: [r] }, values: { id } })
  target.actual.requests.push(req('r0', '483건-테스트'), req('unrelated', 'LOT-001'))
  const v = () => transferState100(unit, edge, true)
  assert.equal(v().text, 'LOT ID 전달')
  target.actual.requests.push(req('r1', 'LOT-033'))
  assert.equal(v().text, 'LOT ID 2건 전달')
  assert.equal(transferState100(unit, edge, false).text, 'LOT ID 전달')
  assert.equal(v().focus.receiverId, 'verify')
  assert.equal(v().delivered, true)
  input.sent = false
  target.actual = { requests: [], status: 'skipped' }
  assert.equal(v().text, '전달 없음 · 호출 생략')
  assert.equal(v().skipped, true)
  target.actual = { requests: [], status: 'failed' }
  assert.equal(v().text, '전달 내역 없음')
  delete target.actual
  assert.equal(v().text, 'LOT ID 연결')
  target.open = false
  assert.equal(v().focus, undefined)
})
test('Identity reference choices exclude secret and hidden inputs even if the visible name looks ordinary', () => {
  for (const id of [
    'apiKey',
    'authToken',
    'cookie',
    '암호',
    '비밀키',
    '접근키',
    'credential',
    'authorization',
    'token',
    '비밀번호',
    'password',
    'passwd',
  ]) {
    assert.equal(visibleInput({ id, label: '확인값' }), false, id)
    assert.equal(visibleInput({ id: 'route', name: '확인값', label: id }), false, id)
  }
  assert.equal(visibleInput({ id: 'assetCode', name: '설비 ID' }), true)
})

test('Earlier workbook results can feed workbook tools only, even on explicit forward', () => {
  const workbook = ops.find((o) => o.fileMode99 === 'report')
  const { fileMode99, ...external } = { ...workbook, id: 'external', service_id: 'custom' }
  const prior = [
    {
      job_id: 'check',
      connection_id: 'analyze',
      key: makeKey('check', 'analyze'),
      fields: ops.find((o) => o.fileMode99 === 'analyze').fields,
    },
  ]
  const ref = { job_id: 'check', connection_id: 'analyze', field: 'report', mode: 'one' }
  const direct = newLink(external, 'fresh')
  assert.ok(direct.inputs.files.input)
  assert.equal(validateLink(direct, external, prior), '')
  assert.deepEqual(join(prior[0], prior[0].fields[0], workbook.inputs[0]), { result: ref })
  const connected = freshLink(workbook, prior)
  assert.deepEqual(connected.inputs.files, { result: ref })
  assert.equal(validateLink(connected, workbook, prior), '')
  for (const forward of [undefined, ref]) {
    const l = freshLink(external, prior, forward)
    assert.ok(l.inputs.files.input)
    assert.equal(validateLink(l, external, prior), '')
  }
  assert.match(validateLink(connected, external, prior), /첨부/)
  const p = project(outline(original('sheet')), ops)
  const step = p.byId.get('makeReport')
  const call = step.calls[0]
  assert.equal(choices98(p, step, call, call.op.inputs[0]).length, 1)
  call.op = external
  assert.equal(choices98(p, step, call, external.inputs[0]).length, 0)
})

test('Reviewing a completed upload uses the server receipt, new runs still need a tab-local file', () => {
  const definition = original('sheet')
  definition.nodes.check.human_confirmation = true
  const p = openPlan(definition, ops)
  const step = stepPlan(wholePlan(p), 'check')
  const inputs = {
    machine: 'EQ-0083',
    sheet_input: [{ id: 'stored', name: 'inspection.xlsx', size: 8400, sha256: 'a'.repeat(64) }],
  }
  const run = {
    definition,
    inputs,
    path: { current: 'check', receipts: [] },
    jobs: { check: { status: 'waiting_confirmation', current_attempt: 'a' } },
    attempts: [
      {
        id: 'a',
        job_id: 'check',
        result: { connections: [{ id: 'analyze', items: [{ row: { rows: 6 } }] }] },
      },
    ],
  }
  const restored = restoreWhole(p, run)
  assert.equal(restored.waiting, true)
  assert.equal(restored.inputKey, '')
  assert.deepEqual(restored.files, [])
  assert.match(validateScope(step, inputs), /첨부/)
  assert.match(validateScope(step, { machine: inputs.machine }), /첨부/)
  assert.equal(
    validateScope(step, { ...inputs, sheet_input: [{ ...inputs.sheet_input[0], file99: true }] }),
    '',
  )
  run.jobs.check.status = 'pending'
  assert.equal(restoreWhole(p, run).waiting, false)
})

test('A saved HTTP receipt only primes the same, direct, in-memory lookup', () => {
  const operation = { ...op, http101: true, local: false }
  const link = { ...state(), outputs: ['state', 'eqId'] }
  const seed = {
    id: operation.id,
    version: operation.version,
    args: { device: 'EQ-0007' },
    rows: [{ ...row('정상'), extra: 'not chosen' }, row('이상')],
  }
  const get = (changes) =>
    registrationTrial({ seed, op: operation, link, trial: seed.args, lookup: () => null, ...changes })
  const result = get()
  assert.equal(result.count, 2)
  assert.equal(result.fromRegistration, true)
  assert.deepEqual(result.items[0].row, { state: '정상', eqId: 'EQ-0007' })
  assert.ok(!JSON.stringify(result).includes('not chosen'))
  assert.equal(
    filterSample100(
      result,
      { ...link, filters: [{ field: 'state', op: 'eq', value: '이상' }] },
      () => null,
      seed.args,
    ).count,
    1,
  )
  assert.equal(get({ trial: { device: 'EQ-0001' } }), null)
  assert.equal(get({ op: { ...operation, version: operation.version + 1 } }), null)
  assert.equal(get({ op: { ...operation, id: 'other' } }), null)
  assert.equal(get({ link: { ...link, inputs: { device: { constant: 'EQ-0007' } } } }), null)
  assert.equal(get({ link: { ...link, inputs: { device: { input: 'other', shared: true } } } }), null)
  assert.equal(get({ seed: { ...seed, args: { ...seed.args, optional: 1 } } }), null)
})

test('Existing relative file tools take one original without preset inputs or mandatory response mapping', () => {
  const contract = {
    method: 'POST',
    inputs: [{ name: 'file', label: '첨부 파일', in: 'file', type: 'array', required: true }],
    name: '문서 접수 확인',
    service_id: 'custom',
    purpose: '',
    url: '/upload',
    fields: [],
  }
  const external = { ...prepare(contract, false), id: 'post', version: 1, can_use: true, state: 'active' }
  assert.deepEqual(
    external.inputs.map((p) => p.name),
    ['file'],
  )
  const workbook = ops.find((o) => o.fileMode99 === 'analyze')
  const items = catalogForEditor({ apis: [workbook, external] })
  assert.deepEqual(
    items.filter((o) => o.selectable).map((o) => o.id),
    ['post'],
  )
  assert.equal(items.find((o) => o.id === workbook.id).fileMode99, 'analyze')
  const node = { id: 'check', inputs: [] }
  attachFirst(node, external)
  assert.equal(node.inputs.length, 1)
  assert.deepEqual(node.inputs[0].extensions, ['*'])
  assert.equal(node.inputs[0].max_files, 1)
  assert.deepEqual(node.api_connections[0].outputs, [])
  assert.equal(validateLink(node.api_connections[0], external, []), '')
  node.inputs[0].extensions = ['log']
  updateConnections(node, { api_connections: node.api_connections }, items)
  assert.deepEqual(node.inputs[0].extensions, ['log'])
  for (const url of ['https://example.test/upload', '/upload?a=b', '/upload/../other'])
    assert.throws(() => prepare({ ...contract, url }, false), /고정 경로/)
  const extra = { name: 'category', in: 'body', type: 'string', wire_name: 'file' }
  assert.throws(() => prepare({ ...contract, inputs: [...contract.inputs, extra] }, false), /다르게/)
})
