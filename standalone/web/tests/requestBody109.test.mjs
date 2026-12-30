import assert from 'node:assert/strict'
import test from 'node:test'
import { execute109, initial109, prepare109, read108, wire109 } from '../src/features/tools/request109.js'
import { request101 } from '../src/features/tools/http101.js'
import { attachFirst, updateConnections } from '../src/domain/graph/editConnections.js'

const draft = { ...initial109(null, 'POST'), raw: 'https://assets.example.test/analyze' }
const route = { ...read108(draft), id: 'sample-api', kind: 'none', ready: true, read: true }
const plan = (patch, files) => prepare109({ ...draft, ...patch }, null, route, null, files)
const samples = [new File(['one'], 'source.bin'), new File(['two'], 'report.pdf')]

test('Multipart preserves part order, repeated fields and JSON bindings without persisting trial values', async () => {
  const direct = {
    ...draft,
    bodyType: 'multipart',
    fileKey: 'files[]',
    moreFiles: [{ name: 'files[]', content_type: 'application/pdf' }],
    body: '{"zone":"North","count":1}',
    bodyKeys: ['zone'],
    jsonKey: 'options',
    form: [
      { key: 'codes', value: '고정' },
      { key: 'codes', value: 'trial-value', variable: true },
    ],
  }
  const calls = []
  const bridge = {
    call: async (path, command) => {
      calls.push({ path, command })
      return { result: { status: 'succeeded', http_status: 200, observed: { count: 2 } } }
    },
  }
  const result = await execute109(direct, null, route, null, bridge, { apis: [] }, samples)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, 'file-probe')
  assert.deepEqual(calls[0].command.files, [
    { name: 'source.bin', content: 'b25l' },
    { name: 'report.pdf', content: 'dHdv' },
  ])
  const api = result.op
  assert.deepEqual(api.request_settings.file_parts, [
    { name: 'files[]', content_type: 'application/octet-stream' },
    { name: 'files[]', content_type: 'application/pdf' },
  ])
  assert.deepEqual(api.request_settings.form, [
    { key: 'codes', value: '고정' },
    { key: 'codes', input: 'form109_2' },
  ])
  assert.deepEqual(result.values, { zone: 'North', form109_2: 'trial-value' })
  assert.doesNotMatch(JSON.stringify(api), /North|trial-value|source.bin|report.pdf|dHdv|b25l/)
  assert.match(wire109(result), /files\[\] · report.pdf · 3 B · application\/pdf/)
  assert.match(wire109(result), /codes = 고정\ncodes = trial-value/)
  const edit = initial109(api)
  assert.equal(edit.bodyType, 'multipart')
  assert.equal(edit.fileKey, 'files[]')
  assert.deepEqual(edit.moreFiles, direct.moreFiles)
  assert.deepEqual(JSON.parse(edit.body), { zone: '', count: 1 })
  assert.equal(edit.form[1].value, '')
  assert.equal(edit.form[1].variable, true)
  const preview = request101(api, result.values)
  assert.deepEqual(preview.body, { zone: 'North', count: 1 })
  assert.deepEqual(preview.form, [
    { key: 'codes', value: '고정' },
    { key: 'codes', value: 'trial-value' },
  ])
  const node = { id: 'review', inputs: [] }
  attachFirst(node, { ...api, id: 'analyze', version: 1 })
  assert.equal(node.inputs.find((p) => p.type === 'files').max_files, 2)
})

test('Resaving a file connection preserves its workflow limit unless the tool specifies a count', () => {
  const op = { ...plan({ bodyType: 'multipart' }, samples.slice(0, 1)).op, id: 'upload', version: 1 }
  assert.equal(op.request_settings.file_parts, undefined)
  const node = { id: 'review', inputs: [] }
  attachFirst(node, op)
  assert.equal(node.inputs[0].max_files, 1)
  const resave = (settings) => {
    const api = { ...op, request_settings: { ...op.request_settings, ...settings } }
    updateConnections(node, { api_connections: node.api_connections }, [api])
    return node.inputs[0].max_files
  }
  for (const limit of [2, 3]) {
    node.inputs[0].max_files = limit
    assert.equal(resave({ timeout: 30 }), limit)
  }
  const part = { name: 'file', content_type: 'application/octet-stream' }
  assert.equal(resave({ file_parts: [part, part] }), 2)
  assert.equal(resave({ file_parts: [part] }), 1)
  node.inputs[0].max_files = 3
  assert.equal(resave({ body_type: 'binary' }), 1)
})

test('Form-only multipart, URL-encoded and raw text keep the selected body independent of hidden fields', () => {
  const form = [
    { key: 'tag', value: '한 글' },
    { key: 'tag', value: 'x&y!*' },
    { key: 'empty', value: '' },
  ]
  const url = plan({ bodyType: 'urlencoded', body: '{', form })
  assert.equal(url.headers['Content-Type'], 'application/x-www-form-urlencoded')
  assert.match(wire109(url), /tag=%ED%95%9C\+%EA%B8%80&tag=x%26y%21%2A&empty=$/)
  assert.deepEqual(initial109(url.op).form, form)
  const multi = plan({ bodyType: 'fields', form })
  assert.equal(multi.op.request_settings.body_type, 'multipart')
  assert.equal(initial109(multi.op).bodyType, 'fields')
  assert.equal(multi.op.read_only_post, true)
  assert.match(wire109(multi), /tag = 한 글/)
  const text = plan({
    bodyType: 'text',
    text: ' <item>값</item>\n',
    textType: 'application/xml',
    body: '{',
    form,
  })
  assert.equal(text.headers['Content-Type'], 'application/xml')
  assert.equal(text.op.request_settings.form, undefined)
  assert.equal(initial109(text.op).text, ' <item>값</item>\n')
  assert.match(wire109(text), / <item>값<\/item>\n$/)
  assert.equal(request101(text.op).body, ' <item>값</item>\n')
})

test('Binary POST uses one file directly without multipart, JSON or pending form entries', () => {
  const binary = plan(
    {
      bodyType: 'binary',
      fileType: 'image/png',
      fileKey: 'input',
      body: '{',
      form: [{ key: 'tag', value: 'unused' }],
    },
    [samples[0]],
  )
  assert.deepEqual(binary.op.request_settings, {
    timeout: 75,
    body_type: 'binary',
    file_parts: [{ name: 'file', content_type: 'image/png' }],
  })
  assert.match(wire109(binary), /Content-Type: image\/png/)
  assert.doesNotMatch(wire109(binary), /multipart|input|unused/)
  assert.equal(initial109(binary.op).bodyType, 'binary')
  assert.equal(initial109(binary.op).fileType, 'image/png')
  assert.throws(() => plan({ bodyType: 'binary' }, samples), /바이너리/)
  assert.throws(() => plan({ bodyType: 'binary' }), /첨부/)
})

test('Invalid field names, conflicting parts, secrets and unsafe content types fail before transmission', () => {
  for (const patch of [
    { fileKey: 'file\r\nX-Header: 1' },
    { fileType: 'application/json; charset=utf-8' },
    { fileType: 'multipart/mixed' },
    { form: [{ key: 'file', value: 'same' }] },
    { body: '{}', form: [{ key: 'payload', value: 'same' }] },
    { form: [{ key: 'ACCESS-TOKEN', value: 'sample' }] },
    { form: [{ key: 'data', value: 'Bearer example' }] },
    { form: [{ key: 'data', value: '', variable: true }] },
  ])
    assert.throws(() => plan(patch, samples))
  assert.throws(() => plan({ bodyType: 'urlencoded' }), /폼/)
  assert.throws(() => plan({ bodyType: 'text', text: '<password>sample' }), /인증/)
  assert.throws(() => plan({ bodyType: 'text', textType: 'application/octet-stream' }), /문자 본문/)
  assert.throws(() => plan({ bodyType: 'text', text: 'x'.repeat(64001) }), /길이/)
  assert.throws(() => plan({ bodyType: 'multipart' }, Array(4).fill(samples[0])), /3개/)
})
