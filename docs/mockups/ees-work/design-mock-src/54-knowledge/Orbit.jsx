import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import {
  Braces,
  Workflow,
  Minus,
  Plus,
  Scan,
  ChevronLeft,
  ChevronRight,
  Focus,
  FileCheck2,
} from 'lucide-react'
import { Icon, useBox, iconSet, pictures } from './common'
import { purposeIcons, objectIcons, taskIcons } from './Kits'
import { knowledge as k, purposeName, workflowsFor, byPurpose } from './knowledge'

const ids = { setup: 0, ops: 1, incident: 2 }
const hue = ['purple', 'teal', 'amber']
export const purposeHue = (category) => hue[ids[category]]
/** @typedef {{key:string, type:string, x:number, y:number, label:string, tint:string, Icon?:any, primary:boolean, proc?:any, place?:any, number?:string, caption?:string, count?:number, title?:string, slots?:number, summary?:boolean}} Orb */
function taskNode(t, x, y) {
  return {
    key: 'task',
    type: 'task',
    x,
    y,
    label: t.name,
    Icon: taskIcons[t.id] || Workflow,
    tint: 'blue',
    primary: true,
    caption: '공통 작업',
  }
}
function procNode(p, x, y, tint, primary = false) {
  return {
    key: 'p-' + p.id,
    type: 'proc',
    x,
    y,
    label: p.name,
    title: purposeName(p) + ' · ' + p.system + ' · ' + p.name,
    Icon: iconSet[p.id] || pictures[p.area] || FileCheck2,
    tint,
    primary,
    proc: p,
  }
}
const link = (source, target, type = 'context', curve = 0) => ({ source, target, type, curve })
const large = [
  {
    hub: [0.216, 0.245],
    arms: [
      [0.348, 0.389],
      [0.353, 0.098],
      [0.097, 0.081],
      [0.084, 0.438],
      [0.187, 0.581],
    ],
  },
  {
    hub: [0.785, 0.247],
    arms: [
      [0.652, 0.388],
      [0.642, 0.095],
      [0.904, 0.082],
      [0.912, 0.444],
      [0.81, 0.582],
    ],
  },
  {
    hub: [0.5, 0.849],
    arms: [
      [0.5, 0.645],
      [0.316, 0.761],
      [0.684, 0.771],
      [0.174, 0.877],
      [0.826, 0.874],
    ],
  },
]
const small = [
  {
    hub: [0.17, 0.094],
    arms: [
      [0.18, 0.32],
      [0.5, 0.111],
    ],
  },
  {
    hub: [0.83, 0.094],
    arms: [
      [0.82, 0.32],
      [0.501, 0.112],
    ],
  },
  {
    hub: [0.5, 0.882],
    arms: [
      [0.5, 0.681],
      [0.177, 0.751],
      [0.823, 0.751],
    ],
  },
]
const low = [
  { hub: [0.126, 0.264], arms: [[0.329, 0.282]] },
  { hub: [0.874, 0.264], arms: [[0.671, 0.282]] },
  { hub: [0.737, 0.69], arms: [[0.52, 0.69]] },
]
// Representatives favor procedural variety, then distinct areas. Selecting a listed
// procedure never fabricates a call or repositions the other visible representatives.
const examples = [
  '모듈 교체 준비',
  '광학 센서 감도 교정',
  '배기 밸브 초기 개도 설정',
  '식각 조건 등록 검증',
  '외관 검사 결과 대조',
  '압력 경보 원인 확인',
  '설비 배정 오류 대응',
]
function representatives(list) {
  const core = list.filter((p) => !p.id.startsWith('work'))
  const examplesInGroup = examples.map((name) => list.find((p) => p.name === name)).filter(Boolean)
  const different = Array.from(new Set(list.map((p) => p.area))).map((area) =>
    list.find((p) => p.area === area),
  )
  return [...new Set([...core, ...examplesInGroup, ...different, ...list])].map((p) => p.id)
}
function clusters(lens, task, groups, selected, narrow, short, tight, only) {
  /** @type {Orb[]} */
  const nodes = [taskNode(task, ...(short ? [0.48, 0.256] : narrow ? [0.5, 0.451] : [0.5, 0.425]))],
    edges = []
  const template = short ? low : narrow ? small : large
  const limit = short ? 1 : narrow ? 1 : tight ? 3 : 5
  for (const [i, group] of groups.entries()) {
    const { hub, arms } = template[i]
    const tint = lens === 'purpose' ? hue[i] : ['blue', 'teal', 'purple'][i]
    const Icon = purposeIcons[group.id] || objectIcons[group.id] || pictures[group.id]
    const key = 'g-' + group.id
    const list = only ? group.procs.filter((p) => group.linked.includes(p.id)) : group.procs
    const focus = list.find((p) => 'p-' + p.id === selected)
    const order = representatives(list)
    const linked = new Set(group.linked)
    const ids = [...order.filter((id) => linked.has(id)), ...order.filter((id) => !linked.has(id))]
    let capacity = limit
    if (narrow && !short && group.linked.length === 2)
      capacity = i === 2 ? 1 : i === 0 || groups[0].linked.length !== 2 ? 2 : 1
    const summarized = group.linked.length > Math.min(capacity, 2)
    const pick = focus && linked.has(focus.id) && summarized
    if (summarized && !pick && i === 2 && !narrow && !short) capacity = Math.min(capacity, 4)
    const shown = ids.slice(0, capacity)
    if (focus && !shown.includes(focus.id))
      shown[Math.min(shown.length - 1, linked.has(focus.id) ? 0 : capacity - 1)] = focus.id
    if (pick) shown.sort((a, b) => Number(b === focus.id) - Number(a === focus.id))
    nodes.push({
      key,
      type: 'hub',
      x: hub[0],
      y: hub[1],
      label: group.name,
      count: list.length,
      tint,
      Icon,
      primary: group.linked.length > 0,
      summary: summarized,
      caption: summarized ? group.linked.length + '개 절차 사용' : null,
    })
    if (summarized && !pick) edges.push(link(key, 'task', 'summary', i === 0 ? -0.18 : i === 1 ? 0.18 : 0))
    for (const [n, id] of shown.entries()) {
      const p = k.procs[id],
        uses = group.linked.includes(id)
      const active = uses && (!summarized || selected === 'p-' + p.id)
      let point = arms[n]
      if (summarized && !pick) {
        if (narrow) point = i === 2 ? [0.183, 0.745] : i === 0 ? [0.184, 0.337] : [0.816, 0.337]
        else if (!short && i < 2 && n === 0) point = i === 0 ? [0.326, 0.5] : [0.674, 0.5]
        else if (!short && i === 2) point = arms[n + 1]
      }
      const node = procNode(p, ...point, tint, active)
      nodes.push(node)
      edges.push(
        link(key, node.key, active ? 'group' : 'context', (i === 1 ? -1 : 1) * (n % 2 ? -0.05 : 0.06)),
      )
      if (active) edges.push(link(node.key, 'task', 'uses', i === 0 ? 0.084 : i === 1 ? -0.084 : 0))
    }
  }
  return { nodes, edges }
}

function taskMap(task, uses, offset, count, narrow, short) {
  /** @type {Orb[]} */
  const nodes = [],
    edges = []
  const others = k.byApi[task.api].filter((t) => t.id !== task.id)
  const rows = byPurpose(uses)
    .flatMap((g) => g.uses)
    .slice(offset, offset + count)
  const y = others.length ? 0.375 : 0.449
  const t = taskNode(task, ...(narrow ? [0.265, others.length ? 0.576 : 0.672] : [0.635, y]))
  nodes.push(t)
  nodes.push({
    type: 'api',
    key: 'api',
    x: narrow ? 0.754 : 0.883,
    y: narrow ? (others.length ? 0.576 : 0.672) : y,
    label: task.operation.name,
    Icon: Braces,
    tint: 'teal',
    primary: true,
    caption: 'API v' + task.apiVersion,
  })
  edges.push(link('task', 'api', 'api'))
  for (const [i, x] of rows.entries()) {
    const cat = purposeHue(x.proc.category)
    const u = (i + 1) / (rows.length + 1)
    const pos =
      rows.length === 1
        ? y
        : rows.length === 2
          ? 0.213 + i * 0.44
          : rows.length === 3
            ? 0.132 + i * 0.318
            : rows.length === 4
              ? 0.121 + i * 0.235
              : 0.109 + i * 0.188
    const left = narrow
      ? rows.length === 1
        ? 0.5
        : rows.length === 2
          ? 0.213 + i * 0.574
          : 0.167 + i * 0.333
      : 0.126
    const repeated = rows.length > 1 && rows.every((r) => r.proc.id === x.proc.id)
    const sourceX = narrow ? (repeated ? 0.5 : left) : 0.127,
      sourceY = narrow ? 0.075 : repeated ? 0.437 : pos
    const pid = 'p-' + x.proc.id
    if (!nodes.some((n) => n.key === pid)) {
      nodes.push({
        ...procNode(x.proc, sourceX, sourceY, cat, true),
        caption: short ? null : purposeName(x.proc),
        slots: rows.filter((y) => y.proc.id === x.proc.id).length,
      })
    }
    const key = 'x-' + x.proc.id + '.' + x.job.id
    nodes.push({
      type: 'place',
      key,
      x: narrow ? left : 0.386,
      y: narrow ? (others.length ? 0.311 : 0.366) : pos,
      label: x.job.name,
      number: x.job.no,
      tint: cat,
      place: x,
      primary: true,
    })
    edges.push(link(pid, key, 'group', 0), link(key, 'task', 'uses', (u - 0.5) * 0.09))
  }
  for (const o of others) {
    nodes.push({
      type: 'sibling',
      key: 't-' + o.id,
      x: narrow ? 0.72 : 0.874,
      y: narrow ? 0.84 : 0.806,
      label: o.name,
      Icon: taskIcons[o.id] || Workflow,
      tint: 'blue',
      primary: false,
      caption: o.base ? '기본 작업' : '별도 판정',
    })
    edges.push(link('t-' + o.id, 'api', 'other', 0.07))
  }
  return { nodes, edges }
}
function edgePath(a, b, c) {
  if (a.type === 'place' && b.type === 'task' && b.x > a.x && Math.abs(a.y - b.y) > 24) {
    const m = (a.x + b.x) / 2
    return 'M' + [a.x, a.y] + 'C' + [m, a.y, m, b.y, b.x, b.y]
  }
  return (
    'M' +
    [a.x, a.y] +
    'Q' +
    [(a.x + b.x) * 0.5 - (b.y - a.y) * c, (a.y + b.y) * 0.5 + (b.x - a.x) * c, b.x, b.y]
  )
}
const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
export default function Orbit({
  task,
  lens,
  groups,
  uses,
  selected,
  select,
  only,
  focusOnly,
  page,
  setPage,
  reset,
  onInspect,
}) {
  const [root, { w, h }] = useBox()
  const isTask = lens === 'task',
    short = h < 300 && w > 530
  const narrow = w < 617 && !short,
    tight = w < 774 || h < 556
  const count = narrow ? Math.max(1, w < 370 ? 2 : 3) : short ? 1 : h < 455 ? 3 : h < 603 ? 4 : 5
  const offset = Math.min(page, Math.max(0, Math.ceil(uses.length / count) - 1)) * count
  // A direct link to a later use should also show the page on which it occurs.
  useLayoutEffect(() => {
    if (!isTask || !selected) return
    const target = byPurpose(uses)
      .flatMap((g) => g.uses)
      .findIndex((x) => selected === 'x-' + x.proc.id + '.' + x.job.id || selected === 'p-' + x.proc.id)
    if (target >= 0) setPage(Math.floor(target / count))
  }, [isTask, selected, count, reset])
  const shape = isTask
    ? taskMap(task, uses, offset, count, narrow, short)
    : clusters(lens, task, groups, selected, narrow, short, tight, only)
  const [hover, look] = useState('')
  const [{ x, y, z }, transform] = useState({ x: 0, y: 0, z: 1 })
  const [moved, place] = useState({})
  const drag = useRef(null),
    skip = useRef(false)
  const fit = () => {
    transform({ x: 0, y: 0, z: 1 })
    place({})
  }
  useLayoutEffect(fit, [w, h, lens, task.id, offset, only, reset])
  const zoom = (n, px = w / 2, py = h / 2) => {
    transform((v) => {
      const next = clamp(n * v.z, 0.64, 2.5)
      return { z: next, x: px - (px - v.x) * (next / v.z), y: py - (py - v.y) * (next / v.z) }
    })
  }
  useEffect(() => {
    const el = root.current
    const wheel = (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoom(Math.exp(-clamp(e.deltaY, -90, 90) * 0.0022), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [w, h])
  const size = narrow ? Math.min(w / 365, h / 460) : Math.min(w / 754, h / 540)
  const scale = clamp(size, 0.72, 1.13)
  const pad = narrow ? 12 : 14
  const nodes = shape.nodes.map((n) => ({
    ...n,
    x: pad + (w - pad * 2) * n.x + (moved[n.key]?.x || 0),
    y: 12 + (h - (short ? 37 : 39)) * n.y + (moved[n.key]?.y || 0),
  }))
  const lookup = Object.fromEntries(nodes.map((n) => [n.key, n]))
  const current = lookup[selected] ? selected : 'task'
  const highlight = hover || current
  const focusPlaces = isTask
    ? new Set(
        shape.edges
          .filter((e) => e.type === 'group' && [e.source, e.target].includes(highlight))
          .map((e) => e.target),
      )
    : new Set()
  const activeEdges = shape.edges.filter((e) =>
    highlight === 'task'
      ? ['uses', 'group', 'api', 'summary'].includes(e.type)
      : [e.source, e.target].includes(highlight) ||
        (focusPlaces.size > 0 && (focusPlaces.has(e.source) || e.type === 'api')),
  )
  const relevant = new Set([highlight, ...activeEdges.flatMap((e) => [e.source, e.target])])
  const start = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    const btn = e.target.closest('[data-orb]')
    skip.current = false
    drag.current = { x: e.clientX, y: e.clientY, item: btn?.dataset.orb, moved, x0: x, y0: y }
  }
  const move = (e) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y
    if (!d.dragging && Math.hypot(dx, dy) < 5) return
    root.current.setPointerCapture(e.pointerId)
    skip.current = true
    d.dragging = true
    if (d.item) {
      const p = d.moved[d.item] || { x: 0, y: 0 }
      place({ ...d.moved, [d.item]: { x: p.x + dx / z, y: p.y + dy / z } })
    } else transform({ x: d.x0 + dx, y: d.y0 + dy, z })
  }
  const up = (e) => {
    if (e.isPrimary) {
      drag.current = null
      look('')
      if (root.current.hasPointerCapture(e.pointerId)) root.current.releasePointerCapture(e.pointerId)
    }
  }
  const key = (e) => {
    const diffs = { ArrowDown: [0, -32], ArrowUp: [0, 32], ArrowRight: [-32, 0], ArrowLeft: [32, 0] }
    if (diffs[e.key]) {
      e.preventDefault()
      const [dx, dy] = diffs[e.key]
      transform({ x: x + dx, y: y + dy, z })
    } else if (e.key === '+' || e.key === '=') zoom(1.15)
    else if (e.key === '-') zoom(1 / 1.15)
    else if (e.key.toLowerCase() === 'f') fit()
  }
  return (
    <>
      <div
        className={
          'kOrbit ' +
          (narrow ? 'isNarrow ' : '') +
          (short ? 'isLow ' : '') +
          (isTask ? 'isTask ' : '') +
          (tight ? 'isTight' : '')
        }
        ref={root}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        style={{ '--os': scale }}
        role="group"
        aria-label={
          isTask
            ? '절차별 작업 배치와 API 연결'
            : '업무 지도 관계. 방향키 이동, 더하기와 빼기 확대 축소, F 맞춤'
        }
      >
        <div
          className="kWorld"
          style={{ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + z + ')' }}
        >
          <svg className="kEdges" width={w} height={h} aria-hidden>
            {shape.edges.map((e) => {
              const a = lookup[e.source],
                b = lookup[e.target]
              const hot = activeEdges.includes(e),
                tint =
                  e.type === 'group' || e.type === 'context' ? a.tint : e.type === 'api' ? 'teal' : 'blue'
              const path = edgePath(a, b, e.curve)
              return (
                <g
                  className={'kEdge ' + e.type + ' hue-' + tint + (hot ? ' kBright' : '')}
                  key={e.source + ':' + e.target}
                  data-edge={e.source + ':' + e.target}
                >
                  <path d={path} fill="none" />
                  {hot && e.type === 'uses' && (
                    <circle
                      cx={(a.x + b.x) / 2 - (b.y - a.y) * e.curve * 0.5}
                      cy={(a.y + b.y) / 2 + (b.x - a.x) * e.curve * 0.5}
                      r={isTask ? 0 : 2.8}
                    />
                  )}
                </g>
              )
            })}
          </svg>
          {isTask &&
            !short &&
            !narrow &&
            h > 410 &&
            [
              [0.127, '업무 절차'],
              [0.386, '작업 배치'],
              [0.635, '작업 정의'],
              [0.883, '호출 API'],
            ].map(([at, title]) => (
              <span className="kLaneLabel" key={title} style={{ left: pad + (w - pad * 2) * Number(at) }}>
                {title}
              </span>
            ))}
          {w > 0 &&
            nodes.map((n) => {
              const selectedNode = n.key === current
              const Tag = n.Icon
              const width = narrow
                ? isTask
                  ? Math.min(112, (w - 15) / Math.max(2, Math.min(3, count)))
                  : Math.min(w * 0.38, 145)
                : clamp(w * (isTask ? 0.222 : 0.186), 105, 173)
              return (
                <button
                  className={
                    'kOrb k-' +
                    n.type +
                    ' hue-' +
                    n.tint +
                    (selectedNode ? ' isSelected' : '') +
                    (n.primary ? ' isPrimary' : '') +
                    (relevant.has(n.key) ? ' onPath' : '') +
                    (hover && !relevant.has(n.key) ? ' muted' : '')
                  }
                  data-orb={n.key}
                  key={n.key}
                  title={n.title || n.place?.job.stageName || n.label}
                  aria-pressed={selectedNode}
                  aria-label={
                    (n.caption ? n.caption + ' ' : '') +
                    (n.number ? n.number + ' ' : '') +
                    n.label +
                    (n.count != null ? ' ' + n.count + '개' : '')
                  }
                  style={{
                    left: n.x,
                    top: n.y,
                    '--lab': Math.max(70, Math.min(width, (Math.min(n.x, w - n.x) - 1) * 2)) + 'px',
                  }}
                  onClick={(e) => {
                    if (skip.current && e.detail) return
                    look('')
                    select(n.key)
                  }}
                  onMouseEnter={() => !drag.current && look(n.key)}
                  onMouseLeave={() => look('')}
                  onDoubleClick={() => onInspect(n)}
                >
                  <span className="kDisc">
                    {Tag ? <Tag strokeWidth={1.85} aria-hidden /> : <b>{n.number}</b>}
                  </span>
                  <span className="kOrbText">
                    <b>{n.label}</b>
                    {n.count != null && <span>{n.count}</span>}
                  </span>
                  {n.caption && (
                    <span className={'kCaption' + (n.summary ? ' kSummaryCaption' : '')}>{n.caption}</span>
                  )}
                </button>
              )
            })}
        </div>
      </div>
      <div className="kBottom">
        {isTask ? (
          <div className="kLegend taskLegend">
            <span>
              <i className="place" />
              {workflowsFor(uses).length}개 절차
            </span>
            <span>{uses.length}곳에 배치</span>
          </div>
        ) : (
          <button
            className={'kLegend ' + (only ? 'on' : '')}
            aria-label="사용 절차만 보기"
            aria-pressed={only}
            onClick={() => focusOnly(!only)}
          >
            <Focus size={15} />
            {only ? '주변 절차 포함' : '사용 절차만'}
          </button>
        )}
        {isTask && uses.length > count && (
          <div className="kPage">
            <Icon
              label="이전 배치"
              disabled={!offset}
              onClick={() => {
                if (selected !== 'task') select('task')
                setPage(offset / count - 1)
              }}
            >
              <ChevronLeft size={16} />
            </Icon>
            <small>
              {offset + 1}–{Math.min(uses.length, offset + count)} / {uses.length}
            </small>
            <Icon
              label="다음 배치"
              disabled={offset + count >= uses.length}
              onClick={() => {
                if (selected !== 'task') select('task')
                setPage(offset / count + 1)
              }}
            >
              <ChevronRight size={16} />
            </Icon>
          </div>
        )}
        <div className="kZoom">
          <Icon label="축소" onClick={() => zoom(1 / 1.18)}>
            <Minus size={16} />
          </Icon>
          <button aria-label="배율 초기화" onClick={fit}>
            {Math.round(z * 100)}%
          </button>
          <Icon label="확대" onClick={() => zoom(1.18)}>
            <Plus size={16} />
          </Icon>
          <i />
          <Icon label="화면 맞춤" onClick={fit}>
            <Scan size={16} />
          </Icon>
        </div>
      </div>
    </>
  )
}
