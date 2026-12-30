import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { watchVersion } from '../src/app/version.js'

const original = 'a'.repeat(40)
const next = 'b'.repeat(40)
const health = (sha, status = 200, ok = true) =>
  Response.json({ ok }, { status, headers: sha ? { 'x-ees-workflow': sha } : {} })

function tab(t, build, fetch) {
  const doc = (globalThis.document = new EventTarget())
  const request = t.mock.method(globalThis, 'fetch', fetch)
  const updates = []
  const stop = watchVersion(build, (version) => updates.push(version))
  t.after(() => {
    stop()
    delete globalThis.document
  })
  async function visible(show = true) {
    doc.hidden = !show
    doc.dispatchEvent(new Event('visibilitychange'))
    await setImmediate()
  }
  return { request, updates, visible, stop }
}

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
