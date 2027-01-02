import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, outline } from '../src/domain/graph/actions.js'
import { graph, pathIssues } from '../src/domain/graph/editor.js'
import { project, stepsOut, graphReachable, canRoute } from '../src/domain/graph/routing.js'
import { simulatePath } from '../src/domain/graph/sim98.js'
import { availableRepairs, repairPlan } from '../src/domain/graph/data98.js'
import {
  add100,
  blank100,
  compile100,
  init100,
  control100,
  copy100,
  drop100,
  insert100,
  insertRecipient,
  judge100,
  membership100,
  renameGroup100,
  stageGroups100,
  successors100,
  runnableGroups100,
  workSize100,
} from '../src/domain/graph/free100.js'
import { geometry100, placeLines100, vacancy, overlaps } from '../src/features/canvas100/geometry100.js'
import { readFileSync } from 'node:fs'
// Immutable reference for the approved canvas, never included in the production bundle.
const reference = JSON.parse(
  readFileSync(new URL('./fixtures/reference100.json', import.meta.url), 'utf8'),
)
const example = (name) => {
  const definition = structuredClone(reference.books.find((b) => b.id === name).published)
  const ops = reference.catalog.apis
  return { definition, ops, p: project(outline(definition), ops) }
}
const prep = (count) => {
  const d = blank100({ ...blank('EMS'), job_order: 'sequential', name: '상태 확인' })
  const ids = Array.from({ length: count }, (_, i) => add100(d, '작업 ' + (i + 1)))
  compile100(d)
  return { d, ids }
}
const plan = (d, ops = []) => project(outline(compile100(d)), ops)
const shape = (p) => p.steps.map((s) => [s.key, ...stepsOut(p, s.key).map((e) => [e.id, e.to, e.text])])
const nested = () => {
  const { d, ids } = prep(7)
  const [start, first, second, x, y, join, last] = ids
  judge100(d.nodes[start], first, second, '보완', '통과')
  judge100(d.nodes[first], x, y, '재검', '적합')
  for (const [src, dest] of [
    [x, join],
    [y, join],
    [second, last],
    [join, last],
  ])
    control100(d, src, dest)
  compile100(d)
  return { d, ids }
}
test('A blank procedure can hold ungrouped tasks with no implicit edges', () => {
  const { d, ids } = prep(3)
  const p = plan(d)
  assert.equal(stageGroups100(p).length, 0)
  assert.deepEqual(
    p.steps.map((s) => s.no),
    ['01', '02', '03'],
  )
  assert.deepEqual([...graphReachable(p)], [ids[0]])
  assert.equal(pathIssues(p).filter((x) => x.unreachable).length, 2)
  assert.deepEqual(
    p.steps.flatMap((s) => stepsOut(p, s.key)),
    [],
  )
})
test('Acyclic backward links change GSOP order, not identity. A loop is rejected.', () => {
  const {
    d,
    ids: [a, b, c],
  } = prep(3)
  control100(d, a, c)
  control100(d, c, b)
  const p = plan(d)
  assert.deepEqual(
    p.steps.map((s) => s.key),
    [a, c, b],
  )
  assert.deepEqual(simulatePath(p).order, [a, c, b])
  assert.throws(() => control100(structuredClone(d), b, a), /순환/)
  assert.throws(() => control100(structuredClone(d), a, a), /같은 작업/)
  assert.deepEqual(pathIssues(p), [])
})
test('Nested decisions visit only the chosen limb and one copy of each join', () => {
  const {
    d,
    ids: [s, a, b, x, y, j, z],
  } = nested()
  const p = plan(d)
  for (const [vals, order] of [
    [{}, [s, b, z]],
    [{ [s]: { judge: 'action_required' } }, [s, a, y, j, z]],
    [{ [s]: { judge: 'action_required' }, [a]: { judge: 'action_required' } }, [s, a, x, j, z]],
  ]) {
    const t = simulatePath(p, vals)
    assert.equal(t.success, true)
    assert.deepEqual(t.order, order)
    assert.equal(new Set(t.order).size, t.order.length)
  }
  assert.deepEqual(pathIssues(p), [])
})
test('Changing coordinates and optional groups cannot affect control flow or simulated receipts', () => {
  const { d, ids } = nested()
  const p = plan(d)
  const expected = shape(p)
  for (const [i, k] of ids.entries()) d.canvas100.xy[k] = { x: (i - 5) * 341, y: 600 - i * 155 }
  const key = membership100(d, [ids[2], ids[4]], '선택한 범위')
  const out = plan(d)
  assert.deepEqual(shape(out), expected)
  assert.equal(stageGroups100(out).length, 1)
  assert.equal(stageGroups100(out)[0].keys.length, 2)
  renameGroup100(d, key, '추가 점검')
  assert.equal(stageGroups100(plan(d))[0].name, '추가 점검')
  membership100(d, [ids[2], ids[4]], '')
  const after = plan(d)
  assert.deepEqual(shape(after), expected)
  assert.deepEqual(simulatePath(after).order, simulatePath(p).order)
  assert.equal(stageGroups100(after).length, 0)
  assert.deepEqual(shape(plan(JSON.parse(JSON.stringify(d)))), expected)
})
test('Insert affects one chosen exit, copy starts loose, remove preserves the old targets', () => {
  const {
    d,
    ids: [s, a, b],
  } = nested()
  const midway = insert100(d, s, ['other'], b, '확인')
  const p = plan(d)
  assert.equal(stepsOut(p, s)[0].to, a)
  assert.equal(stepsOut(p, s)[1].to, midway)
  assert.equal(stepsOut(p, midway)[0].to, b)
  const duplicate = copy100(d, midway, { x: 90, y: -240 })
  assert.equal(graphReachable(plan(d)).has(duplicate), false)
  drop100(d, [duplicate])
  assert.deepEqual(shape(plan(d)), shape(p))
  assert.equal(d.canvas100.xy[duplicate], undefined)
})
test('Moving a shared destination before its consumer surfaces a missing input, resolved only by opting in', async () => {
  const { definition, ops } = await example('inspection')
  const d = init100(definition)
  control100(d, 'review', 'collect')
  const p = plan(d, ops)
  assert.ok(p.byId.get('review').index < p.byId.get('collect').index)
  assert.ok(pathIssues(p).some((e) => e.id === 'collect'))
  const list = availableRepairs(d, ops)
  assert.ok(list.length > 0)
  const fix = repairPlan({ draft: d }, ops, list)
  assert.equal(fix.warnings.length, 0)
  assert.ok(pathIssues(p).length > 0)
  assert.deepEqual(shape(plan(fix.draft, ops)), shape(p))
})
const routeCheck = (layout, blocked = true) => {
  for (const { route, e } of placeLines100(layout)) {
    assert.ok(route.d.startsWith('M') && !/NaN|undefined|Infinity/.test(route.d))
    assert.ok(route.points[0].y === layout.visible[e.start].y + layout.visible[e.start].h)
    assert.ok(route.points.at(-1).y === layout.visible[e.end].y)
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1],
        b = route.points[i]
      assert.ok(a.x === b.x || a.y === b.y)
      if (!blocked) continue
      for (const [k, r] of Object.entries(layout.visible)) {
        const insideX = Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < r.x + r.w
        const insideY = Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < r.y + r.h
        assert.ok(!(insideX && insideY), 'wire ' + e.key + ' must clear ' + k)
      }
    }
  }
}
test('Both workflows route around unrelated tasks, including the two independent bypasses', async () => {
  for (const id of ['inspection', 'shift']) {
    const { p } = await example(id),
      f = graph(p)
    for (const compact of [false, true])
      for (const expand of [false, true])
        for (const height of [74, 122, 207, 340]) {
          const input = { f, groups: stageGroups100(p), compact, expand }
          const base = geometry100(input)
          const sizes = Object.fromEntries(
            Object.entries(base.rects).map(([k, b], i) => [k, { w: b.w, h: height + i * 16 }]),
          )
          const layout = geometry100({ ...input, sizes })
          routeCheck(layout)
          if (id === 'shift') {
            const rails = layout.shown.filter((e) => e.rail).map((e) => e.rail.x)
            assert.equal(new Set(rails).size, 3)
          }
          const fold = geometry100({ ...input, sizes, folded: [input.groups[1].id] })
          routeCheck(fold)
          assert.ok(fold.shown.every((e) => e.start !== e.end))
        }
  }
})
test('Free layout avoids obstacles in a U turn with reversed vertical coordinates', () => {
  const {
    d,
    ids: [a, b, c],
  } = prep(3)
  control100(d, a, b)
  control100(d, b, c)
  const f = graph(plan(d))
  const xy = { [a]: { x: -121, y: 480 }, [b]: { x: -121, y: 10 }, [c]: { x: -119, y: 216 } }
  const view = geometry100({ f, groups: [], xy })
  routeCheck(view)
  const v = vacancy(view.rects, { x: 0, y: 25 })
  for (const box of Object.values(view.rects))
    assert.equal(overlaps(box, { ...v, w: 248, h: 110 }), false)
})
test('A wizard can grow from a free-floating origin without covering that card', () => {
  const { d, ids } = nested()
  const view = geometry100({ f: graph(plan(d)), groups: [], xy: { [ids[0]]: { x: 24, y: 275 } } })
  const boxes = Object.values(view.rects)
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) assert.equal(overlaps(a, b), false)
  routeCheck(view)
})

test('Loose work is never counted as a stage, and selecting nonconsecutive work cannot start a partial trial', () => {
  const {
    d,
    ids: [a, b, c, dKey],
  } = prep(4)
  control100(d, a, b)
  control100(d, b, c)
  control100(d, c, dKey)
  const p = plan(d)
  assert.equal(workSize100(p.stages, p.steps.length), '작업 4개')
  const before = shape(p)
  const group = membership100(d, [a, c], '점검')
  const split = plan(d)
  assert.deepEqual(shape(split), before)
  assert.equal(workSize100(split.stages, 4), '1단계 · 작업 4개')
  assert.equal(stageGroups100(split)[0].parts.length, 2)
  assert.deepEqual(runnableGroups100(split), [])
  renameGroup100(d, group, '검토')
  membership100(d, [a, b, c], '세 작업')
  const grouped = plan(d)
  assert.deepEqual(shape(grouped), before)
  assert.deepEqual(runnableGroups100(grouped)[0].keys, [a, b, c])
  assert.deepEqual(simulatePath(grouped).order, [a, b, c, dKey])
})
test('A 72-job SOP retains the same order with reverse positions and multiple optional stages', () => {
  const { d, ids } = prep(72)
  ids.forEach((k, i) => {
    if (i) control100(d, ids[i - 1], k)
    d.canvas100.xy[k] = { x: i % 2 ? 256 : -256, y: 180 * (72 - i) }
  })
  for (let i = 0; i < ids.length; i += 12) membership100(d, ids.slice(i, i + 8), '공정 ' + i)
  const p = plan(d)
  assert.equal(runnableGroups100(p).length, 6)
  assert.deepEqual(simulatePath(p).order, ids)
  assert.deepEqual(
    p.steps.map((s) => s.key),
    ids,
  )
  const layout = geometry100({ f: graph(p), groups: stageGroups100(p) })
  assert.equal(layout.shown.length, 71)
  routeCheck(layout)
})

test('Nested branches keep bypasses away from unrelated elbows and do not cover them with the merge label', () => {
  const {
    d,
    ids: [, decision, approval, , case2, , finish],
  } = nested()
  const f = graph(plan(d))
  for (const compact of [true, false]) {
    const base = geometry100({ f, groups: [], compact })
    for (const height of [60, 85, 244]) {
      const sizes = Object.fromEntries(
        Object.entries(base.rects).map(([k, b]) => [k, { w: b.w, h: height }]),
      )
      const layout = geometry100({ f, groups: [], compact, sizes })
      routeCheck(layout)
      const paths = placeLines100(layout)
      const native = paths.find((l) => l.e.from === decision && l.e.to === case2)
      const bypass = paths.find((l) => l.e.from === approval && l.e.to === finish)
      const turn = (t) => t.route.points[1].y
      assert.ok(
        turn(native) - turn(bypass) >= 16,
        'neighboring elbows should have visible air between them',
      )
      for (const item of paths) {
        const box = {
          x: item.pos.x - item.pos.max / 2,
          y: item.pos.y - item.h / 2,
          w: item.pos.max,
          h: item.h,
        }
        for (const other of paths) {
          if (other === item) continue
          for (const { a, b } of other.route.segments) {
            const edge = {
              x: Math.min(a.x, b.x),
              y: Math.min(a.y, b.y),
              w: Math.abs(a.x - b.x),
              h: Math.abs(a.y - b.y),
            }
            assert.equal(
              overlaps(box, edge, 1),
              false,
              'a connection label must not obscure a different wire',
            )
          }
        }
      }
    }
  }
})

test('Changing groups cannot remove inherited factory conditions or prerequisite stages', () => {
  for (const kind of ['condition', 'deps', 'referenced']) {
    const d = init100(example('shift').definition)
    if (kind === 'condition') d.nodes.response.condition = { field: 'site', op: 'eq', value: 'A' }
    if (kind === 'deps') d.nodes.response.deps = ['lookup']
    if (kind === 'referenced') d.nodes.record.deps = ['response']
    const original = structuredClone(d)
    for (const label of ['새 그룹', '']) {
      assert.throws(() => membership100(d, ['review', 'lookup'], label), /단계/)
      assert.deepEqual(d, original)
    }
    d.canvas100.xy.review = { x: -400, y: 620 }
    compile100(d)
    assert.equal(d.nodes.review.parent, 'response')
    assert.deepEqual(d.nodes.response.condition, original.nodes.response.condition)
    assert.deepEqual(d.nodes.response.deps, original.nodes.response.deps)
  }
})

test('Compiling adjacent ungrouped ranges never merges unrelated execution conditions', () => {
  const d = init100(example('rooms').definition)
  d.nodes.select.loose100 = d.nodes.review.loose100 = true
  d.nodes.select.condition = { field: 'factory', op: 'eq', value: 'A' }
  compile100(d)
  assert.equal(d.nodes.find.parent, 'select')
  assert.equal(d.nodes.check.parent, 'review')
  assert.equal(d.nodes.review.condition, undefined)
})

test('Duplicating a table consumer rewrites its own input IDs and leaves external sources intact', () => {
  const d = init100(example('shift').definition)
  const job = d.nodes.collect
  const [one, two] = job.api_connections
  job.inputs = [
    { id: 'rows', type: 'table' },
    { id: 'local', type: 'text', depends_on: ['rows'] },
  ]
  one.inputs = {
    id: { table: { input: 'rows', field: 'equipment', mode: 'each' } },
    local: { input: 'local' },
    external: { input: 'eq', shared: { job_id: 'lookup', input: 'eq' } },
  }
  two.inputs = { id: { result: { job_id: job.id, connection_id: one.id, field: 'code', mode: 'each' } } }
  const before = structuredClone(job)
  const k = copy100(d, job.id, { x: 50, y: 200 })
  const node = d.nodes[k]
  const [a, b] = node.api_connections
  assert.notEqual(node.inputs[0].id, 'rows')
  assert.equal(a.inputs.id.table.input, node.inputs[0].id)
  assert.equal(a.inputs.local.input, node.inputs[1].id)
  assert.deepEqual(node.inputs[1].depends_on, [node.inputs[0].id])
  assert.deepEqual(a.inputs.external, one.inputs.external)
  assert.equal(b.inputs.id.result.job_id, k)
  assert.deepEqual(job, before)
})

test('Joining verdicts keeps the chosen API and both recovery destinations, including when detached', () => {
  const d = init100(example('inspection').definition)
  const job = d.nodes.collect
  job.route = { mode: 'next', next: 'normal', connection_id: 'alarm', empty: 'review', fail: 'record' }
  judge100(job, 'normal', 'record')
  assert.equal(job.route.connection_id, 'alarm')
  control100(d, 'collect', 'normal', 'other')
  assert.deepEqual(job.route, {
    mode: 'next',
    next: 'normal',
    connection_id: 'alarm',
    empty: 'review',
    fail: 'record',
  })
  judge100(job, 'normal', '')
  control100(d, 'collect', '', 'match0')
  assert.deepEqual(job.route, {
    mode: 'next',
    next: '',
    connection_id: 'alarm',
    empty: 'review',
    fail: 'record',
  })
  judge100(job, 'normal', 'record')
  control100(d, 'collect', 'normal', 'fail')
  assert.equal(job.route.judge, true)
  assert.equal(job.route.otherwise, 'record')
  assert.equal(job.route.fail, 'normal')
})

test('A confirmed zero-row result skips the repeating call, unlike a missing or failed source', () => {
  const { definition, ops } = example('rooms')
  const d = init100(definition)
  const p = plan(d, ops)
  assert.deepEqual(pathIssues(p), [])
  const trace = simulatePath(p, { find: { outcome: 'empty' }, check: { outcome: 'fail' } })
  assert.equal(trace.block, '')
  assert.equal(trace.success, true)
  assert.deepEqual(trace.order, ['find', 'check'])
  assert.equal(trace.jobs.check.result, 'empty')
  assert.equal(trace.jobs.check.count, 0)
  assert.equal(trace.jobs.check.skipped, true)
  assert.match(trace.reason, /0건으로 API 호출 생략/)
  assert.match(trace.jobs.check.inputs.join(' '), /0건/)
  assert.equal(simulatePath(p).jobs.check.result, 'ok')
  control100(d, 'find', 'check', 'fail')
  assert.equal(simulatePath(plan(d, ops), { find: { outcome: 'fail' } }).block, 'check')
  d.nodes.check.api_connections[0].inputs.room_id.result.mode = 'one'
  assert.equal(simulatePath(plan(d, ops), { find: { outcome: 'empty' } }).block, 'check')
})

test('Regrouping cannot discard stage guidance, including a stage called 업무 수행', () => {
  for (const field of ['instructions', 'description']) {
    const { definition } = example('shift')
    Object.assign(definition.nodes.response, {
      [field]: '현장을 확인하고 기록하세요.',
      name: '업무 수행',
    })
    const d = init100(definition)
    const original = structuredClone(d)
    const jobs = d.nodes.response.children
    for (const label of ['새 구성', '']) {
      assert.throws(() => membership100(d, jobs, label), /단계/)
      assert.deepEqual(d, original)
    }
    assert.ok(!d.nodes.response.loose100)
    renameGroup100(d, 'response', '확인 지침')
    d.canvas100.xy[jobs[0]] = { x: 71, y: 147 }
    compile100(d)
    assert.equal(d.nodes.response.name, '확인 지침')
    assert.equal(d.nodes.response[field], definition.nodes.response[field])
    assert.deepEqual(d.nodes.response.children, definition.nodes.response.children)
  }
})

test('Moving and regrouping a legacy scalar chain preserves its implicit policy', () => {
  const { definition, ops } = example('equipment')
  const a = definition.nodes.find.api_connections[0]
  a.filters = [{ field: 'items[].eqId', op: 'eq', value: 'EQ-0007' }]
  definition.nodes.check.api_connections[0].inputs.eq_id.result.mode = 'one'
  const d = init100(definition)
  const list = () => outline(d).jobs.map((j) => j.node)
  assert.equal(d.nodes.find.route, undefined)
  assert.deepEqual(successors100(list()).get('find'), ['check'])
  d.nodes.find.name = '조회 대상'
  d.canvas100.xy.find = { x: 399, y: 414 }
  membership100(d, ['find', 'check'], '설비 확인')
  compile100(d)
  assert.deepEqual(pathIssues(plan(d, ops)), [])
  assert.equal(d.nodes.find.route, undefined)
  assert.equal(d.nodes.check.route, undefined)
  assert.deepEqual(
    list().map((n) => n.id),
    ['find', 'check'],
  )
  assert.deepEqual(d.nodes.check.api_connections, definition.nodes.check.api_connections)
  assert.throws(() => control100(structuredClone(d), 'check', 'find'), /순환/)
  assert.deepEqual(simulatePath(plan(d, ops)).order, ['find', 'check'])
  const newTask = add100(d, '다른 작업')
  compile100(d)
  assert.deepEqual(successors100(list()).get('check'), [])
  assert.equal(d.nodes.find.route, undefined)
  assert.equal(d.nodes[newTask].route.mode, 'end')
  control100(d, 'check', newTask)
  compile100(d)
  assert.deepEqual(pathIssues(plan(d, ops)), [])
  assert.equal(d.nodes.find.route, undefined)
  assert.equal(d.nodes.check.route.next, newTask)
})

test('Implicit edges expose editable outcomes without altering the validation policy', () => {
  const { definition, ops } = example('rooms')
  const d = init100(definition)
  const p = plan(d, ops)
  const rows = graph(p).byJob.find.job.exits
  assert.deepEqual(
    rows.map((e) => [e.id, e.to]),
    [
      ['ok', 'check'],
      ['empty', 'check'],
      ['fail', ''],
    ],
  )
  assert.deepEqual(
    stepsOut(p, 'find').map((e) => e.id),
    ['ok'],
  )
  const key = add100(d, '조회 후 확인')
  control100(d, 'find', key, ['ok'])
  assert.equal(d.nodes.find.route.next, key)
  assert.equal(d.nodes.find.route.empty, 'check')
  assert.equal(d.nodes.find.route.fail, '')
  assert.deepEqual(
    stepsOut(plan(d, ops), 'find').map((e) => [e.id, e.to]),
    [
      ['ok', key],
      ['empty', 'check'],
      ['fail', ''],
    ],
  )
})

test('An unfinished legacy stage stays in the structured editor until it has a task', () => {
  const { definition: d } = example('equipment')
  const jobs = outline(d).jobs
  assert.equal(canRoute(d, jobs), true)
  d.nodes.root.children.push('t_unfinished')
  d.nodes.t_unfinished = {
    type: 't',
    parent: 'root',
    id: 't_unfinished',
    name: '인계',
    instructions: '기존 기록 유지',
    children: [],
  }
  assert.equal(canRoute(d, outline(d).jobs), false)
  assert.equal(canRoute(blank100(d), []), true)
})

test('110 · a new recipient follows success only, including the last task', () => {
  const {
    d,
    ids: [start, next, failed],
  } = prep(3)
  const p = plan(d)
  d.nodes[start].route = { mode: 'next', next, empty: next, fail: failed, connection_id: 'source' }
  const consumer = insertRecipient(d, p, start)
  assert.deepEqual(d.nodes[start].route, {
    mode: 'next',
    next: consumer,
    empty: next,
    fail: failed,
    connection_id: 'source',
  })
  assert.equal(d.nodes[consumer].route.next, next)
  const atEnd = insertRecipient(d, p, next)
  assert.equal(d.nodes[next].route.next, atEnd)
  assert.equal(d.nodes[atEnd].route.mode, 'end')
  compile100(d)
  assert.equal(d.nodes[start].route.empty, next)
  assert.equal(d.nodes[next].route.next, atEnd)
})

test('110 · forwarding to a new task never guesses a branch or drops a fallback', () => {
  const {
    d,
    ids: [start, yes, no],
  } = prep(3)
  judge100(d.nodes[start], yes, no)
  const p = plan(d)
  const before = structuredClone(d)
  assert.throws(() => insertRecipient(d, p, start), /분기/)
  assert.deepEqual(d, before)
  const legacy = blank('EMS')
  const model = project(outline(legacy), [])
  const id = model.steps[0].key
  legacy.nodes[id].route = { mode: 'end' }
  const added = insertRecipient(legacy, model, id)
  assert.equal(legacy.nodes[id].route.next, added)
  assert.equal(legacy.nodes[added].route.mode, 'end')
})

test('Shared graph keeps the chain in stage columns, with a side connector between stages', () => {
  const {
    d,
    ids: [a, b, c],
  } = prep(3)
  control100(d, a, b)
  control100(d, b, c)
  membership100(d, [a, b], '자료 준비')
  membership100(d, [c], '보고서')
  const p = plan(d)
  const f = graph(p),
    groups = stageGroups100(p)
  const sizes = { [a]: { w: 317, h: 182 }, [b]: { w: 317, h: 182 }, [c]: { w: 317, h: 204 } }
  const opts = { f, groups, cardFlow: true, sizes, available: 753 }
  const wide = geometry100(opts)
  assert.equal(wide.blocks.length, 2)
  assert.equal(wide.rects[a].w, 317)
  assert.equal(wide.rects[b].y, wide.rects[a].y + 182 + 23)
  assert.equal(wide.rects[a].y, wide.rects[c].y)
  assert.equal(overlaps(...wide.blocks), false)
  const [down, across] = placeLines100(wide)
  assert.equal(down.route.end.y, wide.rects[b].y)
  assert.equal(down.route.points.length, 2)
  assert.equal(wide.blocks[0].w, 335)
  assert.equal(wide.blocks[0].h, 41 + 182 + 23 + 182 + 12)
  assert.equal(across.e.side, true)
  assert.equal(across.route.start.x, wide.rects[b].x + 317)
  assert.equal(across.route.start.y, wide.rects[b].y + 91)
  assert.equal(across.route.end.x, wide.rects[c].x)
  assert.equal(across.route.end.y, wide.rects[c].y + 102)
  // A width-only React Flow resize can keep the previous measured height.
  const resized = geometry100({ ...opts, available: 817 })
  assert.equal(resized.rects[b].y - resized.rects[a].y, 182 + 23)
  const narrow = geometry100({ ...opts, available: 560 })
  assert.equal(narrow.rects[a].x, narrow.rects[c].x)
  assert.ok(narrow.rects[c].y > narrow.rects[b].y)
  routeCheck(narrow)
  const xy = { [a]: { x: 36, y: 92, w: 330 } }
  const custom = geometry100({ ...opts, xy })
  assert.equal(custom.rects[a].x, 36)
  assert.equal(custom.rects[a].w, 330)
  assert.equal(
    custom.shown.some((e) => e.side),
    false,
  )
  routeCheck(custom)
})
