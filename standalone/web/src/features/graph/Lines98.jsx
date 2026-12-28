import React, { useRef, useLayoutEffect, useState } from 'react'
import { slotKey } from '../../domain/graph/edit98.js'

const fix = (x) => Math.round(x * 100) / 100
const pair = (x, y) => fix(x) + ' ' + fix(y)
export function soften(points, bend = 11) {
  const snap = (n) => (Math.abs(n) < 0.55 ? 0 : n)
  const rows = points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1])
  if (rows.length < 2) return ''
  let path = 'M' + pair(...rows[0])
  for (let i = 1; i < rows.length - 1; i++) {
    const [x, y] = rows[i],
      a = rows[i - 1],
      b = rows[i + 1]
    const dx = snap(a[0] - x),
      dy = snap(a[1] - y),
      ex = snap(b[0] - x),
      ey = snap(b[1] - y)
    const r = dx * ex || dy * ey ? 0 : Math.min(bend, Math.hypot(dx, dy) * 0.5, Math.hypot(ex, ey) * 0.5)
    if (r < 0.1) {
      path += 'L' + pair(x, y)
      continue
    }
    path +=
      'L' +
      pair(x + Math.sign(dx) * r, y + Math.sign(dy) * r) +
      'Q' +
      pair(x, y) +
      ' ' +
      pair(x + Math.sign(ex) * r, y + Math.sign(ey) * r)
  }
  return path + 'L' + pair(...rows.at(-1))
}
function project(box, plan) {
  const bounds = box.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return null
  const measured = parseFloat(getComputedStyle(box).width) || box.offsetWidth
  const scale = measured ? bounds.width / measured : Number(box.closest('.map79')?.style.zoom) || 1
  const shape = (el) => {
    const b = el.getBoundingClientRect()
    return {
      x: ((b.left + b.right) / 2 - bounds.left) / scale,
      y: (b.top - bounds.top) / scale,
      b: (b.bottom - bounds.top) / scale,
      mid: ((b.top + b.bottom) / 2 - bounds.top) / scale,
      l: (b.left - bounds.left) / scale,
      r: (b.right - bounds.left) / scale,
    }
  }
  const rects = (name) =>
    new Map([...box.querySelectorAll('[' + name + ']')].map((el) => [el.getAttribute(name), shape(el)]))
  const jobs = rects('data-target'),
    chips = rects('data-chip98'),
    forks = rects('data-split98'),
    heads = rects('data-join98')
  const paths = [],
    joints = [],
    ins = [],
    chev = []
  const edge = (a, points, kind = 'rail98', tip = false) => {
    const d = soften(points)
    if (!d) return
    const from = a.job?.id,
      to = a.to
    let full = d
    if (to && plan.byId.get(to)?.join) {
      const j = jobs.get(to)
      if (j) full += 'L' + pair(j.x, j.y)
    }
    paths.push({ d, t: a.key, kind, from, to, full })
    if (tip) {
      const [x, y] = points.at(-1),
        d = 'M' + pair(x, y) + (tip === 'right' ? 'l-6.3 -3.8v7.6Z' : 'l-3.8 -6.4h7.6Z')
      ins.push({ t: a.key, d, kind })
    }
  }
  const knot = (x, y, t) => joints.push({ x, y, t })
  const mark = (x, y, dir, t) =>
    chev.push({
      t,
      d: 'M' + pair(x - dir * 4, y - 3.4) + 'L' + pair(x, y) + 'L' + pair(x - dir * 4, y + 3.4),
    })
  for (const n of plan.byId.values()) {
    const s = jobs.get(n.job.id)
    if (!s) continue
    const center = s.x,
      base = s.b
    let start = base
    if (n.stop) {
      const a = n.stop,
        tag = chips.get(a.key)
      if (tag) {
        if (n.lines.length) {
          const y = tag.mid
          edge(
            a,
            [
              [center, base],
              [center, y],
              [tag.l - 1, y],
            ],
            'stop98',
            'right',
          )
          knot(center, y, a.key)
        } else
          edge(
            a,
            [
              [center, base],
              [center, tag.y - 1],
            ],
            'final98',
            true,
          )
      }
    }
    if (n.bridge) {
      const a = n.bridge,
        ch = chips.get(a.key),
        other = jobs.get(a.to)
      if (ch && other) {
        const end = other.x,
          y = ch.mid,
          dir = Math.sign(end - center)
        const dest = plan.byId.get(a.to),
          join = heads.get(a.to)
        const pts = [
          [center, start],
          [center, y],
          [end, y],
        ]
        edge(a, pts, 'bridge98')
        // Only this suffix is shared with the direct route. Illuminate the correct
        // continuation without painting the unused portion of the neighboring lane.
        if (dest?.join && join) {
          const landing = join.y - 15 - dest.tier * 13
          edge(
            { key: 'reach:' + a.to },
            [
              [end, y],
              [end, landing],
            ],
            'reach98',
          )
        }
        if (Math.abs(ch.x - end) > (ch.r - ch.l) * 0.5 + 20) mark(end - dir * 12, y, dir, a.key)
        knot(center, y, a.key)
        knot(end, y, a.key)
      }
    }
    const yBus = forks.get(String(n.index))?.y + 11
    if (n.fork && Number.isFinite(yBus)) knot(center, yBus, 'branch:' + n.job.id)
    for (const a of n.lines) {
      const tag = chips.get(a.key),
        dest = jobs.get(a.to),
        t = plan.byId.get(a.to)
      if (!tag || !dest || !t) continue
      const x = tag.x,
        pts = [[center, start]]
      if (n.fork && Number.isFinite(yBus) && Math.abs(center - x) > 0.2)
        pts.push([center, yBus], [x, yBus])
      else if (Math.abs(center - x) > 0.3) pts.push([center, tag.y - 10], [x, tag.y - 10])
      if (t.join) {
        const marker = heads.get(a.to)
        if (!marker) continue
        const yMeet = marker.y - 15 - t.tier * 13
        pts.push([x, yMeet])
        if (Math.abs(x - dest.x) > 0.35) {
          pts.push([dest.x, yMeet])
          const dir = Math.sign(dest.x - x)
          mark(dest.x - dir * Math.min(18, Math.abs(x - dest.x) * 0.33), yMeet, dir, a.key)
        }
        edge(a, pts)
      } else {
        if (Math.abs(dest.x - x) > 0.3) pts.push([x, dest.y - 14], [dest.x, dest.y - 14])
        pts.push([dest.x, dest.y])
        edge(a, pts, 'rail98', true)
      }
    }
    if (n.join) {
      const pill = heads.get(n.job.id)
      if (pill) {
        const y = pill.y - 15 - n.tier * 13
        knot(center, y, 'join:' + n.job.id)
        edge(
          { key: 'join:' + n.job.id },
          [
            [center, y],
            [center, s.y],
          ],
          'mergeLine98',
          true,
        )
      }
    }
  }
  return { width: bounds.width / scale, height: bounds.height / scale, paths, joints, ins, chev }
}
export function Lines98({ plan, tools, trace, watch, over }) {
  const ref = useRef(null),
    [frame, update] = useState(null)
  useLayoutEffect(() => {
    const root = ref.current?.parentElement
    if (!root) return
    let raf = 0,
      active = true,
      prior = ''
    const measure = () => {
      const layout = project(root, plan)
      const key = JSON.stringify(layout)
      if (active && prior !== key) {
        prior = key
        update(layout)
      }
    }
    const observe = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    })
    measure()
    for (const e of [
      root,
      ...root.querySelectorAll('[data-target],[data-chip98],[data-join98],.band98,.groupHead79'),
    ])
      observe.observe(e)
    document.fonts?.ready.then(() => {
      if (active) measure()
    })
    return () => {
      active = false
      cancelAnimationFrame(raf)
      observe.disconnect()
    }
  }, [plan, watch])
  const actions = new Map(),
    hot = new Set(),
    focus = new Set()
  const confirmed = !!Object.values(trace?.jobs || {}).find((j) => j?.key)
  const highlight = confirmed ? null : over || tools?.selectedSlot
  for (const n of plan.byId.values()) {
    const row = trace?.jobs?.[n.job.id]
    for (const a of n.paths) {
      actions.set(a.key, a.slot)
      const fired = row && (a.edges.length ? a.edges.some((v) => v.id === row.key) : row.key === 'end')
      const seeing =
        highlight?.kind === 'before'
          ? a.to === highlight.to
          : highlight?.from === n.job.id &&
            (!a.edges.length || a.edges.some((x) => highlight.ids.includes(x.id)))
      const dest = fired ? hot : seeing ? focus : null
      if (dest) {
        dest.add(a.key)
        dest.add('branch:' + n.job.id)
        if (a.to) dest.add('join:' + a.to)
        if (a.side && a === n.bridge) dest.add('reach:' + a.to)
      }
    }
    if (n.bridge) actions.set('reach:' + n.bridge.to, n.bridge.slot)
    if (n.join) actions.set('join:' + n.job.id, n.joinSlot)
  }
  const css = (k) => (hot.has(k) ? ' taken98' : focus.has(k) ? ' sight98' : '')
  const order = (key) => (hot.has(key) ? 2 : focus.has(key) ? 1 : 0)
  const sorted = frame?.paths.slice().sort((a, b) => order(a.t) - order(b.t)) || []
  const ink = (d, k, i, tip = false) => (
    <path key={i} className={(tip ? 'tip98' : 'in98') + css(k)} d={d} />
  )
  return (
    <svg
      ref={ref}
      className="wires98"
      viewBox={frame ? '0 0 ' + frame.width + ' ' + frame.height : undefined}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {frame && (
        <>
          <g className="ink98">
            {sorted.map(({ t, d, kind }, i) => (
              <path key={t + i} data-segment98={t} d={d} className={'stem98 ' + kind + css(t)} />
            ))}
          </g>
          {frame.joints.map(({ x, y, t }, i) => (
            <circle key={i} className={'knot98' + css(t)} cx={x} cy={y} r={3.3} />
          ))}
          {frame.chev.map(({ t, d }, i) => ink(d, t, i))}
          {frame.ins.map(({ t, d, kind }, i) => (
            <path key={i} className={'tip98 ' + kind + css(t)} d={d} />
          ))}
          <g className="travelTracks98">
            {frame.paths
              .filter((v) => v.from && v.to)
              .map((v) => (
                <path
                  key={v.t}
                  className={'pulse98' + css(v.t)}
                  d={v.full}
                  data-line-from={v.from}
                  data-line-to={v.to}
                  pathLength="1"
                />
              ))}
          </g>
          {tools?.enabled &&
            frame.paths.map(({ t, d }, i) => {
              const s = actions.get(t)
              return (
                s && (
                  <path
                    key={i}
                    className="hit98"
                    d={d}
                    data-slot98={slotKey(s)}
                    {...(s.kind === 'edge' ? tools.gesture({ type: 'wire', slot: s }) : {})}
                    onPointerEnter={() => tools.hoverSlot(s)}
                    onPointerLeave={() => tools.hoverSlot(null)}
                    onClick={() => tools.show('slot', s)}
                  />
                )
              )
            })}
        </>
      )}
    </svg>
  )
}
