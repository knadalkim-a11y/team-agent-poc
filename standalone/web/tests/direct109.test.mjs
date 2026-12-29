import test from 'node:test'
import assert from 'node:assert/strict'
import {
  initial109,
  read108,
  prepare109,
  matchRoute,
  receive109,
  wire109,
  fieldURL108,
  splitPrefix108,
} from '../src/features/tools/request109.js'
import { restore109, parsePayload109, matrix109, write109 } from '../src/features/tools/payload109.js'
import { request101 } from '../src/features/tools/http101.js'

const base = 'https://assets.example.test'
const draft = (raw = base + '/assets', method = 'GET') => ({ ...initial109(null, method), raw })
const approval = (d, extra = {}) => {
  const { origin, path, method } = read108(d)
  return {
    id: 'svc-test',
    name: 'Read',
    origin,
    path,
    method,
    kind: 'none',
    ready: true,
    read: true,
    ...extra,
  }
}
const plan = (d, extra = {}) => prepare109(d, null, approval(d, extra))
const receive = (prepared, observed, current) =>
  receive109(prepared, { http_status: 200, status: 'succeeded', observed }, current, { apis: [] })
test('A literal GET needs no input, body or credentials. An exact service has priority.', () => {
  const d = draft()
  const plain = plan(d)
  assert.equal(plain.full, d.raw)
  assert.equal(plain.body, undefined)
  assert.deepEqual(plain.op.inputs, [])
  assert.equal(plain.protected, false)
  const allowed = approval(d)
  assert.equal(matchRoute([allowed], read108(d)), allowed)
  for (const other of [
    draft(d.raw, 'POST'),
    draft(d.raw + '/more'),
    draft(d.raw.replace('https:', 'http:')),
    draft(d.raw.replace('test/', 'test:8443/')),
  ])
    assert.equal(matchRoute([allowed], read108(other)), undefined)
  assert.throws(() => prepare109(d), /허용/)
  assert.throws(() => plan(d, { ready: false, kind: 'service' }), /토큰/)
  assert.deepEqual(splitPrefix108('Post ' + d.raw), { method: 'POST', raw: d.raw })
})
test('Path, fixed and variable query, personal token and optional vendor headers are independent', () => {
  const d = draft('https://git.example.test/repos/{owner}/{repo}/issues?state=open&page={page}')
  d.headers = [
    { key: 'Accept', value: 'application/vnd.github+json' },
    { key: 'X-GitHub-Api-Version', value: '2022-11-28' },
  ]
  d.fills = { owner: 'ops', repo: 'workflow', page: '2' }
  const r = plan(d, { kind: 'personal', header: 'Authorization', scheme: 'bearer' })
  assert.equal(r.headers.Authorization, 'Bearer ••••••••')
  assert.equal(r.full, 'https://git.example.test/repos/ops/workflow/issues?state=open&page=2')
  assert.deepEqual(
    r.op.inputs.map((p) => p.name),
    ['owner', 'repo', 'page'],
  )
  assert.deepEqual(r.op.request_settings.extra, d.headers)
  assert.equal(request101(r.op, r.values).url, r.full)
  assert.equal(initial109(r.op).body, '')
  assert.equal(read108(initial109(r.op)).entries.at(-1).value, '')
  assert.match(wire109(r), /X-GitHub-Api-Version/)
  assert.throws(() => fieldURL108(d.raw, 'owner', 'abc', false, true), /이미/)
})
test('Pasting JSON preserves non-string leaves. Only chosen fields become tool inputs and trial values stay out', () => {
  const d = draft(base + '/search?count=2', 'POST')
  d.variables = ['count']
  d.body = JSON.stringify({
    filter: { ids: 'ID-A,ID-B', enabled: false },
    columns: ['code', 'total'],
    count: 10,
    limit: 0,
    cursor: null,
  })
  d.bodyKeys = ['filter.ids', 'filter.enabled', 'count']
  d.fieldLabels = { 'filter.ids': '번호' }
  const r = plan(d, { kind: 'service', header: 'Authorization', scheme: 'bearer', proof: true })
  assert.equal(r.headers['Content-Type'], 'application/json')
  assert.equal(r.headers['X-User-Proof'], '••••••••')
  assert.doesNotMatch(JSON.stringify(r.op), /ID-A/)
  assert.deepEqual(r.op.request_settings.body, {
    filter: {},
    columns: ['code', 'total'],
    limit: 0,
    cursor: null,
  })
  assert.deepEqual(r.values, {
    count: '2',
    filter_ids: 'ID-A,ID-B',
    filter_enabled: false,
    body_count: 10,
  })
  const actual = { ...r.values, body_count: 30, filter_ids: 'ID-C', filter_enabled: true }
  const restored = restore109(r.op, actual)
  assert.deepEqual(restored, { ...JSON.parse(d.body), filter: { ids: 'ID-C', enabled: true }, count: 30 })
  assert.deepEqual(request101(r.op, actual).body, restored)
  assert.deepEqual(r.op.request_settings.body.filter, {})
  const e = initial109(r.op)
  assert.deepEqual(e.bodyKeys, d.bodyKeys)
  assert.equal(e.inputTypes['filter.enabled'], 'boolean')
  assert.equal(JSON.parse(e.body).filter.ids, '')
  assert.throws(() => restore109(r.op, {}), /번호/)
})
test('Response matrix keeps empty cells, rejects invalid rows and assigns by column name', () => {
  const r = plan(draft(base + '/read', 'POST'))
  const table = receive(r, {
    columns: ['location', 'price', 'flag', 'code'],
    rows: [
      ['A', null, false, null],
      ['B', 3, true, null],
    ],
    rowCount: 2,
  })
  assert.equal(table.op.request_settings.matrix, true)
  assert.equal(table.op.result_path, '$[]')
  assert.deepEqual(
    table.fields.map((f) => f.type),
    ['string', 'integer', 'boolean', 'string'],
  )
  assert.equal(table.fields[1].nullable, true)
  assert.equal(table.fields[3].nullable, true)
  assert.equal(table.rows.length, 2)
  assert.deepEqual(receive(r, { columns: ['code'], rows: [] }).rows, [])
  for (const bad of [
    { columns: ['code', 'code'], rows: [['a', 'b']] },
    { columns: ['code'], rows: [['a', 'b']] },
    { columns: ['credential'], rows: [['a']] },
  ])
    assert.throws(() => matrix109(bad))
})
test('An array, an object, a named nested list, and an empty success work without a special platform', () => {
  const r = plan(draft(base + '/wiki/api/v2/pages'), {
    kind: 'personal',
    scheme: 'basic',
    header: 'Authorization',
  })
  assert.match(wire109(r), /Basic •/)
  for (const [data, path, count] of [
    [[{ id: '1' }, { id: '2' }], '$[]', 2],
    [{ code: 'ok' }, '', 1],
    [
      {
        results: [
          { id: '1', title: 'a' },
          { id: '2', title: 'b' },
        ],
        meta: { limit: 10 },
      },
      'results[]',
      2,
    ],
  ]) {
    const got = receive(r, data)
    assert.equal(got.op.result_path, path)
    assert.equal(got.rows.length, count)
  }
  assert.match(receive(r, undefined).emptyMessage, /본문/)
  assert.equal(receive109(r, { status: 'preview', preview: true }, null, {}).preview, true)
})
test('No credentials, unsafe object paths, reserved headers, or invalid timeouts in the tool', () => {
  for (const body of [
    '{"headers":{"Authorization":"anything"}}',
    '{"X-User-Proof":"value"}',
    '{"data":"Bearer example"}',
    '{"qs":"ghp_example"}',
    '{"__proto__":{}}',
    '{bad}',
  ])
    assert.throws(() => parsePayload109(body))
  for (const key of [
    'Authorization',
    'Content-Type',
    'Cookie',
    'X-User-Proof',
    'Proxy-Authorization',
    'X-Forwarded-Host',
    'Host',
  ])
    assert.throws(() => plan({ ...draft(), headers: [{ key, value: 'invalid' }] }))
  for (const timeout of [-1, 0, 2.4, 91]) assert.throws(() => plan({ ...draft(), timeout }), /90/)
  assert.throws(() => read108(draft(base + '?access_token=hidden')))
  assert.throws(() => write109({}, 'x.__proto__.bad', 1))
  assert.equal({}.bad, undefined)
  assert.throws(() =>
    plan({
      ...draft(),
      headers: [
        { key: 'Accept', value: 'a' },
        { key: 'accept', value: 'b' },
      ],
    }),
  )
})
