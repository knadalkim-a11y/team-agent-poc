import test from 'node:test'
import assert from 'node:assert/strict'
import { httpFileInputs, httpFileOutputs, workbookMime } from '../src/domain/connections/fileInputs.js'
import { addJsonFile114, bodyPatch109 } from '../src/features/tools/bodyDraft109.js'
import { inspectText, applySpec } from '../src/features/tools/import109.js'
import { fieldRows109, changeField109, editJson109 } from '../src/features/tools/jsonBody109.js'
import { initial109, prepare109, read108 } from '../src/features/tools/request109.js'
import { ruleFromField114 } from '../src/features/tools/responseFiles113.js'
import { preview109, requestJSON } from '../src/features/tools/views109.js'

const mediaType = 'application/pdf'
const file = { name: '검토.pdf', size: 49 }
const request = { key: 'reports', fileObject: true, array: true, required: true, mediaType }
const route = (draft) => ({ ...read108(draft), ready: true, id: 'local', kind: 'none', read: true })
const plan = (draft, files = [file]) => prepare109(draft, null, route(draft), null, files)
const empty = () => ({ ...initial109(null, 'POST'), raw: 'https://local.example.test/check' })
function change(draft, label, change) {
  const field = draft.bodyItems[0]
  const row = fieldRows109(field).find((r) => r.label === label)
  assert.ok(row)
  Object.assign(draft, bodyPatch109([changeField109(field, row, change)], 'json', draft.bodyMode))
}

function spec(optional = false, contentType = { const: mediaType }) {
  const schema = {
    type: 'object',
    required: optional ? [] : ['reports'],
    properties: {
      reports: {
        type: 'array',
        minItems: 1,
        maxItems: 2,
        items: { $ref: '#/components/schemas/Document' },
      },
    },
  }
  const body = { content: { 'application/json': { schema } } }
  const doc = {
    openapi: '3.1.0',
    servers: [{ url: 'https://local.example.test' }],
    paths: { '/check': { post: { requestBody: { required: true, ...body }, responses: { 200: body } } } },
    components: {
      schemas: {
        Document: {
          type: 'object',
          required: ['name', 'contentType', 'contentBase64'],
          properties: {
            name: { type: 'string', example: 'SAMPLE.pdf' },
            contentType: { type: 'string', ...contentType },
            contentBase64: {
              type: 'string',
              contentMediaType: contentType.const,
              contentEncoding: 'base64',
              example: 'DO_NOT_IMPORT',
            },
          },
        },
      },
    },
  }
  return applySpec(inspectText(JSON.stringify(doc)).operations[0])
}

test('OpenAPI의 파일 객체 배열과 수신 파일 이름을 각 방향에 맞게 보관한다', () => {
  const draft = spec()
  assert.doesNotMatch(JSON.stringify(draft), /SAMPLE.pdf|DO_NOT_IMPORT/)
  assert.deepEqual(draft.responseFiles, [
    {
      kind: 'base64',
      path: ['reports', '*', 'contentBase64'],
      name_path: ['reports', '*', 'name'],
      media_type: mediaType,
    },
  ])
  change(draft, 'reports[0]', { fileCount: 2 })
  assert.throws(() => change(draft, 'reports[0]', { fileCount: 3 }), /명세서/)
  const files = [file, { ...file, name: '추가.pdf' }]
  const { op } = plan(draft, files)
  assert.equal(op.request_settings.json_files.length, 2)
  assert.deepEqual(op.request_settings.json_files[1], {
    path: ['reports', 1, 'contentBase64'],
    name_path: ['reports', 1, 'name'],
    type_path: ['reports', 1, 'contentType'],
  })
  assert.deepEqual(JSON.parse(op.request_settings.json).reports[0], {
    name: null,
    contentType: null,
    contentBase64: null,
  })
  assert.doesNotMatch(JSON.stringify(op), /검토.pdf|추가.pdf/)
  assert.deepEqual(plan(initial109(op), files).op.request_settings, op.request_settings)
  const view = preview109(draft, read108(draft), route(draft), files)
  assert.deepEqual(JSON.parse(requestJSON(view)).body.reports[1], {
    name: '추가.pdf',
    contentType: mediaType,
    contentBase64: '[Base64 · 추가.pdf]',
  })
  assert.deepEqual(
    httpFileInputs(op).map((s) => [s.name, s.index, s.label, s.media_type, s.base64, s.array]),
    [
      ['attachment109', 0, 'reports[0]', mediaType, true, true],
      ['attachment109', 1, 'reports[1]', mediaType, true, true],
    ],
  )
})

test('파일 객체 배열의 각 Content-Type은 명세가 허용한 값 중 선택한다', () => {
  const choices = ['application/pdf', 'text/csv']
  const draft = spec(false, { enum: choices, default: 'text/csv' })
  assert.equal(draft.fileType, 'text/csv')
  assert.equal(draft.responseFiles[0].media_type, 'application/octet-stream')
  change(draft, 'reports[0]', { fileCount: 2 })
  const rows = fieldRows109(draft.bodyItems[0])
  assert.deepEqual(
    rows.map((row) => row.mediaTypes),
    [choices, choices],
  )
  assert.throws(() => change(draft, 'reports[1]', { mediaType: 'image/png' }), /명세서/)
  change(draft, 'reports[0]', { mediaType: 'application/pdf' })
  const files = [file, { ...file, name: '추가.csv' }]
  const { op } = plan(draft, files)
  assert.deepEqual(
    op.request_settings.file_parts.map((p) => p.content_type),
    choices,
  )
  assert.deepEqual(plan(initial109(op), files).op.request_settings, op.request_settings)
  const view = preview109(draft, read108(draft), route(draft), files)
  const { reports } = JSON.parse(requestJSON(view)).body
  assert.deepEqual(
    reports.map((r) => [r.name, r.contentType]),
    [
      ['검토.pdf', 'application/pdf'],
      ['추가.csv', 'text/csv'],
    ],
  )
  assert.equal(spec(false, { enum: choices, example: 'text/csv' }).fileType, 'text/csv')
  assert.equal(spec(false, { enum: choices, default: 'image/png' }).fileType, 'application/pdf')
  assert.equal(spec(false, { enum: ['text/csv'] }).fileType, 'text/csv')
  assert.equal(spec(false, {}).fileType, 'application/octet-stream')
})

test('선택 파일 객체 배열의 첨부와 생략을 바꾸어도 다른 값은 남는다', () => {
  const draft = spec(true)
  assert.deepEqual(JSON.parse(draft.body), {})
  change(draft, 'reports[0]', { source: 'file' })
  assert.equal(plan(draft).op.request_settings.json_files.length, 1)
  change(draft, 'reports[0]', { source: 'omit' })
  assert.equal(plan(draft, null).op.request_settings.json_files, undefined)
  assert.deepEqual(JSON.parse(draft.body), {})
})

test('생략했던 파일 객체의 원문을 다시 붙여도 파일 내용을 고정값으로 저장하지 않는다', () => {
  const single = empty()
  Object.assign(single, addJsonFile114(single, { ...request, array: false, required: false }))
  change(single, 'reports', { source: 'omit' })
  for (const [draft, array] of [
    [single, false],
    [spec(true), true],
  ]) {
    const restore = (value) => {
      const raw = JSON.stringify({ reports: array ? [value] : value })
      return { ...draft, ...bodyPatch109([editJson109(draft.bodyItems[0], raw)], 'json', draft.bodyMode) }
    }
    const metadata = { name: null, contentType: null }
    assert.throws(() => plan(restore({ ...metadata, contentBase64: 'AQID' }), null), /null/)
    assert.throws(() => plan(restore(metadata), null), /null/)
    const { op } = plan(restore({ ...metadata, contentBase64: null }))
    assert.equal(op.request_settings.json_files.length, 1)
  }
})

test('직접 등록은 기존 숫자와 이름을 보존하고 서로 다른 파일의 전송 형식을 구분한다', () => {
  const draft = empty()
  Object.assign(
    draft,
    bodyPatch109(
      [{ id: 1, type: 'json', key: '', value: '{"ref":9123456789123456789}' }],
      'json',
      'manual',
    ),
  )
  Object.assign(draft, addJsonFile114(draft, request))
  Object.assign(
    draft,
    addJsonFile114(draft, {
      ...request,
      key: 'sheet',
      fileObject: false,
      array: false,
      mediaType: workbookMime,
    }),
  )
  const files = [file, { name: '표.xlsx', size: 10 }]
  const { op } = plan(draft, files)
  assert.match(op.request_settings.json, /9123456789123456789/)
  assert.deepEqual(op.request_settings.json_files[1], { path: ['sheet'] })
  assert.equal(op.request_settings.file_parts[1].content_type, workbookMime)
  assert.throws(() => addJsonFile114(draft, request), /이미 사용/)
  assert.throws(() => addJsonFile114(draft, { ...request, key: 'access_token' }), /인증 정보/)
  const row = draft.bodyItems[0]
  const changed = editJson109(row, row.value.replace('"name":null', '"name":"user.pdf"'))
  assert.throws(() => fieldRows109(changed), /null/)
})

test('수신의 파일 원본과 Base64 경로 및 파일 이름 경로를 구별하고 위험한 이름을 차단한다', () => {
  assert.deepEqual(
    ruleFromField114({
      ...request,
      key: 'doc.payload',
      fileObject: false,
      array: false,
      nameKey: 'title',
    }),
    { kind: 'base64', path: ['doc', 'payload'], name_path: ['doc', 'title'], media_type: mediaType },
  )
  assert.deepEqual(ruleFromField114({ ...request, key: '$', fileObject: false }), {
    kind: 'base64',
    path: ['*'],
    media_type: mediaType,
  })
  assert.deepEqual(ruleFromField114({ ...request, kind: 'binary' }), {
    kind: 'binary',
    media_type: mediaType,
  })
  assert.throws(() => ruleFromField114({ ...request, key: 'authorization' }), /인증/)
  assert.throws(() => ruleFromField114({ ...request, key: 'reports..body' }), /항목 키/)
  const op = {
    file_outputs: [{ path: '@file/0', array: true }, { path: '@file/1' }],
    response_files: [{ kind: 'base64' }, { kind: 'binary' }],
  }
  assert.deepEqual(
    httpFileOutputs(op).map((v) => v.base64),
    [true, false],
  )
})

test('명세의 필수 파일 배열은 원문에서 지우거나 다른 형식으로 바꾸어도 누락되지 않는다', () => {
  for (const raw of ['{}', '{"reports":null}', '{"reports":[]}', '{"reports":"incorrect"}']) {
    const draft = spec()
    Object.assign(draft, bodyPatch109([editJson109(draft.bodyItems[0], raw)], 'json', 'spec'))
    assert.throws(() => plan(draft, null), /파일 수/)
  }
})

test('직접 추가한 파일 배열을 한 번에 삭제하고 다시 추가해도 다른 슬롯이 유지된다', () => {
  const draft = empty()
  Object.assign(draft, addJsonFile114(draft, request))
  change(draft, 'reports[0]', { fileCount: 2 })
  Object.assign(
    draft,
    addJsonFile114(draft, { ...request, key: 'memo', array: false, fileObject: false }),
  )
  change(draft, 'reports[0]', { removeFile: true })
  assert.deepEqual(JSON.parse(draft.body), { memo: null })
  assert.deepEqual(plan(draft).op.request_settings.json_files, [{ path: ['memo'] }])
  Object.assign(draft, addJsonFile114(draft, request))
  assert.deepEqual(
    plan(draft, [file, file]).op.request_settings.json_files.map((s) => s.path),
    [['memo'], ['reports', 0, 'contentBase64']],
  )
})

test('등록된 도구를 다시 열면 파일명과 형식의 별도 지정 경로가 유지된다', () => {
  const draft = empty()
  Object.assign(draft, addJsonFile114(draft, request))
  const { op } = plan(draft)
  const settings = op.request_settings
  settings.json = '{"docs":[{"name":null,"mime":null,"data":null}]}'
  settings.json_files = [
    { path: ['docs', 0, 'data'], name_path: ['docs', 0, 'name'], type_path: ['docs', 0, 'mime'] },
  ]
  delete settings.json_fields
  const reopened = initial109(op)
  assert.deepEqual(
    fieldRows109(reopened.bodyItems[0]).map((r) => r.label),
    ['docs[0]'],
  )
  const saved = plan(reopened).op.request_settings
  assert.equal(saved.json, settings.json)
  assert.deepEqual(saved.json_files, settings.json_files)
  const edit = editJson109(
    reopened.bodyItems[0],
    settings.json.replace('"mime":null', '"mime":"text/plain"'),
  )
  assert.throws(() => fieldRows109(edit), /null/)
})
