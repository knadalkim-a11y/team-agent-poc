import assert from 'node:assert/strict'
import test from 'node:test'
import { hrefFor, lessons, parseLocation } from '../src/routes.js'
import { defaults, loadExample } from '../src/practice/plans.js'

test('training deep links contain only the allowlisted lesson, never work keys or choices', () => {
  for (const view of lessons) {
    const route = { space: 'practice', view }
    const href = hrefFor({ ...route, id: 'work', run: 'run', people: 10, view })
    assert.equal(href, view === 'rooms' ? '/examples' : '/examples?view=' + view)
    const url = new URL(href, 'https://example.test')
    url.searchParams.set('job', 'job')
    url.searchParams.set('reader', '1')
    assert.deepEqual(parseLocation(url), route)
  }
  assert.deepEqual(parseLocation({ pathname: '/examples', search: '?view=constructor&run=secret' }), {
    space: 'practice',
    view: 'rooms',
  })
})

test('a room number goes to the next GET only if it fits, even when none are free', async () => {
  const calls = []
  const ctrl = new AbortController()
  const result = await loadExample(
    'rooms',
    defaults,
    async (path, body, signal) => {
      assert.equal(body, undefined)
      assert.equal(signal, ctrl.signal)
      calls.push(path)
      if (path === 'practice/rooms')
        return {
          rooms: [
            { roomId: '101', capacity: 4 },
            { roomId: '201', capacity: 6 },
          ],
        }
      return { roomId: '201', hour: 14, available: false }
    },
    ctrl.signal,
  )
  assert.deepEqual(calls, ['practice/rooms', 'practice/rooms/201/availability?hour=14'])
  assert.equal(result.rows[0].reply, undefined)
  assert.equal(result.matches.length, 0)
  assert.deepEqual(result.selected[0].values, { roomId: '201', hour: 14 })
})

test('pair each nested alarm with its parent equipment even with repeated codes and empty lists', async () => {
  const calls = []
  const result = await loadExample('alarms', defaults, async (path) => {
    calls.push(path)
    if (path === 'practice/ems/equipment/alarms')
      return {
        result: {
          equipment: [
            {
              eqId: 'EQ-01',
              alarms: [
                { code: 'A01', level: 3 },
                { code: 'B02', level: 2 },
              ],
            },
            { eqId: 'EQ-03', alarms: [] },
            { eqId: 'EQ-02', alarms: [{ code: 'A01', level: 4 }] },
          ],
        },
      }
    const [, , , eqId, , code] = path.split('/')
    return { eqId, code, action: '확인', team: '조-' + eqId }
  })
  assert.deepEqual(calls.slice(1), [
    'practice/ems/equipment/EQ-01/alarms/A01',
    'practice/ems/equipment/EQ-02/alarms/A01',
  ])
  assert.equal(result.rows.length, 3)
  assert.deepEqual(
    result.matches.map((r) => r.reply.team),
    ['조-EQ-01', '조-EQ-02'],
  )
})

test('compare each LOT to its own two inclusive boundaries, keeping inactive LOTs for review', async () => {
  const result = await loadExample('lots', defaults, async (path) => {
    if (path === 'practice/apc/production/lots')
      return {
        data: {
          lots: [
            { lotId: 'L1', temp: 200, limits: { min: 200, max: 210 }, active: true },
            { lotId: 'L2', temp: 200, limits: { min: 190, max: 200 }, active: true },
            { lotId: 'L3', temp: 200, limits: { min: 201, max: 206 }, active: false },
            { lotId: 'L4', temp: 200, limits: { min: 192, max: 197 }, active: true },
          ],
        },
      }
    const lotId = path.split('/')[3]
    return { lotId, deviation: lotId === 'L3' ? -1 : 3, step: '확인' }
  })
  assert.deepEqual(
    result.selected.map((r) => [r.item.lotId, r.item.active, r.reply.deviation]),
    [
      ['L3', false, -1],
      ['L4', true, 3],
    ],
  )
})

test('untrusted options and invalid, missing or duplicate responses cannot become a check result', async () => {
  const calls = []
  const read = async (path) => calls.push(path)
  await assert.rejects(loadExample('constructor', defaults, read))
  await assert.rejects(loadExample('equipment', { ...defaults, line: 'A&other=B' }, read))
  await assert.rejects(loadExample('rooms', { ...defaults, hour: 1 }, read))
  assert.deepEqual(calls, [])
  const item = { eqId: 'EQ-01', status: '가동' }
  for (const items of [
    [],
    [item, item],
    [{ ...item, eqId: '../../admin' }],
    [{ ...item, status: null }],
  ]) {
    await assert.rejects(
      loadExample('equipment', defaults, async (path) => {
        calls.push(path)
        return { items }
      }),
    )
  }
  assert.deepEqual(calls, Array(4).fill('practice/equipment?line=A'))
  const missing = { eqId: 'EQ-01', shift: 'day', records: [], paperTime: null }
  const withReply = (reply) =>
    loadExample('equipment', defaults, async (path) =>
      path === 'practice/equipment?line=A' ? { items: [item] } : reply,
    )
  for (const patch of [
    { eqId: 'EQ-02' },
    { shift: 'night' },
    { records: null },
    { records: [{}] },
    { paperTime: 'bad' },
  ])
    await assert.rejects(withReply({ ...missing, ...patch }))
  assert.equal((await withReply(missing)).matches.length, 1)
  assert.equal((await withReply({ ...missing, records: [{ time: '08:20' }] })).matches.length, 0)
})

test('changing the lesson cancels the next step even if the first GET resolves late', async () => {
  const ctrl = new AbortController()
  const calls = []
  await assert.rejects(
    loadExample(
      'rooms',
      defaults,
      async (path) => {
        calls.push(path)
        ctrl.abort()
        return { rooms: [{ roomId: '201', capacity: 6 }] }
      },
      ctrl.signal,
    ),
    { name: 'AbortError' },
  )
  assert.deepEqual(calls, ['practice/rooms'])
})
