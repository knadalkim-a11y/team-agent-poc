import test from 'node:test'
import assert from 'node:assert/strict'
import { applySpec, inspectText } from '../src/features/tools/import109.js'
import { changeField109, editJson109, fieldRows109 } from '../src/features/tools/jsonBody109.js'
import { bodyPatch109, switchBody109 } from '../src/features/tools/requestBody109.js'
import { execute109, initial109, prepare109, read108, wire109 } from '../src/features/tools/request109.js'
import { preview109, requestHTTP, requestJSON } from '../src/features/tools/views109.js'

const byte = { type: 'string', format: 'byte', example: 'TkVWRVJfSU1QT1JUX01F' }
const request = (schema, version = '3.1.0', method = 'post') => {
  const doc = {
    openapi: version,
    servers: [{ url: 'https://assets.example.test' }],
    components: { schemas: { file: byte } },
    paths: {
      '/read': {
        [method]: { requestBody: { required: true, content: { 'application/json': { schema } } } },
      },
    },
  }
  return applySpec(inspectText(JSON.stringify(doc)).operations[0])
}
const file = { name: '시험.pdf', size: 3, arrayBuffer: async () => new Uint8Array([0, 1, 255]).buffer }
const files = [file]
const route = (d) => ({ ...read108(d), ready: true, read: true, id: 'example', kind: 'none' })
const plan = (d, selected = files, current = null) => prepare109(d, current, route(d), null, selected)
function change(d, label, patch) {
  const [field] = d.bodyItems
  const row = fieldRows109(field).find((r) => r.label === label)
  assert.ok(row)
  Object.assign(d, bodyPatch109([changeField109(field, row, patch)], 'json', d.bodyMode))
}
function raw(d, value) {
  Object.assign(d, bodyPatch109([editJson109(d.bodyItems[0], value)], 'json', d.bodyMode))
}
test('OpenAPI 3.0 byte 파일과 일반 입력은 서로 다른 null 슬롯으로 저장하고 파일은 매번 새로 선택한다', async () => {
  const d = request(
    {
      type: 'object',
      required: ['data', 'period'],
      properties: {
        data: {
          type: 'object',
          required: ['encoded'],
          properties: { encoded: { $ref: '#/components/schemas/file' } },
        },
        period: { type: 'integer', example: 3 },
      },
    },
    '3.0.3',
  )
  assert.equal(d.bodyType, 'jsonfile')
  assert.ok(!JSON.stringify(d).includes(byte.example))
  assert.deepEqual(
    fieldRows109(d.bodyItems[0]).map((r) => [r.label, r.source]),
    [
      ['data.encoded', 'file'],
      ['period', 'user'],
    ],
  )
  const r = plan(d)
  const s = r.op.request_settings
  assert.deepEqual(s.json_files, [{ path: ['data', 'encoded'] }])
  assert.deepEqual(
    s.bindings.map((b) => b.path),
    [['period']],
  )
  assert.deepEqual(JSON.parse(s.json), { data: { encoded: null }, period: null })
  assert.equal(r.headers['Content-Type'], 'application/json')
  assert.equal(s.file_parts.length, 1)
  assert.ok(!JSON.stringify(r.op).includes(file.name))
  assert.match(wire109(r), /Base64 · 시험.pdf/)
  const view = preview109(d, read108(d), route(d), files)
  assert.match(requestHTTP(view), /application\/json/)
  assert.equal(JSON.parse(requestJSON(view)).body.data.encoded, '[Base64 · 시험.pdf]')
  const server = {
    inspection: {
      request: {
        method: 'POST',
        url: r.op.url,
        headers: { 'Content-Type': 'application/json' },
        files: [file],
        body: { data: { encoded: null }, period: 3 },
        json_files: s.json_files,
      },
    },
  }
  assert.equal(
    JSON.parse(requestJSON(preview109(d, read108(d), route(d), files, server))).body.data.encoded,
    '[Base64 · 시험.pdf]',
  )
  const reopened = initial109(r.op)
  assert.equal(reopened.bodyType, 'jsonfile')
  assert.throws(() => plan(reopened), /이번 시험/)
  change(reopened, 'period', { raw: '12' })
  assert.deepEqual(plan(reopened, files, r.op).op.request_settings, s)
  const calls = []
  const bridge = {
    call: async (...args) => {
      calls.push(args)
      return { result: { status: 'succeeded', http_status: 200, observed: { status: 'ok' } } }
    },
  }
  await execute109(d, null, route(d), null, bridge, { apis: [] }, files)
  const [[endpoint, probe]] = calls
  assert.equal(endpoint, 'file-probe')
  assert.equal(probe.confirm_file, true)
  assert.equal(probe.content, 'AAH/')
  assert.ok(!JSON.stringify(probe.api).includes('AAH/'))
})
test('JSON Base64 파일은 조회 전용 POST와 정확한 개수로 제한하며 명세에 없는 일반 문자열도 직접 지정한다', () => {
  const d = request({
    type: 'object',
    required: ['payload'],
    properties: { payload: { type: 'string', example: 'normal' } },
  })
  assert.equal(d.bodyType, 'json')
  change(d, 'payload', { source: 'file' })
  assert.equal(d.bodyType, 'jsonfile')
  assert.throws(() => prepare109(d, null, { ...route(d), read: false }, null, files), /조회 전용/)
  assert.throws(() => plan(d, []), /첨부/)
  assert.throws(() => plan(d, [file, file]), /하나씩/)
  assert.deepEqual(plan(d).op.request_settings.json_files, [{ path: ['payload'] }])
  raw(d, '{"payload":"must not be sent as a file"}')
  assert.throws(() => plan(d), /null/)
  change(d, 'payload', { source: 'user' })
  assert.equal(d.bodyType, 'json')
  change(d, 'payload', { raw: '"normal"' })
  assert.equal(plan(d, null).op.request_settings.json_files, undefined)
  const write = request(
    { type: 'object', required: ['payload'], properties: { payload: byte } },
    '3.0.3',
    'put',
  )
  assert.equal(write.bodyType, 'json')
  assert.ok(!JSON.stringify(write).includes(byte.example))
})
test('OpenAPI 3.1 contentEncoding, 선택 파일 생략과 전송 형식 전환, 루트 Base64를 구분한다', () => {
  const schema = { type: 'string', contentEncoding: 'base64', contentMediaType: 'application/pdf' }
  const d = request({ type: 'object', properties: { optional: schema } })
  assert.equal(d.bodyType, 'json')
  assert.ok(fieldRows109(d.bodyItems[0])[0].file)
  assert.equal(plan(d, null).op.request_settings.json_files, undefined)
  change(d, 'optional', { source: 'file' })
  assert.deepEqual(plan(d).op.request_settings.json_files, [{ path: ['optional'] }])
  Object.assign(d, switchBody109(d, 'binary'))
  assert.equal(plan(d).op.request_settings.body_type, 'binary')
  Object.assign(d, switchBody109(d, 'json'))
  assert.equal(d.bodyType, 'jsonfile')
  change(d, 'optional', { source: 'omit' })
  assert.equal(plan(d, null).op.request_settings.json, '{}')
  const root = request(schema)
  const { op } = plan(root)
  assert.equal(op.request_settings.json, 'null')
  assert.deepEqual(op.request_settings.json_files, [{ path: [] }])
  assert.deepEqual(plan(initial109(op), files, op).op.request_settings, op.request_settings)
})
test('배열의 Base64 파일 위치를 숫자 인덱스로 구분하고 원문에서 추가·삭제해도 첨부 개수를 재검증한다', () => {
  const d = request({
    type: 'object',
    required: ['docs'],
    properties: { docs: { type: 'array', items: byte, example: [] } },
  })
  assert.deepEqual(plan(d).op.request_settings.json_files, [{ path: ['docs', 0] }])
  raw(d, '{"docs":[null,null]}')
  assert.throws(() => plan(d), /하나씩/)
  const selected = [file, { ...file, name: '다음.pdf' }]
  const { op } = plan(d, selected)
  assert.deepEqual(op.request_settings.json_files, [{ path: ['docs', 0] }, { path: ['docs', 1] }])
  assert.deepEqual(plan(initial109(op), selected, op).op.request_settings, op.request_settings)
  raw(d, '{"docs":[null]}')
  assert.throws(() => plan(d, selected), /하나씩/)
  assert.deepEqual(plan(d).op.request_settings.json_files, [{ path: ['docs', 0] }])
})
test('명세서의 Base64 배열에서 허용된 개수만큼 선택하고 줄인 파일 칸도 다시 추가할 수 있다', () => {
  const array = { type: 'array', items: byte, minItems: 2, maxItems: 3 }
  const d = request(array)
  const two = [file, { ...file, name: 'second.pdf' }]
  const three = [...two, { ...file, name: 'last.pdf' }]
  assert.equal(plan(d, two).op.request_settings.json_files.length, 2)
  change(d, '[0]', { fileCount: 3 })
  assert.equal(plan(d, three).op.request_settings.json_files.length, 3)
  change(d, '[0]', { fileCount: 2 })
  change(d, '[0]', { fileCount: 3 })
  assert.equal(plan(d, three).op.request_settings.json_files.length, 3)
  raw(d, '[null]')
  assert.throws(() => plan(d), /파일 수/)
})
test('저장한 JSON 파일 배열은 원 명세가 없어도 저장된 개수로 고정한다', () => {
  const d = request({
    type: 'object',
    required: ['docs'],
    properties: { docs: { type: 'array', items: byte, minItems: 2, maxItems: 2 } },
  })
  const two = [file, { ...file, name: 'second.pdf' }]
  const { op } = plan(d, two)
  const reopened = initial109(op)
  assert.deepEqual(fieldRows109(reopened.bodyItems[0])[0].fileCount, { min: 2, max: 2 })
  assert.deepEqual(plan(reopened, two, op).op.request_settings, op.request_settings)
  assert.throws(() => change(reopened, 'docs[0]', { fileCount: 1 }), /파일 수/)
  for (const selected of [[file], [...two, { ...file, name: 'third.pdf' }]]) {
    raw(reopened, JSON.stringify({ docs: selected.map(() => null) }))
    assert.throws(() => plan(reopened, selected, op), /파일 수/)
  }
})
test('선택 파일 배열은 처음에 생략하고 선택할 때 최소 개수를 채우며 다른 JSON 항목은 그대로 둔다', () => {
  const d = request({
    type: 'object',
    properties: {
      docs: { type: 'array', items: byte, minItems: 2 },
      site: { type: 'string', default: 'north' },
    },
  })
  assert.deepEqual(JSON.parse(plan(d, null).op.request_settings.json), { site: 'north' })
  change(d, 'docs[0]', { source: 'file' })
  assert.equal(plan(d, [file, { ...file, name: 'other.pdf' }]).op.request_settings.json_files.length, 2)
  change(d, 'docs[0]', { source: 'omit' })
  assert.deepEqual(JSON.parse(plan(d, null).op.request_settings.json), { site: 'north' })
})

test('OpenAPI 3.1 identifies a raw upload or file part from its media type without format: binary', () => {
  const read = (content) =>
    inspectText(
      JSON.stringify({
        openapi: '3.1.0',
        servers: [{ url: 'https://assets.example.test' }],
        paths: { '/read': { post: { requestBody: { required: true, content } } } },
      }),
    ).operations[0].bodies[0]
  const raw = read({ 'application/pdf': {} })
  assert.equal(raw.format, 'binary')
  assert.equal(raw.fields[0].content_type, 'application/pdf')
  const multi = read({
    'multipart/form-data': {
      schema: {
        type: 'object',
        properties: { report: {}, photo: { contentMediaType: 'image/png' }, note: { type: 'string' } },
      },
      encoding: { report: { contentType: 'application/pdf' } },
    },
  })
  assert.deepEqual(
    multi.fields.map((f) => [f.name, f.type, f.content_type]),
    [
      ['report', 'file', 'application/pdf'],
      ['photo', 'file', 'image/png'],
      ['note', 'text', undefined],
    ],
  )
  assert.equal(read({ 'text/csv': { schema: { type: 'string', example: 'a,b' } } }).format, 'text')
})
