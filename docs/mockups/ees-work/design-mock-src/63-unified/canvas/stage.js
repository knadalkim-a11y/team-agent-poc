// The camera and the user's coordinates are view state. Repositioning items cannot
// change an API input, the selected job or the set of handoffs in the projection.
const NS = 'http://www.w3.org/2000/svg'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const round = (v) => Math.round(v * 100000) / 100000
const blank = () => ({ x: 0, y: 0, k: 1 })
const fresh = () => ({ spots: {}, cam: blank(), undo: [] })
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const minZoom = 0.65,
  maxZoom = 3
function limitCam(x, y, k) {
  k = clamp(k, minZoom, maxZoom)
  return { k: round(k), x: round(clamp(x, 0.24 - k, 0.76)), y: round(clamp(y, 0.24 - k, 0.76)) }
}
function svg(tag, args, parent) {
  const o = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(args)) o.setAttribute(k, v)
  parent.append(o)
  return o
}
function label(elem, text) {
  elem.textContent = text
}
function metrics(item, x, y) {
  const r = Math.max(22, item.size / 2 + 4)
  const a = { x, y, w: r, h: r }
  const b = { x, y: y + item.size / 2 + 5 + item.tagHeight / 2, w: item.half, h: item.tagHeight / 2 }
  return [a, b]
}
const overlaps = (a, b, gap = 3) =>
  Math.abs(a.x - b.x) < a.w + b.w + gap && Math.abs(a.y - b.y) < a.h + b.h + gap
function bounds(item, w, h, x, y) {
  const m = Math.max(item.half + 4, 26)
  return { x: clamp(x, m, w - m), y: clamp(y, 27, h - 10 - item.size / 2 - item.tagHeight) }
}
function captionPoint(stroke, manual, amount, caption, occupied, w, h) {
  const len = stroke.getTotalLength()
  const preferred = manual || stroke.getPointAtLength(len * amount)
  const width = caption.offsetWidth / 2,
    height = caption.offsetHeight / 2
  function tryPosition(p) {
    const space = {
      x: clamp(p.x, width + 3, w - width - 3),
      y: clamp(p.y, height + 2, h - height - 2),
      w: width,
      h: height,
    }
    if (occupied.some((q) => overlaps(q, space, 1.5))) return null
    occupied.push(space)
    return space
  }
  let good = tryPosition(preferred)
  if (good) return good
  for (const distance of [0, 14, 25, 39, 56, 78]) {
    for (const fraction of [0.5, 0.4, 0.6, 0.28, 0.72, 0.18, 0.82]) {
      const p = stroke.getPointAtLength(len * fraction)
      for (const [x, y] of [
        [0, -1],
        [0, 1],
        [1, 0],
        [-1, 0],
      ]) {
        good = tryPosition({ x: p.x + x * distance, y: p.y + y * distance })
        if (good) return good
        if (!distance) break
      }
    }
  }
  return null
}

// SVG paths and labels follow the pointer at most once per animation frame.
// This small renderer owns positioning; React owns node identity, selection,
// and both panes. Listeners are disposed together when the view changes.
export function connectStage(root, model, cache) {
  const get = (s) => root.querySelector(s)
  const stages = get('.wm-stage'),
    box = get('.wm-nodes'),
    lines = get('.wm-links')
  const labels = get('.wm-labels')
  const world = get('.wm-world'),
    notice = get('.wm-notice')
  const abort = new AbortController()
  const listen = (target, event, handler, options = {}) =>
    target.addEventListener(event, handler, { ...options, signal: abort.signal })
  let graph,
    gesture = null,
    swallow = false,
    drawFrame = 0
  const fingers = new Map()
  function landing(item, x, y) {
    const { w, h, data } = graph
    const others = Object.values(data)
      .filter((v) => v !== item)
      .flatMap((v) => metrics(v, v.x, v.y))
    const free = (p) => metrics(item, p.x, p.y).every((b) => others.every((t) => !overlaps(t, b, 2)))
    const ideal = bounds(item, w, h, x, y)
    if (free(ideal)) return ideal
    for (let radius = 4; radius < 128; radius += 4) {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const p = bounds(item, w, h, x + Math.cos(a) * radius, y + Math.sin(a) * radius)
        if (free(p)) return p
      }
    }
    return { x: item.startX, y: item.startY }
  }

  function render() {
    if (gesture) cancelGesture()
    const vw = stages.clientWidth,
      vh = stages.clientHeight
    if (!vw || !vh) return
    const mode = model.kind,
      picked = model.pick
    const portrait = vw < 535
    const compact = mode === 'all' && model.id === 'all'
    // Keep every node reachable in a short viewport. Scale the actual world, not
    // the page or the controls, and undo that scale in the pointer coordinates.
    const minimum = compact
      ? portrait
        ? 445
        : 412
      : mode === 'area'
        ? 442
        : mode === 'subjects'
          ? 326
          : mode === 'home'
            ? 354
            : 382
    const fit = Math.min(1, vh / minimum),
      w = vw / fit,
      h = vh / fit
    const small = portrait || (mode === 'home' && w < 648)
    world.style.width = w + 'px'
    world.style.height = h + 'px'
    world.style.setProperty('--boost', Math.min(1.34, 1 / fit))
    world.toggleAttribute('data-reduced', fit < 0.92)
    const key = model.key + (small ? ':small' : '')
    if (!cache.has(key)) cache.set(key, fresh())
    const layout = cache.get(key)
    const data = Object.create(null)
    const modePad =
      mode === 'all'
        ? compact
          ? 0.08
          : 0.14
        : mode === 'area'
          ? 0.085
          : mode === 'subjects'
            ? 0.12
            : 0.14
    const pad = small
      ? mode === 'area'
        ? 36
        : compact
          ? 40
          : 54
      : clamp(w * modePad, compact ? 55 : 66, 112)
    const top = small ? 33 : clamp(h * 0.075, 37, 73),
      bottom = small ? 56 : clamp(h * 0.125, 68, 115)
    const fx = (x) => pad + (x * (w - 2 * pad)) / 100,
      fy = (y) => top + (y * (h - top - bottom)) / 100
    const weight = small ? 0 : clamp(Math.min((w - 605) / 320, (h - 410) / 210), 0, 1)
    for (const element of box.querySelectorAll('button')) {
      const n = model.nodes.find((x) => x.id === element.dataset.id)
      const selected = n.id === picked
      const [xx, yy, mx = xx, my = yy] = n.where
      let x = fx(small ? mx : xx),
        y = fy(small ? my : yy)
      const size = Math.round(
        (compact || mode === 'area'
          ? selected
            ? 43
            : n.kind === 'system'
              ? 38
              : small
                ? 30
                : 33
          : selected
            ? 47
            : small
              ? 36
              : 40) +
          weight * (selected ? 12 : 10),
      )
      if (mode === 'area' && small) {
        x = n.kind === 'area' ? 38 : n.kind === 'scope' ? w * (0.4 + (mx - 33) * 0.005) : w * 0.805
      }
      if (mode === 'area' && n.kind === 'proc' && small) y = top + (yy * (h - top - 74)) / 100
      element.style.setProperty('--size', size + 'px')
      data[n.id] = { ...n, x, y, size, el: element }
    }
    graph = { mode, w, h, layout, data, paint, vw, vh, fit }
    for (const item of Object.values(data)) {
      const tag = item.el.querySelector('.wm-name')
      item.half = tag.offsetWidth / 2
      item.tagHeight = tag.offsetHeight
      Object.assign(item, bounds(item, w, h, item.x, item.y))
      item.baseX = item.startX = item.x
      item.baseY = item.startY = item.y
      const pt = layout.spots[item.id]
      if (pt) Object.assign(item, bounds(item, w, h, w * pt[0], h * pt[1]))
    }
    // Prioritise the node labels over preferred coordinates in crowded layouts.
    for (const item of Object.values(data)) {
      if (layout.spots[item.id] || small || h < 505 || w < 785) {
        Object.assign(item, landing(item, item.x, item.y))
      }
    }
    function tip(x, y, dx, dy, c) {
      const r = Math.atan2(dy, dx)
      svg(
        'path',
        {
          d: 'M-4 -3L0 0 -4 3',
          fill: 'none',
          stroke: c,
          'stroke-width': 1.65,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          transform: 'translate(' + x + ' ' + y + ') rotate(' + (r * 180) / Math.PI + ')',
        },
        lines,
      )
    }
    function paint() {
      const occupied = []
      for (const item of Object.values(data)) {
        item.el.style.left = item.x + 'px'
        item.el.style.top = item.y + 'px'
        occupied.push(...metrics(item, item.x, item.y))
      }
      lines.replaceChildren()
      labels.replaceChildren()
      const captions = []
      for (const { a: from, b: to, type: t, label: cap, arc } of model.links) {
        const a = data[from],
          b = data[to],
          focus = from === picked || to === picked
        const dx = b.x - a.x,
          dy = b.y - a.y
        let bend = small && arc ? -90 / Math.max(100, Math.hypot(dx, dy)) : arc || 0
        if (t === 'field') {
          const center = data[model.proc.id]
          const distance = Math.hypot(dx, dy)
          const offset = dx * (center.y - (a.y + b.y) / 2) - dy * (center.x - (a.x + b.x) / 2)
          const clear = Math.abs(offset) / Math.max(1, distance)
          if (clear < 75)
            bend = (offset > 0 ? -1 : 1) * clamp((155 - 2 * clear) / Math.max(100, distance), 0.12, 0.64)
        }
        const cx = (a.x + b.x) * 0.5 - dy * bend,
          cy = (a.y + b.y) * 0.5 + dx * bend
        const normalize = (q, extra) => {
          const k = (q.size * 0.5 + extra) / Math.max(1, Math.hypot(q.y - cy, q.x - cx))
          return { x: q.x + (cx - q.x) * k, y: q.y + (cy - q.y) * k }
        }
        const start = normalize(a, t === 'both' ? 6 : 3),
          end = normalize(b, t === 'member' ? 3 : 6)
        const color =
          t === 'field'
            ? 'var(--jade)'
            : t === 'branch'
              ? 'var(--focus)'
              : t === 'member' && compact
                ? focus
                  ? 'var(--sub)'
                  : 'var(--wire)'
                : focus
                  ? 'var(--focus)'
                  : t === 'member'
                    ? 'var(--wire)'
                    : 'var(--quietEdge)'
        const sx = a.x + a.size / 2 + 3,
          ex = b.x - b.size / 2 - 3,
          between = (ex - sx) * 0.47
        const route =
          mode === 'area' && b.short && ex > sx + 8
            ? 'M' +
              sx +
              ' ' +
              a.y +
              ' C' +
              (sx + between) +
              ' ' +
              a.y +
              ' ' +
              (ex - between) +
              ' ' +
              b.y +
              ' ' +
              ex +
              ' ' +
              b.y
            : 'M' + start.x + ' ' + start.y + ' Q' + cx + ' ' + cy + ' ' + end.x + ' ' + end.y
        const line = svg(
          'path',
          {
            d: route,
            'data-from': from,
            'data-to': to,
            stroke: color,
            fill: 'none',
            'stroke-width': focus ? 1.85 : t === 'member' ? 1.15 : 1.35,
            'stroke-linecap': 'round',
          },
          lines,
        )
        if (t === 'field') line.setAttribute('stroke-dasharray', '4 4')
        if (t !== 'member' && t !== 'branch') tip(end.x, end.y, end.x - cx, end.y - cy, color)
        if (t === 'both') tip(start.x, start.y, start.x - cx, start.y - cy, color)
        if (cap) {
          const caption = document.createElement('span')
          caption.className = 'wm-caption' + (focus && t !== 'field' ? ' wm-lit' : '')
          caption.textContent = cap
          const manual = null
          if (t === 'field') caption.style.color = 'var(--jade)'
          caption.dataset.from = from
          caption.dataset.to = to
          labels.append(caption)
          captions.push({
            line,
            caption,
            manual,
            amount: from === 'incident' && to === 'analysis' ? 0.62 : 0.5,
          })
        }
      }
      for (const { line, caption, manual, amount } of captions) {
        const pos = captionPoint(line, manual, amount, caption, occupied, w, h)
        if (pos) {
          caption.style.left = pos.x + 'px'
          caption.style.top = pos.y + 'px'
        } else caption.hidden = true
      }
    }
    paint()
    showCamera()
  }
  function showCamera() {
    const { vw: w, vh: h, fit, layout } = graph
    const { x, y, k } = layout.cam
    world.style.transform = 'translate(' + x * w + 'px,' + y * h + 'px) scale(' + k * fit + ')'
    stages.style.backgroundPosition = x * w + 6 + 'px ' + (y * h + 6) + 'px'
    stages.style.backgroundSize = 18 * k + 'px ' + 18 * k + 'px'
    const changed = Object.keys(layout.spots).length > 0
    get('.wm-drag-hint').hidden = changed
    get('.wm-position').hidden = !changed
    get('.wm-undo').disabled = !layout.undo.length
    label(get('.wm-percent'), Math.round(k * 100) + '%')
    get('.wm-minus').disabled = k <= minZoom
    get('.wm-plus').disabled = k >= maxZoom
  }
  function zoomAt(origin, source, dest, newK) {
    const { w, h, layout } = graph
    const k = clamp(newK, minZoom, maxZoom),
      ratio = k / origin.k
    layout.cam = limitCam(
      dest.x / w - (source.x / w - origin.x) * ratio,
      dest.y / h - (source.y / h - origin.y) * ratio,
      k,
    )
    showCamera()
  }
  function zoom(factor, point) {
    if (!graph || gesture) return
    const { w, h, layout } = graph
    const anchor = point || { x: w / 2, y: h / 2 }
    zoomAt(layout.cam, anchor, anchor, layout.cam.k * factor)
  }
  function local(e) {
    const rect = stages.getBoundingClientRect()
    return { x: (e.clientX - rect.left) / graph.fit, y: (e.clientY - rect.top) / graph.fit }
  }
  function schedule() {
    if (!drawFrame)
      drawFrame = requestAnimationFrame(() => {
        drawFrame = 0
        graph.paint()
      })
  }
  function flush() {
    cancelAnimationFrame(drawFrame)
    drawFrame = 0
    graph.paint()
  }
  function record(item, origin) {
    const { w, h, layout } = graph
    const next = landing(item, item.x, item.y)
    Object.assign(item, next)
    if (near(item, origin) < 0.75) {
      item.x = origin.x
      item.y = origin.y
    } else {
      layout.undo.push({ id: item.id, before: layout.spots[item.id] })
      if (layout.undo.length > 30) layout.undo.shift()
      if (Math.hypot(item.x - item.baseX, item.y - item.baseY) < 1) delete layout.spots[item.id]
      else layout.spots[item.id] = [round(item.x / w), round(item.y / h)]
      label(notice, item.name + ' 위치 변경')
    }
    flush()
    showCamera()
  }
  function release() {
    delete stages.dataset.moving
    box.querySelector('[data-held]')?.removeAttribute('data-held')
    gesture = null
    const ids = [...fingers.keys()]
    fingers.clear()
    for (const id of ids) {
      for (const node of [stages, ...box.querySelectorAll('button')]) {
        if (node.hasPointerCapture(id)) node.releasePointerCapture(id)
      }
    }
  }
  function cancelGesture() {
    if (!gesture) return
    const { node, origin, initial } = gesture
    swallow = true
    if (node) Object.assign(node, origin)
    graph.layout.cam = initial
    release()
    flush()
    showCamera()
  }
  function down(e) {
    if (e.button !== 0 || !graph || fingers.size >= 2) return
    const p = local(e),
      el = e.target.closest('.wm-node')
    const node = el ? graph.data[el.dataset.id] : null
    if (e.isTrusted) (el || stages).setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, p)
    if (fingers.size === 1) {
      const cam = { ...graph.layout.cam }
      swallow = false
      const origin = node ? { x: node.x, y: node.y } : null
      if (node) {
        node.startX = node.x
        node.startY = node.y
      }
      gesture = { node, origin, start: p, cam, initial: cam, kind: node ? 'node' : 'pan', moving: false }
      return
    }
    const [a, b] = fingers.values()
    if (gesture.node) {
      Object.assign(gesture.node, gesture.origin)
      gesture.node.el.removeAttribute('data-held')
      flush()
    }
    swallow = true
    stages.dataset.moving = 'pinch'
    gesture = {
      kind: 'pinch',
      cam: { ...graph.layout.cam },
      initial: gesture.initial,
      moving: true,
      start: middle(a, b),
      dist: Math.max(5, near(a, b)),
    }
  }
  function move(e) {
    const g = gesture
    if (!g || !fingers.has(e.pointerId)) return
    const p = local(e)
    fingers.set(e.pointerId, p)
    if (g.kind === 'pinch') {
      const [a, b] = fingers.values()
      if (b) zoomAt(g.cam, g.start, middle(a, b), (g.cam.k * near(a, b)) / g.dist)
      return
    }
    if (!g.moving) {
      if (near(g.start, p) < (e.pointerType === 'touch' ? 7 : 4)) return
      g.moving = swallow = true
      stages.dataset.moving = g.kind
      if (g.node) g.node.el.dataset.held = ''
    }
    const { w, h, layout } = graph
    const dx = p.x - g.start.x,
      dy = p.y - g.start.y
    if (g.node) {
      const next = bounds(g.node, w, h, g.origin.x + dx / g.cam.k, g.origin.y + dy / g.cam.k)
      Object.assign(g.node, next)
      schedule()
    } else {
      layout.cam = limitCam(g.cam.x + dx / w, g.cam.y + dy / h, g.cam.k)
      showCamera()
    }
  }
  function up(e) {
    if (!gesture || !fingers.has(e.pointerId)) return
    move(e)
    fingers.delete(e.pointerId)
    const g = gesture
    if (g.kind === 'pinch' && fingers.size) {
      gesture = {
        kind: 'pan',
        moving: true,
        cam: { ...graph.layout.cam },
        initial: g.initial,
        start: fingers.values().next().value,
      }
      return
    }
    release()
    if (!g.moving) return
    if (g.node) record(g.node, g.origin)
  }
  listen(stages, 'pointerdown', down)
  listen(stages, 'pointermove', move)
  listen(stages, 'pointerup', up)
  for (const event of ['pointercancel', 'lostpointercapture']) {
    listen(stages, event, (e) => {
      if (fingers.has(e.pointerId)) cancelGesture()
    })
  }
  listen(window, 'blur', cancelGesture)
  listen(
    stages,
    'click',
    (e) => {
      if (swallow && (e.detail || e.pointerType)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { capture: true },
  )
  listen(
    stages,
    'wheel',
    (e) => {
      if (gesture || !graph) return
      e.preventDefault()
      const speed = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? graph.h : 1
      zoom(Math.exp(clamp(-e.deltaY * speed * (e.ctrlKey ? 0.008 : 0.0018), -0.6, 0.6)), local(e))
    },
    { passive: false },
  )
  listen(get('.wm-minus'), 'click', () => zoom(0.8))
  listen(get('.wm-plus'), 'click', () => zoom(1.25))
  listen(get('.wm-percent'), 'click', () => zoom(1 / graph.layout.cam.k))
  listen(get('.wm-fit'), 'click', () => {
    cancelGesture()
    graph.layout.cam = blank()
    showCamera()
    label(notice, '지도 전체 보기')
  })
  function undo() {
    cancelGesture()
    const { layout } = graph
    const move = layout.undo.pop()
    if (!move) return
    if (move.before) layout.spots[move.id] = move.before
    else delete layout.spots[move.id]
    render()
    label(notice, '마지막 이동 취소')
  }
  listen(get('.wm-undo'), 'click', undo)
  listen(get('.wm-reset'), 'click', () => {
    cancelGesture()
    Object.assign(graph.layout, fresh())
    render()
    label(notice, '현재 지도의 기본 배치 복원')
  })
  function reveal(node) {
    const { w, h, layout } = graph
    const { k, x, y } = layout.cam
    const px = w * x + node.x * k,
      py = h * y + node.y * k
    const margin = Math.min(w * 0.45, (node.half + 5) * k)
    const targetX = clamp(px, margin, w - margin),
      targetY = clamp(py, 28 * k, h - (node.size / 2 + node.tagHeight + 11) * k)
    if (px !== targetX || py !== targetY) {
      layout.cam = limitCam(x + (targetX - px) / w, y + (targetY - py) / h, k)
      showCamera()
    }
  }
  listen(
    window,
    'keydown',
    (e) => {
      if (gesture && e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        cancelGesture()
        label(notice, '이동 취소')
      }
    },
    { capture: true },
  )
  listen(stages, 'focusin', (e) => {
    if (gesture || !graph || !e.target.matches('.wm-node:focus-visible')) return
    const item = graph.data[e.target.dataset.id]
    if (item && item.el === e.target) reveal(item)
  })
  listen(root, 'keydown', (e) => {
    if (gesture || !graph) return
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.shiftKey &&
      e.key.toLowerCase() === 'z' &&
      graph.layout.undo.length
    ) {
      e.preventDefault()
      undo()
      return
    }
    const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
      e.key
    ]
    if (!direction || !e.target.matches('.wm-node') || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    const node = graph.data[e.target.dataset.id]
    const origin = { x: node.x, y: node.y }
    const unit = e.shiftKey ? 24 : 8
    node.startX = node.x
    node.startY = node.y
    node.x += direction[0] * unit
    node.y += direction[1] * unit
    record(node, origin)
    reveal(node)
  })

  render()
  const resize = new ResizeObserver(() => {
    if (stages.clientWidth !== graph?.vw || stages.clientHeight !== graph?.vh) render()
  })
  resize.observe(stages)
  document.fonts?.ready.then(() => {
    if (!abort.signal.aborted && !gesture) render()
  })
  return () => {
    abort.abort()
    resize.disconnect()
    cancelAnimationFrame(drawFrame)
    if (gesture) release()
  }
}
