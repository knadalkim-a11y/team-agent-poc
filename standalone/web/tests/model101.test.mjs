import test from 'node:test'
import { readFileSync } from 'node:fs'
const seed = JSON.parse(readFileSync(new URL('./fixtures/reference100.json', import.meta.url), 'utf8'))
import assert from 'node:assert/strict'
import { blank as create, outline } from '../src/domain/graph/actions.js'
import { project, stepsOut, graphReachable, decide } from '../src/domain/graph/routing.js'
import { graph, pathIssues } from '../src/domain/graph/editor.js'
import {
  blank100,
  init100,
  compile100,
  successors100,
  rawJobs,
  membership100,
  control100,
} from '../src/domain/graph/free100.js'
import {
  appendRows101,
  forkRows101,
  layout101,
  arc101,
  moveRows101,
} from '../src/domain/graph/sheet101.js'
import {
  answer101,
  definition101,
  lesson101,
  domain101,
  parse101,
  request101,
  valueError101,
  fromBody101,
  parseJson101,
} from '../src/features/tools/http101.js'
import { detectResponse, selectResponseFields } from '../src/features/tools/discovery.js'
import { rowsFromExample } from '../src/domain/connections/preview.js'
import { readMethod } from '../src/domain/connections/plan.js'
import { previewOnly } from '../src/domain/connections/methods.js'
import { simulatePath } from '../src/domain/graph/sim98.js'
const blank = () => blank100({ ...create('EMS'), name: '검증용', job_order: 'sequential' })
const plan = (d) => project(outline(compile100(d)), seed.catalog.apis)
const ids = (d) => rawJobs(d).map((n) => n.id)
const order = (d) => rawJobs(d).map((n) => n.name)
const opts = { yes: '이상', no: '정상', aName: '조치', bName: '정상 기록', join: true, joinName: '인계' }
test('101 · Full URL, port and /api are preserved, sample query values remain separate from definitions', () => {
  const f = parse101('GET http://line-a.example.test:8099/api/equipment/{eqId}/alarms?limit=0&line=A%20B')
  assert.equal(definition101(f), 'http://line-a.example.test:8099/api/equipment/{eqId}/alarms')
  assert.equal(f.inputs.length, 3)
  assert.equal(f.inputs[0].required, true)
  assert.equal(f.inputs[0].label, '설비 ID')
  assert.equal(f.inputs[1].undecided, true)
  assert.equal(f.inputs[1].required, false)
  assert.equal(f.values.limit, '0')
  const a = request101(f, { ...f.values, eqId: 'EQ/1' })
  assert.equal(a.url, 'http://line-a.example.test:8099/api/equipment/EQ%2F1/alarms?limit=0&line=A+B')
  assert.notEqual(a.url, definition101(f))
})
test('101 · An identical path on a different origin is never assigned the sample contract', () => {
  const p = parse101('http://else.example.test/api/equipment/status?eqId=EQ-0007')
  assert.equal(p.lesson101, '')
  assert.equal(p.inputs[0].undecided, true)
  const q = parse101(domain101 + '/api/equipment/status?eqId=EQ-0007')
  assert.equal(q.lesson101, 'status')
  assert.equal(q.inputs[1].required, false)
  assert.equal(q.inputs[0].required, true)
  assert.equal(q.inputs[0].source101, 'doc')
})
test('101 · GET, Path GET and search POST have different wire representations with the same equipment id', () => {
  const cases = ['status', 'alarms', 'history'].map(lesson101)
  const [a, b, c] = cases.map((op) => request101(op, op.values))
  assert.equal(a.url, domain101 + '/api/equipment/status?eqId=EQ-0007')
  assert.equal(b.url, domain101 + '/api/equipment/EQ-0007/alarms?from=2026-04-01')
  assert.equal(c.url, domain101 + '/api/maintenance/search')
  assert.deepEqual(c.body, { eqId: 'EQ-0007', alarmCode: 'E104' })
  assert.deepEqual(a.body, {})
  assert.equal(readMethod(cases[2]), false)
  assert.equal(readMethod({ ...cases[2], read_only_post: true }), true)
  assert.equal(previewOnly(parse101('POST https://api.example.test/register')), true)
  assert.equal(readMethod(parse101('DELETE https://api.example.test/remove')), false)
})
test('101 · JSON to input form keeps 0 and false; no implied mandatory flags, no duplicated path keys', () => {
  const req = parse101('POST https://data.example.test:8080/api/:id')
  const op = fromBody101(req, '{"on":false,"limit":0,"name":"성능"}')
  for (const p of op.inputs.slice(1)) assert.equal(p.undecided, true)
  assert.deepEqual(request101(op, op.values).body, { on: false, limit: 0, name: '성능' })
  assert.throws(() => fromBody101(req, '{"id":"x"}'), /같은 이름/)
  assert.throws(() => fromBody101(req, '{"x":[{}]}'), /한 단계/)
  assert.equal(valueError101({ type: 'integer', required: true }, 0), '')
  assert.equal(valueError101({ type: 'boolean', required: true }, false), '')
  assert.ok(valueError101({ type: 'date' }, '2026-02-29'))
  assert.equal(valueError101({ type: 'date' }, '2024-02-29'), '')
})
test('101 · Never interpret credential-bearing URLs or secret-looking sample keys', () => {
  for (const bad of [
    'not a URL',
    'https://user:pass@example.test',
    'file:///a',
    '//example.test',
    'http://mock.test/a?api_key=aaa',
    'http://mock.test/x?token=x',
    'http://host.test/?a=1&a=2',
    'http://host.test/{id}?id=x',
    'http://host.test/{id',
    'http://example.test?constructor=1',
    'http://ex.test/?__proto__=a',
  ])
    assert.throws(() => parse101(bad))
  for (const bad of [
    '{"x":{"secret":"x"}}',
    '{"__proto__":{"x":1}}',
    '{"password":"x"}',
    '{"Authorization":"x"}',
  ])
    assert.throws(() => parseJson101(bad))
  assert.equal({}.x, undefined)
})
test('101 · Conditions drive fixture results; reuse a real field in a second call, empty stays empty', () => {
  const status = lesson101('status'),
    history = lesson101('history')
  const saved = answer101(status, { eqId: 'EQ-0007' })
  assert.equal(saved.state, '이상')
  assert.equal(answer101(status, { eqId: 'EQ-0001' }).state, '정상')
  assert.deepEqual(answer101(status, { eqId: 'EQ-0000' }), [])
  assert.deepEqual(answer101(status, { eqId: 'EQ-0007', line: 'B' }), [])
  assert.throws(() => answer101(status, { eqId: 'EQ-1' }), /숫자/)
  const res = answer101(history, { eqId: saved.eqId, alarmCode: saved.alarmCode })
  assert.equal(res.items.length, 1)
  assert.equal(res.items[0].action, '진동 센서 고정')
  for (const op of [history, status, lesson101('alarms')]) {
    const raw = answer101(op, op.values)
    const observed = detectResponse(raw, op, { apis: [] })
    const { rows, fields } = selectResponseFields(observed, observed.path)
    assert.equal(rows.length, op.lesson101 === 'alarms' ? 2 : 1)
    assert.deepEqual(rowsFromExample({ result_path: observed.path, example: raw, fields }), rows)
  }
})
test('101 · One row per task. Paste, split, nested split and three-way rejoin preserve original continuation', () => {
  const d = blank()
  appendRows101(d, ['상태 판정', '기록', '인계'])
  plan(d)
  const [s, end, last] = ids(d)
  forkRows101(d, s, { ...opts, skip: true })
  const mid = ids(d)[1]
  forkRows101(d, mid, { ...opts, skip: true, aName: '부품 교체' })
  const p = plan(d),
    f = graph(p)
  assert.deepEqual(order(d), ['상태 판정', '조치', '부품 교체', '기록', '인계'])
  assert.equal(f.byJob[end].job.incoming.length, 3)
  assert.deepEqual(successors100(rawJobs(d)).get(end), [last])
  assert.equal(graphReachable(p).size, 5)
  assert.equal(pathIssues(p).length, 0)
  assert.throws(() => appendRows101(d, ['잘못된 위치'], { from: s }), /조건/)
  assert.throws(() => moveRows101(d, s, mid), /분기/)
})
test('101 · A new fork before an empty tail creates two named arms and one common exit; branch-only insertion touches just its port', () => {
  const d = blank()
  const start = appendRows101(d, ['확인'])
  forkRows101(d, start, opts)
  const [s, a, b, end] = ids(d)
  assert.equal(rawJobs(d).length, 4)
  const first = appendRows101(d, ['최초 조치'], { from: s, edge: { from: s, ids: ['match0'], to: a } })
  const f = graph(plan(d))
  assert.equal(f.byJob[end].job.incoming.length, 2)
  assert.deepEqual(
    stepsOut(plan(d), start).map((v) => v.to),
    [first, b],
  )
  assert.deepEqual(successors100(rawJobs(d)).get(first), [a])
})
test('101 · Moving a row is a preview. Commit changes start, end and adjacent edges together. Tasks retain identity', () => {
  const d = blank()
  appendRows101(d, ['A', 'B', 'C', 'D'])
  plan(d)
  const [a, b, c, e] = ids(d)
  const change = moveRows101(d, a, c)
  assert.deepEqual(order(d), ['A', 'B', 'C', 'D'])
  assert.deepEqual(order(change.d), ['B', 'C', 'A', 'D'])
  assert.equal(change.d.canvas100.entry, b)
  assert.deepEqual(ids(change.d), [b, c, a, e])
  assert.deepEqual(successors100(rawJobs(change.d)).get(a), [e])
  const moved = moveRows101(change.d, e, b)
  assert.deepEqual(ids(moved.d), [e, b, c, a])
  assert.equal(moved.d.nodes[a].route.mode, 'end')
  assert.equal(graphReachable(plan(moved.d)).size, 4)
  d.nodes[c].deps = [b]
  assert.throws(() => moveRows101(d, b, c), /입력/)
})
test('101 · Grouping is optional and never rewrites the execution path; cross-stage or circular moves are refused', () => {
  const d = blank()
  const last = appendRows101(d, ['입력', '확인'])
  appendRows101(d, ['수집', '저장'], { from: last, stage: '결과 정리' })
  const p = plan(d),
    f = graph(p)
  assert.equal(graphReachable(p).size, 4)
  assert.equal(layout101(f).groups.length, 1)
  assert.throws(() => moveRows101(d, ids(d)[1], ids(d)[2]), /다른 단계/)
  const first = ids(d)[0],
    tail = ids(d).at(-1)
  assert.throws(() => control100(structuredClone(d), tail, first), /순환/)
})
function checkGeometry(f, width, editing, expand) {
  const L = layout101(f, { width, editing, expand })
  assert.equal(L.tasks.size, f.jobs.length)
  assert.equal(
    L.edges.length,
    f.jobs.reduce((n, x) => n + new Set(x.job.exits.map((e) => e.to).filter(Boolean)).size, 0),
  )
  const stops = new Set(),
    starts = new Set()
  for (const e of L.edges) {
    const src = L.tasks.get(e.from),
      dst = L.tasks.get(e.to)
    assert.ok(src.y < e.sy && e.sy < src.y + src.h)
    assert.ok(dst.y < e.ty && e.ty < dst.y + dst.h)
    assert.ok(e.ty > e.sy)
    assert.ok(e.rail > e.x + 9 && e.rail < width - 4)
    assert.ok(!arc101(e.x, e.sy, e.ty, e.rail).includes('NaN'))
    assert.ok(!stops.has(e.ty) && !starts.has(e.sy))
    stops.add(e.ty)
    starts.add(e.sy)
    for (const a of L.edges) if (a !== e && e.lane === a.lane) assert.ok(e.ty < a.sy || a.ty < e.sy)
  }
  for (let j = 1; j < L.items.length; j++) assert.equal(L.items[j - 1].y + L.items[j - 1].h, L.items[j].y)
}
test('101 · All seven procedures × 7 widths × read/edit × expanded/compact. Every exit terminates on its own row and no shared lane overlaps', () => {
  for (const book of seed.books) {
    const f = graph(plan(init100(book.published)))
    for (const w of [320, 375, 430, 520, 662, 850, 1120])
      for (const e of [false, true]) for (const open of [false, true]) checkGeometry(f, w, e, open)
  }
})
test('101 · Long GSOP, 64 tasks in eight stages with nested short/long detours are continuous', () => {
  const d = blank()
  let last = ''
  for (let i = 1; i <= 8; i++)
    last = appendRows101(
      d,
      Array.from({ length: 8 }, (_, n) => i + '-' + n),
      { from: last, stage: i + '단계' },
    )
  const all = ids(d)
  const f = graph(plan(d))
  assert.equal(f.jobs.length, 64)
  assert.equal(f.stages.length, 8)
  assert.equal(graphReachable(plan(d)).size, 64)
  for (let i = 0; i < 16; i++) forkRows101(d, all[i * 3], { ...opts, skip: true })
  const p = plan(d)
  assert.equal(p.steps.length, 80)
  assert.equal(graphReachable(p).size, 80)
  for (const w of [340, 512, 720, 990]) checkGeometry(graph(p), w, true, true)
})
