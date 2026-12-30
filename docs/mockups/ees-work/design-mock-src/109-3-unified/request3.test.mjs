import assert from 'node:assert/strict'
import test from 'node:test'
import { echo, compile, draft, field, inputList, newHeader, updateJSON } from './request.mjs'

function valid(d, inputs) {
  const result = compile(d, inputs)
  assert.deepEqual(result.errors, {})
  return result
}

test('포털 토큰과 Bearer 토큰은 가리고, 일반 헤더에는 실행 입력을 적용한다', () => {
  const d = draft(true)
  const extra = newHeader('X-Trace', 'user', 'trial')
  d.headers.push(newHeader('Authorization', 'token', 'bearer'), extra)
  assert.deepEqual(
    inputList(d).map((f) => f.id),
    [extra.id, d.multi[0].id],
  )
  const result = valid(d, { [extra.id]: 'run-7', [d.multi[0].id]: 'upload.pdf' })
  assert.deepEqual(
    result.headers.filter((h) => h.hidden).map((h) => h.name),
    ['X-Pygw-Secret-Dbgw', 'Authorization'],
  )
  assert.match(result.original, /X-Pygw-Secret-Dbgw: •+/)
  assert.match(result.original, /Authorization: Bearer •+/)
  assert.match(result.original, /X-Trace: run-7/)
  assert.doesNotMatch(result.original, /portal|bearer|trial/)
})

test('인증값 직접 입력, 중복 헤더, 주소와 본문의 인증 정보는 미리보기에서 제외한다', () => {
  const d = draft(true)
  d.url += '?api_key=url-private'
  const dup = newHeader('x_pygw_secret_dbgw', 'token', 'api')
  const unsafe = newHeader('Authorization', 'fixed', 'Bearer header-private')
  d.headers.push(dup, unsafe)
  d.multi[1] = updateJSON(d.multi[1], '{"token":"body-private"}')
  const result = compile(d)
  for (const key of ['url', dup.id, unsafe.id, d.multi[1].id]) assert.ok(result.errors[key])
  assert.doesNotMatch(result.original, /private/)
  assert.equal(result.headers.filter((h) => h.hidden).length, 1)
})

test('multipart는 JSON 문자열과 JSON 파트를 구분하고 사용자 입력과 이전 결과를 전송값에만 반영한다', () => {
  const d = draft(true)
  const raw = '{"q":"시험","rows":[{"n":99}],"id":9007199254740993123}'
  const params = updateJSON(d.multi[1], raw)
  params.rows[0].source = 'user'
  Object.assign(params.rows[1], { source: 'prior', link: 'count' })
  d.multi[1] = params
  d.multi.push(field('part', 'metadata', '{"q":false}'))
  const inputs = inputList(d)
  assert.deepEqual(
    inputs.map((f) => f.name),
    ['file', 'q'],
  )
  assert.equal(valid(d).parts[1].value, raw.replace('99}', '3}'))
  const result = valid(d, { [inputs[0].id]: '실행.pdf', [inputs[1].id]: '검사 "1"' })
  assert.deepEqual(result.parts, [
    { name: 'file', type: 'file', value: '실행.pdf' },
    {
      name: 'params',
      type: 'json',
      value: '{"q":"검사 \\"1\\"","rows":[{"n":3}],"id":9007199254740993123}',
    },
    { name: 'timeoutSeconds', type: 'text', value: '60' },
    { name: 'metadata', type: 'part', value: '{"q":false}' },
  ])
  assert.equal(params.value, raw)
  assert.ok(compile(d, { [inputs[1].id]: '확인' }).errors[inputs[0].id])
})

test('형식을 전환하면 선택한 바디와 자동 Content-Type만 사용하고 기존 설정은 유지한다', () => {
  const d = draft(true)
  d.json[0] = updateJSON(d.json[0], '{"active":true}')
  d.text[0].value = 'hello'
  d.urlform = [field('text', 'q', '가 +&')]
  d.binary[0].value = 'data.bin'
  const initial = valid(d)
  for (const [format, mime, content] of [
    ['json', 'application/json', '{"active":true}'],
    ['text', 'text/plain', 'hello'],
    ['url', 'application/x-www-form-urlencoded', 'q=%EA%B0%80+%2B%26'],
    ['binary', 'application/octet-stream', '[data.bin]'],
  ]) {
    d.format = format
    const result = valid(d)
    assert.deepEqual(
      result.headers.filter((h) => h.auto).map((h) => h.value),
      [mime],
    )
    assert.equal(result.content, content)
    assert.equal(result.parts.length, 1)
    assert.equal(inputList(d).length, format === 'binary' ? 1 : 0)
  }
  d.format = 'multi'
  assert.deepEqual(valid(d), initial)
})

test('GET은 잘못된 바디도 무시하고 헤더만 유지한다. POST로 되돌리면 바디를 다시 검증한다', () => {
  const d = draft(true)
  d.multi[1] = updateJSON(d.multi[1], '{')
  d.method = 'GET'
  assert.deepEqual(inputList(d), [])
  const result = valid(d)
  assert.equal(result.method, 'GET')
  assert.equal(result.format, 'none')
  assert.equal(result.content, '')
  assert.deepEqual(result.parts, [])
  assert.deepEqual(
    result.headers.map((h) => h.name),
    ['X-Pygw-Secret-Dbgw'],
  )
  d.method = 'POST'
  assert.ok(compile(d).errors[d.multi[1].id])
})

test('직접 입력한 Content-Type 행은 바디에 연동하며 두 번 전송하지 않는다', () => {
  const d = draft(true)
  d.headers.push(newHeader('content-type'))
  assert.equal(valid(d).headers.filter((h) => h.name === 'Content-Type').length, 1)
  d.format = 'text'
  d.text[0].value = 'ok'
  assert.equal(valid(d).headers.find((h) => h.name === 'Content-Type').value, 'text/plain')
  d.headers.push(newHeader('Content-Type'))
  assert.match(compile(d).errors[d.headers.at(-1).id], /한 번/)
})
test('모의 응답에서 JSON 문자열과 긴 정수, 같은 이름의 여러 파일을 유지한다', () => {
  const d = draft(true)
  d.multi.push(field('file', 'file', 'second.pdf'))
  const out = JSON.parse(echo(valid(d)))
  assert.deepEqual(out.files.file, ['sample.pdf', 'second.pdf'])
  assert.equal(out.form.params, '{}')
  d.format = 'json'
  d.json[0].value = '{"n":9223372036854775807}'
  assert.match(echo(valid(d)), /9223372036854775807/)
})
