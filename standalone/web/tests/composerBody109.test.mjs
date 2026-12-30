import assert from 'node:assert/strict'
import test from 'node:test'
import { initial109, prepare109, wire109 } from '../src/features/tools/request109.js'
import {
  addBodyItem109,
  attachFiles109,
  bodyPatch109,
  bodyPreview109,
  format109,
  importBody109,
  removeBodyItem109,
  switchBody109,
} from '../src/features/tools/requestBody109.js'
import { editJson109, indentParams, readJson109 } from '../src/features/tools/jsonBody109.js'
import { request101 } from '../src/features/tools/http101.js'
import { freshLink, trialPlan } from '../src/domain/graph/connectionPlan.js'
import { attachFirst } from '../src/domain/graph/editConnections.js'

const draft = () => ({ ...initial109(null, 'POST'), raw: 'https://example.test/request' })
const route = {
  id: 'svc-dummy',
  kind: 'none',
  ready: true,
  read: true,
  origin: 'https://example.test',
  path: '/request',
  method: 'POST',
}
const plan = (d, files) => prepare109(d, null, route, null, files)
const file = new File(['do not save'], 'trial.pdf')
function add(d, type) {
  Object.assign(d, addBodyItem109(d, type))
}
function change(d, i, patch) {
  const rows = d.bodyItems.map((f, j) => (j === i ? { ...f, ...patch } : f))
  Object.assign(d, bodyPatch109(rows, format109(d.bodyType), d.bodyMode))
}
function switchTo(d, format) {
  Object.assign(d, switchBody109(d, format))
}

test('Adding a file to JSON keeps array links. The trial and all actual file data stay out of the tool.', () => {
  const d = draft()
  assert.equal(d.bodyType, 'none')
  add(d, 'json')
  const raw = '{"a":[0,"시 험",true],"fixed":90071992547409939873,"x":null}'
  const rows = readJson109(raw)
  change(d, 0, {
    value: raw,
    links: [
      { ...rows[0], source: 'prior' },
      { ...rows[1], source: 'user', alias: '대상' },
    ],
  })
  assert.equal(d.bodyType, 'json')
  const before = plan(d)
  assert.match(before.op.request_settings.json, /"a":\[null,null,true\]/)
  assert.deepEqual(before.values, { form109_1: 0, form109_2: '시 험' })
  assert.ok(before.op.inputs[0].prior)
  assert.equal(before.op.inputs[1].label, '대상')
  assert.ok(wire109(before).includes(raw))
  add(d, 'file')
  change(d, 0, { key: 'params' })
  add(d, 'text')
  change(d, 2, { key: 'timeoutSeconds', value: '60' })
  add(d, 'json')
  change(d, 3, { key: 'options', type: 'part', value: '{"send":false}' })
  assert.equal(d.bodyType, 'multipart')
  const result = plan(d, [file])
  assert.equal(result.op.request_settings.form.length, 3)
  assert.deepEqual(result.op.request_settings.form[2], {
    key: 'options',
    part: true,
    json: '{"send":false}',
  })
  assert.doesNotMatch(JSON.stringify(result.op), /시 험|trial.pdf|do not save/)
  const values = Object.fromEntries(
    result.op.inputs.filter((p) => p.in === 'body').map((p) => [p.name, p.prior ? 12 : '새 값']),
  )
  assert.equal(request101(result.op, values).form[0].value, raw.replace('0,"시 험"', '12,"새 값"'))
  assert.ok(wire109(result).includes(raw))
  const reopened = initial109(result.op)
  const params = reopened.bodyItems.find((f) => f.key === 'params')
  assert.equal(params.links[0].source, 'prior')
  assert.equal(params.links[1].alias, '대상')
  assert.throws(() => plan(reopened, [file]), /시험/)
  change(reopened, 1, editJson109(params, raw))
  assert.deepEqual(plan(reopened, [file]).op.request_settings.form, result.op.request_settings.form)
  assert.deepEqual(
    bodyPreview109(d, [file]).parts.map((p) => p.type),
    ['json', 'file', 'text', 'part'],
  )
})

test('A previous-result slot waits for an explicit workflow link and never becomes a trial fallback', () => {
  const d = draft()
  add(d, 'json')
  change(d, 0, { value: '{"code":"x"}', links: [{ path: ['code'], source: 'prior' }] })
  const result = plan(d)
  const op = { ...result.op, id: 'op', version: 1 }
  const link = freshLink(op, [])
  assert.deepEqual(link.inputs, {})
  assert.throws(() => trialPlan(op, link, {}, () => null), /설정/)
  const task = { id: 'task', inputs: [] }
  attachFirst(task, op, Object.keys(result.values))
  assert.deepEqual(task.inputs, [])
  assert.deepEqual(task.api_connections[0].inputs, {})
})

test('Manual modes are isolated and removing the last field returns an automatic draft to no body', () => {
  const d = draft()
  add(d, 'text')
  change(d, 0, { key: 'query', value: 'a + 나' })
  assert.equal(d.bodyType, 'urlencoded')
  assert.equal(bodyPreview109(d).content, 'query=a+%2B+%EB%82%98')
  add(d, 'file')
  assert.equal(d.bodyType, 'multipart')
  Object.assign(d, removeBodyItem109(d, d.bodyItems[1].id))
  assert.equal(d.bodyType, 'urlencoded')
  switchTo(d, 'text')
  change(d, 0, { variable: true, value: 'do-not-save', content_type: 'application/xml' })
  const result = plan(d)
  assert.equal(request101(result.op, result.values).body, 'do-not-save')
  assert.doesNotMatch(JSON.stringify(result.op), /do-not-save/)
  assert.equal(initial109(result.op).bodyItems[0].variable, true)
  switchTo(d, 'none')
  assert.deepEqual(plan(d).op.request_settings, { timeout: 75 })
  switchTo(d, 'url')
  assert.equal(d.form[0].value, 'a + 나')
  switchTo(d, 'text')
  assert.equal(d.text, 'do-not-save')
})

test('OpenAPI alternatives and explicit attachment replacement preserve part names, types and file counts', () => {
  const d = {
    ...draft(),
    ...importBody109({
      format: 'multi',
      multi: [
        { type: 'file', name: 'upload', content_type: 'application/pdf' },
        { type: 'file', name: 'report' },
        { type: 'json', name: 'params', value: '{}' },
      ],
      json: [{ type: 'json', name: '', value: '{"x":1}' }],
    }),
  }
  assert.equal(d.bodyMode, 'spec')
  assert.equal(d.fileType, 'application/pdf')
  assert.equal(d.form[0].type, 'json')
  Object.assign(d, attachFiles109(d, 1))
  assert.throws(() => plan(d, [file]), /모두/)
  switchTo(d, 'json')
  assert.equal(d.body, '{"x":1}')
  switchTo(d, 'multi')
  assert.equal(d.moreFiles[0].name, 'report')
  assert.equal(d.bodyMode, 'spec')
  const hidden = bodyPreview109({ ...d, method: 'GET' }, [file])
  assert.deepEqual(hidden.parts, [])
  assert.equal(hidden.format, 'none')
})

test('Selecting more files preserves interleaved fields and fills declared slots first', () => {
  const d = draft()
  add(d, 'file')
  change(d, 0, { key: 'upload', content_type: 'application/pdf' })
  add(d, 'json')
  change(d, 1, { key: 'params', value: '{"page":1}' })
  add(d, 'file')
  change(d, 2, { key: 'report', content_type: 'text/plain' })
  const fields = structuredClone(d.bodyItems)
  Object.assign(d, attachFiles109(d, 2))
  assert.deepEqual(d.bodyItems, fields)
  Object.assign(d, attachFiles109(d, 3))
  assert.deepEqual(d.bodyItems.slice(0, 3), fields)
  assert.equal(d.bodyItems[3].key, 'upload')
  assert.equal(d.moreFiles[0].content_type, 'text/plain')
  switchTo(d, 'binary')
  assert.deepEqual(attachFiles109(d, 2), {})
})

test('Reformatting and rendering preserve numeric tokens, and invalid or sensitive JSON never enters a preview', () => {
  assert.match(indentParams('{"a":1e7, "b":90071992547409939999}'), /1e7[\s\S]*90071992547409939999/)
  const d = draft()
  add(d, 'json')
  for (const value of ['{"a":1,"a":2}', '{"__proto__":true}', '{"bad":"Bearer abcde"}', '{"a":}']) {
    change(d, 0, { value })
    assert.deepEqual(bodyPreview109(d).parts, [])
    assert.throws(() => plan(d))
  }
})

test('An explicitly cleared manual format switches to one JSON field and restores exact templates', () => {
  const d = draft()
  switchTo(d, 'none')
  add(d, 'json')
  assert.equal(d.bodyItems.length, 1)
  const text = '{"items":[{"n":0,"state":false}],"9":1e+02,"2":9007199254740993123}'
  change(d, 0, {
    value: text,
    links: [
      { path: ['items', 0, 'state'], source: 'user' },
      { path: ['items', 0, 'n'], source: 'prior' },
    ],
  })
  const request = plan(d)
  const reopened = initial109(request.op)
  const field = reopened.bodyItems[0]
  const next = editJson109(field, text)
  change(reopened, 0, next)
  assert.deepEqual(plan(reopened).op.request_settings, request.op.request_settings)
  assert.ok(wire109(plan(reopened)).endsWith(text))
  const invalid = editJson109(next, '{')
  assert.deepEqual(invalid.links, next.links)
  const changed = editJson109(invalid, '{"items":[{"state":"다른 유형","new":false}]}')
  assert.deepEqual(changed.links, [])
})

test('A second media type preserves separately edited OpenAPI alternatives', () => {
  const d = {
    ...draft(),
    ...importBody109({
      format: 'json',
      json: [{ type: 'json', name: '', value: '{"id":5}' }],
      multi: [{ type: 'file', name: 'asset', content_type: 'image/png' }],
    }),
  }
  switchTo(d, 'multi')
  change(d, 0, { key: 'edited' })
  switchTo(d, 'json')
  assert.equal(d.body, '{"id":5}')
  switchTo(d, 'multi')
  assert.equal(d.fileKey, 'edited')
  assert.equal(d.bodyMode, 'manual')
  const preview = bodyPreview109(d, [file])
  assert.equal(preview.parts[0].content_type, 'image/png')
  assert.throws(() => plan(d, []), /첨부/)
})

test('Whole-number trial values preserve a saved decimal input and its previous-result mapping', () => {
  const d = draft()
  add(d, 'json')
  change(d, 0, { value: '{"ratio":0.25}', links: [{ path: ['ratio'], source: 'prior' }] })
  const first = plan(d)
  const reopened = initial109(first.op)
  change(reopened, 0, editJson109(reopened.bodyItems[0], '{"ratio":0}'))
  const updated = plan(reopened)
  assert.deepEqual(updated.op.inputs, first.op.inputs)
  assert.equal(updated.op.request_settings.json, '{"ratio":null}')
  assert.equal(updated.values.form109_1, 0)
})

test('Legacy scalar JSON tools keep their original representation and remain inspectable', () => {
  const base = plan(draft()).op
  for (const body of [false, 0, null, '항목']) {
    const d = initial109({ ...base, request_settings: { timeout: 75, body } })
    assert.equal(plan(d).op.request_settings.body, body)
    assert.equal(indentParams(bodyPreview109(d).content), JSON.stringify(body))
  }
  assert.throws(() => readJson109('false'), /객체/)
})

test('Form bound fields and fixed JSON leaves support false, empty, null and precise numeric tokens', () => {
  const d = draft()
  add(d, 'text')
  change(d, 0, { key: 'language', value: 'ko', variable: true })
  add(d, 'json')
  change(d, 1, { key: 'params', value: '{"active":false,"empty":"","n":null,"id":90071992547409933}' })
  const result = plan(d)
  assert.equal(result.headers['Content-Type'], 'multipart/form-data')
  assert.equal(result.op.request_settings.body_type, 'multipart')
  assert.equal(result.op.request_settings.form[0].input, 'form109_1')
  assert.equal(result.op.request_settings.form[1].json, d.bodyItems[1].value)
  assert.ok(wire109(result).includes('language = ko'))
  const edit = initial109(result.op)
  assert.equal(edit.bodyItems[0].value, '')
  assert.ok(edit.bodyItems[0].variable)
  assert.equal(edit.bodyItems[1].type, 'json')
})
