import test from 'node:test'
import assert from 'node:assert/strict'
import { graphSnapshot, address } from './knowledge.js'
import { overviewIds, procInfo, byId, scopeRows, focusData, projection } from './atlasModel.js'
import { atlasLayout } from './atlasLayout.js'
import { parseBoard } from './navigation.js'

test('The overview projects reviewed subject roles and published handoffs independently', () => {
  const rows = scopeRows('featured')
  assert.equal(rows.length, 14)
  const overview = projection(rows)
  assert.equal(overview.inside.length, 12)
  assert.equal(overview.outgoing.length, 2)
  assert.equal(overview.incoming.length, 0)
  for (const [w, h] of [
    [1120, 675],
    [640, 550],
    [390, 560],
    [320, 360],
  ]) {
    const { nodes, links } = atlasLayout({ rows, featured: true }, w, h)
    assert.equal(nodes.length, rows.length + 2)
    assert.equal(links.filter((l) => l.r).length, 12)
    assert.deepEqual(
      links
        .filter((l) => l.role)
        .map((l) => l.b)
        .sort(),
      [...overviewIds].sort(),
    )
    for (const l of links.filter((l) => l.role)) {
      const id = nodes.find((n) => n.id === l.a).key
      assert.ok(
        procInfo[l.b].roles.some((t) => t.role === l.role && t.id === id && t.status === 'reviewed'),
      )
    }
  }
  for (const roleLens of ['equipment', 'jig']) {
    const relevant = scopeRows('all', { subject: roleLens, reviewed: true })
    const { nodes, links } = atlasLayout({ rows: relevant, roleLens }, 800, 620)
    assert.equal(nodes.length, 9)
    assert.equal(links.filter((l) => l.role).length, 8)
  }
  assert.deepEqual(parseBoard('atlas', 'featured', 'ems1', 'work006'), [
    'atlas',
    'featured',
    'ems1',
    'work006',
  ])
  assert.deepEqual(parseBoard('atlas', 'featured', 'ems1', 'work009'), ['atlas', 'featured'])
})

test('Purpose filters and stored edges resolve to the same standard without merging two workflows', () => {
  const { edges } = graphSnapshot()
  for (const p of [byId.work006, byId.work014]) {
    const links = edges.filter((e) => e.source === address.procedure(p))
    const goals = links.filter((e) => e.relation === 'CLASSIFIED_AS')
    assert.equal(goals.length, 3)
    assert.deepEqual(
      goals.filter((e) => e.primary).map((e) => e.target),
      ['purpose:ops'],
    )
    for (const goal of ['setup', 'ops', 'incident']) {
      assert.ok(goals.some((e) => e.target === 'purpose:' + goal))
      assert.ok(scopeRows('featured', { goal }).includes(p))
    }
    assert.equal(links.filter((e) => e.relation === 'IMPLEMENTS').length, 1)
  }
  assert.equal(byId.work006.standardId, byId.work014.standardId)
  assert.notEqual(byId.work006.sampleTargetId, byId.work014.sampleTargetId)
  assert.ok(!focusData('work006', 2).around.has('work014'))
})

test('Directional expansion prevents a shared destination from implying a causal path', () => {
  const all = focusData('regular', 2)
  assert.deepEqual([...all.related], ['incident'])
  assert.deepEqual([...focusData('regular', 2, 'after').around.keys()], ['regular', 'analysis'])
  assert.deepEqual([...focusData('regular', 2, 'before').around.keys()], ['regular'])
  for (const key of ['before', 'after']) {
    for (const p of Object.values(byId)) {
      const view = focusData(p.id, 2, key)
      const layout = atlasLayout({ focus: p.id, direction: key, rows: view.rows, hops: 2 }, 880, 550)
      assert.deepEqual(new Set(layout.nodes.map((n) => n.id)), new Set(view.around.keys()))
      for (const edge of layout.links) {
        const d = view.around.get(edge.b) - view.around.get(edge.a)
        assert.equal(d, key === 'after' ? 1 : -1)
      }
    }
  }
})
