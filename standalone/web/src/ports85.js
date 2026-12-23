import { matchedRows, resultIds } from './api87/lineage.js'
import { sensitive } from './graph89/wires.js'
// The shared input contract identifies a source with both task and connection IDs.
// Row order alone is not an edge. Identical connection IDs in other tasks are allowed.
export function portLinks85(rows) {
  const sent = rows.map(() => []),
    received = rows.map(() => [])
  const byTask = new Map()
  rows.forEach(({ task, call, inputs }, i) => {
    for (const [name, source] of Object.entries(inputs || {})) {
      const ref = source?.result
      if (!ref) continue
      const from = byTask.get(ref.job_id)?.get(ref.connection_id)
      if (from === undefined) continue
      const link = { from, to: i, field: ref.field, name }
      sent[from].push(link)
      received[i].push(link)
    }
    if (!byTask.has(task)) byTask.set(task, new Map())
    byTask.get(task).set(call, i)
  })
  return { sent, received }
}
// For a non-adjacent or shared input, identify all providers/recipients explicitly.
function references(links, dir, adjacent) {
  const ids = [...new Set(links.map((l) => l[dir]))]
  return !ids.length || (ids.length === 1 && ids[0] === adjacent)
    ? ''
    : ids.map((n) => n + 1).join('·') + '번'
}
export function ordering85(calls, task) {
  const { sent, received } = portLinks85(calls.map((c) => ({ task, call: c.l.id, inputs: c.l.inputs })))
  return calls.map((c, i) => ({
    from: references(received[i], 'from', i - 1),
    to: references(sent[i], 'to', i + 1),
    incoming: received[i],
    outgoing: sent[i],
  }))
}
export function transfers85(rows, def) {
  const ports = rows.map((c) => {
    const api = def.nodes[c.key]?.api_connections?.find(
      (a) => a.id === c.id && a.operation_id === c.operation_id && a.version === c.version,
    )
    return { task: c.key, call: c.id, inputs: api?.inputs, pinned: !!api }
  })
  const { sent } = portLinks85(ports)
  return sent.map((group, i) => {
    if (!ports[i].pinned) return []
    const actual = group.flatMap(({ field, to, name }) => {
      const c = rows[to]
      const label = c.input_labels?.[name] || name
      if (sensitive.test([field, rows[i].field_labels?.[field], name, label].join(' '))) return []
      const ids = resultIds(rows[i], field)
      const values = (c.requests || [])
        .filter((q) => matchedRows(q, name, ids).length)
        .map((q) => q.values[name])
      return values.length ? [{ to, field: label, values, title: c.name }] : []
    })
    const showDest = !!references(actual, 'to', i + 1)
    return actual.map(({ to, field, values, title }) => ({
      field,
      values,
      title,
      dest: showDest ? to + 1 + '번 ' + title : '',
    }))
  })
}
