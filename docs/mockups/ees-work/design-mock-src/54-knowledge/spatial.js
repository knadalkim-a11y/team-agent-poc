// A small, deterministic stress layout for a visible neighbourhood. The large
// catalogue is reduced to groups before this function is called. Do not run
// all-pairs layout on the entire organisation.
const cache = new Map()
export function arrange(nodes, edges) {
  const ids = nodes.map((n) => n.id)
  const structural = edges.filter((e) => e.kind !== 'binding')
  const key = ids.join(',') + '|' + structural.map((e) => e.id).join(',')
  if (cache.has(key)) return cache.get(key)
  if (!nodes.length) return {}
  if (nodes.length > 56) throw new Error('Select an area before drawing this many nodes.')
  const N = nodes.length
  const lookup = new Map(ids.map((id, i) => [id, i]))
  const links = structural
    .map((e) => [lookup.get(e.source), lookup.get(e.target)])
    .filter(([a, b]) => a != null && b != null)
  const d = ids.map((_, a) => ids.map((_, b) => (a === b ? 0 : Infinity)))
  const degree = new Array(N).fill(0)
  for (const [a, b] of links) {
    d[a][b] = d[b][a] = 1
    degree[a]++
    degree[b]++
  }
  for (let m = 0; m < N; m++)
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) d[i][j] = Math.min(d[i][j], d[i][m] + d[m][j])
  const mass = nodes.map((n, i) => degree[i] + (n.kind === 'proc' ? 0.35 : 0))
  const main = mass.indexOf(Math.max(...mass))
  const weights = nodes.map((n) => ({ field: 0.11, api: 0.15, proc: 0.192, system: 0.16 })[n.kind] || 0.14)
  // Classical scaling of the shortest path metric gives a stable, meaningful
  // initial orientation. Pull apart nodes with identical neighbourhoods.
  const squared = d.map((row) => row.map((distance) => Math.min(6, distance) ** 2))
  const means = squared.map((row) => row.reduce((a, b) => a + b, 0) / N)
  const mean = means.reduce((a, b) => a + b, 0) / N
  const m = squared.map((row, i) => row.map((v, j) => -0.5 * (v - means[i] - means[j] + mean)))
  function eigen(seed, prev) {
    let v = nodes.map((_, i) => Math.sin(i * 2.221 + seed))
    for (let pass = 0; pass < 28; pass++) {
      const next = m.map((row) => row.reduce((a, k, j) => a + k * v[j], 0))
      if (prev) {
        const proj = next.reduce((a, b, i) => a + b * prev[i], 0)
        for (let i = 0; i < N; i++) next[i] -= proj * prev[i]
      }
      const norm = Math.hypot(...next) || 1
      v = next.map((k) => k / norm)
    }
    return v
  }
  const x = eigen(2),
    y = eigen(7, x)
  const pts = nodes.map((_, i) => ({
    x: x[i] * Math.sqrt(N) * 0.82 + Math.cos(i * 2.4) * 0.18,
    y: y[i] * Math.sqrt(N) * 0.66 + Math.sin(i * 2.4) * 0.18,
  }))
  const sw = 1.27,
    sh = 0.97
  const minDist = Math.min(1.1, Math.sqrt(31 / N))
  const stretch = Math.max(0.45, Math.min(0.75, Math.sqrt(8 / N)))
  const center = degree[main] > 2
  for (let step = 0; step < 190; step++) {
    const dx = new Float64Array(N),
      dy = new Float64Array(N)
    const alpha = (1 - step / 195) ** 0.48
    for (let i = 0; i < N; i++) {
      const a = pts[i]
      for (let j = i + 1; j < N; j++) {
        const b = pts[j],
          vx = a.x - b.x,
          vy = a.y - b.y
        const length = Math.sqrt(vx * vx + vy * vy) || 0.001
        const gap = (weights[i] + weights[j] + 0.105) * minDist
        const limit = d[i][j]
        const desired =
          (limit === 1 ? stretch * 0.97 : stretch * Math.min(4.6, limit) * 0.88) *
          (limit === 1 && [nodes[i].kind, nodes[j].kind].includes('field') ? 0.82 : 1)
        const diff = desired - length
        let f = (limit === 1 ? 0.16 : limit < 4 ? 0.02 : 0.006) * diff
        if (length < gap) f += 0.34 * (gap - length)
        f += 0.00135 / (length * length + 0.01)
        f = f / length
        dx[i] += vx * f
        dy[i] += vy * f
        dx[j] -= vx * f
        dy[j] -= vy * f
      }
      if (i === main && center) {
        dx[i] -= a.x * 0.52
        dy[i] -= a.y * 0.52
      }
    }
    if (step > 48)
      for (const [i, j] of links) {
        const a = pts[i],
          b = pts[j],
          x = b.x - a.x,
          y = b.y - a.y,
          den = x * x + y * y || 1
        for (let k = 0; k < N; k++) {
          if (k === i || k === j) continue
          const c = pts[k],
            t = ((c.x - a.x) * x + (c.y - a.y) * y) / den
          if (t < 0.07 || t > 0.93) continue
          const vx = c.x - a.x - x * t,
            vy = c.y - a.y - y * t
          const gap = weights[k] + 0.045
          if (vx * vx + vy * vy > gap * gap) continue
          const dist = Math.sqrt(vx * vx + vy * vy) || 0.001
          const f = ((gap - dist) * 0.16) / dist
          dx[k] += vx * f
          dy[k] += vy * f
          dx[i] -= vx * f * (1 - t)
          dy[i] -= vy * f * (1 - t)
          dx[j] -= vx * f * t
          dy[j] -= vy * f * t
        }
      }
    for (let i = 0; i < N; i++) {
      const p = pts[i]
      p.x = Math.max(-sw, Math.min(sw, p.x + dx[i] * alpha))
      p.y = Math.max(-sh, Math.min(sh, p.y + dy[i] * alpha))
    }
  }
  const range = (axis) => {
    const values = pts.map((p) => p[axis])
    const max = Math.max(...values),
      min = Math.min(...values)
    return (v) => (max - min < 0.01 ? 0.5 : (v - min) / (max - min))
  }
  const xx = range('x'),
    yy = range('y')
  const out = Object.fromEntries(pts.map(({ x, y }, i) => [ids[i], [xx(x), yy(y)]]))
  if (cache.size > 42) cache.delete(cache.keys().next().value)
  cache.set(key, out)
  return out
}
