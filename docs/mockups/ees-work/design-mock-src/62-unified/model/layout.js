import { boundEdges } from './model.js'
import { arrange } from './spatial.js'
export const clamp = (x, l, h) => Math.min(h, Math.max(l, x))
export const sizeOf = (kind, picked, unit) =>
  Math.round(((picked ? 7 : 0) + { proc: 26, api: 19, field: 13, system: 22 }[kind]) * unit * 10) / 10

export function filterGraph(graph, sys, types, focus, field) {
  const bindings = boundEdges(graph, focus || field, sys)
  let members
  if (focus)
    members = new Set([
      focus,
      ...(graph.neighbors[focus] || []).map((n) => n.id),
      ...bindings.map((e) => e.target),
    ])
  else if (sys !== 'all') {
    const ps = graph.neighbors[sys]
    const apis = ps.flatMap((p) => graph.neighbors[p.id].filter((n) => n.kind === 'api'))
    const fields = apis.flatMap((n) =>
      graph.neighbors[n.id].filter(
        (f) => f.kind === 'field' && f.connections.some((v) => ps.some((p) => p.id === v.from.procedure)),
      ),
    )
    members = new Set([sys, ...ps.map((p) => p.id), ...apis.map((n) => n.id), ...fields.map((n) => n.id)])
  }
  const nodes = graph.nodes.filter(
    (n) => (!members || members.has(n.id)) && (focus || types.includes(n.kind)),
  )
  const included = new Set(nodes.map((n) => n.id))
  const edges = [...graph.edges, ...bindings].filter(
    (e) => included.has(e.source) && included.has(e.target),
  )
  return { nodes, edges, included, bindings: edges.filter((e) => e.kind === 'binding') }
}

export function baseLayout(nodes, w, h, focus, edges = [], route = null) {
  const portrait = w < 575 && h > w * 0.91
  const padX = Math.min(w * (w < 356 ? 0.1 : 0.14), 52)
  const padTop = portrait ? (w < 356 ? 67 : 74) : 63
  const padBottom = portrait ? (w < 356 ? 77 : 82) : 78
  const fw = Math.max(150, w - padX * 2),
    fh = Math.max(120, h - padTop - padBottom)
  const unit = clamp(Math.min(w / 889, (h - 118) / 653), portrait ? 0.52 : h < 410 ? 0.5 : 0.63, 1.24)
  const banded = nodes.some((n) => n.grouped) && nodes.length > 12 && (w < 380 || h < 388)
  const pts = focus || banded || route?.length > 1 ? {} : arrange(nodes, edges)
  const center = [w / 2, padTop + fh * 0.47]
  const coords = {}
  if (banded) {
    // Place high-degree aggregations between the area lanes on small screens.
    // The most connected tool remains a single node regardless of its fanout.
    const areas = nodes.filter((n) => n.grouped)
    const apis = nodes.filter((n) => !n.grouped).sort((a, b) => b.areaCount - a.areaCount)
    const hub = apis.shift()
    if (hub) coords[hub.id] = [w / 2, h * 0.46]
    const landscape = w >= h
    for (const [depth, group] of [areas, apis].entries()) {
      const split = Math.ceil(group.length / 2)
      group.forEach((n, i) => {
        const high = i < split
        const count = high ? split : group.length - split
        const t = ((i % split) + 0.5) / count
        if (landscape) {
          const a = high ? 78 : h - 106
          coords[n.id] = [w * t, depth ? (high ? h * 0.385 : h * 0.535) : a]
          if (depth && Math.abs(w * t - w / 2) < 24) coords[n.id][0] += 48
        } else {
          const x = (depth ? 0.335 : 0.137) * w
          coords[n.id] = [high ? x : w - x, 59 + (h - 139) * t]
        }
      })
    }
    return { coords, unit: Math.min(w < 356 ? 0.453 : 0.51, unit), portrait }
  }
  if (route?.length > 1) {
    // Keep a path ordered in reading direction. Extra routes through shared
    // tools occupy neighbouring lanes with the same endpoints.
    const alternatives = nodes.filter((n) => !route.includes(n.id))
    const inset = portrait ? fh * 0.12 : fw * 0.085
    const xy = (u, v) =>
      portrait
        ? [w / 2 + v * fw, padTop + inset + u * (fh - 2 * inset)]
        : [padX + inset + u * (fw - 2 * inset), padTop + 0.46 * fh + v * fh]
    if (alternatives.length && route.length === 3) {
      coords[route[0]] = xy(0.04, 0)
      coords[route[2]] = xy(0.96, 0)
      const middle = nodes.filter((n) => n.id !== route[0] && n.id !== route[2])
      middle.forEach((n, i) => {
        const across = Math.min(middle.length, portrait ? 3 : 6)
        const y = ((i % across) - (across - 1) / 2) / Math.max(1, across - 1)
        const t = middle.length > across ? (i < across ? 0.375 : 0.625) : 0.5
        coords[n.id] = xy(t, y * (portrait ? 0.78 : 0.76))
      })
    } else {
      for (let i = 0; i < route.length; i++) {
        const t = i / (route.length - 1)
        const v = route.length <= 3 ? 0 : Math.sin(t * Math.PI * 2) * 0.215
        coords[route[i]] = xy(t, v)
      }
      alternatives.forEach((n, i) => (coords[n.id] = xy((i + 1) / (alternatives.length + 1), -0.28)))
    }
    return { coords, portrait, unit: Math.min(1.25, unit * 1.19) }
  }
  if (focus) {
    const spread = nodes.filter((n) => n.id !== focus)
    const multiple = spread.length > 2
    const radX = Math.min(fw * 0.43, Math.max(fh * 0.71, fw * 0.33), 364)
    const radY = Math.min(fh * 0.369, fw * (portrait ? 0.85 : 0.54), 268)
    const vertical = portrait && !multiple
    // On a field's local view, preserve the direction of the data on both axes.
    if (focus.includes('.') && spread.length >= 2) {
      const [producer, ...dest] = [
        spread.find((n) => n.id === focus.split('.')[0]),
        ...spread.filter((n) => n.id !== focus.split('.')[0]),
      ]
      const cx = w / 2,
        cy = padTop + fh * 0.49
      const distance = portrait ? fh * 0.34 : fw * 0.34
      coords[focus] = [cx, cy]
      coords[producer.id] = portrait ? [cx, cy - distance] : [cx - distance, cy]
      dest.forEach((n, i) => {
        const offset = (i - (dest.length - 1) / 2) / Math.max(1, dest.length - 1)
        const row = portrait && dest.length > 2
        coords[n.id] = portrait
          ? [
              cx + (row ? (i % 2 ? 1 : -1) * fw * 0.3 : offset * fw * 0.79),
              cy + distance + (row ? (i > 1 ? 0.095 : -0.095) * fh : 0),
            ]
          : [cx + distance, cy + offset * fh * 0.76]
      })
      return { unit: Math.min(1.31, unit * 1.22), coords, portrait }
    }
    coords[focus] = center
    if (spread.length === 1) {
      if (portrait) coords[focus] = [center[0], center[1] - radY / 2]
      else coords[focus] = [center[0] - radX / 2, center[1]]
    }
    spread.forEach((n, i) => {
      const a = (2 * Math.PI * i) / spread.length - (multiple ? Math.PI / 2 : vertical ? -Math.PI / 2 : 0)
      coords[n.id] = [coords[focus][0] + radX * Math.cos(a), coords[focus][1] + radY * Math.sin(a)]
    })
  } else {
    for (const n of nodes) {
      const [xx, yy] = pts[n.id]
      const insetH = portrait ? 12 : 33 * unit
      const insetW = portrait ? 0 : 20 * unit
      coords[n.id] = [
        padX + insetW + (fw - insetW * 2) * (portrait ? yy : xx),
        padTop + insetH + (fh - (insetH * 2 + 17)) * (portrait ? xx : yy),
      ]
    }
  }
  return { unit: focus ? Math.min(1.34, unit * 1.26) : unit, coords, portrait }
}
const priority = { proc: 4, system: 3, api: 2, field: 1 }
const overlaps = (a, b, pad = 0) => a.l < b.r + pad && a.r > b.l - pad && a.t < b.b + pad && a.b > b.t - pad
function linePenalty(a, b, rect) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const x = (rect.l + rect.r) / 2,
    y = (rect.t + rect.b) / 2
  const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  const px = a.x + dx * k,
    py = a.y + dy * k
  const sideX = rect.r - rect.l,
    sideY = rect.b - rect.t
  return (x - px) ** 2 / ((sideX * sideX) / 4) + (y - py) ** 2 / ((sideY * sideY) / 4) < 0.97
}
function estimated(label, fs) {
  return [...label].reduce((s, c) => s + (/[가-힣]/.test(c) ? 0.967 : c === ' ' ? 0.29 : 0.634), 0) * fs + 6
}
export function labelPositions(nodes, lines, box, z, picked, lit, focus) {
  const { w, h } = box
  const space = w < 360 ? 1 : 3
  const rects = nodes.map((n) => ({
    l: n.x - n.r - space,
    r: n.x + n.r + space,
    t: n.y - n.r - space,
    b: n.y + n.r + space,
  }))
  const placed = [],
    labels = {}
  const weight = (n) =>
    picked === n.id ? 50 : (lit.has(n.id) ? 10 : 0) + (n.kind === 'proc' ? 15 : 0) + priority[n.kind]
  const dense = (w < 580 || h < 410) && (!focus || nodes.length > 12)
  for (const n of [...nodes].sort((a, b) => weight(b) - weight(a))) {
    const selected = picked === n.id,
      near = lit.has(n.id)
    const kind = n.kind
    const tiny = z < 0.78 && nodes.length > 12
    if (
      !selected &&
      !near &&
      ((dense && z < 1.18 && (kind === 'api' || kind === 'field')) ||
        (((dense && z < 1.43) || tiny) && kind === 'field') ||
        (z < 0.52 && kind !== 'proc'))
    )
      continue
    const base = kind === 'proc' ? 14.1 : kind === 'system' ? 13.5 : kind === 'field' ? 12.1 : 13.1
    const size =
      clamp(base * n.unit, dense ? 11 : kind === 'field' ? 11.2 : 12.1, base + 1.8) + (selected ? 1.25 : 0)
    const ww = estimated(n.name, size) / 2,
      hh = (size * 1.24) / 2
    const d = n.r + (selected ? 9 : 4)
    const cx = n.x,
      cy = n.y
    const poses = [
      [0, d + hh],
      [0, -d - hh],
      [d + ww, 0],
      [-d - ww, 0],
      [-ww * 0.62, d + hh],
      [ww * 0.62, d + hh],
      [-ww * 0.65, -d - hh],
      [ww * 0.65, -d - hh],
    ]
    if (dense)
      poses.push(
        [-ww * 0.3, d + hh],
        [ww * 0.3, d + hh],
        [-ww * 0.3, -d - hh],
        [ww * 0.3, -d - hh],
        [d + ww, -hh * 1.27],
        [-d - ww, -hh * 1.27],
        [d + ww, hh * 1.27],
        [-d - ww, hh * 1.27],
      )
    if (dense && kind === 'proc')
      for (const side of [-1, 1])
        for (const step of [0, -0.6, 0.6])
          poses.push([ww * step, side * (d + hh + 9)], [ww * step, side * (d + hh + 17)])
    const margin = w < 356 ? 2 : 5
    let best = null
    for (const [i, [x, y]] of poses.entries()) {
      const px = clamp(cx + x, ww + margin, w - ww - margin),
        py = cy + y
      const rect = { l: px - ww, r: px + ww, t: py - hh, b: py + hh }
      let score = i === 0 ? 0 : i === 1 ? 3 : i < 4 ? 5 : 7
      if (rect.t < 55 || rect.b > h - 60) score += 82
      if (cx < 0 || cx > w || cy < 0 || cy > h) score += 2000
      for (const q of rects) if (overlaps(rect, q, 0)) score += 95
      for (const q of placed) if (overlaps(rect, q, 2)) score += 110
      for (const l of lines) if (linePenalty(l.a, l.b, rect)) score += 3
      if (!best || score < best.score) best = { score, rect, x: px, y: py, size }
      if (score === 0) break
    }
    if (best.score < 80 || (selected && best.score < 900)) {
      labels[n.id] = { x: best.x, y: best.y, size: best.size, rect: best.rect }
      placed.push(best.rect)
    }
  }
  return labels
}
