import { editorLinks, reviewChoice } from '../src/features/builder/exchangeLinks.js'
import { reviewSources } from '../src/domain/reviewRefs.js'
import { linesForJson } from '../src/domain/dataflow/jsonLines.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { register99 } from '../src/shared/fileExchange99.js'
import {
  responseColumn,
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

function handover111() {
  const first = { id: 'api1', inputs: {}, outputs: ['code', 'count'] }
  const second = {
    id: 'api2',
    inputs: { alarm: { result: { job_id: 'start', connection_id: 'api1', field: 'code' } } },
    outputs: ['team'],
  }
  const fields = first.outputs.map((path) => ({ path, label: path }))
  const calls = [
    { l: first, op: { name: '목록 조회', inputs: [] }, fields },
    {
      l: second,
      op: { name: '조치 안내', inputs: [{ name: 'alarm', label: '점검 코드' }] },
      fields: [{ path: 'team', label: '담당' }],
    },
  ]
  const start = {
    node: { id: 'start' },
    no: '1',
    key: 'start',
    index: 0,
    calls,
    exits: [{ kind: 'next', to: 'review' }],
  }
  const review = {
    node: { id: 'review' },
    no: '2',
    key: 'review',
    title: '결과 확인',
    index: 1,
    calls: [],
    exits: [],
  }
  const steps = [start, review]
  const p = { published: true, steps, byId: new Map(steps.map((t) => [t.key, t])) }
  const model = { calls: new Map(calls.map((c) => [c.l.id, { ...c, step: start }])) }
  return {
    first,
    second,
    review,
    start,
    fields,
    p,
    model,
    links: () => editorLinks(p, model, 'start', first),
  }
}
test('111 · 같은 작업의 다음 API와 담당자 확인을 함께 표시하고, 해제해도 다른 참조를 지킨다', () => {
  const { links, review, fields, second } = handover111()
  const x = links()
  assert.deepEqual(
    x.outputs.get('code').map((t) => [t.kind, t.api, t.label]),
    [['api', second.id, '점검 코드 입력']],
  )
  const initial = reviewChoice(x.recipient, fields[0])
  assert.ok(!initial.checked && !initial.needsFallback)
  const original = structuredClone(second)
  review.node.review_source = initial.update()
  assert.deepEqual(
    reviewSources(review.node).map((r) => r.connection_id),
    ['api2', 'api1'],
  )
  assert.deepEqual(
    links()
      .outputs.get('code')
      .map((t) => t.kind),
    ['api', 'human'],
  )
  const added = reviewChoice(links().recipient, fields[1])
  review.node.review_source = added.update()
  const remove = reviewChoice(links().recipient, fields[0])
  assert.equal(remove.checked, true)
  review.node.review_source = remove.update()
  assert.equal(reviewSources(review.node)[1].field, 'count')
  assert.deepEqual(second, original)
})
test('111 · 경로 누락, 여러 담당자, 확인 근거를 단일 체크로 덮어쓰지 않는다', () => {
  const { links, p, review, start, fields } = handover111()
  start.exits.push({ kind: 'fail', to: 'review' })
  const option = reviewChoice(links().recipient, fields[0])
  assert.equal(option.needsFallback, true)
  review.node.review_source = option.update('note')
  assert.equal(reviewSources(review.node)[1].whenMissing, 'note')
  review.node.confirmation_items = [{ basis: option.source }]
  assert.ok(!reviewChoice(links().recipient, fields[0]))
  const other = { ...review, node: { id: 'other' }, key: 'other', index: 2 }
  p.steps.push(other)
  p.byId.set(other.key, other)
  start.exits.push({ kind: 'match', to: other.key })
  assert.equal(links().recipient, null)
})

test('111 · 합류하는 다른 경로에 자동으로 넘어가는 항목을 단일 체크로 바꾸지 않는다', () => {
  const { p, review, start, links } = handover111()
  const other = { ...start, key: 'other', node: { id: 'other' }, index: 1 }
  review.index = 2
  p.steps.splice(1, 0, other)
  p.byId.set('other', other)
  assert.equal(links().recipient, null)
})

test('114 · JSON file requests show Base64 placeholders in the actual JSON slots', () => {
  const slot = { name: null, contentType: null, content: null }
  const json = JSON.stringify({ sheets: [slot, slot], note: null })
  const op = {
    method: 'POST',
    url: 'https://example.test/report',
    inputs: [
      { in: 'file', name: 'sheets', type: 'array' },
      { in: 'body', name: 'description', type: 'string' },
    ],
    request_settings: {
      json,
      bindings: [{ input: 'description', path: ['note'] }],
      json_files: [0, 1].map((i) => ({
        path: ['sheets', i, 'content'],
        name_path: ['sheets', i, 'name'],
        type_path: ['sheets', i, 'contentType'],
      })),
      file_parts: ['a', 'b'].map((name) => ({ name, content_type: 'text/csv' })),
      extra: [{ key: 'X-Token', value: 'not-for-display' }],
    },
  }
  const files = ['점검.csv', '분석.csv'].map((name) => ({ name, content: 'AAH/', size: 3 }))
  const view = requestView(op, { sheets: files, description: '점검 · EQ-0152' })
  assert.equal(view.headers['Content-Type'], 'application/json')
  assert.equal(view.json_part, undefined)
  assert.deepEqual(view.body, {
    note: '점검 · EQ-0152',
    sheets: files.map(({ name }) => ({
      name,
      contentType: 'text/csv',
      content: '[Base64 · ' + name + ']',
    })),
  })
  assert.doesNotMatch(JSON.stringify(view), /AAH|not-for-display/)
  assert.equal(op.request_settings.json, json)
  assert.equal(requestView(op, {}).body.sheets[0].content, '[파일 내용 생략]')
  const secret = requestView(op, {
    sheets: [{ name: 'Bearer secret.csv' }],
    description: 'Bearer secret',
  })
  assert.doesNotMatch(JSON.stringify(secret), /secret/)
  assert.equal(secret.body, '[요청 본문 생략]')
})
test('114 · JSON root file is displayed as a single redacted value', () => {
  const op = {
    method: 'POST',
    url: 'https://example.test/report',
    inputs: [{ in: 'file', name: 'file' }],
    request_settings: { json: 'null', json_files: [{ path: [] }], file_parts: [{ name: 'doc' }] },
  }
  const view = requestView(op, {
    file: { file: { name: '점검.pdf', size: 9 }, content: 'not-for-display' },
  })
  assert.equal(view.headers['Content-Type'], 'application/json')
  assert.equal(view.body, '[Base64 · 점검.pdf]')
  assert.doesNotMatch(JSON.stringify(view), /not-for-display/)
})
