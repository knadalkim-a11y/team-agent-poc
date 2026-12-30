import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draft, compile, addExamples, field, inputList, updateJSON } from './request4.mjs'
const fresh = () => ({ ...draft(false), url: 'https://api.example.test/upload' })

test('new requests start without an implicit type; GET and explicit empty bodies have no Content-Type', () => {
  const d = fresh()
  assert.equal(compile(d).headers.length, 0)
  assert.ok(compile(d).errors.body)
  assert.deepEqual(compile({ ...d, method: 'GET' }).errors, {})
  assert.deepEqual(compile({ ...d, format: 'none' }).errors, {})
})
test('upload and raw file modes stay independent from JSON and from each other', () => {
  const d = fresh()
  d.json[0].value = '{"a":1}'
  d.format = 'multi'
  assert.equal(d.multi[0].name, 'file')
  assert.equal(compile(d).parts.length, 0)
  d.multi[0].value = 'trial.pdf'
  const request = compile(d)
  assert.equal(request.headers[0].value, 'multipart/form-data')
  assert.equal(request.parts.length, 1)
  assert.equal(request.parts[0].value, 'trial.pdf')
  assert.equal(compile({ ...d, format: 'json' }).content, '{"a":1}')
  const other = compile({ ...d, format: 'binary' })
  assert.equal(other.headers[0].value, 'application/octet-stream')
  assert.equal(other.parts.length, 0)
  assert.equal(compile(d).parts[0].value, 'trial.pdf')
})
test('adding example fields keeps selected files, custom entries and any matching names intact', () => {
  const rows = [
    field('file', 'inputFile', 'sample.pdf'),
    field('text', 'other', '03'),
    field('json', 'params', '{"n":2}'),
  ]
  const next = addExamples(rows)
  assert.deepEqual(next.slice(0, 3), rows)
  assert.equal(next.length, 4)
  assert.deepEqual(addExamples(next), next)
})
test('runtime files and mapped JSON values replace the trial values only at execution', () => {
  const d = fresh()
  d.format = 'multi'
  d.multi[0].value = 'sample.pdf'
  d.multi = addExamples(d.multi)
  d.multi[1] = updateJSON(d.multi[1], '{"id":0,"flag":false}')
  d.multi[1].rows[0].source = 'user'
  const [file, id] = inputList(d)
  const r = compile(d, { [file.id]: 'actual.pdf', [id.id]: '12' })
  assert.deepEqual(r.errors, {})
  assert.equal(r.parts[0].value, 'actual.pdf')
  assert.equal(r.parts[1].value, '{"id":12,"flag":false}')
  assert.equal(r.parts[2].value, '60')
  assert.equal(compile(d).parts[0].value, 'sample.pdf')
})
