import test from 'node:test'
import assert from 'node:assert/strict'
import { readBindings, composeBindings, choicesFor } from './jsonBindings3.mjs'

test('원문 경로와 순서, 숫자 표기, 빈 객체·배열 유지', () => {
  const text =
    ' { "9": 99999999999999999999, "2": 1e-8, "analysisType":"", "rows":[{"상태":false}], "a.b":null,"a":{"b":0}, "":[], "empty":{} } '
  const model = readBindings(text)
  assert.deepEqual(
    model.rows.map((r) => r.label),
    ['9', '2', 'analysisType', 'rows[0].상태', '["a.b"]', 'a.b'],
  )
  for (const row of model.rows) {
    assert.equal(row.source, 'fixed')
    assert.equal(row.id, JSON.stringify(row.path))
    assert.equal(typeof row.link, 'string')
  }
  assert.equal(composeBindings(model), text)
})

test('같은 경로·자료형에서만 연결 유지, 예시는 전송 시에만 적용', () => {
  const before = readBindings('{"x":"a","y":1,"z":"b"}')
  before.rows[0].source = 'prior'
  before.rows[0].link = 'name'
  before.rows[1].source = 'user'
  before.rows[2].source = 'prior'
  const model = readBindings('{"new":0,"z":false,"y":2,"x":"원문"}', before.rows)
  assert.deepEqual(
    model.rows.map((r) => r.source),
    ['fixed', 'fixed', 'user', 'prior'],
  )
  const choice = choicesFor(model.rows[3]).find((c) => c.id === 'name')
  assert.deepEqual(JSON.parse(composeBindings(model)), { new: 0, z: false, y: 2, x: choice.value })
  assert.equal(model.template.x, '원문')
  assert.equal(model.rows[3].value, '원문')
  model.rows[3].source = 'fixed'
  assert.equal(composeBindings(model), '{"new":0,"z":false,"y":2,"x":"원문"}')
})

test('예시는 같은 자료형에만 제공, null은 고정', () => {
  const model = readBindings('[null,0,true,"x"]')
  assert.deepEqual(choicesFor(model.rows[0]), [])
  for (const row of model.rows.slice(1)) {
    assert.ok(choicesFor(row).length)
    for (const item of choicesFor(row)) {
      assert.match(item.name, /예시/)
      assert.equal(typeof item.value, row.type)
    }
    row.source = 'prior'
  }
  assert.deepEqual(JSON.parse(composeBindings(model)), [null, 3, true, 'A-001'])
  model.rows[1].link = 'name'
  assert.throws(() => composeBindings(model), /이전 작업 결과/)
})

test('입력 문자열과 숫자 토큰을 분리하여 큰 정수, 0, false, 빈값 유지', () => {
  const model = readBindings('[1e+12,{"123":2},"",3,"a",true,0,9007199254740993123]')
  const inputs = {}
  const values = ['한글 "42" \\ +1e2', '9007199254740993124', '', 'false', '0']
  model.rows[1].source = 'prior'
  model.rows.slice(2, 7).forEach((r, i) => {
    r.source = 'user'
    inputs[r.id] = values[i]
  })
  assert.equal(
    composeBindings(model, inputs),
    '[1e+12,{"123":3},' +
      JSON.stringify(values[0]) +
      ',9007199254740993124,"",false,0,9007199254740993123]',
  )
})

test('잘못된 숫자, 불리언, 중복 키 및 위험한 키 거절', () => {
  const model = readBindings('[1,true]')
  for (const row of model.rows) row.source = 'user'
  for (const number of ['', '01', '+1', '1e9999', '1,2']) {
    assert.throws(() => composeBindings(model, { '[0]': number }), /숫자/)
  }
  assert.throws(() => composeBindings(model, { '[0]': '1', '[1]': 'False' }), /true/)
  assert.throws(() => readBindings('{"a":1,"a":0}'), /중복/)
  assert.throws(() => readBindings('{"constructor":0}'), /안전/)
})
