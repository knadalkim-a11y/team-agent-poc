import test from 'node:test'
import assert from 'node:assert/strict'
import { initial109, prepare109, read108 } from '../src/features/tools/request109.js'
import { bodyPatch109 } from '../src/features/tools/bodyDraft109.js'
import { changeField109, fieldRows109 } from '../src/features/tools/jsonBody109.js'
import { inspectText, registryDraft114 } from '../src/features/tools/import109.js'
import { preview109, requestJSON } from '../src/features/tools/views109.js'
import {
  changeRequest114,
  changeResponse114,
  requestRows114,
  responseRows114,
  registeredFields114,
} from '../src/features/tools/registry114.js'

const blank = (method = 'POST') => ({
  ...initial109(null, method),
  raw: 'https://api.example.test/check',
})
const route = (d) => ({ ...read108(d), id: 'service', kind: 'none', ready: true, read: true })
function request(d, key, patch) {
  const rows = requestRows114(d, read108(d))
  const row = key && rows.find((r) => r.key === key)
  if (key) assert.ok(row)
  Object.assign(d, changeRequest114(d, rows, row, patch))
}
function response(d, key, patch) {
  const rows = responseRows114(d)
  const row = key && rows.find((r) => r.key === key)
  if (key) assert.ok(row)
  Object.assign(d, changeResponse114(rows, row, patch))
}
function fill(d, key, value) {
  const field = d.bodyItems[0]
  const row = fieldRows109(field).find((r) => r.label === key)
  const next = changeField109(field, row, { raw: JSON.stringify(value) })
  Object.assign(d, bodyPatch109([next], 'json', 'manual'))
}
const encode = (s) => Buffer.from(s, 'utf8').toString('base64')

test('편집한 JSON 배열과 선택 항목은 미리보기에서만 인코딩하며 재편집 시 복원된다', () => {
  const d = blank()
  request(d, null, {})
  request(d, 'input1', { key: 'lines', label: '분석 대상', array: true, base64: true })
  request(d, null, {})
  request(d, 'input1', { key: 'limit', type: 'integer', required: false })
  fill(d, 'lines', ['서울', 'A'])
  const plan = prepare109(d, null, route(d))
  assert.deepEqual(Object.values(plan.values), [['서울', 'A']])
  assert.deepEqual(JSON.parse(plan.op.request_settings.json), { lines: null, limit: null })
  assert.deepEqual(JSON.parse(requestJSON(preview109(d, read108(d), route(d)))).body, {
    lines: ['서울', 'A'].map(encode),
  })
  assert.deepEqual(
    plan.op.inputs.map((f) => [f.type, f.required, !!f.base64]),
    [
      ['array', true, true],
      ['integer', false, false],
    ],
  )
  const restored = initial109(plan.op)
  const rows = requestRows114(restored, read108(restored))
  assert.deepEqual(
    rows.map((r) => [r.key, r.array, r.required, r.base64]),
    [
      ['lines', true, true, true],
      ['limit', false, false, false],
    ],
  )
  assert.equal(rows[0].label, '분석 대상')
  assert.throws(() => request(d, 'lines', { key: 'limit' }), /같은 이름/)
  assert.throws(() => request(d, 'lines', { key: 'apiKey' }), /인증/)
})

test('쿼리 매개변수는 URL 입력과 공유하고 배열의 각 문자를 별개로 전송한다', () => {
  const d = blank('GET')
  request(d, null, {})
  request(d, 'input1', { key: 'area', array: true, base64: true })
  d.fills.area = '["A","B"]'
  const view = preview109(d, read108(d), route(d))
  assert.deepEqual(new URL(view.address).searchParams.getAll('area'), [encode('A'), encode('B')])
  const plan = prepare109(d, null, route(d))
  assert.deepEqual(plan.values, { area: ['A', 'B'] })
  assert.equal(plan.op.url, d.raw)
  request(d, 'area', { remove: true })
  assert.equal(read108(d).entries.length, 0)
})

test('파일 객체와 문자 응답의 표시 이름 및 필수 설정을 등록 요청에 반영한다', () => {
  const d = blank()
  request(d, null, {})
  request(d, 'input1', {
    key: 'reports',
    type: 'application/pdf',
    file: true,
    fileObject: true,
    array: true,
    label: '검토 문서',
  })
  response(d, null, {})
  response(d, 'output1', {
    key: 'result',
    type: 'application/pdf',
    file: true,
    fileObject: true,
    label: '결과.pdf',
    array: true,
    required: true,
  })
  response(d, null, {})
  response(d, 'output1', { key: 'message', label: '설명', base64: true, required: true })
  const plan = prepare109(d, null, route(d), null, [{ name: 'sample.pdf', size: 9 }])
  assert.equal(plan.op.inputs[0].label, '검토 문서')
  assert.deepEqual(plan.op.response_files, [
    {
      kind: 'base64',
      media_type: 'application/pdf',
      path: ['result', '*', 'contentBase64'],
      name_path: ['result', '*', 'name'],
      label: '결과.pdf',
      required: true,
    },
  ])
  assert.deepEqual(registeredFields114(d, plan), [
    { path: 'message', type: 'string', label: '설명', base64: true, required: true },
  ])
  assert.equal(JSON.stringify(plan.op).includes('sample.pdf'), false)
})

test('OpenAPI에서 파일 목록, 일반 응답, 필수값을 읽되 예시 파일 내용은 가져오지 않는다', () => {
  const file = {
    type: 'string',
    contentEncoding: 'base64',
    contentMediaType: 'application/pdf',
    example: 'PRIVATE_DOCUMENT',
  }
  const schema = {
    type: 'object',
    required: ['reports', 'count'],
    properties: {
      reports: { type: 'array', items: file },
      count: { type: 'integer', title: '개수' },
      memo: { type: 'string' },
    },
  }
  const body = { content: { 'application/json': { schema } } }
  const source = {
    openapi: '3.1.0',
    servers: [{ url: 'https://api.example.test' }],
    paths: { '/check': { post: { summary: '점검 API', requestBody: body, responses: { 200: body } } } },
  }
  const [op] = inspectText(JSON.stringify(source)).operations
  const d = registryDraft114(op, 0, '')
  assert.equal(d.importedName114, '점검 API')
  assert.doesNotMatch(JSON.stringify(d), /PRIVATE_DOCUMENT/)
  const files = requestRows114(d, read108(d)).filter((f) => f.file)
  assert.equal(files.length, 1)
  assert.equal(files[0].array, true)
  assert.deepEqual(
    responseRows114(d).map((r) => [r.key, r.required, r.base64]),
    [
      ['count', true, false],
      ['memo', false, false],
      ['reports', true, true],
    ],
  )
})

import { request101 } from '../src/features/tools/http101.js'
test('Workflow request previews encode UTF-8 once and preserve logical API inputs', () => {
  const op = {
    url: 'https://api.example.test',
    inputs: [
      { name: 'names', in: 'body', type: 'array', base64: true, required: true },
      { name: 'label', in: 'body', type: 'string', base64: true, required: true },
      { name: 'memo', in: 'body', type: 'string', required: false },
    ],
    request_settings: {
      json: '{"labels":null,"name":null,"optional":null}',
      bindings: [
        { path: ['labels'], input: 'names' },
        { path: ['name'], input: 'label' },
        { path: ['optional'], input: 'memo' },
      ],
    },
  }
  const input = { names: ['한글', 'B'], label: '보고서' }
  const preview = request101(op, input)
  assert.deepEqual(preview.args, input)
  assert.deepEqual(preview.body, {
    labels: [Buffer.from('한글').toString('base64'), 'Qg=='],
    name: Buffer.from('보고서').toString('base64'),
  })
})

import { freshLink } from '../src/domain/graph/connectionPlan.js'
import { editJson109 } from '../src/features/tools/jsonBody109.js'
import { source114, workflowRows114 } from '../src/features/tools/registry114.js'

function fromSpec(properties, required = []) {
  const schema = { type: 'object', properties, required }
  const requestBody = { content: { 'application/json': { schema } } }
  const spec = {
    openapi: '3.1.0',
    servers: [{ url: 'https://api.example.test' }],
    paths: { '/report': { post: { requestBody, responses: { 200: { description: 'ok' } } } } },
  }
  return registryDraft114(inspectText(JSON.stringify(spec)).operations[0], 0, '')
}
const previewInputs = (d) => workflowRows114(requestRows114(d, read108(d)))
const planFor = (d) => prepare109(d, null, route(d))

test('JSON 중첩 필드와 기본값은 작업에 연결하고 시험값은 제거한다', () => {
  const d = fromSpec(
    {
      params: {
        type: 'object',
        properties: {
          site: { type: 'string', default: 'north', example: 'trial-only' },
          count: { type: 'integer', default: 0 },
          active: { type: 'boolean', default: false },
          zone: { type: ['string', 'null'], default: null },
          note: { type: 'string' },
        },
      },
      format: { type: 'string', default: 'xlsx' },
    },
    ['params', 'format'],
  )
  const rows = requestRows114(d, read108(d))
  assert.equal(rows.filter((r) => r.locked).length, 5)
  assert.equal(previewInputs(d).length, 6)
  request(d, 'params.note', { source: 'prior' })
  request(d, 'params.note', { label: '앞 작업 비고' })
  fill(d, 'params.site', 'private-trial')
  const { op } = planFor(d)
  assert.deepEqual(
    op.inputs.map((f) => f.label),
    previewInputs(d).map((r) => r.label),
  )
  assert.doesNotMatch(JSON.stringify(op), /private-trial|trial-only/)
  const link = freshLink(op, [])
  assert.deepEqual(
    Object.values(link.inputs).map((x) => x.constant),
    ['north', 0, false, 'xlsx'],
  )
  assert.equal(op.inputs.find((x) => x.label === '앞 작업 비고').prior, true)
  const restored = initial109(op)
  assert.equal(previewInputs(restored).length, 6)
  assert.deepEqual(planFor(restored).op.request_settings, op.request_settings)
  request(restored, 'params.site', { source: 'fixed' })
  request(restored, 'params.zone', { source: 'omit' })
  assert.equal(previewInputs(restored).length, 4)
  const again = initial109(planFor(restored).op)
  assert.equal(previewInputs(again).length, 4)
  request(again, 'params.site', { source: 'user' })
  assert.equal(planFor(again).op.inputs.length, 5)
  assert.equal(planFor(again).op.inputs.find((p) => p.label === 'params.site').required, false)
})

test('선택 부모를 생략할 때 등록 미리보기와 작업 요청이 일치하고 필수 자식은 유지한다', () => {
  const d = fromSpec({
    params: {
      type: 'object',
      required: ['site'],
      properties: { site: { type: 'string' }, other: { type: 'number' } },
    },
    flags: { type: 'array', items: { type: 'boolean' } },
  })
  const { op } = planFor(d)
  assert.equal(op.inputs.length, 3)
  assert.ok(op.inputs.every((p) => !p.required))
  assert.deepEqual(request101(op, {}).body, {})
  assert.deepEqual(JSON.parse(requestJSON(preview109(d, read108(d), route(d)))).body, {})
  fill(d, 'params.site', 'Seoul')
  assert.deepEqual(request101(op, planFor(d).values).body, { params: { site: 'Seoul' } })
  const field = editJson109(d.bodyItems[0], '{"params":{"other":1}}')
  Object.assign(d, bodyPatch109([field], 'json', 'manual'))
  assert.throws(() => planFor(d), /params.site/)
})

test('고정과 생략 선택을 편집 중 보존하고 생략한 파일 그룹을 활성화하지 않는다', () => {
  const d = fromSpec({
    params: { type: 'object', properties: { other: { type: 'string' } } },
    download: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'byte' }, memo: { type: 'string' } },
    },
    format: { type: 'string', default: 'xlsx' },
  })
  request(d, 'format', { source: 'fixed' })
  fill(d, 'format', 'csv')
  request(d, 'format', { required: true })
  request(d, 'params.other', { source: 'omit' })
  assert.equal(previewInputs(d).length, 0)
  assert.equal(source114(requestRows114(d, read108(d)).find((r) => r.key === 'format')), 'fixed')
  assert.deepEqual(JSON.parse(planFor(d).op.request_settings.json), { format: 'csv' })
  assert.equal(planFor(d).op.inputs.length, 0)
  request(d, 'params.other', { source: 'user' })
  assert.deepEqual(request101(planFor(d).op, {}).body, { format: 'csv' })
})
