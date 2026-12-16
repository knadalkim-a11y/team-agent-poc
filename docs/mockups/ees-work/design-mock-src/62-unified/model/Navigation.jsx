import { useLayoutEffect, useRef, useState } from 'react'

// Animate the shared coordinates, so the line endpoints follow their nodes.
// Dragging, resizing and reduced motion always use the final positions.
export function useTransitionLayout(next, key, w, h, enabled) {
  const previous = useRef({ layout: next, w, h, key })
  const [frame, set] = useState(null)
  const token = useRef(0)
  const stop = () => {
    cancelAnimationFrame(token.current)
    set(null)
  }
  useLayoutEffect(() => {
    const { layout: old, w: width, h: height, key: prior } = previous.current
    previous.current = { layout: next, w, h, key }
    if (
      prior === key ||
      w !== width ||
      h !== height ||
      !enabled ||
      !w ||
      !h ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      set(null)
      return
    }
    const entries = Object.entries(next.coords)
    if (!entries.some(([id]) => old.coords[id])) {
      set(null)
      return
    }
    const start = performance.now()
    function tick(time) {
      const t = Math.max(0, Math.min(1, (time - start) / 224))
      if (t === 1) {
        set(null)
        return
      }
      const ease = 1 - (1 - t) ** 3
      const coords = {}
      for (const [id, [x, y]] of entries) {
        const [x0, y0] = old.coords[id] || [x, y]
        coords[id] = [x0 + (x - x0) * ease, y0 + (y - y0) * ease]
      }
      set({ key, coords, unit: old.unit + (next.unit - old.unit) * ease, portrait: next.portrait })
      token.current = requestAnimationFrame(tick)
    }
    tick(start)
    return () => cancelAnimationFrame(token.current)
  }, [next, key, w, h, enabled])
  return [frame?.key === key ? frame : next, stop]
}

export function Locator({ view, w, h, points, lines, picked, move }) {
  const center = (e) => {
    if (!e.detail) {
      move(w / 2, h / 2)
      return
    }
    const r = e.currentTarget.getBoundingClientRect()
    move(((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height)
  }
  const r = w / 56
  const at = (n) => [(n.x - view.x) / view.k, (n.y - view.y) / view.k]
  return (
    <button
      className="locator"
      title="클릭한 위치로 이동"
      aria-label="축소 지도에서 중심 이동"
      onClick={center}
      style={{ aspectRatio: w + '/' + h }}
    >
      <svg viewBox={'0 0 ' + w + ' ' + h} aria-hidden="true">
        {lines.map(({ a, b, e }) => {
          const [x1, y1] = at(a),
            [x2, y2] = at(b)
          return <line key={e.id} {...{ x1, x2, y1, y2 }} stroke="#c3cfe0" strokeWidth={w / 175} />
        })}
        <rect
          x={-view.x / view.k}
          y={-view.y / view.k}
          width={w / view.k}
          height={h / view.k}
          fill="#e5eeff99"
          stroke="#6a93e1"
          strokeWidth={w / 100}
          rx={r * 0.7}
        />
        {points.map((n) => {
          const [cx, cy] = at(n)
          return (
            <circle
              key={n.id}
              cx={cx}
              cy={cy}
              r={r * (picked === n.id ? 1.7 : n.kind === 'proc' ? 1.12 : 0.84)}
              fill={
                picked === n.id
                  ? '#215ae5'
                  : n.kind === 'api'
                    ? '#5aa59e'
                    : n.kind === 'field'
                      ? '#bd9459'
                      : '#899ec2'
              }
            />
          )
        })}
      </svg>
    </button>
  )
}
