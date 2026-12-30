import test from 'node:test'
import assert from 'node:assert/strict'
import {
  draft,
  fromSpec,
  compile,
  echo,
  inputList,
  updateJSON,
  addItem,
  removeItem,
  setFormat,
  newHeader,
  renameHeader,
  changeSource,
  enterHeaderValue,
  authHeader,
} from './compose5.mjs'
import { inspectText, applySpec } from '../109-4-unified/import4.mjs'
const fresh = () => ({ ...draft(false), url: 'https://example.test/upload' })
const add = (d, type) => Object.assign(d, addItem(d, type))
const del = (d, f) => Object.assign(d, removeItem(d, f.id))
const select = (d, type) => Object.assign(d, setFormat(d, type))
test('empty drafts allow no body, including after deleting the last item', () => {
  const d = fresh()
  assert.deepEqual(compile(d).errors, {})
  assert.deepEqual(compile(d).headers, [])
  add(d, 'file')
  assert.equal(d.multi.length, 1)
  assert.equal(d.multi[0].name, 'file')
  del(d, d.multi[0])
  assert.equal(d.format, 'none')
  assert.deepEqual(compile(d).errors, {})
})
test('JSON first preserves bindings, requires the name and distinguishes JSON text from JSON parts', () => {
  const d = fresh()
  add(d, 'json')
  const f = updateJSON(d.json[0], '{"q":"test","n":1,"b":false}')
  f.rows[0].source = 'user'
  f.rows[1].source = 'prior'
  d.json[0] = f
  add(d, 'file')
  assert.equal(d.format, 'multi')
  assert.ok(compile(d).errors[f.id])
  const [json, file] = d.multi
  assert.equal(json.id, f.id)
  json.name = 'params'
  file.value = 'x.pdf'
  const who = inputList(d)[0]
  const live = { [who.id]: 'runtime', [file.id]: 'y.pdf' }
  const r = compile(d, live)
  assert.deepEqual(r.errors, {})
  assert.equal(r.headers.find((h) => h.name === 'Content-Type').value, 'multipart/form-data')
  const expected = { q: 'runtime', n: 3, b: false }
  assert.deepEqual(JSON.parse(JSON.parse(echo(r)).form.params), expected)
  json.type = 'part'
  assert.deepEqual(JSON.parse(echo(compile(d, live))).form.params, expected)
  del(d, file)
  assert.equal(d.format, 'multi')
  assert.equal(d.multi[0].name, 'params')
})
test('form fields and trial names survive file addition, GET and manual switches', () => {
  const d = fresh()
  add(d, 'text')
  const t = d.urlform[0]
  t.name = 'timeoutSeconds'
  t.value = '60'
  assert.equal(compile(d).content, 'timeoutSeconds=60')
  add(d, 'file')
  d.multi[1].value = 'trial.pdf'
  assert.equal(compile(d).parts[0].value, '60')
  d.method = 'GET'
  assert.equal(compile(d).headers.length, 0)
  d.method = 'POST'
  select(d, 'none')
  assert.equal(compile(d).content, '')
  select(d, 'multi')
  assert.equal(d.mode, 'manual')
  assert.equal(compile(d).parts[1].value, 'trial.pdf')
})
test('a single file can be switched explicitly to a raw binary upload', () => {
  const d = fresh()
  add(d, 'file')
  d.multi[0].value = 'original.bin'
  select(d, 'binary')
  assert.equal(compile(d).headers[0].value, 'application/octet-stream')
  assert.equal(compile(d).content, '[original.bin]')
})
test('changing the header input mode clears its test value and excludes fixed headers from the run', () => {
  const d = fresh()
  const fixed = newHeader('Accept-Language', 'fixed', 'ko-KR')
  d.headers = [fixed]
  assert.equal(inputList(d).length, 0)
  const user = changeSource(fixed, 'user')
  assert.equal(user.value, '')
  user.value = 'en-US'
  d.headers = [user]
  assert.equal(inputList(d)[0].name, fixed.name)
  assert.ok(compile(d, {}).errors[user.id])
  assert.equal(compile(d, { [user.id]: 'de-DE' }).headers[0].value, 'de-DE')
  assert.equal(changeSource(user, 'fixed').value, '')
})
test('auth row resets when renamed and recognized header names cannot be used as ordinary input', () => {
  const d = fresh()
  const portal = renameHeader(d, newHeader('X-Test', 'fixed', 'discard'), 'X-Pygw-Secret-Dbgw')
  assert.equal(portal.value, '')
  assert.equal(portal.source, 'token')
  portal.value = 'portal'
  const auth = renameHeader(d, authHeader(), 'X-Extra')
  auth.value = 'bearer'
  d.headers = [auth, portal]
  assert.deepEqual(
    compile(d).headers.map((h) => h.value),
    ['Bearer ••••••••', '••••••••'],
  )
  assert.equal(renameHeader(d, auth, 'X-Other').value, '')
  assert.equal(enterHeaderValue(newHeader('X-Unknown'), 'Bearer example-test-value').value, '')
  assert.equal(renameHeader(d, portal, 'X-Other').source, 'fixed')
})
test('OpenAPI security schemes with arbitrary names never display literals in outputs or runner', () => {
  const data = {
    openapi: '3.1.0',
    servers: [{ url: 'https://example.test' }],
    components: { securitySchemes: { access: { type: 'apiKey', in: 'header', name: 'X-Demo-Custom' } } },
    paths: {
      '/x': {
        post: {
          security: [{ access: [] }],
          requestBody: { content: { 'application/json': { example: { q: 1 } } } },
        },
      },
    },
  }
  const d = fromSpec(applySpec(inspectText(JSON.stringify(data)).operations[0]))
  assert.equal(d.mode, 'spec')
  assert.equal(d.headers[0].auth, true)
  d.headers = [newHeader('X-Demo-Custom', 'user', 'mock-private')]
  assert.equal(inputList(d).length, 0)
  assert.ok(!compile(d).original.includes('mock-private'))
  assert.equal(renameHeader(d, newHeader(), 'X-Demo-Custom').source, 'token')
  add(d, 'file')
  assert.equal(d.multi.length, 2)
  assert.equal(d.mode, 'manual')
  select(d, 'json')
  assert.equal(d.mode, 'spec')
  assert.deepEqual(JSON.parse(d.json[0].value), { q: 1 })
})
test('Content-Type follows the actual request exactly once', () => {
  const d = fresh()
  d.headers = [renameHeader(d, newHeader('Old', 'fixed', 'example'), 'Content-Type')]
  add(d, 'json')
  assert.deepEqual(
    compile(d).headers.map((h) => h.value),
    ['application/json'],
  )
  add(d, 'file')
  assert.deepEqual(
    compile(d).headers.map((h) => h.value),
    ['multipart/form-data'],
  )
})

test('an optional file is offered at run time independently of the trial file', () => {
  const d = draft(true)
  const file = d.multi[0]
  file.optional = true
  file.value = ''
  const h = { ...newHeader('X-Optional', 'user', 'trial'), optional: true }
  d.headers.push(h)
  assert.ok(inputList(d).some((f) => f.id === file.id))
  const result = compile(d, { [file.id]: 'run.csv' })
  assert.deepEqual(result.errors, {})
  assert.equal(JSON.parse(echo(result)).files.file, 'run.csv')
  assert.ok(!result.original.includes('trial'))
  file.value = 'trial.csv'
  assert.deepEqual(compile(d, {}).errors, {})
  assert.ok(!compile(d, {}).original.includes('trial.csv'))
})
