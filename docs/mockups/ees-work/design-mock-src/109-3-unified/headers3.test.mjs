import test from 'node:test'
import assert from 'node:assert/strict'
import { checkHeader, nameProblem, needsToken, sensitive } from './headers3.mjs'

test('일반 헤더는 값의 출처와 길이를 검사한다', () => {
  assert.equal(checkHeader('X-Region', 'east', 'fixed'), '')
  assert.equal(checkHeader('X-Client.Id_2', '', 'user'), '')
  assert.equal(checkHeader('Accept', 'application/json'), '')
  assert.equal(checkHeader('X-Test', 'a'.repeat(2048)), '')
  for (const v of ['', '   ', 'line\nnext', 'a\rb', '값', 'a'.repeat(2049)])
    assert.ok(checkHeader('X-Test', v))
})

test('인증 헤더는 token 참조만 허용하고 오류에 값을 노출하지 않는다', () => {
  for (const k of [
    'X-Pygw-Secret-Dbgw',
    'apiKey',
    'API_KEY',
    'Authorization',
    'Private-Token',
    'X-PAT',
    'X-Access-Token',
  ]) {
    assert.ok(needsToken(k))
    assert.equal(nameProblem(k), '')
    assert.equal(checkHeader(k, '내 포털 인증', 'token'), '')
    for (const kind of ['fixed', 'user']) {
      const issue = checkHeader(k, 'example-redacted', kind)
      assert.match(issue, /등록한 토큰/)
      assert.doesNotMatch(issue, /example-redacted/)
    }
  }
  assert.equal(needsToken('X-Request-Id'), false)
  assert.match(checkHeader('X-Auth', '', 'token'), /등록한 토큰/)
  assert.ok(checkHeader('Accept', 'my-token', 'token'))
})

test('전송 제어와 이름 검사는 토큰 검사와 독립적이다', () => {
  assert.match(nameProblem('CONTENT_TYPE'), /자동/)
  assert.match(nameProblem('Content-Length'), /자동/)
  for (const name of [
    'Host',
    'X_Forwarded_Host',
    'Cookie',
    'Proxy-Authorization',
    'TE',
    'x-user-proof',
    'a b',
    '-x',
    'a\n',
    'a'.repeat(101),
    '',
  ]) {
    assert.ok(nameProblem(name))
    assert.ok(checkHeader(name, 'my-ref', 'token'))
  }
  assert.equal(nameProblem('a'.repeat(100)), '')
})

test('일반 값에 섞인 인증 패턴과 이중 인코딩을 감지한다', () => {
  for (const v of [
    'Basic example',
    'Bearer%2520example',
    'ghp_example',
    'token=abc',
    '{"apiKey":"example"}',
    'X-Pygw-Secret-Dbgw: sample',
    'eyJabc.abc.abc',
  ]) {
    assert.ok(sensitive(v))
    assert.match(checkHeader('X-Data', v, 'user'), /등록한 토큰/)
  }
  for (const v of ['ko-KR', '청구 조회', 'application/json', '100%', 'token-choice-2'])
    assert.equal(sensitive(v), false)
})
