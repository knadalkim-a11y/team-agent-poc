import { useEffect, useRef, useState, useMemo } from 'react'
import {
  Plus,
  Minus,
  Maximize,
  RotateCcw,
  Undo2,
  Factory,
  Anvil,
  Activity,
  Settings2,
  Siren,
} from 'lucide-react'
import { useBox, Icon } from './model/common'
import { atlasLayout, clamp } from './atlasLayout'
import { byId, adj, goals, other, purposes } from './atlasModel'
const blank = () => ({ x: 0, y: 0, z: 1, spots: {}, undo: [] })
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const goalIcon = { setup: Settings2, ops: Activity, incident: Siren }
const inks = { setup: '#7756c6', ops: '#0f9285', incident: '#d16a36' }
function wire(a, b, edge, focus) {
  const length = Math.max(0.01, distance(a, b)),
    u = (b.x - a.x) / length,
    v = (b.y - a.y) / length
  const reverse = edge.r && adj.get(edge.b).some((t) => t.to === edge.a)
  const bend = reverse
    ? Math.max(focus ? 60 : 25, length * 0.17)
    : !edge.r
      ? 0
      : focus
        ? 0
        : Math.min(length * 0.1, 48)
  const c = { x: (a.x + b.x) / 2 - v * bend, y: (a.y + b.y) / 2 + u * bend }
  const trim = (p, gap) => {
    const f = Math.min(0.48, gap / Math.max(1, distance(p, c)))
    return [p.x + (c.x - p.x) * f, p.y + (c.y - p.y) * f].join(',')
  }
  return {
    d: 'M' + trim(a, a.r) + ' Q' + c.x + ',' + c.y + ' ' + trim(b, b.r + (edge.r ? 3 : 0)),
    x: c.x + v * bend * 0.38,
    y: c.y - u * bend * 0.38,
  }
}
function topTarget(ev) {
  return ev.target.closest('[data-hit]')?.dataset.hit
}
const textWidth = (s) => Array.from(s).reduce((x, c) => x + (/[가-힣]/.test(c) ? 12.3 : 6.4), 0)
function labelsFor(nodes, spot, hot, close, w, h, scale) {
  const known = []
  const matches = nodes
    .filter((n) => n.p)
    .sort(
      (a, b) =>
        Number(b.id === hot) - Number(a.id === hot) ||
        Number(close.has(b.id)) - Number(close.has(a.id)) ||
        b.r - a.r,
    )
  const fit = (x, y, dx, dy, force) => {
    if (
      !force &&
      (x < dx ||
        x > w - dx ||
        y < dy ||
        y > h - dy ||
        known.some((m) => Math.abs(m.x - x) < dx + m.dx + 3 && Math.abs(m.y - y) < dy + m.dy + 3))
    )
      return false
    known.push({ x, y, dx, dy })
    return true
  }
  const labels = []
  const featured = new Set()
  // Label a few branching procedures in available space. Never cover another dot.
  const open = scale > 1.5 || nodes.length < 120
  const budget =
    scale >= 1.75 ? 1000 : w < 600 ? 0 : open ? Math.ceil((w * h) / 42000) : Math.ceil((w * h) / 94000)
  const activeArea = spot[hot]?.kind === 'area'
  for (const n of nodes)
    if (n.kind === 'area' || n.kind === 'scope') fit(n.x, n.y, n.kind === 'area' ? 51 : 30, 17, true)
  for (const n of matches) {
    const active = hot === n.id
    const highlight = close.has(n.id) && !activeArea
    if (
      !highlight &&
      (labels.length >= budget || (!open && featured.has(n.area)) || (!open && adj.get(n.id).length < 2))
    )
      continue
    if (n.x < 0 || n.y < 0 || n.x > w || n.y > h) continue
    const len = textWidth(n.label) / 2 + 8
    const x = clamp(n.x, len + 4, w - len - 4)
    for (const dir of [n.y > h * 0.88 ? -1 : 1, n.y > h * 0.88 ? 1 : -1]) {
      const y = n.y + dir * (n.r + 15)
      if (
        !active &&
        matches.some((m) => n !== m && Math.abs(m.x - x) < len + m.r + 2 && Math.abs(m.y - y) < 12 + m.r)
      )
        continue
      if (fit(x, y, len, 10, active)) {
        featured.add(n.area)
        labels.push({ ...n, x, y, active })
        break
      }
    }
  }
  return labels
}

// Reserve space for the name below each node. Prefer the condition on the
// arrow, then slide it along the arrow. Compact markers retain the full label.
function conditionPositions(edges, nodes, width, height) {
  const small = width < 680
  const occupied = []
  for (const n of Object.values(nodes)) {
    const tw = Math.min(
      textWidth(n.label) * (small ? 0.94 : 1.12) + 8,
      width < 550 ? 78 : small ? 106 : 220,
    )
    occupied.push(
      { x: n.x, y: n.y, dx: n.r + 4, dy: n.r + 4 },
      { x: n.x, y: n.y + n.r + 25, dx: tw / 2 + 2, dy: width < 550 ? 21 : small ? 17 : 21 },
    )
  }
  function fits(box) {
    const { x, y, dx, dy } = box
    return (
      x > dx &&
      x < width - dx &&
      y > dy &&
      y < height - dy &&
      !occupied.some((b) => Math.abs(x - b.x) < dx + b.dx + 2 && Math.abs(y - b.y) < dy + b.dy + 2)
    )
  }
  return [...edges]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((edge) => {
      const a = nodes[edge.a],
        b = nodes[edge.b]
      const tw = textWidth(edge.r.condition) * (small ? 0.92 : 1) + (small ? 15 : 24)
      const limit = small ? 95 : 145
      for (const mini of [false, true]) {
        const dx = mini ? 12 : Math.min(tw, limit) / 2 + 1,
          dy = mini ? 12 : tw > limit ? 26 : 15
        for (const offset of [0, 0.09, -0.09, 0.19, -0.19, 0.27, -0.27]) {
          const place = { x: edge.x + offset * (b.x - a.x), y: edge.y + offset * (b.y - a.y), dx, dy }
          if (fits(place)) {
            occupied.push(place)
            return { ...edge, x: place.x, y: place.y, mini }
          }
        }
      }
      // When a branch is shorter than its captions, put a marker beside it
      // and join it to the exact arrow without moving either procedure.
      for (let radius = 14; radius < 105; radius += 10) {
        for (let step = 0; step < 16; step++) {
          const angle = (step * Math.PI) / 8
          const place = {
            x: edge.x + radius * Math.cos(angle),
            y: edge.y + radius * Math.sin(angle),
            dx: 12,
            dy: 12,
          }
          if (!fits(place)) continue
          occupied.push(place)
          return { ...edge, mini: true, x: place.x, y: place.y, leader: [edge.x, edge.y] }
        }
      }
      return { ...edge, mini: true }
    })
}
export default function AtlasStage({
  rows,
  mode,
  focus,
  hops,
  direction,
  featured,
  roleLens,
  goal,
  relation,
  selection,
  chosenEdge,
  activate,
  inspect,
  cache,
  viewKey,
  showRoutes,
}) {
  const [ref, { w, h }] = useBox()
  const [view, change] = useState(() => cache.get(viewKey) || blank())
  const [hover, over] = useState('')
  const drag = useRef({ points: new Map() }).current
  const current = useRef(view)
  const save = (next) => {
    current.current = next
    change(next)
    cache.set(viewKey, next)
  }
  const raw = useMemo(
    () =>
      atlasLayout(
        { rows, mode, focus, hops, relation, featured, direction, roleLens },
        Math.max(20, w),
        Math.max(20, h - (featured && w < 640 ? 56 : h > 340 ? 46 : 25)),
      ),
    [rows, w, h, mode, focus, hops, relation, featured, direction, roleLens],
  )
  const groups = raw.type === 'groups'
  const z = view.z
  const pts = raw.nodes.map((n) => {
    const pos = view.spots[n.id] || n
    return {
      ...n,
      x: (pos.x - w / 2) * z + w / 2 + view.x,
      y: (pos.y - h / 2) * z + h / 2 + view.y,
      r: n.r * (groups ? Math.min(1.9, Math.pow(z, 0.5)) : w < 520 && h < 485 ? 0.62 : w < 520 ? 0.73 : 1),
    }
  })
  const positions = Object.fromEntries(pts.map((n) => [n.id, n]))
  const hot = hover || selection || focus
  const touch = new Set([hot])
  if (positions[hot]?.p) for (const edge of adj.get(hot)) touch.add(other(edge, hot))
  if (featured || roleLens)
    for (const e of raw.links)
      if (e.role) {
        if (hot === e.a) touch.add(e.b)
        if (hot === e.b) touch.add(e.a)
      }
  if (positions[hot]?.kind === 'area') for (const n of pts) if (n.area === hot) touch.add(n.id)
  if (chosenEdge && !hover) {
    touch.add(chosenEdge.from)
    touch.add(chosenEdge.to)
  }
  const base = (p) => ({
    x: p.clientX - ref.current.getBoundingClientRect().left,
    y: p.clientY - ref.current.getBoundingClientRect().top,
  })
  const adjust = (initial, from, to, k) => {
    k = clamp(k, 0.65, 6)
    const ratio = k / initial.z
    const project = (size, a, b, delta) =>
      clamp(
        b - size / 2 - (a - size / 2 - delta) * ratio,
        -size * (k * 0.5 + 0.25),
        size * (k * 0.5 + 0.25),
      )
    save({
      ...initial,
      z: k,
      x: project(w, from.x, to.x, initial.x),
      y: project(h, from.y, to.y, initial.y),
    })
  }
  const zoom = (factor, center = { x: w / 2, y: h / 2 }) =>
    adjust(current.current, center, center, current.current.z * factor)
  const wheel = useRef()
  wheel.current = (e) => {
    e.preventDefault()
    if (!drag.action) zoom(Math.exp(-clamp(e.deltaY, -160, 160) * 0.0027), base(e))
  }
  useEffect(() => {
    const root = ref.current,
      handler = (e) => wheel.current(e)
    root.addEventListener('wheel', handler, { passive: false })
    return () => root.removeEventListener('wheel', handler)
  }, [])
  const cancel = () => {
    if (drag.action) {
      save(drag.action.start)
      drag.action = null
      drag.points.clear()
      drag.block = true
    }
  }
  useEffect(() => {
    const abort = (e) => {
      if (e.key === 'Escape' && drag.action) {
        e.preventDefault()
        e.stopPropagation()
        cancel()
      }
    }
    document.addEventListener('keydown', abort, true)
    return () => document.removeEventListener('keydown', abort, true)
  }, [])
  const reposition = (state, id, x, y) => {
    const spots = { ...state.spots, [id]: { x, y } }
    save({ ...state, spots, undo: [...state.undo.slice(-29), state.spots] })
  }
  const down = (e) => {
    if (e.button !== 0) return
    const p = base(e),
      id = topTarget(e)
    drag.points.set(e.pointerId, p)
    if (drag.points.size === 2) {
      const [a, b] = [...drag.points.values()]
      drag.action = { start: current.current, anchor: mid(a, b), len: distance(a, b) || 1 }
      drag.block = true
      return
    }
    if (drag.points.size > 2) return
    drag.block = false
    const prev = current.current
    drag.action = { start: prev, anchor: p, id, spot: prev.spots[id] || raw.nodes.find((n) => n.id === id) }
  }
  const move = (e) => {
    if (!drag.points.has(e.pointerId) || !drag.action) return
    const p = base(e)
    drag.points.set(e.pointerId, p)
    const { anchor, start, len, spot, id } = drag.action
    if (len) {
      const [a, b] = [...drag.points.values()]
      if (b) adjust(start, anchor, mid(a, b), (start.z * distance(a, b)) / len)
    } else {
      if (!drag.block && distance(anchor, p) < 5) return
      if (!drag.block) ref.current.setPointerCapture(e.pointerId)
      drag.block = true
      if (!spot) adjust(start, anchor, p, start.z)
      else reposition(start, id, spot.x + (p.x - anchor.x) / z, spot.y + (p.y - anchor.y) / z)
    }
  }
  const up = (e) => {
    drag.points.delete(e.pointerId)
    if (!drag.points.size) drag.action = null
  }
  const keyboard = (e) => {
    const id = topTarget(e)
    const n = raw.nodes.find((n) => n.id === id)
    if (!n) return
    const a = view.spots[id] || n
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (directions[e.key]) {
      e.preventDefault()
      e.stopPropagation()
      const [dx, dy] = directions[e.key],
        step = (e.shiftKey ? 24 : 8) / z
      reposition(view, id, a.x + step * dx, a.y + step * dy)
    }
  }
  const fit = () => save({ ...view, x: 0, y: 0, z: 1 })
  const coords = (n) => ({ left: n.x, top: n.y })
  const drawNames = groups ? labelsFor(pts, positions, hot, touch, w, h - 36, z) : []
  const edgePaths = raw.links
    .filter((l) => !l.r || showRoutes)
    .map((l) => ({
      ...l,
      ...wire(positions[l.a], positions[l.b], l, !!focus),
      key: l.id,
      lit: l.r && (l.id === chosenEdge?.id || l.a === hot || l.b === hot),
      cross: l.r && byId[l.a].area !== byId[l.b].area,
    }))
    .sort((a, b) => Number(!!a.lit) - Number(!!b.lit))
  const labels =
    focus || ((featured || roleLens) && hot && w > 960)
      ? conditionPositions(
          edgePaths.filter((e) => e.r && (focus || e.lit)),
          positions,
          w,
          h - 41,
        )
      : []
  return (
    <div className={'a-viewport' + (h < 485 ? ' shallow' : '')} data-shape={raw.type}>
      <div
        className="a-space"
        role="group"
        ref={ref}
        aria-label="업무 절차 그래프"
        onKeyDown={keyboard}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onClickCapture={(e) => {
          if (drag.block && e.detail) {
            drag.block = false
            e.stopPropagation()
          }
        }}
        onPointerLeave={() => {
          if (!drag.action) over('')
        }}
      >
        <svg aria-hidden="true" className="a-lines" width={w} height={h}>
          <defs>
            {['std', 'active', 'quiet'].map((id, i) => (
              <marker
                key={id}
                id={'a-' + id}
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="4"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0,1 L7,4 L0,7 L1.7,4Z" fill={['#6b8bc9', '#235bdc', '#a2b5d8'][i]} />
              </marker>
            ))}
          </defs>
          {labels
            .filter((l) => l.leader)
            .map((l) => (
              <line
                key={l.id}
                x1={l.leader[0]}
                y1={l.leader[1]}
                x2={l.x}
                y2={l.y}
                stroke="#6b8bc9"
                strokeDasharray="2 2"
              />
            ))}
          {edgePaths.map((l) => {
            const tone = !l.r ? 'member' : l.lit ? 'active' : l.cross || !groups ? 'std' : 'quiet'
            return (
              <g
                key={l.id}
                data-edge={l.id}
                className={
                  'a-wire ' +
                  tone +
                  (hot && !l.lit && l.r && !focus ? ' fade' : '') +
                  (l.role && (hot === l.a || hot === l.b) ? ' direct63' : '') +
                  (raw.data.related?.has(l.a) || raw.data.related?.has(l.b) ? ' indirect63' : '')
                }
              >
                <path d={l.d} markerEnd={l.r ? 'url(#a-' + tone + ')' : undefined} />
                {l.r && (
                  <path d={l.d} className="a-target" onClick={() => inspect(l.r)}>
                    <title>{byId[l.a].name + ' → ' + byId[l.b].name + ' · ' + l.r.condition}</title>
                  </path>
                )}
              </g>
            )
          })}
        </svg>
        {pts.map((n) => {
          const selected = n.id === selection || n.id === focus
          const mark = !!chosenEdge && [chosenEdge.from, chosenEdge.to].includes(n.id)
          const near = touch.has(n.id)
          const title = n.p ? n.label : n.label + ' · 절차 ' + n.count + '개'
          const category = n.p && (goal && purposes(n.p).includes(goal) ? goal : n.p.category)
          const Mark = n.p && goalIcon[category]
          if (n.kind === 'subject') {
            const Icon63 = n.key === 'equipment' ? Factory : Anvil
            return (
              <button
                key={n.id}
                data-hit={n.id}
                className={'a-subject63' + (near ? ' near' : '')}
                style={{ ...coords(n), '--subject-size': 2 * n.r + 'px' }}
                onClick={() => activate(n)}
                onMouseEnter={() => over(n.id)}
                onMouseLeave={() => over('')}
                onFocus={() => over(n.id)}
                onBlur={() => over('')}
                aria-label={roleLens ? '대표 절차로 돌아가기' : n.label + ' 역할이 지정된 모든 절차 보기'}
                title={roleLens ? '대표 절차로 돌아가기' : n.label + ' 역할이 지정된 모든 절차 보기'}
              >
                <Icon63 size={Math.round(n.r * 0.65)} />
                {n.label}
              </button>
            )
          }
          if (n.kind === 'scope')
            return (
              <button
                type="button"
                data-hit={n.id}
                key={n.id}
                style={coords(n)}
                className="a-scope"
                onClick={() => activate(n)}
              >
                {n.label}
              </button>
            )
          if (!n.p)
            return (
              <button
                type="button"
                key={n.id}
                data-hit={n.id}
                className="a-groupName"
                style={coords(n)}
                title={title}
                aria-label={title}
                onMouseEnter={() => over(n.id)}
                onMouseLeave={() => over('')}
                onClick={() => activate(n)}
              >
                <small>{n.system}</small>
                <strong>{n.label}</strong>
              </button>
            )
          const color = inks[category]
          return (
            <button
              type="button"
              data-hit={n.id}
              key={n.id}
              className={
                'a-procedure' +
                (selected ? ' current' : '') +
                (near || mark ? ' near' : '') +
                (n.id === hot ? ' hot' : '')
              }
              aria-label={title}
              aria-pressed={selected}
              title={
                n.p.name +
                ' · ' +
                purposes(n.p)
                  .map((id) => goals.find((g) => g.id === id).name)
                  .join(' · ') +
                ' · 인계 ' +
                adj.get(n.id).length +
                '건'
              }
              style={{ ...coords(n), '--dot': n.r * 2 + 'px', '--inkp': color }}
              onMouseEnter={() => {
                if (!drag.action) over(n.id)
              }}
              onMouseLeave={() => over('')}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) {
                  over(n.id)
                  if (n.x < 12 || n.y < 12 || n.x > w - 12 || n.y > h - 12)
                    adjust(view, n, { x: w / 2, y: h / 2 }, z)
                }
              }}
              onBlur={() => over('')}
              onClick={() => {
                over('')
                activate(n)
              }}
            >
              <i>
                {(!groups || n.r > 13) && (
                  <Mark size={Math.max(12, Math.round(n.r * 1.06))} strokeWidth={2} />
                )}
              </i>
              {!groups && (
                <span>
                  {n.short || n.label}
                  {roleLens && (
                    <small>
                      {n.p.system} · {n.role}
                    </small>
                  )}
                  {featured && (
                    <small>
                      {n.p.system} ·{' '}
                      {goals.find((g) => g.id === category).name +
                        (purposes(n.p).length > 1 ? ' 외 ' + (purposes(n.p).length - 1) : '')}
                    </small>
                  )}
                  {n.related && <small className="context63">관련 절차</small>}
                  {n.outside > 0 && <small>범위 밖 인계 {n.outside}건</small>}
                </span>
              )}
            </button>
          )
        })}
        {drawNames.map((n) => (
          <span key={'name' + n.id} className={'a-caption' + (n.active ? ' on' : '')} style={coords(n)}>
            {n.label}
          </span>
        ))}
        {(focus || featured || roleLens) &&
          labels
            .filter((l) => focus || !l.mini)
            .map((l, i) => (
              <button
                type="button"
                key={l.id}
                aria-label={l.r.condition}
                title={l.r.condition}
                className={'a-condition' + (l.mini ? ' mini' : '')}
                aria-pressed={l.id === chosenEdge?.id}
                style={coords(l)}
                onClick={() => inspect(l.r)}
              >
                {l.mini ? i + 1 : l.r.condition}
              </button>
            ))}
      </div>
      <div className="a-tools">
        {view.undo.length > 0 && (
          <>
            <Icon
              label="이동 취소"
              onClick={() => save({ ...view, spots: view.undo.at(-1), undo: view.undo.slice(0, -1) })}
            >
              <Undo2 size={15} />
            </Icon>
            <Icon label="배치 복원" onClick={() => save(blank())}>
              <RotateCcw size={15} />
            </Icon>
            <i />
          </>
        )}
        <Icon label="축소" onClick={() => zoom(0.8)}>
          <Minus size={15} />
        </Icon>
        <button onClick={fit} title="기본 배율로 보기">
          {Math.round(view.z * 100)}%
        </button>
        <Icon label="확대" onClick={() => zoom(1.25)}>
          <Plus size={15} />
        </Icon>
        <i />
        <Icon label="화면 맞춤" onClick={() => save(blank())}>
          <Maximize size={15} />
        </Icon>
      </div>
    </div>
  )
}
