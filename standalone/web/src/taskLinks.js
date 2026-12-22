const fieldKey = (edge) => JSON.stringify([(edge.sourceCall || edge.from).id, edge.origin.path])

// Assign colors before narrowing the selection. Give the busiest call the
// first distinct colors, and keep them when switching between calls.
function jobFields(job) {
  const fields = new Map()
  const degree = (use) => use.sources.length + use.targets.length
  const calls = job.uses ? [...job.uses].sort((a, b) => degree(b) - degree(a)) : [job]
  for (const use of calls) {
    for (const edge of [...use.sources, ...use.targets]) {
      const key = fieldKey(edge)
      if (!fields.has(key)) {
        fields.set(key, {
          key,
          color: fields.size % 8,
          name: edge.origin.label || edge.origin.path,
          path: edge.origin.path,
          source: edge.from,
        })
      }
    }
  }
  return fields
}

// Only model.js's validated bindings carry data. On the overview use the
// job's cross-job edges. One selected call also has edges within its job.
export function taskLinks(job, { call, field } = {}, expanded = false) {
  const active = call && (job?.uses || [job]).find((use) => use?.op && use.id === call)
  const focus = (expanded && active) || job
  const fields = job ? jobFields(job) : new Map()
  const endpoints = new Map()
  if (focus) {
    for (const edge of [...focus.sources, ...focus.targets]) {
      const incoming = edge.to === focus
      const source = edge.sourceCall || edge.from
      const target = edge.targetCall || edge.to
      const near = incoming ? target : source
      if (active && active !== near) continue
      const far = incoming ? source : target
      const end = expanded ? far : incoming ? edge.from : edge.to
      const key = fieldKey(edge)
      if (field && key !== field) continue
      if (!endpoints.has(end.id)) {
        endpoints.set(end.id, {
          jobId: far.ownerId || far.id,
          incoming,
          fields: new Map(),
          edges: [],
          centers: new Set(),
        })
      }
      const entry = endpoints.get(end.id)
      entry.fields.set(key, fields.get(key))
      entry.edges.push({ ...edge, from: source, to: target })
      entry.centers.add(expanded ? near.id : job.id)
    }
  }
  // One label per visible endpoint. Share a route only when the source
  // fields AND the selected rows match, so no new relationships are implied.
  const bundles = new Map()
  const peers = new Map()
  for (const [id, peer] of endpoints) {
    const values = [...peer.fields.values()]
    const centers = [...peer.centers].sort()
    const key = JSON.stringify([peer.incoming, centers, [...peer.fields.keys()].sort()])
    peer.color = values.length > 1 ? 'bundle' : values[0].color
    peer.label = values.length > 1 ? '필드 ' + values.length + '개' : values[0].name
    if (!bundles.has(key)) {
      bundles.set(key, { key, incoming: peer.incoming, color: peer.color, ids: [], centers })
    }
    bundles.get(key).ids.push(id)
    if (peer.jobId === job.id) continue
    const prev = peers.get(peer.jobId)
    peers.set(peer.jobId, prev && prev.color !== peer.color ? { color: 'bundle' } : peer)
  }
  return { peers, endpoints, bundles: [...bundles.values()], field: fields.get(field), active }
}

export function taskSummary(job) {
  const line = job.instructions?.trim().split(/\r?\n/, 1)[0]
  return line?.split(/(?<=[^\d][.!?])\s+/, 1)[0] || job.name
}

// Keep separate directions when a legacy procedure lists producers below
// consumers. Crowded fields may share a trunk only at the same selected rows.
function branches(bundles, points, capacity) {
  const groups = new Map()
  for (const bundle of bundles) {
    if (!bundle.centers.every((id) => points.has(id))) continue
    const pivot = points.get(bundle.centers[0]).y
    for (const id of bundle.ids) {
      const point = points.get(id)
      if (!point) continue
      const side = point.y < pivot ? 'up' : 'down'
      const key = JSON.stringify([bundle.centers, bundle.incoming, side])
      if (!groups.has(key)) groups.set(key, new Map())
      const rows = groups.get(key)
      if (!rows.has(bundle.key)) rows.set(bundle.key, { ...bundle, key: bundle.key + side, ids: [] })
      rows.get(bundle.key).ids.push(id)
    }
  }
  return [...groups].flatMap(([key, rows]) => {
    const list = [...rows.values()]
    return list.length <= capacity
      ? list
      : [{ ...list[0], key, color: 'bundle', ids: list.flatMap((row) => row.ids) }]
  })
}

// The selected job can have several rows at either end of a route. Attach
// each port to its actual API, then fit shorter turns inside the longer ones.
export function routeLinks(bundles, points, width) {
  if (!bundles.length) return []
  const base = points.values().next().value?.x
  if (base == null) return []
  const room = width - base
  const outside = width - Math.max(7, Math.min(28, room * 0.115))
  const available = Math.max(0, outside - base - Math.min(122, room * 0.68))
  const capacity = Math.min(6, 1 + Math.floor(available / 5))
  const byRow = new Map()
  const routes = branches(bundles, points, capacity).map(({ key, centers, ids, color, incoming }) => {
    const ports = [...centers, ...ids].map((id, i) => ({
      ...points.get(id),
      id,
      receives: i < centers.length ? incoming : !incoming,
    }))
    ports.sort((a, b) => a.y - b.y)
    const top = ports[0].y
    const bottom = ports.at(-1).y
    for (const port of ports) {
      if (!byRow.has(port.id)) byRow.set(port.id, [])
      port.distance = (port.y === top ? bottom : top) - port.y
      byRow.get(port.id).push(port)
    }
    return { key, color, ports, top, bottom, span: bottom - top }
  })
  for (const row of byRow.values()) {
    if (row.length < 2) continue
    row.sort((a, b) => {
      if (Math.sign(a.distance) !== Math.sign(b.distance)) return a.distance - b.distance
      return b.distance - a.distance
    })
    const pitch = Math.min(14, (row[0].height - 13) / (row.length - 1))
    row.forEach((p, i) => (p.y += pitch * (i - (row.length - 1) / 2)))
  }
  const lanes = []
  routes.sort((a, b) => a.span - b.span)
  for (const route of routes) {
    const lane = lanes.find((items) =>
      items.every((r) => r.top > route.bottom + 7 || route.top > r.bottom + 7),
    )
    if (lane) lane.push(route)
    else lanes.push([route])
  }
  const gap = Math.min(14, available / Math.max(1, lanes.length - 1))
  return lanes.flatMap((lane, i) => {
    const x = outside - (lanes.length - 1 - i) * gap
    return lane.map(({ key, color, ports }) => {
      const first = ports[0]
      const last = ports.at(-1)
      const r = Math.min(12, (x - base) * 0.09, (last.y - first.y) / 3)
      const d =
        `M ${first.x} ${first.y} H ${x - r} Q ${x} ${first.y} ${x} ${first.y + r}` +
        ` V ${last.y - r} Q ${x} ${last.y} ${x - r} ${last.y} H ${last.x}`
      return { key, color, x, d, ports }
    })
  })
}
