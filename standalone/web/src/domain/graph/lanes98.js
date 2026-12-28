// Horizontal tracks are intervals, not a special template for a number of jobs.
// Layers consume incoming tracks once and reserve space only while a branch is open.
import { slotFor, beforeSlot } from './edit98.js'
const uid = (xs) => [...new Set(xs)]
function groups(f, job) {
  const routes = new Map()
  for (const edge of job.exits) {
    const next = f.byJob[edge.to]
    const key = next && next.m > f.byJob[job.id].m ? edge.to : ''
    if (!routes.has(key)) routes.set(key, [])
    routes.get(key).push(edge)
  }
  const path = [...routes].map(([to, edges]) => ({
    job,
    to,
    edges,
    slot: slotFor(job, edges),
    key: job.id + '/' + edges.map((e) => e.id).join('+'),
  }))
  if (!path.length) path.push({ job, to: '', edges: [], slot: slotFor(job), key: job.id + '/finish' })
  return path.sort((a, b) => (f.byJob[a.to]?.m ?? Infinity) - (f.byJob[b.to]?.m ?? Infinity))
}
function layers(f) {
  const distances = new Map(),
    active = new Set([f.jobs[0]?.job.id]),
    levels = [],
    missing = []
  for (const entry of f.stages) {
    let start = levels.length
    for (const job of entry.stage.jobs) {
      if (!active.has(job.id)) {
        missing.push(job)
        continue
      }
      const index = Math.max(start, distances.get(job.id) || 0)
      const paths = groups(f, job)
      const item = {
        entry,
        job,
        index,
        paths,
        outs: paths.filter((x) => x.to),
        stop: paths.find((x) => !x.to),
        in: [],
      }
      if (!levels[index]) levels[index] = { index, entry, nodes: [] }
      levels[index].nodes.push(item)
      for (const { to } of item.outs) {
        active.add(to)
        distances.set(to, Math.max(index + 1, distances.get(to) || 0))
      }
    }
  }
  return { levels, missing }
}
export function lanePlan(f) {
  const { levels, missing } = layers(f)
  const byId = new Map(levels.flatMap((row) => row.nodes.map((node) => [node.job.id, node])))
  // A boundary can be reused after any join. Constraints are lower bounds,
  // so a later independent split doesn't multiply the width of earlier splits.
  const bounds = []
  function point() {
    const b = { at: 0, next: new Set(), degree: 0 }
    bounds.push(b)
    return b
  }
  const start = point(),
    end = point()
  function slot(lo, hi) {
    if (!lo.next.has(hi)) {
      lo.next.add(hi)
      hi.degree++
    }
    return { lo, hi }
  }
  const whole = slot(start, end)
  let pending = []
  for (const row of levels) {
    const ready = new Set(row.nodes.map((n) => n.job.id))
    // Tokens leading to the same job may be separated by a longer bypass.
    // Keep that bypass clear and assign a distinct height to overlapping joins.
    const ports = []
    for (const n of row.nodes) {
      const k = n.job.id
      const own = pending.filter((t) => t.to === k)
      n.in = own
      const runs = []
      for (const token of own) {
        if (runs.length && runs.at(-1).hi === token.span.lo) runs.at(-1).hi = token.span.hi
        else runs.push({ ...token.span })
      }
      const alone = row.nodes.length === 1 && pending.every((t) => t.to === k)
      n.span = alone || !runs.length ? whole : runs[0]
      const parents = uid(n.job.incoming.filter((e) => byId.has(e.from)).map((e) => e.from))
      n.join = parents.length > 1
      n.parents = parents
      n.joinSlot = beforeSlot(n.job)
      if (n.join) {
        const left = pending.indexOf(own[0]),
          right = pending.indexOf(own.at(-1))
        n.tier = 0
        while (ports.some((p) => p.y === n.tier && p.a <= right && p.b >= left)) n.tier++
        ports.push({ a: left, b: right, y: n.tier })
      }
    }
    row.joinBands = ports.length ? Math.max(...ports.map((p) => p.y)) + 1 : 0
    const held = pending.filter((x) => !ready.has(x.to))
    for (const n of row.nodes) {
      // A decision sharing a destination with a neighboring long path can feed
      // it directly. The remaining outcome stays in its original vertical lane.
      const arms = [...n.outs]
      if (arms.length === 2) {
        const candidate = arms.find(
          (t) =>
            byId.get(t.to)?.index === row.index + 1 &&
            held.some(
              (x) => x.to === t.to && !x.side && (x.span.lo === n.span.hi || x.span.hi === n.span.lo),
            ),
        )
        if (candidate) {
          const neighbor = held.find(
            (x) =>
              x.to === candidate.to && !x.side && (x.span.lo === n.span.hi || x.span.hi === n.span.lo),
          )
          if (neighbor) {
            n.bridge = candidate
            candidate.side = neighbor
            neighbor.side = candidate
            candidate.span = neighbor.span
            arms.splice(arms.indexOf(candidate), 1)
          }
        }
      }
      n.lines = arms
      const cuts = [n.span.lo, ...Array.from({ length: Math.max(0, arms.length - 1) }, point), n.span.hi]
      arms.forEach((a, i) => {
        a.span = slot(cuts[i], cuts[i + 1])
      })
      n.fork = arms.length > 1
      n.decision = n.job.exits.some((x) => x.judge || x.kind === 'match') || n.outs.length > 1
    }
    const updated = []
    for (const t of pending) {
      if (!ready.has(t.to)) updated.push(t)
      else {
        const item = byId.get(t.to)
        if (item.in[0] === t) updated.push(...item.lines)
      }
    }
    if (!row.index) updated.push(...row.nodes[0].lines)
    pending = updated
    row.fork = row.nodes.some((n) => n.fork)
    row.bridge = row.nodes.some((n) => n.bridge)
  }
  const queue = bounds.filter((b) => !b.degree)
  for (const a of queue)
    for (const b of a.next) {
      b.at = Math.max(b.at, a.at + 1)
      if (!--b.degree) queue.push(b)
    }
  const count = Math.max(1, end.at)
  const parties = f.stages.map((entry) => ({
    entry,
    rows: levels.filter((r) => r.entry === entry),
    islands: missing.filter((j) => f.byJob[j.id].stage === entry.stage),
  }))
  // Give heads and merge labels their own strip so the stage title is never
  // mistaken for the horizontal bar of a decision.
  for (const [i, group] of parties.entries()) {
    const before = parties[i - 1]?.rows.at(-1),
      first = group.rows[0]
    if (!before || !first) continue
    if (before.nodes.length === 1 && before.fork && before.nodes[0].span === whole && !before.bridge) {
      before.defer = true
      group.start = before
    }
    if (first.nodes.length === 1 && first.nodes[0].join && !before.bridge) {
      first.early = true
      parties[i - 1].end = first
    }
  }
  // Label long bypass tracks on a free row, away from branch and join bars.
  for (const n of byId.values())
    for (const a of n.lines) {
      const t = byId.get(a.to)
      if (!t || a.side || t.index - n.index < 2) continue
      const y = Math.floor((t.index + n.index) / 2)
      const row = levels[y]
      if (!row || row.nodes.some((v) => v.span.lo.at < a.span.hi.at && v.span.hi.at > a.span.lo.at))
        continue
      if (t.index - n.index === 2 && !row.nodes.some((v) => v.job.apis.length >= 1)) continue
      ;(row.bypass ??= []).push(a)
    }
  return { levels, byId, parties, count, missing }
}
export function trackStyle(span) {
  return { gridColumn: span.lo.at + 1 + ' / ' + (span.hi.at + 1), gridRow: 1 }
}
export function mid(span) {
  return (span.lo.at + span.hi.at) / 2
}
export function inspectPlan(plan) {
  const errors = []
  for (const row of plan.levels) {
    for (const cur of row.nodes) {
      const { lo, hi } = cur.span
      if (hi.at <= lo.at) errors.push('invalid span ' + cur.job.id)
      for (const other of row.nodes)
        if (other !== cur && other.span.lo.at < hi.at && other.span.hi.at > lo.at)
          errors.push('jobs overlap ' + cur.job.id)
      for (const token of cur.in)
        if (!token.side && token.to !== cur.job.id) errors.push('invalid destination ' + cur.job.id)
    }
  }
  return errors
}
