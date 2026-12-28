import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beginActivity,
  clearActivity,
  rememberEdit,
  rememberFocus,
  readActivity,
} from '../src/shared/activity.js'
import { canvasKey, clearContinuity, recalledJob, recallPosition } from '../src/shared/continuity.js'
import { routeMarks } from '../src/domain/graph/markers.js'
import { readSourceRows, needsFallback, runTarget, shortValue, gapText } from '../src/domain/fields.js'
import { writeCriterion } from '../src/features/simulation/useCriteria.js'

test('겹치는 실행을 막고 지난 요청이 늦게 끝나도 같은 절차의 새 실행은 그대로 둔다', () => {
  const session = {},
    proc = { id: 'manual', version: 1 }
  const first = beginActivity(session, proc, true)
  first.frame({ key: 'a' })
  assert.throws(() => beginActivity(session, proc, false), /진행 중/)
  const independent = beginActivity({}, proc, true)
  first.end()
  const next = beginActivity(session, proc, false)
  first.frame({ key: 'old' })
  first.end()
  assert.throws(() => beginActivity(session, proc, true), /진행 중/)
  next.end()
  independent.end()
})

test('편집 화면에는 식별자만 넘기고 작업 또는 게시 버전이 바뀌면 API 선택을 재사용하지 않는다', (t) => {
  t.after(clearActivity)
  const key = canvasKey('EMS', 2)
  rememberEdit(key, 'a', { id: 'call', inputs: ['private'] })
  assert.deepEqual(readActivity(key), { key, job: 'a', io: { job: 'a', id: 'call' } })
  assert.equal(readActivity(canvasKey('EMS', 3)), null)
  rememberFocus(key, 'b')
  assert.deepEqual(readActivity(key), { key, job: 'b', io: null })
  rememberEdit(key, 'b', { id: 'call', link: { origin: 'a', dest: 'b' } })
  assert.equal(readActivity(key).io, null)
})

test('긴 그래프에서 화면 안의 선택 작업과 상대 위치만 기억하고 없는 작업으로 돌아가지 않는다', (t) => {
  const card = (name, top, chosen = false) => ({
    dataset: { target: name },
    classList: { contains: () => chosen },
    getBoundingClientRect: () => ({ top, bottom: top + 56 }),
  })
  const box = {
    clientHeight: 400,
    isConnected: true,
    scrollTop: 860,
    getBoundingClientRect: () => ({ top: 50, bottom: 450 }),
    querySelector: () => ({ style: { zoom: '0.9' } }),
    querySelectorAll: () => [
      card('above', -60, true),
      card('a', 76),
      card('b', 240, true),
      card('below', 460, true),
    ],
  }
  const proc = { id: 'alarm', version: 1, byId: new Set(['a', 'b']), jobs: [{ id: 'a' }] }
  const key = canvasKey(proc.id, 1)
  const before = globalThis.document
  globalThis.document = { querySelector: () => box }
  t.after(() => {
    if (before) globalThis.document = before
    else delete globalThis.document
    clearContinuity()
  })
  assert.equal(recalledJob(proc), 'b')
  assert.deepEqual(recallPosition(key), { job: 'b', offset: 190, mode: 'read', top: 860, zoom: 0.9 })
  box.isConnected = false
  proc.byId.delete('b')
  assert.equal(recalledJob(proc), 'a')
  assert.equal(recallPosition(canvasKey(proc.id, 2)), undefined)
  clearContinuity()
  assert.equal(recallPosition(key), undefined)
})

test('조건 번호에 맞는 경로만 강조하고 단일 API나 확인 불가에서 다음 경로를 추론하지 않는다', () => {
  const job = {
    exits: [
      { id: 'match0', to: 'b' },
      { id: 'match1', to: 'b' },
    ],
  }
  const graph = { byJob: { a: { job } } }
  const marks = (extra) =>
    routeMarks(graph, new Map([['a', { receipt: { via: 'match', rule: 2, to: 'b', ...extra } }]])).jobs.a
  assert.equal(marks({}).key, 'match1')
  assert.equal(marks({ outside84: 'b' }).to, undefined)
  assert.equal(marks({ incomplete: true }).key, undefined)
  assert.equal(marks({ via: 'api' }), undefined)
})

test('이력은 해당 시도의 근거만 사용하고 표시에서 0과 false를 보존한다', () => {
  const source = { job_id: 'a', connection_id: 'get', field: 'x', whenMissing: 'note' }
  const result = {
    connections: [{ id: 'get', items: [0, false, null, ''].map((x) => ({ row: { x, y: 'other' } })) }],
  }
  const run = {
    jobs: { a: { status: 'completed', current_attempt: 'new' } },
    attempts: [{ id: 'new', job_id: 'a', result }],
  }
  const historical = {
    snapshot: { prerequisite_sources: { a: { attempt_id: 'old', status: 'completed' } } },
  }
  assert.deepEqual(readSourceRows(run, source).rows, [{ x: 0 }, { x: false }])
  assert.deepEqual(readSourceRows(run, source, historical), {})
  run.attempts.push({ job_id: 'a', id: 'old', evidence_access: 'restricted' })
  assert.deepEqual(readSourceRows(run, source, historical), { restricted: true })
  assert.equal(needsFallback(run, { review_source: source }), false)
  result.connections[0].status = 'failed'
  assert.equal(needsFallback(run, { review_source: source }), true)
  assert.match(gapText(source), /메모/)
  assert.equal(shortValue(false), '아니요')
})

test('수행 대상에는 토큰과 첨부 파일을 노출하지 않고 현재 회차의 식별자를 우선한다', () => {
  const fields = [
    { id: 'token' },
    { id: 'log', type: 'files' },
    { id: 'memo' },
    { id: 'eq', label: '설비 번호' },
  ]
  const run = { inputs: { token: 's', log: ['a'], memo: '내용', eq: 'EQ-12' } }
  assert.deepEqual(runTarget(run, fields, { eq: 'before' }), { name: '설비 번호', value: 'EQ-12' })
  assert.equal(runTarget(run, fields.slice(0, 2)), null)
})

test('검증 기준 변경은 기준과 절차의 수정 번호를 함께 확인하고 보관할 때 기준 본문을 다시 보내지 않는다', async () => {
  const packets = []
  const basis = { published_version: 4, created_at: '2026-01-10T00:00:00Z' }
  const bridge = {
    call: async (path, data) => {
      assert.equal(path, 'criteria')
      packets.push(data)
      return { spec: data.spec, basis, revision: 2, saved_at: '2026-01-11T00:00:00Z' }
    },
  }
  const workflow = { id: 'inspection', revision: 5 }
  const row = {
    id: 'a',
    name: '점검',
    revision: 1,
    basis,
    from: '초안',
    created: 0,
    edited: 0,
    reason: '과거 사유',
  }
  const item = await writeCriterion(bridge, workflow, row, { version: 4 })
  assert.deepEqual(packets[0].spec, { id: 'a', name: '점검' })
  assert.equal(packets[0].workflow_revision, 5)
  assert.equal(packets[0].expected_revision, 1)
  assert.equal(item.from, '게시 4판')
  assert.equal(item.created, Date.parse(basis.created_at))
  assert.ok(item.edited > item.created)
  assert.equal(await writeCriterion(bridge, workflow, item, { archive: true, reason: '대체' }), null)
  assert.equal(packets[1].expected_revision, 2)
  assert.equal(packets[1].action, 'archive')
  assert.equal(packets[1].spec, undefined)
  assert.equal(packets[1].reason, '대체')
})

test('뷰포트에서 벗어난 단계의 작업 좌표는 읽지 않고 경계에 걸린 선택을 보존한다', (t) => {
  const before = globalThis.document
  t.after(() => {
    if (before) globalThis.document = before
    else delete globalThis.document
    clearContinuity()
  })
  let reads = 0,
    heightReads = 0
  const stages = Array.from({ length: 40 }, (_, i) => {
    const top = (i - 37) * 160 + 18
    const children = ['first', 'second'].map((k, index) => ({
      dataset: { target: i + '-' + k },
      classList: { contains: () => i === 36 && index === 1 },
      getBoundingClientRect() {
        reads++
        return { top: top + 80 * index, bottom: top + 80 * (index + 1) }
      },
    }))
    return {
      getBoundingClientRect() {
        heightReads++
        return { top, bottom: top + 160 }
      },
      querySelectorAll() {
        return children
      },
    }
  })
  const box = {
    clientHeight: 320,
    scrollTop: 5902,
    isConnected: true,
    getBoundingClientRect: () => ({ top: 0, bottom: 320 }),
    querySelector: () => null,
    querySelectorAll: (selector) =>
      selector === '[data-stage92]' ? stages : stages.flatMap((s) => s.querySelectorAll()),
  }
  globalThis.document = { querySelector: () => box }
  const proc = { id: 'long', version: 5, byId: new Set(['36-second', '37-first']), jobs: [] }
  assert.equal(recalledJob(proc), '36-second')
  assert.ok(reads <= 6)
  assert.ok(heightReads <= 11)
  const key = canvasKey(proc.id, proc.version)
  assert.equal(recallPosition(key).offset, -62)
  // Removing one pixel from the visible fragment moves the anchor forward.
  box.getBoundingClientRect = () => ({ top: 1, bottom: 321 })
  assert.equal(recalledJob(proc), '37-first')
})

test('자유 배치는 보이는 순서 대신 선택한 작업으로 전환하며 삭제한 작업은 열지 않는다', (t) => {
  const proc = {
    id: 'p',
    version: 2,
    byId: new Set(['a', 'b', 'c']),
    jobs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  }
  const before = globalThis.document
  let selected = 'c'
  const surface = {
    classList: { contains: (key) => key === 'free100' },
    querySelector: () => selected && { dataset: { target: selected } },
    querySelectorAll: () => assert.fail('자유 배치의 순서를 화면 위치로 유추하면 안 됩니다.'),
  }
  globalThis.document = { querySelector: () => surface }
  t.after(() => {
    if (before) globalThis.document = before
    else delete globalThis.document
  })
  assert.equal(recalledJob(proc, { id: 'b' }), 'c')
  selected = 'removed'
  assert.equal(recalledJob(proc, { id: 'b' }), 'b')
  selected = null
  assert.equal(recalledJob(proc, { id: 'removed' }), 'a')
})
