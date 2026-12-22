import test from 'node:test'
import assert from 'node:assert/strict'
import {
  base,
  demo,
  book,
  logSamples,
  plan,
  tableInfo,
  suggest,
  suggestBook,
  setOperation,
  rawPlan,
  resetRows,
  exportRows,
} from './model.mjs'
import { parseCSV, openTable, openOriginals, letter, workbook } from './files.mjs'
const spec = base(),
  sample = demo()
test('F01 approved main behavior groups the complete ordered input and keeps the source lines', () => {
  const t = plan(spec, sample)
  assert.equal(t.all.length, 6)
  assert.equal(t.rows.length, 5)
  assert.deepEqual(
    t.out.map((r) => r.line),
    [5],
  )
  assert.deepEqual(
    t.missing.map((r) => r.line),
    [6],
  )
  assert.deepEqual(
    t.groups.map((g) => g.map((r) => r.line)),
    [[2, 3], [4], [7]],
  )
  assert.equal(t.number, 3)
  assert.deepEqual(t.counts, { row: 4, unique: 3, batch: 1 })
  assert.equal(t.groups[0][0].id, '0007')
  assert.equal(t.groups[0][0].day, '2026-12-20')
  assert.equal(t.groups[1][0].day, '2026-12-21')
  assert.ok(t.error)
})
test('F02 changing the mapping or lookup mode recalculates every group', () => {
  const d = { ...sample, hold: [6] }
  assert.equal(plan({ ...spec, date: '' }, d).number, 2)
  assert.deepEqual(
    plan({ ...spec, date: '' }, d).groups.map((g) => g.map((v) => v.line)),
    [[2, 3, 4], [7]],
  )
  assert.equal(plan({ ...spec, unit: 'row' }, d).number, 4)
  assert.equal(plan({ ...spec, unit: 'batch' }, d).number, 1)
  assert.equal(plan({ ...spec, filter: '' }, d).number, 4)
  assert.equal(plan({ ...spec, sheet: '정기점검' }, sample).number, 2)
  assert.equal(plan({ ...spec, sheet: '정기점검' }, sample).error, '')
  const o = setOperation({ ...spec, unit: 'batch' }, 'owner')
  assert.equal(o.unit, 'unique')
  assert.equal(plan(o, d).number, 2)
  assert.ok(plan({ ...o, unit: 'batch' }, d).error)
})
test('F03 corrections are scoped to a single trial and never mutate source data', () => {
  const d = { ...sample, fixes: { 6: { id: '0008', day: '2026-12-21' } } }
  const t = plan(spec, d)
  assert.equal(t.valid.length, 5)
  assert.equal(t.number, 4)
  assert.equal(t.error, '')
  assert.equal(book.sheets[0].rows[5][0], '')
  assert.equal(plan(spec, sample).missing.length, 1)
  assert.deepEqual(resetRows(d).fixes, {})
  const b = exportRows(spec, t)
  assert.equal(b.length, 7)
  assert.equal(b[5][1], '')
  assert.ok(b[5].includes('0008'))
  assert.ok(b[5].includes('수정 후 조회'))
})
test('F04 hold explicitly and write back the same simulated answer to all matching lines', () => {
  const t = plan(spec, { ...sample, hold: [6] })
  assert.equal(t.error, '')
  assert.equal(t.hold.length, 1)
  assert.equal(t.all[0].call, t.all[1].call)
  const rows = exportRows(spec, t)
  assert.deepEqual(rows[1].slice(-2), rows[2].slice(-2))
  assert.ok(rows[4].includes('조건 제외'))
  assert.ok(rows[5].some((v) => String(v).includes('보류')))
  assert.equal(rows[5].at(-1), '')
  assert.ok(rows[6].includes('0012'))
  assert.equal(rows.length, 7)
})
test('F05 no requests on missing schema, invalid choice or empty selection', () => {
  for (const x of [
    { sheet: 'unknown' },
    { id: 'unknown' },
    { id: '' },
    { date: 'unknown' },
    { date: spec.id },
    { filter: 'unknown' },
    { equals: 'unknown' },
    { fields: [] },
  ]) {
    assert.ok(plan({ ...spec, ...x }, { ...sample, hold: [6] }).error)
  }
  assert.ok(plan(spec, demo('sheet', true)).error)
  const missing = plan({ ...spec, filter: '설비명', equals: '이송기 08' }, { ...sample, hold: [6] })
  assert.equal(missing.number, 0)
  assert.ok(missing.error)
})
test('F06 actual calls limited to 100 per lookup and batch may take a longer list', () => {
  const many = {
    sheets: [{ name: 's', rows: [['설비 ID'], ...Array.from({ length: 101 }, (_, i) => ['T-' + i])] }],
  }
  const x = { ...spec, ...suggest(many, 's') }
  const d = { ...sample, book: many }
  assert.equal(plan(x, d).number, 101)
  assert.ok(plan(x, d).error.includes('100'))
  assert.equal(plan({ ...x, unit: 'batch' }, d).error, '')
})
test('F07 CSV quoted fields, leading zeros, separators and multiline values', async () => {
  const rows = parseCSV(
    '\uFEFF설비 ID,일자,내용\r\n0017,2026/1/1,"교대, 점검"\r\n0018,20260101,"a""b\nc"\r\n',
  )
  assert.deepEqual(rows, [
    ['설비 ID', '일자', '내용'],
    ['0017', '2026/1/1', '교대, 점검'],
    ['0018', '20260101', 'a"b\nc'],
  ])
  assert.deepEqual(parseCSV('a;b\n07;2'), [
    ['a', 'b'],
    ['07', '2'],
  ])
  assert.deepEqual(parseCSV('a\tb\n07\t2'), [
    ['a', 'b'],
    ['07', '2'],
  ])
  assert.throws(() => parseCSV('a,b\n"not closed'))
  const b = await openTable(new File(['equipment_id,date\n0001,2024-02-29\n0001,2025-02-29\n'], 'data.csv'))
  const p = { ...spec, ...suggestBook(b, spec) }
  assert.equal(p.id, 'equipment_id')
  assert.equal(p.date, 'date')
  const t = plan(p, { ...sample, book: b })
  assert.equal(t.valid.length, 1)
  assert.equal(t.missing[0].line, 3)
  assert.equal(letter(25), 'Z')
  assert.equal(letter(26), 'AA')
})
test('F08 duplicate headings, broken formats, over-limit rows and unsupported files are blocked', async () => {
  const b = {
    sheets: [
      {
        name: 'one',
        rows: [
          ['id', 'id'],
          ['1', '2'],
        ],
      },
    ],
  }
  assert.match(tableInfo(b, { header: 1, sheet: 'one' }).error, /겹/)
  assert.throws(() => parseCSV('id\n' + '1\n'.repeat(501)))
  assert.throws(() => parseCSV('x'.repeat(2001)))
  assert.throws(() => parseCSV('x,'.repeat(51)))
  await assert.rejects(() => openTable(new File(['one'], 'one.xlsx')))
  await assert.rejects(() => openTable(new File(['empty'], 'one.csv')))
  await assert.rejects(() => openTable(new File(['one'], 'alpha.txt')))
  await assert.rejects(() => openTable(new File([''], 'one.csv')))
  await assert.rejects(() => openTable(new File(['x'.repeat(3145729)], 'too-big.csv')))
})
test('F09 raw originals are independent from table parsing, code lookup is deduplicated and proof never sends', async () => {
  const files = await openOriginals(logSamples.map((l) => new File([l.excerpt], l.name)))
  assert.deepEqual(rawPlan(base('raw'), { ...demo('raw'), files }).codes, ['E104', 'E207', 'E310'])
  assert.equal(rawPlan(base('raw'), demo('raw')).number, 1)
  assert.equal(rawPlan(base('proof'), demo('proof')).number, 0)
  assert.ok(rawPlan(base('raw'), { ...demo('raw'), equipment: '' }).error)
  assert.ok(rawPlan({ ...base('raw'), max: 1 }, { ...demo('raw'), files }).error)
  await assert.rejects(() => openOriginals([new File(['x'], 'a.log'), new File(['y'], 'a.log')]))
  await assert.rejects(() => openOriginals([new File(['x'], 'a.png')]))
  await assert.rejects(() => openOriginals([]))
})
test('F10 exported file stays a normal data-only OOXML workbook', async () => {
  const out = workbook([{ name: '안전', rows: [['설비 ID'], ['0007'], ['=SUM(A1:A2)'], ['<b>&"']] }])
  const s = await out.text()
  assert.ok(s.startsWith('PK'))
  assert.ok(s.includes('xl/worksheets/sheet1.xml'))
  assert.ok(s.includes('t="inlineStr"'))
  assert.ok(s.includes('&lt;b&gt;&amp;&quot;'))
  assert.ok(!s.includes('<f>'))
})

import {
  STOP,
  jobsFor,
  makeCondition,
  validatePolicy,
  setRule,
  resetStep,
  targets,
  graphReachable,
  fieldsOut,
  transfer,
  conditionLabel,
  compare,
  sampleInput,
  scopeOf,
  readyTrace,
  auditFrom,
  decide,
  descriptors,
} from './logic78.mjs'
const status = base('status')
const allScope = (p) => scopeOf(p, 'all', 'input')
const run = (p, state = 'abnormal', opts = {}) =>
  readyTrace(p, demo(p.kind), { input: sampleInput(p, 'input', state), ...opts }, allScope(p))
const keys = (a) => a.steps.map((j) => j.key)
const row = (p, k, r) => decide(p, k, { state: 'ok', rows: r })
const one = (p, k, a = {}) => readyTrace(p, demo(p.kind), a, scopeOf(p, 'job', k))
test('R01 default abnormal route is a 3-call chain with exactly two scalar transfers', () => {
  const q = run(status)
  assert.deepEqual(keys(q), ['input', 'lookup', 'result'])
  assert.equal(q.calls, 3)
  assert.equal(q.steps[0].decision.id, 'match0')
  assert.deepEqual(q.steps[0].decision.fields, ['설비 ID'])
  assert.deepEqual(q.steps[1].decision.fields, ['알람 코드'])
  assert.deepEqual(q.steps[2].decision.fields, [])
  assert.deepEqual(q.steps[2].answer.columns, { '알람 코드': 'E104' })
  assert.equal(q.steps[2].answer.rows[0]['조치 방법'], '기준점 재설정')
  assert.equal(q.next, STOP)
})
test('R02 distinct normal, empty, and failed states never reuse response fields', () => {
  const normal = run(status, 'normal')
  assert.equal(normal.calls, 1)
  assert.deepEqual(keys(normal), ['input'])
  assert.equal(normal.steps[0].decision.id, 'other')
  assert.equal(normal.steps[0].answer.rows[0]['가동 상태'], '정상')
  for (const scenario of ['empty', 'fail']) {
    const a = run(status, scenario)
    assert.deepEqual(keys(a), ['input', 'review'])
    assert.equal(a.calls, 1)
    assert.equal(a.steps[0].decision.id, scenario)
    assert.deepEqual(a.steps[0].decision.fields, [])
    assert.deepEqual(a.steps[0].answer.rows, [])
    assert.deepEqual(a.steps[1].answer.columns, {})
    assert.equal(a.steps[1].answer.state, 'manual')
  }
})
test('R03 end removes every subsequent action including exceptions but retains the local output', () => {
  const p = setRule(status, 'input', { mode: 'end' })
  for (const scenario of ['normal', 'abnormal', 'empty', 'fail']) {
    const q = run(p, scenario)
    assert.equal(q.calls, 1)
    assert.equal(q.steps.length, 1)
  }
  assert.equal(run(p).steps[0].answer.rows[0]['설비 ID'], 'EQ-0007')
  assert.deepEqual([...graphReachable(p)], ['input'])
  assert.deepEqual(keys(run(resetStep(p, 'input'))), ['input', 'lookup', 'result'])
})
test('R04 suppress forwarding without suppressing decisions, including a different independent alarm code', () => {
  let p = setRule(status, 'lookup', { local: true })
  p = setRule(p, 'input', { local: true })
  assert.deepEqual(fieldsOut(p, 'input'), [])
  assert.deepEqual(fieldsOut(p, 'lookup'), [])
  const q = run(p, 'abnormal', {
    input: { ...sampleInput(p, 'input'), equipment: 'EQ-9950' },
    result: { ...sampleInput(p, 'result'), code: 'E310' },
  })
  assert.deepEqual(keys(q), ['input', 'lookup', 'result'])
  assert.deepEqual(q.steps[0].decision.fields, [])
  assert.equal(q.steps[1].answer.columns['설비 ID'], 'EQ-9950')
  assert.equal(q.steps[1].answer.rows[0]['알람 코드'], 'E104')
  assert.equal(q.steps[2].answer.columns['알람 코드'], 'E310')
  assert.equal(q.steps[2].answer.rows[0]['조치 방법'], '이송축 간섭 확인')
})
test('R05 every task-only scope runs exactly its selected action without the predecessor or successor', () => {
  for (const kind of ['status', 'sheet', 'raw', 'proof']) {
    const p = base(kind)
    for (const job of jobsFor(p)) {
      const r = one(p, job.key)
      assert.deepEqual(keys(r), [job.key])
      assert.equal(r.outside, r.next !== STOP)
      if (job.type !== 'api') assert.equal(r.calls, 0)
    }
  }
  const a = one(status, 'lookup', {
    lookup: { ...sampleInput(status, 'lookup'), equipment: 'EQ-17', code: 'E207' },
  })
  assert.equal(a.calls, 1)
  assert.equal(a.outside, true)
  assert.equal(a.next, 'result')
  assert.equal(a.steps[0].answer.columns['설비 ID'], 'EQ-17')
  assert.deepEqual(a.steps[0].decision.fields, ['알람 코드'])
})
test('R06 stage boundaries stop before a different stage and allow internal chaining', () => {
  const a = readyTrace(status, demo('status'), {}, scopeOf(status, 'stage', 'input'))
  assert.deepEqual(keys(a), ['input'])
  assert.equal(a.outside, true)
  const b = readyTrace(status, demo('status'), {}, scopeOf(status, 'stage', 'review'))
  assert.deepEqual(keys(b), ['lookup', 'result'])
  assert.equal(b.calls, 2)
  const c = readyTrace(
    status,
    demo('status'),
    { input: sampleInput(status, 'input', 'fail') },
    scopeOf(status, 'stage', 'input'),
  )
  assert.equal(c.next, 'review')
  assert.equal(c.outside, true)
})
test('R07 threshold comparisons and first-match ordering determine one path', () => {
  const hi = { ...makeCondition(status, 'input', '진동값'), value: '7.2', to: 'review' }
  const lo = { ...hi, value: '5', to: 'lookup' }
  let p = setRule(status, 'input', { rules: [hi, lo] })
  assert.deepEqual(keys(run(p)), ['input', 'review'])
  assert.equal(run(p).steps[0].decision.matched, 1)
  p = setRule(p, 'input', { rules: [lo, hi] })
  assert.deepEqual(keys(run(p)), ['input', 'lookup', 'result'])
  p = setRule(p, 'input', { rules: [{ ...hi, op: 'gt' }] })
  assert.deepEqual(keys(run(p)), ['input'])
  assert.match(conditionLabel(hi, p, 'input'), /≥ 7.2 mm\/s/)
})
test('R08 missing, non-finite, non-integer counts, duplicate rules and backward targets are rejected', () => {
  const invalid = [{ value: '' }, { value: ' ' }, { to: 'input' }, { field: 'x' }, { op: 'unknown' }]
  for (const x of invalid) {
    const p = setRule(status, 'input', { rules: [{ ...makeCondition(status, 'input'), ...x }] })
    assert.ok(validatePolicy(p, 'input'))
    assert.equal(run(p).steps[0].decision.blocked, true)
  }
  for (const v of ['NaN', '1e333', '-1', '2.2']) {
    const p = setRule(status, 'input', {
      rules: [{ ...makeCondition(status, 'input', '결과 건수'), value: v }],
    })
    assert.ok(validatePolicy(p, 'input'))
  }
  const r = makeCondition(status, 'input')
  assert.ok(validatePolicy(setRule(status, 'input', { rules: [r, r] }), 'input'))
  assert.ok(descriptors(status, 'input', { ...sampleInput(status, 'input'), vibration: '-1' }))
  assert.ok(descriptors(status, 'lookup', { ...sampleInput(status, 'lookup'), count: 0 }))
  assert.ok(descriptors(status, 'result', { ...sampleInput(status, 'result'), code: '' }))
})
test('R09 multiple response rows support any/all and count independently of row filtering', () => {
  const q = base('raw')
  const cond = makeCondition(q, 'lookup', '오류 코드')
  const p = setRule(q, 'lookup', { mode: 'branch', rules: [cond] })
  const rows = [{ '오류 코드': 'E104' }, { '오류 코드': 'E207' }]
  assert.equal(row(p, 'lookup', rows).to, 'result')
  const all = setRule(p, 'lookup', { rules: [{ ...cond, match: 'all' }] })
  assert.equal(row(all, 'lookup', rows).to, STOP)
  assert.equal(row(all, 'lookup', [rows[0]]).to, 'result')
  const count = setRule(p, 'lookup', { rules: [makeCondition(p, 'lookup', '결과 건수')] })
  assert.equal(row(count, 'lookup', rows).to, 'result')
  const zero = setRule(count, 'lookup', {
    rules: [{ ...makeCondition(p, 'lookup', '결과 건수'), value: '0' }],
  })
  assert.equal(decide(zero, 'lookup', { state: 'empty', rows: [] }).id, 'empty')
})
test('R10 trace redacts input, response, comment and synthetic device identifiers from records', () => {
  const f = sampleInput(status, 'lookup')
  const a = one(status, 'lookup', { lookup: { ...f, equipment: 'PRIVATE_EQ', code: 'E207' } })
  const saved = auditFrom(status, scopeOf(status, 'job', 'lookup'), a)
  assert.equal(saved.calls, 1)
  assert.equal(saved.steps[0].delivered, 0)
  assert.ok(!/PRIVATE_EQ|E207/.test(JSON.stringify(saved)))
})
test('R11 all editor choices go forward, empty/failure routing can be configured independently', () => {
  for (const kind of ['raw', 'sheet', 'proof', 'status']) {
    const p = base(kind),
      jobs = jobsFor(p)
    for (const [index, j] of jobs.entries())
      for (const type of ['ok', 'exception']) {
        assert.ok(
          targets(p, j.key, type).every(([to]) => to === STOP || jobs.findIndex((s) => s.key === to) > index),
        )
      }
  }
  const p = setRule(status, 'input', { mode: 'next', next: 'review', fail: 'lookup', empty: STOP })
  assert.deepEqual(keys(run(p, 'fail')), ['input', 'lookup', 'result'])
  assert.deepEqual(keys(run(p, 'empty')), ['input'])
  assert.deepEqual(keys(run(p, 'normal')), ['input', 'review'])
  assert.deepEqual(run(p, 'fail').steps[0].decision.fields, [])
})
test('R12 explicit field-by-field omissions, stale fields, and unmatched text', () => {
  const p = setRule(status, 'input', { mode: 'next', next: 'review', omit: ['설비 ID', '진동값'] })
  assert.deepEqual(transfer(p, 'input', 'review'), ['가동 상태'])
  const txt = makeCondition(status, 'input', '설비 ID')
  const q = setRule(status, 'input', { rules: [{ ...txt, op: 'contains', value: 'EQ-' }] })
  assert.equal(run(q).steps[0].decision.to, 'lookup')
  assert.equal(compare(undefined, { ...txt, op: 'neq', value: '22' }), false)
  const x = base('sheet'),
    spec = setRule(x, 'lookup', { mode: 'branch', rules: [makeCondition(x, 'lookup', '조치 내용')] })
  assert.ok(validatePolicy(setOperation(spec, 'owner'), 'lookup'))
})
test('R13 missing data binding uses a supplied code instead of an unrelated result', () => {
  const p = setRule(status, 'input', { mode: 'next', next: 'result' })
  const a = run(p, 'normal', { result: { ...sampleInput(p, 'result'), code: 'E207' } })
  assert.deepEqual(keys(a), ['input', 'result'])
  assert.deepEqual(a.steps[0].decision.fields, [])
  assert.deepEqual(a.steps[1].answer.columns, { '알람 코드': 'E207' })
  assert.equal(a.steps[1].answer.rows[0]['조치 방법'], '센서 커넥터 확인')
})
test('R14 file workflow honors suppressed output; remote report only reaches a reviewer on a usable route', () => {
  const p = setRule(base('raw'), 'lookup', { mode: 'next' })
  const a = run(p)
  assert.deepEqual(keys(a), ['input', 'lookup', 'result', 'review'])
  assert.equal(a.steps.at(-1).answer.columns['분석 보고서'], '분석_보고서.txt')
  const local = run(setRule(p, 'lookup', { local: true }))
  assert.ok(!('분석 보고서' in local.steps.at(-1).answer.columns))
  const short = run(setRule(p, 'lookup', { mode: 'end' }))
  assert.deepEqual(keys(short), ['input', 'lookup'])
  assert.equal(short.calls, 1)
})

test('R15 a measured zero is an actual result and reaches a manual check without being treated as empty', () => {
  const c = { ...makeCondition(status, 'input', '진동값'), op: 'eq', value: '0', to: 'review' }
  const p = setRule(status, 'input', { rules: [c] })
  const q = run(p, 'normal', { input: { ...sampleInput(p, 'input', 'normal'), vibration: '0' } })
  assert.deepEqual(keys(q), ['input', 'review'])
  assert.equal(q.steps[0].decision.id, 'match0')
  assert.equal(q.steps[1].answer.columns['진동값'], '0')
})
test('R16 file-only and inspection-only trials expose only the chosen input category', () => {
  const raw = one(base('raw'), 'input'),
    proof = one(base('proof'), 'input')
  assert.deepEqual(Object.keys(raw.steps[0].answer.rows[0]), ['원본 파일', '설비 ID'])
  assert.deepEqual(Object.keys(proof.steps[0].answer.rows[0]), ['점검 증빙'])
  const sheet = one({ ...base('sheet'), date: '' }, 'input')
  assert.deepEqual(Object.keys(sheet.steps[0].answer.rows[0]), ['설비 ID'])
  assert.equal(sheet.calls, 0)
})
