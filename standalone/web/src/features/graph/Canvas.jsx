import { FreeCanvas100 } from '../canvas100/Canvas100.jsx'
import { DesignHint99 } from './Gestures99.jsx'
import { routeLayouts } from '../../domain/graph/paths97.js'
import { RouteMap98 } from './RouteMap98.jsx'
import { Connections } from './Connections.jsx'
import { InteractiveRoutes } from './RouteGrid.jsx'
import { RunStageButton } from './RunButtons.jsx'
import { JobCard, NameHere, DropSlot, jobIssues } from './JobCard.jsx'
import { ReplayExplanation } from '../simulation/Playback.jsx'
import { useContinuity, useStageTracking } from '../../shared/continuity.js'
import { ViewButtons, GuideFooter } from './Details.jsx'
import { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react'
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
  Check,
  Link2,
  GitBranch,
  Workflow,
  Table2,
  ArrowDown,
  Plus,
  Minus,
  Search,
  X,
  Layers3,
  LocateFixed,
  MoveHorizontal,
  CirclePlus,
  Play,
} from 'lucide-react'
import { Pic, Btn, cx } from '../../shared/GraphControls.jsx'
import { useFlow } from '../../shared/FlowContext.jsx'
import * as m from '../../domain/graph/editor.js'
import { useSize } from '../../shared/WorkspaceUI.jsx'
import { RunButton, WireBar, Wires, Alternatives } from './Wires.jsx'

function useAnchor(ref, flag, token, enabled = true) {
  useLayoutEffect(() => {
    if (!enabled || !flag) return
    const anchor = ref.current?.querySelector('[data-' + flag + '="true"]')
    if (!anchor) return
    const box = ref.current,
      b = box.getBoundingClientRect(),
      a = anchor.getBoundingClientRect()
    // A side-panel action must not move a task already visible on the graph.
    if (flag === 'anchor' && a.top >= b.top && a.bottom <= b.bottom) {
      if (a.width <= b.width && (a.left < b.left - 1 || a.right > b.right + 1))
        box.scrollBy({ left: a.left - b.left - (b.width - a.width) / 2 })
      return
    }
    const margin = Math.min(flag === 'anchor' ? 64 : 50, b.height * 0.17)
    if (a.top < b.top + margin || a.bottom > b.bottom - margin) {
      anchor.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  }, [token, enabled, flag])
}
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
function TreeButton() {
  const { publishedView, wide, narrow, popup, rail, pop, openRail } = useFlow()

  return publishedView
    ? publishedView.openTree && (
        <Btn icon={PanelLeft} label="절차 구성 보기" onClick={publishedView.openTree} />
      )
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
      )
}

function locateText(unit, trial, f, j, stage) {
  if (unit) return '현재 ' + unit.p.byId.get(unit.activeKey)?.no
  if (trial?.active) return '현재 ' + f.byJob[trial.active].no
  return j ? '선택 ' + j.no : f.byStage[stage.id].no + '단계'
}
function LocateButton({ highlight }) {
  const { publishedView, trial, j, f, stage } = useFlow()
  const runUnit = publishedView?.unit
  const locateRun =
    !publishedView?.reader && (runUnit?.motion || runUnit?.packet?.waiting || runUnit?.packet?.inputKey)

  return (
    (j || stage || trial?.active) && (
      <Btn
        className="jump79"
        icon={LocateFixed}
        tip={locateRun ? '현재 작업으로 이동' : '선택 위치로 이동'}
        onClick={locateRun ? runUnit.returnToRun : highlight}
        size={15}
      >
        <span>{locateText(locateRun ? runUnit : null, trial, f, j, stage)}</span>
      </Btn>
    )
  )
}

function MapToolbar({ tracker, openList, toggleList, highlight }) {
  const {
    publishedView,
    trial,
    phone,
    pop,
    f,
    wide,
    focusMap,
    panel,
    openPanel,
    wire,
    design,
    workbench,
    def,
    guard,
    free,
  } = useFlow()
  if (wire) return <WireBar />
  const tabs = !trial && workbench && def?.canvas100?.view === 'data'
  const tracking = f.stages[tracker]
  const showStage = tracking && f.stages.length >= 6
  return (
    <header className={cx('pane79', showStage && 'tracking92', tabs && 'paneTabs114')}>
      <TreeButton />
      {tabs ? (
        <nav className="graphTabs114" aria-label="초안 보기">
          <button
            type="button"
            onClick={() => {
              if (free?.check() || design?.checkForm()) return
              guard(() => workbench.toggle(true))
            }}
          >
            <GitBranch size={15} />
            데이터 흐름
          </button>
          <span aria-current="page">
            <Workflow size={15} />
            전체 그래프
          </span>
        </nav>
      ) : (
        !publishedView?.cardIndex114 && <h2>GSOP 작업 흐름</h2>
      )}
      {showStage && (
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
      {design?.enabled && !design.drag && (
        <Btn
          icon={GitBranch}
          size={15}
          className="see98"
          aria-pressed={design.mode === 'preview'}
          label="경로 미리보기"
          onClick={() => (design.mode === 'preview' ? design.close() : design.preview())}
        >
          <span>경로 미리보기</span>
        </Btn>
      )}
      {!design?.drag && <LocateButton highlight={highlight} />}
      <span className="divider79" />
      {publishedView && <ViewButtons />}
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
      {!wide && !publishedView && (
        <Btn
          icon={PanelRight}
          label={panel ? '설정 패널 닫기' : '설정 패널 열기'}
          onClick={() => openPanel(!panel)}
        />
      )}
    </header>
  )
}

function Fit98({ box, width }) {
  const { zoom, setZoom, wide, focusMap, f } = useFlow()
  const [show, visible] = useState(false)
  const find = () => {
    const c = box.current,
      el = c?.querySelector('.lanes98')
    if (!el) return
    const n = Number(el.dataset.columns),
      min = parseFloat(el.style.getPropertyValue('--min98'))
    const pad = parseFloat(getComputedStyle(el.parentElement).paddingLeft) * 2 || 0
    const scale = Math.min(1, Math.floor(((c.clientWidth - 3) * 100) / (min + pad)) / 100)
    return { c, el, n, scale }
  }
  useLayoutEffect(() => {
    const q = find()
    visible(!!q && (q.n >= 4 || q.c.scrollWidth > q.c.clientWidth + 3))
  }, [width, zoom, wide, f])
  if (!show) return null
  const size = () => {
    const q = find()
    if (!q) return
    setZoom(Math.max(0.2, q.scale))
    q.c.scrollLeft = 0
  }
  const fit = () => {
    const q = find()
    if (!q) return
    if (q.scale < 0.7 && !wide) {
      focusMap(true)
      requestAnimationFrame(() => requestAnimationFrame(size))
    } else size()
  }
  return (
    <Btn
      icon={MoveHorizontal}
      size={15}
      label="흐름 폭 맞춤"
      className="fit98"
      tip="좌우 폭에 맞게 조정"
      onClick={fit}
    >
      <span>폭 맞춤</span>
    </Btn>
  )
}
function MapFooter({ box, width }) {
  const { publishedView, trial, select, model, zoom, setZoom, design } = useFlow()
  const inc = (n) => setZoom((x) => Math.max(0.7, Math.min(1.6, Math.round((x + n) * 10) / 10)))

  return (
    <footer className="mapBar79">
      {publishedView ? (
        <GuideFooter />
      ) : trial ? (
        <strong className="trialFoot80">
          <Pic icon={Play} size={14} />
          {trial.summary || '실행 중'}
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
      {!trial && !!model?.count && <span className="previewCount81">API 호출 {model.count}회</span>}
      {design?.note && !trial && (
        <button
          type="button"
          role="status"
          aria-label="안내 닫기"
          onClick={() => design.msg('')}
          className="note98"
        >
          {design.note}
        </button>
      )}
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
      <Fit98 box={box} width={width} />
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
  )
}

function StageHeading({ entry, closed, chooseHere, flip }) {
  const { stage, id, rename, nameHere, issues, publishedView, trial, addJob } = useFlow()
  const { stage: t, no } = entry
  const active = stage === t
  return (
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
          <Pic icon={issues.some((x) => x.id === t.id) ? TriangleAlert : ChevronRight} size={13} />
        </button>
      )}
      <i />
      {closed && <span className="smallct79">{t.jobs.length}개</span>}
      {!!t.jobs.length && publishedView ? (
        <RunStageButton unit={publishedView.unit} k={t.jobs[0].id} />
      ) : (
        !!t.jobs.length && (
          <RunButton kind="stage" title={no + '단계 ' + m.stageTitle(t)} job={t.jobs[0].id} />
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
  )
}

// Only one-line, direct hand-offs have a predictable footprint. The API
// component checks its actual summary before the browser can skip it.
// The 600px board breakpoint reserves room for 14 full-width characters
// after the grip, icon, sequence number, status and play controls.
function simpleRow(job) {
  const { node } = job.step
  return (
    job.apis.length <= 1 &&
    !node.requested_outputs?.length &&
    !node.review_source &&
    !node.route &&
    job.route.mode === 'next' &&
    job.incoming.length < 2 &&
    m.jobTitle(job).length <= 14
  )
}

function stageRows(flow, stage) {
  if (flow.publishedView || flow.wire || flow.zoom !== 1 || flow.rename || flow.fold.size) return
  const rows = stage.jobs
  if (!rows.length || !rows.every(simpleRow)) return
  const next = flow.f.byJob[rows.at(-1).exits[0]?.to]?.job
  if (next?.incoming.length !== 1) return
  const plans = rows.filter((job) => job.apis.length).length
  if (plans && (!flow.editorPreview || flow.trial)) return
  return { rows: rows.length, plans }
}

function StageCluster({ entry, visible, distant, layout, drag, flip, chooseHere, renderJob }) {
  const flow = useFlow()
  const { trial, fold, addJob } = flow
  const t = entry.stage
  const from = drag.from
  const closed = fold.has(t.id) && !from
  const size = distant && !from && !closed ? stageRows(flow, t) : undefined
  return (
    <div
      className={cx('cluster79', size && (size.plans ? 'planStage79' : 'linearStage79'))}
      style={size && { '--rows': size.rows, '--plans': size.plans }}
      data-stage92={t.id}
      data-visible92={visible || undefined}
    >
      <StageHeading entry={entry} closed={closed} chooseHere={chooseHere} flip={flip} />
      {!closed && (
        <>
          <DropSlot drag={drag} s={t} before={t.jobs[0]?.id || ''} small />
          {layout?.kind ? (
            <InteractiveRoutes layout={layout} renderJob={(z) => renderJob(z, true)} />
          ) : layout ? (
            <Alternatives layout={layout} renderJob={(z) => renderJob(z, true)} />
          ) : (
            t.jobs.map((z) => renderJob(z))
          )}
          {!from && !t.jobs.length && !trial && (
            <button className="blank80" aria-label="첫 작업 추가" onClick={() => addJob(t.id)}>
              <Pic icon={CirclePlus} size={19} />
              <b>첫 작업 추가</b>
            </button>
          )}
        </>
      )}
    </div>
  )
}
function useMapPosition(box, expand) {
  const { publishedView, jump, wide, zoom, panel, rail, memoryKey, fold, stage } = useFlow()
  const runUnit = publishedView?.unit
  // Keep the confirmed status visible in the inspector. Let the explanation
  // own passive scrolling while it has a readable result to describe.
  const explained =
    runUnit?.target &&
    runUnit.completed?.length &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const followStatus =
    !runUnit ||
    publishedView.reader ||
    !!runUnit.io ||
    (runUnit.followProgress.current && (!explained || runUnit.runPosition > 0))
  useAnchor(
    box,
    'anchor',
    [
      jump,
      fold.has(stage?.id),
      wide,
      zoom,
      panel,
      expand,
      rail,
      runUnit?.io?.id,
      runUnit?.runPosition,
    ].join('-'),
    followStatus,
  )
  useContinuity(box, memoryKey, publishedView ? 'read' : 'edit', zoom)
}
// Resize updates belong to the frame. The stage tree is its child, so an
// initial width measurement does not rebuild every job and API card.

function MapFrame({ box, toolbar, expand, keptCount, children, tools100, bar100, canvasWidth }) {
  const { publishedView, executionUnit, zoom, fold, wide, panel } = useFlow()
  const [measuredWidth] = useSize(canvasWidth === undefined ? box : null)
  const width = canvasWidth ?? measuredWidth
  const runUnit = publishedView?.unit || executionUnit
  const heldJob = () => {
    if (runUnit?.busy && !publishedView?.reader) runUnit.followProgress.current = false
  }

  return (
    <section
      className="board79 unified92 quickGraph84"
      data-view92={publishedView ? 'read' : 'edit'}
      data-layout92={width / zoom < 490 ? 'stack' : width / zoom < 755 ? 'compact' : 'full'}
      aria-label="작업 흐름"
      data-executing93={runUnit?.busy || undefined}
      onWheelCapture={heldJob}
      onTouchMoveCapture={heldJob}
      onPointerDownCapture={(e) => {
        if (e.target === box.current) heldJob()
      }}
      onKeyDownCapture={(e) => {
        if (['Home', 'End', 'PageDown', 'PageUp', 'ArrowUp', 'ArrowDown'].includes(e.key)) heldJob()
      }}
    >
      {toolbar}
      {tools100 || <DesignHint99 />}
      <ReplayExplanation
        container={box}
        unit={runUnit}
        reader={publishedView?.reader}
        layout={[width, zoom, expand, fold.size, wide, keptCount, panel].join('-')}
      />
      {children}
      {bar100 || <MapFooter box={box} width={width} />}
    </section>
  )
}

export function MapEditor() {
  const c = useFlow()
  if (c.free || c.publishedView) return <FreeCanvas100 Toolbar={MapToolbar} Frame={MapFrame} />
  return <Classic99 />
}
function Classic99() {
  const context98 = useFlow()
  const {
    f,
    stage,
    select,
    j,
    addStage,
    phone,
    wide,
    panel,
    fold,
    setFold,
    trial,
    jump,
    to,
    zoom,
    wire,
    publishedView,
  } = useFlow()
  const [expand, setExpand] = useState(true)
  const [kept, keep] = useState([])
  const openList = expand || kept.length > 0
  const toggleList = () => {
    setExpand(!openList)
    keep([])
  }
  useEffect(() => {
    keep((previous) => (previous.length ? [] : previous))
  }, [jump, trial?.status])
  const [from, grab] = useState(''),
    [over, point] = useState(null)
  const clear = () => {
    grab('')
    point(null)
  }
  const drag = { from, grab, over, point, clear }
  const box = useRef()
  const [tracker, showTracker] = useState(0)
  useStageTracking(box, f.stages.length, showTracker, true)
  // Only skip layout well outside the active viewport. A standard open
  // stage is taller than 120px at 100% zoom; keep a viewport on either side.
  const horizon = Math.ceil(window.innerHeight / 120) + 1
  const tracking = f.stages[tracker]
  useEffect(() => {
    if (f.stages.length >= 6 && tracking) publishedView?.onStage?.(tracking.stage.id)
  }, [tracking?.stage.id, f.stages.length])
  const { layouts, splits, merged } = useMemo(
    () => (from ? { layouts: new Map(), splits: new Set(), merged: new Set() } : routeLayouts(f)),
    [f, from],
  )
  const renderJob = (z, inLane = false) => (
    <JobCard
      key={z.id}
      z={z}
      drag={drag}
      expand={expand || kept.includes(z.id)}
      chooseHere={chooseHere}
      split={splits.has(z.id)}
      inLane={inLane}
      joined={
        merged.has(z.id) && ![...layouts.values()].some((l) => l.join === z && fold.has(l.stage?.id))
      }
    />
  )
  const origin = useRef(null)
  function chooseHere(event, key) {
    if (publishedView || phone || wide || !panel) {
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
    if (publishedView?.unit) publishedView.unit.followProgress.current = true
    if (stage && fold.has(stage.id)) flip(stage.id)
    if (trial?.active) select(trial.active, 'main', false)
    else to((n) => n + 1)
  }
  useMapPosition(box, expand)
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
    <MapFrame
      box={box}
      expand={expand}
      keptCount={kept.length}
      toolbar={
        <MapToolbar tracker={tracker} openList={openList} toggleList={toggleList} highlight={highlight} />
      }
    >
      <div
        className="canvas79"
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="단계와 작업"
        onDragOver={scroll}
      >
        <div className="map79" style={{ zoom }}>
          {context98.supported && f.jobs.length ? (
            <RouteMap98
              flow={context98}
              tracker={tracker}
              flip={flip}
              heading={(entry, closed) => <StageHeading {...{ entry, closed, chooseHere, flip }} />}
              renderJob={(z) => (
                <JobCard
                  key={z.id}
                  z={z}
                  drag={drag}
                  expand={expand || kept.includes(z.id)}
                  chooseHere={chooseHere}
                  split
                  inLane
                  joined
                />
              )}
            />
          ) : (
            <div className={cx('mapInner79', wire && 'connecting81', merged.size > 0 && 'hasRoutes97')}>
              {merged.size > 0 && <Connections layouts={layouts} trace={trial} fold={fold} zoom={zoom} />}
              <Wires canvas={box} dragging={from} />
              {f.stages.map((entry, index) => (
                <StageCluster
                  key={entry.stage.id}
                  entry={entry}
                  visible={index === tracker}
                  distant={Math.abs(index - tracker) > horizon}
                  layout={layouts.get(entry.stage.id)}
                  drag={drag}
                  flip={flip}
                  chooseHere={chooseHere}
                  renderJob={renderJob}
                />
              ))}
              {!trial && (
                <button onClick={() => addStage()} className="append80">
                  <Pic icon={Plus} size={16} />
                  {f.stages.length ? '마지막에 단계 추가' : '첫 단계 추가'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </MapFrame>
  )
}
