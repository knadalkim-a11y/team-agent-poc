// #63. A spoke means membership / use. Only actual, typed edges get arrows.
// All matching nodes are placed. Zooming changes labels, never the dataset.
import { pathBadge } from '../../domain/graph/impact.js'
import { receipts } from '../../domain/graph/model.js'
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
const add = (map, key, item) => {
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(item)
}
export function overview(procedures) {
  const groups = new Map()
  for (const proc of procedures) add(groups, proc.system_id, proc)
  const nodes = [],
    links = []
  for (const [system, items] of groups) {
    const id = 'system:' + system
    nodes.push({ id, center: true, name: system, sub: items.length + '개 절차', system })
    for (const proc of items) {
      const key = 'proc:' + proc.id
      nodes.push({ id: key, group: id, name: proc.name, proc, category: proc.category })
      links.push({ a: id, b: key, type: 'belongs' })
    }
  }
  return { nodes, links }
}

export function related(proc, apiOnly) {
  const nodes = [],
    links = []
  const members = apiOnly ? proc.calls : proc.jobs
  if (!members.length) return { nodes, links }
  if (apiOnly) nodes.push({ id: 'root', name: proc.name, proc, center: true })
  else
    for (const stage of proc.stages)
      nodes.push({
        id: 's:' + stage.id,
        stage,
        center: true,
        name: stage.number + '단계 · ' + stage.name,
      })
  if (!apiOnly) {
    for (const from of members) {
      const grouped = new Map()
      for (const o of from.outcomes || []) {
        if (!o.to || !proc.byId.has(o.to)) continue
        if (!grouped.has(o.to)) grouped.set(o.to, [])
        grouped.get(o.to).push(o)
      }
      for (const [to, paths] of grouped) {
        const caption = paths.map(pathBadge).join(' · ')
        const branch = grouped.size > 1 || paths.some((o) => o.via === 'match' || o.judge)
        links.push({
          a: 'j:' + from.id,
          b: 'j:' + to,
          type: 'requires',
          routed: true,
          branch,
          paths,
          label: branch ? caption : '',
        })
      }
    }
  }
  const uses = new Map()
  if (apiOnly) for (const call of members) uses.set(call.op.id, (uses.get(call.op.id) || 0) + 1)
  for (const job of members) {
    const id = 'j:' + job.id,
      group = apiOnly ? 'root' : 's:' + job.stageId
    nodes.push({
      id,
      group,
      job,
      name: apiOnly ? job.op.name : job.name,
      sub: job.no,
      apiOnly,
      numbered: apiOnly && uses.get(job.op.id) > 3,
    })
    links.push({ a: group, b: id, type: apiOnly ? 'use' : 'belongs' })
    const from = new Set()
    for (const edge of job.sources) {
      from.add(edge.from.id)
      links.push({ a: 'j:' + edge.from.id, b: id, type: 'field', edge, label: edge.origin.label })
    }
    if (!apiOnly && !job.outcomes)
      for (const prior of job.requires) {
        if (!from.has(prior.id)) links.push({ a: 'j:' + prior.id, b: id, type: 'requires' })
      }
  }
  return { nodes, links }
}

export function actual(record) {
  const nodes = [],
    links = []
  if (record.attempts.length) nodes.push({ id: 'root', center: true, name: record.name, proc: record })
  for (const attempt of record.attempts) {
    const job = record.byId.get(attempt.job_id)
    const id = 'a:' + attempt.id
    nodes.push({
      id,
      group: 'root',
      name: job.name,
      sub: job.no + ' · ' + attempt.number + '차',
      job,
      attempt,
    })
    links.push({ a: 'root', b: id, type: 'belongs' })
  }
  for (const { from, to, link } of receipts(record)) {
    links.push({
      a: 'a:' + from.id,
      b: 'a:' + to.id,
      type: 'field',
      edge: link,
      label: link.origin.label,
    })
  }
  return { nodes, links }
}

export function usage(tool) {
  const nodes = [],
    links = []
  const single = tool.uses.length > 3 && new Set(tool.uses.map((use) => use.proc.id)).size === 1
  if (tool.uses.length)
    nodes.push({
      id: 'root',
      name: tool.name,
      tool,
      center: true,
      sub: single ? tool.uses[0].proc.name : '',
    })
  tool.uses.forEach(({ job, proc }) => {
    const id = JSON.stringify([proc.id, job.id])
    nodes.push({
      id,
      group: 'root',
      job,
      proc,
      numbered: single,
      name: proc.name,
      sub: job.no + ' ' + job.name,
      category: proc.category,
    })
    links.push({ a: 'root', b: id, type: 'use' })
  })
  return { nodes, links }
}

// Work in pixels at the fit scale. Give each system a weighted area. Splitting
// the longest axis handles both large differences in size and portrait views.
function split(groups, x, y, w, h) {
  if (groups.length === 1) return [{ ...groups[0], x, y, w, h }]
  if (!groups.length) return []
  const sum = groups.reduce((n, g) => n + g.weight, 0)
  let a = groups[0].weight,
    i = 1
  while (i < groups.length - 1 && Math.abs(a + groups[i].weight - sum / 2) < Math.abs(a - sum / 2))
    a += groups[i++].weight
  const f = a / sum
  return w >= h
    ? [
        ...split(groups.slice(0, i), x, y, w * f, h),
        ...split(groups.slice(i), x + w * f, y, w * (1 - f), h),
      ]
    : [
        ...split(groups.slice(0, i), x, y, w, h * f),
        ...split(groups.slice(i), x, y + h * f, w, h * (1 - f)),
      ]
}

// For many stages use numbered, row-major clusters. A single row per
// stage would squeeze thirty stages into unlabelled, unclickable dots.
function stageClusters(groups, width, height) {
  const columns = clamp(
    Math.round(Math.sqrt(((groups.length * width) / Math.max(height, 1)) * 0.85)),
    1,
    groups.length,
  )
  const w = width / columns,
    h = height / Math.ceil(groups.length / columns)
  const nodes = new Map()
  groups.forEach(({ node, items }, index) => {
    const row = Math.floor(index / columns),
      col = index % columns
    const x = w * (col + 0.5),
      y = h * row
    const r = clamp(Math.min(w, h) * 0.145, 3, 18)
    nodes.set(node.id, { ...node, x, y: y + h * 0.235, r, cluster: true, row, show: false })
    const step = Math.min(w / items.length, h * 0.58)
    items.forEach((job, i) => {
      nodes.set(job.id, {
        ...job,
        x: x + step * (i - (items.length - 1) / 2),
        y: y + h * 0.7,
        r: clamp(Math.min(step * 0.32, r * 0.85), 2, 15),
        show: false,
        row,
        slot: i,
        cluster: true,
      })
    })
  })
  return nodes
}

// Keep stage numbers in reading order. Each row starts at its stage, then
// its jobs. Positions never imply dependencies. A long procedure is still one
// graph, and the same node IDs stay addressable when the user zooms in.
function stageRows(groups, width, height) {
  const columns = Math.max(...groups.map((group) => group.items.length)) + 1
  const w = width / columns
  const h = height / groups.length
  const r = clamp(Math.min(w * 0.22, h * 0.175), 2, width < 570 ? 16 : 23)
  const show = w >= 74 && h >= 77
  const placed = new Map()
  groups.forEach(({ node, items }, row) => {
    const y = h * (row + 0.5) - (show ? Math.min(h * 0.15, 19) : 0)
    placed.set(node.id, { ...node, x: w * 0.5, y, r: r * 1.21, row, labelWidth: w * 0.94, show })
    items.forEach((item, i) => {
      const slot = (width - w) / items.length
      placed.set(item.id, { ...item, x: w + (i + 0.5) * slot, y, r, row, labelWidth: slot * 0.94, show })
    })
  })
  return placed
}

export function layout(graph, width, height) {
  const mobile = width < 570,
    radii = new Map(),
    children = new Map()
  graph.nodes.forEach((node) => {
    if (node.group) add(children, node.group, node)
  })
  const groups = graph.nodes
    .filter((n) => n.center)
    .map((n) => {
      const items = children.get(n.id) || []
      return { node: n, items, weight: Math.sqrt(items.length + 3) }
    })
  const margin = mobile ? 6 : 12
  const bottom = Math.min(56, height * 0.14)
  if (groups.length && groups[0].node.stage) {
    const h = height - bottom
    if (groups.length > 6 && h / groups.length < 81 && groups.every((g) => g.items.length < 7))
      return stageClusters(groups, width, h)
    if (groups.every((g) => g.items.length < 7)) return stageRows(groups, width, h)
  }
  const areas = split(
    groups,
    margin,
    margin,
    Math.max(1, width - 2 * margin),
    Math.max(1, height - 2 * margin - bottom),
  )
  for (const { node, items, x, y, w, h } of areas) {
    const cx = x + w * 0.5,
      cy = y + h * 0.47,
      count = items.length
    // A single publication has no peers to orbit. Balance the two
    // endpoints around the center, leaving room for both labels.
    if (count === 1) {
      const dx = w >= h * 1.15 ? Math.min(148, w * 0.23) : 0
      const dy = dx ? 0 : Math.min(98, h * 0.25)
      const r = clamp(Math.min(w, h) * 0.1, 4, mobile ? 16 : 24)
      radii.set(node.id, { ...node, x: cx - dx, y: cy - dy, r: r * 1.58 })
      radii.set(items[0].id, { ...items[0], x: cx + dx, y: cy + dy, r, show: r >= 12 })
      continue
    }
    // Keep a single ring when there is room for the names. Inner rings should
    // not take away all the labels as soon as a system gains its ninth procedure.
    const touchRing = mobile && node.system && count <= 12 && w >= Math.max(156, count * 16) && h >= 156
    const roomy = touchRing || (node.system && count <= 12 && w >= count * 43 && h >= 294)
    const levels = roomy ? 1 : Math.max(1, Math.ceil((Math.sqrt(1 + count) - 1) / 2))
    const compact = Math.min(w, h) / (levels + 0.45)
    const sparse = roomy || (count <= 6 && Math.min(w, h) >= 150)
    const r = clamp(compact * 0.081, touchRing && count > 6 ? 12 : sparse ? 15 : 4, mobile ? 16 : 24)
    const core = clamp(compact * 0.14, sparse ? 22 : 10, mobile ? 26 : node.system ? 40 : 30)
    const small = r < 13
    const rx = Math.max(
      1,
      Math.min(
        w * 0.5 - Math.min(small || (touchRing && count > 6) ? r + 6 : mobile ? 41 : 81, w * 0.18),
        h * 0.64,
      ),
    )
    const ry = Math.max(
      1,
      Math.min(
        h * 0.5 - Math.min(small ? r + 6 : mobile ? 36 : 56, h * 0.17),
        w * 0.49,
        count <= 3 ? 185 : Infinity,
      ),
    )
    radii.set(node.id, { ...node, x: cx, y: cy, r: core })
    let index = 0
    for (let ring = 1; ring <= levels; ring++) {
      const take =
        ring === levels ? count - index : Math.round((count * 2 * ring) / (levels * (levels + 1)))
      const phase =
        take === 1
          ? w > h
            ? 0
            : Math.PI / 2
          : take === 2 && w > h
            ? 0
            : -Math.PI / 2 + (ring - 1) * 0.39
      for (let i = 0; i < take; i++) {
        const item = items[index++]
        const angle = phase + (2 * Math.PI * i) / take
        const factor = (ring + 0.2) / (levels + 0.2)
        radii.set(item.id, {
          ...item,
          x: cx + Math.cos(angle) * rx * factor,
          y: cy + Math.sin(angle) * ry * factor,
          r,
        })
      }
    }
  }
  return radii
}

// Reserve circles and the zoom controls first. Fit labels independently of the
// radius of their group. Hidden labels remain available on focus and in the list.
export function overviewLabels(points, width, height) {
  const mobile = width <= 580
  const placements = new Map()
  const cells = new Map()
  const grid = 72
  function spans(rect, callback) {
    for (let row = Math.floor(rect.top / grid); row <= Math.floor(rect.bottom / grid); row++) {
      for (let col = Math.floor(rect.left / grid); col <= Math.floor(rect.right / grid); col++) {
        if (callback(row + ':' + col)) return true
      }
    }
    return false
  }
  function reserve(rect) {
    spans(rect, (key) => {
      add(cells, key, rect)
    })
  }
  function overlaps(rect) {
    return spans(rect, (key) =>
      cells
        .get(key)
        ?.some(
          (box) =>
            rect.left < box.right + 2 &&
            rect.right + 2 > box.left &&
            rect.top < box.bottom + 2 &&
            rect.bottom + 2 > box.top,
        ),
    )
  }
  reserve({ left: width - 210, right: width, top: height - 60, bottom: height })
  if (!mobile) reserve({ left: 0, right: 140, top: height - 48, bottom: height })
  for (const { x, y, r, system } of points.values()) {
    // A label next to a hub would look like another system name.
    const buffer = r + (system ? 10 : 0)
    reserve({ left: x - buffer, top: y - buffer, right: x + buffer, bottom: y + buffer })
  }
  for (const { id, system, name, x, y, r } of points.values()) {
    if (system || x < 0 || y < 0 || x > width || y > height || r < (mobile ? 9 : 10)) continue
    const nameWidth = [...name].reduce((sum, c) => sum + (/[^\x00-\x7f]/.test(c) ? 1 : 0.62), 0)
    const size = clamp(Math.ceil(nameWidth * (mobile ? 12 : 14)) + 9, 72, mobile ? 98 : 154)
    for (const compact of mobile ? [true] : [false, true]) {
      const w = compact ? Math.min(mobile ? 98 : 120, size) : Math.max(size, 102)
      const h = compact ? 20 : 38
      const cx = clamp(x, w / 2 + 3, width - w / 2 - 3)
      const left = cx - w / 2
      const candidates = [
        [left, y + r + 5],
        [left, y - r - h - 5],
        [x + r + 6, y - h / 2],
        [x - w - r - 6, y - h / 2],
      ]
      for (const [l, t] of candidates) {
        const rect = { left: l, top: t, right: l + w, bottom: t + h }
        if (l < 1 || t < 1 || rect.right >= width || rect.bottom >= height || overlaps(rect)) continue
        reserve(rect)
        placements.set(id, { width: w, left: l - x + r + w / 2, top: t - y + r, compact, rect })
        break
      }
      if (placements.has(id)) break
    }
  }
  return placements
}

// A direct diagonal between the last job on one row and the first on the
// next would cross several stage centers. Use the channel between rows.
export function wrapEdge(a, b) {
  if (!a.cluster || !b.cluster || b.row !== a.row + 1 || b.slot !== 0 || a.x < b.x + 48 || a.y >= b.y)
    return
  const lane = a.y + (b.y - a.y) * 0.262
  if (lane < a.y + a.r + 3) return
  const turn = Math.min((lane - a.y - a.r) * 0.75, 10)
  const end = Math.max(2, b.x - b.r - 3)
  const left = end - Math.min(b.r + 3, end * 0.55)
  const bend = Math.min(turn, end - left)
  return {
    d: [
      'M',
      a.x,
      a.y + a.r,
      'V',
      lane - turn,
      'Q',
      a.x,
      lane,
      a.x - turn,
      lane,
      'H',
      left + bend,
      'Q',
      left,
      lane,
      left,
      lane + bend,
      'V',
      b.y - bend,
      'Q',
      left,
      b.y,
      left + bend,
      b.y,
      'H',
      end,
    ].join(' '),
    x: (a.x + b.x) / 2,
    y: lane,
  }
}

// A result can cross the diameter of the API or execution graph. Bend that
// edge around the central procedure, so its field is readable on the wire.
export function linkCurve(a, b, bend, hub) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const dx = (b.x - a.x) / d,
    dy = (b.y - a.y) / d
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2
  if (hub) {
    const along = (hub.x - a.x) * dx + (hub.y - a.y) * dy
    const side = (hub.x - a.x) * dy - (hub.y - a.y) * dx
    const clearance = hub.r + 21 + Math.abs(dy) * 29
    if (along > 0 && along < d && Math.abs(side) < clearance) {
      const sign = Math.abs(side) < 1 ? (dx < 0 ? -1 : 1) : -Math.sign(side)
      const detour = 2 * (clearance - Math.abs(side))
      bend = sign * (Math.max(0, bend - 24) + Math.max(24, Math.min(detour, d * 0.78)))
    }
  }
  const cx = mx + dy * bend,
    cy = my - dx * bend
  function tip(from, r) {
    const len = Math.hypot(cx - from.x, cy - from.y) || 1
    return { x: from.x + ((cx - from.x) * r) / len, y: from.y + ((cy - from.y) * r) / len }
  }
  const start = tip(a, a.r),
    end = tip(b, b.r + 3)
  return {
    d: ['M', start.x, start.y, 'Q', cx, cy, end.x, end.y].join(' '),
    x: (start.x + 2 * cx + end.x) / 4,
    y: (start.y + 2 * cy + end.y) / 4,
  }
}

// In a GSOP graph several branches can leave a task and fields may travel along
// a second edge. Keep names and nodes readable first. The full text is also in
// the inspector and title, including when there is no space around a short edge.
export function makeWireLabeler(points, width, height, zoom = 1, focus) {
  const blocks = []
  const measure = (text) =>
    Array.from(text || '').reduce(
      (w, c) => w + (/[\u1100-\uffff]/u.test(c) ? 13.7 : c === ' ' ? 4 : 8),
      0,
    )
  const box = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h })
  for (const n of points.values()) {
    blocks.push(box(n.x, n.y, 2 * n.r + 12, 2 * n.r + 12))
    const lit = focus === n.id
    if (!lit && (n.cluster ? zoom < 2.2 : !(n.show ?? n.r >= 14) && n.r < 16)) continue
    const wide =
      Math.min(
        n.labelWidth && !lit ? n.labelWidth * zoom : 154,
        154,
        Math.max(measure(n.name), measure(n.sub)),
      ) + 12
    const high = n.sub ? 43 : 26
    const flip = lit && n.y + n.r + 73 > height && n.y > 90
    const shift = clamp(n.x, Math.min(width / 2, 72), Math.max(width / 2, width - 72))
    blocks.push(box(shift, n.y + (flip ? -1 : 1) * (n.r + 4 + high / 2), wide, high))
  }
  const free = (r) =>
    r.x >= 2 &&
    r.x + r.w <= width - 2 &&
    r.y > 2 &&
    r.y + r.h <= height - 12 &&
    !blocks.some((b) => b.x < r.x + r.w && r.x < b.x + b.w && b.y < r.y + r.h && r.y < b.y + b.h)
  return (p, text, type) => {
    if (!text) return null
    const str = Array.from(text)
    const full = str.length > 15 ? str.slice(0, 14).join('') + '…' : text
    for (const value of [full, ...(str.length > 10 ? [str.slice(0, 9).join('') + '…'] : [])]) {
      const wide = measure(value) + 12
      for (const dy of type === 'field' ? [0, 12, -12, 23, -23] : [0, 10, -10, 19, -19, 28, -28]) {
        for (const dx of [0, -12, 12, -23, 23]) {
          const x = p.x + dx,
            y = p.y + dy
          const label = box(x, y, wide, 22)
          if (!free(label)) continue
          blocks.push(label)
          return { x, y: y + 4, value, bounds: label }
        }
      }
    }
    return null
  }
}
