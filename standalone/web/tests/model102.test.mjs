import test from 'node:test'
import assert from 'node:assert/strict'
import { blank as create, outline } from '../src/domain/graph/actions.js'
import { project } from '../src/domain/graph/routing.js'
import { graph } from '../src/domain/graph/editor.js'
import { blank100, compile100, rawJobs } from '../src/domain/graph/free100.js'
import { appendRows101, forkRows101 } from '../src/domain/graph/sheet101.js'
import { geometry100, placeLines100 } from '../src/features/canvas100/geometry100.js'
import {
  answer101,
  lesson101,
  parse101,
  request101,
  valueError101,
  renameParam102,
} from '../src/features/tools/http101.js'
const draft = () => blank100({ ...create('EMS'), name: '점검', job_order: 'sequential' })
const model = (d) => graph(project(outline(compile100(d)), []))
test('102 · label changes do not alter a wire key. Renamed keys keep sample and map actual values', () => {
  const op = lesson101('status')
  const original = request101(op, op.values)
  op.inputs[0].label = '설비 관리 번호'
  assert.deepEqual(request101(op, op.values), original)
  const next = renameParam102(renameParam102(op, 0, 'assetId'), 1, 'area')
  const res = request101(next, next.values)
  assert.match(res.url, /\?assetId=EQ-0007$/)
  assert.deepEqual(res.args, { assetId: 'EQ-0007' })
  assert.equal(answer101(next, res.args).state, '이상')
  assert.equal(answer101(next, { assetId: 'EQ-0001', area: 'B' }).state, '정상')
  assert.deepEqual(answer101(next, { assetId: 'EQ-0001', area: 'A' }), [])
  assert.equal(op.inputs[0].name, 'eqId')
  assert(!Object.hasOwn(next.values, 'eqId'))
})
test('102 · a renamed path field changes the template and escapes its value exactly once', () => {
  const op = parse101('https://factory.example.test:8080/get/{eqId}/alarm')
  op.values.eqId = 'A/B+5'
  const next = renameParam102(op, 0, 'assetId')
  assert.equal(next.url, '/get/{assetId}/alarm')
  assert.match(request101(next, next.values).url, /\/get\/A%2FB%2B5\/alarm$/)
})
test('102 · invalid, duplicate or reserved wire key edits keep the value recoverable', () => {
  const op = lesson101('status')
  for (const key of ['', 'line', 'bad key', 'apiKey', '__proto__', 'x.prototype']) {
    const bad = renameParam102(op, 0, key)
    assert(valueError101(bad.inputs[0], bad.values.eqId))
    assert.deepEqual(bad.values, op.values)
    const fixed = renameParam102(bad, 0, 'unitCode')
    assert.equal(fixed.values.unitCode, op.values.eqId)
    assert.equal(valueError101(fixed.inputs[0], fixed.values.unitCode), '')
  }
})
test('102 · real rows can precede an address. Manual labels survive and duplicate inputs are not created', () => {
  const seed = {
    url: '',
    inputs: [{ in: 'query', name: 'cell', label: '검사 위치', required: true, type: 'string' }],
    values: { cell: 'A' },
  }
  const next = parse101('http://cell.example.test/find?cell=B&limit=0', 'GET', seed)
  assert.equal(next.inputs.length, 2)
  assert.equal(next.inputs[0].label, '검사 위치')
  assert.equal(next.inputs[0].required, true)
  assert.deepEqual(next.values, { cell: 'B', limit: '0' })
  assert.equal(parse101('http://cell.example.test/find', 'GET', seed).values.cell, 'A')
})
test('102 · compact 24-task chain does not lose any insert point, including after materializing coordinates', () => {
  const d = draft()
  appendRows101(
    d,
    Array.from({ length: 24 }, (_, i) => '일상 점검 ' + (i + 1)),
  )
  const f = model(d)
  const plain = geometry100({ f, groups: [] })
  const layout = geometry100({
    f,
    groups: [],
    xy: Object.fromEntries(Object.entries(plain.rects).map(([k, { x, y, w }]) => [k, { x, y, w }])),
  })
  const lines = placeLines100(layout)
  assert.equal(lines.length, 23)
  assert(lines.every(({ route: r }) => r.points.length === 2 && r.end.y - r.start.y === 38))
})
test('102 · nested decisions reserve a separate lane and rejoin once, independent of dragged position', () => {
  const d = draft()
  appendRows101(d, ['점검', '기록'])
  const pair = { yes: '고장', no: '정상', aName: '수리', bName: '확인', skip: false, join: true }
  const [id, join] = rawJobs(d).map((i) => i.id)
  forkRows101(d, id, pair)
  forkRows101(d, rawJobs(d)[1].id, { ...pair, aName: '점검 요청', bName: '재시작' })
  const f = model(d)
  const natural = geometry100({ f, groups: [] })
  const moved = geometry100({ f, groups: [], xy: { [id]: { x: -95, y: 25, w: 344 } } })
  assert.equal(natural.byKey[join].incoming.length, 3)
  assert.deepEqual(
    natural.shown.map((e) => e.key),
    moved.shown.map((e) => e.key),
  )
  assert(placeLines100(natural).every((e) => e.route.start.y < e.route.end.y))
})
