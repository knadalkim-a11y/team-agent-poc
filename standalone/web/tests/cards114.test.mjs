import { coverage } from '../src/domain/graph/connectionPlan.js'
import { validateLink, joinIssue, usedBy } from '../src/domain/connections/plan.js'
import { remapReferences } from '../src/domain/graph/editor.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, outline } from '../src/domain/graph/actions.js'
import {
  appendCard,
  cardCriterion,
  setCardContent,
  bindRefs,
  connectCard,
  displayRef,
  inputText,
  outputReceivers114,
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
test('114 · recipients follow staged, bound and removed files, including reordered arrays', () => {
  const { d, ref } = start()
  const a = { name: 'a.xlsx', named: true },
    b = { name: 'b.xlsx', named: true }
  const named = { ...ref, selection: { by: 'name', name: b.name } }
  const next = appendCard(d, { ref: named })
  compile100(d)
  function recipients(files, i) {
    const p = view(d),
      step = p.steps[0],
      call = step.calls[0]
    return outputReceivers114(p)(step, call, ports(call)[1], files, i).map((s) => s.key)
  }
  assert.deepEqual(recipients([a, b]), [])
  assert.deepEqual(recipients([a, b], 0), [])
  assert.deepEqual(recipients([a, b], 1), [next])
  connectCard(d, view(d), view(d).steps[1], target, { attachment: [named] })
  assert.deepEqual(recipients([b, a], 0), [next])
  assert.deepEqual(recipients([b, { ...b }], 0), [])
  const second = { ...ref, selection: { by: 'position', index: 1 } }
  setMapping(d, view(d), next, param, { files: [second] })
  assert.deepEqual(recipients([b, a], 1), [next])
  setMapping(d, view(d), next, param, { files: [ref] })
  assert.deepEqual(recipients([b, a]), [next])
  assert.deepEqual(recipients([b, a], 0), [next])
  setMapping(d, view(d), next, param, null)
  assert.deepEqual(recipients([b, a], 0), [])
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
test('114 · coverage uses selected file labels and file receipts, not row values', () => {
  const { d, id, ref } = start()
  const node = d.nodes[id],
    link = node.api_connections[0]
  link.output_labels = { [ref.field]: '원본' }
  node.requested_outputs = ['분석표', '원본', '설비명']
  const model = plan(outline(d).jobs, [op], new Map())
  assert.deepEqual(coverage(node, model).gaps, [])
  const record = { items: [{ row: { name: 'EQ' } }], files: { [ref.field]: [{ id: 'ok' }] } }
  model.calls.get(keyOf(ref)).result = record
  assert.deepEqual(coverage(node, model).gaps, [])
  record.files = {}
  assert.deepEqual(coverage(node, model).partial, ['분석표', '원본'])
  link.file_outputs = []
  assert.deepEqual(coverage(node, model).missing, ['분석표', '원본'])
})
test('114 · clearing selected files permits scalar iteration again', () => {
  const { d, ref } = start()
  const dest = appendCard(d)
  const arg = { name: 'name', in: 'query', type: 'string' }
  const next = { ...op, inputs: [arg] }
  let p = view(d)
  connectCard(d, p, p.steps[1], next)
  const source = { ...ref, field: 'name' }
  const link = d.nodes[dest].api_connections[0]
  for (const selected of [[], undefined, [ref.field]]) {
    link.file_outputs = selected
    p = view(d)
    const bound = bindRefs(p, p.steps[1], next, arg, [source])
    assert.equal(bound.result.mode, selected?.length ? 'one' : 'each')
    if (!selected?.length) {
      link.inputs.name = bound
      const rows = ['A', 'B'].map((name) => ({ row: { name } }))
      const lookup = () => ({ items: rows })
      assert.deepEqual(
        trialPlan(next, link, {}, lookup).map((v) => v.values.name),
        ['A', 'B'],
      )
    }
  }
})
test('114 · reject duplicate file selectors before saving and resolved duplicates before calling', () => {
  const { d, ref } = start()
  appendCard(d)
  const p = view(d)
  const a = { ...ref, selection: { by: 'name', name: 'a.xlsx' } }
  const b = { ...ref, selection: { name: 'a.xlsx', by: 'name' } }
  const c = { ...ref, selection: { by: 'position', index: 0 } }
  const multiple = { ...target, request_settings: { file_parts: [{}, {}] } }
  const sources = [{ ...ref, files: op.file_outputs }]
  const link = { outputs: [], inputs: { attachment: { files: [a, b] } } }
  assert.throws(() => bindRefs(p, p.steps[1], multiple, param, [a, b]), /같은 파일/)
  assert.match(validateLink(link, multiple, sources), /같은 파일/)
  link.inputs.attachment.files = [a, c]
  assert.equal(validateLink(link, multiple, sources), '')
  const file = { id: '1', name: 'a.xlsx', named: true }
  const lookup = () => ({ files: { [ref.field]: [{ ...file }] } })
  assert.throws(() => trialPlan(multiple, link, {}, lookup), /같은 파일/)
})
test('114 · joined inputs use one typed row, invalidate downstream, and remap on copy', () => {
  const { d, ref, id } = start()
  const name = { ...ref, field: 'name' }
  const dest = appendCard(d, { ref: name })
  const arg = { name: 'memo', type: 'string', in: 'query' }
  const consumer = { ...op, id: 'consumer', inputs: [arg], file_outputs: [] }
  let p = view(d)
  connectCard(d, p, p.steps[1], consumer)
  const join = { join: [{ constant: '점검' }, name], separator: ' · ' }
  setMapping(d, p, dest, arg, join)
  const link = d.nodes[dest].api_connections[0]
  assert.deepEqual(d.nodes[dest].deps, [id])
  assert.equal(d.nodes[dest].flow_inputs, undefined)
  assert.equal(usedBy(d.nodes[id], ref.connection_id, view(d).steps).length, 1)
  const lookup = (value) => () => ({ items: [{ row: { name: value } }] })
  const values = (v) => trialPlan(consumer, link, {}, lookup(v))[0].values.memo
  assert.equal(inputText(p, join), '조합 · 점검 · 1.1 설비명')
  assert.equal(
    inputText(p, { join: [{ constant: '보고' }, { constant: '완료' }], separator: ', ' }),
    '조합 · 보고, 완료',
  )
  assert.equal(values('EQ-0152'), '점검 · EQ-0152')
  assert.equal(values(0), '점검 · 0')
  assert.equal(values(false), '점검 · false')
  for (const bad of [null, undefined, ' ', [], {}, '[가림]']) assert.throws(() => values(bad))
  for (const items of [[], [{ row: { name: 'A' } }, { row: { name: 'B' } }]])
    assert.throws(() => trialPlan(consumer, link, {}, () => ({ items })), /한 건/)
  assert.equal(joinIssue(arg, join, [{ ...ref, fields: op.fields }]), '')
  assert.ok(joinIssue(arg, join, []))
  assert.ok(joinIssue(arg, { ...join, join: [ref] }))
  assert.ok(joinIssue(arg, { ...join, join: [name, name] }))
  assert.ok(joinIssue({ ...arg, type: 'integer' }, join))
  assert.notEqual(
    signature(link, () => ({ stamp: 1 })),
    signature(link, () => ({ stamp: 2 })),
  )
  remapReferences(
    d.nodes[dest],
    (k) => k + '-copy',
    (k) => k,
  )
  assert.equal(link.inputs.memo.join[1].job_id, id + '-copy')
  assert.deepEqual(link.inputs.memo.join[0], { constant: '점검' })
})
test('114 · switching the last repeating input to a literal, join or empty slot removes per', () => {
  const arg = { name: 'name', type: 'string', in: 'query', required: true }
  const destination = { ...op, id: 'lookup', inputs: [arg], file_outputs: [] }
  for (const per of ['row', 'unique']) {
    for (const source of [{ constant: 'value' }, { join: [{ constant: '점검' }], separator: '' }, null]) {
      const { d, ref } = start()
      const to = appendCard(d)
      const p = project(outline(d), [op, destination])
      connectCard(d, p, p.steps[1], destination, { name: [{ ...ref, field: 'name' }] })
      const link = d.nodes[to].api_connections[0]
      assert.equal(link.inputs.name.result.mode, 'each')
      link.per = per
      setMapping(d, p, to, arg, source)
      const updated = d.nodes[to].api_connections[0]
      assert.equal(Object.hasOwn(updated, 'per'), false)
      assert.deepEqual(d.nodes[to].deps, [])
      assert.equal(validateLink(updated, destination, []), '')
    }
  }
})

test('116 · editing an existing criterion preserves completion kind and human review', () => {
  const d = blank100(blank('EMS'))
  const id = appendCard(d)
  compile100(d)
  const node = d.nodes[id]
  node.completion = { kind: 'review', rule: '기존 기준' }
  assert.equal(cardCriterion(node), '기존 기준')
  setCardContent(node, '', ' 점검표 확인 ')
  connectCard(d, view(d), view(d).steps[0], op)
  assert.deepEqual(node.completion, { kind: 'review', rule: '점검표 확인' })
  assert.equal(node.human_confirmation, true)
  const legacy = { rule: '이전 작업' }
  assert.equal(cardCriterion(legacy), '이전 작업')
  setCardContent(legacy, '절차', '')
  assert.equal(cardCriterion(legacy), '')
})
test('116 · the card editor cannot convert a specialized verdict task to a generic API task', () => {
  const { d, id } = start()
  d.nodes[id].result_block = 'item_verdict'
  const original = structuredClone(d)
  const plan = view(d)
  assert.throws(() => connectCard(d, plan, plan.steps[0], target), /전체 그래프/)
  assert.deepEqual(d, original)
})

test('116 · protect an existing source of shared and fallback inputs during inline edits', () => {
  const { d, id } = start()
  const input = { name: 'equipment', required: true, type: 'string' }
  const link = d.nodes[id].api_connections[0]
  link.inputs.equipment = { input: 'source-value' }
  for (const src of [
    { shared: true, input: 'source-value' },
    { result: { fallback98: { input: 'source-value' } } },
  ]) {
    const p = { steps: [{ inputs: [{ src }] }] }
    assert.throws(() => setMapping(d, p, id, input, { constant: 'EQ-1' }), /최초 입력/)
    assert.deepEqual(link.inputs.equipment, { input: 'source-value' })
  }
})
