import test from 'node:test'
import assert from 'node:assert/strict'
import { applySpec, inspectText } from '../src/features/tools/import109.js'
import { read108, prepare109 } from '../src/features/tools/request109.js'
import { preview109, requestJSON, requestHTTP } from '../src/features/tools/views109.js'

const source = {
  openapi: '3.1.0',
  servers: [{ url: 'https://assets.example.test' }],
  components: {
    securitySchemes: {
      primary: { type: 'http', scheme: 'bearer' },
      personal: { type: 'apiKey', in: 'header', name: 'X-Portal-Key' },
    },
    schemas: {
      upload: {
        type: 'object',
        properties: {
          doc: { type: 'string', format: 'binary' },
          params: { type: 'string', description: 'JSON string', example: '{"flag":true}' },
          metadata: { type: 'object', example: { region: 'seoul' } },
          wait: { type: 'number', example: 60 },
        },
      },
    },
  },
  paths: {
    '/upload': {
      post: {
        security: [{ primary: [], personal: [] }],
        parameters: [
          { in: 'header', name: 'X-Portal-Key', schema: { type: 'string' }, example: 'private-example' },
          { in: 'header', name: 'X-Source', example: 'client' },
        ],
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: { $ref: '#/components/schemas/upload' },
              encoding: {
                doc: { contentType: 'application/pdf' },
                metadata: { contentType: 'application/json' },
              },
            },
            'application/json': { schema: { type: 'object', example: { named: 'x' } } },
          },
        },
      },
    },
  },
}
const op = () => inspectText(JSON.stringify(source)).operations[0]
const draft = () => applySpec(op(), 0, 'Authorization')
const grant = (d) => ({
  ...read108(d),
  ready: true,
  read: true,
  id: 'example',
  kind: 'service',
  header: 'Authorization',
  scheme: 'bearer',
  personal_headers: ['X-Portal-Key'],
  extra_headers: ['X-Portal-Key'],
})
const file = [{ name: 'a.pdf', size: 10 }]

test('import keeps public examples, never imports security values or grants access', () => {
  const d = draft()
  assert.equal(JSON.stringify(d).includes('private-example'), false)
  assert.deepEqual(d.serviceHint, { header: 'Authorization', scheme: 'bearer' })
  assert.deepEqual(d.personalHints, ['X-Portal-Key'])
  const g = grant(d)
  assert.throws(() => prepare109(d, null, { ...g, scheme: 'raw' }, null, file), /서비스 인증/)
  assert.throws(() => prepare109(d, null, { ...g, personal_headers: [] }, null, file), /개인 토큰/)
  assert.throws(() => prepare109(d, null, { ...g, personal_ready: false }, null, file), /개인 인증/)
  const plan = prepare109(d, null, g, null, file)
  assert.equal(plan.headers['X-Source'], 'client')
  assert.equal(plan.op.request_settings.file_parts[0].content_type, 'application/pdf')
  assert.equal(plan.op.request_settings.form.find((x) => x.key === 'metadata').part, true)
  assert.equal(plan.op.request_settings.form.find((x) => x.key === 'params').part, undefined)
})
test('request display distinguishes JSON text, a JSON part and file metadata', () => {
  const d = draft(),
    g = grant(d)
  const view = preview109(d, read108(d), g, file)
  const { body, headers } = JSON.parse(requestJSON(view))
  assert.equal(headers.Authorization, 'Bearer ••••••••')
  assert.equal(headers['X-Portal-Key'], '••••••••')
  assert.deepEqual(body, {
    doc: { filename: 'a.pdf' },
    params: '{"flag":true}',
    metadata: { region: 'seoul' },
    wait: '60',
  })
  const http = requestHTTP(view)
  assert.match(http, /multipart\/form-data; boundary=EES-Preview/)
  assert.match(http, /Content-Type: application\/pdf/)
  assert.match(http, /name="metadata"\r\nContent-Type: application\/json/)
  assert.doesNotMatch(http, /name="params"\r\nContent-Type: application\/json/)
  const b = applySpec(op(), 1, 'Authorization')
  assert.equal(b.bodyType, 'json')
  assert.deepEqual(JSON.parse(requestJSON(preview109(b, read108(b), g))).body, { named: 'x' })
})
test('invalid documents, credentials, expensive references and duplicate keys fail locally', () => {
  for (const text of [
    'openapi: 3.0.1\nopenapi: 3.0.3',
    '{"openapi":"3.0.3","paths":{},"__proto__":{}}',
    'openapi: 3.1.0\nservers: &a [*a]',
    JSON.stringify({ ...source, password: 'forbidden' }),
    JSON.stringify({ ...source, openapi: '2.0' }),
    'x'.repeat(1750001),
  ])
    assert.throws(() => inspectText(text))
})
test('a supplied API path and required query become editable execution parameters', () => {
  const path = {
    get: {
      parameters: [
        { name: 'n', in: 'query', required: true },
        { name: 'id', in: 'path', example: 'ABC' },
      ],
    },
  }
  const doc = JSON.stringify({ ...source, paths: { '/assets/{id}': path } })
  const d = applySpec(inspectText(doc).operations[0])
  const info = read108(d)
  assert.deepEqual(
    info.entries.map((p) => [p.key, p.value, p.variable]),
    [
      ['id', 'ABC', true],
      ['n', '', true],
    ],
  )
  assert.throws(() => prepare109(d, null, grant(d)), /값을 입력/)
})
