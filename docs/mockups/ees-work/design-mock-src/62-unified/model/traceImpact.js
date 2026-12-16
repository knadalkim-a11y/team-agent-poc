import { nextUses } from './model.js'

// Work inside one published procedure at a time. A shared API or a matching
// field key never implies that one procedure supplied another one's value.
function procedureTrace(graph, id, direct) {
  const proc = graph.index[id]
  const roots = [...new Set(direct.map((r) => r.from))]
  const levels = new Map(roots.map((j) => [j.id, 0]))
  const queue = []
  const links = direct.map((r) => ({ ...r, depth: 1 }))
  const add = (job, depth) => {
    if (levels.has(job.id)) return
    levels.set(job.id, depth)
    queue.push(job)
  }
  for (const r of direct) add(r.to, 1)
  for (const current of queue) {
    const depth = levels.get(current.id) + 1
    for (const ref of nextUses(proc.jobs, current)) {
      if (levels.get(ref.to.id) === 0) continue
      links.push({ ...ref, depth })
      add(ref.to, depth)
    }
  }
  const columns = [roots]
  for (const job of queue) {
    const d = levels.get(job.id)
    if (!columns[d]) columns[d] = []
    columns[d].push(job)
  }
  const targets = queue.filter((j) => levels.get(j.id) === 1)
  return { proc, columns, links, roots, targets, direct, review: queue.filter((j) => levels.get(j.id) > 1) }
}
export function traceImpact(graph, field) {
  const byProc = new Map()
  for (const row of field.connections) {
    const id = row.from.procedure
    if (!byProc.has(id)) byProc.set(id, [])
    byProc.get(id).push(row)
  }
  const cases = [...byProc].map(([id, rows]) => procedureTrace(graph, id, rows))
  return {
    field,
    cases,
    inputs: field.connections.length,
    direct: cases.reduce((n, c) => n + c.targets.length, 0),
    review: cases.reduce((n, c) => n + c.review.length, 0),
  }
}
