import assert from 'node:assert/strict'
import test from 'node:test'
import {
  authName,
  checkDocument,
  displayExample,
  documentAddress,
  documentInput,
  exampleRows,
  importIssue,
  maxDocumentSize,
  needsAuth,
  previewDocument,
  registrationSample,
  responseChoices,
} from '../src/features/tools/openapi.js'
import { request101, valueError101 } from '../src/features/tools/http101.js'
import { validateLink } from '../src/domain/connections/plan.js'
import { trialPlan } from '../src/domain/graph/connectionPlan.js'
import { requests } from '../src/domain/graph/requestPlan.js'
import { constraintIssue, validateValue, wireValues } from '../src/domain/connections/inputs.js'

test('a preview is a read of one OpenAPI document, never a save or a call to the described API', async () => {
  let sent
  const source = '\uFEFFopenapi: 3.0.3\ninfo:\n  title: Basic information\n  version: "1"\npaths: {}\n'
  const doc = await previewDocument(
    source,
    async (payload) => {
      sent = payload
      return { operations: [{ key: 'GET /items' }, { key: 'removed:1', mode: 'removed' }] }
    },
    'service',
  )
  assert.deepEqual(sent, {
    action: 'api_import_preview',
    expected_revision: 0,
    service_id: 'service',
    source_text: source,
  })
  assert.deepEqual(doc.operations, [{ key: 'GET /items' }])
  await assert.rejects(
    previewDocument('{"openapi": "3.0.3"}', async () => ({ operations: [] })),
    /paths/,
  )
})

test('addresses, request bodies, oversized text and visible credentials are refused before submitting', async () => {
  let submitted = false
  for (const raw of [
    'http://example.test/query',
    '{"equipmentNo":"A"}',
    'openapi: 3.0.3\n' + '가'.repeat(Math.ceil(maxDocumentSize / 3)),
    'Authorization: Bearer hidden-example-only',
    '"refreshToken": "dummy"',
    'Cookie: session=example',
    'openapi: 3.0.3\nX-API-Key: example',
    'openapi: 3.0.3\napi_key: example',
    'openapi: 3.0.3\nhttps://example.test?q=3&accessToken=x',
  ]) {
    await assert.rejects(
      previewDocument(raw, () => {
        submitted = true
      }),
      /OpenAPI|인증값|명세가 너무/,
    )
  }
  assert.equal(submitted, false)
  assert.doesNotThrow(() =>
    checkDocument(
      'openapi: 3.0.3\nsecuritySchemes:\n  token:\n    type: http\n    scheme: bearer\nsecurity:\n  - token: []',
    ),
  )
  assert.doesNotThrow(() =>
    checkDocument('{"securitySchemes":{"apiKey":{"name":"X-API-Key","type":"apiKey","in":"header"}}}'),
  )
})

test('credential alternatives are described without inventing a credential or requiring anonymous access', () => {
  const bearer = { header: 'Authorization', scheme: 'bearer' }
  const both = [[bearer, { header: 'X-API-Key', scheme: 'apiKey' }]]
  assert.match(authName(both), /Authorization · Bearer \+ X-API-Key/)
  assert.equal(needsAuth(both), true)
  for (const rules of [null, [], [[], [bearer]]]) assert.equal(needsAuth(rules), false)
  assert.match(authName([[], [bearer]]), /인증 없이 가능/)
  assert.match(authName([]), /인증 요구 없음/)
  assert.match(authName(null), /명세에 없음/)
})

test('relative servers require an explicit origin, and unsupported entries stay disabled', () => {
  const op = { url: '/v2/sites/{id}', inputs: [{ name: 'id' }] }
  assert.equal(
    documentAddress(op, 'https://ems.example.test:8443/'),
    'https://ems.example.test:8443/v2/sites/{id}',
  )
  for (const origin of [
    '',
    'ftp://example.test',
    'https://x:bad',
    'https://a:b@example.test',
    'https://example.test/unwanted',
  ])
    assert.throws(() => documentAddress(op, origin), /서버/)
  assert.equal(importIssue(op), '')
  assert.match(importIssue({ ...op, inputs: [{ name: 'auth', wire_name: 'Authorization' }] }), /인증/)
  assert.match(importIssue({ ...op, state: 'deprecated' }), /사용 중단/)
  assert.equal(importIssue({ error: 'oneOf' }), 'oneOf')
})

test('response viewer keeps errors, empty lists, zero and false separate from populated success samples', () => {
  const ok = {
    items: [
      { meta: { count: 0 }, active: false },
      { meta: { count: 4 }, active: true },
    ],
  }
  const alt = { items: [{ meta: { count: 9 }, active: true }] }
  const op = {
    result_path: 'items',
    fields: [
      { path: 'meta.count', label: '건수' },
      { path: 'active', label: '가동' },
    ],
    preview: {
      statuses: [
        { code: '400', description: '입력 확인', labels: { message: '오류 내용' } },
        { code: '200', description: '성공' },
      ],
      response_examples: [
        { code: '400', value: { message: 'invalid' } },
        { code: '200', value: { items: [] } },
        { code: '200', value: ok },
        { code: '200', value: alt },
      ],
    },
  }
  const cases = responseChoices(op)
  assert.deepEqual(
    cases.map((x) => x.code),
    ['200', '200', '200', '400'],
  )
  assert.equal(exampleRows(op, cases[0]).count, 0)
  assert.deepEqual(exampleRows(op, cases[1]).rows, [
    [0, false],
    [4, true],
  ])
  assert.equal(exampleRows(op, cases[3]).fields[0].label, '오류 내용')
  assert.deepEqual(registrationSample(op, 3), { index: 1, value: ok })
  assert.deepEqual(registrationSample(op, 2), { index: 2, value: alt })
  assert.equal(exampleRows(op, { success: true }), null)
  assert.equal(displayExample(false), '아니요 · false')
  assert.equal(displayExample(null), 'null')
  assert.equal(displayExample(undefined), '예시 없음')
  assert.equal(displayExample(0), '0')
})

test('wire types and input constraints agree across a document trial and GSOP', () => {
  const fields = [
    {
      name: 'zone',
      in: 'query',
      type: 'array',
      constraints: { items: { type: 'integer', minimum: 0 }, minItems: 1 },
    },
    {
      name: 'rate',
      in: 'body',
      type: 'number',
      constraints: { minimum: 0, exclusiveMaximum: 100 },
      required_with_body: true,
    },
    { name: 'enabled', in: 'body', type: 'boolean' },
    { name: 'ticket', in: 'body', type: 'string', constraints: { nullable: true } },
    { name: 'on', in: 'body', type: 'string', format: 'date' },
  ]
  const values = { zone: [0, 3], rate: 0, enabled: false, ticket: null, on: '2028-02-29' }
  const inputs = fields.map((f) => documentInput(f, values[f.name]))
  assert.equal(inputs[4].type, 'date')
  assert.equal(inputs[2].example, 'false')
  assert.equal(inputs[0].example, '[0,3]')
  const op = { url: '/state', origin101: 'https://example.test', method: 'POST', inputs, values }
  const req = request101(op, values)
  assert.deepEqual(req.args, values)
  assert.deepEqual(req.body, { rate: 0, enabled: false, ticket: null, on: '2028-02-29' })
  assert.match(req.url, /\?zone=0&zone=3$/)
  assert.deepEqual(request101(op, { zone: [3] }).body, {})
  assert.match(valueError101(inputs[0], [false], op), /1번째/)
  assert.match(valueError101(inputs[1], 100, op), /100 미만/)
  assert.match(valueError101(inputs[1], undefined, { ...op, values: { enabled: false } }), /본문/)
  assert.equal(valueError101(inputs[1], undefined, { ...op, values: { zone: [3] } }), '')
  assert.throws(() => wireValues(fields, { enabled: false }), /본문/)
  assert.deepEqual(wireValues(fields, { rate: 0, enabled: false }), { rate: 0, enabled: false })
  const call = { ...op, fields: [], read_only_post: true }
  assert.match(validateLink({ inputs: { enabled: { constant: false } }, outputs: [] }, call, []), /본문/)
  assert.equal(constraintIssue(fields[0], [0]), '')
  const filter = {
    name: 'filter',
    type: 'object',
    constraints: {
      properties: { line: { type: 'string', enum: ['a', 'b'] } },
      required: ['line'],
      additionalProperties: false,
    },
  }
  assert.match(constraintIssue(filter, {}), /line/)
  assert.match(constraintIssue(filter, { line: 'c' }), /허용값/)
  assert.match(constraintIssue(filter, { line: 'a', extra: 3 }), /extra/)
  assert.equal(constraintIssue(filter, { line: 'a' }), '')
})

test('a response envelope is not an extra row and sibling collections stay separate', () => {
  const empty = { success: true, value: { data: { items: [] }, total: 0 } }
  assert.equal(exampleRows({ result_path: 'data.items', fields: [{ path: 'date' }] }, empty).count, 0)
  assert.equal(exampleRows({ fields: [] }, empty).count, 0)
  const multi = { success: true, value: { parts: [1, 2], data: { names: ['A', 'B', 'C'] } } }
  const table = exampleRows({ fields: [] }, multi)
  assert.equal(table.count, undefined)
  assert.deepEqual(table.lists, [
    { path: 'parts', count: 2 },
    { path: 'data.names', count: 3 },
  ])
  assert.deepEqual(exampleRows({ fields: [] }, { success: true, value: [0, false] }).rows, [[0], [false]])
})

test('server URLs with user information and encoded key names do not enter import preview', () => {
  for (const url of [
    'https://user:demo@example.test/api',
    'https://example.test/api?api%5Fkey=demo',
    'https://example.test/api?access%5F%74oken=demo',
  ])
    assert.throws(() => checkDocument(JSON.stringify({ openapi: '3.0.3', servers: [{ url }] })), /인증값/)
})

test('nullable JSON values survive workflow trials, direct inputs and fixed sources without turning blanks into nulls', () => {
  for (const required of [true, false]) {
    const ticket = {
      name: 'ticket',
      in: 'body',
      type: 'string',
      required,
      constraints: { nullable: true, minLength: 1 },
      enum: ['confirmed'],
    }
    const op = {
      method: 'POST',
      read_only_post: true,
      http101: true,
      inputs: [ticket],
      fields: [],
    }
    const expected = { ticket: null }
    assert.equal(validateValue(ticket, null), '')
    assert.deepEqual(wireValues(op.inputs, expected), expected)
    for (const source of [{ constant: null }, { input: 'userInput' }]) {
      const l = { id: 'report', inputs: { ticket: source }, outputs: [] }
      assert.equal(validateLink(l, op, []), '')
      assert.deepEqual(trialPlan(op, l, expected, () => {})[0].values, expected)
      const run = (values) =>
        requests({ key: 'job' }, { l, op }, { kind: 'all' }, { values }, new Map(), 100)[0].values
      assert.deepEqual(run({ userInput: null }), expected)
      if (source.input) {
        if (required) {
          assert.throws(() => run({}), /입력/)
          assert.throws(() => trialPlan(op, l, {}, () => {}), /값을 입력하세요/)
        } else {
          assert.deepEqual(run({}), {})
          assert.deepEqual(run({ userInput: '' }), {})
          assert.deepEqual(trialPlan(op, l, {}, () => {})[0].values, {})
        }
      }
    }
    for (const other of [
      { ...ticket, in: 'query' },
      { ...ticket, constraints: {} },
    ]) {
      const l = { inputs: { ticket: { constant: null } }, outputs: [] }
      assert.match(validateLink(l, { ...op, inputs: [other] }, []), /확인/)
      if (required) assert.throws(() => wireValues([other], expected), /입력/)
      else assert.deepEqual(wireValues([other], expected), {})
    }
  }
})

test('an explicit null selects a JSON body but never fills a missing upstream result', () => {
  const field = { name: 'memo', in: 'body', type: 'string', constraints: { nullable: true } }
  const code = { ...field, name: 'code', required_with_body: true }
  assert.deepEqual(wireValues([field, code], {}), {})
  assert.throws(() => wireValues([field, code], { memo: null }), /본문/)
  assert.deepEqual(wireValues([field, code], { code: null }), { code: null })
  const op = { method: 'POST', read_only_post: true, inputs: [field] }
  const link = { inputs: { memo: { result: { field: 'note', mode: 'one' } } } }
  assert.throws(() => trialPlan(op, link, {}, () => ({ items: [{ row: {} }] })), /앞 결과/)
})
