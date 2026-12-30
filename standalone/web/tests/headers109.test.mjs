import test from 'node:test'
import assert from 'node:assert/strict'
import { initial109, prepare109, wire109 } from '../src/features/tools/request109.js'
import { headerIssue109, needsSecure109 } from '../src/features/tools/headers109.js'

const route = {
  id: 'svc',
  kind: 'service',
  ready: true,
  header: 'Authorization',
  scheme: 'bearer',
  extra_headers: ['App_Key', 'Vendor-Session'],
  personal_headers: ['Vendor-Session'],
  personal_ready: true,
}
const plan = (headers, extra = {}) =>
  prepare109({ ...initial109(), raw: 'https://example.test/read', headers }, null, { ...route, ...extra })

test('Fixed, per-task and compound authentication headers stay separate after reopening a tool', () => {
  const fixed = { key: 'Api.Version', value: '2026' }
  const variable = { key: 'Site_Code', value: 'trial-only', variable: true }
  const request = plan([fixed, variable])
  assert.deepEqual(request.op.request_settings.extra, [fixed])
  assert.deepEqual(request.op.auth_requirements, [
    [
      { header: 'Authorization', scheme: 'bearer' },
      { header: 'App_Key', scheme: 'apiKey' },
      { header: 'Vendor-Session', scheme: 'apiKey' },
    ],
  ])
  assert.equal(request.op.inputs[0].in, 'header')
  assert.equal(request.values[request.op.inputs[0].name], variable.value)
  assert.ok(!JSON.stringify(request.op).includes('trial-only'))
  const text = wire109(request)
  for (const name of [
    'Authorization: Bearer •',
    'App_Key: •',
    'Vendor-Session: •',
    'Site_Code: trial-only',
  ])
    assert.ok(text.includes(name))
  const edited = initial109(request.op)
  assert.equal(edited.headers[1].value, '')
  assert.equal(edited.headers[1].variable, true)
  edited.headers[1].value = 'second-trial'
  assert.deepEqual(plan(edited.headers).op, request.op)
  assert.throws(() => plan([], { personal_ready: false }), /개인 인증/)
})

test('Row validation separates reserved, duplicate, secret, malformed and missing header values', () => {
  const row = (key, value = 'ok') => ({ key, value })
  const problem = (...rows) => headerIssue109(rows, rows.length - 1, route)
  for (const name of [
    'Host',
    'Transfer_Encoding',
    'X_Forwarded_Host',
    'Cookie',
    'Set-Cookie',
    'X-Original-URL',
    'sec-fetch-site',
    'x-ees-proxy',
    'proxy-authorization',
  ]) {
    assert.match(problem(row(name)).message, /예약/)
    assert.throws(() => plan([row(name)]), /1행/)
  }
  assert.match(problem(row('Content_Type')).message, /자동/)
  assert.match(problem(row('App-Key')).message, /이미/)
  assert.equal(needsSecure109(row('Vendor_Session'), route), true)
  assert.equal(needsSecure109(row('X-ID'), route), false)
  assert.match(problem(row('X-ID'), row('x_id')).message, /중복/)
  assert.match(problem(row('X-Test', 'a\nb')).message, /줄바꿈/)
  assert.match(problem(row('X-Test', '')).message, /값을 입력/)
  assert.match(problem(row('bad name')).message, /이름/)
  for (const field of [
    row('Auth-Token'),
    row('X-Secret-Test'),
    row('X-Client', 'Bearer fake-only'),
    row('X-Client', 'access_token=fake-only'),
    { ...row('Custom'), secure: true },
  ]) {
    assert.ok(problem(field).auth)
    assert.throws(() => plan([field]), /보안 등록/)
  }
})
