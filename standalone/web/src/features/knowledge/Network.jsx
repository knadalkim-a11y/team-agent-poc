import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Braces,
  ClipboardCheck,
  Database,
  Focus,
  Layers,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import { categories } from '../../domain/graph/model.js'
import { clamp, layout, overviewLabels, wrapEdge, linkCurve, makeWireLabeler } from './layout.js'
import { Icon, JobIcon, purposeIcons, useSize } from '../../shared/WorkspaceUI.jsx'

const origin = () => ({ x: 0, y: 0, z: 1, moved: new Map() })
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
function Symbol({ node }) {
  if (node.cluster && node.stage) return <b className="position">{node.stage.number}</b>
  if (node.numbered && node.r >= 12) return <b className="position">{node.job.no}</b>
  if (node.system)
    return (
      <>
        <Database size={node.r * 0.59} />
        <b>{node.system}</b>
      </>
    )
  const Mark =
    node.tool || node.apiOnly
      ? Braces
      : node.stage
        ? Layers
        : node.category
          ? purposeIcons[node.category]
          : node.job
            ? null
            : ClipboardCheck
  return Mark ? <Mark size={node.r * 0.96} /> : <JobIcon job={node.job} size={node.r * 0.92} />
}

export default function Network({ graph, select, selected, label }) {
  const box = useRef(),
    gesture = useRef({ points: new Map() })
  const [width, height] = useSize(box)
  const [view, setView] = useState(origin)
  const [history, remember] = useState([])
  const [hover, setHover] = useState('')
  const [drag, setDrag] = useState(false)
  const place = useMemo(() => layout(graph, width, height), [graph, width, height])
  const current = useRef(view)
  function apply(v) {
    current.current = v
    setView(v)
  }
  function checkpoint(before) {
    remember((items) => [...items.slice(-24), before])
  }
  function undo() {
    if (!history.length) return
    apply(history.at(-1))
    remember(history.slice(0, -1))
  }
  function reset() {
    gesture.current = { points: new Map() }
    apply(origin())
    remember([])
    setDrag(false)
    setHover('')
  }
  const identity = JSON.stringify(graph.nodes.map((n) => n.id))
  useLayoutEffect(reset, [identity])
  const center = { x: width / 2, y: height / 2 }
  function adjust(start, anchor, point, zoom) {
    const z = clamp(zoom, 0.4, 16),
      s = z / start.z
    apply({
      ...start,
      z,
      x: point.x - center.x - (anchor.x - center.x - start.x) * s,
      y: point.y - center.y - (anchor.y - center.y - start.y) * s,
    })
  }
  function zoom(factor, at = center) {
    adjust(view, at, at, view.z * factor)
  }
  function position(e) {
    const rect = box.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  useLayoutEffect(() => {
    const el = box.current
    function wheel(event) {
      event.preventDefault()
      const p = position(event),
        now = current.current
      adjust(now, p, p, now.z * Math.exp(-clamp(event.deltaY, -140, 140) * 0.0025))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [width, height])
  function move(id, p, start) {
    const moved = new Map(start.moved)
    moved.set(id, { x: p.x / width, y: p.y / height })
    apply({ ...start, moved })
  }
  function spot(node, v = view) {
    const p = v.moved.get(node.id)
    return p ? { x: p.x * width, y: p.y * height } : node
  }
  function down(e) {
    if (e.button !== 0 || e.target.closest('.controls')) return
    const g = gesture.current,
      p = position(e)
    g.block = false
    g.points.set(e.pointerId, p)
    if (g.points.size === 2) {
      const [a, b] = g.points.values()
      g.pinch = { center: mid(a, b), distance: distance(a, b) || 1 }
      g.start = current.current
      g.block = true
      return
    }
    if (g.points.size !== 1) return
    g.id = e.target.closest('[data-node]')?.dataset.node
    g.start = current.current
    g.p = p
    g.pinch = null
    g.spot = g.id ? spot(place.get(g.id), g.start) : null
  }
  function motion(e) {
    const g = gesture.current
    if (!g.points.has(e.pointerId)) return
    const p = position(e)
    g.points.set(e.pointerId, p)
    if (g.pinch) {
      const [a, b] = g.points.values()
      if (b) adjust(g.start, g.pinch.center, mid(a, b), (g.start.z * distance(a, b)) / g.pinch.distance)
      return
    }
    if (!g.block && distance(p, g.p) < 5) return
    if (!g.block) {
      g.block = true
      box.current.setPointerCapture(e.pointerId)
      if (g.id) checkpoint(g.start)
      setDrag(true)
    }
    if (g.spot)
      move(
        g.id,
        { x: g.spot.x + (p.x - g.p.x) / g.start.z, y: g.spot.y + (p.y - g.p.y) / g.start.z },
        g.start,
      )
    else adjust(g.start, g.p, p, g.start.z)
  }
  function end(e) {
    const g = gesture.current
    g.points.delete(e.pointerId)
    if (!g.points.size) setDrag(false)
  }
  function keyboard(e, node) {
    const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
    const direction = arrows[e.key]
    if (!direction) return
    e.preventDefault()
    const n = spot(node),
      delta = (e.shiftKey ? 28 : 8) / view.z
    if (!e.repeat) checkpoint(view)
    move(node.id, { x: n.x + delta * direction[0], y: n.y + delta * direction[1] }, view)
  }
  const focus = hover || selected
  const active = new Set([focus])
  const points = new Map()
  for (const node of place.values()) {
    const p = spot(node),
      max = node.center ? 42 : 27
    points.set(node.id, {
      ...node,
      x: (p.x - center.x) * view.z + center.x + view.x,
      y: (p.y - center.y) * view.z + center.y + view.y,
      r: clamp(node.r * view.z, 3.5, max),
    })
  }
  const labels = graph.nodes[0]?.system ? overviewLabels(points, width, height) : null
  const allocate = graph.nodes[0]?.stage ? makeWireLabeler(points, width, height, view.z, focus) : null
  const seen = new Map()
  const paths = graph.links.map((link, i) => {
    const a = points.get(link.a),
      b = points.get(link.b)
    if (!a || !b) return null
    const near = link.a === focus || link.b === focus
    if (near) {
      active.add(link.a)
      active.add(link.b)
    }
    const arrow = ['field', 'requires'].includes(link.type)
    const key = JSON.stringify([link.a, link.b])
    const repeat = seen.get(key) || 0
    seen.set(key, repeat + 1)
    const sameRow = a.row != null && a.row === b.row
    const arc = sameRow && !a.cluster && !arrow ? Math.min(92, Math.abs(a.x - b.x) * 0.11) : 0
    const wrapped = arrow && !repeat && !view.moved.has(a.id) && !view.moved.has(b.id) && wrapEdge(a, b)
    const path =
      wrapped ||
      linkCurve(
        a,
        b,
        arrow ? Math.min(a.cluster ? 10 : 24, distance(a, b) * 0.15) + repeat * 52 : arc,
        arrow && a.group === 'root' && b.group === a.group ? points.get('root') : null,
      )
    const show = link.label && (near || (!focus && graph.links.length < 19 && width > 580))
    const tag = show
      ? allocate
        ? allocate(path, link.label, link.type)
        : {
            x: path.x,
            y: path.y - 8,
            value: link.label.length > 15 ? link.label.slice(0, 14) + '…' : link.label,
          }
      : null
    return (
      <g
        key={i}
        className={'wire ' + link.type + (near ? ' near' : focus ? ' dim' : '')}
        data-direction={link.type === 'field' && near ? (link.b === focus ? 'in' : 'out') : undefined}
      >
        {link.routed && (
          <title>
            {a.name} → {b.name}
            {link.label ? ' · ' + link.label : ''}
          </title>
        )}
        <path d={path.d} markerEnd={arrow ? 'url(#head-' + link.type + ')' : undefined} />
        {tag && (
          <text x={tag.x} y={tag.y}>
            {tag.value}
          </text>
        )}
      </g>
    )
  })
  return (
    <div
      ref={box}
      className={'mapCanvas ' + (drag ? 'dragging' : '')}
      role="group"
      aria-label={label + ' · 노드를 끌거나 방향키로 이동합니다'}
      onPointerDown={down}
      onPointerMove={motion}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') zoom(1.25)
        else if (e.key === '-') zoom(0.8)
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          undo()
        }
      }}
    >
      <svg width="100%" height="100%" aria-hidden="true" className="links">
        <defs>
          {['field', 'requires', 'input'].map((type) => (
            <marker
              id={'head-' + type}
              key={type}
              markerWidth="7"
              markerHeight="7"
              orient="auto"
              refX="6"
              refY="3.5"
            >
              <path
                d="M0 0 7 3.5 0 7 2 3.5Z"
                fill={type === 'field' ? '#008c79' : type === 'input' ? '#4571cf' : '#5576c8'}
              />
            </marker>
          ))}
        </defs>
        {paths}
      </svg>
      {[...points.values()].map((node) => {
        const small = node.r < 12,
          lit = focus === node.id
        const labelWidth = node.labelWidth ? Math.min(154, node.labelWidth * view.z) : null
        const fitted = labels?.get(node.id)
        const detail =
          lit ||
          (labels
            ? Boolean(fitted)
            : node.numbered || node.cluster
              ? view.z >= 2.2 && (node.r > 16 || node.center)
              : (node.show ?? node.r >= 14) || node.r >= 16)
        const flip = lit && node.y + node.r + 73 > height && node.y > 90
        const text =
          node.category && node.proc && !node.sub
            ? node.proc.system_id + ' · ' + categories[node.category]
            : node.sub
        const title = node.name + (text ? ' · ' + text : '')
        const shift = clamp(node.x, Math.min(72, width / 2), Math.max(width / 2, width - 72)) - node.x
        return (
          <button
            key={node.id}
            type="button"
            data-node={node.id}
            title={title}
            aria-label={detail && !node.system ? undefined : title}
            aria-description={detail && fitted?.compact ? text : undefined}
            aria-pressed={selected === node.id}
            className={[
              'vertex',
              node.system ? 'system' : node.center ? 'center' : node.category || 'leaf',
              focus && !active.has(node.id) ? 'dim' : '',
              small ? 'tiny' : '',
              lit ? 'lit' : '',
            ].join(' ')}
            style={{ left: node.x, top: node.y, '--d': node.r * 2 + 'px' }}
            onPointerEnter={() => !drag && setHover(node.id)}
            onPointerLeave={() => setHover('')}
            onFocus={(event) => {
              setHover(node.id)
              if (!event.target.matches(':focus-visible')) return
              // Keep keyboard focus inside the viewport after a pan or a large zoom.
              const pad = Math.min(55, width / 3, height / 4)
              const dx = clamp(node.x, pad, width - pad) - node.x
              const dy = clamp(node.y, pad, height - pad - 32) - node.y
              if (dx || dy) apply({ ...view, x: view.x + dx, y: view.y + dy })
            }}
            onBlur={() => setHover('')}
            onKeyDown={(e) => keyboard(e, node)}
            onClick={(e) => {
              if (!e.detail || !gesture.current.block) select(node)
            }}
          >
            <span className="bubble">{(!small || node.center) && <Symbol node={node} />}</span>
            {detail && !node.system && (
              <span
                className="nodeLabel"
                style={
                  fitted && !lit
                    ? { width: fitted.width, left: fitted.left, top: fitted.top }
                    : {
                        width: (!lit && labelWidth) || undefined,
                        marginLeft: shift,
                        ...(flip ? { top: 'auto', bottom: 'calc(100% + 6px)' } : {}),
                      }
                }
              >
                <b>{node.name}</b> {text && (!fitted?.compact || lit) && <small>{text}</small>}
              </span>
            )}
          </button>
        )
      })}
      <span className="hint">
        <Move size={15} /> 드래그로 배치
      </span>
      <div className="controls">
        {!!history.length && (
          <Icon label="이동 취소" onClick={undo}>
            <Undo2 size={15} />
          </Icon>
        )}
        <Icon label="축소" onClick={() => zoom(0.8)} disabled={view.z <= 0.4}>
          <Minus size={15} />
        </Icon>
        <button title="100%로 보기" onClick={() => adjust(view, center, center, 1)}>
          {Math.round(view.z * 100)}%
        </button>
        <Icon label="확대" onClick={() => zoom(1.25)} disabled={view.z >= 16}>
          <Plus size={15} />
        </Icon>
        <Icon label="한눈에 보기" onClick={reset}>
          {view.moved.size ? <RotateCcw size={15} /> : <Focus size={15} />}
        </Icon>
      </div>
    </div>
  )
}
