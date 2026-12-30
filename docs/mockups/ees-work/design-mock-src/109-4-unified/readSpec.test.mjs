import test from 'node:test'
import assert from 'node:assert/strict'
import { readSpec } from './readSpec.mjs'

test('JSON and YAML are plain data, with numeric HTTP status keys and local references preserved', () => {
  const spec = {
    openapi: '3.0.3',
    paths: { '/ping': { get: { responses: { 200: { $ref: '#/components/responses/Ok' } } } } },
    sample: [true, false, null, 0, '한글'],
  }
  const yaml = `---
openapi: 3.0.3
paths:
  /ping:
    get:
      responses:
        200:
          $ref: '#/components/responses/Ok'
sample: [true, false, null, 0, 한글]
`
  for (const source of [JSON.stringify(spec), yaml]) {
    const parsed = readSpec(source)
    assert.deepEqual(parsed, spec)
    assert.equal(Object.getPrototypeOf(parsed), Object.prototype)
  }
})

test('reject duplicate keys before materializing, including escaped JSON and coerced keys', () => {
  for (const input of [
    '{"a":1,"a":2}',
    '{"a":1,"\\u0061":2}',
    'a:\n  k: 1\n  k: 2',
    '200: ok\n"200": duplicate',
  ]) {
    assert.throws(() => readSpec(input), /중복/)
  }
})

test('no prototype mutations, alias expansion, merge, tags or parser output', () => {
  for (const input of [
    '{"__proto__":{"polluted":true}}',
    'a:\n  constructor:\n    prototype: {}',
    'a: &a [a]\nb: &b [*a,*a]\nc: [*b,*b]',
    'a: &a [*a]',
    'a: {<<: {b: 2}}',
    'secret: !custom private-example',
    'secret: [private-example',
    'a: 1\n---\nb: 2',
    '[]',
    'a: .nan',
    '',
    null,
  ]) {
    assert.throws(
      () => readSpec(input),
      (error) => /[가-힣]/.test(error.message) && !error.message.includes('private-example'),
    )
  }
  assert.equal({}.polluted, undefined)
})

test('UTF-8 size, depth and node budget', () => {
  assert.throws(() => readSpec('x: ' + '한'.repeat(620000)), /크기/)
  assert.throws(() => readSpec('x: ' + '['.repeat(50) + '0' + ']'.repeat(50)), /깊이/)
  assert.throws(() => readSpec('x: [' + '0,'.repeat(50001) + ']'), /항목/)
})
