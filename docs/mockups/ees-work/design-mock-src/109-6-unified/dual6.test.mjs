import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inspectText, applySpec } from '../109-4-unified/import4.mjs'
import {
  draft,
  fromSpec,
  linkPersonal,
  linkService,
  unlinkService,
  changeTarget,
  renameHeader,
  newHeader,
  inputList,
  compile,
  echo,
} from './dual6.mjs'

const portal = 'X-Pygw-Secret-Dbgw'
const spec = readFileSync(new URL('./upload-example.yaml', import.meta.url), 'utf8')
const decoded = () => applySpec(inspectText(spec).operations[0])
const blank = () => ({ ...draft(false), url: 'https://api.example.test/upload' })
const apply = (d, patch) => Object.assign(d, patch)
const pair = (d) => {
  const r = compile(d)
  assert.deepEqual(r.errors, {})
  assert.deepEqual(
    r.headers.filter((h) => h.hidden).map((h) => [h.name, h.value, h.owner]),
    [
      ['Authorization', 'Bearer ••••••••', 'service'],
      [portal, '••••••••', 'personal'],
    ],
  )
  assert.equal(r.original.match(/Bearer/g).length, 1)
  assert.equal(JSON.parse(echo(r)).headers[portal], '••••••••')
  return r
}

test('combined sample masks the request, reply and clipboard and asks for the file only', () => {
  const d = draft(true)
  const r = pair(d)
  assert.deepEqual(
    inputList(d).map((f) => f.name),
    ['file'],
  )
  const response = JSON.parse(echo(r))
  assert.equal(response.headers['Content-Type'], 'multipart/form-data')
  assert.deepEqual(response.form, { params: '{}', timeoutSeconds: '60' })
  assert.deepEqual(response.files, { file: 'sample.pdf' })
  assert.ok(!r.original.includes('portal'))
})
test('adding a personal header preserves the service connection in either order', () => {
  for (const reverse of [true, false]) {
    const d = blank()
    const service = () => apply(d, linkService(d, 'bearer'))
    const personal = () => apply(d, linkPersonal(d, null, portal, 'portal'))
    if (reverse) {
      personal()
      service()
    } else {
      service()
      personal()
    }
    pair(d)
    apply(d, linkPersonal(d, d.headers[0].id, portal, 'portal'))
    pair(d)
    d.headers = []
    assert.equal(compile(d).headers[0].value, 'Bearer ••••••••')
  }
})
test('OpenAPI imports both required roles without values; both are required even during a run', () => {
  const d = fromSpec(decoded())
  assert.equal(d.service.scheme, 'bearer')
  assert.equal(d.headers.length, 1)
  assert.equal(d.headers[0].name, portal)
  assert.deepEqual(
    compile(d).pending.map((r) => r.action),
    ['서비스 토큰 등록', '개인 토큰 등록', '시험 파일 선택'],
  )
  const file = d.multi[0]
  file.value = 'one.csv'
  apply(d, linkService(d, 'bearer'))
  assert.ok(compile(d, { [file.id]: 'other.pdf' }).errors[d.headers[0].id])
  apply(d, linkPersonal(d, d.headers[0].id, portal, 'portal'))
  pair(d)
  apply(d, unlinkService(d))
  assert.ok(compile(d).errors[d.service.id])
  assert.equal(d.headers[0].value, '')
})
test('custom service header assignment in OpenAPI is explicit and keeps private Bearer intact', () => {
  const d = fromSpec({ ...decoded(), serviceName: portal })
  assert.equal(d.service.scheme, 'api')
  const auth = d.headers[0]
  assert.equal(auth.name, 'Authorization')
  assert.throws(() => linkPersonal(d, auth.id, auth.name, 'api'))
  apply(d, linkPersonal(d, auth.id, auth.name, 'bearer'))
  apply(d, linkService(d, 'api', portal))
  assert.deepEqual(
    compile(d)
      .headers.filter((h) => h.hidden)
      .map((h) => h.value),
    ['••••••••', 'Bearer ••••••••'],
  )
})
test('API key names are normalized; service duplicates, reserved and invalid names rejected', () => {
  const d = blank()
  apply(d, linkService(d, 'api', 'X-Client-Id'))
  assert.throws(() => linkPersonal(d, null, 'x_client_ID', 'api'))
  assert.throws(() => linkPersonal(d, null, 'Connection', 'portal'))
  assert.throws(() => linkPersonal(d, null, '', 'portal'))
  assert.throws(() => linkPersonal(d, null, 'Content-Type', 'portal'))
  apply(d, linkPersonal(d, null, portal, 'portal'))
  assert.throws(() => linkService(d, 'api', portal))
  assert.deepEqual(
    compile(d).headers.map((h) => h.value),
    ['••••••••', '••••••••'],
  )
})
test('rotating a service token requires private relinking, never sends another account’s values', () => {
  const d = draft(true)
  apply(d, linkService(d, 'bearer'))
  assert.equal(d.headers[0].value, '')
  assert.ok(compile(d).errors[d.headers[0].id])
  assert.ok(!compile(d).original.includes(portal))
  apply(d, linkPersonal(d, d.headers[0].id, portal, 'portal'))
  pair(d)
  d.headers[0] = renameHeader(d, d.headers[0], 'X-Other')
  assert.ok(compile(d).errors[d.headers[0].id])
})
test('changing the endpoint resets connections and requests both tokens again', () => {
  for (const change of [{ method: 'PUT' }, { url: 'https://example.test/new' }]) {
    const d = draft(true)
    apply(d, changeTarget(d, change))
    const r = compile(d)
    assert.equal(r.headers.filter((h) => h.hidden).length, 0)
    assert.equal(r.pending.length, 2)
  }
})
test('masked auth values remain isolated from runtime headers and invalid token references', () => {
  const d = draft(true)
  const lang = newHeader('Accept-Language', 'user', 'ko-KR')
  d.headers.push(lang)
  const r = compile(d, {
    [lang.id]: 'en-US',
    [d.multi[0].id]: 'b.pdf',
    [d.service.id]: 'other',
    [d.headers[0].id]: 'name',
  })
  assert.equal(r.headers[2].value, 'en-US')
  assert.equal(r.headers[0].value, 'Bearer ••••••••')
  assert.equal(r.headers[1].value, '••••••••')
  d.service.value = 'custom-credential-value'
  d.headers[0].value = 'other-credential-value'
  assert.ok(!JSON.stringify(compile(d)).includes('credential-value'))
})
test('optional public requests and additional credential limits', () => {
  const d = blank()
  assert.deepEqual(compile(d).errors, {})
  assert.deepEqual(compile(d).headers, [])
  for (let i = 0; i < 8; i++) apply(d, linkPersonal(d, null, 'X-Token-' + i, 'api'))
  assert.equal(compile(d).headers.length, 8)
  assert.throws(() => linkPersonal(d, null, 'X-Token-8', 'api'))
})
