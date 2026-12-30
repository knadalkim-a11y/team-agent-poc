import { inspectOpenApi } from './openapi4.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const doc = (op, extras = {}) => ({ openapi: '3.1.0', paths: { '/upload': { post: op } }, ...extras })
const body = (mime, schema) => ({ requestBody: { required: true, content: { [mime]: { schema } } } })
const inspect = (d) => inspectOpenApi(d).operations[0]

test('3.0 multipart, refs, required, JSON string vs JSON part, no token import', () => {
  const d = doc(
    { requestBody: { $ref: '#/components/requestBodies/Input' } },
    {
      openapi: '3.0.3',
      info: { title: '문서 등록' },
      servers: [{ url: 'https://api.example.test/{v}/', variables: { v: { default: 'v1' } } }],
      security: [{ portal: [] }],
      components: {
        securitySchemes: {
          portal: { type: 'apiKey', in: 'header', name: 'X-Pygw-Secret-Dbgw', example: 'do-not-copy' },
        },
        requestBodies: {
          Input: body('multipart/form-data', { $ref: '#/components/schemas/Payload' }).requestBody,
        },
        schemas: {
          Payload: {
            type: 'object',
            required: ['file', 'metadata'],
            properties: {
              file: { type: 'string', format: 'binary', example: 'do-not-copy' },
              metadata: { type: 'string', description: 'JSON 문자열', example: '{"id":123}' },
              secondary: { type: 'string', example: '{"extra":"ok"}' },
              empty: { type: 'string', description: 'JSON string' },
              info: { type: 'object', properties: { ok: { type: 'boolean', default: false } } },
              timeoutSeconds: { type: 'integer', default: 60 },
            },
          },
        },
      },
    },
  )
  const before = JSON.stringify(d)
  const op = inspect(d)
  assert.equal(inspectOpenApi(d).title, '문서 등록')
  assert.equal(before, JSON.stringify(d))
  assert.equal(op.url, 'https://api.example.test/v1/upload')
  assert.deepEqual(op.headers, [
    { name: 'X-Pygw-Secret-Dbgw', token: true, bearer: false, value: '', required: true },
  ])
  assert.equal(op.bodies[0].format, 'multi')
  assert.deepEqual(
    op.bodies[0].fields.map((f) => [f.name, f.type, f.value, f.required]),
    [
      ['file', 'file', '', true],
      ['metadata', 'json', '{"id":123}', true],
      ['secondary', 'json', '{"extra":"ok"}', false],
      ['empty', 'json', '{}', false],
      ['info', 'part', '{"ok":false}', false],
      ['timeoutSeconds', 'text', '60', false],
    ],
  )
  assert.ok(!JSON.stringify(op).includes('do-not-copy'))
})
test('3.1 parameters, operation override, bearer, relative server, alternative bodies', () => {
  const d = doc(
    {},
    {
      paths: {
        '/r/{id}': {
          parameters: [
            { in: 'path', name: 'id', schema: { type: 'integer', example: 55 } },
            { in: 'query', name: 'q', example: 'old' },
          ],
          get: { security: [], parameters: [{ in: 'query', name: 'q', example: 'new' }] },
          patch: {
            summary: '수정',
            servers: [{ url: '/v2' }],
            parameters: [{ in: 'header', name: 'X-Trace', schema: { default: 'abc' } }],
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    allOf: [
                      { $ref: '#/components/schemas/T~1X' },
                      { properties: { n: { type: 'integer' } } },
                    ],
                  },
                },
                'application/octet-stream': {},
                'application/x-www-form-urlencoded': {
                  schema: { properties: { n: { type: 'integer', default: 3 } } },
                },
                'text/plain': { example: 'memo' },
                'application/xml': {},
              },
            },
          },
        },
      },
      security: [{ auth: [] }],
      components: {
        securitySchemes: { auth: { type: 'http', scheme: 'bearer' } },
        schemas: { 'T/X': { properties: { enabled: { type: 'boolean', example: true } } } },
      },
    },
  )
  const [a, b] = inspectOpenApi(d).operations
  assert.deepEqual(a.headers, [])
  assert.equal(a.url, '/r/{id}')
  assert.deepEqual(
    a.parameters.map((p) => p.value),
    ['55', 'new'],
  )
  assert.equal(a.parameters[0].required, true)
  assert.deepEqual(a.bodies, [{ format: 'none', fields: [] }])
  assert.notEqual(a.id, b.id)
  assert.equal(b.url, '/v2/r/{id}')
  assert.equal(b.headers[1].bearer, true)
  assert.equal(b.headers[0].value, 'abc')
  assert.deepEqual(
    b.bodies.map((x) => x.format),
    ['json', 'binary', 'url', 'text'],
  )
  assert.deepEqual(JSON.parse(b.bodies[0].fields[0].value), { enabled: true, n: 0 })
  assert.equal(b.bodies[2].fields[0].value, '3')
  assert.equal(b.bodies[3].fields[0].value, 'memo')
  assert.ok(b.warnings.length)
})
test('external and cyclic refs, secrets, password schema', () => {
  const op = inspect(
    doc(
      {
        ...body('application/json', {
          properties: {
            nested: { $ref: '#/components/schemas/T' },
            other: { $ref: 'https://invalid.example.test/schema' },
            secret: { default: 'hidden' },
            login: { type: 'string', format: 'password', example: 'hidden' },
            value: { example: 'Bearer hidden' },
          },
        }),
        parameters: [
          { in: 'header', name: 'X-Token', example: 'hidden' },
          { in: 'query', name: 'apiKey', example: 'hidden' },
        ],
      },
      {
        components: { schemas: { T: { $ref: '#/components/schemas/T' } } },
        servers: [{ url: 'https://user:hidden@example.test' }],
      },
    ),
  )
  assert.ok(!JSON.stringify(op).includes('hidden'))
  assert.ok(op.warnings.some((w) => w.includes('외부')))
  assert.ok(op.warnings.some((w) => w.includes('반복')))
})
test('wrong version and unsupported paths', () => {
  assert.throws(() => inspectOpenApi({ swagger: '2.0' }), /OpenAPI/)
  assert.throws(() => inspectOpenApi({ openapi: '3.0.0', paths: { '/x': { head: {} } } }), /GET/)
})
test('3.2 leaves form, query, path and header parameters blank without explicit examples', () => {
  const op = inspect(
    doc(
      {
        parameters: ['query', 'header', 'path'].map((k, i) => ({
          in: k,
          name: 'p' + i,
          schema: { type: 'integer', minimum: 1 },
        })),
        ...body('multipart/form-data', {
          type: 'object',
          properties: {
            timeoutSeconds: { type: 'integer' },
            flag: { type: 'boolean' },
            name: { type: 'string' },
            tags: { type: 'string', enum: ['X', 'Y'] },
            count: { type: 'number', const: 0 },
            exampleFlag: { type: 'boolean', default: false },
          },
        }),
      },
      { openapi: '3.2.0' },
    ),
  )
  assert.deepEqual(
    op.bodies[0].fields.map((f) => f.value),
    ['', '', '', 'X', '0', 'false'],
  )
  assert.ok([...op.parameters, ...op.headers].every((x) => x.value === ''))
  assert.ok(
    inspect(doc(body('application/json', { properties: { x: { type: 'integer' } } }))).warnings.some(
      (w) => w.includes('임시 값'),
    ),
  )
})
