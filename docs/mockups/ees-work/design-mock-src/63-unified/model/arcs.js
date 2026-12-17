// Place the few value edges incident on a selected job. Longer paths get first
// choice of the outer lanes. Score sampled curves against the node glyphs,
// captions and previously placed paths; the model does not depend on geometry.
const point = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
const ends = (a, b, r) => point(a, b, r / Math.max(0.01, distance(a, b)))
const pixels = (v) => v.x.toFixed(1) + ' ' + v.y.toFixed(1)
function candidate(from, to, height) {
  const d = distance(from, to) || 1
  const control = {
    x: (from.x + to.x) * 0.5 + ((to.y - from.y) * height) / d,
    y: (from.y + to.y) * 0.5 - ((to.x - from.x) * height) / d,
  }
  const a = ends(from, control, from.size * 0.55 + 1)
  const b = ends(to, control, to.size * 0.55 + 7)
  const points = Array.from({ length: 35 }, (_, i) => {
    const f = i / 34
    return point(point(a, control, f), point(control, b, f), f)
  })
  return { points, svg: 'M ' + pixels(a) + ' Q ' + pixels(control) + ' ' + pixels(b) }
}
const clearance = (v, el) => Math.max(Math.abs(v.x - el.x) - el.rx, Math.abs(v.y - el.y) - el.ry)
function boxes(node, frame) {
  const { size, x, y, kind } = node
  const label = (node.position?.order || '') + node.name
  const w = Math.min(frame.w * (frame.compact ? 0.31 : kind === 'root' ? 0.25 : 0.185), label.length * 14)
  const line = Math.min(3, Math.max(1, Math.ceil((label.length * 11.7) / w)))
  return [
    { x, y, rx: size * 0.52 + 3, ry: size * 0.52 + 3 },
    { x, y: y + size * 0.5 + 7 + 9 * line, rx: w * 0.5 + 1, ry: 10 * line },
  ]
}
function weight(points, obstacles, previous, frame) {
  let score = 0
  for (const p of points) {
    const border = Math.min(p.x, p.y, frame.w - p.x, frame.h - p.y)
    if (border < 4) score += 180 + (4 - border) * 10
    for (const box of obstacles) {
      const away = clearance(p, box)
      if (away < 0) score += 80 - away * 3
      else if (away < 5) score += 5 - away
    }
    for (const path of previous) {
      let nearest = 625
      for (const q of path) {
        const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2
        if (d < nearest) nearest = d
      }
      if (nearest < 144) score += 0.18 * (144 - nearest)
    }
  }
  return score
}
export function valueArcs(frame) {
  const byKey = new Map(frame.nodes.map((n) => [n.key, n]))
  const inputs = frame.edges
    .filter((e) => e.kind === 'binding')
    .map((e) => {
      const a = byKey.get(e.source),
        b = byKey.get(e.target)
      return { e, a, b, d: distance(a, b) }
    })
    .sort((a, b) => b.d - a.d)
  if (!inputs.length || frame.w < 1 || frame.h < 1) return {}
  const cells = frame.nodes.map((n) => [n, ...boxes(n, frame)])
  const result = {},
    prior = []
  for (const { e, a, b, d } of inputs) {
    const obstacles = cells.flatMap(([n, icon, label]) => (n === a || n === b ? [label] : [icon, label]))
    const sign = b.x > a.x ? 1 : -1
    const steps = [0.24, 0.34, 0.155, 0.1, 0.44, 0.06, -0.18, -0.32, 0.53, -0.43, 0.68, -0.57, 0.8, -0.71]
    let best,
      score = Infinity
    for (const [j, t] of steps.entries()) {
      const path = candidate(a, b, d * t * sign)
      const cost = weight(path.points, obstacles, prior, frame) + j * 0.88 + Math.abs(t) * 7
      if (cost < score) {
        score = cost
        best = path
      }
      if (cost < 2) break
    }
    result[e.key] = best.svg
    prior.push(best.points)
  }
  return result
}
