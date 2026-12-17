import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendNode,
  assertVersion,
  availableJob,
  bind,
  canStartAt,
  blank,
  checkFlow,
  entries,
  outline,
  prepareDefinition,
  progressText,
  promptInput,
  requires,
  setSource,
} from '../src/actions.js'

const input = { name: 'key', type: 'string', label: '지그 코드', required: true }
const lookup = { id: 'jigs', method: 'GET', version: 2, inputs: [input], fields: [{ path: 'code' }] }
const from = (job) => ({ result: { job_id: job.id, field: 'code', confirmed: true } })
function fixture() {
  const def = blank('EMS')
  def.name = '  지그 점검  '
  const {
    stages: [stage],
    jobs: [{ node: first }],
  } = outline(def)
  const second = def.nodes[appendNode(def, stage.node.id)]
  for (const node of [first, second]) bind(node, lookup)
  return { def, first, second }
}

test('editing round-trips unknown settings and keeps repeated calls distinct', () => {
  const { def, first, second } = fixture()
  def.schedule = { enabled: false }
  first.extra = { retained: true }
  const saved = prepareDefinition(def)
  assert.equal(saved.name, '지그 점검')
  assert.equal(outline(saved).root.name, saved.name)
  assert.equal(def.name, '  지그 점검  ')
  assert.deepEqual(saved.schedule, def.schedule)
  assert.notEqual(saved.nodes[first.id].extra, first.extra)
  assert.equal(saved.nodes[first.id].extra.retained, true)
  assert.notEqual(first.id, second.id)
  assert.notEqual(first.inputs[0].id, second.inputs[0].id)
  assert.equal(first.api_binding.version, 2)
  assert.deepEqual(checkFlow(def), { errors: [], wires: 0, deps: 0 })
  bind(first, { ...lookup, method: 'POST' })
  assert.equal(first.result_block, 'change_request')
})

test('result references use stable job and field IDs, and remove only generated prerequisites', () => {
  const { def, first, second } = fixture()
  const manual = { id: 'tag', name: '기존 입력', type: 'text' }
  second.inputs.push(manual)
  setSource(second, input, from(first))
  assert.deepEqual(second.inputs, [manual])
  assert.deepEqual(second.api_generated_deps, [first.id])
  assert.equal(second.api_binding.inputs.key.result.confirmed, true)
  assert.deepEqual(checkFlow(def), { errors: [], wires: 1, deps: 1 })
  def.nodes[first.parent].children.reverse()
  assert.equal(outline(def).jobs[0].node.id, second.id)
  assert.equal(second.api_binding.inputs.key.result.job_id, first.id)
  promptInput(second, input)
  assert.deepEqual(second.deps, [])
  second.deps.push(first.id)
  setSource(second, input, from(first))
  bind(second, null)
  assert.deepEqual(second.deps, [first.id])
  assert.equal(second.api_binding, undefined)
  assert.equal(second.mode, 'human')
  assert.deepEqual(second.inputs, [manual])
})

test('a missing upstream output and a stage cycle both block saving', () => {
  const { def, first, second } = fixture()
  setSource(second, input, from(first))
  first.api_binding.outputs = []
  assert.equal(checkFlow(def).errors[0].id, second.id)
  first.api_binding.outputs = ['code']
  const third = def.nodes[appendNode(def, outline(def).root.id)]
  third.deps = [first.parent]
  const tail = def.nodes[third.children[0]]
  assert.deepEqual(requires(def, tail), [first.id, second.id])
  first.deps = [third.id]
  assert.match(checkFlow(def).errors[0].message, /순환/)
  first.deps = []
  for (let i = 0; i < 50; i++) appendNode(def, outline(def).root.id)
  assert.deepEqual(checkFlow(def).errors, [])
  assert.equal(outline(def).jobs.at(-1).no, '52.1')
})

test('excluded prerequisites never unlock work and are not subtracted from total again', () => {
  const { def, first, second } = fixture()
  setSource(second, input, from(first))
  const prior = { status: 'excluded' }
  const run = { definition: def, jobs: { [first.id]: prior, [second.id]: { status: 'pending' } } }
  assert.equal(availableJob(run, second.id), false)
  prior.status = 'completed'
  assert.equal(availableJob(run, second.id), true)
  prior.reason = 'delivery_unconfigured'
  assert.equal(availableJob(run, second.id), false)
  assert.equal(
    progressText({ total: 8, completed: 4, confirmed_partial: 1, excluded: 3 }),
    '4 / 8 완료 · 부분 확정 1 · 제외 3',
  )
})

test('typed input preserves false, zero and arrays and rejects invalid field values', () => {
  const parse = (type, raw, required = true) =>
    entries({ name: raw }, [{ type, name: 'name', label: '값', required }])
  assert.deepEqual(parse('number', '0'), { name: 0 })
  assert.deepEqual(parse('boolean', 'false'), { name: false })
  assert.deepEqual(parse('array', '[0,false]'), { name: [0, false] })
  assert.deepEqual(parse('object', '{"x":"0"}'), { name: { x: '0' } })
  assert.deepEqual(parse('string', '', false), {})
  assert.throws(() => parse('integer', '1.1'))
  assert.throws(() => parse('string', ''))
  assert.throws(() => parse('array', '{}'))
})

test('reopening an old run cannot silently start a different publication', () => {
  const target = { workflowId: 'p1', systemId: 'EMS', version: 2 }
  const current = { id: 'p1', system_id: 'EMS', published_version: 2 }
  assert.doesNotThrow(() => assertVersion(current, target))
  for (const change of [
    { published_version: 3 },
    { published_version: null },
    { id: 'p2' },
    { system_id: 'FDC' },
  ])
    assert.throws(() => assertVersion({ ...current, ...change }, target))
})

test('system and factory participation require explicit rights for the selected scope', () => {
  const site = { system_id: 'EMS', system: false, factory_ids: ['f1'] }
  assert.equal(canStartAt(site, 'EMS', 'f1'), true)
  assert.equal(canStartAt(site, 'EMS', 'f2'), false)
  assert.equal(canStartAt(site, 'APC', 'f1'), false)
  assert.equal(canStartAt(site, 'EMS'), false)
  assert.equal(canStartAt(undefined, 'EMS', 'f1'), false)
  assert.equal(canStartAt({ ...site, system: true }, 'EMS'), true)
})
