import { useRef, useState, useEffect, useMemo, useLayoutEffect } from 'react'
import { Minus, Plus, Scan, RotateCcw, ChevronDown } from 'lucide-react'
import { baseLayout, clamp, labelPositions, sizeOf } from './layout'
import { kinds, relation } from './model'
import { Glyph, Icon, useBox } from './common'
import { Locator, useTransitionLayout } from './Navigation'

const origin = { x: 0, y: 0, k: 1 }
// Route a selected field's temporary links around existing node discs.
function bindingPath(a, b, near, focus) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const dx = (b.x - a.x) / len,
    dy = (b.y - a.y) / len
  const offset = Math.min(95, len * 0.31)
  let best
  for (const side of focus ? [0, 0.29, -0.29] : [0, 0.65, -0.65, 1.2, -1.2, 1.85, -1.85]) {
    const ctl = { x: (a.x + b.x) / 2 - dy * offset * side, y: (a.y + b.y) / 2 + dx * offset * side }
    const end = (p, gap) => {
      const d = Math.hypot(ctl.x - p.x, ctl.y - p.y) || 1
      return { x: p.x + ((ctl.x - p.x) / d) * gap, y: p.y + ((ctl.y - p.y) / d) * gap }
    }
    const u = end(a, a.r + 7),
      v = end(b, b.r + 4)
    const point = (t) => ({
      x: u.x * (1 - t) ** 2 + 2 * t * (1 - t) * ctl.x + v.x * t * t,
      y: u.y * (1 - t) ** 2 + 2 * t * (1 - t) * ctl.y + v.y * t * t,
    })
    let penalty = Math.abs(side) * 10
    for (let t = 0.03; t < 1; t += 0.036) {
      const p = point(t)
      for (const n of near)
        if (n !== a && n !== b && Math.hypot(n.x - p.x, n.y - p.y) < n.r + 8) penalty += 15
    }
    if (!best || penalty < best.penalty)
      best = {
        penalty,
        c: point(0.5),
        wire: 'M' + u.x + ',' + u.y + ' Q' + ctl.x + ',' + ctl.y + ' ' + v.x + ',' + v.y,
      }
    if (penalty === 0) break
  }
  return best
}
function localPoint(e, el) {
  let rect = el.getBoundingClientRect()
  return [e.clientX - rect.left, e.clientY - rect.top]
}
const delta = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const center = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
function wheelZoom(v, newK, x, y) {
  const k = clamp(newK, 0.49, 3.25),
    ratio = k / v.k
  return { k, x: x - (x - v.x) * ratio, y: y - (y - v.y) * ratio }
}
export default function Network({
  active: mounted,
  graph,
  visible,
  picked,
  choose,
  focus,
  types,
  onTypes = undefined,
  clear,
  route = null,
  inspectEdge,
  controls,
  system,
  pathMode = false,
  traceHover = '',
  detail = false,
  onDetail = undefined,
  seeZoom = undefined,
  scopeKey = '',
  onZoomOut = undefined,
  labels: kindTitles = undefined,
}) {
  const titles = kindTitles || kinds
  const [el, box] = useBox()
  const { w, h } = box
  const destination = useMemo(
    () => baseLayout(visible.nodes, w, h, focus, visible.edges, scopeKey ? route : null),
    [w, h, focus, visible, scopeKey, route],
  )
  const [view, setView] = useState(origin)
  const [moved, setMoved] = useState({})
  const [underPointer, setHover] = useState('')
  const hover = traceHover && visible.included.has(traceHover) ? traceHover : underPointer
  const [edgeHot, edgeHover] = useState('')
  const [drag, setDrag] = useState('')
  const [legend, setLegend] = useState(false)
  const gesture = useRef(null),
    fingers = useRef(new Map())
  const panRef = useRef(view)
  const current = useRef({})
  const [geo, finishTween] = useTransitionLayout(
    destination,
    [focus, system, scopeKey, types.join(''), pathMode].join('|'),
    w,
    h,
    mounted,
  )
  const scale = geo.unit * view.k ** 0.52
  const lit = new Set(
    focus ? visible.nodes.map((n) => n.id) : graph.neighbors[picked]?.map((n) => n.id) || [],
  )
  const tracing = visible.bindings.length > 0
  for (const e of visible.bindings) lit.add(e.target)
  const pathNodes = new Set(route || [])
  const pathEdges = new Set(
    (route || []).slice(1).flatMap((id, i) => [id + '~' + route[i], route[i] + '~' + id]),
  )
  useEffect(() => {
    seeZoom?.(view.k >= 1.28)
  }, [view.k >= 1.28])
  const fieldMode = detail || focus || tracing || view.k >= 1.28 || types.length === 1 || !!route
  const drawn = visible.nodes.filter(
    (n) => n.kind !== 'field' || fieldMode || pathNodes.has(n.id) || n.id === picked || lit.has(n.id),
  )
  const visibleNodes = drawn.map((n) => {
    const [x, y] = moved[n.id] || geo.coords[n.id]
    const px = x * view.k + view.x,
      py = y * view.k + view.y
    const sel = picked === n.id
    return { ...n, x: px, y: py, unit: scale, r: sizeOf(n.kind, sel, scale) }
  })
  const nodes = Object.fromEntries(visibleNodes.map((n) => [n.id, n]))
  const lines = visible.edges
    .filter((e) => nodes[e.source] && nodes[e.target])
    .map((e) => {
      const a = nodes[e.source],
        b = nodes[e.target]
      const active = route ? pathEdges.has(e.id) : picked && [a.id, b.id].includes(picked)
      const hot = [a.id, b.id].includes(hover) || edgeHot === e.id
      const theta = Math.atan2(b.y - a.y, b.x - a.x),
        dx = Math.cos(theta),
        dy = Math.sin(theta)
      const start = a.r + (picked === a.id ? 6 : 2)
      const end = b.r + (picked === b.id ? 8 : 4)
      const p1 = { x: a.x + dx * start, y: a.y + dy * start }
      const p2 = { x: b.x - dx * end, y: b.y - dy * end }
      const gapX = p2.x - p1.x,
        gapY = p2.y - p1.y
      const crosses = visibleNodes.some((n) => {
        if (n === a || n === b) return false
        const t = clamp(((n.x - p1.x) * gapX + (n.y - p1.y) * gapY) / (gapX ** 2 + gapY ** 2 || 1), 0, 1)
        const curve = 0.14 * t * (1 - t)
        return (
          Math.hypot(n.x - p1.x - gapX * t + curve * gapY, n.y - p1.y - gapY * t - curve * gapX) < n.r + 5
        )
      })
      const { c, wire } =
        e.kind === 'binding' || crosses
          ? bindingPath(a, b, visibleNodes, focus && !crosses)
          : {
              c: {
                x: (p1.x + p2.x) / 2 - (p2.y - p1.y) * 0.035,
                y: (p1.y + p2.y) / 2 + (p2.x - p1.x) * 0.035,
              },
              wire:
                'M' +
                [p1.x, p1.y] +
                ' Q' +
                [
                  (p1.x + p2.x) / 2 - (p2.y - p1.y) * 0.07,
                  (p1.y + p2.y) / 2 + (p2.x - p1.x) * 0.07,
                  p2.x,
                  p2.y,
                ],
            }
      return { e, a, b, active, hot, theta, wire, c, dist: Math.hypot(a.x - b.x, a.y - b.y) }
    })
  const labels = labelPositions(visibleNodes, lines, box, view.k, picked, route ? pathNodes : lit, focus)
  const labelsWithBox = Object.values(labels)
  const resetKey =
    (scopeKey || '') + '|' + system + '|' + (focus || '') + '|' + types.join('') + '|' + w + '|' + h
  const priorKey = useRef()
  useLayoutEffect(() => {
    if (!mounted || priorKey.current === resetKey) return
    priorKey.current = resetKey
    setMoved({})
    update(origin)
    setHover('')
    edgeHover('')
  }, [resetKey, mounted])
  function update(v) {
    const k = v.k
    const bounded = { k, x: clamp(v.x, w * (0.28 - k), w * 0.72), y: clamp(v.y, h * (0.28 - k), h * 0.72) }
    panRef.current = bounded
    setView(bounded)
  }
  function zoom(ratio, at = [w / 2, h / 2]) {
    const v = panRef.current
    if (onZoomOut && v.k * ratio < 0.6) {
      onZoomOut()
      return
    }
    update(wheelZoom(v, v.k * ratio, at[0], at[1]))
  }
  function fit() {
    setMoved({})
    update(origin)
  }
  function reveal(id, centerAlways = false) {
    if (!nodes[id]) return
    const { x, y } = nodes[id]
    if (centerAlways || x < 68 || x > w - 68 || y < 96 || y > h - 108) {
      update({ k: view.k, x: view.x + w / 2 - x, y: view.y + h / 2 - y })
    }
  }
  const previous = useRef(picked)
  useEffect(() => {
    if (previous.current !== picked && picked && !focus) reveal(picked)
    previous.current = picked
  }, [picked])
  current.current = { zoom, fit, reveal }
  useLayoutEffect(() => {
    controls.current = current.current
  })
  useEffect(() => {
    const root = el.current
    function wheel(e) {
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 15 : 1
      current.current.zoom(
        Math.exp(-clamp(e.deltaY * unit * (e.ctrlKey ? 0.008 : 0.00145), -0.4, 0.4)),
        localPoint(e, root),
      )
    }
    root.addEventListener('wheel', wheel, { passive: false })
    return () => root.removeEventListener('wheel', wheel)
  }, [])
  function down(e) {
    if (e.button !== 0) return
    finishTween()
    const pt = localPoint(e, el.current)
    const target = e.target.closest('[data-node]')?.dataset.node || ''
    const wire = e.target.closest('[data-line]')?.dataset.line || ''
    fingers.current.set(e.pointerId, pt)
    el.current.setPointerCapture(e.pointerId)
    if (fingers.current.size >= 2) {
      const [a, b] = [...fingers.current.values()]
      gesture.current = {
        pinch: true,
        view: panRef.current,
        d: Math.max(3, delta(a, b)),
        mid: center(a, b),
        drag: true,
      }
      setDrag('pan')
      return
    }
    gesture.current = {
      pt,
      target,
      wire,
      base: target ? moved[target] || geo.coords[target] : null,
      view: panRef.current,
      cancel: e.pointerType === 'touch' ? 7 : 4,
    }
  }
  function move(e) {
    const g = gesture.current
    if (!g || !fingers.current.has(e.pointerId)) return
    const pt = localPoint(e, el.current)
    fingers.current.set(e.pointerId, pt)
    if (g.pinch) {
      if (fingers.current.size < 2) return
      const [a, b] = [...fingers.current.values()],
        mid = center(a, b)
      const next = wheelZoom(g.view, (g.view.k * delta(a, b)) / g.d, ...g.mid)
      update({ ...next, x: next.x + mid[0] - g.mid[0], y: next.y + mid[1] - g.mid[1] })
      return
    }
    if (!g.drag && delta(g.pt, pt) < g.cancel) return
    if (!g.drag) {
      g.drag = true
      setDrag(g.target || 'pan')
      setHover('')
      edgeHover('')
    }
    const dx = pt[0] - g.pt[0],
      dy = pt[1] - g.pt[1]
    if (g.target) {
      const x = clamp(g.base[0] + dx / g.view.k, 18, w - 18)
      const y = clamp(g.base[1] + dy / g.view.k, 28, h - 32)
      setMoved((m) => ({ ...m, [g.target]: [x, y] }))
    } else update({ ...g.view, x: g.view.x + dx, y: g.view.y + dy })
  }
  function up(e) {
    const g = gesture.current
    fingers.current.delete(e.pointerId)
    if (!g) return
    if (el.current.hasPointerCapture(e.pointerId)) el.current.releasePointerCapture(e.pointerId)
    if (fingers.current.size) return
    gesture.current = null
    setDrag('')
    if (e.type === 'pointercancel' || g.drag) return
    if (g.target) choose(g.target)
    else if (g.wire) inspectEdge(visible.edges.find((x) => x.id === g.wire))
    else clear()
  }
  const legendRows = Object.entries(titles)
  const hoverSet = new Set(hover ? [hover, ...(graph.neighbors[hover] || []).map((n) => n.id)] : [])
  if (hover === picked && tracing) for (const id of lit) hoverSet.add(id)
  const edgeNodes = visible.edges.find((e) => e.id === edgeHot)
  const markerPrefix = onTypes ? 'map-tip-' : 'sharing-tip-'
  const intro = route ? '선택한 두 항목의 관계 경로' : focus ? '선택 항목의 직접 연결' : '업무 관계 지도'
  return (
    <div className={'atlasCanvas ' + (pathMode ? 'finding' : '')}>
      <div
        ref={el}
        className={'network ' + (drag ? 'dragging' : '')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label={intro}
        role="group"
      >
        <div
          className="dotplane"
          style={{
            backgroundPosition: view.x + 'px ' + view.y + 'px',
            backgroundSize: clamp(19 * view.k, 12, 30) + 'px ' + clamp(19 * view.k, 12, 30) + 'px',
          }}
        />
        <svg
          className="lines"
          width={w}
          height={h}
          viewBox={'0 0 ' + (w || 1) + ' ' + (h || 1)}
          aria-hidden="true"
        >
          <defs>
            {[
              ['line', '#b6c2d3'],
              ['selected', '#6d93ec'],
              ['hover', '#1c56ed'],
              ['binding', '#068774'],
            ].map(([id, color]) => (
              <marker
                key={id}
                id={markerPrefix + id}
                markerWidth="7"
                markerHeight="7"
                refX="6.4"
                refY="3.5"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0 .2 L6.5 3.5 L0 6.8 L1.3 3.5 Z" fill={color} />
              </marker>
            ))}
          </defs>
          {lines
            .sort((a, b) => (a.hot ? 2 : a.active ? 1 : 0) - (b.hot ? 2 : b.active ? 1 : 0))
            .map(({ e, a, b, active, hot, theta, wire, c, dist }) => {
              if (dist < a.r + b.r + 11) return null
              const type = e.kind === 'binding' ? 'binding' : hot ? 'hover' : active ? 'selected' : 'line'
              let angle = (theta * 180) / Math.PI
              if (angle > 90) angle -= 180
              if (angle < -90) angle += 180
              if (Math.abs(angle) > 30) angle = 0
              const full =
                (focus && visibleNodes.length <= 9) ||
                (view.k >= 1.28 && (active || (e.kind === 'field' && visibleNodes.length <= 25))) ||
                hot ||
                (route && active) ||
                (tracing && active)
              const label = full ? (e.uses && hot ? e.uses.length + '개 절차' : relation(e)) : ''
              const draw =
                label &&
                c.y > 62 &&
                c.y < h - 69 &&
                dist > a.r + b.r + 62 &&
                !labelsWithBox.some(
                  ({ rect: r }) => c.x > r.l - 14 && c.x < r.r + 14 && c.y > r.t - 9 && c.y < r.b + 9,
                ) &&
                !visibleNodes.some((n) => Math.hypot(n.x - c.x, n.y - c.y) < n.r + 18)
              return (
                <g
                  key={e.id}
                  className={
                    'relation ' +
                    type +
                    ((route || tracing) && !active && !hot ? ' dim' : '') +
                    (hover && !hot && !active ? ' quiet' : '')
                  }
                  data-line={e.id}
                  onPointerEnter={(ev) => {
                    if (!drag && ev.pointerType === 'mouse') edgeHover(e.id)
                  }}
                  onPointerLeave={() => edgeHover('')}
                >
                  <path d={wire} className="edge" markerEnd={'url(#' + markerPrefix + type + ')'} />
                  <path d={wire} className="edgehit" />
                  {draw && (
                    <g transform={'translate(' + c.x + ' ' + c.y + ') rotate(' + angle + ')'}>
                      <rect x="-17" y="-9" width="34" height="18" rx="5" />
                      <text dominantBaseline="central" textAnchor="middle">
                        {label}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
        </svg>
        {visibleNodes
          .sort((a, b) => (a.id === picked ? 1 : 0) - (b.id === picked ? 1 : 0))
          .map((n) => {
            const selected = n.id === picked,
              label = labels[n.id]
            const hot = hover === n.id || (edgeNodes && [edgeNodes.source, edgeNodes.target].includes(n.id))
            const faded =
              ((route && !pathNodes.has(n.id)) || (tracing && !lit.has(n.id) && !selected)) && !hot
            const quiet = !faded && hover && !hoverSet.has(n.id) && !selected
            const labelSize = n.r * 2
            const smallTarget = Math.max(labelSize + 6, geo.portrait ? 29 : 36)
            const inView = n.x >= 0 && n.x <= w && n.y > 47 && n.y < h - 42
            return (
              <button
                key={n.id}
                data-node={n.id}
                tabIndex={inView ? 0 : -1}
                aria-label={titles[n.kind] + ' ' + n.name}
                aria-pressed={selected}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    choose(n.id)
                  }
                }}
                onClick={(e) => {
                  if (e.detail === 0) choose(n.id)
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse' && !drag) setHover(n.id)
                }}
                onPointerLeave={() => setHover('')}
                className={[
                  'node',
                  n.kind,
                  n.grouped ? n.system : '',
                  lit.has(n.id) ? 'connected' : '',
                  selected ? 'picked' : '',
                  hot ? 'hot' : '',
                  faded ? 'faded' : '',
                  quiet ? 'quiet' : '',
                  pathNodes.has(n.id) ? 'onpath' : '',
                  tracing && lit.has(n.id) ? 'bound' : '',
                  drag === n.id ? 'floating' : '',
                ].join(' ')}
                style={{ left: n.x, top: n.y, width: smallTarget, height: smallTarget, '--r': n.r + 'px' }}
                onFocus={(ev) => {
                  if (ev.target.matches(':focus-visible')) setHover(n.id)
                }}
                onBlur={() => setHover('')}
              >
                <span className="disc" style={{ width: labelSize, height: labelSize }}>
                  <Glyph
                    node={n}
                    size={Math.round(n.r * (n.kind === 'field' ? 1.04 : 0.96))}
                    strokeWidth={n.kind === 'proc' ? 1.85 : 2.1}
                  />
                </span>
                {label && (
                  <span
                    className="caption"
                    style={{
                      left: label.x - n.x + smallTarget / 2,
                      top: label.y - n.y + smallTarget / 2,
                      fontSize: label.size,
                    }}
                  >
                    {n.name}
                  </span>
                )}
                {!label && hot && (
                  <span className="caption pop" style={{ top: smallTarget + 5 }}>
                    {n.name}
                  </span>
                )}
              </button>
            )
          })}
      </div>
      <div className={'legendGroup ' + (legend ? 'legendOpen' : '')}>
        <button className="legendKey floatingToolbar" onClick={() => setLegend((v) => !v)}>
          <span className="tinycolors">
            {legendRows.map(([k]) => (
              <i className={'kindDot ' + k} key={k} />
            ))}
          </span>
          범례
          <ChevronDown size={13} />
        </button>
        <div className="legend floatingToolbar">
          {legendRows.map(([id, title]) => {
            const auto = id === 'field' && !fieldMode && types.includes(id)
            const enabled = types.includes(id) && !auto
            const count = visible.nodes.filter((n) => n.kind === id).length
            return (
              <button
                key={id}
                title={
                  auto
                    ? '확대하면 표시됩니다. 지금 보려면 누르세요.'
                    : onTypes
                      ? title + ' 표시 전환'
                      : title
                }
                aria-pressed={enabled}
                disabled={!onTypes || !!focus || pathMode || (enabled && types.length === 1)}
                className={'legendItem ' + id}
                aria-label={onTypes ? title + (enabled ? ' 숨기기' : ' 표시') : title}
                onClick={() => {
                  if (id === 'field') onDetail(!enabled)
                  if (auto) return
                  onTypes(enabled ? types.filter((k) => k !== id) : [...types, id])
                }}
                data-auto={auto ? '1' : undefined}
              >
                <i className="kindDot" />
                {title}
                <span>{count}</span>
              </button>
            )
          })}
        </div>
      </div>
      {view.k >= 1.4 && w >= 655 && h >= 455 && (
        <Locator
          {...{ view, w, h, points: visibleNodes, lines, picked }}
          move={(x, y) => update({ k: view.k, x: w / 2 - x * view.k, y: h / 2 - y * view.k })}
        />
      )}
      <div className="zoom floatingToolbar" aria-label="지도 배율">
        <Icon label="축소" disabled={view.k < 0.5} onClick={() => zoom(0.82)}>
          <Minus size={16} />
        </Icon>
        <button className="numZoom" title="100%로 초기화" onClick={() => update(origin)}>
          {Math.round(view.k * 100)}%
        </button>
        <Icon label="확대" disabled={view.k > 3.24} onClick={() => zoom(1.22)}>
          <Plus size={16} />
        </Icon>
        <span />
        <Icon label="화면 맞춤" onClick={fit}>
          <Scan size={17} />
        </Icon>
      </div>
      {!!Object.keys(moved).length && (
        <button className="resetPos floatingToolbar" onClick={fit}>
          <RotateCcw size={14} />
          배치 복원
        </button>
      )}
    </div>
  )
}
