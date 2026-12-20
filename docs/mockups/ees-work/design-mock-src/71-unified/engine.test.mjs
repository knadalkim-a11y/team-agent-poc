import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cases, starterApis, sampleDoc, openApi } from './examples.mjs'
import {
  analyse,
  project,
  schemaFor,
  checkApi,
  emptyApi,
  parse,
  inferSample,
  newParam,
} from './schema.mjs'
import { compute, createJob, configure, metric, rule, ref, wire, blank, pasteStages } from './engine.mjs'

const catalog = starterApis()
function api(obj, grain) {
  const model = analyse(obj)
  grain ??= model.preferred
  return {
    ...emptyApi(),
    name: 'Sensor',
    path: '/sensors',
    fields: schemaFor(model, grain),
    sample: JSON.stringify(obj),
    grain,
  }
}
const setup = (k = 'jig') => {
  const doc = sampleDoc(k, catalog),
    steps = doc.stages.flatMap((s) => s.jobs),
    [q, f, h, s] = steps
  return { doc, q, f, h, s, run: (fail, inputs) => compute(doc, catalog, fail, inputs) }
}
test('all nine fixture operations conform to the same validator, including single objects', () => {
  assert.deepEqual(
    catalog.map((a) => checkApi(a).length),
    [18, 38, 38, 8, 8, 1, 9, 9, 9],
  )
})
test('unknown wrapped and bare values, root arrays, optional fields, arrays of primitives', () => {
  for (const v of [false, 0, 'Z', true])
    assert.deepEqual(
      project(api(v)).map((x) => Object.values(x.vals)),
      [[v]],
    )
  assert.equal(project(api(['S1', 'S2'])).length, 2)
  assert.deepEqual(
    project(
      api({
        data: {
          items: [
            { id: 'A', x: 0 },
            { id: 'B', y: true },
          ],
        },
      }),
    ).map((x) => Object.values(x.vals)),
    [
      ['A', 0, null],
      ['B', null, true],
    ],
  )
  assert.equal(project(api({ 'a.b': [{ 'x[0]': 123 }] }))[0].vals['a~1b[].x~20~3'], 123)
})
test('nested arrays retain ancestor values and never cross sibling lists', () => {
  const a = api(
    {
      site: 'S',
      list: [
        {
          id: 'A',
          parts: [
            { id: 'P', v: 1 },
            { id: 'Q', v: 2 },
          ],
          owners: ['a', 'b'],
        },
        { id: 'B', parts: [{ id: 'P', v: 3 }] },
        { id: 'C', parts: [] },
      ],
    },
    'list[].parts[]',
  )
  assert.deepEqual(
    project(a).map((x) => Object.values(x.vals)),
    [
      ['S', 'A', 'P', 1],
      ['S', 'A', 'Q', 2],
      ['S', 'B', 'P', 3],
    ],
  )
  assert.throws(() => checkApi(a), /같은 이름/)
  a.fields.find((f) => f.key === 'list[].parts[].id').label = '부품'
  assert.equal(checkApi(a).length, 3)
  assert.ok(!a.fields.some((f) => f.key.includes('owners')))
})
test('OpenAPI examples and local schema references materialize typed fields', () => {
  const imported = inferSample(openApi)
  assert.equal(imported.meta.inputs[0].key, 'area')
  assert.equal(checkApi(api(imported.data)).length, 3)
  const spec = {
    openapi: '3.0.2',
    components: {
      schemas: {
        Row: { properties: { qty: { type: 'integer' }, created: { type: 'string', format: 'date' } } },
      },
    },
    paths: {
      '/status': {
        get: {
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: { type: 'array', items: { $ref: '#/components/schemas/Row' } },
                },
              },
            },
          },
        },
      },
    },
  }
  const out = inferSample(spec)
  assert.equal(out.generated, true)
  assert.deepEqual(
    api(out.data).fields.map((f) => f.type),
    ['number', 'date'],
  )
  assert.throws(() => parse('{a:b}'), /JSON/)
  assert.throws(() => analyse({ accessToken: 'test' }), /제거/)
})
test('type mismatches and unresolved paths block registration; no implicit first row', () => {
  const a = api({ x: [{ temp: 21 }, { temp: 'unknown' }] })
  assert.throws(() => checkApi(a), /형식/)
  assert.throws(() => checkApi({ ...a, grain: 'missing[]' }), /찾을/)
  assert.throws(() => checkApi({ ...a, path: '/sensors/{id}' }), /경로/)
  assert.throws(() => checkApi(api(Array.from({ length: 501 }, (_, id) => ({ id })))), /500/)
})
test('jigs, 6 selected (2 on EQ-04), 11 events, preserve 0 events and keys after an exclusion', () => {
  const { f, run } = setup()
  let p = run()
  assert.equal(p.problem, '')
  assert.deepEqual(
    p.steps.map((s) => s.rows.length),
    [12, 6, 11, 6],
  )
  assert.equal(p.calls, 7)
  assert.equal(Object.values(p.output.rows.at(-1).vals).at(-1), '결과 없음')
  f.omit = [p.steps[1].rows[3].key]
  assert.equal(run().calls, 6)
  assert.ok(run().steps[2].requests.some((r) => r.values.jigId === 'JIG-403'))
  f.omit = []
  f.rules[0].value = '700'
  assert.deepEqual(
    run().steps.map((s) => s.rows.length),
    [12, 3, 8, 3],
  )
})
test('alarm calls preserve two different EQ/A01 pairs; conditional manual step', () => {
  const { f, run } = setup('alarm'),
    p = run()
  assert.equal(p.problem, '')
  assert.deepEqual(p.steps[1].rows.length, 4)
  assert.deepEqual(
    p.steps[2].requests.slice(0, 2).map((r) => r.values),
    [
      { eqId: 'EQ-01', code: 'A01' },
      { eqId: 'EQ-02', code: 'A01' },
    ],
  )
  assert.notEqual(p.steps[2].rows[0].vals['data[].action'], p.steps[2].rows[1].vals['data[].action'])
  f.rules[0].value = '4'
  assert.equal(run().calls, 3)
  f.rules[0].value = '9'
  assert.equal(run().last.skipped, true)
})
test('APC compares two fields in the same LOT; distinct array and keyed aggregates', () => {
  const { f, run } = setup('lot')
  const p = run()
  assert.equal(p.problem, '')
  assert.equal(p.calls, 2)
  assert.deepEqual(p.steps[2].requests[0].values, {
    lotIds: ['LOT-102', 'LOT-103', 'LOT-104', 'LOT-109'],
  })
  assert.deepEqual(
    p.output.rows.map((r) => Object.values(r.vals)),
    [
      ['R-01', 1, 3, 3],
      ['R-02', 2, 2, 1.5],
      ['R-03', 1, 5, 5],
    ],
  )
  f.match = 'all'
  assert.equal(run().calls, 1)
  assert.equal(run().output.rows.length, 0)
})
test('empty input skips every repeat mode; one item and batch modes require an explicit selection or listed parameter', () => {
  const { f, h, run } = setup()
  h.mode = 'one'
  assert.match(run().problem, /하나/)
  h.pick = run().steps[1].rows[0].key
  assert.equal(run().calls, 2)
  f.rules[0].value = '5000'
  assert.equal(run().calls, 1)
  h.mode = 'each'
  assert.equal(run().calls, 1)
  h.mode = 'batch'
  assert.match(run().problem, /목록/)
  const { run: runLot, f: lot } = setup('lot')
  lot.match = 'all'
  assert.equal(runLot().calls, 1)
})
test('a single failed call differs from an empty result and is recoverable', () => {
  const { run } = setup()
  const p = run(),
    r = run(new Set([p.steps[2].requests[0].key]))
  assert.deepEqual(
    r.output.rows.map((x) => x.vals.outcome),
    ['실패', '완료', '완료', '완료', '완료', '결과 없음'],
  )
  assert.deepEqual(Object.values(r.output.rows[0].vals).slice(-3), [null, null, '실패'])
  assert.deepEqual(Object.values(r.output.rows.at(-1).vals).slice(-3), [0, null, '결과 없음'])
  assert.deepEqual(p.output.rows[1].vals, r.output.rows[1].vals)
})
test('arbitrary custom APIs, prompt, selection, transformation, join and grouped average', () => {
  const a = api({
    list: [
      { id: 'T1', temp: 38 },
      { id: 'T2', temp: 45 },
      { id: 'T3', temp: 42 },
    ],
  })
  a.inputs = [newParam('min', 'number', { match: 'list[].temp', compare: 'gte', value: '30' })]
  const b = api([
    { probe: 'T2', area: 'B' },
    { probe: 'T3', area: 'B' },
  ])
  const doc = blank()
  doc.name = '창고 온도'
  const jobs = (doc.stages[0].jobs = [])
  const q = configure(createJob('api'), null, a),
    other = configure(createJob('api'), null, b)
  q.args.min.from = 'prompt'
  jobs.push(q, other)
  const f = createJob('filter', q.id)
  f.rules = [rule(a.fields[1], 40)]
  jobs.push(f)
  const t = {
    ...createJob('transform', f.id),
    left: 'list[].temp',
    constant: '40',
    op: 'sub',
    alias: '초과',
  }
  const j = { ...createJob('join', t.id), rightId: other.id, left: 'list[].id', right: '$[].probe' }
  const s = {
    ...createJob('summary', j.id),
    by: 'other:$[].area',
    metrics: [metric('avg', 'calc:' + t.id, '평균 초과')],
  }
  jobs.push(t, j, s)
  const run = (threshold = 30) => compute(doc, [a, b], new Set(), { [q.id + '|min']: String(threshold) })
  assert.equal(run().problem, '')
  assert.deepEqual(Object.values(run().output.rows[0].vals), ['B', 3.5])
  assert.deepEqual(Object.values(run(44).output.rows[0].vals), ['B', 5])
  assert.equal(run(60).output.rows.length, 0)
})
test('API identity and saved revision are pinned; ordering uses job IDs', () => {
  const { doc, f, run } = setup()
  const newer = { ...catalog[0], version: 2, sample: '[]' }
  assert.equal(compute(doc, [newer, ...catalog]).calls, 7)
  doc.stages[0].jobs.unshift(createJob('manual'))
  assert.equal(run().calls, 7)
  doc.stages[0].jobs.reverse()
  assert.ok(run().problem)
  const pasted = pasteStages('시작\t조회\t하나\t확인\n시작\t처리\n완료\t종료')
  assert.equal(pasted.length, 2)
  assert.equal(pasted[0].jobs[0].criteria, '확인')
})
test('batch input only binds list parameters, never the first input row as a fixed value', () => {
  const input = {
    fields: [
      { key: 'id', label: '코드', type: 'string' },
      { key: 'site', label: '공장', type: 'string' },
    ],
  }
  const op = {
    inputs: [
      newParam('ids', 'array', { label: '코드' }),
      newParam('site', 'string', { label: '공장', value: 'A' }),
    ],
  }
  const configured = wire(op, input, 'batch')
  assert.deepEqual(configured.ids, { from: 'field', key: 'id' })
  assert.deepEqual(configured.site, { from: 'fixed', value: 'A' })
  const { h, s, run } = setup('lot')
  s.group = 'run'
  s.columns = ['data.lots[].lotId']
  const result = run()
  assert.equal(result.problem, '')
  assert.equal(result.output.fields[0].key, 'request')
  assert.equal(result.output.rows.length, 1)
})
test('optional typed runtime parameter may be omitted but cannot silently accept invalid input', () => {
  const a = api([{ temp: 10 }, { temp: 20 }])
  a.inputs = [newParam('floor', 'number', { match: '$[].temp', compare: 'gte' })]
  const q = configure(createJob('api'), null, a)
  q.args.floor = { from: 'prompt', value: '' }
  const d = blank()
  d.name = '온도 조회'
  d.stages[0].jobs = [q]
  const run = (v) => compute(d, [a], new Set(), { [q.id + '|floor']: v })
  assert.equal(run('').output.rows.length, 2)
  assert.equal(run('15').output.rows.length, 1)
  assert.match(run('nan').problem, /숫자/)
  assert.match(run('1e400').problem, /숫자/)
})
