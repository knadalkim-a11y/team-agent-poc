import test from 'node:test'
import assert from 'node:assert/strict'
import { parseParams, renderParams, indentParams } from './paramDraft.js'

test('nested values, numeric indexes and empty containers', () => {
  const src = '{"filters":{"n":0,"active":false},"rows":[{"code":"한글"},{"code":""},null,[],{}]}'
  const { template, leaves } = parseParams(src)
  assert.deepEqual(leaves, [
    { path: ['filters', 'n'], type: 'number', value: 0 },
    { path: ['filters', 'active'], type: 'boolean', value: false },
    { path: ['rows', 0, 'code'], type: 'string', value: '한글' },
    { path: ['rows', 1, 'code'], type: 'string', value: '' },
    { path: ['rows', 2], type: 'null', value: null },
  ])
  const output = renderParams(template, [
    { path: ['rows', 0, 'code'], value: '이름 "파일"\n\\' },
    { path: ['filters', 'n'], value: -1.5 },
    { path: ['filters', 'active'], value: true },
  ])
  assert.deepEqual(JSON.parse(output), {
    filters: { n: -1.5, active: true },
    rows: [{ code: '이름 "파일"\n\\' }, { code: '' }, null, [], {}],
  })
  assert.equal(renderParams(template), src)
  assert.deepEqual(template, JSON.parse(src))
})

test('source order, escapes, punctuation and untouched literals survive', () => {
  const src = String.raw`[{"20":1.00e+3,"1":"key\\\": [ }", "a.b":{"":true}},{"1":-0}]`
  const { template, leaves } = parseParams(src)
  assert.deepEqual(
    leaves.map((l) => l.path),
    [
      [0, '20'],
      [0, '1'],
      [0, 'a.b', ''],
      [1, '1'],
    ],
  )
  assert.equal(
    renderParams(template, [{ path: [0, 'a.b', ''], value: false }]),
    src.replace('true', 'false'),
  )
  assert.equal(renderParams(template, []), src)
  for (const text of ['{}', '[]', '[[],{}]']) assert.equal(renderParams(parseParams(text).template), text)
})

test('replacing with zero, false, null and an empty string preserves types', () => {
  const { template } = parseParams('[1,true,null,"x"]')
  const updates = [0, false, null, ''].map((value, i) => ({ path: [i], value }))
  assert.equal(renderParams(template, updates), '[0,false,null,""]')
  assert.equal(renderParams(structuredClone(template), updates), '[0,false,null,""]')
  for (const [path, value] of [
    [[1], 0],
    [[2], ''],
    [[0], NaN],
    [[0], Infinity],
    [['0'], 0],
    [[4], 0],
  ])
    assert.throws(() => renderParams(template, [{ path, value }]), /확인|자료형/)
})

test('bad JSON, primitive bodies, unsafe names and decoded duplicate names are rejected', () => {
  for (const s of ['', '{oops}', '[1,]', '{"x":undefined}']) assert.throws(() => parseParams(s), /형식/)
  for (const s of ['null', 'false', '123', '"안녕"']) assert.throws(() => parseParams(s), /객체/)
  for (const key of ['__proto__', 'constructor', 'prototype'])
    assert.throws(() => parseParams(JSON.stringify([{ [key]: 1 }])), /안전/)
  for (const s of ['{"k":1,"k":[1]}', String.raw`[{"name":{},"na\u006de":false}]`])
    assert.throws(() => parseParams(s), /중복/)
})

test('indentation keeps the original keys, punctuation, strings and exact numeric literals', () => {
  const src = '{"30":9223372036854775807,"2":[{},[],1.00e+3,{"a":"[,:]"}]}'
  const indented = indentParams(src)
  assert.equal(indented.replace(/\s/g, ''), src)
  assert.equal(indentParams(indented), indented)
  assert.deepEqual(JSON.parse(indented), JSON.parse(src))
})
