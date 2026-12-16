// Keep legible labels on a bounded neighbourhood. The picker and inspector expose
// every occurrence, even when an operation is repeated or outside the frame.
export function orbit(i, total) {
  if (total === 0) return [50, 45]
  if (total === 1) return [50, 7]
  const angle = (2 * Math.PI * i) / total - Math.PI / 2
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [50 + c * 46, 47 + s * 45, 50 + c * 47, 47 + s * 46]
}
export const spread = (i, n, start = 4, end = 88) =>
  n < 2 ? (start + end) / 2 : start + ((end - start) * i) / (n - 1)
export function sector(rows, focus, size = 7) {
  const center = Math.max(0, rows.indexOf(focus))
  const offset = Math.floor(center / size) * size
  return { shown: rows.slice(offset, offset + size), count: rows.length, offset }
}
export function components(edges) {
  const neighbours = new Map()
  for (const { from, to } of edges) {
    if (!neighbours.has(from)) neighbours.set(from, new Set())
    if (!neighbours.has(to)) neighbours.set(to, new Set())
    neighbours.get(from).add(to)
    neighbours.get(to).add(from)
  }
  const seen = new Set(),
    groups = []
  for (const id of neighbours.keys()) {
    if (seen.has(id)) continue
    seen.add(id)
    const q = [id]
    for (let i = 0; i < q.length; i++)
      for (const key of neighbours.get(q[i])) {
        if (!seen.has(key)) {
          seen.add(key)
          q.push(key)
        }
      }
    groups.push(q)
  }
  return groups
}
