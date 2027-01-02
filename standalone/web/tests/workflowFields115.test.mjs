import assert from 'node:assert/strict'
import test from 'node:test'

import { httpFileOutputs } from '../src/domain/connections/fileInputs.js'
import { newLink, validateLink } from '../src/domain/connections/plan.js'
import { bind, blank, outline } from '../src/domain/graph/actions.js'
import { appendCard, connectCard, displayRef, portRef, ports } from '../src/domain/graph/cards114.js'
import { freshLink } from '../src/domain/graph/connectionPlan.js'
import { attachFirst, catalogForEditor } from '../src/domain/graph/editConnections.js'
import { blank100, compile100 } from '../src/domain/graph/free100.js'
import { project } from '../src/domain/graph/routing.js'
import { exchangeFor, registrationTrial, testRead } from '../src/features/builder/testRead.js'

const op = {
  id: 'inspection',
  version: 3,
  name: '점검표 분석',
  method: 'GET',
  http101: true,
  can_use: true,
  state: 'active',
  inputs: [
    { name: 'asset', wire_name: 'equipmentId', label: '설비 번호', type: 'string', required: true },
  ],
  omitted_inputs: [
    { key: 'plantCode', label: '공장 코드', fixed: true },
    { key: 'shift', label: '근무조' },
  ],
  fields: [
    { path: 'status', label: '내부 상태', type: 'string', workflow_hidden: true },
    { path: 'issueCount', label: '이상 건수', type: 'integer' },
  ],
  response_files: [{ kind: 'binary', workflow_hidden: true }, { kind: 'base64' }],
  file_outputs: [
    { path: '@file/0', label: '참고', type: 'file' },
    { path: '@file/1', label: '분석표', type: 'file' },
  ],
}

test('115 · current and pinned versions keep separate labels, selections and file rule indices', () => {
  const old = {
    ...op,
    version: 2,
    fields: [{ ...op.fields[0], label: '이전 상태', workflow_hidden: undefined }],
    response_files: [{ kind: 'binary' }, { kind: 'base64' }],
  }
  const before = structuredClone(op)
  const [current, pinned] = catalogForEditor({ apis: [op] }, new Map([['prior', old]]))
  assert.equal(current.selectable, true)
  assert.equal(pinned.selectable, false)
  assert.deepEqual(
    current.fields.map((f) => f.label),
    ['이상 건수'],
  )
  assert.deepEqual(
    pinned.fields.map((f) => f.label),
    ['이전 상태'],
  )
  assert.deepEqual(
    httpFileOutputs(pinned).map((f) => f.base64),
    [false, true],
  )
  for (const source of [op, current]) {
    assert.deepEqual(httpFileOutputs(source), [{ ...op.file_outputs[1], base64: true }])
  }
  assert.deepEqual(op, before)
})

test('115 · all connection entry points retain machine keys only for selected workflow fields', () => {
  const d = blank100(blank('EMS'))
  const id = appendCard(d)
  compile100(d)
  const direct = structuredClone(d.nodes[id])
  attachFirst(direct, op)
  const legacy = structuredClone(d.nodes[id])
  bind(legacy, op)
  assert.deepEqual(legacy.api_binding.outputs, ['issueCount'])
  const ops = catalogForEditor({ apis: [op] })
  const view = () => project(outline(d), ops)
  connectCard(d, view(), view().steps[0], ops[0])
  for (const link of [
    newLink(op, 'c'),
    freshLink(op, []),
    direct.api_connections[0],
    d.nodes[id].api_connections[0],
  ]) {
    assert.deepEqual(Object.keys(link.inputs), ['asset'])
    assert.deepEqual(link.outputs, ['issueCount'])
    assert.deepEqual(link.file_outputs, ['@file/1'])
  }
  assert.deepEqual(
    d.nodes[id].inputs.map((f) => f.name),
    ['설비 번호'],
  )
  const p = view()
  const step = p.steps[0]
  const call = step.calls[0]
  assert.deepEqual(
    ports(call).map((f) => displayRef(p, portRef(step, call, f))),
    ['1.1 이상 건수', '1.1 분석표'],
  )
  const hidden = freshLink({ ...op, fields: [op.fields[0]], file_outputs: [op.file_outputs[0]] }, [])
  assert.deepEqual(hidden.outputs, [])
  assert.equal(hidden.file_outputs, undefined)
  const saved = direct.api_connections[0]
  assert.equal(validateLink(saved, op, []), '')
  assert.match(validateLink({ ...saved, outputs: ['status'] }, op, []), /결과/)
  assert.match(validateLink({ ...saved, file_outputs: ['@file/0'] }, op, []), /파일/)
})

test('115 · hidden columns of a registration trial stay out of the task and mapping choices', () => {
  const trial = { asset: 'EQ-0152' }
  const seed = {
    id: op.id,
    version: op.version,
    args: trial,
    rows: [{ issueCount: 4, status: 'private' }],
  }
  const answer = registrationTrial({ seed, op, link: freshLink(op, []), trial, lookup: () => null })
  assert.deepEqual(answer.items[0].row, { issueCount: 4 })
  assert.deepEqual(answer.input_labels, { asset: '설비 번호' })
  assert.deepEqual(answer.field_labels, { issueCount: '이상 건수' })
})

test('115 · trial mappings consume only selected outputs while the debug view retains the response', async () => {
  const row = { issueCount: 6, status: 'internal', extra: 2 }
  const answer = await testRead({
    op,
    link: freshLink(op, []),
    trial: { asset: 'EQ-0152' },
    lookup: () => null,
    alive: () => true,
    notify: () => {},
    bridge: {
      submit: async (req) => {
        assert.deepEqual(req.outputs, ['issueCount'])
        assert.deepEqual(req.file_outputs, ['@file/1'])
        return {
          result: { status: 'succeeded', completeness: 'complete', items: [{ row }] },
          inspection: { raw: row, files: [{ path: '@file/0' }] },
        }
      },
    },
  })
  assert.deepEqual(answer.items[0].row, { issueCount: 6 })
  assert.equal(answer.files, undefined)
  assert.deepEqual(exchangeFor(answer), [{ raw: row }])
})
