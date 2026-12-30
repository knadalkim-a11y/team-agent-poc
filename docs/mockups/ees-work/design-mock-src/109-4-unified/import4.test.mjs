import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inspectText, applySpec } from './import4.mjs'
import { readSpec } from './readSpec.mjs'
import { compile, echo } from './request4.mjs'
const yaml = readFileSync(new URL('./upload-example.yaml', import.meta.url), 'utf8')

test('paste accepts equivalent YAML and JSON, creates no credential or sample file', () => {
  const op = inspectText(yaml).operations[0]
  assert.deepEqual(inspectText(JSON.stringify(readSpec(yaml))).operations[0], op)
  const d = applySpec(op)
  assert.equal(d.format, 'multi')
  assert.equal(d.headers[0].value, '')
  assert.deepEqual(
    compile(d).pending.map((x) => x.action),
    ['토큰 선택', '시험 파일 선택'],
  )
  d.headers[0].value = 'portal'
  d.multi[0].value = 'sample.txt'
  const r = compile(d)
  assert.deepEqual(r.errors, {})
  assert.deepEqual(JSON.parse(echo(r)).form, { params: '{}', timeoutSeconds: '60' })
  d.multi[2].value = ''
  assert.deepEqual(JSON.parse(echo(compile(d))).form, { params: '{}' })
})

test('query and path values are encoded once and optional blank parameters stay out', () => {
  const { operations } = inspectText(
    JSON.stringify({
      openapi: '3.1.0',
      servers: [{ url: 'https://api.example.test' }],
      paths: {
        '/items/{id}': {
          get: {
            parameters: [
              { in: 'path', name: 'id', schema: { type: 'string' } },
              { in: 'query', name: 'q', schema: { type: 'string' } },
              { in: 'query', name: 'limit', schema: { type: 'integer' } },
            ],
          },
        },
      },
    }),
  )
  const d = applySpec(operations[0])
  assert.ok(compile(d).errors[d.parameters[0].id])
  d.parameters[0].value = 'a/b'
  d.parameters[1].value = 'A & B'
  assert.equal(compile(d).address, 'https://api.example.test/items/a%2Fb?q=A%20%26%20B')
})

test('multiple body alternatives maintain separate data', () => {
  const data = {
    openapi: '3.0.3',
    servers: [{ url: 'https://api.example.test' }],
    paths: {
      '/test': {
        post: {
          requestBody: {
            content: {
              'application/json': { example: { enabled: false } },
              'text/plain': { example: 'hello' },
            },
          },
        },
      },
    },
  }
  const d = applySpec(inspectText(JSON.stringify(data)).operations[0], 1)
  assert.equal(compile(d).content, 'hello')
  d.format = 'json'
  assert.deepEqual(JSON.parse(compile(d).content), { enabled: false })
})
