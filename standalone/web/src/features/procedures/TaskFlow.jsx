import React, { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Maximize, Minimize, PanelLeft, X } from 'lucide-react'
import { currentJob, kind, statusName } from '../../domain/graph/model.js'
import { Icon, JobIcon, Modal, Select } from '../../shared/WorkspaceUI.jsx'
import { routeLinks, taskSummary } from '../../domain/graph/taskLinks.js'

function Port({ point }) {
  return point.receives ? (
    <path data-receiver={point.id} d={`M ${point.x + 6} ${point.y - 4} l -5 4 5 4`} />
  ) : (
    <circle data-source={point.id} cx={point.x} cy={point.y} r="3.1" fill="white" />
  )
}

// Use the real card rectangles. Long instructions, font loading and opening a
// navigation panel can all change row heights without changing the job list.
function Wires({ links }) {
  const layer = useRef()
  const [drawing, setDrawing] = useState({ order: '', routes: [] })
  useLayoutEffect(() => {
    const root = layer.current.parentElement
    const rows = [...root.querySelectorAll('[data-flow-job]')]
    if (!rows.length) return
    const calls = [...root.querySelectorAll('[data-flow-call]')]
    function draw() {
      const bounds = root.getBoundingClientRect()
      const actor = rows[0].querySelector('.stepActor')
      const mark = (
        actor.offsetWidth ? actor : rows[0].querySelector('.stepNumber')
      ).getBoundingClientRect()
      const track = mark.left + mark.width / 2 - bounds.left
      const points = new Map()
      let order = ''
      let previous
      for (const row of rows) {
        const rect = row.getBoundingClientRect()
        const top = rect.top - bounds.top
        if (previous != null) order += `M ${track} ${previous + 3} V ${top - 6} m -4 -4 4 4 4 -4 `
        previous = rect.bottom - bounds.top
        points.set(row.dataset.flowJob, {
          x: rect.right - bounds.left,
          y: top + rect.height / 2,
          height: rect.height,
        })
      }
      for (const call of calls) {
        const rect = call.getBoundingClientRect()
        points.set(call.dataset.flowCall, {
          x: rect.right - bounds.left + 1,
          y: rect.top - bounds.top + rect.height / 2,
          height: rect.height,
        })
      }
      setDrawing({ order, routes: routeLinks(links.bundles, points, bounds.width) })
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(root)
    for (const row of [...rows, ...calls]) observer.observe(row)
    return () => observer.disconnect()
  }, [links])
  return (
    <svg
      ref={layer}
      className="taskWires"
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path className="orderWire" d={drawing.order} />
      {drawing.routes.map(({ key, color, x, d, ports }) => (
        <g key={key} data-wire={color} stroke="var(--wire)">
          <path d={d} />
          {ports.map((point, i) => (
            <g key={point.id}>
              {i > 0 && i < ports.length - 1 && (
                <>
                  <path d={`M ${x} ${point.y} H ${point.x}`} />
                  <circle cx={x} cy={point.y} r="2.4" fill="var(--wire)" />
                </>
              )}
              <Port point={point} />
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}

function FieldChip({ peer, field, choose }) {
  const [open, setOpen] = useState(false)
  const fields = [...peer.fields.values()]
  const description = peer.edges
    .map(
      ({ from, to, origin, dest }) =>
        `${from.no} ${from.op.name}의 ${origin.label || origin.path} → ${to.no} ${to.op.name}의 ${dest.label || dest.name}`,
    )
    .join(', ')
  return (
    <>
      <button
        className="stepField"
        data-wire={peer.color}
        title={description}
        aria-description={description + (field ? ' · 전체 연결 보기' : ' · 필드 선택')}
        aria-pressed={!!field}
        aria-haspopup={fields.length > 1 ? 'dialog' : undefined}
        onClick={() => (fields.length > 1 ? setOpen(true) : choose(field ? null : fields[0].key))}
      >
        <span>
          <b>{peer.label}</b>
          {field && field.path !== field.name && <code>{field.path}</code>}
        </span>
      </button>
      {open && (
        <Modal title="연결 필드 선택" close={() => setOpen(false)}>
          <div className="fieldChoices">
            {fields.map(({ key, source, name, path }) => (
              <button
                className="jump"
                key={key}
                onClick={() => {
                  setOpen(false)
                  choose(key)
                }}
              >
                <span>
                  <b>{name}</b>
                  <small>
                    {source.no} {source.op.name} · {path}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}

function FlowStep({
  item,
  selected,
  expanded,
  links,
  pick,
  selectCall,
  chooseField,
  detail,
  status,
  current,
}) {
  const related = !selected && links.peers.has(item.id)
  const summary = expanded ? item.name : taskSummary(item)
  const calls = item.uses || (item.op ? [item] : [])
  const showCalls = expanded && calls.length > 0
  const peer = !expanded && links.endpoints.get(item.id)
  const count = 'API ' + calls.length + '개'
  return (
    <div
      data-flow-job={item.id}
      data-live={current ? 'current' : status}
      className={'taskStep' + (selected ? ' chosen' : related ? ' related' : '')}
    >
      <div className="stepLine">
        <button
          className="chooseStep"
          aria-pressed={selected}
          title={item.no + ' ' + item.name}
          aria-description={kind(item)}
          onClick={() => pick(selected ? null : item)}
        >
          <span className={'stepActor' + (item.api ? ' api' : '')}>
            <JobIcon job={item} size={18} />
          </span>
          <span className="stepNumber">{item.no}</span>
          <span className="stepText">
            {(current || (status && !['pending', 'blocked'].includes(status))) && (
              <strong className="stepStatus">
                {current && status === 'pending' ? '현재' : statusName(status)}
              </strong>
            )}
            {item.name}
            {summary !== item.name && <span className="stepSummary">{summary}</span>}
          </span>
        </button>
        {showCalls && !related && (
          <button
            className="stepAll"
            aria-label={item.no + ' ' + item.name + ' 전체 ' + count + ' 보기'}
            disabled={selected && !links.active}
            onClick={(e) => {
              e.currentTarget
                .closest('.stepLine')
                .querySelector('.chooseStep')
                .focus({ preventScroll: true })
              pick(item)
            }}
          >
            {selected && links.active ? '전체 API' : count}
          </button>
        )}
        {selected && (
          <button className="stepDetail" aria-label="작업 상세" onClick={detail}>
            <span>상세</span>
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {showCalls && (selected || related) && (
        <div className="stepUses">
          {calls.map((call) => {
            const end = links.endpoints.get(call.id)
            if (!selected && !end) return null
            const order = call.order || 1
            const active = links.active === call
            const name = call.op?.name || '접근 제한'
            return (
              <div key={call.id} className="stepUseLine" data-flow-call={call.id}>
                <button
                  className="stepUse"
                  disabled={!call.op}
                  aria-description={item.no + ' ' + item.name + ' · API ' + order}
                  aria-pressed={active}
                  data-quiet={selected && links.active && !active && !end ? true : undefined}
                  data-related={!!end || undefined}
                  onClick={() => selectCall(call)}
                >
                  <span className="useNumber">{order}</span>
                  <span className="useName">{name}</span>
                  {selected && call.op && (
                    <span className="useCounts">
                      입력 {call.api.inputs.length} · 사용처{' '}
                      {new Set(call.targets.map((e) => e.to.id)).size}
                    </span>
                  )}
                </button>
                {end && <FieldChip peer={end} field={links.field} choose={chooseField} />}
              </div>
            )
          })}
        </div>
      )}
      {!expanded && selected && calls.length > 1 && (
        <Select
          label="연결을 볼 API"
          value={links.active?.id || ''}
          options={[
            ['', '전체 API · ' + calls.length + '개'],
            ...calls.filter((c) => c.op).map((c) => [c.id, c.order + '. ' + c.op.name]),
          ]}
          change={(id) => selectCall(calls.find((c) => c.id === id))}
        />
      )}
      {peer && <FieldChip peer={peer} field={links.field} choose={chooseField} />}
    </div>
  )
}

function usePan(viewport) {
  const mouse = useRef(null)
  const finish = () => {
    viewport.current?.classList.remove('panning')
    mouse.current = null
  }
  return {
    onPointerDown(e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('dialog,select')) return
      mouse.current = { y: e.clientY, top: viewport.current.scrollTop }
    },
    onPointerMove(e) {
      const start = mouse.current
      if (!start || e.pointerType !== 'mouse') return
      if (!(e.buttons & 1)) return finish()
      const dy = start.y - e.clientY
      const pane = viewport.current
      if (!pane.hasPointerCapture(e.pointerId)) {
        if (Math.abs(dy) < 5) return
        // Retarget the release to the scroll area so dragging from a button
        // cannot click it. Native wheel, touch and keyboard scrolling stay intact.
        pane.setPointerCapture(e.pointerId)
        pane.classList.add('panning')
      }
      pane.scrollTop = start.top + dy
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
  }
}

export default function TaskFlow({
  proc,
  job,
  links,
  pick,
  filter,
  changeFilter,
  expanded,
  toggleCalls,
  stageChanged,
  expand,
  wide,
  openTree,
  detail,
  activeRun,
  showPaths,
}) {
  const current = currentJob(proc, activeRun)
  const viewport = useRef()
  const canvas = useRef()
  const selectionTop = useRef()
  const [outside, setOutside] = useState('')
  const pan = usePan(viewport)
  function move(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.closest('dialog,input,select'))
      return
    const pane = viewport.current
    const page = pane.clientHeight * 0.8
    const steps = {
      ArrowDown: 58,
      ArrowUp: -58,
      PageDown: page,
      PageUp: -page,
      Home: -pane.scrollHeight,
      End: pane.scrollHeight,
    }
    if (!Object.hasOwn(steps, e.key)) return
    e.preventDefault()
    pane.scrollTop += steps[e.key]
    if (pane === e.target || !pane.contains(e.target)) return
    const bounds = pane.getBoundingClientRect()
    const visible = (el) => {
      const box = el.getBoundingClientRect()
      return box.top >= bounds.top && box.bottom <= bounds.bottom
    }
    if (!visible(e.target)) {
      const cards = [...pane.querySelectorAll('.chooseStep')]
      const next = steps[e.key] > 0 ? cards.find(visible) : cards.findLast(visible)
      ;(next || pane).focus({ preventScroll: true })
    }
  }
  function follow() {
    const pane = viewport.current
    const bounds = pane.getBoundingClientRect()
    const selected = pane.querySelector('.taskStep.chosen')
    selectionTop.current = selected?.offsetTop
    const focus = selected?.querySelector('.stepUse[aria-pressed=true]') || selected
    const box = focus?.getBoundingClientRect()
    setOutside(!box ? '' : box.bottom <= bounds.top ? 'above' : box.top >= bounds.bottom ? 'below' : '')
    const stages = [...pane.querySelectorAll('[data-flow-stage]')]
    const cut = bounds.top + Math.min(150, pane.clientHeight * 0.28)
    const bottom = pane.scrollTop > 0 && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 1
    const current = bottom
      ? stages.at(-1)
      : stages.findLast((stage) => stage.getBoundingClientRect().top <= cut) || stages[0]
    stageChanged(current?.dataset.flowStage)
  }
  function reveal(focus) {
    const pane = viewport.current
    const selected = pane.querySelector('.taskStep.chosen')
    if (!selected) return
    const active = selected.querySelector('.stepUse[aria-pressed=true]')
    if (focus) (active || selected.querySelector('.chooseStep')).focus({ preventScroll: true })
    const offset = pane.getBoundingClientRect().top - pane.scrollTop
    const h = pane.clientHeight
    const card = selected.getBoundingClientRect()
    const box =
      card.height > h - 24
        ? (active || selected.querySelector('.chooseStep')).getBoundingClientRect()
        : card
    const related = [...pane.querySelectorAll('.taskStep.related')].map((row) =>
      row.getBoundingClientRect(),
    )
    const start = Math.min(box.top, ...related.map((r) => r.top))
    const end = Math.max(box.bottom, ...related.map((r) => r.bottom))
    let top
    if (expanded) {
      top = (box.top + box.bottom - h) / 2
      if (end - start <= h - 16) top = (start + end - h) / 2
      else if (end - start <= h + 35) top = start - 9
    } else {
      const nearby = related.find((r) => r.top < box.top && box.bottom - r.top < h - 32)
      top = box.top - h * 0.24
      if (end - start < h - 24) top = start - Math.min(62, (h - end + start) / 2)
      else if (nearby) top = nearby.top - 16
    }
    if (job.stageNo === 1 && (end - offset <= h - 3 || box.bottom - offset < h / 2)) top = offset
    pane.scrollTop = Math.max(box.bottom - h + 10, Math.min(top, box.top - 7)) - offset
  }
  useLayoutEffect(() => {
    selectionTop.current = null
    if (job) reveal(false)
  }, [job?.id, links.active?.id, expanded])
  // Filtering can fold several upstream API rows, especially on a phone.
  // Keep the selected task at the same height without undoing a user's pan.
  useLayoutEffect(() => {
    const pane = viewport.current
    const selected = pane.querySelector('.taskStep.chosen')
    if (selected && selectionTop.current != null) {
      pane.scrollTop += selected.offsetTop - selectionTop.current
    }
  }, [filter.field])
  useLayoutEffect(() => {
    follow()
    const observer = new ResizeObserver(follow)
    observer.observe(viewport.current)
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [links, wide])
  return (
    <section
      className={wide ? 'procedureFlow wideFlow' : 'procedureFlow'}
      aria-label="작업 흐름"
      onKeyDown={move}
    >
      <div className="row flowToolbar">
        {openTree && (
          <button className="openStructure" onClick={openTree}>
            <PanelLeft size={15} />
            절차 구성
          </button>
        )}
        {showPaths ? (
          <button type="button" className="showPaths" onClick={showPaths}>
            실행 경로
          </button>
        ) : (
          <h2>작업 흐름</h2>
        )}
        <span className="grow" />
        {proc.calls.length > 0 && (
          <button
            className="toggleCalls"
            role="switch"
            aria-label="API 펼치기"
            aria-checked={expanded}
            onClick={toggleCalls}
          >
            <span aria-hidden="true" />
            <span>API 펼치기</span>
          </button>
        )}
        {outside && job && (
          <button
            className="returnStep"
            onClick={() => reveal(true)}
            title={job.no + ' ' + job.name + '로 이동'}
          >
            {outside === 'above' ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
            {job.no} <span className="ell">{job.name}</span>
          </button>
        )}
        {job && (
          <button className="clearStep" aria-label="선택 해제" onClick={() => pick(null)}>
            <span>선택 해제</span>
            <X size={14} />
          </button>
        )}
        <Icon
          label={wide ? '기본 화면으로 돌아가기' : '작업 흐름 넓게 보기'}
          aria-pressed={wide}
          onClick={expand}
        >
          {wide ? <Minimize size={16} /> : <Maximize size={16} />}
        </Icon>
      </div>
      <div
        className="flowViewport"
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label="절차에 등록된 작업 순서"
        onScroll={follow}
        {...pan}
      >
        <div
          ref={canvas}
          className={'taskCanvas' + (job ? ' inspecting' : '')}
          data-expanded={expanded || undefined}
        >
          {proc.stages.map((stage) => (
            <section key={stage.id} data-flow-stage={stage.id}>
              <h3>
                <span>{String(stage.number).padStart(2, '0')}</span>
                {stage.name}
              </h3>
              {stage.jobs.map((item) => (
                <FlowStep
                  key={item.id}
                  item={item}
                  status={activeRun?.job_states?.[item.id]}
                  current={current === item}
                  selected={item === job}
                  expanded={expanded}
                  links={links}
                  pick={pick}
                  selectCall={(call) =>
                    changeFilter({ call: call === links.active ? undefined : call?.id }, item)
                  }
                  chooseField={(field) => changeFilter({ ...filter, field })}
                  detail={detail}
                />
              ))}
            </section>
          ))}
          <Wires links={links} />
        </div>
      </div>
      <span className="visuallyHidden" role="status">
        {job
          ? job.no +
            ' ' +
            job.name +
            (links.active ? ' · ' + links.active.op.name : '') +
            ' · ' +
            (links.field?.name || '데이터 연결') +
            ' · 연결 ' +
            [...links.endpoints.values()].reduce((sum, end) => sum + end.edges.length, 0) +
            '개'
          : '전체 작업 순서'}
      </span>
    </section>
  )
}
