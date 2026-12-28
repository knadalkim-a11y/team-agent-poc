import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { issueLabel } from '../../domain/dataflow/wires.js'
import { meanings } from '../../domain/connections/methods.js'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronRight,
  CornerDownLeft,
  GripVertical,
  Play,
  X,
} from 'lucide-react'
import { callsInView, connectionInView } from '../../domain/dataflow/view.js'
import { FieldPairs } from './Fields.jsx'
import { FollowCurrent } from './Progress.jsx'

export function ReviewButton({ unit, count, scope }) {
  if (!unit.display || unit.display.run?.version !== unit.version) return null
  return (
    <button
      type="button"
      className="reviewAction91"
      disabled={unit.busy}
      onClick={(e) => unit.inspectData(e, scope)}
    >
      <ArrowRightLeft size={15} aria-hidden />
      <span>API {count}회 입출력 보기</span>
      <ChevronRight size={14} aria-hidden />
    </button>
  )
}
// Only draw a connector for verified adjacent calls. Other sources keep their own links.
function InputJoin({ from, to, ctx }) {
  if (!from?.open || !to?.open) return null
  const links = to.inputs.flatMap((arg) => {
    if (arg.origin !== from.id) return []
    const field = from.outputs.find((f) => f.key === arg.ref?.field)
    const active = ctx.link
    if (active && (active.input !== arg.key || active.field !== field?.key)) return []
    const choice = connectionInView(from, field, to, arg, to.id, active?.rows, active?.requests)
    if (!choice) return []
    const wording = field.label === arg.label ? field.label : field.label + ' → ' + arg.label
    const count = choice.link.rows.length
    return [
      {
        key: arg.key,
        title: wording + (count > 1 ? ' ' + count + '건' : '') + (ctx.seen ? ' 전달' : ' 연결'),
        choice,
      },
    ]
  })
  if (!links.length) return null
  return (
    <div className="joins91" data-active={!!ctx.link || undefined}>
      {links.map((t) =>
        ctx.link ? (
          <span key={t.key}>
            <ArrowDown size={13} aria-hidden />
            {t.title}
          </span>
        ) : (
          <button
            type="button"
            key={t.key}
            onClick={(e) => ctx.follow(e, t.choice)}
            aria-description={from.title + ' 출력과 ' + to.title + ' 입력 함께 보기'}
          >
            <ArrowDown size={13} aria-hidden />
            {t.title}
          </button>
        ),
      )}
    </div>
  )
}
function InspectorSplitter({ panel, unit }) {
  const drag = useRef(null)
  const [size, showSize] = useState(420)
  const [max, setMax] = useState(600)
  function available() {
    const root = panel.current.parentElement
    const structure = root.querySelector(':scope > .structure')
    return Math.min(620, Math.max(354, root.clientWidth - (structure?.offsetWidth ? 610 : 356)))
  }
  useEffect(() => {
    const measure = () => {
      if (panel.current) {
        showSize(panel.current.offsetWidth)
        setMax(available())
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panel.current)
    observer.observe(panel.current.parentElement)
    return () => observer.disconnect()
  }, [])
  function width(n) {
    unit.resizePanel(Math.max(354, Math.min(available(), n)))
  }
  function key(e) {
    const n = panel.current.offsetWidth
    if (e.key === 'ArrowLeft') width(n + 24)
    else if (e.key === 'ArrowRight') width(n - 24)
    else if (e.key === 'Home') width(354)
    else if (e.key === 'End') width(available())
    else if (e.key === 'Enter') unit.resizePanel(null)
    else return
    e.preventDefault()
  }
  return (
    <div
      className="splitter91"
      role="separator"
      tabIndex={0}
      aria-label="입출력 패널 너비"
      aria-orientation="vertical"
      aria-valuenow={Math.min(max, Math.max(size, 354))}
      aria-valuemin={354}
      aria-valuemax={max}
      aria-valuetext={size + ' 픽셀'}
      aria-controls="api-readout91"
      onKeyDown={key}
      title="드래그 또는 좌우 방향키로 너비 조절 · 두 번 눌러 초기화"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        drag.current = { x: e.clientX, width: panel.current.offsetWidth }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (drag.current) width(drag.current.width + drag.current.x - e.clientX)
      }}
      onPointerUp={() => (drag.current = null)}
      onLostPointerCapture={() => (drag.current = null)}
      onDoubleClick={() => unit.resizePanel(null)}
    >
      <GripVertical aria-hidden size={14} />
    </div>
  )
}
function RowCount({ call, filtered }) {
  const r = call.actual
  if (!r) return null
  const n = r.requests?.length
  const bad = issueLabel(r.status)
  return (
    <span className="count91" data-error={!!bad || undefined}>
      {filtered ? '전체 ' : ''}
      {r.status === 'skipped'
        ? '호출 생략'
        : bad
          ? bad
          : (n > 1 ? n + '회 · ' : '') +
            (r.received > r.count ? r.received + '건 중 ' + r.count + '건 선별' : r.count + '건')}
    </span>
  )
}
function HumanReview({ call, ctx }) {
  if (!call.open || (ctx.seen && !call.actual)) return null
  const assigned = [...ctx.byId.values()].filter((task) => {
    const r = task.node?.review_source
    return (
      r?.job_id === call.jobKey &&
      r.connection_id === call.api &&
      call.outputs.some((f) => f.key === r.field)
    )
  })
  return assigned.map((task) => {
    const r = task.node.review_source
    const field = call.outputs.find((f) => f.key === r.field)
    return (
      <div className="humanReview91" key={task.key}>
        <p>
          <b>담당자 확인</b> {task.no} {task.title}
        </p>
        <span>{r.label || field.label} 항목을 담당자에게 표시하도록 설정됨</span>
        {call.actual && !issueLabel(call.actual.status) && !call.actual.count && (
          <span>
            {r.whenMissing === 'note'
              ? '결과가 없으면 확인 메모를 남깁니다.'
              : '이번에는 표시할 결과가 없습니다.'}
          </span>
        )}
      </div>
    )
  })
}
import { CallInput99, Transfer99 } from '../Inputs99.jsx'
function InspectorStep({ ctx, call, seq, single, group, focus }) {
  const actual = call.actual
  const status = actual?.requests?.map((q) => q.http_status).filter(Boolean) || []
  const key = call.id + (call.actual?.attempt || 'plan')
  return (
    <section
      key={key}
      className="ioStep91"
      data-step-io={call.api}
      data-current={focus || undefined}
      data-call-id={call.id}
      tabIndex={-1}
      aria-label={call.title}
    >
      {!single && (
        <div className="stepHead91">
          <span className="seq91">{seq}</span>
          <h3>
            <button
              type="button"
              className="callTitle91"
              onClick={(e) => ctx.open(e, { job: call.jobKey, id: call.id })}
              title={call.title + ' API 상세 보기'}
            >
              {call.open ? call.title : '권한이 필요한 API'}
              <ChevronRight size={14} aria-hidden />
            </button>
          </h3>
          {call.method && (
            <span className="method91" title={meanings[call.method]?.[1]}>
              {call.method}
            </span>
          )}
          {group && (
            <button
              type="button"
              className="jobLink91"
              title={ctx.byId.get(call.jobKey)?.title}
              onClick={(e) => ctx.open(e, { job: call.jobKey })}
            >
              {call.no} 작업
            </button>
          )}
          <RowCount call={call} filtered={ctx.filtered && ctx.link.dest === call.id} />
        </div>
      )}
      {single && (
        <div className="singleMeta91">
          {call.method && (
            <span className="method91" title={meanings[call.method]?.[1]}>
              {call.method} {meanings[call.method]?.[0]}
            </span>
          )}
          {!!status.length && <span>HTTP {[...new Set(status)].join(', ')}</span>}
          <RowCount call={call} filtered={ctx.filtered && ctx.link.dest === call.id} />
        </div>
      )}
      {!ctx.link && <CallInput99 unit={ctx.unit} call={call} />}
      {actual && <Transfer99 calls={[actual]} single />}
      <div className="apiData91">
        <FieldPairs ctx={ctx} call={call} />
        <HumanReview ctx={ctx} call={call} />
      </div>
    </section>
  )
}
export function DataInspector({ unit, proc }) {
  const view = unit.io
  const seen = unit.display
  const panel = useRef(null),
    body = useRef(null),
    heading = useRef(null)
  const bookmark = useRef(null)
  const link = view.link
  const api = !link && view.id
  const [keys, showKeys] = useState(null)
  const showNames = keys ?? !!api
  const list = useMemo(() => callsInView(view, unit.ioCalls, seen), [view, unit.ioCalls, seen])
  const chosen = unit.p.byId.get(view.job)
  const mode = link ? 'link' : api ? 'api' : chosen ? 'job' : 'all'
  const title = link
    ? link.sourceName === link.destName
      ? link.sourceName + ' 전달'
      : link.sourceName + ' → ' + link.destName
    : api && list[0]?.open
      ? list[0].title
      : chosen?.title || proc.name
  const [over, glance] = useState(null)
  const picked = list.find((c) => c.id === link?.dest)
  const filtered = link?.requests.length > 0 && link.requests.length < picked?.actual?.requests.length
  const ctx = {
    unit,
    seen,
    link,
    filtered,
    over: !link && over?.view === view ? over.link : null,
    glance: (next) => glance(next ? { view, link: next } : null),
    index: new Map(unit.ioCalls.map((c) => [c.id, c])),
    byId: unit.p.byId,
    open: unit.inspectData,
    follow: (e, selection) => {
      if (!link) bookmark.current = { view, scroll: body.current.scrollTop, trigger: e.currentTarget }
      unit.inspectData(e, { ...selection, back: link ? view.back : view })
    },
  }
  const caption = seen?.example90
    ? '예시 기록'
    : seen?.history91
      ? '최근 수행 결과'
      : seen?.trial
        ? '시험 결과'
        : seen
          ? '수행 결과'
          : '실행 전'
  const count = list.reduce((n, c) => n + (c.actual?.requests?.length || 0), 0)
  const groups = new Set(list.map((c) => c.jobKey))
  const back = view.back || {}
  const currentCall = list[0]
  useLayoutEffect(() => {
    const sc = body.current
    glance(null)
    const resume = bookmark.current
    if (!link) bookmark.current = null
    if (resume?.view === view) {
      sc.scrollTop = resume.scroll
      const trigger = resume.trigger
      if (trigger?.isConnected && sc.contains(trigger) && trigger.getClientRects().length) {
        trigger.focus({ preventScroll: true })
        return
      }
      heading.current?.focus({ preventScroll: true })
      return
    }
    const items = [...sc.querySelectorAll('[data-call-id]')]
    const selected = items.find((el) => el.dataset.callId === view.id)
    const point = selected?.querySelector('[data-point]') || selected
    sc.scrollTop = 0
    if (point && link) {
      const a = sc.getBoundingClientRect(),
        b = point.getBoundingClientRect()
      if (b.bottom > a.bottom)
        sc.scrollTop = b.top - a.top - Math.max(38, Math.min(110, (a.height - b.height) * 0.45))
    }
    heading.current?.focus({ preventScroll: true })
  }, [view])
  function returnTo(e) {
    unit.inspectData(e, link ? back : api ? { job: view.job } : {})
  }
  return (
    <aside
      className="unitPanel84 ioPanel90 readout91"
      id="api-readout91"
      ref={panel}
      aria-label="API 입출력 상세"
      style={unit.panelWidth ? { '--requested91': unit.panelWidth + 'px' } : undefined}
      data-sample={seen?.example90 || undefined}
      data-mode={mode}
      data-keys={showNames || undefined}
    >
      <InspectorSplitter panel={panel} unit={unit} />
      <header className="panelHead91">
        <div className="crumbs91">
          {mode === 'all' ? (
            <span className="crumbRoot91">
              <ArrowRightLeft size={15} aria-hidden />
              API 입출력
            </span>
          ) : (
            <button className="back91" type="button" onClick={returnTo}>
              <ArrowLeft size={15} aria-hidden />
              {link ? '이전 보기' : api ? chosen?.no + ' 작업' : '전체 API'}
            </button>
          )}
          {mode === 'job' && <span className="place91">작업 {chosen.no}</span>}
          {mode === 'api' && <span className="place91">API 상세</span>}
          {mode === 'link' && <span className="place91">데이터 전달</span>}
          <button
            type="button"
            className="close91"
            onClick={unit.hideInspection}
            title="입출력 닫기"
            aria-label="입출력 닫기"
          >
            <X size={19} aria-hidden />
          </button>
        </div>
        <h2 tabIndex={-1} ref={heading}>
          {title}
        </h2>
        <div className="context91">
          <span className="scope91" data-record={!!seen || undefined}>
            {caption}
          </span>
          <span className="scopeCount91">
            {filtered
              ? '요청 ' + picked.actual.requests.length + '회 중 ' + link.requests.length + '회'
              : seen
                ? '호출 ' + count + '회'
                : 'API ' + list.length + '개'}
          </span>
          <div className="grow91" />
          <button
            type="button"
            className="keys91"
            aria-pressed={showNames}
            title="API 필드명을 업무 용어와 함께 표시"
            onClick={() => showKeys(!showNames)}
          >
            <span aria-hidden>{showNames && <Check size={12} strokeWidth={3} />}</span>필드명 표시
          </button>
          {unit.historyAction && (
            <button
              type="button"
              className="switch91"
              disabled={unit.busy}
              title={
                seen
                  ? '입출력 설정만 보기'
                  : unit.historyAction === '예시 보기'
                    ? '내장 API로 예시를 시험합니다. 실제 수행 기록은 남지 않습니다.'
                    : '이 게시 판의 최근 전체 수행 결과를 불러옵니다.'
              }
              onClick={(e) => {
                unit.inspectData(e, link ? back : view)
                unit.toggleHistory()
              }}
            >
              {unit.busy ? '확인 중' : seen ? '설정 보기' : unit.historyAction}
            </button>
          )}
        </div>
      </header>
      <div
        className="ioBody91 scroll"
        ref={body}
        role="region"
        tabIndex={0}
        aria-label={title + ' 입출력'}
      >
        {!list.length && <p className="empty91">표시할 API가 없습니다.</p>}
        {list.map((call, i) => (
          <Fragment key={call.id + (call.actual?.attempt || 'plan')}>
            {i > 0 && <InputJoin from={list[i - 1]} to={call} ctx={ctx} />}
            <InspectorStep
              ctx={ctx}
              call={call}
              seq={i + 1}
              single={!!api}
              group={groups.size > 1 || mode === 'all'}
              focus={view.id === call.id}
            />
          </Fragment>
        ))}
      </div>
      {unit.target ? (
        <FollowCurrent unit={unit} />
      ) : api && currentCall?.open && !unit.live ? (
        <div className="footer91">
          <button
            type="button"
            className="return91"
            onClick={(e) =>
              unit.open({ kind: 'api', key: currentCall.jobKey, connectionId: currentCall.api }, e)
            }
          >
            <Play size={14} fill="currentColor" aria-hidden />이 API 실행
          </button>
        </div>
      ) : null}
    </aside>
  )
}
