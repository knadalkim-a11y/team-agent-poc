// A prerequisite describes readiness, not data transfer. Only draw the graph's
// validated cross-job bindings. The same API and field may be used more than once.
export function taskLinks(job, { call, field } = {}) {
  const fields = new Map()
  const peers = new Map()
  if (job) {
    for (const edge of [...job.sources, ...job.targets]) {
      const incoming = edge.to === job
      const use = incoming ? edge.targetCall : edge.sourceCall
      if (call && call !== use?.id) continue
      const peer = incoming ? edge.from : edge.to
      const key = JSON.stringify([edge.sourceCall?.id ?? edge.from.id, edge.origin.path])
      if (!fields.has(key)) {
        fields.set(key, {
          key,
          color: fields.size % 5,
          name: edge.origin.label || edge.origin.path,
          path: edge.origin.path,
          source: edge.sourceCall || edge.from,
        })
      }
      if (field && key !== field) continue
      if (!peers.has(peer.id)) peers.set(peer.id, { job: peer, incoming, fields: new Map(), edges: [] })
      const entry = peers.get(peer.id)
      entry.fields.set(key, fields.get(key))
      entry.edges.push(edge)
    }
  }
  // A peer gets one label even if it receives several different fields.
  // Bundle identical sets and let the user expand a bundle to one field.
  const bundles = new Map()
  for (const peer of peers.values()) {
    const values = Array.from(peer.fields.values())
    const key = JSON.stringify([...peer.fields.keys()].sort())
    peer.color = values.length > 1 ? 'bundle' : values[0].color
    peer.label = values.length > 1 ? '필드 ' + values.length + '개' : values[0].name
    if (!bundles.has(key)) bundles.set(key, { key, incoming: peer.incoming, color: peer.color, ids: [] })
    bundles.get(key).ids.push(peer.job.id)
  }
  return { peers, bundles: [...bundles.values()], field: fields.get(field) }
}

export function taskSummary(job) {
  const line = job.instructions?.trim().split(/\r?\n/, 1)[0]
  return line?.split(/(?<=[^\d][.!?])\s+/, 1)[0] || job.name
}

// A legacy procedure may list a prerequisite below its consumer. Lay out
// lanes by physical position, and arrowheads by the actual binding direction.
export function routeLinks(bundles, points, origin, width) {
  if (!origin) return []
  const room = width - origin.x
  const outside = width - Math.min(35, Math.max(8, room * 0.14 - 4))
  const available = Math.max(0, outside - origin.x - Math.min(128, room * 0.63 + 6))
  const distance = (end) => Math.abs(end.y - origin.y)
  const nearest = (a, b) => distance(a) - distance(b)
  function side(above) {
    const rows = []
    for (const bundle of bundles) {
      const ends = bundle.ids
        .map((id) => points.get(id))
        .filter((point) => (above ? point.y < origin.y : point.y >= origin.y))
      if (ends.length) rows.push({ ...bundle, ends: ends.sort(nearest) })
    }
    // On crowded branches share a neutral trunk in each direction. All peers
    // retain their own field controls, so any individual path can be isolated.
    if (rows.length > Math.min(6, 1 + Math.floor(available / 5))) {
      const shared = []
      for (const incoming of [true, false]) {
        const ends = rows.filter((row) => row.incoming === incoming).flatMap((row) => row.ends)
        if (ends.length)
          shared.push({ key: String(incoming), incoming, color: 'bundle', ends: ends.sort(nearest) })
      }
      return shared
    }
    return rows.sort((a, b) => nearest(a.ends.at(-1), b.ends.at(-1)))
  }
  const up = side(true),
    down = side(false)
  const gap = Math.min(15, (origin.height - 20) / Math.max(1, up.length + down.length - 1))
  const pitch = Math.min(14, available / Math.max(1, up.length - 1, down.length - 1))
  return [...up, ...down.slice().reverse()].map((route, i) => {
    const above = i < up.length
    const group = above ? up : down
    const x = outside - (group.length - 1 - group.indexOf(route)) * pitch
    const y = origin.y + gap * (i - (up.length + down.length - 1) / 2)
    const radius = Math.min(12, (x - origin.x) * 0.1)
    const bend = above ? -radius : radius
    const last = route.ends.at(-1)
    const trunk = `M ${origin.x} ${y} H ${x - radius} Q ${x} ${y} ${x} ${y + bend} V ${last.y - bend}`
    const branches = route.ends.map((end) => {
      const elbow =
        end === last ? `M ${x} ${end.y - bend} Q ${x} ${end.y} ${x - radius} ${end.y}` : `M ${x} ${end.y}`
      return { ...end, d: `${elbow} H ${end.x + 1}` }
    })
    return {
      key: route.key + (above ? '-up' : '-down'),
      color: route.color,
      incoming: route.incoming,
      x,
      start: { x: origin.x, y },
      trunk,
      branches,
    }
  })
}
