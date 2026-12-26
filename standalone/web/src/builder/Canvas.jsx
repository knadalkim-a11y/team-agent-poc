import { graphChecks } from '../actions.js'
import { StageRun84, JobRun84, Mark84 } from '../Quick84.jsx'
import { GraphCalls91 } from '../io91/Graph.jsx'
import { Explain95 } from '../sim95/Playback.jsx'
import { useContinuity92, useStageTracking92 } from '../workspace92/continuity.js'
import { Transfer92, ViewButtons92, GuideFooter92 } from '../workspace92/Details.jsx'
import { coverage } from '../workbench/live.js'
import { Fragment, useRef, useState, useLayoutEffect, useEffect } from 'react'
import {
  ChevronDown,
  CircleHelp,
  ChevronRight,
  ChevronsUpDown,
  PanelLeft,
  PanelRight,
  Maximize2,
  Minimize2,
  TriangleAlert,
  FileText,
  GripVertical,
  Braces,
  Filter,
  Check,
  UserRoundCheck,
  Link2,
  GitBranch,
  Table2,
  ArrowDown,
  Plus,
  Minus,
  Search,
  X,
  Layers3,
  LocateFixed,
  Link2Off,
  CirclePlus,
  Play,
  LoaderCircle,
} from 'lucide-react'
import { Pic, Btn, cx } from './parts.jsx'
import { useFlow } from './Context.jsx'
import * as m from './graph.js'
import { useSize } from '../shared.jsx'
import { RunButton, Connector, Join, WireBar, Wires, Alternatives, Split } from './Wires.jsx'

function useAnchor(ref, flag, token, enabled = true) {
  useLayoutEffect(() => {
    if (!enabled || !flag) return
    const anchor = ref.current?.querySelector('[data-' + flag + '="true"]')
    if (!anchor) return
    const box = ref.current,
      b = box.getBoundingClientRect(),
      a = anchor.getBoundingClientRect()
    // A side-panel action must not move a task already visible on the graph.
    if (flag === 'anchor' && a.top >= b.top && a.bottom <= b.bottom) return
    const margin = Math.min(flag === 'anchor' ? 64 : 50, b.height * 0.17)
    if (a.top < b.top + margin || a.bottom > b.bottom - margin) {
      anchor.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  }, [token, enabled, flag])
}
const jobIssues = (x, j) => x.id === j.id || j.apis.some((a) => a.id === x.id)
export function Outline() {
  const { doc, f, id, stage, j, select, addStage, trial, issues, jump, wire, connect, narrow, pop } =
    useFlow()
  const [term, search] = useState(''),
    q = term.trim().toLowerCase()
  const [closed, collapse] = useState(() =>
    doc.stages.length > 8 ? doc.stages.filter((x) => stage !== x).map((x) => x.id) : [],
  )
  const box = useRef()
  const exposed = f.stages.filter(
    ({ stage: t }) =>
      !q ||
      [t.title, ...t.jobs.map((z) => [z.title, ...z.apis.map((a) => a.title)].join(' '))]
        .join(' ')
        .toLowerCase()
        .includes(q),
  )
  useLayoutEffect(() => {
    if (stage) collapse((v) => (v.includes(stage.id) ? v.filter((i) => i !== stage.id) : v))
  }, [stage?.id, jump])
  useAnchor(box, 'tree', jump + '-' + closed.length)
  return (
    <aside className="left79 outline80" aria-label="절차 구성">
      <div className="capTop79">
        <h2>절차 구성</h2>
        <Btn
          icon={ChevronsUpDown}
          label={closed.length ? '단계 모두 펼치기' : '단계 모두 접기'}
          onClick={() => collapse(closed.length ? [] : doc.stages.map((s) => s.id))}
        />
        {narrow && <Btn icon={X} label="목차 닫기" onClick={() => pop(null)} />}
      </div>
      {!trial && (
        <button className="doc80" aria-pressed={id === 'root'} onClick={() => select('root')}>
          <Pic icon={FileText} />
          <b>절차 정보</b>
          <span>
            {doc.stages.length}단계 · 작업 {f.jobs.length}개
          </span>
        </button>
      )}
      {(doc.stages.length > 6 || f.jobs.length > 10 || term) && (
        <label className="search79 seek80">
          <Pic icon={Search} />
          <input
            aria-label="단계·작업 검색"
            value={term}
            placeholder="단계·작업 검색"
            onChange={(e) => search(e.target.value)}
          />
          {term && <Btn icon={X} label="검색 지우기" onClick={() => search('')} />}
        </label>
      )}
      <div className="treeBody80" ref={box}>
        {exposed.map(({ stage: t, no }) => {
          const selected = stage === t,
            expanded = !!q || !closed.includes(t.id)
          const done =
            trial &&
            t.jobs.every(
              (z) =>
                trial.jobs?.[z.id] &&
                !trial.jobs[z.id].untested &&
                !trial.jobs[z.id].failed &&
                !trial.jobs[z.id].pending,
            )
          return (
            <section key={t.id} className={cx('twig80', selected && 'here80')}>
              <div className="treeHead80" data-tree={id === t.id}>
                <button
                  onClick={() => {
                    select(t.id)
                    if (!expanded) collapse((v) => v.filter((x) => x !== t.id))
                  }}
                  aria-pressed={id === t.id}
                >
                  <span className={cx('enum80', done && 'ok80')}>
                    {done ? <Pic icon={Check} size={14} /> : no}
                  </span>
                  <b>{m.stageTitle(t)}</b>
                  {issues.some((x) => x.id === t.id) && (
                    <Pic className="amber80" icon={TriangleAlert} size={14} />
                  )}
                </button>
                {!q && !!t.jobs.length && (
                  <Btn
                    label={no + '단계 목차 ' + (expanded ? '접기' : '펼치기')}
                    icon={expanded ? ChevronDown : ChevronRight}
                    size={15}
                    aria-expanded={expanded}
                    onClick={() =>
                      collapse((v) => (expanded ? [...v, t.id] : v.filter((x) => x !== t.id)))
                    }
                  />
                )}
              </div>
              {expanded && (
                <div className="treeChildren80">
                  {t.jobs.map((z) => {
                    const state = trial?.jobs?.[z.id],
                      active = j?.job === z
                    return (
                      <button
                        key={z.id}
                        data-tree={active}
                        aria-pressed={active}
                        onClick={() => (wire ? connect(wire, z.id) : select(z.id))}
                      >
                        <i>{f.byJob[z.id].no}</i>
                        <span>
                          {m.jobTitle(z)}
                          <span className="sr80"> 목차에서 선택</span>
                        </span>
                        {issues.some((x) => jobIssues(x, z)) ? (
                          <Pic className="amber80" icon={TriangleAlert} size={14} />
                        ) : state?.untested ? (
                          <small className="notTested96">미검증</small>
                        ) : state && !state.failed && !state.pending ? (
                          <Pic icon={Check} size={14} className="passed80" />
                        ) : z.route.mode === 'branch' ? (
                          <Pic icon={GitBranch} size={14} className="purple80" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
        {!!q && !exposed.length && <p className="muted80">일치하는 단계나 작업이 없습니다.</p>}
      </div>
      {!trial && (
        <div className="addBase80">
          <Btn icon={Plus} onClick={() => addStage()} kind="outline">
            단계 추가
          </Btn>
        </div>
      )}
    </aside>
  )
}
const sourceOf = (f, job) =>
  job.apis.flatMap((a) =>
    Object.values(a.inputs)
      .filter((b) => b.via === 'result' && f.byApi[b.ref]?.job !== job)
      .map((b) => ({ from: f.byApi[b.ref], to: a, field: b.column })),
  )
function DropSlot({ s, before, drag, small = false }) {
  const { move } = useFlow()
  const { from, over, point, clear } = drag
  const key = s.id + '-' + before
  if (!from) return null
  return (
    <div
      className={cx('drop80', small && 'first80', over === key && 'over80')}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        point(key)
      }}
      onDrop={(e) => {
        e.preventDefault()
        move(from, s.id, before)
        clear()
      }}
      onDragLeave={() => point(null)}
    >
      여기에 놓기
    </div>
  )
}
function Link({ entry, drag, split }) {
  const { f, j, select, addJob, trial, issues, view92 } = useFlow()
  const { job: z, stage: t, k, no } = entry
  const [, next] = m.neighbors(f, z.id)
  const sel = j?.job === z,
    same = next?.stage === t
  const links = next ? sourceOf(f, next.job) : []
  const first = links[0],
    belongs = first?.from?.job === z
  const isCut = z.route.mode === 'end'
  const isFork = z.route.mode === 'branch'
  const insertion = !trial && (
    <button
      className={cx('plug80', sel && 'insertNext80')}
      aria-label={
        no +
        ' 바로 다음에 작업 추가' +
        (sel ? (same && !isFork && !isCut ? ' · 사이에 추가' : ' · 다음에 추가') : '')
      }
      title={no + ' 다음에 작업 추가'}
      onClick={() => addJob(t.id, z.id)}
    >
      <Pic icon={Plus} size={15} />
      {sel && <span>{same && !isFork && !isCut ? '사이에 추가' : '다음에 추가'}</span>}
    </button>
  )
  if (drag.from) return <DropSlot drag={drag} s={t} before={t.jobs[k + 1]?.id || ''} />
  const title = first?.from ? (belongs ? '' : first.from.no + ' → ') + first.field : '출처 확인'
  const broken = first && issues.some((x) => x.id === first.to.id)
  const datum =
    first && (view92 || trial?.check95) && first.from ? (
      <Transfer92
        styleName="value80"
        from={first.from.job.id}
        to={next.job.id}
        field={first.field}
        amount={links.length}
        onFallback={() => select(first.to.id)}
      />
    ) : (
      first && (
        <button
          className={cx('value80', broken && 'broken80')}
          title={
            (first.from ? first.from.no + ' ' + first.from.title + ' → ' : '') +
            next.no +
            ' ' +
            first.to.title
          }
          onClick={() => select(first.to.id)}
        >
          <Pic icon={broken ? Link2Off : Link2} size={14} />
          <span>
            {title}
            {links.length > 1 ? ' 외 ' + (links.length - 1) : ''}
          </span>
        </button>
      )
    )
  if (split) return <Split job={z} insertion={insertion} />
  return <Connector entry={entry} insertion={insertion} datum={datum} />
}
function NameHere({ object, itemNo, isStage = false }) {
  const { rename, writing, editName } = useFlow()
  const input = useRef()
  const key = object.id
  const description = isStage ? '단계' : '작업'
  const set = (v) => editName(key, v)
  // Closed dialogs restore focus in a passive cleanup. Apply the new focus after that.
  useEffect(() => {
    input.current.focus({ preventScroll: true })
    input.current.select()
  }, [])
  const finish = () => {
    writing(null)
    requestAnimationFrame(() =>
      Array.from(document.querySelectorAll('.edit80 [data-heading]'))
        .find((x) => x.dataset.heading === key)
        ?.focus({ preventScroll: true }),
    )
  }
  return (
    <span className={cx('nameHere80', isStage && 'stageName80')}>
      <b>{itemNo}</b>
      <input
        ref={input}
        maxLength={160}
        value={object.title}
        placeholder={description + ' 이름 입력'}
        aria-label={'흐름에서 ' + description + ' 이름 입력'}
        onChange={(e) => set(e.target.value)}
        onBlur={() => writing(null)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape') set(rename.before)
            finish()
          }
        }}
      />
      <Btn
        icon={Check}
        label={description + ' 이름 적용'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={finish}
      />
    </span>
  )
}
function JobCard({ z, drag, expand, chooseHere, split, inLane }) {
  const {
    f,
    id,
    select,
    j,
    issues,
    trial,
    phone,
    rename,
    nameHere,
    wire,
    connect,
    model,
    view92,
    designer92,
  } = useFlow()
  const wanted = z.step.node.requested_outputs
  const goals = !trial && wanted?.length && model ? coverage(z.step.node, model) : null
  const entry = f.byJob[z.id],
    { no } = entry
  const chosen = j?.job === z,
    open = chosen || expand || trial?.active === z.id
  const warning = issues.filter((x) => jobIssues(x, z))
  const human = z.confirm
  const state = trial?.jobs?.[z.id]
  const current = trial?.active === z.id
  const runState =
    trial?.scope && !trial.scope.has(z.id)
      ? '범위 밖'
      : trial?.status === 'ready'
        ? '시험 준비'
        : trial?.skipped?.has(z.id)
          ? '건너뜀'
          : trial?.other?.has(z.id)
            ? '다른 경로'
            : state?.label ||
              (state?.failed
                ? '조회 실패'
                : state
                  ? '완료'
                  : current
                    ? trial.status === 'human'
                      ? '확인 대기'
                      : trial.status === 'stopped'
                        ? '일시정지'
                        : '실행 중'
                    : trial?.status === 'done'
                      ? '건너뜀'
                      : '대기')
  const icon = !z.apis.length
    ? UserRoundCheck
    : z.apis.some((a) => a.call.l.filters?.length)
      ? Filter
      : Braces
  const activeRow = chosen && (id !== z.id || !!view92?.unit.io?.id)
  const source = z.step.node.review_source
  const review = source && f.byJob[source.job_id]
  const shared83 = z.step.inputs.filter((x) => x.src.shared)
  const checking = graphChecks(z.step.node).length
  const note = z.apis.length
    ? (!open ? 'API ' + z.apis.length + '개' : '') + (human ? (!open ? ' · ' : '') + '담당자 확인' : '')
    : checking
      ? '확인 ' + checking + '개'
      : z.route.judge
        ? '담당자 판정'
        : '직접 수행'
  return (
    <Fragment>
      <div
        className={cx(
          'node79 card80',
          chosen && 'chosen79',
          open && !!z.apis.length && 'opened79',
          !z.apis.length && 'person79',
          drag.from === z.id && 'moving80',
          state && !state.untested && !state.failed && !state.pending && 'settled80',
          state?.failed && 'failed81',
          state?.untested && 'untested96',
          wire && f.byJob[wire.from]?.m < entry.m && 'available81',
          wire?.hover === z.id && 'dropTarget81',
          wire?.from === z.id && 'source81',
        )}
        data-anchor={chosen && !activeRow}
        data-job={no}
        data-target={z.id}
        data-task={z.id}
        data-scope92={view92?.unit.target?.kind}
        data-progress93={view92?.unit.marks.get(z.id)?.state}
        data-live93={view92?.unit.motion?.call.key === z.id || undefined}
        data-inspect-job={view92?.unit.ioJob === z.id || undefined}
        onClickCapture={(e) => {
          if (wire) {
            e.preventDefault()
            e.stopPropagation()
            connect(wire, z.id)
          }
        }}
      >
        <Join job={z} />
        {!trial && !phone && (
          <span
            className="grip80"
            draggable="true"
            title="끌어서 작업 이동"
            aria-hidden="true"
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', no)
              e.dataTransfer.setDragImage(e.currentTarget.parentElement, 20, 22)
              drag.grab(z.id)
            }}
            onDragEnd={drag.clear}
          >
            <Pic icon={GripVertical} size={16} />
          </span>
        )}
        {rename?.key === z.id ? (
          <div className="nodeHeader79 inline80">
            <span className="taskIcon79">
              <Pic icon={icon} size={17} />
            </span>
            <NameHere object={z} itemNo={no} />
          </div>
        ) : (
          <button
            className="nodeHeader79"
            data-heading={z.id}
            onDoubleClick={() => nameHere(z.id)}
            aria-pressed={chosen && id === z.id}
            onClick={(e) => chooseHere(e, z.id)}
          >
            <span className="taskIcon79">
              <Pic icon={icon} size={17} />
            </span>
            <span className="nodeText79">
              <span className="taskHeading80">
                <span className="number79">{no}</span>
                <b>{m.jobTitle(z)}</b>
              </span>
            </span>
            <span className="nodeStatus79">
              {view92 ? (
                view92.unit.marks.has(z.id) ? (
                  <Mark84 unit={view92.unit} k={z.id} />
                ) : (
                  note && <span>{note}</span>
                )
              ) : trial ? (
                <span
                  className={cx(
                    'state80',
                    current && 'current80',
                    state && !state.untested && !state.failed && !state.pending && 'done80',
                    state?.failed && 'error80',
                  )}
                >
                  {current && trial.status === 'running' && (
                    <Pic icon={LoaderCircle} size={13} className="spin80" />
                  )}
                  {runState}
                </span>
              ) : warning.length ? (
                <span className="amber80">
                  <Pic icon={TriangleAlert} size={14} /> 확인
                </span>
              ) : (
                <>
                  {human && !!z.apis.length && (
                    <Pic icon={UserRoundCheck} className="passed80" size={14} />
                  )}
                  {note && <span>{note}</span>}
                </>
              )}
              <Pic icon={ChevronRight} size={15} />
            </span>
          </button>
        )}
        {view92 ? (
          <JobRun84 unit={view92.unit} k={z.id} />
        ) : (
          !rename && <RunButton kind="job" job={z.id} title={no + ' ' + m.jobTitle(z)} />
        )}
        {!!shared83.length && (
          <button
            className="goals81 shared83"
            onClick={() => select(z.apis.find((a) => a.link === shared83[0].link.id)?.id || z.id)}
          >
            {shared83.map((x) => x.label).join(' · ')} · 처음 입력한 값
          </button>
        )}
        {review && (!view92 || view92.links) && (
          <button
            className="goals81 handoff92"
            aria-label={
              review.no +
              ' 결과 · ' +
              (source.label || m.jobTitle(review.job)) +
              ' · ' +
              m.jobTitle(z) +
              '로 전달 보기'
            }
            title="담당자가 확인할 이전 결과"
            onClick={(e) => {
              if (!view92 || view92.reader) return select(review.job.id)
              if (!view92.unit.display && !view92.unit.target)
                return select(review.job.id, 'data', { to: z.id })
              view92.unit.inspect90(e, {
                job: review.job.id,
                ...(source.connection_id
                  ? { id: JSON.stringify([review.job.id, source.connection_id]) }
                  : {}),
              })
            }}
          >
            <Pic icon={UserRoundCheck} size={14} />
            <span>
              {review.no} 결과 · {source.label || m.jobTitle(review.job)}
            </span>
          </button>
        )}
        {goals && (
          <button
            className={cx('goals81', goals.gaps.length > 0 && 'warn81')}
            onClick={() => select(z.id)}
          >
            {goals.gaps.length
              ? '결과 필요 · ' + goals.gaps.join(' · ')
              : goals.manual.length
                ? '직접 확인 · ' + goals.manual.join(' · ')
                : '결과 ' + wanted.length + '개 연결'}
          </button>
        )}
        {view92 || designer92 ? (
          <GraphCalls91
            unit={view92?.unit || designer92}
            k={z.id}
            compact={!open}
            showLinks={view92?.links ?? true}
          />
        ) : (
          open &&
          !!z.apis.length && (
            <div className="nodeApis79">
              {z.apis.map((a, i) => {
                const op = a.call.op,
                  warn = issues.some((x) => x.id === a.id),
                  preview = !trial && model?.results.get(a.id),
                  result = trial?.answers?.[a.id] || (preview && { label: preview.count + '건' })
                const connected = Object.values(a.inputs).find((b) => b.via === 'result')
                return (
                  <div key={a.id} className="apiRow81">
                    <button
                      className={cx('apiLine79', id === a.id && 'here80')}
                      aria-pressed={id === a.id}
                      onClick={() => select(a.id)}
                      data-anchor={id === a.id}
                    >
                      <span className="ord79">{i + 1}</span>
                      <span className="apiTag79">API</span>
                      <b>{a.title}</b>
                      <i />
                      <span className={cx('apiVal79', result && 'count81')}>
                        {warn ? (
                          '입력 확인'
                        ) : result ? (
                          result.label || (result.failed ? '실패' : result.rows.length + '건')
                        ) : trial ? (
                          trial.onlyApi && trial.onlyApi !== a.id ? (
                            '범위 밖'
                          ) : ['다른 경로', '건너뜀', '범위 밖'].includes(runState) ? (
                            runState
                          ) : (
                            '대기'
                          )
                        ) : connected ? (
                          <>
                            <Pic icon={Link2} size={12} /> {connected.column}
                          </>
                        ) : (
                          op?.inputs[0]?.label || ''
                        )}
                      </span>
                      <Pic icon={ChevronRight} size={14} />
                    </button>
                    <RunButton
                      kind="api"
                      job={z.id}
                      api={a.link}
                      title={no + ' ' + (i + 1) + '번 ' + a.title}
                    />
                  </div>
                )
              })}
            </div>
          )
        )}
      </div>
      {!inLane && <Link entry={entry} drag={drag} split={split} />}
    </Fragment>
  )
}

export function MapEditor() {
  const {
    f,
    p,
    startScope,
    supported,
    locked,
    count96,
    id,
    select,
    stage,
    j,
    issues,
    addJob,
    addStage,
    rail,
    openRail,
    narrow,
    phone,
    pop,
    popup,
    wide,
    focusMap,
    panel,
    openPanel,
    fold,
    setFold,
    trial,
    jump,
    to,
    zoom,
    setZoom,
    nameHere,
    rename,
    wire,
    model,
    view92,
    memoryKey,
  } = useFlow()
  const [expand, setExpand] = useState(true)
  const [kept, keep] = useState([])
  const openList = expand || kept.length > 0
  const toggleList = () => {
    setExpand(!openList)
    keep([])
  }
  useEffect(() => {
    keep([])
  }, [jump, trial?.status])
  const [from, grab] = useState(''),
    [over, point] = useState(null)
  const clear = () => {
    grab('')
    point(null)
  }
  const drag = { from, grab, over, point, clear }
  const box = useRef()
  const [width] = useSize(box)
  const [tracker, showTracker] = useState(0)
  useStageTracking92(box, f.stages.length, showTracker, true)
  const tracking = f.stages[tracker]
  useEffect(() => {
    if (f.stages.length >= 6 && tracking) view92?.onStage?.(tracking.stage.id)
  }, [tracking?.stage.id, f.stages.length])
  const { layouts, splits } = !from ? m.alternatives(f) : { layouts: new Map(), splits: new Set() }
  const renderJob = (z, inLane = false) => (
    <JobCard
      key={z.id}
      z={z}
      drag={drag}
      expand={expand || kept.includes(z.id)}
      chooseHere={chooseHere}
      split={splits.has(z.id)}
      inLane={inLane}
    />
  )
  const origin = useRef(null)
  function chooseHere(event, key) {
    if (view92 || phone || wide || !panel) {
      select(key)
      return
    }
    // A double-click must stay on the same object even at scrollTop = 0.
    // Preserve earlier rows while navigating directly down the map.
    if (!trial && !expand && j && j.job.apis.length) {
      const to = f.byJob[key] || f.byStage[key]
      if (to && (to.i > j.i || to.m > j.m)) keep((v) => (v.includes(j.job.id) ? v : [...v, j.job.id]))
    }
    origin.current = { el: event.currentTarget, y: event.currentTarget.getBoundingClientRect().top }
    select(key, 'main', true, false)
  }
  useLayoutEffect(() => {
    const point = origin.current
    if (!point) return
    origin.current = null
    if (point.el.isConnected) box.current.scrollTop += point.el.getBoundingClientRect().top - point.y
  })
  const flip = (key) => {
    setFold((v) => {
      const copy = new Set(v)
      if (copy.has(key)) copy.delete(key)
      else copy.add(key)
      return copy
    })
  }
  const highlight = () => {
    if (view92?.unit) view92.unit.follow93.current = true
    if (stage && fold.has(stage.id)) flip(stage.id)
    if (trial?.active) select(trial.active, 'main', false)
    else to((n) => n + 1)
  }
  const unit93 = view92?.unit
  const locateRun93 =
    !view92?.reader && (unit93?.motion || unit93?.packet?.waiting || unit93?.packet?.inputKey)
  const hold93 = () => {
    if (unit93?.busy && !view92.reader) unit93.follow93.current = false
  }
  // Keep the confirmed status visible in the inspector. Let the explanation
  // own passive scrolling while it has a readable result to describe.
  const explained95 =
    unit93?.target &&
    unit93.completed?.length &&
    !unit93.display?.example90 &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const followStatus95 =
    !unit93 ||
    view92.reader ||
    !!unit93.io ||
    (unit93.follow93.current && (!explained95 || unit93.position93 > 0))
  useAnchor(
    box,
    'anchor',
    [jump, wide, zoom, panel, expand, rail, unit93?.io?.id, unit93?.position93].join('-'),
    followStatus95,
  )
  useContinuity92(box, memoryKey, view92 ? 'read' : 'edit', zoom)
  const inc = (n) => setZoom((x) => Math.max(0.7, Math.min(1.6, Math.round((x + n) * 10) / 10)))
  useEffect(() => {
    if (!from) return
    window.addEventListener('dragend', clear)
    return () => window.removeEventListener('dragend', clear)
  }, [from])
  const scroll = (e) => {
    if (!from) return
    e.preventDefault()
    const c = box.current,
      b = c.getBoundingClientRect()
    if (e.clientY < b.top + 42) c.scrollBy(0, -25)
    if (e.clientY > b.bottom - 42) c.scrollBy(0, 25)
  }
  return (
    <section
      className="board79 unified92 quickGraph84"
      data-view92={view92 ? 'read' : 'edit'}
      data-layout92={width / zoom < 490 ? 'stack' : width / zoom < 755 ? 'compact' : 'full'}
      aria-label="작업 흐름"
      data-executing93={unit93?.busy || undefined}
      onWheelCapture={hold93}
      onTouchMoveCapture={hold93}
      onPointerDownCapture={(e) => {
        if (e.target === box.current) hold93()
      }}
      onKeyDownCapture={(e) => {
        if (['Home', 'End', 'PageDown', 'PageUp', 'ArrowUp', 'ArrowDown'].includes(e.key)) hold93()
      }}
    >
      {wire ? (
        <WireBar />
      ) : (
        <header className="pane79">
          {view92
            ? view92.openTree && <Btn icon={PanelLeft} label="절차 구성 보기" onClick={view92.openTree} />
            : !wide && (
                <Btn
                  icon={PanelLeft}
                  className="treeOpener94"
                  label={
                    narrow
                      ? popup?.kind === 'tree'
                        ? '절차 구성 닫기'
                        : '절차 구성 보기'
                      : rail
                        ? '절차 구성 닫기'
                        : '절차 구성 열기'
                  }
                  onClick={() =>
                    narrow ? pop(popup?.kind === 'tree' ? null : { kind: 'tree' }) : openRail(!rail)
                  }
                />
              )}
          <h2>작업 흐름</h2>
          {tracking && f.stages.length >= 6 && (
            <span
              className="nowStage92"
              role="status"
              aria-label="보고 있는 단계"
              title={m.stageTitle(tracking.stage)}
            >
              {tracker + 1} / {f.stages.length}단계
            </span>
          )}
          {!trial && !phone && (
            <Btn
              className="help81"
              icon={CircleHelp}
              size={15}
              label="작업 흐름 사용 안내"
              onClick={() => pop({ kind: 'help' })}
            />
          )}

          <span className="end79" />
          {(j || stage || trial?.active) && (
            <Btn
              className="jump79"
              icon={LocateFixed}
              tip={locateRun93 ? '현재 작업으로 이동' : '선택 위치로 이동'}
              onClick={locateRun93 ? unit93.returnToRun93 : highlight}
              size={15}
            >
              <span>
                {locateRun93
                  ? '현재 ' + unit93.p.byId.get(unit93.activeKey)?.no
                  : trial?.active
                    ? '현재 ' + f.byJob[trial.active].no
                    : j
                      ? '선택 ' + j.no
                      : f.byStage[stage.id].no + '단계'}
              </span>
            </Btn>
          )}
          <span className="divider79" />
          {view92 && <ViewButtons92 />}
          {!!f.apis.length && (
            <Btn
              icon={Table2}
              className="allApis79"
              aria-pressed={openList}
              label={openList ? 'API 접기' : 'API 펼치기'}
              onClick={toggleList}
            >
              <span>{openList ? 'API 접기' : 'API 펼치기'}</span>
            </Btn>
          )}
          <Btn
            icon={wide ? Minimize2 : Maximize2}
            label={wide ? '전체 화면 종료' : '흐름 크게 보기'}
            onClick={() => focusMap(!wide)}
          />
          {!wide && !view92 && (
            <Btn
              icon={PanelRight}
              label={panel ? '설정 패널 닫기' : '설정 패널 열기'}
              onClick={() => openPanel(!panel)}
            />
          )}
        </header>
      )}
      <Explain95
        p={p}
        container={box}
        unit={unit93}
        trial={trial}
        reader={view92?.reader}
        layout={[width, zoom, expand, fold.size, wide, kept.length, panel].join('-')}
      />
      <div
        className="canvas79"
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="단계와 작업"
        onDragOver={scroll}
      >
        <div className="map79" style={{ zoom }}>
          <div className={cx('mapInner79', wire && 'connecting81')}>
            <Wires canvas={box} />
            {f.stages.map(({ stage: t, no, i }) => {
              const active = stage === t,
                closed = fold.has(t.id) && !from
              return (
                <div
                  className="cluster79"
                  data-stage92={t.id}
                  data-visible92={tracking?.stage?.id === t.id || undefined}
                  key={t.id}
                >
                  <div
                    className={cx('groupHead79', active && 'now79')}
                    data-anchor={id === t.id || (active && !!closed)}
                  >
                    {rename?.key === t.id ? (
                      <NameHere isStage object={t} itemNo={no} />
                    ) : (
                      <button
                        className="chooseStage79"
                        data-heading={t.id}
                        onDoubleClick={() => nameHere(t.id)}
                        aria-pressed={id === t.id}
                        onClick={(e) => chooseHere(e, t.id)}
                      >
                        <b>{no}단계</b>
                        <span>{m.stageTitle(t)}</span>
                        <Pic
                          icon={issues.some((x) => x.id === t.id) ? TriangleAlert : ChevronRight}
                          size={13}
                        />
                      </button>
                    )}
                    <i />
                    {closed && <span className="smallct79">{t.jobs.length}개</span>}
                    {!!t.jobs.length && view92 ? (
                      <StageRun84 unit={view92.unit} k={t.jobs[0].id} />
                    ) : (
                      !!t.jobs.length && (
                        <RunButton
                          kind="stage"
                          title={no + '단계 ' + m.stageTitle(t)}
                          job={t.jobs[0].id}
                        />
                      )
                    )}
                    {!trial && !!t.jobs.length && (
                      <Btn
                        icon={Plus}
                        size={15}
                        label={no + '단계 작업 추가'}
                        tip={no + '단계 끝에 작업 추가'}
                        className="adder80"
                        onClick={() => addJob(t.id)}
                      >
                        <span>작업 추가</span>
                      </Btn>
                    )}
                    {!!t.jobs.length && (
                      <Btn
                        icon={closed ? ChevronRight : ChevronDown}
                        label={no + '단계 ' + (closed ? '펼치기' : '접기')}
                        aria-expanded={!closed}
                        onClick={() => flip(t.id)}
                        size={15}
                      />
                    )}
                  </div>
                  {!closed && (
                    <>
                      <DropSlot drag={drag} s={t} before={t.jobs[0]?.id || ''} small />
                      {layouts.has(t.id) ? (
                        <Alternatives layout={layouts.get(t.id)} renderJob={(z) => renderJob(z, true)} />
                      ) : (
                        t.jobs.map((z) => renderJob(z))
                      )}
                      {!from && !t.jobs.length && !trial && (
                        <button
                          className="blank80"
                          aria-label="첫 작업 추가"
                          onClick={() => addJob(t.id)}
                        >
                          <Pic icon={CirclePlus} size={19} />
                          <b>첫 작업 추가</b>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )
            })}
            {!trial && (
              <button onClick={() => addStage()} className="append80">
                <Pic icon={Plus} size={16} />
                {f.stages.length ? '마지막에 단계 추가' : '첫 단계 추가'}
              </button>
            )}
          </div>
        </div>
      </div>
      <footer className="mapBar79">
        {view92 ? (
          <GuideFooter92 />
        ) : trial ? (
          <strong className="trialFoot80">
            <Pic icon={Play} size={14} />
            {trial.summary || '시험 중'}
          </strong>
        ) : (
          <Btn
            icon={Layers3}
            size={15}
            className="allScope79"
            kind="outline"
            onClick={() => select('root')}
          >
            절차 정보
          </Btn>
        )}
        {!trial && !!model?.count && <span className="previewCount81">시험 조회 {model.count}회</span>}
        <div className="keys79">
          <span>
            <Pic icon={ArrowDown} size={13} />
            순서
          </span>
          <span>
            <Pic icon={Link2} size={13} />
            데이터
          </span>
          <span>
            <Pic icon={GitBranch} size={13} />
            조건
          </span>
        </div>
        <span className="end79" />
        <div className="zoom79">
          <Btn icon={Minus} label="축소" size={15} disabled={zoom <= 0.7} onClick={() => inc(-0.1)} />
          <button
            onClick={() => setZoom(1)}
            aria-label={Math.round(zoom * 100) + '% · 원래 크기로'}
            title="원래 크기로"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Btn icon={Plus} label="확대" size={15} disabled={zoom >= 1.6} onClick={() => inc(0.1)} />
        </div>
      </footer>
    </section>
  )
}
