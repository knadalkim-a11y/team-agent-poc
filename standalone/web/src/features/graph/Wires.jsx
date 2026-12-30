import { DataTransfer } from './Details.jsx'
import { useId, useLayoutEffect, useState, useRef, useEffect } from 'react'
import {
  GitBranch,
  GitMerge,
  ArrowRight,
  CornerDownRight,
  Link2,
  Plus,
  Square,
  X,
  Play,
  Braces,
  Check,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { incomingJobs, jobTitle } from '../../domain/graph/editor.js'
import { Btn, Pic, cx } from '../../shared/GraphControls.jsx'
import { jobName, targets } from '../../domain/graph/routing.js'

export function RunButton({ kind, job, api, title }) {
  const { startScope, editorPreview, trial, supported, inlineRun, live, locked } = useFlow()
  if (!supported || !job || (trial && !live)) return null
  const what = { stage: '이 단계만 실행', job: '이 작업만 실행', api: 'API 입출력' }[kind]
  const label = title + ' · ' + what
  if (live) return live.controls({ kind, job, api, title })
  if (!inlineRun && !(kind === 'api' && editorPreview)) return null
  return (
    <button
      className={'play81 ' + kind + '81'}
      title={label}
      aria-label={label}
      disabled={locked}
      onClick={() =>
        kind === 'api' && editorPreview
          ? editorPreview.open({ key: job, connectionId: api })
          : startScope(kind, job, api)
      }
    >
      <Pic icon={kind === 'api' ? Braces : Play} size={kind === 'api' ? 13 : 15} />
    </button>
  )
}

// Connectors are keyboard controls too. Recognize a drag after a movement threshold,
// so clicking a port once can arm it without requiring a drag or a precise drop.
export function Port({ job, exit }) {
  const { f, wire, setWire, connect, supported, trial, locked } = useFlow()
  const gesture = useRef(null)
  const suppress = useRef(false)
  const chosen = wire?.from === job.id && wire?.exit === exit.id
  const item = { from: job.id, exit: exit.id, label: exit.text, to: exit.to }
  const label = f.byJob[job.id].no + ' ' + exit.text + ' 연결'
  if (!supported) return null
  if (trial)
    return (
      <span className="pin81 inert81" data-port={exit.id} data-from={job.id} aria-hidden="true">
        <i />
      </span>
    )
  function move(e) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (!g.started && Math.hypot(g.x - e.clientX, g.y - e.clientY) < 5) return
    g.started = true
    const hover = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-target]')
      ?.dataset.target
    setWire({ ...item, x: e.clientX, y: e.clientY, hover })
  }
  function end(e) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    if (!g.started) return
    suppress.current = true
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-target]')
      ?.dataset.target
    if (target) connect(item, target)
    else setWire(null)
  }
  return (
    <button
      className="pin81"
      aria-label={label}
      aria-pressed={chosen}
      disabled={locked}
      data-port={exit.id}
      data-from={job.id}
      title={label + ' · 뒤의 작업으로 끌거나 누른 뒤 목적지를 선택하세요'}
      onClick={(e) => {
        if (suppress.current && e.detail) {
          suppress.current = false
          return
        }
        setWire(chosen ? null : { ...item, keyboard: e.detail === 0 })
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        suppress.current = false
        gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onLostPointerCapture={() => {
        if (gesture.current?.started) setWire(null)
        gesture.current = null
      }}
      onPointerCancel={() => {
        gesture.current = null
        setWire(null)
      }}
    >
      <i />
    </button>
  )
}
export function WireBar() {
  const { wire, setWire, p, connect, f } = useFlow()
  const dest = useRef()
  // The chooser precedes the canvas in tab order. Keep a pointer drag on the
  // canvas, but put a keyboard user directly in the destination list.
  useEffect(() => {
    if (!wire?.keyboard || !dest.current) return
    const board = dest.current.closest('.board79')
    dest.current.focus({ preventScroll: true })
    return () => {
      if (!board?.isConnected || document.activeElement !== document.body) return
      // Connecting a branch may have re-rendered the source in a new lane.
      const key = CSS.escape(wire.from)
      const port = board.querySelector(
        '[data-from="' + key + '"][data-port="' + CSS.escape(wire.exit) + '"]',
      )
      const source = port || board.querySelector('[data-heading="' + key + '"]')
      source?.focus({ preventScroll: true })
    }
  }, [wire?.keyboard, wire?.from, wire?.exit])
  useEffect(() => {
    if (!wire) return
    const cancel = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setWire(null)
      }
    }
    document.addEventListener('keydown', cancel)
    return () => document.removeEventListener('keydown', cancel)
  }, [!!wire])
  const [wireDestination, setWireDestination] = useState('')
  useEffect(() => setWireDestination(''), [wire])
  if (!wire || !f.byJob[wire.from]) return null
  return (
    <div className="wireBar81">
      <Pic icon={GitBranch} />
      <strong>
        {f.byJob[wire.from].no} {wire.label}
      </strong>
      <span role="status">연결할 작업을 선택하세요</span>
      <select
        ref={dest}
        aria-label="연결할 다음 작업"
        value={wireDestination}
        onChange={(e) => setWireDestination(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && wireDestination) {
            e.preventDefault()
            connect(wire, wireDestination.slice(1))
          }
        }}
      >
        <option value="" disabled>
          다음 작업 선택
        </option>
        {targets(p, wire.from).map(([key, text]) => (
          <option key={key} value={'~' + key}>
            {text}
          </option>
        ))}
      </select>
      <Btn
        kind="primary"
        disabled={!wireDestination}
        onClick={() => connect(wire, wireDestination.slice(1))}
      >
        연결
      </Btn>
      <Btn icon={X} label="연결 취소" onClick={() => setWire(null)} />
    </div>
  )
}
export function Join({ job }) {
  const { f, select, trial, publishedView } = useFlow()
  const incoming = incomingJobs(job)
  if (incoming.length < 2) return null
  const sources = incoming.map((k) => f.byJob[k].no)
  const via = incoming.find((k) => trial?.jobs[k]?.to === job.id)
  return (
    <button
      className={cx('join81', via && 'used81')}
      onClick={() => select(job.id, publishedView ? 'join' : trial ? 'main' : 'join')}
      title={sources.join(', ') + ' 중 이번에 선택된 경로에서 한 번 이어집니다.'}
    >
      <Pic icon={GitMerge} size={14} />
      {incoming.length}개 경로 합류
      <span>{via ? f.byJob[via].no + '에서 도착' : '어느 경로든 한 번 실행'}</span>
    </button>
  )
}
function RouteOptions({ entry, isFork, choose, insertion }) {
  const { f, p, select, trial, publishedView } = useFlow()
  const z = entry.job
  const edges = z.exits
  const done = trial?.jobs[z.id]
  return (
    <div className="routeBox81">
      <div className="condition81">
        <button
          className="forkLabel80"
          title={
            entry.no +
            (isFork
              ? z.route.judge
                ? ' 담당자 판정에 따라 분기'
                : ' 결과에 따라 분기'
              : ' 다음 작업 연결')
          }
          aria-label={
            entry.no +
            (isFork
              ? z.route.judge
                ? ' 담당자 판정 · 분기 조건'
                : ' 결과에 따라 분기'
              : ' 다음 작업 연결')
          }
          onClick={choose}
        >
          <Pic icon={isFork ? GitBranch : CornerDownRight} size={14} />
          <span className="visuallyHidden">{entry.no} </span>
          {isFork ? (z.route.judge ? '담당자 판정' : '결과에 따라') : '다음 작업'}
          <span className="visuallyHidden">{isFork ? ' 분기' : ' 연결'}</span>
        </button>
        {insertion}
      </div>
      <div className="lanes81">
        {edges.map((edge) => {
          const taken = done?.key === edge.id
          const dest = f.byJob[edge.to]
          const uses = z.step.outgoing.filter((d) => d.to === edge.to)
          return (
            <div
              key={edge.id}
              className={cx('lane81', edge.kind + 'Path', taken && 'taken81', !taken && done && 'idle81')}
            >
              <button
                onClick={publishedView ? () => select(z.id, 'path', edge) : choose}
                title={publishedView ? '실행 조건 보기' : '실행 조건 설정'}
                className="rule81"
              >
                {taken && <Pic icon={Check} size={13} />}
                <span>{edge.text}</span>
              </button>
              <Pic icon={edge.to ? ArrowRight : Square} size={13} />
              <button
                className="dest81"
                onClick={() => (dest ? select(dest.job.id, 'main', false) : choose())}
                title={jobName(p, edge.to)}
              >
                <span>{jobName(p, edge.to)}</span>
              </button>
              {!!uses.length && (publishedView || trial?.scenarioCheck) ? (
                <DataTransfer
                  from={z.id}
                  to={edge.to}
                  field={uses[0].field}
                  amount={uses.length}
                  styleName="wireData81"
                  onFallback={() => select(makeLink(uses[0]))}
                />
              ) : (
                !!uses.length && (
                  <button
                    className="wireData81"
                    onClick={() => select(makeLink(uses[0]))}
                    title={uses.map((x) => x.field).join(' · ')}
                    aria-label={entry.no + '에서 전달하는 ' + uses[0].field}
                  >
                    <Pic icon={Link2} size={14} />
                  </button>
                )
              )}
              <Port job={z} exit={edge} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
export function Connector({ entry, insertion, datum }) {
  const { f, select, trial, supported, publishedView } = useFlow()
  const z = entry.job,
    edges = z.exits
  const next = f.jobs[entry.m + 1]
  const jump = edges[0]?.to && edges[0].to !== next?.job.id
  const done = trial?.jobs[z.id]
  const choose = () => select(z.id, publishedView ? 'path' : trial || !supported ? 'main' : 'route')
  const branch = z.route.mode === 'branch'
  const exceptional = edges.slice(1).some((e) => e.to && (e.kind !== 'empty' || e.to !== edges[0]?.to))
  const isFork = branch || exceptional
  const tip = edges[0] || { id: 'ok', text: '다음 작업', to: '' }
  const isEnd = !tip.to
  if (isFork || jump)
    return <RouteOptions entry={entry} isFork={isFork} choose={choose} insertion={insertion} />
  if (isEnd)
    return (
      <div className="terminal80">
        <button className="finish80" onClick={choose}>
          <Pic size={11} icon={Square} />
          {next ? '여기서 종료' : '절차 종료'}
        </button>
        {insertion}
        {next && <Port job={z} exit={tip} />}
      </div>
    )
  const joins = incomingJobs(next.job).length > 1
  return (
    <div
      className={cx(
        'edge80',
        next.stage !== entry.stage && 'across80',
        done?.to === tip.to && 'actual81',
        joins && 'intoJoin81',
      )}
    >
      <div className="edgeItems80">
        {datum}
        {insertion}
      </div>
      {z.step.node.route && edges.length > 1 && (
        <button className="exceptions81" onClick={choose} title="실행 조건">
          {edges[1]?.to === tip.to ? '실패 시 종료' : '0건·실패 시 종료'}
        </button>
      )}
      <Port job={z} exit={tip} />
    </div>
  )
}
function makeLink(row) {
  return JSON.stringify([row.to, row.link.id])
}

// Simple vertical edges are CSS. Only a branch, merge or active drag needs
// SVG coordinates. A new trial result should not measure unrelated cards.
function portsForLines(root, wire) {
  const dragging = wire?.x != null
  const selector = dragging ? '[data-port]' : '.lane81 [data-port],.intoJoin81 [data-port]'
  return Array.from(root.querySelectorAll(selector)).filter((el) => {
    if (dragging && el.dataset.from === wire.from && el.dataset.port === wire.exit) return true
    return (!dragging || el.closest('.lane81,.intoJoin81')) && !el.closest('.forkGrid81')
  })
}

function routedLine(lanes, to, x, y, toX, toY) {
  let i = lanes.findIndex((a) => a.to === to || a.bottom < y - 2)
  if (i === -1) i = lanes.length
  lanes[i] = { to, bottom: toY }
  const end = Math.max(toX, x) + 10 + Math.min(i, 5) * 4
  const r = Math.min(6, (toY - y) / 2)
  return `M ${x} ${y} H ${end - r} Q ${end} ${y} ${end} ${y + r} V ${toY - r} Q ${end} ${toY} ${end - r} ${toY} H ${toX}`
}

function measureLines(root, ports, f, wire, trial, j) {
  const rect = root.getBoundingClientRect()
  const scale = rect.width / root.offsetWidth
  if (!scale || !rect.width) return []
  const cards = new Map(
    Array.from(root.querySelectorAll('[data-target]'), (el) => [el.dataset.target, el]),
  )
  const bounds = new Map()
  const lanes = [],
    list = []
  for (const el of ports) {
    const { from, port } = el.dataset
    const point = el.getBoundingClientRect()
    const x = (point.left + point.width / 2 - rect.left) / scale
    const y = (point.top + point.height / 2 - rect.top) / scale
    if (wire?.from === from && wire.exit === port && wire.x != null) {
      const d = `M ${x} ${y} Q ${x + 40} ${y} ${(wire.x - rect.left) / scale} ${(wire.y - rect.top) / scale}`
      list.push({ id: 'draft', from, selected: true, d })
      continue
    }
    const to = f.byJob[from]?.job.exits.find((e) => e.id === port)?.to
    if (!cards.has(to)) continue
    if (!bounds.has(to)) bounds.set(to, cards.get(to).getBoundingClientRect())
    const dest = bounds.get(to)
    if (dest.top < point.top) continue
    const d = routedLine(
      lanes,
      to,
      x,
      y,
      (dest.right - rect.left) / scale + 2,
      (dest.top - rect.top) / scale + 24,
    )
    const selected = trial ? trial.jobs?.[from]?.key === port : j?.job.id === from || j?.job.id === to
    list.push({ id: JSON.stringify([from, port]), from, d, selected })
  }
  return list.sort((a, b) => Number(a.selected) - Number(b.selected))
}

function sameLines(a, b) {
  return (
    a.length === b.length &&
    a.every(
      ({ id, d, from, selected }, i) =>
        id === b[i].id && d === b[i].d && from === b[i].from && selected === b[i].selected,
    )
  )
}

export function Wires({ canvas, dragging }) {
  const { f, wire, zoom, trial, fold, j, select } = useFlow()
  const host = useRef()
  const [paths, setPaths] = useState([])
  const uid = useId().replaceAll(':', '')
  useLayoutEffect(() => {
    const root = host.current.parentElement
    const ports = portsForLines(root, wire)
    if (!ports.length) {
      setPaths((previous) => (previous.length ? [] : previous))
      return
    }
    function measure() {
      const next = measureLines(root, ports, f, wire, trial, j)
      setPaths((previous) => (sameLines(previous, next) ? previous : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const el of root.querySelectorAll('[data-target],.routeBox81,.groupHead79')) observer.observe(el)
    const c = canvas.current
    if (wire?.x != null) c?.addEventListener('scroll', measure)
    return () => {
      observer.disconnect()
      c?.removeEventListener('scroll', measure)
    }
  }, [f, wire, zoom, trial, fold, j, dragging])
  useEffect(() => {
    if (wire?.y == null) return
    let frame
    const tick = () => {
      const box = canvas.current,
        b = box?.getBoundingClientRect()
      if (!b) return
      const delta = wire.y < b.top + 45 ? -9 : wire.y > b.bottom - 45 ? 9 : 0
      if (delta) {
        box.scrollBy(0, delta)
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [wire])
  return (
    <svg ref={host} className="wires81" aria-hidden="true">
      <defs>
        {['base', 'chosen', 'passed'].map((t) => (
          <marker
            key={t}
            id={uid + t}
            markerWidth="6"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path
              d="M0,0 L6,3.5 L0,7Z"
              fill={t === 'base' ? '#97a8c4' : t === 'passed' ? '#087c6a' : '#765ada'}
            />
          </marker>
        ))}
      </defs>
      {paths.map(({ id, from, d, selected }) => (
        <g
          key={id}
          className={cx(selected && 'chosen81', trial && 'traced81', id === 'draft' && 'drawing81')}
        >
          <path
            d={d}
            markerEnd={'url(#' + uid + (selected ? (trial ? 'passed' : 'chosen') : 'base') + ')'}
          />
          {!wire && (
            <path d={d} className="hit81" onClick={() => select(from, trial ? 'main' : 'route')} />
          )}
        </g>
      ))}
    </svg>
  )
}

export function Split({ job, insertion }) {
  const { select, trial, publishedView } = useFlow()
  return (
    <div className="condition81">
      <button
        className="forkLabel80"
        onClick={() => select(job.id, publishedView ? 'path' : trial ? 'main' : 'route')}
      >
        <Pic icon={GitBranch} size={14} />
        {job.exits.some((e) => e.text.startsWith('가동 상태 = '))
          ? '가동 상태에 따라'
          : job.route.judge
            ? '담당자 판정'
            : '결과에 따라'}
      </button>
      {insertion}
    </div>
  )
}

export function Alternatives({ layout, renderJob }) {
  const { source, lanes, join } = layout
  const { select, addJob, trial, f, publishedView } = useFlow()
  const decision = trial?.jobs[source.id]?.key
  const lane =
    publishedView && decision ? lanes.findIndex((l) => l.edges.some((edge) => edge.id === decision)) : -1
  const center = ((lane + 0.5) / lanes.length) * 100
  return (
    <div className="forkGrid81" style={{ '--paths': lanes.length }} data-join={join.id}>
      {lanes.map(({ edges, jobs }) => {
        const first = jobs[0],
          last = jobs.at(-1)
        const marked = decision && edges.some((e) => e.id === decision)
        const arrived = trial?.jobs[last.id]?.to === join.id
        const refs = source.step.outgoing.filter((d) => d.to === first.id)
        return (
          <div
            key={first.id}
            className={cx(
              'branchCol81',
              marked && 'marked81',
              arrived && 'arrived81',
              decision && !marked && 'skipped81',
            )}
          >
            <div className="branchTop81">
              {edges.map((edge) => (
                <div
                  key={edge.id}
                  className={cx('branchRule81', edge.kind + 'Path', edge.id === decision && 'pass81')}
                >
                  <button
                    className="branchName81"
                    title={edge.text + ' → ' + jobTitle(first)}
                    onClick={() =>
                      select(
                        source.id,
                        publishedView ? 'path' : trial ? 'main' : 'route',
                        publishedView ? edge : undefined,
                      )
                    }
                  >
                    {edge.id === decision && <Pic icon={Check} size={13} />}
                    {edge.text}
                  </button>
                  <Port job={source} exit={edge} />
                </div>
              ))}
              {!!refs.length && (publishedView || trial?.scenarioCheck) ? (
                <DataTransfer
                  styleName="valueBadge81"
                  from={source.id}
                  to={first.id}
                  amount={refs.length}
                  field={refs[0].field}
                  onFallback={() => select(makeLink(refs[0]))}
                />
              ) : (
                !!refs.length && (
                  <button className="valueBadge81" onClick={() => select(makeLink(refs[0]))}>
                    <Pic icon={Link2} size={12} />
                    {refs[0].field}
                    {refs.length > 1 ? ' 외 ' + (refs.length - 1) : ''}
                  </button>
                )
              )}
            </div>
            <div className="branchBody81">
              {jobs.map((job, i) => (
                <div key={job.id} className="branchStep81">
                  {renderJob(job)}
                  <div className="branchTail81">
                    <button
                      className="nextBadge81"
                      onClick={() => select(job.id, publishedView ? 'path' : trial ? 'main' : 'route')}
                      title={'다음 작업 · ' + f.byJob[job.exits[0].to]?.no}
                    >
                      {job.type === 'manual' || !job.apis.length
                        ? '확인 후'
                        : job.exits.some((e) => e.kind === 'empty' && !e.to)
                          ? '조회 성공'
                          : '완료 후'}
                    </button>
                    <Port job={job} exit={job.exits[0]} />
                    {!trial && (
                      <Btn
                        icon={Plus}
                        size={13}
                        label={f.byJob[job.id].no + ' 바로 다음에 작업 추가'}
                        onClick={() => addJob(job.step.node.parent, job.id)}
                      />
                    )}
                  </div>
                  {job.exits.slice(1).some((e) => !e.to) && (
                    <button
                      className="exceptBadge81"
                      onClick={() => select(job.id, publishedView ? 'path' : trial ? 'main' : 'route')}
                    >
                      {job.exits
                        .slice(1)
                        .filter((e) => !e.to)
                        .map((e) => (e.kind === 'empty' ? '0건' : '실패'))
                        .join('·')}{' '}
                      시 종료
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}
      {lane >= 0 && center !== 50 && (
        <span
          className="rail93"
          aria-hidden
          style={{ left: Math.min(50, center) + '%', width: Math.abs(center - 50) + '%' }}
        />
      )}
    </div>
  )
}
