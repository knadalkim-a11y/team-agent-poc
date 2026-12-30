import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspectText, applySpec } from '../src/features/tools/import109.js'
import { initial109, prepare109, receive109 } from '../src/features/tools/request109.js'
import { pathLabel, setResponseRule } from '../src/features/tools/responseFiles113.js'
import { openTable } from '../src/shared/files.js'

const origin = 'https://docs.example.test'
const route = { id: 'docs', kind: 'none', ready: true, origin, path: '/export', method: 'GET' }
const read = (responses, components = {}, other = {}) =>
  inspectText(
    JSON.stringify({
      openapi: '3.1.0',
      servers: [{ url: origin }],
      paths: { '/export': { get: { responses, ...other } } },
      components,
    }),
  ).operations[0]
const response = (schema) => ({ content: { 'application/json': { schema } } })

test('요청에 파일이 없어도 성공 응답의 내부 참조와 배열을 읽고 예시는 남기지 않는다', () => {
  const components = {
    schemas: {
      File: {
        allOf: [
          { properties: { fileName: { type: 'string' } } },
          {
            properties: {
              fileData: {
                type: 'string',
                contentEncoding: 'base64',
                contentMediaType: 'application/pdf',
                example: 'DO_NOT_STORE',
              },
              access_token: { type: 'string', format: 'byte' },
              ignored: { type: 'string', format: 'byte', writeOnly: true },
            },
          },
        ],
      },
    },
    responses: {
      Export: response({
        properties: { files: { type: 'array', items: { $ref: '#/components/schemas/File' } } },
      }),
    },
  }
  const op = read(
    { 200: { $ref: '#/components/responses/Export' }, 400: response({ format: 'byte' }) },
    components,
  )
  const draft = applySpec(op)
  const rule = {
    kind: 'base64',
    path: ['files', '*', 'fileData'],
    name_path: ['files', '*', 'fileName'],
    media_type: 'application/pdf',
  }
  assert.deepEqual(draft.responseFiles, [rule])
  assert.equal(pathLabel(rule.path), 'files[].fileData')
  assert.ok(!JSON.stringify(draft).includes('DO_NOT_STORE'))
  const plan = prepare109(draft, null, route)
  assert.deepEqual(plan.op.response_files, [rule])
  const saved = receive109(
    plan,
    { status: 'succeeded', http_status: 200, observed: { status: 'ready' } },
    null,
    { apis: [] },
  ).op
  assert.deepEqual(initial109(saved).responseFiles, [rule])
  assert.deepEqual(setResponseRule([rule], rule, false), [])
})
test('OpenAPI 3.0 byte, 3.1 root base64, several success content types and custom Accept are independent', () => {
  const root = { kind: 'base64', path: [] }
  const rules = read({
    200: response({ type: 'string', format: 'byte' }),
    201: response({ type: 'string', contentEncoding: 'base64' }),
    '2XX': { content: { 'application/pdf': {}, 'multipart/mixed': {} } },
  })
  assert.deepEqual(rules.responseFiles, [
    root,
    { kind: 'binary', media_type: 'application/pdf' },
    { kind: 'multipart', media_type: 'multipart/mixed' },
  ])
  assert.equal(rules.headers[0].value, 'application/json, application/pdf, multipart/mixed')
  const explicit = read(
    { 200: { content: { 'application/octet-stream': {} } } },
    {},
    { parameters: [{ in: 'header', name: 'Accept', example: '*/*', schema: { type: 'string' } }] },
  )
  assert.deepEqual(
    explicit.headers.map((h) => h.value),
    ['*/*'],
  )
})
test('plain JSON, strings, URLs, errors, unsupported and external references do not set file mode', () => {
  const op = read({
    200: response({ properties: { fileData: { type: 'string' }, downloadURL: { format: 'uri' } } }),
    204: response({ format: 'byte' }),
    201: { $ref: 'https://example.test/external' },
    default: { content: { 'application/pdf': {} } },
    401: response({ format: 'byte' }),
  })
  assert.equal(op.responseFiles, undefined)
  assert.equal(applySpec(op).responseFiles, undefined)
  assert.ok(op.warnings.some((x) => x.includes('외부 참조')))
})

test('mixed success responses preserve ordinary and custom MIME types in Accept', () => {
  const op = read({
    200: { content: { 'application/vnd.test+json': {}, 'application/pdf': {}, 'application/json': {} } },
    401: { content: { 'text/html': {} } },
  })
  assert.equal(op.headers[0].value, 'application/vnd.test+json, application/pdf, application/json')
})

test('response preview samples a long CSV without relaxing the workflow input limit', async () => {
  const csv = new File(['key,value\n' + 'a,1\n'.repeat(1100)], 'report.csv')
  const preview = await openTable(csv, { preview: true })
  assert.equal(preview.sheets[0].rows.length, 100)
  await assert.rejects(openTable(csv), /500행/)
})
