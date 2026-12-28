// A single drawing space per map, shared by neutral, confirmed and moving lines.
// These are pixel boxes of *rendered* elements in that map, never column percentages.
const middle = (r) => r.left + r.width / 2
const half = (r) => r.top + r.height / 2
const bottom = (r) => r.top + r.height
const close = (a, b) => Math.abs(a - b) < 0.25
const pos = (x, y) => x + ' ' + y

// Only turn at a decision or merge. A long outside bypass has the same tangent
// and radius as the two shorter branches, including at fractional CSS zoom.
function arm(x, y, to, end, split) {
  if (close(x, to)) return ' V' + end
  const sign = Math.sign(to - x)
  const radius = Math.min(13, Math.abs(to - x) / 2, (end - y) / 2)
  return split
    ? ' H' + (to - sign * radius) + ' Q' + pos(to, y) + ' ' + pos(to, y + radius) + ' V' + end
    : ' V' + (end - radius) + ' Q' + pos(x, end) + ' ' + pos(x + sign * radius, end) + ' H' + to
}
function triangle(x, y, direction = 0) {
  // End at the card boundary. The line and its tip always use the same centre.
  const a = direction ? [x - direction * 7.3, y - 4.3] : [x - 4.3, y - 7.3]
  const b = direction ? [a[0], y + 4.3] : [x + 4.3, a[1]]
  return 'M' + pos(...a) + ' L' + pos(x, y) + ' ' + pos(...b) + ' Z'
}

// view.cards is keyed by job id, view.stops by the job owning the terminal exit.
// The graph determines which edges exist. DOM measurements supply only positions.
export function connectRoutes(layout, view) {
  const { source, join, lanes, review, work } = layout
  const { cards, stops, fork, merge, turn, meet } = view
  const nested = layout.kind === 'nested'
  const first = cards.get(source.id),
    last = cards.get(join.id)
  const inside = lanes.map((l) => cards.get(l.jobs[0]?.id))
  if (
    !fork ||
    !merge ||
    !meet ||
    inside.some((v, i) => !v && (!nested || i !== 2)) ||
    (nested && (!turn || !view.bypass))
  )
    return null
  const branchY = fork.top + 1,
    mergeY = bottom(merge) - 1
  const axis = middle(fork)
  const x = (r) => (close(middle(r), axis) ? axis : middle(r))
  const sx = first ? x(first) : axis,
    jx = last ? x(last) : axis
  const start = first ? bottom(first) : branchY
  // With the next stage folded, stop at the merge caption. No floating arrow.
  const finish = last ? last.top : meet.top
  if (start > branchY || branchY >= mergeY || mergeY >= finish) return null

  const routes = [],
    nodes = new Map(),
    heads = new Map()
  function add(from, to, path, through, point) {
    const edges = from.exits.filter((e) => (to ? e.to === to.id : !e.to))
    if (!edges.length) return
    const index = routes.length
    routes.push({ from: from.id, to: to?.id || '', keys: edges.map((e) => e.id), d: path })
    for (const [px, py] of through) {
      const key = pos(px, py)
      if (!nodes.has(key)) nodes.set(key, { cx: px, cy: py, items: [] })
      nodes.get(key).items.push(index)
    }
    // Small, open chevrons distinguish inbound hand-offs from a new split.
    // A card itself has only one solid arrow, even with three incoming routes.
    const guide = (px, py, dir) => {
      const back = px - 4 * dir
      const d = 'M' + pos(back, py - 4) + ' L' + pos(px, py) + ' ' + pos(back, py + 4)
      heads.set('inlet ' + index, { d, 'data-inlet97': '', items: [index] })
    }
    if (to === join) {
      const laneX = from === source ? middle(view.bypass) : x(cards.get(from.id))
      const dir = Math.sign(jx - laneX)
      if (Math.abs(laneX - jx) > 58) guide(jx - 28 * dir, mergeY, dir)
    }
    if (nested && from === review && to === work && view.bridge) {
      const cx = x(cards.get(work.id))
      const gap = cx - view.bridge.left - view.bridge.width
      if (gap > 18) guide(cx - Math.min(16, gap / 2 - 1), half(turn), 1)
    }
    if (point) {
      const key = to?.id || 'stop ' + from.id
      if (!heads.has(key)) heads.set(key, { d: triangle(...point), items: [] })
      heads.get(key).items.push(index)
    }
  }

  const trunk = 'M' + pos(sx, start) + ' V' + branchY
  const atFork = [sx, branchY],
    atMerge = [jx, mergeY]
  const end = ' V' + finish
  const lastTip = last && [jx, finish]
  const toArm = (target, y) => trunk + arm(sx, branchY, target, y, true)
  const toEnd = (target, y) => arm(target, y, jx, mergeY, false) + end
  const wireDown = (job, rect) => {
    const px = x(rect)
    add(source, job, toArm(px, rect.top), [atFork], [px, rect.top])
  }
  const wireOut = (job, rect) => {
    const px = x(rect),
      py = bottom(rect)
    const stop = stops.get(job.id)
    const usable = stop && half(stop) > py && half(stop) < mergeY
    const joints = [atMerge]
    const depart = 'M' + pos(px, py)
    if (usable) {
      const target = middle(stop) > px ? stop.left : stop.left + stop.width
      const y = half(stop)
      if (Math.abs(target - px) > 9) {
        const split = [px, y]
        joints.push(split)
        add(job, null, depart + ' V' + y + ' H' + target, [split], [target, y, Math.sign(target - px)])
      }
    }
    add(job, join, depart + toEnd(px, py), joints, lastTip)
  }

  if (nested) {
    const [a, b] = inside
    const ax = x(a),
      bx = x(b),
      cy = half(turn)
    if (bottom(a) >= cy || cy >= b.top) return null
    const side = [ax, cy],
      inner = [bx, cy]
    const straight = 'M' + pos(ax, bottom(a)) + ' V' + cy
    wireDown(review, a)
    add(source, work, toArm(bx, b.top), [atFork, inner], [bx, b.top])
    const outer = middle(view.bypass)
    const halfway = (branchY + mergeY) / 2
    add(source, join, toArm(outer, halfway) + toEnd(outer, halfway), [atFork, atMerge], lastTip)
    add(review, work, straight + ' H' + bx + ' V' + b.top, [side, inner], [bx, b.top])
    add(review, join, straight + toEnd(ax, cy), [side, atMerge], lastTip)
    wireOut(work, b)
  } else {
    lanes.forEach(({ jobs: [job] }, i) => {
      wireDown(job, inside[i])
      wireOut(job, inside[i])
    })
  }
  return { routes, nodes: [...nodes.values()], heads: [...heads.values()] }
}

export function matchesReceipt(route, trace) {
  const state = trace?.jobs?.[route.from]
  return !!state?.key && route.keys.includes(state.key) && (state.to || '') === route.to
}
