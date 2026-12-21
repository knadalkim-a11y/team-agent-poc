import React, { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Maximize, Minimize, PanelLeft, X } from 'lucide-react'
import { kind } from './model.js'
import { Icon, JobIcon, Modal, Select } from './shared.jsx'
import { routeLinks, taskSummary } from './taskLinks.js'

function Port({ point, receives }) {
  return receives ? (
    <path d={`M ${point.x + 6} ${point.y - 4} l -5 4 5 4`} />
  ) : (
    <circle cx={point.x} cy={point.y} r="3.1" fill="white" />
  )
}

// Use the real card rectangles. Long instructions, font loading and opening a
// navigation panel can all change row heights without changing the job list.
function Wires({ job, links }) {
  const layer = useRef()
  const [drawing, setDrawing] = useState({ order: '', routes: [] })
  useLayoutEffect(() => {
    const root = layer.current.parentElement
    const rows = [...root.querySelectorAll('[data-flow-job]')]
    if (!rows.length) return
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
      setDrawing({ order, routes: routeLinks(links.bundles, points, points.get(job?.id), bounds.width) })
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(root)
    for (const row of rows) observer.observe(row)
    return () => observer.disconnect()
  }, [links, job])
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
      {drawing.routes.map(({ key, color, x, start, incoming, trunk, branches }) => (
        <g key={key} data-wire={color} stroke="var(--wire)">
          <path d={trunk} />
          <Port point={start} receives={incoming} />
          {branches.map((end, i) => (
            <g key={i}>
              {i < branches.length - 1 && <circle cx={x} cy={end.y} r="2.2" fill="var(--wire)" />}
              <path d={end.d} />
              <Port point={end} receives={!incoming} />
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
        `${from.no} ${from.name}의 ${origin.label || origin.path} → ${to.no} ${to.name}의 ${dest.label || dest.name}`,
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
  stageChanged,
  expand,
  wide,
  openTree,
  detail,
}) {
  const viewport = useRef()
  const canvas = useRef()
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
    const box = selected?.getBoundingClientRect()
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
    if (focus) selected.querySelector('.chooseStep').focus({ preventScroll: true })
    const offset = pane.getBoundingClientRect().top - pane.scrollTop
    const box = selected.getBoundingClientRect()
    const h = pane.clientHeight
    const related = [...pane.querySelectorAll('.taskStep.related')].map((row) =>
      row.getBoundingClientRect(),
    )
    const start = Math.min(box.top, ...related.map((r) => r.top))
    const end = Math.max(box.bottom, ...related.map((r) => r.bottom))
    const nearby = related.filter((r) => r.top < box.top && box.bottom - r.top < h - 32)
    let top = box.top - h * 0.24
    if (end - start < h - 24) top = start - Math.min(62, (h - end + start) / 2)
    else if (nearby.length) top = nearby[0].top - 16
    if (job.stageNo === 1 && (end - offset <= h - 3 || box.bottom - offset < h / 2)) top = offset
    pane.scrollTop = Math.max(box.bottom - h + 10, Math.min(top, box.top - 7)) - offset
  }
  useLayoutEffect(() => {
    if (job) reveal(false)
  }, [job?.id])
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
        <h2>작업 흐름</h2>
        <span className="grow" />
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
        <div ref={canvas} className={'taskCanvas' + (job ? ' inspecting' : '')}>
          {proc.stages.map((stage) => (
            <section key={stage.id} data-flow-stage={stage.id}>
              <h3>
                <span>{String(stage.number).padStart(2, '0')}</span>
                {stage.name}
              </h3>
              {stage.jobs.map((item) => {
                const selected = job === item
                const peer = links.peers.get(item.id)
                const summary = taskSummary(item)
                return (
                  <div
                    key={item.id}
                    data-flow-job={item.id}
                    className={'taskStep' + (selected ? ' chosen' : peer ? ' related' : '')}
                  >
                    <div className="stepLine">
                      <button
                        className="chooseStep"
                        aria-pressed={selected}
                        title={item.no + ' ' + item.name}
                        aria-description={kind(item) + (summary === item.name ? '' : ' · ' + item.name)}
                        onClick={() => pick(selected ? null : item)}
                      >
                        <span className={'stepActor' + (item.api ? ' api' : '')}>
                          <JobIcon job={item} size={18} />
                        </span>
                        <span className="stepNumber">{item.no}</span>
                        <span className="stepText">{summary}</span>
                      </button>
                      {selected && (
                        <button
                          className="stepDetail"
                          aria-label="작업 상세"
                          aria-haspopup="dialog"
                          onClick={detail}
                        >
                          <span>상세</span>
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                    {selected && item.uses?.length > 1 && (
                      <Select
                        label="연결을 볼 API"
                        value={filter.call || ''}
                        options={[
                          ['', '전체 API · ' + item.uses.length + '개'],
                          ...item.uses.filter((c) => c.op).map((c) => [c.id, c.order + '. ' + c.op.name]),
                        ]}
                        change={(call) => changeFilter({ call })}
                      />
                    )}
                    {peer && (
                      <FieldChip
                        peer={peer}
                        field={links.field}
                        choose={(field) => changeFilter({ ...filter, field })}
                      />
                    )}
                  </div>
                )
              })}
            </section>
          ))}
          <Wires job={job} links={links} />
        </div>
      </div>
      <span className="visuallyHidden" role="status">
        {job
          ? job.no +
            ' ' +
            job.name +
            ' · ' +
            (links.field?.name || '데이터 연결') +
            ' · 작업 ' +
            links.peers.size +
            '개'
          : '전체 작업 순서'}
      </span>
    </section>
  )
}
