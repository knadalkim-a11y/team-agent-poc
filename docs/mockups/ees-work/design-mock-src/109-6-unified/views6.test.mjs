import assert from 'node:assert/strict'
import test from 'node:test'
import { compile, draft, field, echo, updateJSON } from './dual6.mjs'
import { requestJSON, requestHTTP } from './views6.mjs'

test('request JSON is a readable representation, not a change to the multipart encoding', () => {
  const d = draft(true)
  d.multi[1].value = '{"v":2}'
  const r = compile(d)
  const json = JSON.parse(requestJSON(r))
  assert.deepEqual(json.headers, JSON.parse(echo(r)).headers)
  assert.deepEqual(json.body, {
    file: { filename: 'sample.pdf' },
    params: '{"v":2}',
    timeoutSeconds: '60',
  })
  assert.equal(json.url, d.url)
  const http = requestHTTP(r)
  assert.ok(
    http.startsWith(
      'POST /upload HTTP/1.1\r\nHost: api.example.test\r\nAuthorization: Bearer ••••••••\r\nX-Pygw-Secret-Dbgw: ••••••••\r\n',
    ),
  )
  assert.ok(http.includes('Content-Type: multipart/form-data; boundary=EES-Preview'))
  assert.ok(http.includes('name="params"\r\n\r\n{"v":2}'))
  assert.ok(http.endsWith('--EES-Preview--\r\n'))
})
test('JSON part values, repeated filenames, and quotes are handled without exposing file data', () => {
  const d = draft(true)
  d.multi[1].type = 'part'
  d.multi[1].value = '{"x":9007199254740993123,"y":false}'
  d.multi.push(field('file', 'file', 'a"b.txt'))
  const r = compile(d)
  assert.ok(requestJSON(r).includes('9007199254740993123'))
  assert.deepEqual(JSON.parse(requestJSON(r)).body.file, [
    { filename: 'sample.pdf' },
    { filename: 'a"b.txt' },
  ])
  assert.ok(requestHTTP(r).includes('filename="a%22b.txt"'))
  assert.ok(requestHTTP(r).includes('name="params"\r\nContent-Type: application/json'))
})
test('JSON body keeps whitespace and numeric tokens in the HTTP view after binding', () => {
  const d = draft(true)
  d.format = 'json'
  d.json[0] = updateJSON(d.json[0], '{"n": 1234567890123456789, "user": "old", "v": [1e3,false]}')
  const user = d.json[0].rows[1]
  user.source = 'user'
  const r = compile(d, { [d.json[0].id + '-' + user.id]: 'new' })
  assert.ok(requestJSON(r).includes('1234567890123456789'))
  assert.ok(requestJSON(r).includes('1e3'))
  assert.equal(
    requestHTTP(r).split('\r\n\r\n')[1],
    '{"n": 1234567890123456789, "user": "new", "v": [1e3,false]}',
  )
})
test('invalid or incomplete content never leaks from a draft into a view', () => {
  const d = draft(true)
  d.multi[1].value = '{"accessToken":"must-not-appear"}'
  const r = compile(d)
  assert.ok(r.errors[d.multi[1].id])
  assert.ok(!requestJSON(r).includes('must-not-appear'))
  assert.ok(!requestHTTP(r).includes('must-not-appear'))
  d.url = ''
  assert.equal(requestHTTP(compile(d)), '')
})
test('GET omits body, URL forms keep the encoded request content', () => {
  const d = draft(true)
  d.url += '?hello=1'
  d.method = 'GET'
  assert.ok(!('body' in JSON.parse(requestJSON(compile(d)))))
  assert.ok(requestHTTP(compile(d)).startsWith('GET /upload?hello=1 HTTP/1.1'))
  d.method = 'POST'
  d.format = 'url'
  d.urlform = [field('text', 'x', 'a & b')]
  assert.ok(requestHTTP(compile(d)).endsWith('x=a+%26+b'))
})
