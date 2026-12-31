import assert from 'node:assert/strict'
import test from 'node:test'
import { indexGraph } from '../src/domain/graph/model.js'
import { publishedPaths } from '../src/domain/graph/routing.js'
import { publishedData114 } from '../src/domain/graph/publishedData114.js'

const file = {
  path: '@file/0',
  label: '보고서',
  array: true,
  type: 'file',
  media_type: 'application/pdf',
}
const op = {
  id: 'a',
  version: 1,
  name: '점검표 조회',
  method: 'GET',
  inputs: [],
  fields: [],
  file_outputs: [file],
}
const target = {
  id: 'b',
  version: 1,
  name: '점검표 확인',
  method: 'POST',
  inputs: [{ name: 'file', label: '분석 자료', in: 'file' }],
  fields: [],
}
const ref = { job_id: 'one', connection_id: 'first', field: file.path }
const first = {
  id: op.id,
  version: 1,
  connection_id: 'first',
  inputs: [],
  outputs: [],
  file_outputs: [file.path],
  output_labels: { [file.path]: '점검 보고서' },
}
const second = {
  id: target.id,
  version: 1,
  connection_id: 'second',
  inputs: [{ kind: 'files', name: 'file', files: [ref, ref] }],
  outputs: [],
}
const tasks = [
  { id: 'one', name: '조회', connections: [first], deps: [], outcomes: [{ via: 'next', to: 'two' }] },
  { id: 'two', name: '분석', connections: [second], deps: ['one'], outcomes: [{ via: 'end' }] },
]
const workflow = {
  id: 'procedure',
  name: '점검',
  version: 1,
  data_flow: true,
  stages: [{ id: 'stage', name: '검사', jobs: tasks }],
}
const project = (apis) =>
  indexGraph({ apis, workflows: [workflow], runs: [], services: [], versions: [] }).workflows[0]

test('게시본은 권한 있는 파일 연결을 한 번만 표시하고 저장한 표시명을 따른다', () => {
  const proc = project([op, target])
  assert.equal(proc.data_flow, true)
  assert.equal(proc.flows.length, 1)
  assert.equal(proc.flows[0].origin.path, file.path)
  const paths = publishedPaths(proc)
  assert.equal(paths.steps[0].calls[0].fields[0].label, '점검 보고서')
  assert.equal(paths.steps[0].outgoing[0].field, '점검 보고서')
  assert.equal(project([target]).flows.length, 0)
})
test('파일 선택과 순서가 표시되며 원본 조회 권한이 사라지면 선택한 파일명도 숨긴다', () => {
  const steps = [
    { key: 'one', no: '1.1', calls: [{ op, l: { ...first, id: 'first' } }] },
    { key: 'two', no: '1.2', calls: [{ op: target, l: { ...second, id: 'second' } }] },
  ]
  const files = [
    { ...ref, selection: { by: 'name', name: 'B.pdf' } },
    { ...ref, selection: { by: 'position', index: 0 } },
  ]
  const ioCalls = [
    { jobKey: 'one', api: 'first', outputs: [], inputs: [], open: true },
    {
      jobKey: 'two',
      api: 'second',
      outputs: [],
      inputs: [{ key: 'file', raw99: { files } }],
      open: true,
    },
  ]
  const unit = { p: { steps, byId: new Map(steps.map((step) => [step.key, step])) }, ioCalls }
  const source = () => publishedData114(unit).get('two').calls[0].params[0].source
  assert.equal(source(), '1.1 점검 보고서 · B.pdf + 1.1 점검 보고서 · 1번째')
  ioCalls[0].open = false
  assert.doesNotMatch(source(), /B.pdf|점검 보고서/)
})
test('조합에 사용한 공개 필드만 연결하고 직접 입력 원문은 노출하지 않는다', () => {
  const name = { key: 'name', path: 'name', label: '설비명', type: 'string' }
  const text = { ...op, fields: [name] }
  const dest = { ...target, inputs: [{ name: 'memo', type: 'string', in: 'query' }] }
  const source = { ...ref, field: 'name' }
  const published = structuredClone(workflow)
  const [a, b] = published.stages[0].jobs
  a.connections[0].outputs = ['name']
  b.connections[0].inputs = [
    { name: 'memo', kind: 'join', join: [{ kind: 'constant' }, source], separator: ' · ' },
  ]
  const flows = (apis) =>
    indexGraph({ apis, workflows: [published], runs: [], services: [], versions: [] }).workflows[0].flows
  assert.equal(flows([text, dest])[0].origin.path, 'name')
  assert.equal(flows([dest]).length, 0)
  const steps = [
    { key: 'one', no: '1.1', calls: [{ op: text, l: { ...first, id: 'first' } }] },
    { key: 'two', no: '1.2', calls: [{ op: dest, l: { ...second, id: 'second' } }] },
  ]
  const ioCalls = [
    { jobKey: 'one', api: 'first', outputs: [name], inputs: [], open: true },
    {
      jobKey: 'two',
      api: 'second',
      outputs: [],
      inputs: [{ key: 'memo', raw99: { join: [{ constant: '내용' }, source] } }],
      open: true,
    },
  ]
  const read = () =>
    publishedData114({ p: { steps, byId: new Map(steps.map((s) => [s.key, s])) }, ioCalls }).get('two')
      .calls[0].params[0].source
  assert.equal(read(), '조합 · 직접 입력 + 1.1 설비명')
  ioCalls[0].open = false
  assert.doesNotMatch(read(), /내용|설비명/)
})

test('게시본은 같은 파일 이름이라도 수신 필드와 현재 시도, 회차로 구분한다', () => {
  const specs = [file, { ...file, path: '@file/1', label: '부록' }]
  const original = { ...op, file_outputs: specs }
  const link = { ...first, id: 'first', file_outputs: specs.map((f) => f.path) }
  const step = { key: 'one', no: '1.1', calls: [{ op: original, l: link }] }
  const run = { id: 'run1', jobs: { one: { current_attempt: 'attempt1' } } }
  const asset = (id, run_id = run.id) => ({ id, name: 'same.pdf', run_id })
  const files = {
    '@file/1': [asset('c')],
    '@file/0': [asset('a'), asset('b'), asset('wrong', 'run2')],
  }
  const call = {
    jobKey: 'one',
    api: 'first',
    inputs: [],
    outputs: [],
    open: true,
    actual: { files, attempt: 'attempt1' },
  }
  const unit = {
    p: { steps: [step], byId: new Map([[step.key, step]]) },
    ioCalls: [call],
    display: { run },
  }
  const results = (reader = false) =>
    publishedData114(unit, reader)
      .get('one')
      .calls[0].ports.map((field) => field.received.map((f) => f.id))
  assert.deepEqual(results(), [['a', 'b'], ['c']])
  assert.deepEqual(results(true), [[], []])
  run.jobs.one.current_attempt = 'attempt2'
  assert.deepEqual(results(), [[], []])
  delete run.jobs.one.current_attempt
  delete call.actual.attempt
  assert.deepEqual(results(), [[], []])
  call.open = false
  assert.deepEqual(results(), [])
})
