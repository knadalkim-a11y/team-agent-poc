import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { versionInfo, watchVersion } from '../src/app/version.js'

const original = 'a'.repeat(40)
const next = 'b'.repeat(40)
const health = (sha, status = 200, ok = true) =>
  Response.json({ ok }, { status, headers: sha ? { 'x-ees-workflow': sha } : {} })

function tab(t, build, fetch) {
  const doc = (globalThis.document = new EventTarget())
  const request = t.mock.method(globalThis, 'fetch', fetch)
  const updates = []
  const reports = []
  const stop = watchVersion(build, (version) => {
    reports.push(version)
    updates.push(version.update)
  })
  t.after(() => {
    stop()
    delete globalThis.document
  })
  async function visible(show = true) {
    doc.hidden = !show
    doc.dispatchEvent(new Event('visibilitychange'))
    await setImmediate()
  }
  return { request, updates, reports, visible, stop }
}

test('a deployment reports the version of this page separately from the server and its time in Korea', async (t) => {
  const deployed = (sha, stamp) =>
    Response.json({ ok: true }, { headers: { 'x-ees-workflow': sha, 'x-ees-deployed-at': stamp } })
  const replies = [
    deployed(next, '2026-12-31T15:00:00Z'),
    deployed(original, '2026-12-31T15:03:04Z'),
    deployed(original, '2026-12-31T15:04:00Z'),
    health(next),
  ]
  const { reports, visible } = tab(t, original, () => replies.shift())
  await setImmediate()
  while (replies.length) await visible()
  assert.deepEqual(reports, [
    { loaded: original, update: next, deployedAt: '2027. 01. 01. 00:00:00 KST' },
    { loaded: original, update: '', deployedAt: '2027. 01. 01. 00:03:04 KST' },
    { loaded: original, update: '', deployedAt: '2027. 01. 01. 00:04:00 KST' },
    { loaded: original, update: next, deployedAt: '' },
  ])
})

test('invalid metadata never appears as a deployment or a made-up date', () => {
  assert.equal(versionInfo('$EES_WORKFLOW_SHA').loaded, '')
  for (const stamp of [
    null,
    '',
    'invalid',
    '2026-02-30T04:01:00Z',
    '2026-01-01T04:01:00',
    '2026-05-08T99:15:00Z',
  ]) {
    assert.deepEqual(versionInfo(original, original, stamp), {
      loaded: original,
      update: '',
      deployedAt: '',
    })
  }
})

test('a managed build sees a deployment even before its first health check, then clears on rollback', async (t) => {
  let reply = health(next)
  const { updates, visible, request } = tab(t, original, async () => reply)
  await setImmediate()
  assert.deepEqual(updates, [next])
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url, '/api/health')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.cache, 'no-store')
  reply = health(original)
  await visible()
  assert.deepEqual(updates, [next, ''])
})

test('the unrendered HTML template uses the first healthy response as the local version', async (t) => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const tags = [...html.matchAll(/<meta name="ees-workflow-sha" content="([^"]*)" \/>/g)]
  assert.deepEqual(
    tags.map((match) => match[1]),
    ['$EES_WORKFLOW_SHA'],
  )
  const replies = [health(next, 503), health(original), health(next)]
  const { updates, visible } = tab(t, tags[0][1], async () => replies.shift())
  await setImmediate()
  await visible()
  assert.deepEqual(updates, [''])
  await visible()
  assert.deepEqual(updates, ['', next])
})

test('a local build remembers its first healthy version and ignores outages and incomplete replies', async (t) => {
  const replies = [
    health(null),
    health(original),
    health(next, 503),
    health(next, 200, false),
    health(next.slice(0, 12)),
    new Response('offline', { headers: { 'x-ees-workflow': next } }),
    health(next),
  ]
  const { updates, visible } = tab(t, '', async () => {
    if (!replies.length) throw new TypeError('offline')
    return replies.shift()
  })
  await setImmediate()
  while (replies.length) await visible()
  await visible()
  assert.deepEqual(updates, ['', next])
})

test('only a visible workspace polls, with no overlapping or stale checks', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { request, updates, visible, stop } = tab(
    t,
    original,
    (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', reject)),
  )
  t.mock.timers.tick(15_000)
  await visible()
  assert.equal(request.mock.callCount(), 1)
  await visible(false)
  assert.equal(request.mock.calls[0].arguments[1].signal.aborted, true)
  t.mock.timers.tick(30_000)
  assert.equal(request.mock.callCount(), 1)
  request.mock.mockImplementation(async () => health(next))
  await visible()
  assert.deepEqual(updates, [next])
  t.mock.timers.tick(15_000)
  assert.equal(request.mock.callCount(), 3)
  stop()
  await visible()
  t.mock.timers.tick(15_000)
  assert.equal(request.mock.callCount(), 3)
  assert.deepEqual(updates, [next])
})
