import test from 'node:test'
import assert from 'node:assert/strict'
import {
  describeTransfer,
  copyTable,
  transferRows,
  recordedObject,
  formatFieldValue,
  previewTransfer,
} from '../src/domain/dataflow/describe.js'
import {
  connectionInView,
  callsInView,
  transferSummary,
  selectLink,
} from '../src/domain/dataflow/view.js'
import { runSelection } from '../src/features/execution/session.js'
import { callsForRun } from '../src/domain/execution/scope.js'
import {
  transferWires,
  outcomeLabels,
  transferSourceLabel,
  wireLabel,
  lineText,
} from '../src/domain/dataflow/wires.js'
import {
  detectResponse,
  hydrateParameters,
  selectResponseFields,
  sheetMatch,
  resolveParameters,
} from '../src/features/tools/discovery.js'
import { prepare } from '../src/features/tools/registration.js'
import { portTransfers } from '../src/domain/dataflow/ports.js'
import { resultPairs } from '../src/domain/dataflow/lineage.js'
import { previewOnly } from '../src/domain/connections/methods.js'
import { benchState, rememberBench, forgetBench } from '../src/features/tools/benchState.js'

const catalog = { apis: [] }
function scenario() {
  const step = (key, title, field, label, src) => {
    const l = { id: 'get', operation_id: 'api-' + key, version: 3 }
    const call = { l, op: { method: 'GET' }, title, fields: [{ path: field, label }] }
    return {
      key,
      title,
      node: {},
      no: key === 'from' ? '1.1' : '1.2',
      calls: [call],
      inputs: src ? [{ link: l, src, name: 'id', label: '설비 번호' }] : [],
    }
  }
  const first = step('from', '대상 조회', 'asset', '설비 ID')
  const next = step('to', '상태 조회', 'state', '상태', {
    result: { job_id: 'from', connection_id: 'get', field: 'asset', mode: 'each' },
  })
  const p = {
    steps: [first, next],
    byId: new Map([
      ['from', first],
      ['to', next],
    ]),
  }
  const log = (j) => ({ ...j.calls[0].l, key: j.key, status: 'succeeded', count: 2 })
  const a = {
    ...log(first),
    requests: [{ id: 'q', values: {} }],
    items: [
      { id: 'a', request_id: 'q', row: { asset: 'EQ-01' } },
      { id: 'b', request_id: 'q', row: { asset: 'EQ-01' } },
    ],
  }
  const b = {
    ...log(next),
    requests: [
      { id: 'one', values: { id: 'EQ-01' }, source_rows: { id: ['a'] } },
      { id: 'two', values: { id: 'EQ-01' }, source_rows: { id: ['b'] } },
    ],
    items: [
      { id: 's2', request_id: 'two', row: { state: false } },
      { id: 's1', request_id: 'one', row: { state: 0 } },
    ],
  }
  return { p, a, b }
}

test('설정과 실제 전달을 나누고 같은 값이 반복돼도 행과 요청으로 양방향 추적한다', () => {
  const { p, a, b } = scenario()
  const [before, after] = describeTransfer(p, [])
  assert.equal(after.inputs[0].origin, before.id)
  assert.equal(after.inputs[0].sent, false)
  const [src, dst] = describeTransfer(p, [a, b], true)
  const transfer = (rows = [], requests = []) =>
    connectionInView(src, src.outputs[0], dst, dst.inputs[0], dst.id, rows, requests)
  assert.deepEqual(transfer(['b']).link.requests, ['two'])
  assert.deepEqual(transfer([], ['one']).link.rows, ['a'])
  assert.equal(transfer(['a'], ['two']), null)
  assert.equal(transfer(['absent']), null)
  assert.deepEqual(
    transferRows(dst).map((g) => g.rows[0][0].value),
    ['0', '아니요'],
  )
  assert.deepEqual(transferRows(src)[0].rows[1][0].targets[0].requests, ['two'])
  const wires = transferWires({ p, ioCalls: [src, dst], display: {} }, 'to', p.steps[1].calls[0], 'from')
  assert.equal(wires[0].sent, true)
  assert.deepEqual(selectLink([src, dst], 'from', 'to', wires[0]).link, transfer().link)
  assert.deepEqual(callsInView(transfer(), [src, dst], true), [src, dst])
  assert.deepEqual(callsInView({ job: 'to' }, [src, dst], true), [dst])
  assert.deepEqual(callsInView({ id: src.id }, [src, dst], true), [src])
  assert.deepEqual(transferSummary(p.steps[1], [dst], true), { label: '요청 2회', value: '결과 2건' })
})

test('출처가 없거나 단독 실행한 값은 실제 전달선으로 표시하지 않는다', () => {
  const { p, a, b } = scenario()
  for (const req of b.requests) req.source_rows = {}
  let [src, dst] = describeTransfer(p, [a, b], true)
  assert.equal(src.outputs[0].targets.length, 0)
  assert.equal(dst.inputs[0].hint, '출처 미확인')
  assert.equal(dst.inputs[0].origin, undefined)
  ;[src, dst] = describeTransfer(p, [a, b], { unit: { kind: 'api', keys: ['to'] } })
  assert.equal(dst.inputs[0].hint, '직접 입력')
  b.items[0].request_id = 'other'
  const groups = transferRows(dst)
  assert.equal(groups.length, 3)
  assert.ok(groups[2].unknown)
  assert.equal(groups[2].rows[0][0].value, '아니요')
  assert.equal(resultPairs(b).groups[2].title, '출처 미확인')
  assert.equal(formatFieldValue('field access_token', 'private'), '숨김')
  assert.equal(formatFieldValue('id', null), '값 없음')
})

test('실행 순서와 유효한 시도, 권한 및 고정한 API 판을 따른다', () => {
  const { p, a, b } = scenario()
  const state = {
    jobs: { from: { current_attempt: '3' }, to: { current_attempt: '2' } },
    path: { receipts: [{ job_id: 'from' }], current: 'to' },
    attempts: [
      { job_id: 'to', id: '2', result: { connections: [b] } },
      { job_id: 'from', id: '1', result: { connections: [a] } },
      { job_id: 'from', id: '3', result: { connections: [a] } },
    ],
  }
  assert.deepEqual(
    callsForRun(state).map((c) => c.attempt),
    ['3', '2'],
  )
  b.version = 4
  assert.equal(describeTransfer(p, callsForRun(state), true)[1].actual, null)
  b.version = 3
  state.attempts[2].evidence_access = 'restricted'
  const visible = describeTransfer(p, callsForRun(state), { run: state })
  const from = visible.find((c) => c.jobKey === 'from')
  const to = visible.find((c) => c.jobKey === 'to')
  assert.equal(from.open, false)
  assert.equal(from.outputs.length, 0)
  assert.equal(from.actual, null)
  assert.equal(to.inputs[0].origin, undefined)
  assert.equal(transferSummary(p.steps[0], [from], true), null)
  p.steps[1].calls[0].op.can_use = false
  assert.equal(describeTransfer(p, [b], true).find((c) => c.jobKey === 'to').actual, null)
})

test('미확인 응답, 실패, 일부 응답, 생략, 빈 목록을 구분한다', () => {
  const { p, a } = scenario()
  for (const [status, label] of Object.entries({
    unknown: '결과 미확인',
    failed: '호출 실패',
    skipped: '호출 생략',
    succeeded: '결과 없음',
    partial: '일부 응답',
  })) {
    const [c] = describeTransfer(p, [{ ...a, status, count: 0, items: [] }], true)
    assert.equal(transferSummary(p.steps[0], [c], true).label, label)
    assert.equal(previewTransfer(c, true).label, label)
  }
})

test('주소는 허용 서비스의 경로로 제한하고 조회값을 입력 명세와 분리한다', () => {
  const d = hydrateParameters('GET https://docs.example.test/equipment?plantCd=P01', 'svc', catalog)
  assert.deepEqual(d.values, { plantCd: 'P01' })
  assert.equal(d.inputs[0].label, '공장 코드')
  assert.equal(d.url, '/equipment')
  assert.equal(d.absolute, true)
  const f = {
    service_id: 'svc',
    method: d.method,
    name: '조회',
    url: d.url,
    inputs: d.inputs,
    fields: [],
    purpose: '',
  }
  assert.deepEqual(resolveParameters(f, d.values), { plantCd: 'P01' })
  assert.doesNotMatch(JSON.stringify(prepare(f, true)), /example\.test|P01/)
  for (const path of [
    '//other/x',
    '/../../x',
    '/x?token=s',
    '/x?authorization=a',
    '/x?plantCd=1&plantCd=2',
    '/x?__proto__=1',
    'https://user:pass@example.test/a',
    'https://example.test/%2e%2e/a',
    '/x?api%5Fkey=value',
  ]) {
    assert.throws(() => hydrateParameters(path, 'svc', catalog), path)
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(previewOnly({ method }), true)
})

test('같은 주소의 도구가 여럿이면 수정 중인 도구만 참조하고 새 등록에서는 추측하지 않는다', () => {
  const endpoint = { method: 'GET', service_id: 'svc', url: '/items', state: 'active', can_use: true }
  const list = {
    ...endpoint,
    id: 'a',
    name: '기록 목록',
    result_path: 'events[]',
    inputs: [{ in: 'query', name: 'limit', type: 'integer' }],
    fields: [{ path: 'events[].code', label: '기록 코드', type: 'string' }],
  }
  const summary = {
    ...endpoint,
    id: 'b',
    name: '요약',
    result_path: '',
    inputs: [{ in: 'query', name: 'device', type: 'string' }],
    fields: [{ path: 'total', label: '전체 개수', type: 'integer' }],
  }
  const both = { apis: [list, summary] }
  const edit = hydrateParameters('/items?device=X', 'svc', both, summary)
  assert.equal(edit.name, summary.name)
  assert.deepEqual(edit.fields, summary.fields)
  assert.deepEqual(edit.inputs, summary.inputs)
  const fresh = hydrateParameters('/items?other=X', 'svc', both)
  assert.equal(fresh.name, '')
  assert.deepEqual(fresh.fields, [])
  assert.deepEqual(
    fresh.inputs.map((p) => p.name),
    ['other'],
  )
  const raw = { total: 1, events: [{ code: 'ok' }] }
  assert.equal(detectResponse(raw, endpoint, both).prior, undefined)
  const single = { apis: [list] }
  const auto = hydrateParameters('/items?limit=3', 'svc', single)
  assert.equal(auto.name, list.name)
  assert.deepEqual(auto.values, { limit: 3 })
  assert.equal(auto.result_path, list.result_path)
  assert.equal(detectResponse(raw, endpoint, single).path, list.result_path)
  assert.equal(detectResponse(raw, { ...endpoint, result_path: '' }, single).path, '')
  const moved = hydrateParameters('/items?other=X', 'svc', single, { ...summary, url: '/old' })
  assert.equal(moved.name, '')
  assert.deepEqual(moved.fields, [])
})

test('문서에서 온 상대 경로와 중첩 응답의 전체 경로를 모두 유지한다', () => {
  const raw = {
    items: [
      { asset: 'A', value: 4, events: [{ name: '점검' }, { name: '교체' }] },
      { asset: 'B', value: 0, events: [] },
    ],
  }
  const fields = [
    { path: 'asset', label: '설비 번호', type: 'string' },
    { path: 'value', label: '진동', type: 'number', nullable: true, selected: false },
  ]
  const observed = detectResponse(raw, { result_path: 'items', fields }, catalog)
  assert.equal(observed.path, 'items')
  const picked = selectResponseFields(observed, observed.path, fields)
  assert.equal(picked.rows[1].value, 0)
  assert.deepEqual(picked.fields[1], fields[1])
  assert.equal(picked.fields[0].label, '설비 번호')
  assert.deepEqual(Object.values(sheetMatch(picked.fields, ['진동', '설비 번호'])), ['설비 번호', '진동'])
  const events = selectResponseFields(observed, 'items[].events[]')
  assert.deepEqual(
    events.rows.map((r) => r['items[].asset']),
    ['A', 'A'],
  )
  assert.deepEqual(
    events.rows.map((r) => r['items[].events[].name']),
    ['점검', '교체'],
  )
  const empty = detectResponse({ items: [] }, { result_path: 'items', fields }, catalog)
  assert.equal(selectResponseFields(empty, empty.path, fields).rows.length, 0)
})

test('도구 시험값은 현재 사용자와 API 판에만 보관한다', () => {
  const one = { memory: {} },
    two = { memory: {} }
  const op = { service_id: 's', id: 'a', version: 1, revision: 2, state: 'active', can_use: true }
  rememberBench(one, op, { args: { id: 'P01' } })
  assert.equal(benchState(one, op).args.id, 'P01')
  for (const patch of [{ version: 2 }, { revision: 3 }, { can_use: false }, { service_id: 'other' }])
    assert.equal(benchState(one, { ...op, ...patch }), undefined)
  assert.equal(benchState(two, op), undefined)
  forgetBench(one, op)
  assert.equal(benchState(one, op), undefined)
})

test('연결 이름이 같아도 다른 판, 제한된 결과, 행이나 요청 식별자가 없는 기록은 연결하지 않는다', () => {
  for (const mode of ['version', 'permission', 'row', 'request', 'field']) {
    const { p, a, b } = scenario()
    if (mode === 'version') a.version = 2
    if (mode === 'permission') p.steps[0].calls[0].op.can_use = false
    if (mode === 'row') {
      for (const it of a.items) delete it.id
      for (const req of b.requests) req.source_rows.id = [undefined]
    }
    if (mode === 'request') {
      for (const r of b.requests) delete r.id
      for (const item of b.items) delete item.request_id
      assert.equal(resultPairs(b).groups.at(-1).title, '출처 미확인')
    }
    if (mode === 'field') for (const r of a.items) delete r.row.asset
    const ioCalls = describeTransfer(p, [a, b], true)
    const links = transferWires({ p, ioCalls }, 'to', p.steps[1].calls[0], 'from')
    assert.ok(!links[0]?.sent, mode)
    assert.ok(!ioCalls[1].inputs[0].origin, mode)
    if (mode === 'request') assert.equal(transferRows(ioCalls[1]).at(-1).unknown, true)
  }
})

test('받은 작업의 요약도 같은 작업·API 판·실제 출처가 맞을 때만 전달이라고 표시한다', () => {
  const { p, a, b } = scenario()
  b.id = 'next'
  const links = [
    p.steps[0].calls[0].l,
    { ...p.steps[1].calls[0].l, id: 'next', inputs: { id: p.steps[1].inputs[0].src } },
  ]
  const delivered = (job = 'from') =>
    portTransfers(
      [
        { ...a, key: job },
        { ...b, key: job },
      ],
      { nodes: { [job]: { api_connections: links } } },
    )[0]
  assert.equal(delivered('different').length, 0)
  assert.deepEqual(delivered()[0].values, ['EQ-01', 'EQ-01'])
  b.requests[0].source_rows.id = ['absent']
  assert.deepEqual(delivered()[0].values, ['EQ-01'])
  b.version++
  assert.equal(delivered().length, 0)
})

test('현재 진행 중인 작업과 다른 경로에서 건너뛴 API의 문구가 구분된다', () => {
  const { p, a } = scenario()
  const run = {
    status: 'open',
    path: { current: 'to', skipped: [] },
    jobs: { to: { status: 'pending' } },
  }
  const packet = { run, whole: true }
  const next = () => describeTransfer(p, [a], packet).find((c) => c.jobKey === 'to')
  assert.equal(next().status, '호출 전')
  assert.equal(transferSummary(p.steps[1], [next()], packet).value, '아직 호출 전')
  run.jobs.to = { status: 'api_pending', current_attempt: 'partial' }
  assert.equal(next().status, '호출 전')
  run.path = { current: 'other', skipped: ['to'] }
  assert.equal(next().status, '미실행')
  assert.equal(transferSummary(p.steps[1], [next()], packet).value, '이번 실행에서 호출 안 함')
  run.status = 'completed'
  assert.equal(next().pending, false)
})

test('OpenAPI의 경로와 조회 조건이 같은 id를 써도 두 위치의 시험값이 섞이지 않는다', () => {
  const api = {
    method: 'GET',
    service_id: 's',
    url: '/contact/{id}',
    inputs: [
      { name: 'path_id', wire_name: 'id', in: 'path', required: true, type: 'string' },
      { name: 'query_id', wire_name: 'id', in: 'query', required: false, type: 'string' },
    ],
  }
  const args = { path_id: 'EQ-104', query_id: 'shift' }
  assert.deepEqual(resolveParameters(api, args), args)
  assert.deepEqual(
    hydrateParameters(api.url, 's', catalog, api).inputs.map((p) => p.name),
    ['path_id', 'query_id'],
  )
  assert.throws(() => resolveParameters({ ...api, url: '/contact/{other}' }, args))
})

test('전체 수행 취소에는 현재 회차의 수정 권한과 판만 필요하고 API 실행 계획을 만들지 않는다', async () => {
  const run = {
    id: 'R',
    workflow_id: 'W',
    version: 1,
    revision: 4,
    status: 'open',
    can_write: true,
    path: { current: 'next' },
    jobs: { next: {} },
    attempts: [],
  }
  const cmd = {
    pick: { kind: 'all', key: 'next' },
    workflow_id: 'W',
    version: 1,
    run_id: 'R',
    revision: 4,
    cancel: true,
  }
  const sent = []
  const bridge = {
    inspect: async () => ({ run }),
    submit: async (request) => {
      sent.push(request)
      return { run: { ...run, status: 'cancelled' } }
    },
  }
  const base = { supported: true, proc: { graph_execution: true }, p: { steps: [], byId: new Map() } }
  for (const extra of [{ revision: 3 }, { version: 2 }, { run_id: 'incorrect' }, { run_id: null }])
    await assert.rejects(() => runSelection(bridge, base, { ...cmd, ...extra }))
  run.can_write = false
  await assert.rejects(() => runSelection(bridge, base, cmd))
  run.can_write = true
  assert.equal(sent.length, 0)
  const result = await runSelection(bridge, base, cmd)
  assert.equal(result.run.status, 'cancelled')
  assert.deepEqual(
    sent.map(({ action, run_id, expected_revision }) => [action, run_id, expected_revision]),
    [['cancel_run', 'R', 4]],
  )
})

test('서비스 루트는 허용하고 다른 서버로 해석되는 경로는 거부한다', () => {
  for (const path of ['/', 'https://docs.example.test/', 'https://docs.example.test']) {
    const form = hydrateParameters(path, 'svc', catalog)
    assert.equal(form.url, '/')
    assert.deepEqual(form.inputs, [])
  }
  assert.equal(hydrateParameters('https://docs.example.test/?page=2', 'svc', catalog).values.page, '2')
  for (const path of ['//host', '///', 'https://docs.example.test//host', 'https:///host', '/?token=x'])
    assert.throws(() => hydrateParameters(path, 'svc', catalog), path)
})

test('문서에 null을 허용한 열만 보존하고 임의의 빈 열은 만들지 않는다', () => {
  const note = { path: 'note', label: '비고', type: 'string', nullable: true }
  for (const [raw, path] of [
    [{ id: 'A', note: null, hidden: null }, ''],
    [{ note: null }, ''],
    [[{ note: null }, { note: '점검' }], ''],
    [{ items: [{ note: null }, { note: '점검' }] }, 'items'],
  ]) {
    const fields = [note]
    const observed = detectResponse(raw, { fields, result_path: path }, catalog)
    const result = selectResponseFields(observed, observed.path, fields)
    assert.equal(observed.path, path)
    assert.deepEqual(
      result.fields.find((f) => f.path === 'note'),
      { ...note, selected: true },
    )
    assert.equal(result.rows[0].note, null)
    assert.ok(result.fields.every((f) => f.path !== 'hidden'))
  }
  const fields = [{ ...note, path: 'items[].note', selected: false }]
  const observed = detectResponse(
    { items: [{ note: null }] },
    { fields, result_path: 'items[]' },
    catalog,
  )
  assert.deepEqual(selectResponseFields(observed, observed.path, fields).fields, fields)
  assert.throws(() => detectResponse({ note: null }, { fields: [] }, catalog))
})

test('다건 응답의 카드 요약만 줄이고 상세의 500행은 보존한다', () => {
  const { p, a, b } = scenario()
  const from = p.steps[0],
    to = p.steps[1]
  const describe = () => describeTransfer(p, [a, b], true)
  const [src, dst] = describe()
  assert.deepEqual(transferSummary(from, [src], true), { label: '설비 ID', value: 'EQ-01, EQ-01' })
  assert.match(lineText({ p, ioCalls: [src, dst], display: {} }, 'from', 'to'), /2건 · 2회 조회/)
  assert.equal(transferSourceLabel(to.inputs[0], p), '1.1 결과 · 설비 번호')
  assert.equal(transferSourceLabel({ label: '번호', src: { shared: true } }, p), '처음 입력 · 번호')
  assert.equal(wireLabel([{}, {}]), '')
  b.requests[1].values.id = 'EQ-02'
  a.items[1].row.asset = 'EQ-02'
  assert.equal(transferSummary(to, [describe()[1]], true).value, 'EQ-01 1건 · EQ-02 1건')
  a.items = Array.from({ length: 500 }, (_, i) => ({
    id: String(i),
    request_id: 'q',
    row: { asset: 'EQ-' + i },
  }))
  a.count = 500
  b.requests[0].source_rows.id = ['0']
  b.requests[1].source_rows.id = ['1']
  const [many] = describe()
  assert.equal(many.outputs[0].value, '')
  assert.equal(transferRows(many)[0].rows.length, 500)
  assert.equal(transferRows(many)[0].rows[499][0].value, 'EQ-499')
  assert.deepEqual(transferSummary(from, [many], true), { label: '조회 500건', value: '2건 전달' })
})

test('그래프의 단건 요약은 실제 분기 필드를 우선하며 연동 자격 증명을 요약에서 제외한다', () => {
  const { p, a } = scenario()
  const job = p.steps[0]
  const describe = () => describeTransfer(p, [a], true)[0]
  a.items = a.items.slice(0, 1)
  a.count = 1
  job.calls[0].fields.push({ path: 'state', label: '상태' })
  a.items[0].row.state = false
  assert.equal(transferSummary(job, [describe()], true).value, 'EQ-01')
  job.node.route = { connection_id: 'get', rules: [{ field: 'state' }] }
  assert.equal(transferSummary(job, [describe()], true, { rule: 1 }).value, '아니요')
  a.items[0].row.token = 'sensitive'
  assert.equal(outcomeLabels([a]), 'asset EQ-01 · state 아니요')
  assert.equal(outcomeLabels([{ count: 0 }]), '0건')
  assert.equal(
    outcomeLabels([{ count: 2, field_labels: { asset: '번호', state: '상태' } }]),
    '2건 · 번호, 상태',
  )
  assert.equal(outcomeLabels([{ status: 'failed' }]), '호출 실패')
  assert.equal(outcomeLabels([{ status: 'skipped' }]), '호출 생략')
})

test('111 · 저장값은 선택한 호출에 실제로 포함된 항목과 타입만 복사한다', () => {
  const { p, a, b } = scenario()
  const step = p.steps[0]
  const fields = [
    { path: 'blank' },
    { path: 'zero' },
    { path: 'flags' },
    { path: 'off' },
    { path: 'missing' },
    { path: 'download' },
    { path: 'credentials' },
    { path: 'content', sensitive: true },
    { path: 'memo', writeOnly: true },
    { path: 'user', label: 'X-User-Proof' },
    { path: 'nest' },
  ]
  step.calls[0].fields.push(...fields)
  Object.assign(a.items[0].row, {
    zero: 0,
    blank: null,
    flags: [0, false, null, ''],
    off: false,
    notChosen: 'PRIVATE',
    download: { file99: true, id: 'PRIVATE', name: 'case.txt', run_id: 'PRIVATE' },
    credentials: 'PRIVATE',
    content: 'PRIVATE',
    memo: 'PRIVATE',
    user: 'PRIVATE',
    nest: { value: 'PRIVATE' },
  })
  const saved = structuredClone(a)
  const [first, next] = describeTransfer(p, [a, b], {})
  const source = transferRows(first)[0]
  const record = recordedObject(source.rows[0])
  assert.deepEqual(record, {
    asset: 'EQ-01',
    zero: 0,
    blank: null,
    flags: [0, false, null, ''],
    off: false,
    download: 'case.txt',
    credentials: '숨김',
    content: '숨김',
    memo: '숨김',
    user: '숨김',
    nest: '숨김',
  })
  assert.ok(!JSON.stringify(record).includes('PRIVATE'))
  assert.ok(!source.rows[0].some((f) => f.value.includes('PRIVATE')))
  const paired = transferRows(next)
  assert.deepEqual(
    paired.map((g) => recordedObject(g.rows[0])),
    [{ state: 0 }, { state: false }],
  )
  assert.deepEqual(
    paired.map((g) => g.inputs[0].rows),
    [['a'], ['b']],
  )
  assert.deepEqual(a, saved)
})
test('111 · 비밀 결과를 이름이 다른 입력에 연결해도 값과 복사본에 노출되지 않는다', () => {
  const { p, a, b } = scenario()
  p.steps[0].calls[0].fields[0].secret = true
  const [from, to] = describeTransfer(p, [a, b], {})
  assert.equal(from.outputs[0].value, '숨김')
  assert.equal(to.inputs[0].value, '숨김')
  assert.deepEqual(recordedObject(transferRows(to)[0].inputs), { id: '숨김' })
  assert.deepEqual(recordedObject(transferRows(from)[0].rows[0]), { asset: '숨김' })
})

test('111 · 표 복사는 선택한 열만 담고, 민감값과 파일 참조는 복사하지 않는다', () => {
  const fields = [
    { path: 'a' },
    { path: 'X-User-Proof' },
    { path: 'upload' },
    { path: 'optional' },
    { path: 'missing' },
  ]
  const row = {
    a: false,
    'X-User-Proof': 'PRIVATE',
    hidden: 'PRIVATE',
    upload: { file99: true, name: 'note.txt', id: 'PRIVATE' },
    optional: null,
  }
  const copy = copyTable(fields, [row])
  assert.deepEqual(JSON.parse(copy.value()), [
    { a: false, 'X-User-Proof': '숨김', upload: 'note.txt', optional: null },
  ])
  assert.equal(copyTable(fields, []), null)
  assert.equal(copyTable([], [row]), null)
})
