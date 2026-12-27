import { test } from 'node:test'
import assert from 'node:assert/strict'
import { starterApis } from './examples.mjs'
import { allJobs, createJob, configure, compute, rule } from './engine.mjs'
import { startDoc, parseList, asManual, simpleTask, guided } from './gsop.mjs'
import {
  alignedName,
  businessList,
  blueprint,
  recommend,
  opRef,
  possibleSources,
  workSentence,
} from './work.mjs'
import { schemaFor, analyse, emptyApi, columns, checkApi } from './schema.mjs'
import { simulate, snapshot, stopAt, recall } from './progress.mjs'

const catalog = starterApis()
const setup = (issue = 'jig') => {
  const doc = guided(issue)
  const [select, follow, manual] = allJobs(doc).map((s) => s.job)
  const run = (scenario = 'normal', failure = '') =>
    simulate(doc, catalog, { __scenario: scenario }, failure)
  return { doc, select, follow, manual, run }
}
const jigIDs = (s) => s.rows.map((r) => r.vals.jig)
const def = (id, sys = 'EMS') => businessList(sys, catalog).find((d) => d.id === id)
const sensorApi = (data) => {
  const grain = 'items[]'
  const fields = schemaFor(analyse(data), grain)
  const a = {
    ...emptyApi(),
    custom: true,
    name: '센서 상태',
    path: '/example',
    grain,
    fields,
    sample: JSON.stringify(data),
  }
  checkApi(a)
  const list = [...catalog, a]
  const d = {
    id: 'temperature',
    system: a.system,
    name: '온도 조회',
    identity: 'items[].sensor',
    ref: opRef(a),
    visible: columns(a).map((f) => f.key),
    what: '센서',
  }
  const feature = businessList('EMS', list, [d]).find((f) => f.id === d.id)
  const doc = simpleTask('EMS', feature)
  return { doc, list, run: () => simulate(doc, list), job: doc.stages[0].jobs[0], a }
}
test('blank GSOP and plain text do not quietly attach tools or actions', () => {
  const d = startDoc()
  assert.equal(d.entryForm, true)
  assert.equal(d.text, '')
  const plain = asManual({
    ...d,
    name: '순회 점검',
    text: '1. 설비 확인\n- 상태 기입\n2) 이력 확인\n승인',
  })
  assert.equal(plain.stages.length, 1)
  const p = compute(plain, catalog)
  assert.deepEqual(
    p.steps.map((s) => s.job.name),
    ['설비 확인', '상태 기입', '이력 확인', '승인'],
  )
  assert.equal(p.calls, 0)
  assert.deepEqual(p.steps.map(stopAt), Array(4).fill('manual'))
})
test('pasted stages retain order, instructions, completion criteria, blank merged cells and numbered headings', () => {
  const list = parseList(
    '단계명\t작업명\t수행 내용\t완료 기준\r\n준비\t온도 측정\t센서 확인\t기록\n\t전원 점검\n[완료]\n1. 일지 등록\n# 준비\n대기',
  )
  assert.deepEqual(
    list.map((s) => [s.name, s.jobs.length]),
    [
      ['준비', 2],
      ['완료', 1],
      ['준비', 1],
    ],
  )
  assert.equal(list[0].jobs[0].criteria, '기록')
  assert.equal(list[0].jobs[0].instructions, '센서 확인')
  const many = parseList(Array.from({ length: 80 }, (_, i) => '[' + i + '단계]\n확인\n기록').join('\n'))
  assert.equal(many.length, 80)
  assert.equal(new Set(many.flatMap((s) => s.jobs.map((j) => j.id))).size, 160)
})
test('recommendations have no effect until applied and preserve the written GSOP', () => {
  const j = {
    ...createJob('manual', '', '지그 선정'),
    instructions: '해당 라인 확인',
    criteria: '목록 확인',
    gate: 'previous',
    when: 'none',
  }
  const key = recommend(j, 'EMS')
  assert.equal(key, 'targets')
  assert.equal(recommend({ name: '점검 결과 승인' }, 'EMS'), '')
  assert.equal(recommend({ name: '후속 조치 확인' }, 'APC'), 'follow')
  assert.equal(recommend({ name: '작업대 청소' }, 'EMS'), '')
  const b = blueprint(j, def(key))
  assert.equal(j.kind, 'manual')
  for (const k of ['name', 'id', 'instructions', 'criteria', 'gate', 'when']) assert.equal(b[k], j[k])
  assert.equal(b.settings.threshold, '')
  const d = simpleTask('EMS', def('targets'))
  assert.match(compute(d, catalog).problem, /직접 입력/)
  d.stages[0].jobs[0].settings.op = 'all'
  assert.equal(compute(d, catalog).output.rows.length, 12)
})
test('the three written examples can be built by applying the two recommended functions in order', () => {
  for (const which of ['jig', 'alarm', 'lot']) {
    const d = asManual(startDoc('EMS', which))
    const expected = setup(which)
    for (const [i, ref] of [expected.select, expected.follow].entries()) {
      const j = d.stages[0].jobs[i]
      const key = recommend(j, d.system)
      assert.equal(key, ref.skill)
      d.stages[0].jobs[i] = blueprint(j, def(key, d.system), simulate(d, catalog).steps.slice(0, i))
    }
    const p = simulate(d, catalog)
    assert.equal(p.problem, '')
    assert.equal(p.output.input, p.steps[0])
    assert.equal(p.steps[2].input, p.steps[1])
    assert.equal(p.calls, expected.run().calls)
    assert.deepEqual(
      p.output.rows.map((r) => r.vals),
      expected.run().output.rows.map((r) => r.vals),
    )
  }
})
test('jig scope includes the 500 boundary, preserves empty results, and adapts downstream', () => {
  const { run, select, follow } = setup()
  const p = run()
  assert.equal(p.steps[0].scanned, 12)
  assert.equal(p.calls, 7)
  assert.equal(p.output.rows.length, 6)
  assert.equal(
    p.output.rows.reduce((n, r) => n + r.vals.count, 0),
    11,
  )
  const empty = p.output.rows.find((x) => x.vals.jig === 'JIG-701')
  assert.equal(empty.vals.count, 0)
  assert.equal(empty.vals.outcome, '이력 없음')
  assert.equal(empty.issue, '')
  assert.equal(p.output.requests[0].from[0], p.steps[0].rows[0])
  follow.settings.missing = 'review'
  assert.equal(run().output.issues, 1)
  assert.equal(stopAt(run().output), 'issue')
  select.settings.threshold = '700'
  assert.deepEqual(jigIDs(run().output), ['JIG-201', 'JIG-402', 'JIG-403'])
  assert.match(alignedName(select), /700회 이상/)
  assert.equal(run().calls, 4)
  follow.settings.days = '14'
  assert.match(alignedName(follow), /최근 14일/)
  assert.ok(run().output.requests.every((q) => q.values.days === 14))
})
test('changing presentation order does not change exclusions or swap histories', () => {
  const { select, run } = setup()
  const row = run().steps[0].rows[0]
  select.settings.omitted = [row.target]
  const reversed = run('reverse')
  assert.equal(reversed.output.rows.length, 5)
  assert.ok(!jigIDs(reversed.output).includes('JIG-101'))
  assert.deepEqual(
    reversed.output.rows.map((r) => r.vals).reverse(),
    run().output.rows.map((r) => r.vals),
  )
  select.settings.plant = '2공장'
  assert.ok(run().output.rows.every((r) => r.vals.plant === '2공장'))
  assert.equal(run().steps[0].excluded, 0)
})
test('batch and per-target runs produce the same six business results', () => {
  const { follow, run } = setup()
  const p = run()
  follow.settings.strategy = 'batch'
  const b = run()
  assert.equal(b.calls, 2)
  assert.deepEqual(b.output.requests[0].values.jigIds, jigIDs(b.steps[0]))
  assert.deepEqual(
    p.output.rows.map((r) => r.vals),
    b.output.rows.map((r) => r.vals),
  )
  const failed = run('normal', b.output.requests[0].key)
  assert.equal(failed.output.issues, 6)
  assert.ok(failed.output.rows.every((row) => row.vals.count === null))
})
test('one business task can retrieve and filter a list then look up each target without an upstream task', () => {
  const d = simpleTask('EMS', def('care'))
  const j = d.stages[0].jobs[0]
  j.settings.threshold = '700'
  const p = simulate(d, catalog)
  assert.equal(p.steps.length, 1)
  assert.equal(p.calls, 4)
  assert.equal(p.output.rows.length, 3)
  assert.equal(p.output.requests[1].values.jigId, p.output.rows[0].vals.jig)
  const fail = simulate(d, catalog, {}, p.output.requests[0].key)
  assert.equal(stopAt(fail.output), 'failure')
  assert.equal(fail.calls, 1)
})
test('empty selection makes no dependent calls and skips the linked manual decision', () => {
  const { run, select, manual } = setup()
  select.settings.threshold = '5000'
  const p = run()
  assert.equal(p.calls, 1)
  assert.equal(p.output.rows.length, 0)
  assert.equal(p.steps.at(-1).skipped, true)
  assert.equal(stopAt(p.steps.at(-1)), '')
  manual.when = 'none'
  assert.equal(stopAt(run().last), 'manual')
})
test('unknown scope, failed request and a known empty history mean different things', () => {
  const { run } = setup()
  const key = run().output.requests[0].key
  const partial = run('normal', key)
  assert.equal(stopAt(partial.output), 'failure')
  assert.equal(partial.output.rows[0].vals.count, null)
  assert.equal(partial.output.rows[0].issue, '조회 실패')
  assert.equal(partial.output.rows.at(-1).vals.count, 0)
  assert.deepEqual(
    partial.output.rows.slice(1).map((r) => r.vals),
    run()
      .output.rows.slice(1)
      .map((r) => r.vals),
  )
  const unknown = run('unknown').output
  assert.equal(unknown.issues, 1)
  assert.equal(unknown.rows[0].vals.count, null)
  assert.equal(unknown.rows[0].issue, '범위 미확인')
  assert.equal(stopAt(unknown), 'issue')
})
test('alarm occurrences remain distinct and match by equipment and code', () => {
  const { run } = setup('alarm')
  const p = run()
  assert.equal(p.steps[0].scanned, 8)
  assert.equal(p.calls, 5)
  assert.equal(p.output.rows[0].vals.code, p.output.rows[1].vals.code)
  assert.notEqual(p.output.rows[0].vals.step, p.output.rows[1].vals.step)
  const r = run('repeat').output
  assert.equal(new Set(r.rows.map((x) => x.target)).size, 5)
  assert.equal(r.requests.length, 5)
  assert.equal(r.rows.at(-1).vals.step, r.rows[0].vals.step)
  assert.equal(run('guidance').output.issues, 1)
  assert.equal(stopAt(run('guidance').output), 'issue')
})
test('LOT bounds, grouping and one-to-one reconciliation keep missing and duplicate results visible', () => {
  const { run } = setup('lot')
  const p = run()
  assert.equal(p.steps[0].scanned, 9)
  assert.equal(p.output.rows.length, 4)
  assert.equal(new Set(p.output.rows.map((r) => r.vals.recipe)).size, 3)
  assert.deepEqual(p.output.requests[0].values.lotIds, ['LOT-102', 'LOT-103', 'LOT-104', 'LOT-109'])
  const mismatch = run('duplicate').output
  assert.equal(mismatch.issues, 2)
  assert.deepEqual(
    mismatch.rows.filter((r) => r.issue).map((r) => [r.vals.lot, r.issue]),
    [
      ['LOT-102', '응답 중복'],
      ['LOT-109', '응답 누락'],
    ],
  )
  assert.ok(mismatch.rows.filter((r) => r.issue).every((r) => !r.vals.step))
  const unknown = run('noLimit')
  assert.equal(unknown.steps[0].issues, 1)
  assert.ok(!unknown.output.requests[0].values.lotIds.includes('LOT-102'))
})
test('cross-system sources and references to future, deleted or manual tasks are rejected', () => {
  const { run, doc, follow, select, manual } = setup()
  assert.equal(possibleSources('follow', run().steps).length, 0)
  manual.evidence = 'missing'
  assert.match(run().problem, /참고할 결과/)
  manual.evidence = ''
  follow.source = manual.id
  assert.ok(run().problem)
  follow.source = select.id
  doc.system = 'APC'
  assert.match(run().problem, /현재 시스템/)
  doc.system = 'EMS'
  doc.stages[0].jobs.reverse()
  assert.match(run().problem, /앞선 작업/)
})
test('version pins and immutable run snapshots survive changes, and holds have no future results', () => {
  const { doc, run, select } = setup()
  const p = run()
  const saved = snapshot({
    doc,
    catalog,
    scenario: 'normal',
    bindings: {},
    fail: '',
    plan: p,
    position: 1,
    decisions: {},
    held: true,
  })
  const copy = saved
  assert.equal(copy.status, '확인 보류')
  assert.equal(copy.catalog.length, 3)
  assert.equal(recall(copy).length, 2)
  select.settings.threshold = '700'
  assert.equal(recall(copy)[1].rows.length, 6)
  assert.equal(run().output.rows.length, 3)
  assert.match(
    simulate(
      doc,
      catalog.filter((a) => a.id !== 'jigs'),
    ).problem,
    /버전/,
  )
})
test('a new GET function can filter a nested numeric field and pin its selected identity', () => {
  const { job, run, a, list } = sensorApi({
    items: [
      { sensor: 'S1', temp: 42 },
      { sensor: 'S2', temp: 60 },
      { sensor: 'S3', temp: 76 },
    ],
  })
  job.settings.filter = rule(
    columns(a).find((f) => f.key === 'items[].temp'),
    '60',
    'gte',
  )
  assert.equal(run().problem, '')
  const s = run().output
  assert.equal(s.scanned, 3)
  assert.equal(s.rows.length, 2)
  assert.match(workSentence(s), /60/)
  assert.equal(s.rows[0].vals['items[].sensor'], 'S2')
  job.settings.omitted = [s.rows[0].target]
  assert.equal(run().output.rows[0].vals['items[].sensor'], 'S3')
  list.push({ ...a, version: 2, sample: '{"items":[]}' })
  assert.equal(run().output.rows.length, 1)
})
test('duplicate business identities require review even for a newly registered function', () => {
  const { run, job } = sensorApi({
    items: [
      { sensor: 'S1', temp: 42 },
      { sensor: 'S1', temp: 55 },
    ],
  })
  const p = run()
  assert.equal(p.output.issues, 2)
  assert.equal(stopAt(p.output), 'issue')
  assert.notEqual(p.output.rows[0].key, p.output.rows[1].key)
})
import { registerLocal, withRegistered } from './registry.mjs'
import { indexGraph } from '../../../../../standalone/web/src/features/procedures/model.js'
test('local registration guards incomplete procedures and snapshots distinct revisions', () => {
  const { doc, select, run } = setup()
  const first = registerLocal(doc, [], run())
  assert.equal(first[0].version, 1)
  assert.equal(registerLocal(doc, first, run()), first)
  select.settings.threshold = '700'
  const second = registerLocal(doc, first, run())
  assert.equal(second.length, 1)
  assert.equal(second[0].id, first[0].id)
  assert.equal(second[0].version, 2)
  assert.equal(simulate(first[0].doc, catalog).output.rows.length, 6)
  assert.equal(simulate(second[0].doc, catalog).output.rows.length, 3)
  select.settings.threshold = ''
  assert.throws(() => registerLocal(doc, second, run()), /사용 횟수/)
})
test('registered procedures appear once in the map and guide with real target links', () => {
  const source = { workflows: [], apis: [], services: [], versions: [], runs: [], record: null }
  for (const example of ['jig', 'alarm', 'lot']) {
    const { doc, run } = setup(example)
    const p = indexGraph(withRegistered(source, registerLocal(doc, [], run()), catalog)).workflows[0]
    assert.equal(p.name, doc.name)
    assert.equal(p.jobs.length, 3)
    assert.equal(p.count, 2)
    assert.equal(p.flows.length, example === 'alarm' ? 2 : 1)
    assert.equal(p.flows[0].from.id, p.jobs[0].id)
    assert.equal(p.flows[0].to.id, p.jobs[1].id)
    assert.ok(p.jobs[2].requires.includes(p.jobs[1]))
  }
  assert.equal(source.workflows.length, 0)
  assert.equal(source.apis.length, 0)
})
test('business users can type several identifiers separated by commas or new lines', () => {
  const { job, run, a } = sensorApi({
    items: [
      { sensor: '001', temp: 40 },
      { sensor: '002', temp: 56 },
      { sensor: '003', temp: 76 },
    ],
  })
  a.inputs = [
    {
      key: 'ids',
      where: 'query',
      type: 'array',
      required: true,
      match: 'items[].sensor',
      label: '센서 번호',
      value: '',
    },
  ]
  assert.match(run().problem, /목록에 값을 추가/)
  job.settings.params.ids = '001,\n003'
  assert.equal(run().problem, '')
  assert.deepEqual(run().output.requests[0].values.ids, ['001', '003'])
  assert.deepEqual(
    run().output.rows.map((r) => r.vals['items[].sensor']),
    ['001', '003'],
  )
})
