import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectOpenApi } from '../src/features/tools/openapi109.js'

function request(content, schemas = {}, openapi = '3.1.0') {
  return inspectOpenApi({
    openapi,
    paths: { '/search': { post: { requestBody: { content } } } },
    components: { schemas },
  }).operations[0]
}
const json = (schema, example) => request({ 'application/json': { schema, example } }).bodies[0].fields[0]

test('OpenAPI 3.1에서 예시가 null이 아니거나 누락돼도 null 허용 선언이 유지된다', () => {
  const field = json({
    required: ['name', 'flag', 'total', 'count'],
    properties: {
      name: { type: ['string', 'null'], example: 'sample' },
      flag: { type: ['null', 'boolean'], default: false },
      total: { anyOf: [{ type: 'null' }, { type: 'number' }], example: 0 },
      count: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      label: { type: ['string', 'null'] },
      plain: { type: 'string', example: 'sample' },
    },
  })
  assert.deepEqual(field.specRows, [
    { path: ['name'], type: 'string', nullable: true, required: true },
    {
      path: ['flag'],
      type: 'boolean',
      nullable: true,
      required: true,
      hasDefault: true,
      workflowDefault: false,
    },
    { path: ['total'], type: 'number', nullable: true, required: true },
    { path: ['count'], type: 'integer', nullable: true, required: true, placeholder: true },
    {
      path: ['label'],
      type: 'string',
      nullable: true,
      required: false,
      omitted: true,
      placeholder: true,
      value: '',
    },
    { path: ['plain'], type: 'string', required: false },
  ])
})

test('OpenAPI 3.0 multipart JSON 파트의 참조 스키마에서 nullable 선언을 구분한다', () => {
  const op = request(
    {
      'multipart/form-data': {
        schema: { properties: { payload: { $ref: '#/components/schemas/Payload' } } },
      },
    },
    {
      Payload: {
        required: ['enabled', 'limit'],
        properties: {
          enabled: { type: 'boolean', nullable: true, example: false },
          limit: { type: 'integer', nullable: false, example: 0 },
        },
      },
    },
    '3.0.3',
  )
  assert.deepEqual(op.bodies[0].fields[0].specRows, [
    { path: ['enabled'], type: 'boolean', nullable: true, required: true },
    { path: ['limit'], type: 'integer', required: true },
  ])
})

test('상위 객체와 배열의 null 허용 여부는 생략 가능 여부와 구분하고 루트는 제외한다', () => {
  const field = json(
    {
      type: ['object', 'null'],
      required: ['extra'],
      properties: {
        extra: {
          type: ['object', 'null'],
          required: ['name'],
          properties: {
            name: { type: 'string' },
            rows: {
              type: 'array',
              nullable: true,
              items: {
                type: ['object', 'null'],
                required: ['count'],
                properties: { count: { type: 'integer' } },
              },
            },
          },
        },
      },
    },
    { extra: { name: 'sample', rows: [{ count: 0 }, null] } },
  )
  assert.deepEqual(field.specRows, [
    { path: ['extra', 'name'], type: 'string', required: true, nullableParents: [['extra']] },
    {
      path: ['extra', 'rows', 0, 'count'],
      type: 'integer',
      required: true,
      optionalParents: [['extra', 'rows']],
      nullableParents: [['extra'], ['extra', 'rows'], ['extra', 'rows', 0]],
    },
    {
      path: ['extra', 'rows', 1],
      type: 'null',
      inferred: true,
      required: true,
      optionalParents: [['extra', 'rows']],
      nullableParents: [['extra'], ['extra', 'rows']],
    },
  ])
})

test('불완전한 예시에서 필수 입력을 보완하고 생략된 선택값은 요청과 구분한다', () => {
  const field = json(
    {
      type: 'object',
      required: ['active', 'size', 'rate', 'note', 'code'],
      properties: {
        active: { type: 'boolean', default: false },
        size: { type: 'integer', minimum: 2 },
        rate: { type: 'number', default: 0 },
        note: { type: ['string', 'null'], default: null },
        code: { type: 'string', example: 'backup' },
        label: { type: 'string', example: 'optional' },
        count: { type: 'integer' },
      },
    },
    { code: 'input', extra: true },
  )
  assert.deepEqual(JSON.parse(field.value), {
    code: 'input',
    extra: true,
    active: false,
    size: 2,
    rate: 0,
    note: null,
  })
  assert.deepEqual(field.specRows, [
    { path: ['code'], type: 'string', required: true },
    { path: ['extra'], inferred: true, type: 'boolean' },
    { path: ['active'], type: 'boolean', required: true, hasDefault: true, workflowDefault: false },
    { path: ['size'], type: 'integer', required: true, placeholder: true },
    { path: ['rate'], type: 'number', required: true, hasDefault: true, workflowDefault: 0 },
    { path: ['note'], type: 'string', nullable: true, required: true, hasDefault: true },
    { path: ['label'], type: 'string', required: false, omitted: true, value: 'optional' },
    { path: ['count'], type: 'integer', required: false, omitted: true, value: 0, placeholder: true },
  ])
})

test('중첩 선택 객체와 배열은 필수 자식이 있어도 임의로 보내지 않는다', () => {
  const field = json({
    properties: {
      filters: {
        properties: {
          rows: {
            type: 'array',
            items: {
              required: ['code'],
              properties: { code: { type: 'string' } },
            },
          },
        },
      },
      limit: { type: 'integer', default: 0 },
      flag: { type: 'boolean', example: false },
      mode: { type: 'string', enum: ['a', 'b'] },
    },
  })
  assert.deepEqual(JSON.parse(field.value), { limit: 0, flag: false })
  assert.deepEqual(field.specRows[0], {
    path: ['filters', 'rows', 0, 'code'],
    type: 'string',
    required: true,
    optionalParents: [['filters'], ['filters', 'rows']],
    omitted: true,
    placeholder: true,
    value: '',
  })
  assert.deepEqual(field.specRows.at(-1), {
    path: ['mode'],
    type: 'string',
    required: false,
    placeholder: true,
    omitted: true,
    value: 'a',
  })
})

test('예시만 있는 필드는 필수 여부를 추측하지 않고 배열 인덱스와 숫자 키를 구분한다', () => {
  const field = json(undefined, [{ 0: { rows: [false, 0, null] } }])
  assert.deepEqual(field.specRows, [
    { path: [0, '0', 'rows', 0], inferred: true, type: 'boolean' },
    { path: [0, '0', 'rows', 1], inferred: true, type: 'integer' },
    { path: [0, '0', 'rows', 2], inferred: true, type: 'null' },
  ])
})

test('multipart 문자열 내부에 예시가 없어도 필수 항목을 만들고 인코딩된 기본값과 null을 구분한다', () => {
  const contentSchema = {
    required: ['limit', 'active'],
    properties: { limit: { type: 'integer' }, active: { type: 'boolean' } },
  }
  const payload = { type: 'string', contentSchema }
  const op = request({
    'multipart/form-data': {
      schema: {
        properties: {
          empty: payload,
          defaults: { ...payload, default: '{"limit":0,"active":false}' },
          supplied: { ...payload, example: '{"limit":null,"active":false}' },
        },
      },
    },
  })
  const [empty, defaults, supplied] = op.bodies[0].fields
  assert.equal(empty.type, 'json')
  assert.deepEqual(
    empty.specRows.map((r) => r.placeholder),
    [true, true],
  )
  assert.deepEqual(
    defaults.specRows.map((r) => r.hasDefault),
    [true, true],
  )
  assert.deepEqual(supplied.specRows, [
    { path: ['limit'], type: 'integer', nullable: true, required: true },
    { path: ['active'], type: 'boolean', required: true },
  ])
})

test('multipart JSON 문자열과 파트는 내부 스키마와 예시를 함께 읽고 파일과 일반값은 유지한다', () => {
  const ref = { $ref: '#/components/schemas/record' }
  const op = request(
    {
      'multipart/form-data': {
        schema: {
          type: 'object',
          required: ['file', 'params'],
          properties: {
            file: { type: 'string', format: 'binary' },
            params: { type: 'string', description: 'JSON 문자열', example: '{}' },
            timeoutSeconds: { type: 'integer', example: 60 },
            options: { type: 'string', contentSchema: ref, example: '{"label":"foo"}' },
            metadata: { type: 'array', items: ref, example: [{ count: 5 }, { label: 'bar' }] },
            plain: { type: 'string', example: '{"flag":true}' },
            retries: { type: 'integer', default: 0 },
            preview: { type: 'boolean', const: false },
          },
        },
        encoding: { metadata: { contentType: 'application/json' } },
      },
    },
    {
      record: {
        allOf: [
          { required: ['count'], properties: { count: { type: 'number', default: 0 } } },
          { properties: { label: { type: 'string' } } },
        ],
      },
    },
  )
  const [file, params, timeout, options, metadata, plain, retries, preview] = op.bodies[0].fields
  assert.equal(file.type, 'file')
  assert.deepEqual(params, { type: 'json', name: 'params', value: '{}', required: true, specRows: [] })
  assert.equal(timeout.value, '60')
  assert.equal(timeout.hasDefault, undefined)
  assert.equal(retries.hasDefault, true)
  assert.equal(preview.hasDefault, true)
  assert.equal(options.type, 'json')
  assert.deepEqual(JSON.parse(options.value), { label: 'foo', count: 0 })
  assert.deepEqual(options.specRows[1], {
    path: ['count'],
    type: 'number',
    required: true,
    hasDefault: true,
  })
  assert.equal(metadata.type, 'part')
  assert.deepEqual(JSON.parse(metadata.value), [{ count: 5 }, { label: 'bar', count: 0 }])
  assert.deepEqual(metadata.specRows[1], {
    path: [0, 'label'],
    type: 'string',
    required: false,
    omitted: true,
    placeholder: true,
    value: '',
  })
  assert.deepEqual(metadata.specRows[3].path, [1, 'count'])
  assert.deepEqual(plain.specRows, [{ path: ['flag'], inferred: true, type: 'boolean' }])
})

test('읽기 전용, 인증 정보와 외부 참조는 요청과 생략 항목에 유입되지 않는다', () => {
  const op = request({
    'multipart/form-data': {
      schema: {
        properties: {
          params: {
            type: 'string',
            contentMediaType: 'application/json',
            example: '{"allowed":"ok","password":"hidden","constructor":"hidden","readonly":"hidden"}',
            contentSchema: {
              required: ['readonly', 'password'],
              properties: {
                readonly: { readOnly: true },
                internal: { format: 'password', default: 'hidden' },
                token: { example: 'hidden' },
                label: { example: 'Bearer%20hidden' },
                unavailable: { $ref: 'https://outside.example.test/hidden' },
              },
            },
          },
        },
      },
    },
  })
  assert.deepEqual(JSON.parse(op.bodies[0].fields[0].value), { allowed: 'ok' })
  assert.doesNotMatch(JSON.stringify(op), /hidden|readonly|constructor|password|token/)
  assert.match(op.warnings.join(' '), /외부 참조/)
})

test('선택 항목의 순환 스키마도 깊이와 처리량 제한을 따른다', () => {
  const ref = { $ref: '#/components/schemas/branch' }
  const expand = (keys) =>
    request(
      { 'application/json': { schema: ref } },
      {
        branch: { properties: Object.fromEntries(keys.map((k) => [k, ref])) },
      },
    )
  assert.match(expand(['child']).warnings.join(' '), /순환/)
  assert.throws(() => expand(['a', 'b', 'c', 'd']), /너무 복잡/)
})
