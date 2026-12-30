import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, outline } from '../src/domain/graph/actions.js'
import {
  appendCard,
  bindRefs,
  connectCard,
  displayRef,
  ports,
  portRef,
  setMapping,
} from '../src/domain/graph/cards114.js'
import { blank100, compile100, drop100 } from '../src/domain/graph/free100.js'
import { project } from '../src/domain/graph/routing.js'
import { keyOf, selectFiles, signature, trialPlan, plan } from '../src/domain/graph/connectionPlan.js'
const op = {
  id: 'source',
  version: 1,
  method: 'GET',
  name: '점검표 조회',
  inputs: [],
  fields: [{ path: 'name', label: '설비명', type: 'string' }],
  file_outputs: [{ path: '@file/0', label: '분석표', type: 'file', array: true, has_name: true }],
}
const param = { name: 'attachment', type: 'array', in: 'file', required: true }
const target = {
  id: 'target',
  version: 1,
  name: '보고서',
  method: 'POST',
  inputs: [param],
  fields: [],
  request_settings: { file_parts: [{ name: 'report' }] },
}
const view = (d) => project(outline(d), [op, target])
function start() {
  const d = blank100(blank('EMS'))
  const id = appendCard(d)
  compile100(d)
  connectCard(d, view(d), view(d).steps[0], op)
  const s = view(d).steps[0],
    call = s.calls[0]
  const ref = portRef(s, call, ports(call)[1])
  return { d, id, ref }
}
test('114 · stage an output without sending it and map by stable file port', () => {
  const { d, id, ref } = start()
  const to = appendCard(d, { stage: true, ref })
  compile100(d)
  const p = view(d)
  assert.deepEqual(
    p.steps.map((s) => s.no),
    ['1.1', '2.1'],
  )
  assert.equal(displayRef(p, ref), '1.1 분석표')
  assert.equal(d.nodes[to].api_connections, undefined)
  assert.throws(() => drop100(structuredClone(d), [id]))
  connectCard(d, p, p.steps[1], target, { attachment: [ref] })
  assert.deepEqual(d.nodes[to].deps, [id])
  assert.equal(d.nodes[to].flow_inputs, undefined)
  const r = { ...ref, selection: { by: 'name', name: 'b.xlsx' } }
  const source = bindRefs(p, p.steps[1], target, param, [r])
  setMapping(d, p, to, param, source)
  const link = d.nodes[to].api_connections[0]
  assert.deepEqual(link.inputs.attachment.files, [r])
  const a = { name: 'a.xlsx', named: true },
    b = { name: 'b.xlsx', named: true }
  const lookup = () => ({ files: { '@file/0': [b, a] } })
  assert.deepEqual(trialPlan(target, link, {}, lookup)[0].values.attachment, [b])
  assert.throws(() => bindRefs(p, p.steps[0], target, param, [r]))
  setMapping(d, p, to, param, null)
  assert.deepEqual(d.nodes[to].deps, [])
})
test('114 · file names fail closed and position always uses the current response', () => {
  const a = { name: 'a.xlsx', named: true },
    b = { name: 'b.xlsx', named: true }
  const name = { by: 'name', name: b.name }
  for (const files of [[a], [b, b], [{ ...b, named: false }], []])
    assert.throws(() => selectFiles(files, name))
  assert.equal(selectFiles([b, a], name)[0], b)
  assert.equal(selectFiles([b, a], { by: 'position', index: 1 })[0], a)
  assert.throws(() => selectFiles([b], { by: 'position', index: 1 }))
})
test('114 · rerunning the source invalidates an old downstream file response', () => {
  const { d, ref } = start()
  const to = appendCard(d)
  const p = view(d)
  connectCard(d, p, p.steps[1], target, { attachment: [ref] })
  const a = d.nodes[ref.job_id].api_connections[0],
    b = d.nodes[to].api_connections[0]
  const first = { signature: signature(a, () => null), stamp: 'old', requests: [], items: [] }
  const key = JSON.stringify([to, b.id])
  const records = new Map([
    [keyOf(ref), first],
    [key, { signature: signature(b, () => first), requests: [], items: [] }],
  ])
  assert.equal(plan(outline(d).jobs, [op, target], records).results.size, 2)
  records.set(keyOf(ref), { ...first, stamp: 'new' })
  assert.equal(plan(outline(d).jobs, [op, target], records).results.size, 1)
})
test('114 · mixed file and data calls use one request and reject repeated transfer', () => {
  const { d, id } = start()
  appendCard(d)
  const p = view(d)
  const ref = { job_id: id, connection_id: p.steps[0].calls[0].l.id, field: 'name' }
  const text = { name: 'name', in: 'body', type: 'string', required: true }
  const result = bindRefs(p, p.steps[1], target, text, [ref])
  assert.equal(result.result.mode, 'one')
  assert.equal(bindRefs(p, p.steps[1], op, text, [ref]).result.mode, 'one')
  assert.equal(bindRefs(p, p.steps[1], op, { ...text, type: 'array' }, [ref]).result.mode, 'batch')
  const link = {
    inputs: { name: { result: { ...result.result, mode: 'each' } } },
    file_outputs: ['@file/0'],
  }
  assert.throws(() => trialPlan(op, link, {}, () => null), /반복/)
})
test('114 · built-in source results cannot be sent to an external operation', () => {
  const { d } = start()
  appendCard(d)
  const p = view(d)
  assert.throws(() => connectCard(d, p, p.steps[1], { ...target, local: true }), /다른 절차/)
})
test('114 · a human review cannot silently lose the referenced API', () => {
  const { d, id, ref } = start()
  const dest = appendCard(d)
  d.nodes[dest].review_source = { job_id: id, connection_id: ref.connection_id }
  const p = view(d)
  assert.throws(() => connectCard(d, p, p.steps[0], null), /사용 중/)
})
