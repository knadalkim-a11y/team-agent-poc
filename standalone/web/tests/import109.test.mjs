import test from 'node:test'
import assert from 'node:assert/strict'
import { applySpec, inspectText } from '../src/features/tools/import109.js'
import { read108, prepare109, initial109 } from '../src/features/tools/request109.js'
import { preview109, requestJSON, requestHTTP } from '../src/features/tools/views109.js'

import {
  fieldRows109,
  editJson109,
  changeField109,
  renderJson109,
} from '../src/features/tools/jsonBody109.js'
import { bodyPatch109, format109 } from '../src/features/tools/requestBody109.js'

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

const jsonDraft = (schema, example) => {
  const post = { requestBody: { required: true, content: { 'application/json': { schema, example } } } }
  return applySpec(
    inspectText(
      JSON.stringify({ openapi: '3.1.0', servers: source.servers, paths: { '/submit': { post } } }),
    ).operations[0],
  )
}
const submit = (d) =>
  prepare109(d, null, { ...read108(d), ready: true, read: true, id: 'example', kind: 'none' })
function changeBody(d, fn, index = 0) {
  const rows = d.bodyItems.map((f, i) => (i === index ? fn(f) : f))
  Object.assign(d, bodyPatch109(rows, format109(d.bodyType), d.bodyMode))
}
const edit = (d, label, patch, index = 0) =>
  changeBody(
    d,
    (f) =>
      changeField109(
        f,
        fieldRows109(f).find((r) => r.label === label),
        patch,
      ),
    index,
  )
test('명세상 필수 입력은 별도 시험값을 요구하고 0과 false는 그대로 전송한다', () => {
  const d = jsonDraft(
    {
      type: 'object',
      required: ['params', 'use', 'limit'],
      properties: {
        params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
        use: { type: 'boolean' },
        limit: { type: 'integer' },
        note: { type: 'string' },
      },
    },
    { note: '보존' },
  )
  assert.throws(() => submit(d), /params.id/)
  edit(d, 'params.id', { raw: '"TEST-ID"', source: 'prior', alias: '대상 번호' })
  assert.throws(() => submit(d), /use/)
  edit(d, 'use', { raw: 'false' })
  assert.throws(() => submit(d), /limit/)
  edit(d, 'limit', { source: 'fixed', raw: '0' })
  const { op, values } = submit(d)
  assert.deepEqual(JSON.parse(renderJson109(op.request_settings, values)), {
    params: { id: 'TEST-ID' },
    use: false,
    limit: 0,
    note: '보존',
  })
  assert.equal(op.inputs.find((p) => p.label === '대상 번호').prior, true)
  assert.ok(!JSON.stringify(op).includes('TEST-ID'))
  const reopened = initial109(op)
  const rows = fieldRows109(reopened.bodyItems[0])
  assert.deepEqual(
    rows.map((r) => [r.label, r.required, r.source]),
    [
      ['note', false, 'fixed'],
      ['params.id', true, 'prior'],
      ['use', true, 'user'],
      ['limit', true, 'fixed'],
    ],
  )
  assert.throws(() => submit(reopened), /시험/)
  edit(reopened, 'limit', { raw: 'null' })
  assert.equal(fieldRows109(reopened.bodyItems[0]).find((r) => r.label === 'limit').type, 'integer')
  edit(reopened, 'limit', { raw: '0' })
  changeBody(reopened, (f) =>
    editJson109(f, '{"use":true, "limit":0, "note":"그대로", "params":{"id":"다른 값"}}'),
  )
  const next = submit(reopened)
  assert.deepEqual(JSON.parse(next.op.request_settings.json), {
    use: null,
    limit: 0,
    note: '그대로',
    params: { id: null },
  })
  assert.equal(next.op.inputs.find((p) => p.label === '대상 번호').prior, true)
})
test('선택 항목 포함/제외 및 원문 편집은 다른 값의 숫자 표기와 연결을 보존한다', () => {
  const d = jsonDraft(
    {
      type: 'object',
      properties: {
        extra: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } },
        amount: { type: 'number' },
        'a.b': { type: 'boolean' },
        last: { type: 'integer' },
      },
    },
    { amount: 12, 'a.b': true, last: 0 },
  )
  changeBody(d, (f) => editJson109(f, '{"amount":1.2e1, "a.b":true, "last":0}'))
  edit(d, '["a.b"]', { source: 'omit' })
  edit(d, 'last', { source: 'omit' })
  assert.equal(submit(d).op.request_settings.json, '{"amount":1.2e1}')
  edit(d, 'extra.code', { source: 'user' })
  assert.throws(() => submit(d), /extra.code/)
  edit(d, 'extra.code', { raw: '"CODE-A"' })
  changeBody(d, (f) => editJson109(f, '{"extra":{'))
  assert.throws(() => submit(d), /JSON/)
  changeBody(d, (f) => editJson109(f, '{"extra":{"code":"CODE-B"},"amount":1.2e1}'))
  assert.equal(submit(d).op.request_settings.json, '{"extra":{"code":null},"amount":1.2e1}')
  edit(d, 'amount', { source: 'omit' })
  assert.deepEqual(JSON.parse(submit(d).op.request_settings.json), { extra: { code: null } })
})
test('multipart JSON 문자열과 JSON 파트 및 일반값이 서로 다른 출처로 전송된다', () => {
  const d = draft()
  const find = (key) => d.bodyItems.findIndex((f) => f.key === key)
  edit(d, 'flag', { source: 'user' }, find('params'))
  edit(d, 'region', { source: 'prior' }, find('metadata'))
  changeBody(d, (f) => ({ ...f, variable: true, source: 'prior' }), find('wait'))
  const { op, values } = prepare109(d, null, grant(d), null, file)
  const [params, metadata, wait] = op.request_settings.form
  assert.equal(renderJson109(params, values), '{"flag":true}')
  assert.equal(renderJson109(metadata, values), '{"region":"seoul"}')
  assert.ok(metadata.part && !params.part)
  assert.equal(op.inputs.find((p) => p.name === wait.input).prior, true)
  assert.ok(!JSON.stringify(op).includes('seoul'))
  const re = initial109(op)
  assert.equal(re.bodyItems.find((f) => f.key === 'wait').source, 'prior')
})

test('원문에 배열 항목을 삽입해도 기존 시험값을 고정값으로 저장하지 않는다', () => {
  const d = jsonDraft({
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', example: 'TRIAL-1' } },
        },
      },
    },
  })
  changeBody(d, (f) => editJson109(f, '{"items":[{"id":"NEW"},{"id":"TRIAL-1"}]}'))
  const { op, values } = submit(d)
  assert.deepEqual(
    op.inputs.map((p) => p.label),
    ['items[0].id', 'items[1].id'],
  )
  assert.equal(op.request_settings.json, '{"items":[{"id":null},{"id":null}]}')
  assert.deepEqual(Object.values(values), ['NEW', 'TRIAL-1'])
  assert.deepEqual(
    op.request_settings.json_fields.map((r) => r.required),
    [true, true],
  )
  assert.ok(!JSON.stringify(op).includes('TRIAL-1'))
})
test('선택 항목을 다시 포함하면 고정값만 돌아오고 null의 원래 자료형도 복원된다', () => {
  const d = jsonDraft({
    properties: { title: { type: 'string', default: 'Hello' }, use: { type: 'boolean', default: null } },
  })
  edit(d, 'title', { source: 'omit' })
  assert.deepEqual(JSON.parse(submit(d).op.request_settings.json), { use: null })
  edit(d, 'title', { source: 'fixed' })
  assert.equal(JSON.parse(submit(d).op.request_settings.json).title, 'Hello')
  const reopened = initial109(submit(d).op)
  assert.equal(fieldRows109(reopened.bodyItems[0]).find((r) => r.label === 'use').type, 'boolean')
  edit(reopened, 'use', { source: 'user', raw: 'false' })
  assert.equal(submit(reopened).op.inputs[0].type, 'boolean')
})

test('원문에서 입력과 고정값이 혼합된 배열의 순서를 바꾸면 고정값을 다시 선택한다', () => {
  const d = jsonDraft(
    {
      type: 'array',
      items: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    },
    [{ id: 'TEST' }, { id: 'FIXED' }],
  )
  edit(d, '[1].id', { source: 'fixed' })
  changeBody(d, (f) => editJson109(f, '[{"id":"FIXED"},{"id":"TEST"}]'))
  assert.throws(() => submit(d), /출처/)
  edit(d, '[1].id', { source: 'prior' })
  assert.doesNotMatch(JSON.stringify(submit(d).op), /TEST/)
})

test('An example is an editor hint, only declared scalar types constrain raw edits', () => {
  for (const schema of [undefined, { properties: { amount: {} } }]) {
    const d = jsonDraft(schema, { amount: 1 })
    changeBody(d, (f) => editJson109(f, '{"amount":1.5}'))
    assert.equal(submit(d).op.request_settings.json, '{"amount":1.5}')
    const again = initial109(submit(d).op)
    changeBody(again, (f) => editJson109(f, '{"amount":"a"}'))
    assert.equal(fieldRows109(again.bodyItems[0])[0].type, 'string')
    edit(again, 'amount', { source: 'user' })
    changeBody(again, (f) => editJson109(f, '{"amount":false}'))
    const plan = submit(again)
    assert.equal(plan.op.inputs[0].type, 'boolean')
    assert.equal(plan.op.request_settings.json, '{"amount":null}')
  }
  const declared = jsonDraft({ properties: { amount: { type: 'integer' } } }, { amount: 1 })
  const reopened = initial109(submit(declared).op)
  for (const draft of [declared, reopened]) {
    changeBody(draft, (f) => editJson109(f, '{"amount":1.5}'))
    assert.throws(() => submit(draft), /amount.*자료형/)
  }
})

test('선택 객체의 필수 자식은 저장 후에도 상위 객체가 있을 때만 필요하다', () => {
  const d = jsonDraft(
    {
      properties: {
        extra: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } },
      },
    },
    { extra: { code: 'A' } },
  )
  const { op } = submit(d)
  assert.deepEqual(op.request_settings.json_fields[0].optional_parents, [1])
  for (const draft of [d, initial109(op)]) {
    changeBody(draft, (f) => editJson109(f, '{}'))
    assert.equal(fieldRows109(draft.bodyItems[0])[0].conditional, true)
    assert.equal(submit(draft).op.request_settings.json, '{}')
    changeBody(draft, (f) => editJson109(f, '{"extra":{}}'))
    assert.throws(() => submit(draft), /extra.code/)
    changeBody(draft, (f) => editJson109(f, '{"extra":{"code":"B"}}'))
    assert.equal(submit(draft).op.request_settings.json, '{"extra":{"code":null}}')
  }
})
test('null 허용은 예시와 무관하며 다시 열어도 유지된다', () => {
  for (const schema of [{ type: ['string', 'null'] }, { type: 'string', nullable: true }]) {
    const d = jsonDraft({ properties: { note: schema } }, { note: 'hello' })
    const again = initial109(submit(d).op)
    for (const draft of [d, again]) {
      changeBody(draft, (f) => editJson109(f, '{"note":null}'))
      const settings = submit(draft).op.request_settings
      assert.equal(settings.json, '{"note":null}')
      assert.equal(settings.json_fields[0].nullable_type, 'string')
      edit(draft, 'note', { source: 'user' })
      assert.throws(() => submit(draft), /시험/)
    }
    const required = { required: ['note'], properties: { note: schema } }
    const sample = submit(jsonDraft(required, { note: 'trial' }))
    assert.equal(sample.op.request_settings.json, '{"note":null}')
    assert.deepEqual(Object.values(sample.values), ['trial'])
    assert.equal(submit(jsonDraft(required, { note: null })).op.inputs.length, 0)
    assert.throws(() => submit(jsonDraft(required)), /시험/)
  }
})
test('고정 int64는 원문을 유지하고 사용자 입력과 이전 결과는 안전한 정수만 허용한다', () => {
  const d = jsonDraft({ properties: { id: { type: 'integer', format: 'int64' } } }, { id: 1 })
  const raw = '{"id":9007199254740993}'
  changeBody(d, (f) => editJson109(f, raw))
  const { op } = submit(d)
  assert.equal(op.request_settings.json, raw)
  const again = initial109(op)
  assert.equal(submit(again).op.request_settings.json, raw)
  for (const source of ['user', 'prior']) {
    edit(again, 'id', { source })
    assert.throws(() => submit(again), /고정값/)
  }
  edit(again, 'id', { source: 'fixed', raw: '-9223372036854775808' })
  assert.equal(submit(again).op.request_settings.json, '{"id":-9223372036854775808}')
  edit(again, 'id', { raw: '9007199254740993.5' })
  assert.throws(() => submit(again), /자료형/)
})

test('상위 객체가 null을 허용하면 내부 필수값은 객체를 보낼 때만 검사한다', () => {
  for (const required of [[], ['extra']]) {
    const d = jsonDraft(
      {
        required,
        properties: {
          extra: {
            type: ['object', 'null'],
            required: ['code'],
            properties: { code: { type: 'string' } },
          },
        },
      },
      { extra: { code: 'A' } },
    )
    const { op } = submit(d)
    assert.deepEqual(op.request_settings.json_fields[0].nullable_parents, [1])
    for (const draft of [d, initial109(op)]) {
      changeBody(draft, (f) => editJson109(f, '{"extra":null}'))
      const plan = submit(draft)
      assert.equal(plan.op.request_settings.json, '{"extra":null}')
      assert.equal(plan.op.inputs.length, 0)
      assert.equal(submit(initial109(plan.op)).op.request_settings.json, '{"extra":null}')
      changeBody(draft, (f) => editJson109(f, '{"extra":{}}'))
      assert.throws(() => submit(draft), /extra.code/)
      changeBody(draft, (f) => editJson109(f, '{}'))
      if (required.length) assert.throws(() => submit(draft), /extra.code/)
      else assert.equal(submit(draft).op.request_settings.json, '{}')
    }
  }
  const nonNullable = jsonDraft(
    {
      properties: {
        extra: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } },
      },
    },
    { extra: { code: 'A' } },
  )
  changeBody(nonNullable, (f) => editJson109(f, '{"extra":null}'))
  assert.throws(() => submit(nonNullable), /extra.code/)
})

test('필수 문자열 고정값은 빈 문자열이나 공백도 보존하고 동적 입력에는 시험값이 필요하다', () => {
  for (const value of ['', '   ']) {
    const d = jsonDraft({
      required: ['query'],
      properties: { query: { type: 'string', default: value } },
    })
    const { op } = submit(d)
    assert.equal(op.request_settings.json, JSON.stringify({ query: value }))
    const again = initial109(op)
    assert.equal(submit(again).op.request_settings.json, op.request_settings.json)
    for (const source of ['user', 'prior']) {
      edit(again, 'query', { source })
      assert.throws(() => submit(again), /시험/)
    }
    edit(again, 'query', { source: 'fixed' })
    assert.equal(submit(again).op.request_settings.json, op.request_settings.json)
    changeBody(again, (f) => editJson109(f, '{}'))
    assert.throws(() => submit(again), /query/)
  }
})
