import { Fragment, useId, useEffect, useMemo, useRef, useState } from 'react'
import {
  Plus,
  Minus,
  Scan,
  Braces,
  UserRound,
  Layers,
  FileCheck2,
  GitFork,
  ChevronLeft,
  ChevronRight,
  ScanLine,
} from 'lucide-react'
import { Icon, useBox, pictures, iconSet } from './common'
import { purposeIcons } from './Kits'
import { topicIcons } from './Trace'
import { categories } from './plant'
import { topics } from './business'
import { overview, structure, curve } from './topology'
import { context } from './perspective'
import { knowledge as k } from '../knowledge.js'

const reset = { k: 1, x: 0, y: 0 }
const range = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
function limit(view, w, h) {
  const x = (w * (view.k - 0.32)) / 2,
    y = (h * (view.k - 0.32)) / 2
  return { ...view, x: range(view.x, -x, x), y: range(view.y, -y, y) }
}
function useMotion(ref, w, h) {
  const [view, set] = useState(reset)
  const last = useRef(null)
  const [moving, move] = useState(false)
  const contacts = useRef(new Map())
  const block = useRef(0)
  function scale(old, n, ox, oy) {
    const k = range(n, 0.55, 2.8)
    return limit({ k, x: ox - ((ox - old.x) * k) / old.k, y: oy - ((oy - old.y) * k) / old.k }, w, h)
  }
  const step = (by) => set((v) => scale(v, Math.round((v.k + by) * 10) / 10, 0, 0))
  useEffect(() => {
    const el = ref.current
    function scroll(e) {
      if (el.parentElement.scrollHeight > el.parentElement.clientHeight + 1 && !e.ctrlKey && !e.metaKey)
        return
      e.preventDefault()
      const box = el.getBoundingClientRect()
      set((v) =>
        scale(
          v,
          v.k * Math.exp(-e.deltaY * 0.0014),
          e.clientX - box.left - w / 2,
          e.clientY - box.top - h / 2,
        ),
      )
    }
    el.addEventListener('wheel', scroll, { passive: false })
    set(reset)
    return () => el.removeEventListener('wheel', scroll)
  }, [w, h])
  const pose = () => {
    const list = [...contacts.current.values()]
    const a = list[0],
      b = list[1] || a
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  function start(e) {
    if (
      e.button !== 0 ||
      (e.pointerType === 'touch' &&
        ref.current.parentElement.scrollHeight > ref.current.parentElement.clientHeight + 1)
    )
      return
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    last.current = { ...pose(), view }
    block.current = 0
  }
  function drag(e) {
    if (!contacts.current.has(e.pointerId) || !last.current) return
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const a = last.current,
      b = pose()
    const dx = b.x - a.x,
      dy = b.y - a.y
    if (!moving && Math.hypot(dx, dy) + Math.abs(b.d - a.d) < 5) return
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    move(true)
    const box = ref.current.getBoundingClientRect()
    const next =
      a.d > 0 && b.d > 0
        ? scale(a.view, (a.view.k * b.d) / a.d, a.x - box.left - w / 2, a.y - box.top - h / 2)
        : a.view
    set(limit({ ...next, x: next.x + dx, y: next.y + dy }, w, h))
  }
  function stop(e) {
    contacts.current.delete(e.pointerId)
    if (moving) block.current = Date.now() + 65
    if (!contacts.current.size) {
      last.current = null
      move(false)
    } else last.current = { ...pose(), view }
  }
  function keyboard(e) {
    if (e.target !== e.currentTarget) return
    const offset = { ArrowLeft: [42, 0], ArrowRight: [-42, 0], ArrowUp: [0, 42], ArrowDown: [0, -42] }[
      e.key
    ]
    if (offset) set((v) => limit({ ...v, x: v.x + offset[0], y: v.y + offset[1] }, w, h))
    else if (e.key === '+' || e.key === '=') step(0.2)
    else if (e.key === '-') step(-0.2)
    else if (e.key === '0' || e.key === 'Home') set(reset)
    else return
    e.preventDefault()
  }
  function visible(e) {
    if (e.target === ref.current || !e.target.matches(':focus-visible')) return
    const a = ref.current.getBoundingClientRect(),
      b = e.target.getBoundingClientRect()
    if (b.left < a.left || b.right > a.right || b.top < a.top || b.bottom > a.bottom) {
      set((v) =>
        limit(
          {
            ...v,
            x: v.x + a.left + a.width / 2 - b.left - b.width / 2,
            y: v.y + a.top + a.height / 2 - b.top - b.height / 2,
          },
          w,
          h,
        ),
      )
    }
  }
  return {
    view,
    moving,
    fit: () => set(reset),
    step,
    handlers: {
      onPointerDown: start,
      onPointerMove: drag,
      onPointerUp: stop,
      onPointerCancel: stop,
      onLostPointerCapture: stop,
      onPointerLeave: (e) => {
        if (!moving) stop(e)
      },
      onKeyDown: keyboard,
      onFocus: visible,
      onClickCapture: (e) => {
        if (Date.now() < block.current || moving) {
          e.stopPropagation()
          e.preventDefault()
        }
      },
    },
  }
}

function nameOf(n) {
  if (n.kind === 'purpose') return n.name + ' 절차 ' + n.count + '개 보기'
  if (n.kind === 'stage')
    return n.stage.order + '단계 ' + n.name + ' · 작업 ' + n.stage.contents.length + '개'
  if (n.kind === 'job')
    return n.position.order + ' ' + n.name + ' · ' + (n.position.manual ? '담당자' : 'API')
  if (n.kind === 'subject') return topics[n.topic].name + ' 관련 절차'
  return categories[n.category]?.name + ' · ' + n.name + ' · ' + n.proc.stages.length + '단계'
}
function Orb({ n, selected, hot, act, show, related, technical }) {
  const Symbol =
    n.kind === 'purpose'
      ? purposeIcons[n.category]
      : n.kind === 'job'
        ? n.position.manual
          ? UserRound
          : Braces
        : n.kind === 'subject'
          ? topicIcons[n.topic] || ScanLine
          : n.kind === 'stage'
            ? Layers
            : iconSet[n.proc.id] || pictures[n.proc.area] || FileCheck2
  const size = Math.round(n.size * (n.kind === 'purpose' ? 0.465 : 0.48))
  const placement = n.kind === 'job' ? k.byProc[n.proc.id].find((p) => p.job.id === n.position.jobId) : null
  const apiName = placement?.tid ? k.tasks[placement.tid].operation.name : ''
  const title = nameOf(n) + (apiName ? ' · ' + apiName : '')
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      data-entity={n.key}
      data-kind={n.kind}
      data-pid={n.kind === 'procedure' ? n.proc.id : undefined}
      className={[
        'rNode',
        'r-' + n.kind,
        n.category ? 'kp-' + n.category : 'hue-blue',
        n.featured ? 'lead' : '',
        n.current ? 'current' : '',
        related ? 'linked' : '',
        hot,
      ].join(' ')}
      aria-pressed={selected}
      style={{ left: n.x, top: n.y, '--size': n.size + 'px' }}
      onClick={() => act(n)}
      onMouseEnter={() => show(n.key)}
      onMouseLeave={() => show('')}
      onFocus={() => show(n.key)}
      onBlur={() => show('')}
    >
      <span className="rDisc">
        {n.kind === 'stage' ? (
          n.stage.order
        ) : (
          <Symbol size={size} strokeWidth={n.kind === 'purpose' ? 1.75 : 1.9} />
        )}
        {n.kind === 'job' && context().events.some((e) => e.position.id === n.position.id) && (
          <i className="rDecision">
            <GitFork size={12} />
          </i>
        )}
      </span>
      <span className="rName">
        {n.kind === 'job' && <em>{n.position.order}</em>}
        <b>{technical && apiName ? apiName : n.name || topics[n.topic]?.name}</b>
        {n.kind === 'purpose' && <small>{n.count}</small>}
      </span>
    </button>
  )
}

function Key({ mode, place, showData }) {
  const structure = mode === 'outline'
  return (
    <div className="rKey" aria-label="범례">
      <span>
        <i />
        {structure ? '소속' : '목적별 소속'}
      </span>
      {structure ? (
        <>
          <span>
            <Braces size={15} />
            API 작업
          </span>
          <span>
            <UserRound size={14} />
            담당자
          </span>
          {place?.tid && showData && (
            <span className="rValueKey">
              <i className="wire" />값 전달
            </span>
          )}
        </>
      ) : (
        <span>
          <i className={mode === 'home' ? 'directed' : 'role'} />
          {mode === 'home' ? '조건부 인계' : '대상의 역할'}
        </span>
      )}
    </div>
  )
}

export default function GraphCanvas({
  mode,
  proc,
  subject,
  option,
  act,
  showData,
  activeKey,
  selectStage,
  extra,
  technical,
  port,
}) {
  const [ref, { w, h }] = useBox()
  const scope = mode === 'outline'
  const { view, moving, fit, step, handlers } = useMotion(ref, w, h)
  const [focus, point] = useState('')
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const frame = useMemo(
    () => (scope ? structure(w, h, proc, option, showData) : overview(w, h, proc.id, option, subject)),
    [w, h, scope, proc, option, subject, showData],
  )
  const { nodes, edges, labels } = frame
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const picked = activeKey || (scope ? 'step.' + frame.stage.order : proc.id)
  const peek = moving
    ? ''
    : port && byKey.has('job.' + port)
      ? 'job.' + port
      : focus && (byKey.has(focus) || labels.some((l) => l.key === focus))
        ? focus
        : ''
  const pointer = peek || picked
  const highlighted =
    peek &&
    peek !== picked &&
    edges.find((e) => e.kind === 'binding' && (e.source === peek || e.target === peek))?.bind
  const isLabel = labels.find((l) => l.key === pointer)
  const assigned = new Set(isLabel ? [isLabel.source, isLabel.target] : [pointer])
  function joins(e) {
    return isLabel ? e.key === isLabel.key : e.source === pointer || e.target === pointer
  }
  for (const e of edges.filter(joins)) {
    assigned.add(e.source)
    assigned.add(e.target)
  }
  if (scope && peek) {
    for (const edge of edges.filter((e) => e.kind === 'contains' && assigned.has(e.target)))
      assigned.add(edge.source)
    assigned.add('scope.' + proc.id)
  }
  const parents = new Set(nodes.filter((n) => assigned.has(n.key)).map((n) => n.category))
  const bounds = (n) =>
    peek && !assigned.has(n.key) && !(n.kind === 'purpose' && parents.has(n.category))
      ? 'soft'
      : assigned.has(n.key)
        ? 'hot'
        : ''
  const color = (e) => (e.kind === 'binding' ? (e.incoming ? 'in' : 'out') : 'gate')
  const related = new Set(edges.filter((e) => e.kind === 'binding').flatMap((e) => [e.source, e.target]))
  useEffect(() => {
    fit()
    point('')
  }, [frame.data?.scene?.id, subject, frame.page])
  return (
    <>
      <div
        ref={ref}
        {...handlers}
        tabIndex={0}
        role="group"
        aria-label={scope ? '절차 구조 그래프' : '업무 지식그래프'}
        className={
          'rCanvas ' +
          (moving ? 'moving ' : '') +
          (frame.compact ? 'compact ' : '') +
          (frame.tight ? 'tight ' : '') +
          (scope ? 'opening ' : '') +
          'rmode-' +
          mode +
          (technical ? ' rTechnical' : '')
        }
        data-scene={frame.data?.scene.id}
        style={{ '--gap': 20 * view.k + 'px', '--dx': view.x + 'px', '--dy': view.y + 'px' }}
      >
        {!!w && !!h && (
          <div
            className="rWorld"
            style={{
              width: w,
              height: h,
              transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')',
            }}
          >
            <svg className="rLines" aria-hidden width={w} height={h}>
              <defs>
                {['gate', 'in', 'out'].map((c) => (
                  <marker
                    id={id + c}
                    key={c}
                    markerWidth={7}
                    markerHeight={7}
                    refX={5.65}
                    refY={3.5}
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                    viewBox="0 0 7 7"
                  >
                    <path d="M 0,0 L 7,3.5 L 0,7 L 1.45,3.5 Z" fill={c === 'out' ? '#058777' : '#3866d0'} />
                  </marker>
                ))}
              </defs>
              {edges.map((e) => {
                const mark = labels.find((l) => l.key === e.key)
                const path = curve(byKey.get(e.source), byKey.get(e.target), e, mark, frame)
                const directed = e.kind === 'handoff' || e.kind === 'binding'
                const endPoint = e.kind === 'binding' && byKey.get(e.incoming ? e.source : e.target)
                const destination = mark || endPoint
                return (
                  <Fragment key={e.key}>
                    <path
                      data-edge={e.kind}
                      data-from={e.source}
                      data-to={e.target}
                      data-gate={e.gate?.id}
                      data-join={e.key}
                      className={[
                        'rPath',
                        e.kind,
                        'kp-' + e.category,
                        joins(e) ? 'on' : peek ? 'soft' : '',
                        e.featured ? 'lead' : '',
                        color(e),
                      ].join(' ')}
                      d={path}
                      markerEnd={directed ? 'url(#' + id + color(e) + ')' : undefined}
                    />
                    {destination && (
                      <path
                        d={path}
                        className="rTarget"
                        onClick={() => act(destination)}
                        onMouseEnter={() => point(destination.key)}
                        onMouseLeave={() => point('')}
                      >
                        <title>{mark?.gate?.condition || mark?.name || e.name}</title>
                      </path>
                    )}
                  </Fragment>
                )
              })}
            </svg>
            {nodes.map((n) => (
              <Orb
                key={n.key}
                n={n}
                technical={technical}
                selected={n.key === picked}
                related={related.has(n.key) && n.key !== picked}
                hot={bounds(n)}
                {...{ act }}
                show={point}
              />
            ))}
            {labels.map((l) => (
              <button
                key={l.key}
                className={
                  'rLinkTag ' +
                  l.kind +
                  (l.category ? ' kp-' + l.category : '') +
                  (joins(l) ? ' hot' : peek ? ' soft' : '')
                }
                type="button"
                data-relation={l.gate?.id || l.proc?.id}
                data-label={l.key}
                aria-pressed={picked === l.key}
                title={l.gate?.condition || l.proc.name + ' · ' + l.name}
                onMouseEnter={() => point(l.key)}
                onMouseLeave={() => point('')}
                onFocus={() => point(l.key)}
                onBlur={() => point('')}
                onClick={() => act(l)}
                style={{ left: l.x, top: l.y }}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="rFoot">
        {scope && frame.pages > 1 ? (
          <div className="rPage">
            <Icon
              label="이전 단계 묶음"
              disabled={frame.page === 0}
              onClick={() => selectStage((frame.page - 1) * frame.size + 1)}
            >
              <ChevronLeft size={16} />
            </Icon>
            <span>
              {frame.portion[0].order}–{frame.portion.at(-1).order} / {frame.stages.length}단계
            </span>
            <Icon
              label="다음 단계 묶음"
              disabled={frame.page + 1 === frame.pages}
              onClick={() => selectStage((frame.page + 1) * frame.size + 1)}
            >
              <ChevronRight size={16} />
            </Icon>
          </div>
        ) : (
          extra
        )}
        {highlighted ? (
          <div className="rHoverRead" aria-live="polite">
            <span>
              {highlighted.from.no} {highlighted.output.name}
            </span>
            <i>→</i>
            <span>
              {highlighted.to.no} {highlighted.input.name}
            </span>
          </div>
        ) : (
          <Key mode={mode} showData={showData} place={frame.place} />
        )}
        <div className="rZoom">
          <Icon label="그래프 축소" disabled={view.k <= 0.55} onClick={() => step(-0.2)}>
            <Minus size={16} />
          </Icon>
          <button onClick={fit} aria-label="원래 크기로">
            {Math.round(view.k * 100)}%
          </button>
          <Icon label="그래프 확대" disabled={view.k >= 2.8} onClick={() => step(0.2)}>
            <Plus size={16} />
          </Icon>
          <Icon label="화면에 맞추기" onClick={fit}>
            <Scan size={16} />
          </Icon>
        </div>
      </div>
    </>
  )
}
