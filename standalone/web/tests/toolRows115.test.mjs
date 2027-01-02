import assert from 'node:assert/strict'
import test from 'node:test'
import { registryDraft115, inspectText } from '../src/features/tools/import109.js'
import { read108, initial109, prepare109 } from '../src/features/tools/request109.js'
import {
  requestRows114,
  responseRows114,
  source114,
  workflowRows114,
  changeIncludes115,
  changeRequest114,
  changeResponse114,
  registeredFields114,
  applyPresentation115,
} from '../src/features/tools/registry114.js'
import { preview109, requestJSON } from '../src/features/tools/views109.js'
import { request101 } from '../src/features/tools/http101.js'

const origin = 'https://inspection.example.test'
const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const sample = { name: 'private.xlsx', size: 201 }
const file = { type: 'string', contentEncoding: 'base64', contentMediaType: xlsx, title: '분석표' }
function read(type = 'multipart/form-data') {
  const request = {
    type: 'object',
    required: ['file', 'equipmentId', 'plantCode', 'inspectionDate'],
    properties: {
      file: {
        ...(type === 'application/json'
          ? file
          : { type: 'string', format: 'binary', contentMediaType: xlsx }),
        title: '점검표',
      },
      equipmentId: { title: '설비 ID', type: 'string', example: 'SAMPLE-9000' },
      plantCode: { title: '공장 코드', type: 'string', example: 'P01' },
      lineCode: { title: '생산 라인', type: 'string' },
      inspectionDate: { title: '점검일', type: 'string', example: '2026-12-30' },
      shift: { title: '근무조', type: 'string' },
    },
  }
  const output = {
    type: 'object',
    required: ['result'],
    properties: {
      issueCount: { type: 'integer', title: '이상 건수' },
      result: file,
      ...Object.fromEntries(Array.from({ length: 15 }, (_, i) => ['status' + i, { type: 'string' }])),
    },
  }
  const response = { content: { 'application/json': { schema: output } } }
  const post = {
    summary: '점검표 종합 분석',
    requestBody: { content: { [type]: { schema: request } } },
    responses: { 200: response },
  }
  return registryDraft115(
    inspectText(
      JSON.stringify({ openapi: '3.1.0', servers: [{ url: origin }], paths: { '/inspect': { post } } }),
    ).operations[0],
  )
}
const inputs = (d) => requestRows114(d, read108(d))
const outputs = (d) => responseRows114(d)
function update(d, key, patch, out = false) {
  const rows = out ? outputs(d) : inputs(d)
  const r = rows.find((r) => r.key === key)
  assert.ok(r, key)
  Object.assign(d, out ? changeResponse114(rows, r, patch) : changeRequest114(d, rows, r, patch))
}
const route = (d) => ({ ...read108(d), id: 'inspect', ready: true, read: true, kind: 'none' })
const trial = (d, files) => prepare109(d, null, route(d), null, files)
function save(d, result) {
  const op = { ...result.op, fields: registeredFields114(d, result), response_files: d.responseFiles }
  return applyPresentation115(op, d, read108(d), result)
}

for (const mime of ['multipart/form-data', 'application/json']) {
  test(mime + ' 요청 6개와 응답 17개 중 작업에 쓰는 항목만 골라 저장 후 편집한다', () => {
    const d = read(mime)
    assert.equal(inputs(d).length, 6)
    assert.equal(outputs(d).length, 17)
    assert.deepEqual(
      outputs(d)
        .filter((r) => r.include)
        .map((r) => r.label),
      ['분석표'],
    )
    assert.equal(inputs(d).find((r) => r.key === 'file').label, '점검표')
    assert.equal(inputs(d).find((r) => r.key === 'equipmentId').label, '설비 ID')
    update(d, 'equipmentId', { value: 'PRIVATE-123' })
    update(d, 'plantCode', { source: 'fixed' })
    assert.equal(inputs(d).find((r) => r.key === 'plantCode').value, '')
    update(d, 'plantCode', { value: 'P22' })
    update(d, 'issueCount', { include: true }, true)
    const plan = trial(d, [sample])
    update(d, 'file', { label: '설비 점검표' })
    update(d, 'equipmentId', { label: '설비 번호' })
    update(d, 'result', { label: '결과 파일' }, true)
    update(d, 'issueCount', { label: '불량 건수' }, true)
    const api = save(d, plan)
    assert.deepEqual(
      api.inputs.map((r) => r.label),
      ['설비 점검표', '설비 번호', '점검일'],
    )
    assert.deepEqual(
      api.fields.filter((r) => !r.workflow_hidden).map((r) => r.label),
      ['불량 건수'],
    )
    assert.equal(api.response_files[0].label, '결과 파일')
    assert.equal(api.response_files[0].media_type, xlsx)
    assert.equal(api.response_files[0].required, true)
    assert.equal(api.fields.length, 16)
    assert.deepEqual(api.omitted_inputs.map((r) => r.key).sort(), ['lineCode', 'plantCode', 'shift'])
    assert.doesNotMatch(JSON.stringify(api), /PRIVATE|SAMPLE|private.xlsx/)
    assert.ok(JSON.stringify(api.request_settings).includes('P22'))
    assert.ok(Object.values(plan.values).includes('PRIVATE-123'))
    const again = initial109(api)
    const restored = inputs(again)
    assert.equal(restored.length, 6)
    assert.equal(source114(restored.find((r) => r.key === 'shift')), 'omit')
    assert.equal(restored.find((r) => r.key === 'plantCode').value, 'P22')
    assert.equal(restored.find((r) => r.key === 'plantCode').label, '공장 코드')
    assert.equal(restored.find((r) => r.key === 'lineCode').label, '생산 라인')
    assert.deepEqual(
      workflowRows114(restored).map((r) => r.label),
      ['설비 점검표', '설비 번호', '점검일'],
    )
    assert.deepEqual(
      outputs(again)
        .filter((r) => r.include)
        .map((r) => r.label),
      ['불량 건수', '결과 파일'],
    )
    update(again, 'shift', { source: 'user' })
    update(again, 'shift', { value: 'day' })
    update(again, 'equipmentId', { value: 'E3' })
    update(again, 'inspectionDate', { value: '2026-12-31' })
    const next = trial(again, [sample])
    assert.ok(Object.values(next.values).includes('day'))
    const rows = outputs(again)
    Object.assign(
      again,
      changeIncludes115(
        rows,
        rows.filter((r) => r.file),
        false,
      ),
    )
    const changed = save(again, next)
    assert.equal(changed.response_files[0].workflow_hidden, true)
    assert.equal(changed.response_files[0].label, '결과 파일')
    assert.equal(changed.fields.filter((f) => !f.workflow_hidden).length, 1)
  })
}
test('쿼리 고정값과 생략 항목은 작업 입력과 분리하여 저장하며 재편집할 수 있다', () => {
  const parameters = [
    {
      in: 'query',
      name: 'line',
      required: false,
      schema: { type: 'string', title: '생산 라인', example: 'L01' },
    },
    { in: 'query', name: 'site', required: true, schema: { type: 'string', title: '공장' } },
  ]
  const d = registryDraft115(
    inspectText(
      JSON.stringify({
        openapi: '3.1.0',
        servers: [{ url: origin }],
        paths: { '/inspect': { get: { parameters, responses: { 200: { description: 'ok' } } } } },
      }),
    ).operations[0],
  )
  update(d, 'site', { value: 'PRIVATE' })
  update(d, 'site', { source: 'fixed' })
  update(d, 'site', { value: 'P01' })
  const plan = trial(d)
  assert.equal(plan.full, origin + '/inspect?site=P01')
  const api = save(d, plan)
  assert.equal(api.url, origin + '/inspect?site=P01')
  assert.deepEqual(api.inputs, [])
  assert.equal(JSON.parse(requestJSON(preview109(d, read108(d), route(d)))).url, api.url)
  const restored = initial109(api)
  assert.deepEqual(
    inputs(restored).map((r) => [r.label, source114(r)]),
    [
      ['공장', 'fixed'],
      ['생산 라인', 'omit'],
    ],
  )
  update(restored, 'line', { source: 'user' })
  update(restored, 'line', { value: 'L02' })
  const again = trial(restored)
  assert.equal(again.full, origin + '/inspect?site=P01&line=L02')
  assert.deepEqual(
    again.op.inputs.map((f) => f.label),
    ['생산 라인'],
  )
  assert.equal(request101(again.op, again.values).args.line, 'L02')
})

import { transfer115 } from '../src/features/tools/transport115.js'
import { switchBody109 } from '../src/features/tools/bodyDraft109.js'
function convert(d, format) {
  Object.assign(d, transfer115(d, switchBody109(d, format), inputs(d)))
}
test('파일 첨부와 JSON Base64 전환은 고정값·생략·표시 이름과 시험값을 구분한다', () => {
  const d = read()
  update(d, 'plantCode', { source: 'fixed' })
  update(d, 'plantCode', { value: 'P99' })
  update(d, 'equipmentId', { label: '대상 설비' })
  update(d, 'equipmentId', { value: 'A-03' })
  convert(d, 'json')
  assert.equal(d.bodyType, 'jsonfile')
  const { op, values } = trial(d, [sample])
  assert.equal(op.request_settings.json_files.length, 1)
  assert.deepEqual(op.request_settings.json_files[0].path, ['file'])
  assert.deepEqual(JSON.parse(op.request_settings.json), {
    file: null,
    equipmentId: null,
    plantCode: 'P99',
    inspectionDate: null,
  })
  assert.equal(values[op.inputs.find((f) => f.label === '대상 설비').name], 'A-03')
  update(d, 'equipmentId', { value: 'A-04' })
  convert(d, 'multi')
  const again = trial(d, [sample])
  assert.equal(d.bodyType, 'multipart')
  assert.equal(again.values[again.op.inputs.find((f) => f.label === '대상 설비').name], 'A-04')
  assert.equal(again.op.request_settings.form.find((f) => f.key === 'plantCode').value, 'P99')
  assert.equal(again.op.request_settings.form.length, 3)
  convert(d, 'binary')
  assert.equal(inputs(d).length, 1)
  assert.equal(trial(d, [sample]).headers['Content-Type'], xlsx)
  convert(d, 'multi')
  assert.equal(inputs(d).length, 6)
  assert.equal(inputs(d).find((f) => f.key === 'equipmentId').value, 'A-04')
})
test('JSON 파일을 multipart로 바꿔도 필드가 유지되며 배열 파일 자동 변환은 차단한다', () => {
  const d = read('application/json')
  convert(d, 'multi')
  assert.equal(inputs(d).length, 6)
  assert.ok(trial(d, [sample]).op.inputs.some((f) => f.in === 'file'))
  convert(d, 'json')
  update(d, 'file', { array: true })
  assert.throws(() => convert(d, 'multi'), /자동으로 변환/)
  assert.equal(d.bodyType, 'jsonfile')
})

import { receiveFiles113 } from '../src/features/tools/responseFiles113.js'
test('파일 자동 감지는 최초 기본값에만 적용하고 숨김으로 설정한 항목은 다시 노출하지 않는다', () => {
  const d = read()
  const probe = [{ declared: false, rule: { kind: 'base64', path: ['status1'], media_type: xlsx } }]
  const discover = () => receiveFiles113(d, probe).responseFiles.at(-1)
  assert.equal(discover().workflow_hidden, undefined)
  update(d, 'status1', { label: '파일 이름' }, true)
  assert.equal(discover().label, '파일 이름')
  assert.equal(discover().workflow_hidden, undefined)
  update(d, 'status1', { include: true }, true)
  update(d, 'status1', { include: false }, true)
  assert.equal(discover().workflow_hidden, true)
})

test('OpenAPI 파일 원본에 키가 없어도 JSON Base64와 원본 전송을 오갈 수 있다', () => {
  const schema = { type: 'string', format: 'binary', title: '원본 점검표' }
  const post = {
    requestBody: { content: { [xlsx]: { schema } } },
    responses: { 200: { description: 'ok' } },
  }
  const d = registryDraft115(
    inspectText(
      JSON.stringify({ openapi: '3.1.0', servers: [{ url: origin }], paths: { '/upload': { post } } }),
    ).operations[0],
  )
  assert.equal(d.bodyType, 'binary')
  assert.equal(inputs(d)[0].label, '원본 점검표')
  convert(d, 'json')
  assert.equal(d.bodyType, 'jsonfile')
  assert.deepEqual(trial(d, [sample]).op.request_settings.json_files, [{ path: ['file'] }])
  convert(d, 'binary')
  const again = trial(d, [sample])
  assert.equal(again.headers['Content-Type'], xlsx)
  assert.equal(again.op.inputs[0].label, '원본 점검표')
})
