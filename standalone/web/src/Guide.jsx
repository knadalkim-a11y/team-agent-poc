import { loadPublication } from './run86.js'
import { useLoad, Wait } from './ActionUI.jsx'
import { SideHead85, GroupTitle85, Fold85 } from './Inspector85.jsx'
import { Inspector91 } from './io91/Inspector.jsx'
import { WholePanel89 } from './graph89/WholePanel.jsx'
import { useGraph84, UnitPanel84 } from './Quick84.jsx'
import { Status83 } from './Outcome83.jsx'
import { PathContext } from './Clarity.jsx'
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
  PanelsTopLeft,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  UnfoldVertical,
} from 'lucide-react'
import { Field, Message, useAction } from './ActionUI.jsx'
import { assertVersion } from './actions.js'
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
} from './model.js'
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
  useSize,
  useWork,
} from './shared.jsx'
import { BindingList, Endpoint } from './Flow.jsx'
import TaskFlow from './TaskFlow.jsx'
import { RouteCanvas } from './workbench/Routes.jsx'
import { outcomeTitle, publishedPaths } from './workbench/paths.js'
import { taskLinks } from './taskLinks.js'

function Index({ proc, pick, table, selectOpen }) {
  const { data, pins, initial, launch, register, refresh, loading, panel, route } = useWork()
  const systems = data.managed_systems
  const live = data.ongoing
  const [filter, set] = useState({ query: '', category: '', system: '', pinned: false })
  const [more, toggle] = useState(false),
    [sort, sortBy] = useState(false)
  const update = (patch) => set({ ...filter, ...patch })
  const items = useMemo(() => {
    const list = filterProcedures(data.workflows, filter).filter(
      (p) => (!filter.pinned || pins.includes('proc:' + p.id)) && (!filter.live || live.has(p.id)),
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
        Number(live.has(b.id)) - Number(live.has(a.id)) ||
        (sort ? a.name.localeCompare(b.name, 'ko') : 0),
    )
  }, [data, pins, filter, sort])
  const list = useRef()
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [proc?.id])
  return (
    <aside className="library" aria-label="업무 절차 목록">
      {route.list && !route.id && (
        <div className="procedureLinkHelp" role="status">
          <b>요청한 절차를 열 수 없습니다.</b>
          게시 상태와 조회 권한을 확인하거나 목록에서 다른 절차를 선택하세요.
        </div>
      )}
      <div className="row">
        <SearchBox primary value={filter.query} change={(query) => update({ query })} />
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
          <Icon
            label="즐겨찾기만 보기"
            aria-pressed={filter.pinned}
            onClick={() => update({ pinned: !filter.pinned })}
          >
            <Star size={15} fill={filter.pinned ? 'currentColor' : 'none'} />
          </Icon>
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
        {(live.size > 0 || filter.live) && (
          <button
            className="onlyLive"
            aria-pressed={!!filter.live}
            onClick={() => update({ live: !filter.live })}
          >
            진행 중 {live.size}
          </button>
        )}
        <div className="grow" />
        <button onClick={() => sortBy(!sort)}>
          <ArrowRight size={13} />
          {sort ? '이름순' : '게시순'}
        </button>
      </div>
      <div className="indexRows" ref={list}>
        {items.map((item) => {
          const runs = live.get(item.id)
          const first = runs?.[0]
          return (
            <button
              key={item.id}
              className="jump"
              aria-current={proc?.id === item.id ? 'true' : undefined}
              onClick={() => (item.withdrawn ? selectOpen(runs) : pick(item))}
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
                  {first ? (
                    <span className="liveLabel">
                      {runs.length > 1
                        ? '진행 중 ' + runs.length + '건'
                        : liveCaption(first) + ' · ' + first.completed + ' / ' + first.total}
                    </span>
                  ) : (
                    ' · ' + item.stages.length + '단계 · 작업 ' + item.jobs.length + '개'
                  )}
                </small>
              </span>
              {pins.includes('proc:' + item.id) && (
                <Star className="star" size={14} fill="currentColor" />
              )}
            </button>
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

function Structure({ proc, job, pick, reader, peers, stageId, active, copy, navigate }) {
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
    const target = job ? '[aria-current]' : '.stage.current .stageTitle'
    if (!query) tree.current?.querySelector(target)?.scrollIntoView({ block: 'nearest' })
  }, [job?.id, job ? null : stageId, job ? fold : null, query])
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
        <small>
          {proc.stages.length}단계 · 작업 {proc.jobs.length}개
        </small>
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
          const expanded = !!query || !fold.has(stage.id)
          return (
            <div
              key={stage.id}
              className={'stage ' + ((job?.stageId ?? stageId) === stage.id ? 'current' : '')}
            >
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
              {expanded &&
                stage.jobs.map((item) => (
                  <button
                    key={item.id}
                    className="jobRow"
                    data-wire={peers.get(item.id)?.color}
                    aria-current={job === item ? 'step' : undefined}
                    onClick={() => pick(!reader && item === job ? null : item, reader)}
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

function Reader({ proc, job, pick, openTree }) {
  const active = useRef()
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'start' })
  }, [proc.id, proc.version, job.id])
  return (
    <section className="reader" aria-label="GSOP">
      <div className="row readerBar">
        {openTree && (
          <button className="link" onClick={openTree}>
            절차 구성
          </button>
        )}
        <strong>GSOP</strong>
        <small>
          작업 {proc.jobs.indexOf(job) + 1} / {proc.jobs.length}
        </small>
        <div className="grow" />
        <Select
          label="단계 이동"
          value={job?.stageId || ''}
          options={proc.stages.map((s) => [s.id, s.number + '단계 · ' + s.name])}
          change={(id) => pick(proc.stages.find((s) => s.id === id).jobs[0], true)}
        />
      </div>
      <div className="readerBody">
        {proc.stages.map((stage, i) => (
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
            <h3>
              <span>{String(stage.number).padStart(2, '0')}</span>
              {stage.name}
            </h3>
            {stage.instructions && <p>{stage.instructions}</p>}
            {stage.jobs.map((item) => (
              <article
                key={item.id}
                className={item === job ? 'reading' : ''}
                ref={item === job && item !== stage.jobs[0] ? active : null}
              >
                <button className="readTitle" onClick={() => pick(item, false)}>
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
                <Dependencies proc={proc} job={item} pick={(j) => pick(j, true)} />
                <CheckLine job={item} />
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
  const received = job.review_source && proc.byId.get(job.review_source.job_id)
  const readers = proc.jobs.filter((j) => j.review_source?.job_id === job.id)
  const current = proc.jobs.indexOf(job)
  const runs = data.history.filter((r) => r.workflow_id === proc.id && r.version === proc.version)
  const lookup = (item) => {
    if (item.ownerId === job.id) {
      document.getElementById('job-api-' + item.order)?.focus()
    } else pick(item)
  }
  return (
    <section className="task" aria-label="작업 안내">
      <SideHead85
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
        {selected?.pane !== 'data' && received && (
          <button type="button" className="showLink86" onClick={() => pick(received)}>
            <span>
              <b>{job.review_source.label || '조회 결과'}</b> · {received.no} {received.name}
              <small>
                {job.review_source.whenMissing === 'note'
                  ? '결과가 없으면 확인 메모를 작성합니다.'
                  : job.review_source.whenMissing === 'skip'
                    ? '결과가 있는 경로에서만 확인합니다.'
                    : '함께 확인할 이전 결과'}
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
        )}
        {selected?.pane !== 'data' &&
          readers.map((to) => (
            <button type="button" className="showLink86" key={to.id} onClick={() => pick(to)}>
              <span>
                <b>{to.review_source.label || '조회 결과'}</b> · {to.no} {to.name} 담당자에게 표시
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
            <GroupTitle85>작업 내용</GroupTitle85>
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
            <GroupTitle85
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
            </GroupTitle85>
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
          <Fold85
            label="다음 경로"
            value={job.outcomes?.length ? job.outcomes.length + '개 조건' : ''}
            className="otherPaths85"
          >
            <Dependencies proc={proc} job={job} pick={lookup} />
          </Fold85>
        )}
        <CheckLine job={job} />
        {!!runs.length && (
          <button className="recordLink" onClick={() => record(runs[0].id, job.id)}>
            <History size={14} />
            <span>최근 실행 · {date(runs[0].created_at)}</span>
            <Status83 run={runs[0]} />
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

function Progress({ runs, proc, pick }) {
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
      {!same ? (
        <span className="snapshotNote">
          게시 {run.version}판으로 진행 중{proc ? ' · 현재 ' + proc.version + '판' : ''}
        </span>
      ) : (
        current && (
          <button
            className="liveJump"
            title={current.no + ' ' + current.name}
            onClick={() => pick(current)}
          >
            <span className="ell">
              {current.no} {current.name}
            </span>
            <ChevronRight size={13} />
          </button>
        )
      )}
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

function PublishedFlow({ proc, job, active, select, showAPIs, wide, expand, openTree, unit }) {
  const plan = useMemo(() => publishedPaths(proc), [proc])
  const [compact, setCompact] = useState(false)
  const [links, showLinks] = useState(true)
  const current = currentJob(proc, active)
  return (
    <article className={'wb76 wb77 publishedPaths' + (wide ? ' wideFlow' : '')}>
      <RouteCanvas
        p={plan}
        flow={plan}
        unit84={unit}
        current={unit?.ioJob || unit?.activeKey || job?.id || current?.id || plan.steps[0].key}
        select={(id, pane, meta) =>
          select(proc.byId.get(id), false, !!pane, meta ? { pane, ...meta } : null)
        }
        status={(id) => (
          <JobState
            status={active?.job_states?.[id]}
            other={active?.other?.has(id)}
            current={current?.id === id}
          />
        )}
        left={!openTree}
        toggleLeft={openTree}
        right
        focus={wide}
        toggleFocus={expand}
        collapsed={compact}
        compact={setCompact}
        links={links}
        showLinks={showLinks}
        edit={showAPIs}
      />
    </article>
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
  notifyPanel,
  dismissRequest,
}) {
  const { drawer, map } = useWork()
  const book = useRef()
  const [width] = useSize(book)
  const [wide, setWide] = useState(false)
  const routed = !!proc.jobs[0]?.outcomes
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
  const small = (width || window.innerWidth) < 540
  const focused = wide && !reader
  const [edge82, selectEdge] = useState(null)
  const unit = useGraph84({
    proc,
    base,
    active,
    pick,
    reenter,
    resetFocus: () => {
      setWide(false)
      showTree(false)
      setShowAPIs(false)
    },
  })
  const showingIO = unit.io && !reader && !showAPIs && routed
  const hasPanel = !!(showingIO || unit.target || (detail && job)) && !reader
  useEffect(() => {
    notifyPanel(hasPanel)
    return () => notifyPanel(false)
  }, [notifyPanel, hasPanel])
  const lastDismiss = useRef(dismissRequest)
  useEffect(() => {
    if (lastDismiss.current === dismissRequest) return
    lastDismiss.current = dismissRequest
    if (unit.io) return unit.hide90()
    if (unit.target) unit.close()
    if (detail) close()
  }, [dismissRequest])
  function select(item, read = false, inspect = false, edge = null) {
    if (unit.busy) return
    if (
      routed &&
      base.supported &&
      !read &&
      !reader &&
      !showAPIs &&
      !inspect &&
      item &&
      unit.p.byId.get(item.id)?.calls?.length
    ) {
      showTree(false)
      unit.inspect90(null, { job: item.id })
      return
    }
    if (unit.target || unit.io) unit.close()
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
      if (unit.io) return unit.hide90()
      if (unit.target) {
        unit.close()
        return
      }
      if (detail) {
        close()
        return
      }
      if (focused) setWide(false)
      else if (filter.field) setFilter({ ...filter, field: null })
      else if (job && !reader) select(null)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  })
  const structure = (
    <Structure
      proc={proc}
      job={showingIO && unit.ioJob ? proc.byId.get(unit.ioJob) || job : job}
      reader={reader}
      pick={select}
      peers={links.peers}
      stageId={stageId}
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
  const openTree = small && !focused ? () => showTree(true) : null
  return (
    <div className={'book' + (hasPanel ? ' openUnit84' : '') + (showingIO ? ' showIO90' : '')} ref={book}>
      {unit.issue && (
        <div role="alert" className="notice">
          {unit.issue}
          <button className="btn" onClick={() => unit.warn('')}>
            닫기
          </button>
        </div>
      )}
      {!small && structure}
      {reader && job ? (
        <Reader proc={proc} job={job} pick={select} openTree={openTree} />
      ) : routed && !showAPIs ? (
        <PublishedFlow
          proc={proc}
          job={job}
          active={active}
          select={select}
          unit={base.supported ? unit : null}
          showAPIs={() => {
            unit.close()
            if (detail) close()
            setShowAPIs(true)
          }}
          expand={() => {
            unit.close()
            if (detail) close()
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
      {small && tree && (
        <Modal title="절차 구성" className="procedureDrawer" close={() => showTree(false)}>
          {structure}
        </Modal>
      )}
      {showingIO && <Inspector91 unit={unit} proc={proc} />}
      {unit.target && !reader && !showAPIs ? (
        unit.target.kind === 'all' ? (
          <WholePanel89 key={unit.revision} proc={proc} unit={unit} />
        ) : (
          <UnitPanel84 key={unit.revision} proc={proc} unit={unit} />
        )
      ) : detail && job && !reader ? (
        <aside className="infoTask84 inspector85" aria-label="작업 상세">
          <Task
            run={() => unit.open({ kind: 'job', key: job.id })}
            proc={proc}
            job={job}
            selected={edge82?.job === job.id ? edge82 : null}
            pick={(item) => select(item, false, true)}
            close={close}
          />
        </aside>
      ) : null}
    </div>
  )
}

export default function Guide() {
  const { Header, data, initial, route, patch, go, launch, resume, records } = useWork()
  const [table, showTable] = useState(false)
  const [sheet, openSheet] = useState('')
  const [collapsed, toggle] = useState(false)
  const [hasPanel, notifyPanel] = useState(false)
  const [dismissRequest, dismiss] = useState(0)
  const body = useRef()
  const [bodyWidth] = useSize(body)
  const hiddenForPanel = hasPanel && (bodyWidth || window.innerWidth) <= 1490
  const compact = useMedia('(max-width: 799px)')
  // A missing bookmark must not silently open a different publication.
  const listOnly = !route.id && !table && !!(compact || route.alias || route.list)
  const first = data.workflows.find((p) => data.ongoing.has(p.id)) || data.workflows[0]
  // Keep the open page in place when another person starts a different procedure.
  const [firstId] = useState(() => data.byId.get(initial.workflow)?.id || first?.id)
  const proc = route.id ? data.byId.get(route.id) : data.byId.get(firstId) || first
  const stale = route.id && (!proc || (route.version != null && proc.version !== route.version))
  const reader = !!route.reader
  const job =
    proc?.byId.get(proc?.byId.get(route.job)?.ownerId || route.job) || (reader ? proc?.jobs[0] : null)
  const runs = data.ongoing.get(route.id || proc?.id)
  const available = !!proc && !stale && !table && !listOnly
  const manage = available && data.managed_systems.includes(proc.system_id)
  const showIndex = !table && (listOnly || (!compact && !collapsed))
  const showRuns = !!runs?.length && !table && !listOnly
  const active = runs?.length === 1 ? runs[0] : null
  const title = available ? proc.name : showRuns ? runs[0].name : listOnly ? '절차 목록' : '업무 절차'

  function pickProc(p) {
    reopen(null)
    const next = { space: 'guide', id: p.id, version: p.version }
    if (listOnly) go(next)
    else patch({ ...next, job: '', reader: undefined, detail: undefined, list: undefined })
    openSheet('')
    showTable(false)
  }
  function pick(item, read = false, detail = false) {
    patch({
      id: proc.id,
      version: proc.version,
      job: item?.ownerId || item?.id,
      reader: read || undefined,
      detail: detail || undefined,
    })
    openSheet('')
  }
  const [reenter, reopen] = useState(null)
  function selectOpen(items) {
    if (
      items.length === 1 &&
      items[0].published &&
      (items[0].unit84 ||
        (!reader &&
          data.workflows.some(
            (p) => p.id === items[0].workflow_id && items[0].version === p.version && p.graph_execution,
          )))
    ) {
      const r = items[0]
      patch({
        id: r.workflow_id,
        version: undefined,
        job: r.current_job || r.unit84?.entry,
        reader: undefined,
        detail: undefined,
        resume84: r.id,
      })
      showTable(false)
      openSheet('')
      reopen({ id: r.workflow_id })
      return
    }
    if (items.length === 1) resume(items[0])
    else openSheet({ workflow: items[0].workflow_id })
  }
  const choices = sheet.workflow && data.ongoing.get(sheet.workflow)
  const index = (
    <Index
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
  const runOnGraph = !reader && proc?.graph_execution
  const startLabel = !showRuns
    ? runOnGraph
      ? '전체 실행'
      : '수행 준비'
    : !active
      ? '진행 건 선택'
      : active.can_write
        ? '이어서 수행'
        : '진행 보기'
  return (
    <>
      <Header
        procedureTitle={
          <>
            {!listOnly && (
              <>
                <button
                  className="btn plain procedureListToggle"
                  aria-label={
                    table
                      ? '절차 보기'
                      : showIndex && !hiddenForPanel
                        ? '절차 목록 접기'
                        : '절차 목록 펼치기'
                  }
                  aria-expanded={(showIndex && !hiddenForPanel) || sheet === 'index'}
                  data-open-search
                  onClick={() => {
                    if (table) {
                      showTable(false)
                      toggle(false)
                      return
                    }
                    if (compact) openSheet('index')
                    else if (hiddenForPanel) {
                      toggle(false)
                      dismiss((n) => n + 1)
                    } else toggle(showIndex)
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
          <div className="procedureActions">
            {available && proc.jobs.length > 0 && (
              <button className="btn plain" onClick={() => pick(job || proc.jobs[0], !reader)}>
                {reader ? <PanelsTopLeft size={15} /> : <BookOpenText size={15} />}
                {reader ? '작업 보기' : 'GSOP 읽기'}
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
              <button
                className="btn editProcedure"
                title="절차 편집 및 시험"
                onClick={() => launch({ kind: 'edit', ...subject, jobId: job?.id })}
              >
                <FilePenLine size={15} />
                편집
              </button>
            )}
            <button
              className="btn primary prepareProcedure"
              onClick={() => {
                if (showRuns) return selectOpen(runs)
                if (!runOnGraph) return launch({ kind: 'work', ...subject })
                reopen({ id: proc.id })
              }}
            >
              <Play size={15} />
              {startLabel}
            </button>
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
        <div ref={body} className={'guideBody' + (listOnly ? ' listOnly' : '')}>
          {showIndex && index}
          {!listOnly && (
            <div className="procedurePane">
              {showRuns && <Progress runs={runs} proc={available ? proc : null} pick={pick} />}
              {!available ? (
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
                  notifyPanel={notifyPanel}
                  dismissRequest={dismissRequest}
                  active={active?.published || active?.unit84 ? active : null}
                  copy={manage ? () => openSheet('copy') : null}
                />
              )}
            </div>
          )}
        </div>
      )}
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
            <button className="jump" key={item.id} onClick={() => resume(item)}>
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
              {item.can_write ? '이어서 수행' : '진행 보기'}
            </button>
          ))}
        </Modal>
      )}
    </>
  )
}
