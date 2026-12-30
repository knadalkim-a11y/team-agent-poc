import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canEditDirect109,
  initial109,
  read108,
  prepare109,
  execute109,
  matchRoute,
  receive109,
  wire109,
  fieldURL108,
  splitPrefix108,
} from '../src/features/tools/request109.js'
import { restore109, parsePayload109, matrix109, write109 } from '../src/features/tools/payload109.js'
import { request101 } from '../src/features/tools/http101.js'
import { preview109 } from '../src/features/tools/views109.js'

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

test('Existing HTTP definitions use the composer unless the stored contract needs a specialized editor', () => {
  const original = { http101: true, inputs: [], url: base + '/assets', method: 'POST' }
  assert.ok(canEditDirect109(null))
  assert.ok(canEditDirect109(original))
  assert.ok(canEditDirect109({ ...original, request_settings: { timeout: 60 } }))
  const body = { name: 'payload', wire_name: 'payload', in: 'body', whole_body: true, type: 'array' }
  assert.ok(canEditDirect109({ ...original, inputs: [body] }))
  for (const patch of [
    { local: true },
    { example: { value: 1 } },
    { url: '/assets' },
    { inputs: [{ ...body, type: 'string' }] },
    { inputs: [{ ...body, in: 'file' }] },
    { inputs: [{ ...body, wire_name: 'constructor' }] },
    { inputs: [{ ...body, wire_name: 'x-user-proof' }] },
  ])
    assert.equal(canEditDirect109({ ...original, ...patch }), false)
})

test('Editing keeps typed URL and header inputs, optional omissions, usage limits and authorization', () => {
  const op = {
    http101: true,
    method: 'GET',
    url: base + '/assets/{line}?mode=live',
    service_id: 'svc-test',
    group_ids: ['inspection'],
    unit: '설비',
    state: 'deprecated',
    auth_requirements: [[{ scheme: 'apiKey', header: 'X-Service-Key' }]],
    inputs: [
      {
        in: 'path',
        name: 'lineId',
        wire_name: 'line',
        label: '라인 번호',
        type: 'integer',
        required: true,
      },
      {
        in: 'query',
        name: 'activeOnly',
        wire_name: 'active',
        label: '가동 중',
        type: 'boolean',
        required: false,
      },
      { in: 'query', name: 'devices', wire_name: 'ids', label: '대상', type: 'array', required: false },
      {
        in: 'header',
        name: 'seq',
        wire_name: 'X-Sequence',
        label: '순서',
        type: 'integer',
        required: false,
        constraints: { minimum: 0 },
      },
    ],
  }
  const d = initial109(op)
  d.fills = { line: '5' }
  const route = approval(d)
  const empty = prepare109(d, op, route)
  assert.deepEqual(empty.values, { lineId: 5 })
  assert.equal(empty.full, base + '/assets/5?mode=live')
  assert.equal(preview109(d, read108(d), route).address, empty.full)
  assert.equal(empty.headers['X-Sequence'], undefined)
  for (const field of ['inputs', 'unit', 'group_ids', 'state', 'auth_requirements', 'url'])
    assert.deepEqual(empty.op[field], op[field])
  d.fills.active = 'false'
  d.fills.ids = '["TRIAL-X","TRIAL-Y"]'
  d.headers[0].value = '7'
  const full = prepare109(d, op, route)
  assert.deepEqual(full.values, { lineId: 5, activeOnly: false, devices: ['TRIAL-X', 'TRIAL-Y'], seq: 7 })
  assert.equal(full.full, base + '/assets/5?mode=live&active=false&ids=TRIAL-X&ids=TRIAL-Y')
  assert.equal(preview109(d, read108(d), route).address, full.full)
  assert.deepEqual(full.op, empty.op)
  assert.deepEqual(initial109(full.op).fills, {})
  assert.equal(initial109(full.op).headers[0].value, '')
  d.headers[0].value = '-1'
  assert.throws(() => prepare109(d, op, route), /순서/)
  d.fills.line = '1.5'
  assert.throws(() => prepare109(d, op, route), /라인 번호/)
})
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
test('A direct edit keeps the selected root and its own column hints on a shared endpoint', () => {
  const r = plan(draft())
  const first = {
    ...r.op,
    id: 'a',
    can_use: true,
    result_path: 'events[]',
    fields: [{ path: 'events[].code', type: 'string', label: '기록 코드' }],
  }
  const current = {
    ...r.op,
    id: 'b',
    can_use: true,
    result_path: '',
    fields: [{ path: 'note', type: 'string', nullable: true, label: '요약 메모' }],
  }
  const response = {
    status: 'succeeded',
    http_status: 200,
    observed: { note: null, events: [{ code: 'ok' }] },
  }
  const result = receive109(r, response, current, { apis: [first, current] })
  assert.equal(result.op.result_path, '')
  assert.equal(result.observed.prior, current)
  assert.equal(result.fields[0].label, '요약 메모')
  assert.deepEqual(result.rows, [{ note: null }])
  assert.equal(Object.hasOwn(r.op, 'id'), false)
})
test('Response timeout accepts 1–600 integer seconds and survives editing', () => {
  assert.equal(draft().timeout, 75)
  for (const timeout of [1, '91', '600']) {
    const { op } = plan({ ...draft(), timeout })
    assert.equal(op.request_settings.timeout, Number(timeout))
    assert.equal(initial109(op).timeout, Number(timeout))
  }
  for (const timeout of [-1, 0, 2.4, '', '601', true]) {
    assert.throws(() => plan({ ...draft(), timeout }), { field: 'timeout', message: /1~600/ })
  }
})
test('No credentials, unsafe object paths or reserved headers in the tool', () => {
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

test('A POST file probe sends the original once and keeps bytes out of saved and retry state', async () => {
  const d = draft(base + '/upload?lang=ko', 'POST')
  const route = approval(d, { kind: 'service', scheme: 'bearer', header: 'Authorization' })
  const bytes = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0, 0, 15, 244)
  const file = new File([bytes], '보고서.xlsx')
  const calls = []
  const bridge = {
    submit: () => assert.fail('must not use the command retry cache'),
    call: async (path, command) => {
      calls.push({ path, command })
      return { ok: true, result: { status: 'succeeded', http_status: 200, observed: { status: 'done' } } }
    },
  }
  const r = await execute109(d, null, route, null, bridge, { apis: [] }, file)
  assert.equal(calls.length, 1)
  const [{ path, command }] = calls
  assert.equal(path, 'file-probe')
  assert.equal(command.confirm_file, true)
  assert.match(command.request_id, /^req-/)
  assert.equal(command.name, file.name)
  assert.equal(command.content, Buffer.from(bytes).toString('base64'))
  assert.deepEqual(command.arguments, {})
  assert.equal(command.api.url, d.raw)
  assert.equal(command.api.service_id, route.id)
  assert.equal(command.api.http101, true)
  assert.equal(command.api.read_only_post, false)
  assert.deepEqual(command.api.request_settings, { timeout: 75 })
  assert.deepEqual(command.api.inputs, [
    {
      in: 'file',
      name: 'attachment109',
      wire_name: 'file',
      type: 'array',
      label: '첨부 파일',
      required: true,
    },
  ])
  assert.equal(r.rows[0].status, 'done')
  assert.equal(JSON.stringify(r).includes(command.content), false)
  assert.equal(JSON.stringify(r.op).includes(file.name), false)
  assert.equal(JSON.stringify(r.op).includes('done'), false)
  assert.deepEqual(r.file, { name: file.name, size: file.size })
  assert.match(wire109(r), /Content-Type: multipart\/form-data/)
  assert.doesNotMatch(wire109(r), /Content-Type: application\/json/)
  assert.match(wire109(r), /file · 보고서.xlsx · 8 B/)
  assert.match(wire109(r), /Authorization: Bearer •/)
  const edit = initial109(r.op)
  assert.equal(edit.fileKey, 'file')
  assert.equal(edit.body, '')
  assert.throws(() => prepare109(edit, r.op, route), /다시 첨부/)
  assert.equal(prepare109(d, null, route).op.read_only_post, true)
})

test('File POST preserves JSON parts, query bindings and editable multipart keys', () => {
  const d = draft(base + '/upload?lang=ko', 'POST')
  const file = new File(['example'], 'sample.pdf')
  d.body = '{}'
  const route = approval(d)
  const plain = prepare109(d, null, route, null, file)
  assert.deepEqual(plain.op.request_settings, { timeout: 75, body: {}, json_part: 'payload' })
  d.fileKey = 'document'
  d.jsonKey = 'metadata'
  d.variables = ['lang']
  d.body = '{"details":{"region":"west","onlyActive":true}}'
  d.bodyKeys = ['details.region']
  const r = prepare109(d, null, route, null, file)
  assert.equal(r.op.inputs[0].wire_name, 'document')
  assert.equal(r.op.request_settings.json_part, 'metadata')
  assert.deepEqual(r.op.request_settings.body, { details: { onlyActive: true } })
  assert.deepEqual(r.values, { lang: 'ko', details_region: 'west' })
  assert.equal(r.op.url, base + '/upload?lang={lang}')
  assert.equal(r.full, d.raw)
  assert.match(wire109(r), /metadata · application\/json/)
  assert.match(wire109(r), /"region": "west"/)
  assert.doesNotMatch(wire109(r), /Content-Type: application\/json/)
  assert.equal(initial109(r.op).jsonKey, 'metadata')
  assert.equal(initial109(r.op).fileKey, 'document')
  assert.doesNotMatch(JSON.stringify(r.op), /sample.pdf|west/)
  assert.equal(prepare109(d, null, null, { id: 'svc-legacy' }, file).op.service_id, 'svc-legacy')
})

test('Malformed file probes and unapproved targets are rejected before sending', async () => {
  const d = draft(base + '/upload', 'POST')
  const route = approval(d)
  const file = new File(['data'], 'sample.pdf')
  const probe = (patch, target = route, selected = file) =>
    execute109({ ...d, ...patch }, null, target, null, {}, {}, selected)
  await assert.rejects(probe({ method: 'GET' }), /POST/)
  await assert.rejects(probe({ raw: base + '/upload/{path}' }), /고정 경로/)
  await assert.rejects(probe({ raw: base + '/other' }), /조회 전용/)
  await assert.rejects(probe({}, { ...route, read: false }), /조회 전용/)
  await assert.rejects(probe({}, { ...route, ready: false }), /토큰/)
  await assert.rejects(probe({ fileKey: 'bad key' }), /전송 이름/)
  await assert.rejects(probe({ fileKey: 'Authorization' }), /전송 이름/)
  await assert.rejects(probe({ jsonKey: 'FILE', body: '{}' }), /다르게/)
  await assert.rejects(probe({ body: '{' }), /JSON/)
  await assert.rejects(probe({}, route, { name: 'big.zip', size: 30 * 1024 * 1024 + 1 }), /30 MB/)
  await assert.rejects(probe({}, route, { name: 'empty.zip', size: 0 }), /빈 파일/)
  await assert.rejects(
    probe({}, route, {
      name: 'locked.zip',
      size: 1,
      arrayBuffer() {
        throw Error('denied')
      },
    }),
    /접근 권한/,
  )
})
