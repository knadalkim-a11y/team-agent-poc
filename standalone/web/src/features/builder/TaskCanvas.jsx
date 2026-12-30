import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import {
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Braces,
  UserRound,
  Columns3,
  GripVertical,
  Link2,
  FolderPlus,
  PanelLeft,
  PanelLeftClose,
  PanelRight,
  Plus,
  ClipboardList,
  Maximize2,
  Minimize2,
  Rows3,
  LayoutList,
  Repeat2,
  Search,
  ShieldCheck,
  Filter,
  ChevronsDownUp,
  SlidersHorizontal,
  Ellipsis,
  Play,
  GitBranch,
} from 'lucide-react'
import { cls, num, IconBtn, Btn, JobIcon, Flag, SearchBox } from '../../shared/Controls.jsx'
import { makeKey, linksOf, outputFields, valueText, filterOps } from '../../domain/connections/plan.js'
import { quantity } from '../../domain/connections/inputs.js'
import { coverage, keyOf } from '../../domain/graph/connectionPlan.js'

const dragType = 'application/x-ees-flow'
function grab(e, data) {
  e.dataTransfer.setData(dragType, JSON.stringify(data))
  e.dataTransfer.effectAllowed = 'move'
}
function dropProps(kind, id, sid, relocate) {
  return {
    onDragOver(e) {
      if (!e.dataTransfer.types.includes(dragType)) return
      e.preventDefault()
      e.stopPropagation()
      e.currentTarget.classList.add('drop-ready')
    },
    onDragLeave(e) {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('drop-ready')
    },
    onDrop(e) {
      e.currentTarget.classList.remove('drop-ready')
      const raw = e.dataTransfer.getData(dragType)
      if (!raw) return
      e.stopPropagation()
      e.preventDefault()
      let data
      try {
        data = JSON.parse(raw)
      } catch {
        return
      }
      if (!data || !['stage', 'task'].includes(data.kind) || typeof data.id !== 'string') return
      if (data.kind === 'stage') relocate('stage', data.id, kind === 'tail' ? null : sid || id)
      else relocate('task', data.id, kind === 'task' ? id : null, sid || id)
    },
  }
}
function Collapse({ isOpen, label, onClick }) {
  return (
    <IconBtn
      label={label + (isOpen ? ' 접기' : ' 펼치기')}
      aria-expanded={isOpen}
      icon={isOpen ? ChevronDown : ChevronRight}
      small
      onClick={onClick}
    />
  )
}

function Edges({ root, fold, node, model, dataLines, connect }) {
  const [coords, setCoords] = useState([])
  useEffect(() => {
    const el = root.current
    if (!el) return
    const resize = () => {
      const base = el.getBoundingClientRect(),
        boxes = Object.create(null)
      for (const e of el.querySelectorAll('[data-node]')) {
        const b = e.getBoundingClientRect()
        boxes[e.dataset.node] = { x: b.x - base.x, y: b.y - base.y, w: b.width, h: b.height }
      }
      const paths = [],
        all = model.steps.map((s) => s.node.id).filter((id) => boxes[id])
      for (let i = 1; i < all.length; i++) {
        const a = boxes[all[i - 1]],
          b = boxes[all[i]]
        const x = a.x + 35,
          y = a.y + a.h,
          z = b.y - 3
        paths.push({ d: 'M' + x + ' ' + y + ' V' + z })
      }
      const refs = new Map()
      if (node && dataLines) {
        for (const c of model.calls.values())
          for (const [input, { result: r }] of Object.entries(c.l.inputs)) {
            const to = c.step.node.id
            if (!r || r.job_id === to || ![to, r.job_id].includes(node.id)) continue
            const src = model.calls.get(keyOf(r)),
              a = boxes[r.job_id],
              b = boxes[to]
            if (!a || !b) continue
            const label = src && outputFields(src.l, src.op).find((f) => f.path === r.field)?.label
            if (!label) continue
            const key = r.job_id + '>' + to,
              edge = refs.get(key)
            const item = {
              label,
              input,
              cid: c.l.id,
              from: src.index + 1,
              dest: c.index + 1,
              param: c.op?.inputs.find((p) => p.name === input)?.label,
              mode: r.mode,
              unique: c.l.per === 'unique' && r.mode === 'each',
              count:
                r.mode === 'each' && c.l.per === 'unique'
                  ? c.result?.requests.length
                  : src?.result?.count,
            }
            if (edge) {
              edge.items.push(item)
              continue
            }
            refs.set(key, { a, b, to, items: [item], fromId: r.job_id })
          }
      }
      let lane = 0
      for (const { a, b, items, to, fromId } of refs.values()) {
        const x = a.x + a.w - (a.w < 450 ? 93 : 112),
          y = a.y + a.h,
          z = b.y - 3,
          adjacent = z - y < 142
        const bend = Math.min(20, (z - y - 4) / 2),
          dx = 28
        const outer = Math.min(base.width - 5, a.x + a.w + 13 + lane * 6)
        const d = adjacent
          ? 'M' +
            x +
            ' ' +
            y +
            ' v' +
            Math.max(0, (z - y) / 2 - bend) +
            ' q0 ' +
            bend +
            ' ' +
            dx / 2 +
            ' ' +
            bend +
            ' t' +
            dx / 2 +
            ' ' +
            bend +
            ' V' +
            z
          : 'M' +
            (a.x + a.w) +
            ' ' +
            (y - 29) +
            ' H' +
            (outer - 9) +
            ' q9 0 9 9 V' +
            (b.y + 22) +
            ' q0 9 -9 9 H' +
            (b.x + b.w + 3)
        // A long edge is labelled by the endpoint farthest from the selection.
        // Fan-in/out then has one label per card, even for a dozen dependencies.
        const prev = boxes[all[all.indexOf(to) - 1]]
        const farEnd = fromId === node.id && prev
        const anchor = farEnd ? prev.y + prev.h : y
        const mid = adjacent ? (z - y > 60 ? y + 19 : y + (z - y) / 2) : anchor + 19
        const cx = adjacent ? x + dx / 2 : a.x + a.w - 84
        paths.push({
          d,
          data: true,
          x: adjacent ? x : a.x + a.w,
          y: adjacent ? y : y - 29,
          mid,
          cx,
          items,
          to,
          lead: adjacent ? '' : 'M' + cx + ' ' + mid + ' H' + outer,
        })
        lane++
      }
      setCoords(paths)
    }
    const obs = new ResizeObserver(resize)
    obs.observe(el)
    for (const n of el.querySelectorAll('[data-node],.stage-row')) obs.observe(n)
    resize()
    return () => obs.disconnect()
  }, [model, node?.id, dataLines, fold, connect])
  return (
    <>
      <svg className="wire-layer" width="100%" height="100%" aria-hidden="true">
        <defs>
          {['sequence', 'data'].map((id, i) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path
                d="M2 1 L8 5 L2 9"
                stroke={i ? 'var(--blue)' : '#98aac3'}
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </marker>
          ))}
        </defs>
        {coords.map((v, i) => (
          <g key={i}>
            <path
              d={v.d}
              fill="none"
              stroke={v.data ? 'var(--blue)' : '#aabbcf'}
              strokeWidth={v.data ? 2 : 1.45}
              markerEnd={v.data ? 'url(#data)' : 'url(#sequence)'}
            />
            {v.lead && <path d={v.lead} fill="none" stroke="var(--blue)" strokeWidth="1.6" />}
            {v.data && (
              <circle cx={v.x} cy={v.y} r={4} fill="white" stroke="var(--blue)" strokeWidth="2" />
            )}
          </g>
        ))}
      </svg>
      {coords
        .filter((v) => v.data)
        .map((v, i) => {
          const first = v.items[0],
            style = { top: v.mid, left: v.cx }
          if (v.items.length > 1)
            return (
              <button
                className="edge-tag"
                style={style}
                key={i}
                title="연결 목록에서 입력 선택"
                onClick={() => connect()}
              >
                <Link2 size={14} />
                필드 {v.items.length}개
              </button>
            )
          return (
            <button
              key={i}
              className="edge-tag"
              style={style}
              title="이 결과의 입력 연결 편집"
              onClick={() => connect(v.to, first.cid, first.input)}
            >
              <Link2 size={14} />
              <span>{first.label}</span>
              {first.count != null && (
                <small>
                  {first.mode === 'each'
                    ? '× ' + first.count
                    : first.mode === 'batch'
                      ? first.count + '건 묶음'
                      : first.count + '건'}
                </small>
              )}
            </button>
          )
        })}
    </>
  )
}

export function Outline({ flow, model, selected, select, relocate, addStage, addTask, paste, drawer }) {
  const [closed, collapse] = useState([]),
    [search, find] = useState(false),
    [query, setQuery] = useState('')
  const list = useRef()
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const needle = query.trim().toLowerCase()
  return (
    <aside className={cls('outline', drawer && 'open-sheet')} aria-label="절차 구성">
      <div className="strip">
        <h2>절차 구성</h2>
        <span className="fill" />
        <IconBtn
          icon={Search}
          label="작업 검색"
          onClick={() => {
            find(!search)
            setQuery('')
          }}
        />
        <IconBtn
          icon={ChevronsDownUp}
          label={closed.length ? '모든 단계 펼치기' : '모든 단계 접기'}
          onClick={() => collapse(closed.length ? [] : flow.stages.map((s) => s.node.id))}
        />
      </div>
      {search && (
        <div className="out-search">
          <SearchBox auto value={query} onChange={setQuery} label="단계 또는 작업 검색" />
        </div>
      )}
      <div className="tree scroll" ref={list}>
        <p className="tree-count">
          {flow.stages.length}단계 · 작업 {flow.jobs.length}개
        </p>
        {flow.stages.map(({ node: s, no, items }) => {
          const on = selected === s.id || s.children.includes(selected)
          const open = !!needle || !closed.includes(s.id)
          const rows = items.filter(
            ({ node }) => !needle || (s.name + ' ' + node.name).toLowerCase().includes(needle),
          )
          if (needle && !rows.length) return null
          return (
            <div className={cls('tree-stage', on && 'phase')} key={s.id}>
              <div className="tree-cap" {...dropProps('stage', s.id, s.id, relocate)}>
                <button
                  draggable
                  onDragStart={(e) => grab(e, { kind: 'stage', id: s.id })}
                  aria-current={selected === s.id ? 'step' : undefined}
                  onClick={() => select(s.id)}
                >
                  <i>{num(no)}</i>
                  <span>{s.name}</span>
                </button>
                <Collapse
                  label={no + '단계'}
                  isOpen={open}
                  onClick={() => collapse(open ? [...closed, s.id] : closed.filter((id) => id !== s.id))}
                />
              </div>
              {open && (
                <div className="tree-nodes">
                  {rows.map(({ node: n, no }) => (
                    <button
                      key={n.id}
                      title={no + ' ' + n.name}
                      data-task={n.id}
                      aria-current={selected === n.id ? 'step' : undefined}
                      className={cls('tree-node', selected === n.id && 'current')}
                      draggable
                      onDragStart={(e) => grab(e, { kind: 'task', id: n.id })}
                      {...dropProps('task', n.id, s.id, relocate)}
                      onClick={() => select(n.id)}
                    >
                      <small>{no}</small>
                      <span>{n.name}</span>
                      {coverage(n, model).gaps.length > 0 && (
                        <AlertCircle className="amber" aria-label="필요한 결과 미연결" size={14} />
                      )}
                    </button>
                  ))}
                  {!items.length && (
                    <Btn small className="flat tinted" icon={Plus} onClick={() => addTask(s.id)}>
                      첫 작업 추가
                    </Btn>
                  )}
                </div>
              )}
            </div>
          )
        })}
        <button className="tree-add" onClick={addStage}>
          <Plus size={15} />
          단계 추가
        </button>
      </div>
      <div className="out-bottom">
        <Btn className="flat" icon={ClipboardList} onClick={paste}>
          여러 작업 붙여넣기
        </Btn>
      </div>
    </aside>
  )
}

function Card({ step, model, selected, select, openPicker, addTask, relocate, testOne }) {
  const { node: t, stage: s, no } = step
  const active = t.id === selected
  const links = linksOf(t),
    manual = !links.length && !t.api_binding
  const confirm = t.human_confirmation === true || (!manual && t.human_confirmation !== false)
  const report = t.requested_outputs || []
  const { gaps, manual: byHand } = coverage(t, model)
  const open = () => select(t.id)
  return (
    <div className="nodebox" {...dropProps('task', t.id, s.id, relocate)}>
      <article
        data-node={t.id}
        className={cls('job', active && 'active')}
        aria-label={no + ' ' + t.name}
        onClick={(e) => {
          if (!e.target.closest('button,input,select,[draggable]')) open()
        }}
      >
        <div className="job-head">
          <span
            title="끌어서 작업 순서 변경"
            className="drag-handle"
            draggable
            onDragStart={(e) => grab(e, { kind: 'task', id: t.id })}
          >
            <GripVertical size={16} />
          </span>
          <JobIcon node={{ api_connections: links, confirm }} />
          <div className="job-title">
            <span className="job-no">{no}</span>
            <button className="select-job" aria-pressed={active} onClick={open}>
              {t.name}
            </button>
          </div>
          {confirm ? (
            <Flag tone="green" icon={ShieldCheck}>
              담당자 확인
            </Flag>
          ) : manual ? (
            <span className="direct">직접 수행</span>
          ) : null}
          {testOne && (
            <IconBtn
              className="cardTestInline"
              small
              icon={Play}
              label={no + ' 작업만 실행'}
              onClick={() => testOne(t.id)}
            />
          )}
          <IconBtn small icon={Ellipsis} label={no + ' 작업 설정'} onClick={open} />
        </div>
        {links.length > 0 && (
          <div className="call-list">
            {links.map((l, i) => {
              const call = model.calls.get(makeKey(t.id, l.id))
              const name = l.label || call.op?.name || 'API 연결 확인'
              const cols = outputFields(l, call.op)
              const result = call.result
              const edit = () => select(t.id, l.id)
              return (
                <div className="job-call" key={l.id}>
                  <button className="call-open" onClick={edit}>
                    <span className="call-symbol">{links.length > 1 ? i + 1 : <span />}</span>
                    <span className="call-name">{name}</span>
                    <span className="result-count">
                      {result ? (
                        <>
                          <span className="text-icon">
                            <Repeat2 size={14} />
                            {result.requests.length}회
                          </span>
                          <b>{result.count}건</b>
                        </>
                      ) : l.per ? (
                        <small>{l.per === 'unique' ? '같은 입력은 한 번' : '행마다 조회'}</small>
                      ) : null}
                    </span>
                  </button>
                  {(!report.length || links.length > 1) && (
                    <button className="output-strip" onClick={edit}>
                      <Columns3 size={14} />
                      <span>
                        {cols
                          .slice(0, 3)
                          .map((f) => f.label)
                          .join(' · ')}
                        {cols.length > 3 ? ' 외 ' + (cols.length - 3) + '개' : ''}
                      </span>
                      <SlidersHorizontal size={14} />
                    </button>
                  )}
                  {!!l.filters?.length && (
                    <button className="rule-line" onClick={edit}>
                      <Filter size={14} />
                      <span>
                        {l.filters
                          .map((r) => {
                            const field = cols.find((f) => f.path === r.field)
                            return [
                              field?.label,
                              r.op === 'eq' ? '=' : filterOps(field?.type)[r.op],
                              r.other
                                ? cols.find((f) => f.path === r.other)?.label
                                : 'value' in r
                                  ? valueText(r.value)
                                  : '',
                            ].join(' ')
                          })
                          .join(l.match === 'any' ? ' 또는 ' : ' · ')}
                      </span>
                      {result && (
                        <b>
                          {quantity(call.op, result.received)} 중 {quantity(call.op, result.count)}
                        </b>
                      )}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {report.length > 0 && (
          <button
            className={cls('goal-line', gaps.length > 0 && 'incomplete')}
            onClick={() => (gaps.length && manual ? openPicker(t.id) : open())}
          >
            {gaps.length ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>
              {gaps.length
                ? '결과 필요 · ' + gaps.join(' · ')
                : byHand.length
                  ? '직접 확인 · ' + byHand.join(' · ')
                  : report.join(' · ')}
            </span>
            <b>
              {gaps.length
                ? manual
                  ? 'API 찾기'
                  : '결과 확인'
                : byHand.length
                  ? '담당자 확인'
                  : '결과 ' + report.length + '개 연결'}
            </b>
          </button>
        )}
        {t.api_binding ? (
          <p className="job-note">단일 API · 상세 편집에서 설정</p>
        ) : (
          manual &&
          (t.instructions || t.completion?.rule ? (
            <p className="job-note">{t.instructions || t.completion.rule}</p>
          ) : (
            <div className="quick-add">
              <Btn small icon={Braces} className="flat tinted" onClick={() => openPicker(t.id)}>
                API 추가
              </Btn>
              <Btn small icon={UserRound} className="flat" onClick={open}>
                직접 수행 설정
              </Btn>
            </div>
          ))
        )}
        {confirm && !manual && t.completion?.rule && <p className="job-note">{t.completion.rule}</p>}
      </article>
      <button
        className="between"
        title="이 아래에 작업 추가"
        aria-label={no + ' 다음 작업 추가'}
        onClick={() => addTask(s.id, t.id)}
      >
        <Plus size={13} />
      </button>
    </div>
  )
}
export function Canvas(props) {
  const {
    model,
    flow,
    selected,
    select,
    addStage,
    addTask,
    relocate,
    left,
    right,
    toggleLeft,
    toggleRight,
    maximize,
    edges,
    phone,
  } = props
  const [fold, collapse] = useState([]),
    [dataLines, setLines] = useState(true),
    [compact, simplify] = useState(false)
  const root = useRef()
  const node = flow.jobs.find((x) => x.node.id === selected)?.node
  useLayoutEffect(() => {
    const element = Array.from(root.current.querySelectorAll('[data-node],[data-stage]')).find(
      (el) => (el.dataset.node || el.dataset.stage) === selected,
    )
    if (element) element.scrollIntoView({ block: 'nearest' })
    else if (node) collapse((f) => (f.includes(node.parent) ? f.filter((id) => id !== node.parent) : f))
  }, [selected])
  const gaps = flow.jobs.filter(({ node }) => coverage(node, model).gaps.length)
  const connect = (id, cid) => (id ? select(id, cid) : edges())
  return (
    <section className={cls('canvas-area', compact && 'compact-flow')}>
      <div className="strip canvas-bar">
        <IconBtn
          icon={left ? PanelLeftClose : PanelLeft}
          label={left ? '절차 구성 접기' : '절차 구성 펼치기'}
          onClick={toggleLeft}
        />
        <h2>작업 흐름</h2>
        {props.pathView && (
          <IconBtn small icon={GitBranch} label="실행 경로 보기" onClick={props.pathView} />
        )}
        <span className="fill" />
        <button className="layout-switch" aria-pressed={compact} onClick={() => simplify(!compact)}>
          {compact ? <LayoutList size={16} /> : <Rows3 size={16} />}
          <span>{compact ? '상세히' : '간단히'}</span>
        </button>
        <button
          className={cls('show-links', dataLines && 'on')}
          aria-pressed={dataLines}
          onClick={() => setLines(!dataLines)}
        >
          <Link2 size={16} />
          결과 연결
          <span className="mini-toggle">
            <i />
          </span>
        </button>
        {!phone && (
          <IconBtn
            icon={left || right ? Maximize2 : Minimize2}
            label={left || right ? '흐름 넓게 보기' : '패널 복원'}
            onClick={maximize}
          />
        )}
        {!right && <IconBtn icon={PanelRight} label="작업 설정 열기" onClick={toggleRight} />}
      </div>
      <div className="canvas-scroll scroll" tabIndex={0} aria-label="단계별 작업 흐름" role="region">
        <div className="flow-list" ref={root}>
          {flow.stages.map(({ node: s, no, items }) => {
            const open = !fold.includes(s.id)
            return (
              <section key={s.id} className={cls('stage', !open && 'folded')}>
                <div
                  data-stage={s.id}
                  className={cls('stage-row', selected === s.id && 'on')}
                  {...dropProps('stage', s.id, s.id, relocate)}
                >
                  <div
                    className="stage-meta"
                    draggable
                    onDragStart={(e) => grab(e, { kind: 'stage', id: s.id })}
                  >
                    <button
                      className="stage-num"
                      aria-label={num(no) + ' 단계 설정'}
                      onClick={() => select(s.id)}
                    >
                      {num(no)}
                    </button>
                    <button className="stage-select" onClick={() => select(s.id)}>
                      {s.name}
                    </button>
                    <Collapse
                      label={no + '단계 작업'}
                      isOpen={open}
                      onClick={() => collapse(open ? [...fold, s.id] : fold.filter((id) => id !== s.id))}
                    />
                  </div>
                  {props.testStage && items.length > 0 && (
                    <IconBtn
                      small
                      icon={Play}
                      label={no + '단계 실행'}
                      onClick={() => props.testStage(items[0].node.id)}
                    />
                  )}
                  <span className="phase-total">작업 {items.length}개</span>
                  <span className="ruler" />
                  <IconBtn small icon={Ellipsis} label={no + '단계 편집'} onClick={() => select(s.id)} />
                </div>
                {open && items.map((step) => <Card key={step.node.id} step={step} {...props} />)}
                {open && !items.length && (
                  <Btn icon={Plus} onClick={() => addTask(s.id)}>
                    작업 추가
                  </Btn>
                )}
              </section>
            )
          })}
          <div
            className="canvas-append"
            {...dropProps('tail', null, flow.stages.at(-1)?.node.id, relocate)}
          >
            <Btn
              className="flat"
              icon={Plus}
              onClick={() =>
                addTask(
                  node?.parent ||
                    flow.stages.find((x) => x.node.id === selected)?.node.id ||
                    flow.stages.at(-1)?.node.id,
                )
              }
            >
              작업 추가
            </Btn>
            <span className="vline" />
            <Btn className="flat" icon={FolderPlus} onClick={addStage}>
              단계 추가
            </Btn>
          </div>
          <Edges {...{ root, fold, node, model, dataLines, connect }} />
        </div>
      </div>
      <div className="canvas-footer">
        <span className="seq-key">
          <i />
          작업 순서
        </span>
        <button className="wire-key" onClick={edges}>
          <i />
          결과 전달 {model.uses}개<ChevronRight size={13} />
        </button>
        <span className="fill" />
        {gaps.length ? (
          <button className="text-icon check-goals" onClick={() => select(gaps[0].node.id)}>
            <AlertCircle size={15} />
            확인할 작업 {gaps.length}개
          </button>
        ) : (
          model.results.size > 0 && (
            <span className="text-icon good">
              <CheckCircle2 size={15} />
              API 호출 {model.count}회
            </span>
          )
        )}
      </div>
    </section>
  )
}
