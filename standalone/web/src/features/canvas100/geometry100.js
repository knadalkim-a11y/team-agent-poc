// Deterministic layer order is only an initial layout. Free coordinates never
// feed the plan. Except at a port, no path should enter a task's occupied box.
export const snap = (n) => Math.round(n / 8) * 8
export const cardWidth114 = (compact) => (compact ? 280 : 368)
// The card already names the supplied fields. Keep their provenance for
// inspection, but don't route around a second copy of it on the connector.
const hasReceiptLabel = (line) => !line.cardFlow && !!line.data?.length
export function edgesFor(f, cardFlow = false) {
  const edges = []
  for (const { job: z } of f.jobs) {
    const destinations = new Map()
    for (const exit of z.exits) {
      if (!exit.to || !f.byJob[exit.to]) continue
      if (!destinations.has(exit.to)) destinations.set(exit.to, [])
      destinations.get(exit.to).push(exit)
    }
    for (const [to, parts] of destinations) {
      const ids = parts.map((x) => x.id)
      const label = parts.map((x) => x.text).join(' · ')
      const data = z.step.outgoing.filter((x) => x.to === to).map((x) => x.field)
      // An implicit API sequence has two successful outcomes which both
      // advance to the same job. Only distinct routes need a condition label.
      const straight =
        cardFlow && ids.includes('ok') && parts.every((x) => x.kind === 'ok' || x.kind === 'empty')
      const conditions = !straight && parts.some((x) => x.kind !== 'ok')
      const branch = z.route.mode === 'branch'
      const kind = parts.every((x) => ['empty', 'fail'].includes(x.kind))
        ? 'exception'
        : branch
          ? 'condition'
          : 'normal'
      edges.push({
        key: z.id + '~' + ids.join('~'),
        from: z.id,
        to,
        ids,
        label,
        kind,
        conditions,
        branch,
        ...(cardFlow && { cardFlow }),
        data: [...new Set(data)],
      })
    }
  }
  return edges
}
export function bounds(rects, pad = 0) {
  if (!rects.length) return { x: -160, y: 0, w: 320, h: 160 }
  const x = Math.min(...rects.map((b) => b.x)) - pad,
    y = Math.min(...rects.map((b) => b.y)) - pad
  return {
    x,
    y,
    w: Math.max(...rects.map((b) => b.x + b.w)) - x + pad,
    h: Math.max(...rects.map((b) => b.y + b.h)) - y + pad,
  }
}
export const overlaps = (a, b, pad = 0) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y
export function vacancy(rects, pos, skip = '', w = 248, h = 110) {
  const spots = Object.entries(rects)
    .filter(([k]) => k !== skip)
    .map(([k, v]) => v)
  const point = { x: snap(pos?.x ?? -w / 2), y: snap(pos?.y ?? 48) }
  function clear(x, y) {
    return spots.every((b) => !overlaps(b, { x, y, w, h }, 30))
  }
  if (clear(point.x, point.y)) return point
  for (let i = 1; i <= spots.length + 2; i++) {
    for (const [dx, dy] of [
      [0, 168],
      [296, 0],
      [-296, 0],
      [0, -168],
      [296, 168],
      [-296, 168],
    ]) {
      const x = point.x + i * dx,
        y = point.y + i * dy
      if (clear(x, y)) return { x, y }
    }
  }
  return { x: point.x, y: bounds(spots).h + 120 }
}
// Measured heights can change after an API, a result, or a file is added.
// Keep the user's columns, preserve clear space, and lift only the minimum
// vertical separation under each card. Positions in the saved plan stay intact.
export function reserveSpace100(rects, membership, outgoing) {
  const order = Object.keys(rects).sort((a, b) => rects[a].y - rects[b].y)
  for (let i = 0; i < order.length; i++) {
    const key = order[i],
      next = rects[key]
    for (let j = 0; j < i; j++) {
      const before = order[j],
        above = rects[before]
      const distinct = membership[key] !== membership[before]
      const margin = distinct ? 30 : 18
      if (next.x >= above.x + above.w + margin || above.x >= next.x + next.w + margin) continue
      const line = outgoing[before]?.find((e) => e.to === key)
      const labelled = line && (line.branch || hasReceiptLabel(line) || line.conditions)
      const clear =
        (labelled
          ? 98
          : line &&
              (distinct ||
                Math.abs(above.x + above.w / 2 - next.x - next.w / 2) > 1 ||
                outgoing[before].length > 1)
            ? 66
            : 38) +
        (distinct && membership[key] ? 44 : 0) +
        (distinct && membership[before] ? 14 : 0)
      next.y = Math.max(next.y, Math.ceil(above.y + above.h + clear))
    }
  }
}
function edgeIndex(rows, field) {
  const map = {}
  for (const e of rows) (map[e[field]] ??= []).push(e)
  return map
}
// A single chain can flow down each stage, then into the next column.
// Branches and manual positions keep the original free-layout routing. No
// coordinates from this responsive layout are persisted unless a user moves a card.
function stageColumns(f, groups, edges, xy, available) {
  if (!available || Object.keys(xy).length || !groups.length || groups.some((g) => !g.keys.length))
    return null
  const order = groups.flatMap((g) => g.keys)
  if (
    !order.length ||
    order.length !== f.jobs.length ||
    edges.length !== order.length - 1 ||
    order.some((id, i) => f.jobs[i].job.id !== id) ||
    edges.some(
      (edge, i) => edge.from !== order[i] || edge.to !== order[i + 1] || edge.branch || edge.conditions,
    )
  )
    return null
  const across = groups.length > 1 && available >= 636 && available >= groups.length * 316
  const gap = Math.round(available * 0.05)
  const padding = available <= 780 ? 9 : 12
  const groupWidth = across
    ? Math.min(
        410,
        Math.floor(available * (available <= 780 ? 0.445 : 0.43)),
        Math.floor((available - 38 - gap * (groups.length - 1)) / groups.length),
      )
    : Math.min(410, Math.max(250, available - 38))
  return { across, gap, padding, width: groupWidth - 2 * padding }
}
export function geometry100({
  f,
  groups,
  xy = {},
  sizes = {},
  expand = true,
  folded = [],
  delta = {},
  compact = false,
  cardFlow = false,
  available = 0,
  stepGap = 23,
}) {
  const edges = edgesFor(f, cardFlow)
  const columns = cardFlow && stageColumns(f, groups, edges, xy, available)
  const inset = columns?.padding ?? 14
  const parents = edgeIndex(edges, 'to'),
    children = edgeIndex(edges, 'from')
  const membership = Object.fromEntries(groups.flatMap((g) => g.keys.map((k) => [k, g])))
  const rank = {},
    levels = [],
    weight = {}
  let last = 0
  for (const { job: z } of f.jobs) {
    const k = z.id
    const enter = parents[k] || []
    const r = enter.length ? Math.max(...enter.map((e) => (rank[e.from] ?? last) + 1)) : last
    rank[k] = r
    last = Math.max(last, r)
    ;(levels[r] ??= []).push(k)
    weight[k] = enter.length
      ? enter.reduce(
          (n, e) =>
            n +
            ((weight[e.from] || 0) +
              (children[e.from].indexOf(e) + 0.5 - children[e.from].length / 2) /
                Math.pow(2, Math.min(20, r))),
          0,
        ) / enter.length
      : levels[r].length
  }
  let y = 12
  let cardGap = 0
  const natural = {},
    rects = {},
    headers = new Set(),
    rowBands = []
  const count = Math.max(1, ...levels.map((x) => x?.length || 0))
  for (const [index, row] of levels.entries()) {
    if (!row) continue
    row.sort((a, b) => weight[a] - weight[b])
    const own = row.map((k) => membership[k]?.id || '')
    const top = own.some((g) => g && !headers.has(g))
    // Multiple bypass lanes turn back at different heights. Leave space above a
    // stage heading for each extra track so the normal edge remains selectable.
    const bypasses = Math.max(
      0,
      ...row.map((k) => (parents[k] || []).filter((e) => index - rank[e.from] > 1).length),
    )
    // Card gaps already include the frame header at a stage boundary.
    if (columns?.across && top) y = 12
    const padding = cardFlow && index && !(columns?.across && top) ? (top ? 98 : cardGap) : top ? 48 : 20
    y += padding + Math.max(0, bypasses - 1) * 23
    own.forEach((g) => headers.add(g))
    const widths = row.map((k) => {
      if (columns) return columns.width
      if (cardFlow) return xy[k]?.w || cardWidth114(compact)
      if (xy[k]) return xy[k].w || 248
      if (row.length === 1) return compact ? 280 : 344
      if (row.length === 2) return compact ? 238 : 272
      return compact ? 200 : 218
    })
    const gap = !cardFlow && own.every((x) => x === own[0]) ? 28 : 52
    let x = -(widths.reduce((n, w) => n + w, 0) + gap * (row.length - 1)) / 2
    if (columns?.across)
      x +=
        (groups.indexOf(membership[row[0]]) - (groups.length - 1) / 2) *
        (columns.width + 2 * inset + columns.gap)
    let max = 0
    for (const [col, k] of row.entries()) {
      const job = f.byJob[k].job
      const w = widths[col]
      // Long graphs keep unpainted cards in the keyboard order. Reserve
      // their one-line box until ResizeObserver can measure wrapped content.
      const defaultHeight =
        cardFlow && job.apis.length === 1
          ? 100 + 32 * (expand ? job.apis[0].call?.op?.inputs?.length || 0 : 0)
          : job.apis.length
            ? expand
              ? 80 + job.apis.length * (compact ? 86 : 62)
              : 103
            : 72
      // A responsive stage may change width without changing its measured
      // height. React Flow won't emit a second height-only update in that case.
      const h = sizes[k] && (columns || sizes[k].w === w) ? sizes[k].h : defaultHeight
      const box = { x, y, w, h, row: index }
      natural[k] = box
      rects[k] = { ...box, ...(xy[k] || {}), h }
      max = Math.max(max, h)
      x += w + gap
    }
    y += max
    rowBands.push({ top: y - max, bottom: y })
    const a = row[0],
      b = levels[index + 1]?.[0]
    const simple =
      row.length === 1 &&
      levels[index + 1]?.length === 1 &&
      membership[a] === membership[b] &&
      parents[b]?.length === 1 &&
      children[a]?.length === 1 &&
      children[a][0].to === b &&
      !children[a][0].branch &&
      !hasReceiptLabel(children[a][0]) &&
      !children[a][0].conditions
    const levelEdges = row.flatMap((k) => children[k] || [])
    const reserved = levelEdges.some((e) => hasReceiptLabel(e) || membership[e.from] !== membership[e.to])
    const split = levelEdges.some((e) => e.branch || e.conditions)
    // Reserve the data receipt and the group head, not an empty lane on every edge.
    if (cardFlow) cardGap = simple ? (columns ? stepGap : 42) : split || reserved ? 98 : 66
    else y += simple ? 18 : reserved ? 115 : split ? 82 : 59
  }
  // Branch wizards can add several unpositioned tasks at once. Anchor
  // them below their parent in a free-layout document, never on top of it.
  if (Object.keys(xy).length) {
    const fixed = Object.fromEntries(Object.entries(rects).filter(([k]) => xy[k]))
    for (const [k, b] of Object.entries(rects)) {
      if (xy[k]) continue
      const ps = (parents[k] || []).filter((r) => fixed[r.from])
      const last = ps.length
        ? ps.reduce((a, e) =>
            fixed[a.from].y + fixed[a.from].h > fixed[e.from].y + fixed[e.from].h ? a : e,
          )
        : null
      const ref = last && fixed[last.from]
      const native = last && natural[last.from]
      const pt = ref
        ? {
            x: b.x + ref.x - native.x + (ref.w - native.w) / 2,
            y: Math.max(
              b.y + ref.y - native.y,
              ref.y +
                ref.h +
                (membership[k] !== membership[last.from] ||
                last.branch ||
                hasReceiptLabel(last) ||
                last.conditions
                  ? 118
                  : 38),
            ),
          }
        : b
      Object.assign(b, vacancy(fixed, pt, k, b.w, b.h))
      fixed[k] = b
    }
    reserveSpace100(rects, membership, children)
  }
  // Live drag coordinates always follow the pointer. Resolve collisions on drop.
  for (const [key, pos] of Object.entries(delta)) if (rects[key]) Object.assign(rects[key], pos)
  const visible = {},
    alias = {},
    blocks = [],
    byKey = {},
    members = {}
  const headHeight = columns ? 41 : 44
  function stageBox(keys) {
    const box = bounds(
      keys.map((k) => rects[k]),
      inset,
    )
    box.y -= headHeight - inset
    box.h += headHeight - inset + (columns ? 3 : 0)
    return box
  }
  for (const g of groups) {
    const box = stageBox(g.keys)
    const closed = folded.includes(g.id)
    const separated =
      !closed && Object.keys(rects).some((k) => membership[k] !== g && overlaps(rects[k], box))
    if (closed) {
      const id = 'bundle~' + g.id
      const w = Math.min(330, Math.max(220, box.w - 16))
      visible[id] = { x: box.x + (box.w - w) / 2, y: box.y + 26, w, h: 62, group: g }
      for (const k of g.keys) alias[k] = id
      members[id] = g.keys
      continue
    }
    const sets = separated ? g.keys.map((k) => [k]) : [g.keys]
    for (const [i, keys] of sets.entries()) {
      const b = separated ? stageBox(keys) : box
      const id = 'frame~' + g.id + '~' + i
      blocks.push({ id, ...b, group: g, keys, part: i, separated })
      members[id] = g.keys
    }
  }
  for (const [k, b] of Object.entries(rects)) {
    if (alias[k]) continue
    visible[k] = b
    members[k] = [k]
  }
  const shown = []
  for (const e of edges) {
    const from = alias[e.from] || e.from,
      to = alias[e.to] || e.to
    if (from === to) continue
    const side =
      columns?.across &&
      membership[e.from] !== membership[e.to] &&
      visible[from].x + visible[from].w < visible[to].x
    shown.push({
      ...e,
      ...(side && { side: true }),
      start: from,
      end: to,
      folded: from !== e.from || to !== e.to,
    })
  }
  const out = edgeIndex(shown, 'start'),
    inc = edgeIndex(shown, 'end')
  const mid = (k) => visible[k].x + visible[k].w / 2
  // Long conditional edges get their own side track. A short bypass runs
  // inside a longer one. Sorting both sets of ports by the same track keeps
  // each branch identifiable even on a chain of nested decisions.
  const rails = []
  if (!Object.keys(xy).length && !Object.keys(delta).length && !folded.length) {
    const long = shown
      .filter((e) => rank[e.end] - rank[e.start] > 1)
      .sort((a, b) => rank[a.end] - rank[a.start] - (rank[b.end] - rank[b.start]))
    for (const e of long) {
      const lo = rank[e.start],
        hi = rank[e.end]
      const laterals = Object.values(visible).filter((b) => b.row >= lo && b.row <= hi)
      const extent = bounds(laterals)
      const conflicts = rails.filter((r) => r.lo < hi && r.hi > lo)
      const sibling = out[e.start].indexOf(e)
      const startCenter = mid(e.start),
        endCenter = mid(e.end)
      const dir =
        startCenter < -50 && endCenter <= 0
          ? -1
          : startCenter > 50 && endCenter >= 0
            ? 1
            : sibling === 0
              ? -1
              : 1
      const side = dir
      const peers = conflicts.filter((r) => r.side === side)
      const outer = peers.length
      const x =
        side < 0
          ? Math.min(extent.x - 89, ...peers.map((r) => r.x - 53))
          : Math.max(extent.x + extent.w + 89, ...peers.map((r) => r.x + 53))
      const rail = { side, x, lo, hi, outer }
      rails.push(rail)
      e.rail = rail
      // If two paths rejoin on the same side, put the longer one lowest.
      for (const r of peers) if (r.hi === hi) r.inset = (r.inset || 0) + 1
    }
  }
  const order = (a, key) => (a.rail ? a.rail.x : mid(a[key]))
  for (const [k, b] of Object.entries(visible)) {
    const incoming = inc[k] || [],
      outgoing = out[k] || []
    const pos = (i, n, w) => b.w / 2 + (i - (n - 1) / 2) * Math.min(w, (b.w - 52) / Math.max(1, n - 1))
    incoming
      .sort((a, b) => order(a, 'start') - order(b, 'start'))
      .forEach((e, i) => {
        e.tx = pos(i, incoming.length, 42)
      })
    outgoing
      .sort((a, b) => order(a, 'end') - order(b, 'end'))
      .forEach((e, i) => {
        e.sx = pos(i, outgoing.length, 42)
      })
    // Reserve the stage heading on the first row and the merge badge on cards.
    // Otherwise the left incoming wire lands on top of a label or stage grip.
    if (incoming.length) {
      const header = blocks.find((g) => g.keys.includes(k) && g.y + headHeight === b.y)
      // With no stage heading, entering near the target leaves enough room for
      // the adjacent job's label. A stage title reserves a taller strip.
      for (const e of incoming) if (e.rail) e.rail.entry = header ? 61 : 30
      const titleWidth = header
        ? Math.min(
            98 +
              Math.min(
                117,
                Array.from(header.group.name).reduce((n, c) => n + (/\s/.test(c) ? 4 : 13), 0),
              ),
            header.w - 82,
          )
        : 0
      const spaceLeft = header ? Math.max(0, header.x + titleWidth - b.x) : 0
      const spaceRight = header ? Math.max(0, b.x + b.w - (header.x + header.w - 82)) : 0
      const min = Math.min(b.w - 51, Math.max(18, spaceLeft, incoming.length > 1 ? 108 : 0))
      const max = Math.max(min + 18, b.w - Math.max(18, spaceRight))
      const width = Math.min(42 * (incoming.length - 1), max - min)
      const start = Math.max(min, Math.min(max - width, b.w / 2 - width / 2))
      incoming.forEach((e, i) => {
        e.tx =
          columns && !header
            ? b.w / 2
            : Math.round(start + (i * width) / Math.max(1, incoming.length - 1))
      })
    }
    const ordinary = incoming.filter((e) => !e.rail)
    if (ordinary.length > 1) {
      const y = Math.max(...ordinary.map((e) => visible[e.start].y + visible[e.start].h))
      if (b.y > y + 64) for (const e of ordinary) e.mergeY = y + Math.min(45, (b.y - y) * 0.43)
    }
    byKey[k] = { incoming, outgoing, box: b, group: b.group || membership[k] }
  }
  const visualTop = Math.min(...Object.values(visible).map((r) => r.y))
  return {
    rects,
    natural,
    visible,
    alias,
    members,
    blocks,
    shown,
    byKey,
    count,
    rowBands,
    bounds: bounds(
      [
        ...Object.values(visible),
        ...blocks,
        ...rails.map((r) => ({ x: r.x - 66, y: visualTop, w: 132, h: 0 })),
      ],
      columns ? 8 : 18,
    ),
  }
}
const point = (x, y) => ({ x, y })
function simplify(points) {
  const path = []
  for (const p of points) {
    const a = path.at(-1)
    if (a && a.x === p.x && a.y === p.y) continue
    while (path.length > 1) {
      const b = path.at(-1),
        c = path.at(-2)
      if ((p.x === b.x && b.x === c.x) || (p.y === b.y && b.y === c.y)) path.pop()
      else break
    }
    path.push(p)
  }
  return path
}
function cuts(a, b, boxes) {
  for (const r of boxes) {
    if (a.x === b.x) {
      if (a.x > r.x && a.x < r.x + r.w && Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < r.y + r.h)
        return true
    } else if (a.y > r.y && a.y < r.y + r.h && Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < r.x + r.w)
      return true
  }
  return false
}
const length = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
export function rounded100(path, radius = 9) {
  if (!path.length) return ''
  const parts = ['M' + path[0].x + ',' + path[0].y]
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1],
      b = path[i],
      c = path[i + 1],
      r = Math.min(radius, length(a, b) / 2, length(b, c) / 2)
    parts.push(
      'L' +
        (b.x + Math.sign(a.x - b.x) * r) +
        ',' +
        (b.y + Math.sign(a.y - b.y) * r) +
        ' Q' +
        b.x +
        ',' +
        b.y +
        ' ' +
        (b.x + Math.sign(c.x - b.x) * r) +
        ',' +
        (b.y + Math.sign(c.y - b.y) * r),
    )
  }
  return parts.join(' ') + ' L' + path.at(-1).x + ',' + path.at(-1).y
}
// Generate simple paths first. A compressed visibility search is only needed
// when a free placement blocks all short elbows.
function detour(a, b, boxes) {
  const xs = [...new Set([a.x, b.x, ...boxes.flatMap((r) => [r.x, r.x + r.w])])].sort((a, b) => a - b)
  const ys = [...new Set([a.y, b.y, ...boxes.flatMap((r) => [r.y, r.y + r.h])])].sort((a, b) => a - b)
  const queue = [{ x: xs.indexOf(a.x), y: ys.indexOf(a.y), dir: '', p: a, cost: 0, score: 0 }]
  const seen = new Map()
  for (let limit = 0; queue.length && limit < 3000; limit++) {
    queue.sort((x, y) => y.score - x.score)
    const n = queue.pop()
    if (length(n.p, b) === 0) {
      const pts = []
      let m = n
      while (m) {
        pts.push(m.p)
        m = m.parent
      }
      return pts.reverse()
    }
    for (const [dx, dy, dir] of [
      [1, 0, 'h'],
      [-1, 0, 'h'],
      [0, 1, 'v'],
      [0, -1, 'v'],
    ]) {
      const x = n.x + dx,
        y = n.y + dy
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue
      const p = point(xs[x], ys[y])
      const cost = n.cost + length(n.p, p) + (n.dir && n.dir !== dir ? 24 : 0)
      const key = x + '~' + y + dir
      if (seen.get(key) <= cost || cuts(n.p, p, boxes)) continue
      seen.set(key, cost)
      queue.push({ x, y, p, dir, cost, score: cost + length(p, b), parent: n })
    }
  }
}
export function route100(e, visible, overrides) {
  const s = visible[e.start],
    t = visible[e.end]
  if (e.side) {
    const start = point(s.x + s.w, s.y + s.h / 2)
    const end = point(t.x, t.y + t.h / 2)
    const x = (start.x + end.x) / 2
    const path = simplify([start, point(x, start.y), point(x, end.y), end])
    return result100(path, null, e, start, end)
  }
  const start = point(s.x + e.sx, s.y + s.h),
    end = point(t.x + e.tx, t.y)
  if (
    e.cardFlow &&
    !e.conditions &&
    !e.branch &&
    start.x === end.x &&
    end.y > start.y &&
    end.y - start.y < 36
  )
    return result100([start, end], null, e, start, end)
  const a = point(start.x, start.y + 18),
    b = point(end.x, end.y - 18)
  const boxes = Object.values(visible).map((r) => ({
    x: r.x - 12,
    y: r.y - 12,
    w: r.w + 24,
    h: r.h + 24,
  }))
  let best = Infinity,
    path
  function offer(candidate, pref = 0) {
    const simp = simplify([start, ...candidate, end])
    if (simp[1].y <= start.y || simp.at(-2).y >= end.y) return
    const score =
      simp.slice(1).reduce((sum, p, i) => sum + length(simp[i], p), 0) + 20 * simp.length + pref
    if (score >= best) return
    for (let i = 1; i < candidate.length; i++) if (cuts(candidate[i - 1], candidate[i], boxes)) return
    path = simp
    best = score
  }
  if (e.rail) {
    // Enter a bypass early, away from the elbow of a nested condition.
    // Elbows at the same height can otherwise look like a four-way junction.
    const { x, inset = 0, entry = 61 } = e.rail
    const y1 = start.y + 21,
      y2 = end.y - entry - inset * 23
    return result100(
      [start, point(start.x, y1), point(x, y1), point(x, y2), point(end.x, y2), end],
      { x, y: y1 + 42 },
      e,
      start,
      end,
    )
  }
  const yGap = b.y - a.y
  if (yGap >= 0) {
    const mid =
      overrides?.y ?? e.mergeY ?? Math.min(b.y, a.y + (e.branch ? Math.min(yGap / 3, 21) : yGap / 2))
    offer([a, point(a.x, mid), point(b.x, mid), b])
    if (!path) for (const y of [a.y, b.y, (a.y + b.y) / 2]) offer([a, point(a.x, y), point(b.x, y), b], 1)
  }
  if (!path) {
    const xs = [...new Set(boxes.flatMap((r) => [r.x - 3, r.x + r.w + 3]))]
    for (const x of xs) offer([a, point(x, a.y), point(x, b.y), b])
  }
  if (!path) {
    const route = detour(a, b, boxes)
    if (route) path = simplify([start, ...route, end])
  }
  if (!path) path = simplify([start, a, point((a.x + b.x) / 2, a.y), point((a.x + b.x) / 2, b.y), b, end])
  return result100(path, null, e, start, end)
}
function result100(path, manual, e, start, end) {
  const a = path[1]
  const tag = e.branch || e.conditions || hasReceiptLabel(e)
  const segments = path
    .slice(1)
    .map((p, i) => ({ a: path[i], b: p, len: length(p, path[i]), v: p.x === path[i].x }))
    .sort((x, y) => y.len - x.len)
  const final = path.at(-2)
  const vertLen = end.y - final.y
  const slot =
    manual ||
    (e.branch && end.y - start.y > 92 && vertLen > 70
      ? { x: end.x, y: start.y + Math.min(82, (end.y - start.y) * 0.54) }
      : tag && end.y - start.y > 90 && path.length === 2
        ? { x: a.x, y: start.y + 58 }
        : { x: (segments[0].a.x + segments[0].b.x) / 2, y: (segments[0].a.y + segments[0].b.y) / 2 })
  return { d: rounded100(path), points: path, start, end, slot, segments }
}

// Find a clear piece of the actual polyline. Prefer the destination side
// for forks, and keep text clear of cards, other labels and group headings.
export function placeLines100(layout, showLinks = true) {
  const avoid = [
    ...Object.values(layout.visible).map((b) => ({
      ...b,
      x: b.x - 4,
      y: b.y - 8,
      w: b.w + 8,
      h: b.h + 16,
    })),
    ...layout.blocks.flatMap((b) => [
      { x: b.x, y: b.y, w: Math.min(184, b.w * 0.55), h: 32 },
      { x: b.x + b.w - 72, y: b.y, w: 72, h: 32 },
    ]),
  ]
  const all = layout.shown.map((e) => {
    const route = route100(e, layout.visible)
    const data = showLinks && e.data.length > 0
    const condition = e.branch || e.conditions
    const label = condition || (data && !e.cardFlow)
    const textWidth = (s) => Array.from(s).reduce((a, c) => a + (/[^\x00-\x7F]/.test(c) ? 12 : 7), 0)
    const w = label
      ? Math.min(
          e.ids.length > 2 ? 285 : 226,
          Math.max(
            condition ? textWidth(e.label) + 56 : 0,
            data && !e.cardFlow ? textWidth(e.data[0]) + 117 : 0,
          ),
        )
      : 85
    const h = data && !e.cardFlow ? 51 : 29
    return { e, route, w, h, showData: data }
  })
  // Each label belongs to one path. Look for a full-width slot clear of every
  // other segment before considering narrower positions in a dense layout.
  const tracks = all.flatMap(({ route, e }) =>
    route.segments.map(({ a, b }) => ({
      owner: e,
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y),
    })),
  )
  for (const item of all) {
    const { e, route, w, h } = item
    const candidates = [route.slot]
    for (const s of route.segments) {
      for (const t of [0.5, 0.34, 0.66, 0.22, 0.78, 0.12, 0.88]) {
        candidates.push({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t })
      }
    }
    function attempt(width, clearWires) {
      for (const v of candidates) {
        const rect = { x: v.x - width / 2, y: v.y - h / 2, w: width, h }
        if (avoid.some((b) => overlaps(b, rect, 3))) continue
        if (clearWires && tracks.some((line) => line.owner !== e && overlaps(line, rect, 6))) continue
        return { pos: { x: v.x, y: v.y, max: width }, rect }
      }
    }
    const fit = (clearWires) =>
      attempt(w, clearWires) ||
      (w > 150 && attempt(150, clearWires)) ||
      (w > 106 && attempt(106, clearWires))
    const hit = fit(true) || fit(false)
    if (hit) {
      item.pos = hit.pos
      avoid.push(hit.rect)
    } else item.pos = { ...route.slot, max: w }
  }
  return all
}
