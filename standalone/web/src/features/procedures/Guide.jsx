import { reviewSources, apiRef } from '../../domain/reviewRefs.js'
import { graph as project100 } from '../../domain/graph/editor.js'
import { useGuidePath100, PathSwitch100, GuideExit100 } from '../canvas100/Outline100.jsx'
import { Comparison, firstPair } from './Compare.jsx'
import { DeleteProcedure, DeletionNotice, useProcedureDeletion } from './DeleteProcedure.jsx'
import { Columns2 } from 'lucide-react'
import { prepareStudio } from './StudioEntry.jsx'
import { loadPublication } from '../execution/session.js'
import { useLoad, Wait } from '../../shared/ActionUI.jsx'
import { createPortal } from 'react-dom'
import { ProcedureOverview } from './Overview.jsx'
import { useActivity, rememberEdit, readActivity, clearActivity } from '../../shared/activity.js'
import { PanelHeading, GroupTitle, PanelFold } from '../../shared/PanelSections.jsx'
import { DataInspector } from '../../shared/dataflow/Inspector.jsx'
import { ProcedureRunPanel } from '../execution/WholePanel.jsx'
import { useGraphRun, RunPanel } from '../execution/RunControls.jsx'
import { OutcomeStatus } from '../../shared/dataflow/Outcome.jsx'
import { PathContext } from '../knowledge/Clarity.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CodeXml,
  Copy,
  CheckCircle2,
  FilePenLine,
  FoldVertical,
  History,
  Layers,
  Network,
  X,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  UnfoldVertical,
} from 'lucide-react'
import { Field, Message, useAction } from '../../shared/ActionUI.jsx'
import { assertVersion } from '../../domain/graph/actions.js'
import {
  blocks,
  categories,
  currentJob,
  date,
  filterProcedures,
  findText,
  kind,
  modes,
  statusName,
} from '../../domain/graph/model.js'
import {
  CheckLine,
  Empty,
  Facts,
  Favorite,
  Icon,
  JobIcon,
  Modal,
  ProcIcon,
  Purpose,
  SearchBox,
  Select,
  Tabs,
  useMedia,
  useWork,
} from '../../shared/WorkspaceUI.jsx'
import { BindingList, Endpoint } from '../knowledge/Flow.jsx'
import TaskFlow from './TaskFlow.jsx'
import { PublishedGraph } from './PublishedGraph.jsx'
import { recalledJob, canvasKey, recallPosition } from '../../shared/continuity.js'
import { outcomeTitle } from '../../domain/graph/routing.js'
import { taskLinks } from '../../domain/graph/taskLinks.js'

function Index({ proc, pick, table, selectOpen, activity, setBranch }) {
  const { data, pins, initial, launch, register, refresh, loading, panel, route } = useWork()
  const [openId, fold] = useState(null)
  const narrowDesktop = useMedia('(min-width:960px) and (max-width:1139px)')
  const systems = data.managed_systems
  const live = data.ongoing
  const inProgress = useMemo(() => {
    const ids = new Set(live.keys())
    for (const [id, mode] of activity) if (mode === 'live') ids.add(id)
    return ids
  }, [live, activity])
  const [filter, set] = useState({ query: '', category: '', system: '', pinned: false })
  const [more, toggle] = useState(false),
    [sort, sortBy] = useState(false)
  const update = (patch) => set({ ...filter, ...patch })
  const items = useMemo(() => {
    const list = filterProcedures(data.workflows, filter).filter(
      (p) => (!filter.pinned || pins.includes('proc:' + p.id)) && (!filter.live || inProgress.has(p.id)),
    )
    // A withdrawn publication is absent from the catalog but its existing
    // runs must remain reachable, including on a narrow screen.
    for (const [id, runs] of live) {
      if (data.byId.has(id) || filter.category || filter.pinned) continue
      const first = runs[0]
      if (filter.system && filter.system !== first.system_id) continue
      if (findText(filter.query, first.name, first.system_id))
        list.push({ id, name: first.name, system_id: first.system_id, withdrawn: true })
    }
    return list.sort(
      (a, b) =>
        Number(inProgress.has(b.id)) - Number(inProgress.has(a.id)) ||
        (sort ? a.name.localeCompare(b.name, 'ko') : 0),
    )
  }, [data, pins, filter, sort, inProgress])
  const list = useRef()
  useEffect(() => {
    if (openId && openId === proc?.id)
      list.current?.querySelector('.jobRow[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [openId, proc?.id])
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [proc?.id])
  return (
    <aside className="library library97" aria-label="업무 절차 목록">
      {route.list && !route.id && (
        <div className="procedureLinkHelp" role="status">
          <b>요청한 절차를 열 수 없습니다.</b>
          게시 상태와 조회 권한을 확인하거나 목록에서 다른 절차를 선택하세요.
        </div>
      )}
      <div className="row">
        <SearchBox
          primary
          shortHint={narrowDesktop ? '검색' : ''}
          value={filter.query}
          change={(query) => update({ query })}
        />
        <Icon
          label="절차 목록 필터"
          aria-expanded={more}
          className="outline"
          onClick={() => toggle(!more)}
        >
          <SlidersHorizontal size={15} />
        </Icon>
      </div>
      {more && (
        <div className="row">
          <Select
            label="시스템"
            value={filter.system}
            change={(system) => update({ system })}
            options={[['', '전체 시스템'], ...data.systems.map((id) => [id, id])]}
          />
        </div>
      )}
      <Tabs
        value={filter.category}
        change={(category) => update({ category })}
        label="절차 목적"
        items={[['', '전체'], ...Object.entries(categories)]}
      />
      <div className="row libraryCount">
        <span>절차 {items.length}개</span>
        {(inProgress.size > 0 || filter.live) && (
          <button
            className="onlyLive"
            aria-pressed={!!filter.live}
            onClick={() => update({ live: !filter.live })}
          >
            진행 중 {inProgress.size}
          </button>
        )}
        <div className="grow" />
        <button
          type="button"
          className="star94"
          aria-label="즐겨찾기만 표시"
          title="즐겨찾기만 표시"
          aria-pressed={filter.pinned}
          onClick={() => update({ pinned: !filter.pinned })}
        >
          <Star size={14} fill={filter.pinned ? 'currentColor' : 'none'} />
        </button>
        <button onClick={() => sortBy(!sort)}>
          <ArrowRight size={13} />
          {sort ? '이름순' : '게시순'}
        </button>
      </div>
      <div className="indexRows" ref={list}>
        {items.map((item) => {
          const runs = live.get(item.id)
          const first = runs?.[0]
          const current = item.id === proc?.id && !item.withdrawn
          const expanded = current && openId === item.id
          return (
            <div className={'procEntry94' + (current ? ' here94' : '')} key={item.id}>
              <div className="listRow97">
                <button
                  className="jump"
                  title={first ? item.name + ' · 현재 작업 열기' : item.name}
                  aria-current={proc?.id === item.id ? 'true' : undefined}
                  onClick={() => {
                    if (!current) fold(null)
                    item.withdrawn ? selectOpen(runs) : pick(item)
                  }}
                >
                  {item.withdrawn ? (
                    <span className="mark">
                      <Layers size={16} />
                    </span>
                  ) : (
                    <ProcIcon proc={item} />
                  )}
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {item.system_id}
                      {item.withdrawn && ' · 게시 중지'}
                      {activity.has(item.id) ? (
                        <span className="liveLabel">
                          {activity.get(item.id) === 'trial'
                            ? first
                              ? '수행 중 · 초안 실행'
                              : '초안 실행 중'
                            : '수행 중'}
                        </span>
                      ) : first ? (
                        <span className="liveLabel">
                          {runs.length > 1
                            ? '진행 중 ' + runs.length + '건'
                            : liveCaption(first) + ' · ' + first.completed + ' / ' + first.total}
                        </span>
                      ) : (
                        ' · ' + operations100(item)
                      )}
                    </small>
                  </span>
                  {pins.includes('proc:' + item.id) && (
                    <Star className="star" size={14} fill="currentColor" />
                  )}
                </button>
                {current && (
                  <button
                    type="button"
                    className="expand97"
                    aria-expanded={expanded}
                    aria-controls="outline97"
                    aria-label={item.name + ' 단계와 작업 ' + (expanded ? '접기' : '펼치기')}
                    title={expanded ? '절차 구성 접기' : '단계와 작업 펼치기'}
                    onClick={() => fold(expanded ? null : item.id)}
                  >
                    {expanded ? (
                      <ChevronDown size={17} aria-hidden />
                    ) : (
                      <ChevronRight size={17} aria-hidden />
                    )}
                  </button>
                )}
              </div>
              {current && (
                <div id="outline97" className="outlineSlot94" hidden={!expanded} ref={setBranch} />
              )}
            </div>
          )
        })}
        {!items.length && (
          <Empty
            title="검색된 절차가 없습니다"
            action={
              <button
                className="link"
                onClick={() => set({ query: '', category: '', system: '', pinned: false })}
              >
                필터 초기화
              </button>
            }
          />
        )}
      </div>
      <div className="libraryTools">
        <button
          className="btn plain"
          aria-keyshortcuts="Control+k Meta+k"
          onClick={() => panel('finder')}
        >
          <Search size={15} />
          전체 검색 <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <span className="grow" />
        <Icon label="표 보기" onClick={table}>
          <Table2 size={16} />
        </Icon>
        <Icon label="새로고침" onClick={() => refresh()} disabled={loading}>
          <RefreshCw size={15} />
        </Icon>
      </div>
      {systems.length > 0 && (
        <div className="guideFoot">
          <button
            className="btn plain"
            onClick={() =>
              launch({
                kind: 'drafts',
                systemId: systems.includes(initial.system) ? initial.system : systems[0],
              })
            }
          >
            <FilePenLine size={15} />
            저장한 초안
          </button>
          <button className="btn" onClick={register}>
            <Plus size={15} />
            절차 등록
          </button>
        </div>
      )}
    </aside>
  )
}

function Dependencies({ job, pick, proc }) {
  if (job.outcomes?.length === 0)
    return (
      <div className="chips">
        <b>절차 종료</b>이 작업에서 마칩니다.
      </div>
    )
  if (job.outcomes)
    return (
      <div className="chips" aria-label="실행 조건">
        <b>실행 조건</b>
        {job.outcomes.map(({ via, to, rule, caption, transfers }, i) => {
          const next = to && proc.byId.get(to)
          const label =
            outcomeTitle({ via, rule, caption }) +
            (transfers?.[0]?.hint?.total > 1 ? ' · ' + transfers[0].scope : '') +
            ' → '
          return next ? (
            <button type="button" className="link" key={i} onClick={() => pick(next)}>
              {label}
              {next.no} {next.name}
              <ChevronRight size={12} />
            </button>
          ) : (
            <span key={i}>{label}여기서 종료</span>
          )
        })}
        {job.local_result && <span>이 작업에서만 확인</span>}
      </div>
    )
  const refs = job.requires.filter((prior) => !job.sources.some((source) => source.from === prior))
  return (
    <>
      {!!refs.length && (
        <div className="chips">
          <b>먼저 완료</b>
          {refs.map((prior) => (
            <button key={prior.id} className="link" onClick={() => pick(prior)}>
              {prior.no} {prior.name}
              <ChevronRight size={12} />
            </button>
          ))}
        </div>
      )}
      {!!job.next.length && (
        <div className="chips">
          <b>완료 후 진행</b>
          {job.next.map((next) => (
            <button key={next.id} className="link" onClick={() => pick(next)}>
              {next.no} {next.name}
              <ChevronRight size={12} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

function Structure({ proc, job, pick, reader, peers, stageId, active, copy, navigate, available }) {
  const current = currentJob(proc, active)
  const [fold, setFold] = useState(
    () =>
      new Set(
        proc.stages
          .slice(3)
          .filter((s) => s.id !== job?.stageId)
          .map((s) => s.id),
      ),
  )
  const [find, show] = useState(false),
    [query, setQuery] = useState('')
  const tree = useRef()
  useEffect(() => {
    if (!job) return
    setFold((prev) => {
      const next = new Set(prev)
      next.delete(job.stageId)
      return next
    })
  }, [job?.id])
  useEffect(() => {
    const target =
      job && (job.stageId === stageId || proc.stages.length < 6)
        ? '[aria-current]'
        : '.stage.current .stageTitle'
    const list = tree.current
    if (!list || query || list.closest('[hidden]')) return
    list.querySelector(target)?.scrollIntoView({ block: 'nearest' })
  }, [job?.id, job && proc.stages.length < 6 ? null : stageId, job ? fold : null, query])
  const matches = proc.stages
    .map((stage) => ({
      ...stage,
      jobs: stage.jobs.filter((j) =>
        findText(
          query,
          stage.name,
          j.name,
          j.no,
          j.op?.name,
          j.op?.path,
          ...(j.uses || []).map((call) => call.op?.name),
        ),
      ),
    }))
    .filter((stage) => stage.jobs.length)
  return (
    <section className="structure" aria-label="절차 구성">
      <div className="row treeHead">
        <strong>절차 구성</strong>
        <small>{operations100(proc)}</small>
        <div className="grow" />
        <Icon
          label="단계·작업 검색"
          aria-expanded={find}
          onClick={() => {
            show(!find)
            setQuery('')
          }}
        >
          <Search size={16} />
        </Icon>
        <Icon
          label={fold.size ? '모든 단계 펼치기' : '모든 단계 접기'}
          onClick={() => setFold(fold.size ? new Set() : new Set(proc.stages.map((stage) => stage.id)))}
        >
          {fold.size ? <UnfoldVertical size={16} /> : <FoldVertical size={16} />}
        </Icon>
      </div>
      {find && <SearchBox value={query} change={setQuery} autoFocus placeholder="단계, 작업, API 검색" />}
      <div className="stageScroll" ref={tree}>
        {matches.map((stage) => {
          const expanded = stage.loose100 || !!query || !fold.has(stage.id)
          return (
            <div
              key={stage.id}
              className={
                'stage ' +
                ((proc.stages.length >= 6 ? stageId : (job?.stageId ?? stageId)) === stage.id
                  ? 'current'
                  : '')
              }
            >
              {!stage.loose100 && (
                <button
                  className="stageTitle"
                  aria-expanded={expanded}
                  onClick={() => {
                    if (query) {
                      setQuery('')
                      setFold(new Set(proc.stages.filter((s) => s.id !== stage.id).map((s) => s.id)))
                      return
                    }
                    const next = new Set(fold)
                    if (expanded) next.add(stage.id)
                    else next.delete(stage.id)
                    setFold(next)
                  }}
                >
                  <b>{String(stage.number).padStart(2, '0')}</b>
                  <span>{stage.name}</span>
                  {!expanded && <small>{stage.jobs.length}개</small>}
                  {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
              )}
              {expanded &&
                stage.jobs.map((item) => (
                  <button
                    key={item.id}
                    className="jobRow"
                    data-wire={peers.get(item.id)?.color}
                    aria-current={job === item ? 'step' : undefined}
                    disabled={!available(item)}
                    title={available(item) ? item.name : '이 작업의 결과가 도착하면 열 수 있습니다.'}
                    onClick={() => pick(item)}
                  >
                    <small>{item.no}</small>
                    <span>{item.name}</span>
                    <JobState
                      status={active?.job_states?.[item.id]}
                      other={active?.other?.has(item.id)}
                      current={item === current}
                    />
                  </button>
                ))}
            </div>
          )
        })}
        {!matches.length && <Empty title="단계나 작업을 찾을 수 없습니다" />}
      </div>
      <div className="guideFoot">
        <button className="btn plain" title="업무 지도의 연결 보기" onClick={navigate}>
          <Network size={15} />
          업무 연결
        </button>
        {copy && (
          <button className="btn plain" onClick={copy}>
            <Copy size={15} />
            절차 복제
          </button>
        )}
      </div>
    </section>
  )
}

function operations100(proc) {
  const n = new Set(proc.stages.filter((s) => !s.loose100).map((s) => s.group100 || s.id)).size
  return (n ? n + '단계 · ' : '') + '작업 ' + proc.jobs.length + '개'
}
function Reader({ proc, job, pick, close, busy, p, setReadTrace }) {
  const f = useMemo(() => (p ? project100(p, proc) : null), [p, proc])
  const route = useGuidePath100(f, setReadTrace)
  const { pathOnly, pathKeys } = route
  const present = (item) => !pathOnly || pathKeys.includes(item.id)
  const flat = !!p?.stages?.some((t) => t.loose100) || pathOnly
  const readable = proc.jobs.filter(present)
  const index = readable.indexOf(job)
  const prior = useRef(job.id)
  useEffect(() => {
    if (prior.current !== job.id && pathOnly && index < 0) route.path(false)
    prior.current = job.id
  }, [job.id])
  const { data, launch, resume } = useWork()
  const runs = data.ongoing.get(proc.id) || []
  const current = runs[0]
  // A secondary, one-operation-at-a-time path preserves input review, delegation and rechecks.
  // Scoped runs always stay on the graph. The primary full-run action is unchanged.
  function stepByStep() {
    if (current) return resume(current)
    launch({ kind: 'work', workflowId: proc.id, version: proc.version, systemId: proc.system_id })
  }
  const active = useRef()
  useEffect(() => {
    const item = active.current
    const area = item?.closest('.readerBody')
    if (area && item)
      area.scrollTop += item.getBoundingClientRect().top - area.getBoundingClientRect().top - 12
  }, [proc.id, proc.version, job.id])
  return (
    <section className="reader unitPanel84 reader92" id="reader92" aria-label="GSOP">
      <div className="readerHead92">
        <BookOpenText size={17} />
        <h2>GSOP 읽기</h2>
        <span>{index < 0 ? '경로 밖의 작업' : '작업 ' + (index + 1) + ' / ' + readable.length}</span>
        <button type="button" className="closeReader92" aria-label="GSOP 닫기" onClick={close}>
          <X size={17} />
        </button>
      </div>
      <div className="row readerBar">
        <Select
          label={flat ? '작업 이동' : '단계 이동'}
          value={flat ? (index < 0 ? '' : job?.id || '') : job?.stageId || ''}
          options={
            flat
              ? [
                  ...(index < 0 ? [['', '작업 이동']] : []),
                  ...readable.map((j) => [j.id, j.no + ' ' + j.name]),
                ]
              : proc.stages.map((s) => [s.id, s.number + '단계 · ' + s.name])
          }
          change={(id) =>
            id && pick(flat ? proc.byId.get(id) : proc.stages.find((s) => s.id === id).jobs[0], true)
          }
        />
        {runs.length <= 1 && !current?.unit84 && (
          <button type="button" className="btn plain stepReader96" disabled={busy} onClick={stepByStep}>
            {current && !current.can_write ? '회차 조회' : '한 작업씩 수행'}
          </button>
        )}
      </div>
      <PathSwitch100 route={route} />
      <div className="readerBody" tabIndex={0} aria-label="단계별 업무 지침" role="region">
        {proc.stages
          .filter((s) => s.jobs.some(present))
          .map((stage, i) => (
            <section key={stage.id} ref={stage.jobs[0] === job ? active : null}>
              {i === 0 && (
                <div className="guideIntro">
                  <small>
                    {proc.system_id} · {categories[proc.category]} · 게시 {proc.version}판
                    {modes[proc.mode] && ' · ' + modes[proc.mode]}
                    {proc.scope === 'factory'
                      ? ' · 공장 단위'
                      : proc.scope === 'system'
                        ? ' · 시스템 단위'
                        : ''}
                  </small>
                  {proc.description && <p>{proc.description}</p>}
                </div>
              )}
              {!stage.loose100 && (
                <h3>
                  {!flat && <span>{String(stage.number).padStart(2, '0')}</span>}
                  {stage.name}
                </h3>
              )}
              {stage.instructions && <p>{stage.instructions}</p>}
              {stage.jobs.filter(present).map((item) => (
                <article
                  key={item.id}
                  className={item === job ? 'reading' : ''}
                  ref={item === job && item !== stage.jobs[0] ? active : null}
                >
                  <button
                    className="readTitle"
                    aria-current={job === item ? 'step' : undefined}
                    title="그래프에서 이 작업 보기"
                    onClick={() => pick(item, true)}
                  >
                    {item.no} {item.name}
                    <ArrowUpRight size={15} />
                  </button>
                  <small>
                    {kind(item)} · {completionLabel(item)}
                    {item.uses
                      ? ' · ' + item.uses.map((c) => c.op?.name || '권한 제한').join(' → ')
                      : item.op && ' · ' + item.op.name + ' ' + item.op.version + '판'}
                  </small>
                  {item.instructions && <p>{item.instructions}</p>}
                  {item.sources.length > 0 && (
                    <div className="chips">
                      <b>입력 출처</b>
                      {[...new Set(item.sources.map((s) => s.from))].map((prior) => (
                        <button key={prior.id} className="link" onClick={() => pick(prior, true)}>
                          {prior.no} {prior.name}
                          <ChevronRight size={13} />
                        </button>
                      ))}
                    </div>
                  )}
                  <CheckLine job={item} />
                  {f?.byJob[item.id] ? (
                    <>
                      {item.local_result && <small>이 작업에서만 확인</small>}
                      <GuideExit100
                        route={route}
                        row={f.byJob[item.id]}
                        f={f}
                        visit={(key) => pick(proc.byId.get(key), true)}
                      />
                    </>
                  ) : (
                    <Dependencies proc={proc} job={item} pick={(j) => pick(j, true)} />
                  )}
                  {item.api && (
                    <details>
                      <summary>연결한 API · 입력과 결과</summary>
                      <BindingList job={item} pick={(j) => pick(j, true)} />
                    </details>
                  )}
                </article>
              ))}
            </section>
          ))}
      </div>
    </section>
  )
}

function Task({ proc, job, pick, close, selected, run }) {
  const { map, record, data, tools } = useWork()
  const [raw, showFields] = useState(false)
  const heading = useRef()
  useEffect(() => {
    const source = document.activeElement
    heading.current?.focus({ preventScroll: true })
    return () => {
      if (source?.isConnected) source.focus({ preventScroll: true })
    }
  }, [])
  const receivedItems = reviewSources(job)
    .map((r) => ({ r, received: proc.byId.get(r.job_id) }))
    .filter((x) => x.received)
  const readers = proc.jobs.flatMap((to) =>
    reviewSources(to)
      .filter((r) => r.job_id === job.id)
      .map((r) => ({ to, r })),
  )
  const current = proc.jobs.indexOf(job)
  const runs = data.history.filter((r) => r.workflow_id === proc.id && r.version === proc.version)
  const lookup = (item) => {
    if (item.ownerId === job.id) {
      document.getElementById('job-api-' + item.order)?.focus()
    } else pick(item)
  }
  return (
    <section className="task" aria-label="작업 안내">
      <PanelHeading
        type={selected ? (selected.pane === 'data' ? 'data' : 'path') : 'job'}
        tag={selected?.pane === 'data' ? '데이터 전달' : '작업 상세'}
        meta={job.no + ' · ' + job.stage}
        title={job.name}
        headRef={heading}
        close={close}
        closeLabel="닫기"
      />
      <div
        className="taskBody"
        key={[job.id, selected?.pane, selected?.to].join('.')}
        tabIndex={0}
        role="region"
        aria-label="작업 설명"
      >
        {selected && <PathContext {...{ proc, job, pick, selected }} />}
        {selected?.pane !== 'data' && (
          <section className="intent86">
            <Dependencies proc={proc} job={job} pick={lookup} />
          </section>
        )}
        {selected?.pane !== 'data' &&
          receivedItems.map(({ received, r }) => (
            <button type="button" key={apiRef(r)} className="showLink86" onClick={() => pick(received)}>
              <span>
                <b>{r.label || '조회 결과'}</b> · {received.no} {received.name}
                <small>
                  {r.whenMissing === 'note'
                    ? '결과가 없으면 확인 메모를 작성합니다.'
                    : r.whenMissing === 'skip'
                      ? '결과가 있는 경로에서만 확인합니다.'
                      : '함께 확인할 이전 결과'}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
        {selected?.pane !== 'data' &&
          readers.map(({ to, r }) => (
            <button type="button" className="showLink86" key={to.id + apiRef(r)} onClick={() => pick(to)}>
              <span>
                <b>{r.label || '조회 결과'}</b> · {to.no} {to.name} 담당자에게 표시
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
        {job.instructions && <p className="instructions">{job.instructions}</p>}
        <div className="jobFacts85">
          <JobIcon job={job} size={15} />
          <span>
            {kind(job)} · {completionLabel(job)}
            {!job.uses && job.op && ' · API ' + job.op.version + '판'}
          </span>
        </div>
        {selected?.pane !== 'data' && job.api && (
          <div className="miniPlan86">
            <GroupTitle>작업 내용</GroupTitle>
            {(job.uses || [job]).map((a, i) => (
              <div key={a.id}>
                <span>{i + 1}</span>
                <b>{a.op?.name || '연결한 API'}</b>
              </div>
            ))}
          </div>
        )}
        <details
          open={
            !job.api ||
            (selected?.pane === 'data' && !readers.some((j) => j.id === selected.to)) ||
            undefined
          }
          className="apiTech86"
        >
          <summary>
            <CodeXml size={15} />
            {job.api ? 'API 입력 · 결과 상세' : '관련 정보'}
            <ChevronDown size={15} />
          </summary>
          {job.api && (
            <GroupTitle
              action={
                <button
                  type="button"
                  className="link85"
                  aria-pressed={raw}
                  onClick={() => showFields(!raw)}
                >
                  <CodeXml size={15} />
                  필드명
                </button>
              }
            >
              API 입력과 결과
            </GroupTitle>
          )}
          {job.api ? (
            <ol className="c71-chain-list taskCalls">
              {(job.uses || [job]).map((call) => (
                <li key={call.id}>
                  {job.uses?.length > 1 && <span>{call.order}</span>}
                  <div>
                    {call.op && (
                      <button
                        className="taskEndpoint"
                        id={'job-api-' + (call.order || 1)}
                        onClick={() => tools(call.op, call, proc)}
                      >
                        <b>
                          {call.op.name} <ArrowUpRight size={14} />
                        </b>
                        <Endpoint op={call.op} />
                      </button>
                    )}
                    <BindingList job={call} proc={proc} pick={lookup} raw={raw} prerequisites={false} />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <BindingList job={job} pick={lookup} prerequisites={false} />
          )}
        </details>
        {selected?.pane === 'data' && (
          <PanelFold
            label="다음 경로"
            value={job.outcomes?.length ? job.outcomes.length + '개 조건' : ''}
            className="otherPaths85"
          >
            <Dependencies proc={proc} job={job} pick={lookup} />
          </PanelFold>
        )}
        <CheckLine job={job} />
        {!!runs.length && (
          <button className="recordLink" onClick={() => record(runs[0].id, job.id)}>
            <History size={14} />
            <span>최근 실행 · {date(runs[0].created_at)}</span>
            <OutcomeStatus run={runs[0]} />
            <ChevronRight size={14} />
          </button>
        )}
        <div className="row taskMeta">
          <span>등록 순서</span>
          <span className="grow" />
          <Icon
            label="이전 작업"
            className="outline"
            disabled={!current}
            onClick={() => lookup(proc.jobs[current - 1])}
          >
            <ChevronLeft size={15} />
          </Icon>
          <small>
            작업 {current + 1} / {proc.jobs.length}
          </small>
          <Icon
            label="다음 작업"
            className="outline"
            disabled={current === proc.jobs.length - 1}
            onClick={() => lookup(proc.jobs[current + 1])}
          >
            <ChevronRight size={15} />
          </Icon>
        </div>
      </div>
      <footer className="taskFoot">
        <button className="link" onClick={() => map('connections', proc, job)}>
          <Network size={14} />
          연결 근거
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={run}>
          <Play size={15} />
          작업 실행
        </button>
      </footer>
    </section>
  )
}

function CopyProcedure({ proc, dismiss }) {
  const { bridge, locks, launch } = useWork()
  const [name, setName] = useState(proc.name + ' 복사본')
  const request = useAction(locks)
  function close() {
    if (locks.pending) return
    dismiss()
  }
  async function copy(event) {
    event.preventDefault()
    if (!name.trim()) return
    const result = await request.run(async () => {
      const target = { system_id: proc.system_id, workflow_id: proc.id }
      const { workflow } = await bridge.inspect('state', target)
      assertVersion(workflow, { workflowId: proc.id, systemId: proc.system_id, version: proc.version })
      return bridge.submit({
        ...target,
        action: 'copy_workflow',
        name: name.trim(),
        version: proc.version,
        expected_revision: workflow.revision,
      })
    })
    if (!result?.workflow_id) return
    close()
    launch({ kind: 'edit', systemId: proc.system_id, workflowId: result.workflow_id })
  }
  const multiple = proc.jobs.find((job) => job.uses?.length > 1)
  if (multiple)
    return (
      <Modal title="절차 복제" close={close}>
        <div className="aStack">
          <p>
            ‘{multiple.name}’ 작업에 API가 여러 개 연결되어 이 판은 복제할 수 없습니다. 원본은 계속
            실행하고 편집할 수 있습니다.
          </p>
          <p>새 절차에서는 작업마다 API를 하나씩 연결하세요.</p>
          <div className="row">
            <div className="grow" />
            <button className="btn primary" type="button" onClick={close}>
              확인
            </button>
          </div>
        </div>
      </Modal>
    )
  return (
    <Modal title="절차 복제" close={close}>
      <form className="aStack" onSubmit={copy}>
        <p>
          {proc.system_id}에 게시된 {proc.version}판의 단계, 작업과 API 연결을 새 초안에 복사합니다. 실행
          기록은 원본에 남습니다.
        </p>
        <Field label="새 절차 이름" value={name} change={setName} autoFocus disabled={request.pending} />
        <Message state={request} />
        <div className="row">
          <div className="grow" />
          <button className="btn" type="button" onClick={close} disabled={request.pending}>
            취소
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={request.pending || !name.trim() || name.trim() === proc.name}
          >
            복제하고 편집
          </button>
        </div>
      </form>
    </Modal>
  )
}

function completionLabel(job) {
  if (!job.uses) return blocks[job.block]
  return job.human_confirmation !== false ? '담당자 확인' : '조회 후 진행'
}

function liveCaption(run) {
  if (run.verdict?.held) return run.verdict.label + ' · 인계 대기'
  if (run.review) return '재검토 필요'
  if (run.completed + (run.handled || 0) === run.total) return '마무리 대기'
  return '진행 중'
}

function Progress({ runs, proc, selectOpen }) {
  if (!runs?.length) return null
  if (runs.length > 1)
    return (
      <div className="liveStrip">
        <strong className="liveLabel">진행 중 {runs.length}건</strong>
        <span>이어서 수행할 회차를 선택하세요.</span>
      </div>
    )
  const run = runs[0]
  const current = currentJob(proc, run)
  const same = run.published && !!proc
  const total = run.pathTotal ?? run.total
  return (
    <div className="liveStrip" aria-label="진행 상황" role="group">
      <strong className="liveLabel">{liveCaption(run)}</strong>
      {total > 0 && <progress value={run.completed} max={total} aria-label="완료한 작업" />}
      <strong>{total ? run.completed + ' / ' + total + '개 완료' : '수행 대상 없음'}</strong>
      {!!run.other?.size && <span>다른 경로 {run.other.size}개</span>}
      {!!run.handled && <span>실패 후 분기 {run.handled}건</span>}
      <button
        type="button"
        className="liveJump"
        title={same && current ? current.no + ' ' + current.name : '진행 중인 작업 열기'}
        onClick={() => selectOpen(runs)}
      >
        {!same ? (
          <span className="snapshotNote ell">
            게시 {run.version}판으로 진행 중{proc ? ' · 현재 ' + proc.version + '판' : ''}
          </span>
        ) : (
          <span className="ell">{current ? current.no + ' ' + current.name : '현재 작업'}</span>
        )}
        <ChevronRight size={13} />
      </button>
      <span className="grow" />
      <small>
        {run.factory_name && run.factory_name + ' · '}
        {date(run.created_at)} 시작
      </small>
    </div>
  )
}

function JobState({ status, current, other }) {
  if (other)
    return (
      <em className="jobState" data-status="excluded">
        다른 경로
      </em>
    )
  if (!status) return null
  if (status === 'completed')
    return <CheckCircle2 className="jobDone" size={14} aria-label="완료" role="img" />
  if (!current && !['excluded', 'failed', 'review_required', 'running'].includes(status)) return null
  return (
    <em className="jobState" data-status={status}>
      {current && status === 'pending' ? '현재' : statusName(status)}
    </em>
  )
}

function ProcedureBook(props) {
  const { bridge, data } = useWork()
  const { proc, active } = props
  const publication = useLoad(
    (signal) => loadPublication(bridge, proc, data.contracts, active, signal),
    [proc.id, proc.version],
  )
  if (!publication.value) return <Wait inline title="업무 절차" state={publication} />
  const base = publication.value
  return <LoadedBook {...props} base={base} proc={base.proc} job={base.proc.byId.get(props.job?.id)} />
}
function LoadedBook({
  base,
  proc,
  job,
  reader,
  pick,
  detail,
  close,
  active,
  copy,
  reenter,
  reviewNotes,
  procedureSelection,
  selectedBranch,
  toggleProcedureIndex,
}) {
  const { drawer, map, data } = useWork()
  const [wide, setWide] = useState(false)
  const [readTrace, setReadTrace] = useState(null)
  const routed = base.supported && !!proc.jobs[0]?.outcomes
  const [showAPIs, setShowAPIs] = useState(false)
  const [tree, showTree] = useState(false)
  const [stageId, setStage] = useState(proc.stages[0]?.id)
  const [filter, setFilter] = useState({})
  const [expanded, setExpanded] = useState(() => proc.jobs.some((item) => item.uses?.length > 1))
  // Finder and history can change jobs without select(). Clear the old filter
  // before the new task and its neighbours are measured for scrolling.
  if (filter.jobId && filter.jobId !== job?.id) setFilter({})
  const links = useMemo(
    () => taskLinks(reader ? null : job, filter, expanded),
    [job, reader, filter, expanded],
  )
  const small = useMedia('(max-width: 760px)')
  const focused = wide && !reader
  const [routeEdge, selectEdge] = useState(null)
  const unit = useGraphRun({
    proc,
    base,
    active,
    pick,
    reenter,
    reviewNotes,
    resetFocus: () => {
      setWide(false)
      showTree(false)
      setShowAPIs(false)
    },
  })
  const showingIO = unit.io && !reader && !showAPIs && routed
  procedureSelection.current = { io: unit.io, job: unit.ioJob || unit.activeKey || job?.id }
  const hasPanel = !!(reader || showingIO || unit.target || (detail && job))
  function leaveReader() {
    pick(job, false, !!detail)
    requestAnimationFrame(() => document.querySelector('.readGSOP92')?.focus({ preventScroll: true }))
  }
  const graphUnit =
    reader || detail
      ? {
          ...unit,
          inspectData: (e, target) => {
            pick(job, false, false)
            unit.inspectData(e, target)
          },
          inspectLink: (...args) => {
            pick(job, false, false)
            unit.inspectLink(...args)
          },
        }
      : unit
  useEffect(() => {
    if (reader) {
      setWide(false)
      setShowAPIs(false)
    }
  }, [reader])
  function select(item, read = false, inspect = false, edge = null, overview = false) {
    if (unit.busy && !read) return
    if (
      routed &&
      base.supported &&
      !overview &&
      !read &&
      !reader &&
      !showAPIs &&
      !inspect &&
      item &&
      unit.p.byId.get(item.id)?.calls?.length
    ) {
      showTree(false)
      unit.inspectData(null, { job: item.id })
      return
    }
    if (read) {
      showTree(false)
      pick(item, true)
      return
    }
    if (unit.io) unit.hideInspection()
    if (unit.target && !inspect) unit.close()
    selectEdge(edge ? { ...edge, job: item.id } : null)
    showTree(false)
    setFilter(item?.ownerId && !read ? { jobId: item.ownerId, call: item.id } : {})
    pick(item, read, inspect)
  }
  useEffect(() => {
    if (!small) showTree(false)
  }, [small])
  useEffect(() => {
    function escape(e) {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        drawer ||
        e.target.closest('dialog,input,select,textarea') ||
        document.querySelector('dialog[open]')
      )
        return
      if (reader) return leaveReader()
      if (unit.io) return unit.hideInspection()
      if (detail) {
        close()
        return
      }
      if (unit.target) {
        unit.close()
        return
      }
      if (focused) setWide(false)
      else if (filter.field) setFilter({ ...filter, field: null })
      else if (job && !reader) select(null)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  })
  const visibleSelection =
    proc.byId.get(unit.ioJob || unit.activeKey) || job || currentJob(proc, active) || proc.jobs[0]
  function accessibleTask(item) {
    return (
      reader ||
      !unit.busy ||
      unit.completed.some((c) => c.jobKey === item.id) ||
      (item.id === unit.activeKey && !!unit.io)
    )
  }
  // The outline and node header are two ways of opening the same job.
  // A request in flight may only expose completed, authorized operations.
  function chooseTask(item) {
    if (!item || !accessibleTask(item)) return
    showTree(false)
    if (reader || showAPIs || !routed) return select(item, reader)
    if (selectedBranch && toggleProcedureIndex) toggleProcedureIndex()
    if (unit.busy) {
      if (unit.completed.some((c) => c.jobKey === item.id)) unit.inspectData(null, { job: item.id })
      else if (item.id === unit.activeKey && unit.io) unit.returnToRun()
      return
    }
    if (!small && !unit.target && !unit.display && !unit.io) return select(item, false, false, null, true)
    if (unit.p.byId.get(item.id)?.calls?.length) return unit.inspectData(null, { job: item.id })
    return select(item, false, true)
  }
  const structure = (
    <Structure
      proc={proc}
      job={reader ? job : visibleSelection}
      reader={reader}
      pick={chooseTask}
      available={accessibleTask}
      peers={links.peers}
      stageId={(!routed || showAPIs || reader) && job ? job.stageId : stageId}
      active={active}
      copy={
        copy &&
        (() => {
          showTree(false)
          copy()
        })
      }
      navigate={() => map('connections', proc, job)}
    />
  )
  const openTree = focused ? null : small ? () => showTree(true) : toggleProcedureIndex
  return (
    <div
      className={
        'book book92' +
        (reader ? ' showReader92' : '') +
        (detail && job ? ' showTask92' : '') +
        (hasPanel ? ' openUnit84' : '') +
        (showingIO ? ' showIO90' : '')
      }
    >
      {unit.issue && (
        <div role="alert" className="notice">
          {unit.issue}
          <button className="btn" onClick={() => unit.warn('')}>
            닫기
          </button>
        </div>
      )}
      {routed && !showAPIs ? (
        <PublishedGraph
          readTrace={reader ? readTrace : null}
          proc={proc}
          job={job}
          active={currentJob(proc, active)}
          select={select}
          chooseTask={chooseTask}
          reader={reader}
          hasPanel={hasPanel}
          onStage={setStage}
          unit={graphUnit}
          showAPIs={() => {
            if (reader || detail) pick(job, false, false)
            if (unit.io) unit.hideInspection()
            setShowAPIs(true)
          }}
          expand={() => {
            if (detail || reader) pick(job, false, false)
            setWide(!wide)
          }}
          wide={wide}
          openTree={openTree}
        />
      ) : (
        <TaskFlow
          showPaths={routed ? () => setShowAPIs(false) : null}
          proc={proc}
          job={job}
          links={links}
          pick={select}
          filter={filter}
          changeFilter={(next, item = job) => {
            setFilter({ ...next, jobId: item.id })
            if (item !== job) pick(item)
          }}
          expanded={expanded}
          activeRun={active}
          toggleCalls={() => {
            setExpanded(!expanded)
            setFilter({ jobId: job?.id, call: links.active?.id })
          }}
          stageChanged={setStage}
          expand={() => setWide(!wide)}
          wide={wide}
          openTree={openTree}
          detail={() => pick(job, false, true)}
        />
      )}
      {!small && selectedBranch && createPortal(structure, selectedBranch)}
      {!small && !hasPanel && !focused && visibleSelection && (
        <ProcedureOverview
          key={visibleSelection.id}
          proc={proc}
          job={visibleSelection}
          unit={unit}
          choose={(next) => select(next, false, false, null, true)}
          detail={() => select(visibleSelection, false, true)}
          inProgress={data.ongoing.has(proc.id)}
        />
      )}
      {small && tree && (
        <Modal title="절차 구성" className="procedureDrawer" close={() => showTree(false)}>
          {structure}
        </Modal>
      )}
      {reader && job && (
        <Reader
          setReadTrace={setReadTrace}
          proc={proc}
          p={routed ? unit?.p : null}
          job={job}
          pick={select}
          close={leaveReader}
          busy={unit.busy}
        />
      )}
      {showingIO && <DataInspector unit={unit} proc={proc} />}
      {unit.target ? (
        unit.target.kind === 'all' ? (
          <ProcedureRunPanel key={unit.revision} proc={proc} unit={unit} />
        ) : (
          <RunPanel key={unit.revision} proc={proc} unit={unit} />
        )
      ) : null}
      {detail && job && !reader ? (
        <aside className="infoTask84 inspector85" aria-label="작업 상세">
          <Task
            run={() => unit.open({ kind: 'job', key: job.id })}
            proc={proc}
            job={job}
            selected={routeEdge?.job === job.id ? routeEdge : null}
            pick={(item) => select(item, false, true)}
            close={close}
          />
        </aside>
      ) : null}
    </div>
  )
}

export default function Guide() {
  const { Header, data, initial, bridge, route, patch, go, launch, resume, records } = useWork()
  const [table, showTable] = useState(false)
  const procedureSelection = useRef({})
  // Same bounded, run/job/revision-specific drafts as the confirmation panel.
  // Keep them in this page only, including while another procedure is open.
  const reviewNotes = useRef(new Map())
  const activity = useActivity(bridge)
  const [sheet, openSheet] = useState('')
  const [selectedBranch, setBranch] = useState(null)
  const [collapsed, toggle] = useState(false)
  const [temporarilyVisible, revealTemporarily] = useState(false)
  const slim = useMedia('(min-width:761px) and (max-width:959px)')
  const compact = useMedia('(max-width: 760px)')
  const listOnly = !route.id && !table && !!(compact || route.alias || route.list)
  // Provisioning the additional workbook must not change the default
  // procedure for an existing installation.
  const first =
    data.workflows.find((p) => data.ongoing.has(p.id)) ||
    data.workflows.find((p) => p.alias !== 'sheet') ||
    data.workflows[0]
  // Keep the open page in place when another person starts a different procedure.
  const [firstId] = useState(() => data.byId.get(initial.workflow)?.id || first?.id)
  const removed = route.removed && !route.id
  const proc = route.id ? data.byId.get(route.id) : removed ? null : data.byId.get(firstId) || first
  const stale = route.id && (!proc || (route.version != null && proc.version !== route.version))
  const reader = !!route.reader
  const currentActivity = activity.get(proc?.id)
  const activityInProgress = !!currentActivity
  const [returnPoint, dropReturn] = useState(() => readActivity(canvasKey(proc?.id, proc?.version)))
  useEffect(() => {
    clearActivity()
  }, [])
  const [restorePosition, discardRestore] = useState(() => {
    const key = canvasKey(proc?.id, proc?.version)
    return { key, last: recallPosition(key) }
  })
  const job =
    (returnPoint?.key === canvasKey(proc?.id, proc?.version) && proc?.byId.get(returnPoint?.job)) ||
    proc?.byId.get(proc?.byId.get(route.job)?.ownerId || route.job) ||
    (reader
      ? proc?.jobs[0]
      : restorePosition?.key === canvasKey(proc?.id, proc?.version) &&
          restorePosition?.last?.mode === 'edit' &&
          !route.entry
        ? proc?.byId.get(restorePosition.last.job)
        : null) ||
    null
  const runs = data.ongoing.get(route.id || proc?.id)
  const available = !!proc && !stale && !table && !listOnly
  const manage = available && data.managed_systems.includes(proc.system_id)
  const showIndex = !table && (listOnly || (!compact && (slim ? temporarilyVisible : !collapsed)))
  const showRuns = !!runs?.length && !table && !listOnly
  const [reenter, reopen] = useState(null)
  const selectedId = reenter?.id === proc?.id ? reenter?.runId : route.resume84
  const active = runs?.length === 1 ? runs[0] : runs?.find((r) => r.id === selectedId) || null
  const title = available ? proc.name : showRuns ? runs[0].name : listOnly ? '절차 목록' : '업무 절차'

  const removal = useProcedureDeletion({
    onRemoved() {
      reopen(null)
      dropReturn(null)
      discardRestore(null)
      openSheet('')
      toggle(false)
      if (slim) revealTemporarily(true)
      patch({
        id: undefined,
        version: undefined,
        job: undefined,
        reader: undefined,
        detail: undefined,
        compare: undefined,
        resume84: undefined,
        removed: true,
      })
    },
  })
  function pickProc(p) {
    const openRuns = data.ongoing.get(p.id)
    if (openRuns?.length) return selectOpen(openRuns)
    openBook(p)
  }
  function openBook(p, run) {
    const following = activity.get(p.id) === 'live'
    reopen(run || following ? { id: p.id, runId: run?.id, following } : null)
    if (slim) revealTemporarily(false)
    dropReturn(null)
    discardRestore(null)
    const next = {
      space: 'guide',
      id: p.id,
      version: p.version,
      job: run?.current_job || run?.unit84?.entry,
      removed: undefined,
      resume84: undefined,
    }
    if (listOnly) go(next)
    else patch({ ...next, reader: undefined, detail: undefined, list: undefined })
    openSheet('')
    showTable(false)
  }
  function pick(item, read = false, detail = false) {
    if (slim) revealTemporarily(false)
    dropReturn(null)
    discardRestore(null)
    patch({
      id: proc.id,
      version: proc.version,
      job: item?.ownerId || item?.id,
      reader: read || undefined,
      detail: detail || undefined,
    })
    openSheet('')
  }
  function selectOpen(items) {
    dropReturn(null)
    discardRestore(null)
    const run = items[0]
    if (items.length > 1) return openSheet({ workflow: run.workflow_id })
    const workflow = data.byId.get(run.workflow_id)
    if (run.published && workflow && (run.unit84 || workflow.graph_execution))
      return openBook(workflow, run)
    // Keep the original pinned publication and the manual runner for older runs.
    openSheet('')
    resume(run)
  }
  const choices = sheet.workflow && data.ongoing.get(sheet.workflow)
  const index = (
    <Index
      setBranch={setBranch}
      activity={activity}
      proc={listOnly ? null : proc}
      pick={pickProc}
      selectOpen={selectOpen}
      table={() => {
        openSheet('')
        showTable(true)
      }}
    />
  )
  const subject = available && { workflowId: proc.id, version: proc.version, systemId: proc.system_id }
  // A reader can still advance one operation at a time, including inputs,
  // reassignment and rechecks on older runs. The graph starts in place.
  const runOnGraph = proc?.graph_execution
  const candidate97 = available && firstPair(proc, data.workflows)
  const peer97 =
    available &&
    route.compare &&
    (route.compare === '1'
      ? candidate97
      : data.workflows.find((p) => p.id === route.compare && p.id !== proc.id))
  function leave97(subject, jobId) {
    dropReturn(null)
    discardRestore(null)
    if (slim) revealTemporarily(false)
    patch({
      space: 'guide',
      id: subject.id,
      version: subject.version,
      job: jobId,
      compare: undefined,
      sample: undefined,
      verdict: undefined,
      reader: undefined,
      detail: undefined,
      list: undefined,
    })
  }
  function compare97() {
    go({ space: 'guide', id: proc.id, compare: candidate97.id, ...(job ? { job: job.id } : {}) })
  }
  if (peer97)
    return (
      <>
        <Header
          procedureTitle={
            <>
              <button className="btn plain leave97" onClick={() => leave97(proc, job?.id)}>
                <ChevronLeft size={17} /> 업무 절차
              </button>
              <ChevronRight className="procedureDivider" size={14} />
              <h1 className="bookTitle ell">절차 비교</h1>
            </>
          }
        >
          <button className="btn closeCompare97" onClick={() => leave97(proc, job?.id)}>
            비교 닫기
            <X size={15} />
          </button>
        </Header>
        <Comparison key={proc.id + '/' + peer97.id} proc={proc} peer={peer97} open={leave97} />
      </>
    )
  return (
    <>
      <Header
        procedureTitle={
          <>
            {!listOnly && (
              <>
                <button
                  className="btn plain procedureListToggle"
                  aria-label={table ? '절차 보기' : showIndex ? '절차 목록 접기' : '절차 목록 펼치기'}
                  aria-expanded={showIndex || sheet === 'index'}
                  data-open-search
                  onClick={() => {
                    if (table) {
                      showTable(false)
                      toggle(false)
                      return
                    }
                    if (slim) revealTemporarily(!showIndex)
                    else if (compact) openSheet('index')
                    else toggle(showIndex)
                  }}
                >
                  <Layers size={16} />
                  <span>{table ? '절차 보기' : '절차 목록'}</span>
                </button>
                <ChevronRight className="procedureDivider" size={14} />
              </>
            )}
            {available && (
              <span className="bookMeta">
                <b>{proc.system_id}</b>
                <b>{categories[proc.category]}</b>
              </span>
            )}
            <h1 className="bookTitle ell" title={title}>
              {title}
            </h1>
            {available && <Favorite item={proc} />}
          </>
        }
      >
        {(available || showRuns) && (
          <div className="procedureActions" inert={removal.state.pending}>
            {candidate97 && (
              <button
                type="button"
                className="btn plain compareButton97"
                disabled={activityInProgress}
                aria-label="절차 비교"
                title="두 절차 나란히 비교"
                onClick={compare97}
              >
                <Columns2 size={16} />
                <span>절차 비교</span>
              </button>
            )}
            {available && proc.jobs.length > 0 && (
              <button
                type="button"
                className="btn plain readGSOP92"
                aria-expanded={reader}
                aria-controls={reader ? 'reader92' : undefined}
                onClick={() =>
                  pick(
                    reader ? job : proc.byId.get(recalledJob(proc, job)) || job || proc.jobs[0],
                    !reader,
                    !!route.detail,
                  )
                }
              >
                <BookOpenText size={15} />
                GSOP 읽기
              </button>
            )}
            {available && (
              <button
                className="btn plain procedureHistory"
                aria-label="절차 실행 기록"
                title="절차 실행 기록"
                onClick={() => records(proc)}
              >
                <History size={15} />
                <span>실행 기록</span>
              </button>
            )}
            <span className="grow" />
            {manage && (
              <DeleteProcedure item={proc} removal={removal} busy={showRuns || activityInProgress} />
            )}
            {manage && (
              <button
                className="btn editProcedure"
                disabled={activityInProgress}
                title={proc.data_flow ? '다시 편집' : '절차 편집'}
                onPointerDown={prepareStudio}
                onClick={() => {
                  const chosen = recalledJob(proc, job)
                  rememberEdit(
                    canvasKey(proc.id, proc.version),
                    chosen,
                    procedureSelection.current.job === chosen ? procedureSelection.current.io : null,
                  )
                  launch({ kind: 'edit', ...subject, jobId: chosen })
                }}
              >
                <FilePenLine size={15} />
                {proc.data_flow ? '다시 편집' : '편집'}
              </button>
            )}
            {(!showRuns || runs.length > 1 || activityInProgress) && (
              <button
                className="btn primary prepareProcedure"
                disabled={activityInProgress}
                onClick={() => {
                  if (showRuns) return selectOpen(runs)
                  if (!runOnGraph) return launch({ kind: 'work', ...subject })
                  if (reader || route.detail) pick(job, false, false)
                  reopen({ id: proc.id, start: true })
                }}
              >
                <Play size={15} />
                {currentActivity === 'trial'
                  ? '초안 실행 중'
                  : activityInProgress
                    ? '수행 중'
                    : showRuns
                      ? '진행 건 선택'
                      : '전체 실행'}
              </button>
            )}
          </div>
        )}
      </Header>
      {table ? (
        <div className="procTable">
          {data.workflows.map((p) => (
            <button key={p.id} onClick={() => pickProc(p)}>
              <Purpose category={p.category} />
              <b>
                {p.name}
                {data.ongoing.has(p.id) && <span className="liveLabel">진행 중</span>}
              </b>
              <small>
                {p.system_id} · 게시 {p.version}판
              </small>
              <Facts proc={p} />
              <ChevronRight size={15} />
            </button>
          ))}
          {!data.workflows.length && <Empty title="게시된 절차가 없습니다" />}
        </div>
      ) : (
        <div className={'guideBody' + (listOnly ? ' listOnly' : '')} inert={removal.state.pending}>
          {showIndex && index}
          {!listOnly && (
            <div className="procedurePane">
              {showRuns && (
                <Progress
                  runs={active ? [active] : runs}
                  proc={available ? proc : null}
                  selectOpen={selectOpen}
                />
              )}
              {removed ? (
                <Empty
                  title="절차를 목록에서 삭제했습니다"
                  action={
                    !showIndex && (
                      <button
                        className="btn"
                        onClick={() => (slim ? revealTemporarily(true) : toggle(false))}
                      >
                        절차 목록 펼치기
                      </button>
                    )
                  }
                >
                  {data.workflows.length
                    ? '새로 선택할 절차는 왼쪽 목록에서 확인할 수 있어요.'
                    : '게시된 업무 절차가 없습니다.'}
                </Empty>
              ) : !available ? (
                <Empty
                  title={
                    stale ? '선택한 판은 현재 게시되어 있지 않습니다' : '게시된 업무 절차가 없습니다'
                  }
                  action={
                    stale ? (
                      <button
                        className="btn"
                        onClick={() => (proc ? pickProc(proc) : go({ space: 'guide' }, true))}
                      >
                        {proc ? '현재 게시본 보기' : '목록으로'}
                      </button>
                    ) : (
                      !showIndex && (
                        <button className="btn" onClick={() => toggle(false)}>
                          절차 목록 펼치기
                        </button>
                      )
                    )
                  }
                >
                  {showRuns && '진행 중인 업무는 시작할 때의 절차로 이어갈 수 있습니다.'}
                </Empty>
              ) : (
                <ProcedureBook
                  key={JSON.stringify([proc.id, proc.version])}
                  proc={proc}
                  job={job}
                  reader={reader}
                  pick={pick}
                  detail={route.detail}
                  close={() => patch({ detail: undefined })}
                  reenter={reenter}
                  reviewNotes={reviewNotes}
                  procedureSelection={procedureSelection}
                  selectedBranch={selectedBranch}
                  toggleProcedureIndex={slim ? () => revealTemporarily(!showIndex) : null}
                  active={active?.published || active?.unit84 ? active : null}
                  copy={manage ? () => openSheet('copy') : null}
                />
              )}
            </div>
          )}
        </div>
      )}
      <DeletionNotice removal={removal} />
      {sheet === 'index' && compact && (
        <Modal title="업무 절차 찾기" close={() => openSheet('')} className="procedureDrawer">
          {index}
        </Modal>
      )}
      {sheet === 'copy' && manage && (
        <CopyProcedure key={proc.id + ':' + proc.version} proc={proc} dismiss={() => openSheet('')} />
      )}
      {choices && (
        <Modal title="진행 중인 회차" close={() => openSheet('')}>
          {choices.map((item) => (
            <button className="jump" key={item.id} onClick={() => selectOpen([item])}>
              <Play size={15} />
              <span>
                <strong>
                  {item.name} · 게시 {item.version}판
                </strong>
                <small>
                  {item.factory_name || item.system_id} · {date(item.created_at)} · {item.completed} /{' '}
                  {item.total}개 완료 · {item.id.slice(0, 8)}
                </small>
              </span>
              {item.can_write ? '현재 작업' : '조회'}
            </button>
          ))}
        </Modal>
      )}
    </>
  )
}
