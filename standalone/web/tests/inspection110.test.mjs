import { test } from 'node:test'
import assert from 'node:assert/strict'
import { register99 } from '../src/shared/fileExchange99.js'
import {
  responseColumn,
  linesForJson,
  requestView,
  bodyArgument,
  withRegistration,
} from '../src/features/builder/exchange110.js'
import {
  testRead,
  filterSample100,
  exchangeFor,
  registrationTrial,
} from '../src/features/builder/testRead.js'

test('110 · request preview preserves typed values, explicit null and an opaque file descriptor', () => {
  const params = ['count', 'include', 'names', 'other'].map((name, i) => ({
    name,
    in: 'body',
    wire_name: 'params.' + name,
    type: ['integer', 'boolean', 'array', 'string'][i],
    nullable: i === 3,
    constraints: { nullable: i === 3 },
  }))
  const tool = {
    method: 'POST',
    url: 'https://example.test/query',
    request_settings: {
      body: { id: 'fixed', params: {} },
      json_part: 'data',
      extra: [{ key: 'X-Token', value: 'not-for-display' }],
    },
    inputs: [...params, { in: 'file', name: 'asset', wire_name: 'document' }],
  }
  const v = requestView(tool, {
    count: 0,
    include: false,
    names: ['A', 'B'],
    other: null,
    asset: [{ name: 'sealed.bin', size: 18 }],
  })
  assert.deepEqual(v.body, {
    id: 'fixed',
    params: { count: 0, include: false, names: ['A', 'B'], other: null },
  })
  assert.equal(bodyArgument(tool, ['params', 'names', 0]).name, 'names')
  assert.equal(bodyArgument(tool, ['id']), undefined)
  assert.equal(v.headers['Content-Type'], 'multipart/form-data')
  assert.doesNotMatch(JSON.stringify(v), /not-for-display/)
  assert.equal(v.json_part, 'data')
  assert.deepEqual(v.files, [{ key: 'document', name: 'sealed.bin', size: 18 }])
  assert.deepEqual(tool.request_settings.body, { id: 'fixed', params: {} })
  assert.ok(!Object.hasOwn(requestView({ method: 'GET', url: tool.url, inputs: [] }, {}), 'body'))
})

test('110 · field selection follows the physical JSON path or a unique current matrix column', () => {
  const id = { path: 'id' },
    name = { path: '$[].name' }
  const options = { request_settings: { matrix: true }, fields: [id, name] }
  const data = {
    columns: ['name', 'id'],
    rows: [
      ['x', 'x'],
      ['x', 'x'],
    ],
  }
  assert.equal(responseColumn(options, data, ['rows', 1, 1]), id)
  assert.equal(responseColumn(options, data, ['rows', 1, 0]), name)
  assert.equal(responseColumn(options, data, ['columns', 1]), undefined)
  assert.equal(responseColumn(options, { ...data, columns: ['id', 'id'] }, ['rows', 0, 0]), undefined)
  const nested = { path: 'items[].parts[].id' }
  assert.equal(responseColumn({ fields: [nested] }, {}, ['items', 2, 'parts', 1, 'id']), nested)
  assert.equal(responseColumn({ fields: [id], result_path: 'items' }, {}, ['items', 2, 'id']), id)
  assert.equal(
    responseColumn({ fields: [id], result_path: 'items' }, {}, ['items', 2, 'other', 'id']),
    undefined,
  )
  assert.equal(responseColumn({ fields: [id], result_path: 'items' }, {}, ['items.id']), undefined)
})

test('110 · JSON search traverses folded arrays and rendering is bounded', () => {
  const raw = {
    rows: [
      { name: 'Alpha', state: false },
      { name: 'bravo', state: null },
    ],
    empty: [],
  }
  const fold = new Set(['["rows"]'])
  const visible = linesForJson(raw, fold, '', 138)
  assert.equal(visible.find((l) => l.folded).path[0], 'rows')
  assert.equal(
    visible.some((l) => l.text === '"bravo"'),
    false,
  )
  assert.deepEqual(
    linesForJson(raw, fold, 'BRAV', 138).map((l) => l.path),
    [['rows', 1, 'name']],
  )
  assert.equal(linesForJson(Array(400).fill('test'), new Set(), '', 136).length, 136)
  assert.equal(
    linesForJson(raw, new Set(), '', 138).some((l) => l.text === 'null'),
    true,
  )
  assert.equal(
    linesForJson(raw, new Set(), '', 138).some((l) => l.text === 'false'),
    true,
  )
})

const fields = [{ path: 'count', type: 'integer', label: '건수' }]
const op = {
  id: 'search',
  version: 1,
  http101: true,
  method: 'GET',
  inputs: [{ name: 'line', in: 'query', type: 'string', required: true }],
  fields,
}
const link = {
  id: 'read',
  version: 1,
  operation_id: 'search',
  inputs: { line: { input: 'run' } },
  outputs: ['count'],
  filters: [],
  match: 'all',
}
const trial = { line: 'A' }
const lookup = () => null
test('110 · a filter reuses the inspected request. Only the projection is serializable', async () => {
  const inspection = {
    http_status: 200,
    response: { count: 0, note: 'not-in-definition' },
    request: { url: '/search?line=A' },
  }
  const bridge = {
    submit: async (body) => {
      assert.ok(body.inspect && body.transient)
      return {
        inspection,
        result: { status: 'succeeded', completeness: 'complete', items: [{ row: { count: 0 } }] },
      }
    },
  }
  const reply = await testRead({ bridge, op, link, trial, lookup, alive: () => true, notify: () => {} })
  const filtered = filterSample100(
    reply,
    { ...link, filters: [{ field: 'count', op: 'gt', value: 1 }] },
    lookup,
    trial,
  )
  assert.equal(filtered.count, 0)
  assert.equal(exchangeFor(filtered)[0], inspection)
  assert.equal(filterSample100(reply, link, lookup, { line: 'B' }), null)
  assert.doesNotMatch(JSON.stringify({ reply, filtered, link }), /not-in-definition/)
  const seed = withRegistration(
    { id: op.id, version: 1, args: trial, rows: [{ count: 0 }] },
    { status: 200, inspection, raw: inspection.response },
  )
  const a = registrationTrial({ seed, op, link, trial, lookup })
  assert.deepEqual(exchangeFor(a)[0], inspection)
  assert.equal(registrationTrial({ seed, op, link, trial: { line: 'B' }, lookup }), null)
  assert.doesNotMatch(JSON.stringify(seed), /not-in-definition/)
})

test('110 · partial and failed calls never provide preceding rows as a complete response', async () => {
  const many = {
    ...link,
    inputs: {
      line: { result: { job_id: 'previous', connection_id: 'start', field: 'id', mode: 'each' } },
    },
  }
  const data = { stamp: 'same', items: ['A', 'B', 'C'].map((id) => ({ row: { id } })) }
  for (const status of [404, 200]) {
    const calls = []
    const bridge = {
      submit: async ({ arguments: values }) => {
        calls.push(values.line)
        const inspection = { request: { url: '/?line=' + values.line }, http_status: status }
        if (values.line === 'A')
          return {
            result: { status: 'succeeded', completeness: 'complete', items: [{ row: { count: 42 } }] },
            inspection: { http_status: 200 },
          }
        if (status === 404) throw Object.assign(Error('NOT_FOUND'), { inspection })
        return { result: { status: 'partial', completeness: 'partial', items: [] }, inspection }
      },
    }
    await assert.rejects(
      testRead({
        bridge,
        op,
        link: many,
        trial: {},
        lookup: () => data,
        alive: () => true,
        notify: () => {},
      }),
      (err) => {
        assert.equal(err.data110.length, 1)
        const [failure] = err.data110
        assert.equal(failure.http_status, status)
        assert.equal(failure.request.url, '/?line=B')
        assert.match(failure.notice, /2번째 요청/)
        assert.doesNotMatch(JSON.stringify(failure), /42/)
        return true
      },
    )
    assert.deepEqual(calls, ['A', 'B'])
  }
})

test('110 · fixed JSON and text bodies keep their value and media type before a call', () => {
  const op = { method: 'POST', url: 'https://example.test/action', inputs: [] }
  const json = requestView(
    { ...op, request_settings: { json: '{"params":{"enabled":false},"page":0}' } },
    {},
  )
  assert.deepEqual(json.body, { params: { enabled: false }, page: 0 })
  assert.equal(json.headers['Content-Type'], 'application/json')
  const text = requestView(
    {
      ...op,
      request_settings: { body_type: 'text', text: '<ticket/>', content_type: 'application/xml' },
    },
    {},
  )
  assert.equal(text.body, '<ticket/>')
  assert.equal(text.headers['Content-Type'], 'application/xml')
  const linked = {
    ...op,
    inputs: [{ in: 'body', name: 'slot', type: 'integer' }],
    request_settings: { json: '{"params":[null]}', bindings: [{ path: ['params', 0], input: 'slot' }] },
  }
  assert.deepEqual(requestView(linked, { slot: 4 }).body, { params: [4] })
  assert.equal(bodyArgument(linked, ['params', 0]).name, 'slot')
  assert.equal(bodyArgument(linked, ['params']), undefined)
})

test('110 · forms preserve order, JSON strings and JSON parts without creating an empty JSON body', () => {
  const op = { method: 'POST', url: 'https://example.test/action', inputs: [] }
  const form = [
    { key: 'tag', value: 'A B' },
    { key: 'tag', value: '' },
  ]
  const url = requestView({ ...op, request_settings: { body_type: 'urlencoded', form } }, {})
  assert.deepEqual(url.form, form)
  assert.equal(url.headers['Content-Type'], 'application/x-www-form-urlencoded')
  assert.ok(!Object.hasOwn(url, 'body'))
  const fields = requestView(
    {
      ...op,
      request_settings: {
        body_type: 'multipart',
        form: [
          { key: 'params', json: '{"n":1}' },
          { key: 'context', json: '{"n":1}', part: true },
        ],
      },
    },
    {},
  )
  assert.deepEqual(fields.form, [
    { key: 'params', value: '{"n":1}' },
    { key: 'context', value: { n: 1 }, part: true },
  ])
  assert.equal(fields.headers['Content-Type'], 'multipart/form-data')
  assert.ok(!Object.hasOwn(fields, 'body'))
})

test('110 · named uploads with bound fields and binary files use the registered media type', () => {
  const file = { in: 'file', name: 'asset', wire_name: 'first' }
  const op = { method: 'POST', url: 'https://example.test/file', inputs: [file] }
  const file_parts = [
    { name: 'first', content_type: 'application/pdf' },
    { name: 'second', content_type: 'text/csv' },
  ]
  const files = [
    { name: 'report.pdf', size: 4 },
    { name: 'rows.csv', size: 7 },
  ]
  const v = requestView(
    {
      ...op,
      inputs: [file, { in: 'body', name: 'slot', type: 'string' }],
      request_settings: {
        file_parts,
        form: [{ key: 'params', json: '{"id":null}', bindings: [{ path: ['id'], input: 'slot' }] }],
      },
    },
    { asset: files, slot: 'A' },
  )
  assert.deepEqual(v.form, [{ key: 'params', value: '{"id":"A"}' }])
  assert.deepEqual(
    v.files.map((f) => f.key),
    ['first', 'second'],
  )
  assert.equal(v.headers['Content-Type'], 'multipart/form-data')
  assert.ok(!Object.hasOwn(v, 'body'))
  const binary = requestView(
    { ...op, request_settings: { body_type: 'binary', file_parts: file_parts.slice(0, 1) } },
    { asset: files[0] },
  )
  assert.equal(binary.headers['Content-Type'], 'application/pdf')
  assert.ok(!Object.hasOwn(binary, 'body'))
})

test('110 · trial file calls require every declared original and send them in part order', async () => {
  const input = { name: 'asset', type: 'array', in: 'file', required: true, wire_name: 'first' }
  const upload = {
    ...op,
    method: 'POST',
    inputs: [input],
    request_settings: { file_parts: [{ name: 'first' }, { name: 'second' }] },
  }
  const attachments = await Promise.all(
    ['one.pdf', 'two.pdf'].map((n, i) => register99(new File(['value' + i], n), ['*'], true)),
  )
  const sent = []
  const bridge = {
    call: async (path, payload) => {
      sent.push([path, payload])
      return { result: { status: 'succeeded', completeness: 'complete', items: [{ row: { count: 1 } }] } }
    },
  }
  const invoke = (asset) =>
    testRead({
      bridge,
      op: upload,
      link: { ...link, inputs: { asset: { input: 'files' } } },
      trial: { asset },
      lookup,
      alive: () => true,
      notify: () => {},
    })
  await assert.rejects(invoke([undefined, attachments[1]]), /2개/)
  await assert.rejects(invoke([attachments[0]]), /2개/)
  assert.equal(sent.length, 0)
  await invoke(attachments)
  assert.equal(sent.length, 1)
  assert.equal(sent[0][0], 'file-probe')
  assert.equal(sent[0][1].confirm_file, true)
  assert.deepEqual(sent[0][1].files, [
    { name: 'one.pdf', content: btoa('value0') },
    { name: 'two.pdf', content: btoa('value1') },
  ])
  assert.deepEqual(sent[0][1].arguments, {})
})
