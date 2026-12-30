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
