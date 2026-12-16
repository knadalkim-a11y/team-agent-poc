import { topics } from './model/business.js'
import { areas, adj, byId, projection, focusData, procInfo } from './atlasModel.js'
import { sections } from './context/context.js'

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(v, lo))
const tau = 2 * Math.PI
const point = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]
const seeds = [
  'mes4',
  'mes5',
  'ems4',
  'ems3',
  'fdc3',
  'mes2',
  'mes1',
  'ems1',
  'ems2',
  'fdc1',
  'mes3',
  'ems5',
  'fdc2',
  'fdc4',
  'fdc5',
]
const spots = [
  [0.092, 0.212],
  [0.279, 0.136],
  [0.481, 0.162],
  [0.65, 0.197],
  [0.859, 0.155],
  [0.115, 0.524],
  [0.294, 0.454],
  [0.496, 0.497],
  [0.69, 0.533],
  [0.897, 0.49],
  [0.126, 0.835],
  [0.345, 0.804],
  [0.55, 0.843],
  [0.751, 0.843],
  [0.92, 0.806],
]
const angleOf = (id) => [...id].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 4093, 0) * 0.127
const degree = (p) => adj.get(p.id).length
const proc = (p, x, y, r = 15, meta = {}) => ({
  id: p.id,
  p,
  x,
  y,
  r,
  label: p.name,
  kind: 'proc',
  ...meta,
})
const line = (r) => ({ a: r.from, b: r.to, r, id: r.id })
const member = (a, b) => ({ a, b, id: a + '/' + b })
function clusterLayout(data, width, height, mode) {
  const { rows, inside, keys } = data
  const groups = areas.filter((a) => rows.some((p) => p.area === a.id))
  const nodes = [],
    links = []
  const portrait = width < height * 0.91
  const full = groups.length > 9
  const guides =
    groups.length === 5
      ? [
          [0.18, 0.29],
          [0.5, 0.21],
          [0.81, 0.3],
          [0.325, 0.73],
          [0.685, 0.75],
        ]
      : null
  const fixed = groups.length === 15
  const cell = Math.min(width / (portrait ? 3 : 5), height / (portrait ? 5 : 3))
  const unit = clamp(cell / 206, 0.48, 1.45)
  groups.forEach((g, i) => {
    const rank = seeds.indexOf(g.id)
    const columns = Math.min(
      groups.length,
      Math.max(1, Math.ceil(Math.sqrt((groups.length * width) / height))),
    )
    const lines = Math.ceil(groups.length / columns)
    const count = Math.min(columns, groups.length - Math.floor(i / columns) * columns)
    const grid = [
      ((i % columns) + (columns - count) / 2 + 0.5) / columns,
      (Math.floor(i / columns) + 0.5) / lines,
    ]
    const pair = fixed ? spots[rank] : guides ? guides[i] : grid
    const x = (portrait && (fixed || guides) ? pair[1] : pair[0]) * width
    const y = (portrait && (fixed || guides) ? pair[0] : pair[1]) * height
    const extent =
      fixed || guides
        ? Math.min(x, width - x, y, height - y, cell * (full ? 0.49 : 0.74))
        : Math.min(width / columns, height / lines) * 0.45
    const radius = Math.max(22, extent - 8)
    const relevant = sections[g.id].items
      .map((t) => ({ ...t, rows: t.rows.filter((p) => keys.has(p.id)) }))
      .filter((t) => t.rows.length)
    const size = relevant.reduce((sum, s) => sum + s.rows.length, 0)
    nodes.push({ id: g.id, kind: 'area', x, y, r: 11, label: g.name, system: g.system, count: size })
    // Scopes fan out in separate directions. Adjacent positions are not a sequence.
    const offset = angleOf(g.id)
    relevant.forEach((item, index) => {
      const theta = offset + (index * tau) / relevant.length
      const n = item.rows.length
      const fan =
        n === 1 ? [0] : n === 2 ? [-0.18, 0.18] : n === 3 ? [-0.26, 0, 0.26] : [-0.32, -0.15, 0.09, 0.32]
      const radii =
        n === 1 ? [0.7] : n === 2 ? [0.57, 0.92] : n === 3 ? [0.85, 0.56, 0.98] : [0.88, 0.54, 1, 0.73]
      item.rows.forEach((p, j) => {
        const phase = theta + fan[j] + Math.sin(angleOf(p.id)) * 0.045
        const dist = radius * (radii[j] + Math.cos(angleOf(p.id)) * 0.045)
        let [dx, dy] = point(phase, dist)
        const r = (degree(p) ? 6.5 + Math.min(3, degree(p) - 1) * 1.45 : 4.75) * Math.sqrt(unit)
        nodes.push(
          proc(p, clamp(x + dx, 12, width - 12), clamp(y + dy, 12, height - 12), r, { area: g.id }),
        )
        if (mode !== 'home') links.push(member(g.id, p.id))
      })
    })
  })
  // Resolve collisions deterministically, without moving the scope labels.
  for (let t = 0; t < 10; t++) {
    for (const n of nodes)
      if (n.p) {
        const g = nodes.find((item) => item.kind === 'area' && item.id === n.area)
        const dx = n.x - g.x,
          dy = n.y - g.y
        const halfW = (width < 780 ? 25 : 31) + n.r,
          halfH = (width < 550 ? 10 : 19) + n.r
        if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
          if (halfW - Math.abs(dx) < halfH - Math.abs(dy))
            n.x = clamp(g.x + Math.sign(dx || 1) * halfW, 12, width - 12)
          else n.y = clamp(g.y + Math.sign(dy || 1) * halfH, 12, height - 12)
        }
      }
    for (let i = 0; i < nodes.length; i++)
      for (let j = 0; j < i; j++) {
        const a = nodes[i],
          b = nodes[j]
        if (!a.p && !b.p) continue
        const gap = a.r + b.r + Math.min(8, cell * 0.042)
        const dx = a.x - b.x,
          dy = a.y - b.y
        if (Math.abs(dx) > gap || Math.abs(dy) > gap) continue
        const len = Math.hypot(dx, dy) || 0.001
        if (len >= gap) continue
        const shift = ((gap - len) / len) * (a.p && b.p ? 0.5 : 1)
        if (a.p) {
          a.x = clamp(a.x + dx * shift, 12, width - 12)
          a.y = clamp(a.y + dy * shift, 12, height - 12)
        }
        if (b.p) {
          b.x = clamp(b.x - dx * shift, 12, width - 12)
          b.y = clamp(b.y - dy * shift, 12, height - 12)
        }
      }
  }
  return { nodes, links: [...links, ...inside.map(line)], type: 'groups' }
}
function sectionLayout(data, w, h) {
  const ids = new Set(data.rows.map((p) => p.area))
  const scopes = [...ids]
    .flatMap((id) => sections[id].items)
    .map((t) => ({ ...t, rows: t.rows.filter((p) => data.keys.has(p.id)) }))
    .filter((t) => t.rows.length)
  const nodes = [],
    links = []
  const count = scopes.length
  const cols = count < 3 ? count : w / h > 1.22 ? 3 : 2
  const nRows = Math.ceil(count / cols)
  const cellW = w / cols,
    cellH = h / nRows
  scopes.forEach((t, i) => {
    const row = Math.floor(i / cols),
      pos = i % cols
    const cx = cellW * (pos + 0.5 + (row === nRows - 1 ? (nRows * cols - count) / 2 : 0))
    const cy = cellH * (row + 0.48)
    const lone = t.rows.length === 1
    const dx = cellW * 0.24,
      dy = cellH * 0.275
    const offsets = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    if (!lone)
      nodes.push({
        id: t.id,
        x: cx,
        y: cy + (h < 450 && w < 560 ? 8 : 0),
        r: 10,
        label: t.name,
        kind: 'scope',
        count: t.rows.length,
        item: t,
      })
    for (const [j, p] of t.rows.entries()) {
      const [u, v] = offsets[j] || [0, 0]
      const short = p.name.startsWith(t.name) ? p.name.slice(t.name.length).trim() : p.name
      nodes.push(
        proc(p, lone ? cx : cx + u * dx, lone ? cy : cy + v * dy, lone ? 20 : 14, {
          short: lone ? p.name : short,
          outside: data.outside.filter((l) => l.to === p.id || l.from === p.id).length,
        }),
      )
    }
  })
  return { nodes, links: [...links, ...data.inside.map(line)], type: 'detail' }
}
function focusLayout(pid, hops, w, h, direction) {
  const data = focusData(pid, hops, direction)
  const { around } = data
  const nodes = [],
    links = data.inside.map(line)
  const ring = [...around].filter(([, level]) => level === 1).map(([id]) => id)
  const landscape = w > h * 0.88 && w > 540
  const place = (p, u, v, r) =>
    nodes.push(
      proc(p, landscape ? u * w : clamp(v * w, 44, w - 44), landscape ? v * h : u * h, r, {
        related: data.related.has(p.id),
      }),
    )
  place(byId[pid], 0.5, 0.48, 26)
  // A lead-in goes left, a possible handoff goes right. A reciprocal pair keeps both arrows.
  const prev = ring.filter((id) => !data.inside.some((l) => l.from === pid && l.to === id)),
    next = ring.filter((id) => !prev.includes(id))
  const level2 = [...around].filter(([, level]) => level === 2).map(([id]) => id)
  const moved = new Set()
  ;[prev, next].forEach((ids, i) => {
    let at = 0
    const children = ids.map((id) =>
      level2.filter(
        (key) =>
          !moved.has(key) &&
          data.inside.some((l) => (l.from === key && l.to === id) || (l.to === key && l.from === id)) &&
          moved.add(key),
      ),
    )
    const total = children.reduce((s, b) => s + b.length, 0)
    const outer = total > 0
    const u = i === 0 ? (outer ? 0.29 : 0.16) : outer ? 0.71 : 0.84
    ids.forEach((id, j) => {
      const v = ids.length === 1 ? 0.48 : 0.16 + (0.64 * j) / (ids.length - 1)
      place(byId[id], u, v, 19)
      for (const key of children[j]) {
        place(byId[key], i === 0 ? 0.096 : 0.904, total === 1 ? 0.48 : 0.09 + (at * 0.78) / (total - 1), 13)
        at++
      }
    })
  })
  // Recenter one-sided paths so conditions have space on both sides of each arrow.
  if (nodes.length > 1 && (!prev.length || !next.length)) {
    const axis = landscape ? 'x' : 'y',
      length = landscape ? w : h
    const values = nodes.map((n) => n[axis]),
      start = Math.min(...values),
      end = Math.max(...values)
    const margin = level2.length ? 0.15 : 0.235
    if (end > start)
      for (const n of nodes)
        n[axis] = length * (margin + ((n[axis] - start) / (end - start)) * (1 - 2 * margin))
  }
  return { nodes, links, type: 'focus', data }
}
export function atlasLayout(
  { rows, relation, focus, direction, featured, roleLens, hops = 1, mode = 'atlas' },
  w,
  h,
) {
  const data = projection(rows, relation)
  if (focus) return focusLayout(focus, hops, w, h, direction)
  if (!rows.length) return { nodes: [], links: [], type: 'empty', data }
  const oneArea = new Set(rows.map((p) => p.area)).size === 1
  const view =
    featured || roleLens
      ? overviewLayout(data, w, h, roleLens)
      : oneArea
        ? sectionLayout(data, w, h)
        : clusterLayout(data, w, h, mode)
  return { ...view, data }
}

// Coordinates are editorial. Lines still require a reviewed role or a published rule.
function overviewLayout(data, w, h, roleLens) {
  const portrait = w < 640 && h > w * 0.66
  const wide = {
    equipment: [0.244, 0.479],
    transfer: [0.078, 0.332],
    shift: [0.226, 0.148],
    incident: [0.412, 0.392],
    anomaly: [0.439, 0.105],
    analysis: [0.382, 0.75],
    regular: [0.13, 0.738],
    jig: [0.75, 0.477],
    work004: [0.567, 0.355],
    work005: [0.657, 0.139],
    work006: [0.838, 0.14],
    work007: [0.926, 0.354],
    work012: [0.567, 0.616],
    work013: [0.657, 0.837],
    work014: [0.838, 0.838],
    work015: [0.926, 0.615],
  }
  const tall = {
    equipment: [0.45, 0.24],
    transfer: [0.146, 0.168],
    shift: [0.44, 0.066],
    incident: [0.783, 0.205],
    anomaly: [0.854, 0.048],
    analysis: [0.736, 0.392],
    regular: [0.207, 0.374],
    jig: [0.5, 0.72],
    work004: [0.153, 0.628],
    work005: [0.338, 0.514],
    work006: [0.685, 0.514],
    work007: [0.86, 0.629],
    work012: [0.153, 0.804],
    work013: [0.345, 0.896],
    work014: [0.67, 0.896],
    work015: [0.86, 0.803],
  }
  const equipment = {
    equipment: [0.5, 0.46],
    transfer: [0.13, 0.3],
    shift: [0.35, 0.11],
    anomaly: [0.805, 0.087],
    incident: [0.833, 0.397],
    analysis: [0.83, 0.68],
    regular: [0.61, 0.82],
    work009: [0.328, 0.81],
    production: [0.127, 0.603],
  }
  const jig = {
    jig: [0.5, 0.47],
    work004: [0.14, 0.29],
    work005: [0.36, 0.117],
    work006: [0.65, 0.117],
    work007: [0.86, 0.29],
    work012: [0.14, 0.627],
    work013: [0.36, 0.812],
    work014: [0.65, 0.812],
    work015: [0.86, 0.627],
  }
  const coords = roleLens === 'equipment' ? equipment : roleLens === 'jig' ? jig : portrait ? tall : wide
  if (data.rows.some((p) => !coords[p.id])) return clusterLayout(data, w, h, 'atlas')
  const xy = (id) => [
    clamp(coords[id][0] * w, Math.min(55, w * 0.145), w - Math.min(55, w * 0.145)),
    coords[id][1] * h,
  ]
  const r = clamp(Math.min(h / 26, w / (portrait ? 16 : 45)), portrait && h < 440 ? 17 : 15, 25)
  const nodes = data.rows.map((p) =>
    proc(p, ...xy(p.id), r, {
      role: roleLens && procInfo[p.id].roles.find((t) => t.id === roleLens)?.role,
      short: portrait && !roleLens ? p.name.replace(' 지그 ', ' 지그\n') : p.name,
    }),
  )
  const links = []
  for (const key of roleLens ? [roleLens] : ['equipment', 'jig']) {
    const members = data.rows.filter((p) =>
      procInfo[p.id].roles.some((t) => t.id === key && t.status === 'reviewed'),
    )
    if (!members.length) continue
    const [x, y] = xy(key),
      id = 'subject-' + key
    nodes.push({
      id,
      kind: 'subject',
      label: topics[key].name,
      key,
      x,
      y,
      r: r * 1.6,
      count: members.length,
    })
    for (const p of members)
      links.push({ ...member(id, p.id), role: procInfo[p.id].roles.find((t) => t.id === key).role })
  }
  return { nodes, links: [...links, ...data.inside.map(line)], type: 'overview' }
}
