import { useLayoutEffect, useRef, useState } from 'react'
import { connectRoutes, matchesReceipt } from '../../domain/graph/connections97.js'

const tones = { stop: 'halt97', taken: 'taken97', preview: 'sight97' }

// A condition can be inspected without selecting it or running the workflow.
// Never overlay an observed decision with a hypothetical alternative.
function useLinePeek(host, layouts, fold) {
  const [choice, point] = useState(null)
  useLayoutEffect(() => {
    const root = host.current.parentElement
    const nearest = (node) => node?.closest?.('[data-route-from]')
    const enter = (e) => {
      if (e.pointerType === 'touch' || root.classList.contains('connecting81')) return
      const el = nearest(e.target)
      if (el && (e.type !== 'focusin' || e.target.matches(':focus-visible'))) point(el)
    }
    const exit = (e) => {
      const el = nearest(e.target)
      if (el && el !== nearest(e.relatedTarget)) point(null)
    }
    point(null)
    root.addEventListener('pointerover', enter)
    root.addEventListener('pointerout', exit)
    root.addEventListener('focusin', enter)
    root.addEventListener('focusout', exit)
    return () => {
      root.removeEventListener('pointerover', enter)
      root.removeEventListener('pointerout', exit)
      root.removeEventListener('focusin', enter)
      root.removeEventListener('focusout', exit)
    }
  }, [layouts, fold])
  return choice?.isConnected ? choice.dataset : null
}

function Glyphs({ values, signal, tag: Tag }) {
  return values.map(({ items, ...props }, i) => {
    const confirmed = items.map((index) => signal[index]).find(Boolean)
    return (
      <Tag
        key={i}
        {...props}
        className={tones[confirmed]}
        r={Tag === 'circle' ? (confirmed ? 3.9 : 3.15) : undefined}
      />
    )
  })
}

function RouteInk({ plan, trace, peek }) {
  const { routes, nodes, heads } = plan
  const signal = routes.map((r) => (matchesReceipt(r, trace) ? (r.to ? 'taken' : 'stop') : ''))
  if (peek && !signal.some(Boolean)) {
    const i = routes.findIndex((r) => r.from === peek.routeFrom && r.to === peek.routeTo)
    if (i >= 0) signal[i] = 'preview'
  }
  return (
    <g className="treeInk97">
      {/* One paint per ink. The coincidence of several routes on the spine
        never causes a thicker seam. */}
      <path className="trunks97" d={routes.map((r) => r.d).join(' ')} />
      {Object.keys(tones).map((kind) => {
        const d = routes
          .filter((_, i) => signal[i] === kind)
          .map((r) => r.d)
          .join(' ')
        return d ? <path key={kind} className={'trunks97 ' + tones[kind]} d={d} /> : null
      })}
      <Glyphs values={nodes} signal={signal} tag="circle" />
      <Glyphs values={heads} signal={signal} tag="path" />
      {routes.map((r) => (
        <path
          key={JSON.stringify([r.from, r.to])}
          data-line-from={r.from}
          data-line-to={r.to}
          d={r.d}
          className="pulse97"
          pathLength="1"
        />
      ))}
    </g>
  )
}

function readMap(svg, layouts, zoom) {
  const host = svg.parentElement
  const frame = svg.getBoundingClientRect()
  const targets = new Set([host])
  const box = (el) => {
    if (!el) return null
    targets.add(el)
    const b = el.getBoundingClientRect()
    if (!b.width || !b.height) return null
    return {
      left: (b.left - frame.left) / zoom,
      top: (b.top - frame.top) / zoom,
      width: b.width / zoom,
      height: b.height / zoom,
    }
  }
  const maps = []
  const cards = new Map()
  const sources = new Map()
  for (const el of host.querySelectorAll('[data-target]')) sources.set(el.dataset.target, el)
  const grids = new Map([...host.querySelectorAll('.routeGrid97')].map((g) => [g.dataset.choice, g]))
  for (const layout of layouts.values()) {
    const grid = grids.get(layout.source.id)
    if (!layout.kind || !grid || grid.dataset.join !== layout.join.id) continue
    targets.add(grid)
    for (const job of [layout.source, ...layout.stage.jobs, layout.join]) {
      if (!cards.has(job.id)) cards.set(job.id, box(sources.get(job.id)))
    }
    const stops = new Map()
    grid.querySelectorAll('[data-stop97]').forEach((el) => stops.set(el.dataset.stop97, box(el)))
    const at = (selector) => box(grid.querySelector(selector))
    const plan = connectRoutes(layout, {
      cards,
      stops,
      fork: at('.forkLine97'),
      merge: at('.mergeLine97'),
      meet: at('.merge97 .join97'),
      turn: at('.bend97'),
      bridge: at('.bridge97'),
      bypass: at('.bypass97'),
    })
    if (plan) maps.push({ key: layout.stage.id, plan })
  }
  for (const el of host.querySelectorAll(
    '.routeGrid97 > *, .groupHead79, .miniStage97, .cluster79, .condition81, .miniDecision97, .tail97 > *',
  ))
    targets.add(el)
  const viewBox =
    frame.width && frame.height ? '0 0 ' + frame.width / zoom + ' ' + frame.height / zoom : undefined
  return { targets, scene: { viewBox, maps } }
}

// The entire diagram scrolls in one local frame. A fold, panel resize, webfont
// or wrapping API row changes its measured bounds, ordinary scrolling doesn't.
export function Connections({ layouts, trace, fold, zoom = 1 }) {
  const host = useRef()
  const [scene, draw] = useState(null)
  const peek = useLinePeek(host, layouts, fold)
  useLayoutEffect(() => {
    const svg = host.current
    let current = new Set(),
      live = true
    const measure = () => {
      if (!live) return
      const { targets, scene: next } = readMap(svg, layouts, zoom)
      for (const node of current) if (!targets.has(node)) observer.unobserve(node)
      for (const node of targets) if (!current.has(node)) observer.observe(node)
      current = targets
      draw((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    const observer = new ResizeObserver(measure)
    measure()
    window.addEventListener('resize', measure)
    document.fonts?.ready.then(measure)
    return () => {
      live = false
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [layouts, zoom, fold])
  return (
    <svg
      className="connections97"
      aria-hidden="true"
      focusable="false"
      ref={host}
      width="100%"
      height="100%"
      viewBox={scene?.viewBox}
      preserveAspectRatio="none"
    >
      {scene?.maps.map(({ key, plan }) => (
        <RouteInk key={key} plan={plan} trace={trace} peek={peek} />
      ))}
    </svg>
  )
}
