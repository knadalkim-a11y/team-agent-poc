import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CodeXml,
  Copy,
  Ellipsis,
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
  UserRound,
} from 'lucide-react'
import { Field, Message, useAction } from './ActionUI.jsx'
import { assertVersion } from './actions.js'
import { blocks, categories, date, filterProcedures, findText, kind, modes } from './model.js'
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
  State,
  Tabs,
  useSize,
  useWork,
} from './shared.jsx'
import { BindingList, Endpoint } from './Flow.jsx'
import TaskFlow from './TaskFlow.jsx'
import { taskLinks } from './taskLinks.js'

function Index({ proc, pick }) {
  const { data, pins } = useWork()
  const [filter, set] = useState({ query: '', category: '', system: '', pinned: false })
  const [more, toggle] = useState(false),
    [sort, sortBy] = useState(false)
  const update = (patch) => set({ ...filter, ...patch })
  const items = useMemo(() => {
    const results = filterProcedures(data.workflows, filter).filter(
      (p) => !filter.pinned || pins.includes('proc:' + p.id),
    )
    return sort ? results.sort((a, b) => a.name.localeCompare(b.name, 'ko')) : results
  }, [data, pins, filter, sort])
  const list = useRef()
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [proc?.id])
  return (
    <aside className="library" aria-label="업무 절차 목록">
      <div className="row">
        <SearchBox primary autoFocus value={filter.query} change={(query) => update({ query })} />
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
        업무 절차 {items.length}개 <div className="grow" />
        <button onClick={() => sortBy(!sort)}>
          <ArrowRight size={13} />
          {sort ? '이름순' : '게시순'}
        </button>
      </div>
      <div className="indexRows" ref={list}>
        {items.map((item) => (
          <button
            key={item.id}
            className="jump"
            aria-current={proc === item ? 'true' : undefined}
            onClick={() => pick(item)}
          >
            <ProcIcon proc={item} />
            <span>
              <strong>{item.name}</strong>
              <small>
                {item.system_id} · {item.stages.length}단계 · 작업 {item.jobs.length}개
              </small>
            </span>
            {pins.includes('proc:' + item.id) && <Star className="star" size={14} fill="currentColor" />}
          </button>
        ))}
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
    </aside>
  )
}

const outcomes = {
  next: '완료',
  match: '조건',
  otherwise: '그 외 결과',
  empty: '결과 없음',
  fail: '호출 실패',
  end: '완료',
}
function Dependencies({ job, pick, proc }) {
  if (job.outcomes)
    return (
      <div className="chips" aria-label="실행 조건">
        <b>실행 조건</b>
        {job.outcomes.map(({ via, to, rule }, i) => {
          const next = to && proc.byId.get(to)
          const label = outcomes[via] + (rule ? ' ' + rule : '') + ' → '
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

function Structure({ proc, job, pick, reader, peers, stageId }) {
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
                  </button>
                ))}
            </div>
          )
        })}
        {!matches.length && <Empty title="단계나 작업을 찾을 수 없습니다" />}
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
        {proc.stages.map((stage) => (
          <section key={stage.id} ref={stage.jobs[0] === job ? active : null}>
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

function Task({ proc, job, pick, close }) {
  const { map, record, data, tools } = useWork()
  const [raw, showFields] = useState(false)
  const current = proc.jobs.indexOf(job)
  const runs = data.runs.filter((r) => r.workflow_id === proc.id && r.version === proc.version)
  const lookup = (item) => {
    if (item.ownerId === job.id) {
      document.getElementById('job-api-' + item.order)?.focus()
    } else pick(item)
  }
  return (
    <section className="task" aria-label="작업 안내">
      <div className="taskBody" key={job.id}>
        <div className="row taskMeta">
          <b className="blue">{job.stageNo}단계</b>
          <ChevronRight size={13} />
          <span className="ell">{job.stage}</span>
          <div className="grow" />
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
        <div className="row taskTitle">
          <h2>
            <span>{job.no}</span> {job.name}
          </h2>
          <span className="state">
            <JobIcon job={job} size={13} />
            {kind(job)}
          </span>
        </div>
        <small>
          {job.op && (['GET', 'HEAD', 'OPTIONS'].includes(job.op.method) ? '조회 · ' : '변경 요청 · ')}
          {completionLabel(job)}
          {!job.uses && job.op && ' · API ' + job.op.version + '판'}
        </small>
        {job.instructions && <p className="instructions">{job.instructions}</p>}
        {!!runs.length && (
          <button className="recordLink" onClick={() => record(runs[0].id, job.id)}>
            <History size={14} />
            <span>최근 실행 · {date(runs[0].created_at)}</span>
            <State value={runs[0].status} />
            <ChevronRight size={14} />
          </button>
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
        <Dependencies proc={proc} job={job} pick={lookup} />
        <CheckLine job={job} />
      </div>
      <footer className="taskFoot">
        {job.api && (
          <button className="btn" aria-pressed={raw} onClick={() => showFields(!raw)}>
            <CodeXml size={15} />
            필드명
          </button>
        )}
        <button className="link" onClick={() => map('connections', proc, job)}>
          <Network size={14} />
          연결 근거
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={close}>
          흐름에서 보기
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

function ProcedureMenu({ proc, job, reader, pick, sheet, table, showTable }) {
  const { data, register, initial, launch, map, records, panel, refresh, loading } = useWork()
  const systems = data.managed_systems
  const manage = proc && systems.includes(proc.system_id)
  const runs = data.runs.filter((run) => run.workflow_id === proc?.id && run.version === proc?.version)
  const active = runs.filter((run) => !run.closed_at && !['completed', 'cancelled'].includes(run.status))
  const dismiss = () => sheet('')
  function item(Mark, name, action, info, disabled = false) {
    return (
      <button
        className="jump"
        disabled={disabled}
        onClick={() => {
          dismiss()
          action()
        }}
      >
        <span className="mark">
          <Mark size={16} />
        </span>
        <span>
          <strong>{name}</strong>
          {info && <small>{info}</small>}
        </span>
        <ChevronRight size={15} />
      </button>
    )
  }
  return (
    <Modal title="절차 더보기" close={dismiss} className="procedureMenu">
      {proc && !table && (
        <>
          <div className="procedureInfo">
            <div className="row">
              <h3>{proc.name}</h3>
              <Favorite item={proc} />
            </div>
            <small>
              {categories[proc.category]} · {proc.system_id} · 게시 {proc.version}판
            </small>
            <details>
              <summary>절차 설명</summary>
              <small>
                {modes[proc.mode]} ·{' '}
                {proc.scope === 'system'
                  ? '시스템 단위'
                  : proc.scope === 'factory'
                    ? '공장 단위'
                    : '범위 미지정'}
              </small>
              {proc.description && <p>{proc.description}</p>}
            </details>
          </div>
          {job &&
            !reader &&
            item(ArrowUpRight, '작업 상세', () => pick(job, false, true), job.no + ' ' + job.name)}
          {proc.jobs.length > 0 &&
            item(reader ? PanelsTopLeft : BookOpenText, reader ? '작업 보기' : 'GSOP 읽기', () =>
              pick(job || proc.jobs[0], !reader),
            )}
          {item(
            History,
            '절차 실행 기록',
            () => records(proc, job),
            runs.length + '건' + (active.length ? ' · 진행 중 ' + active.length + '건' : ''),
          )}
          {item(Network, '업무 흐름', () => map('connections', proc, job))}
          {manage &&
            item(FilePenLine, '편집·시험', () =>
              launch({
                kind: 'edit',
                workflowId: proc.id,
                version: proc.version,
                systemId: proc.system_id,
              }),
            )}
          {manage && item(Copy, '절차 복제', () => sheet('copy'))}
        </>
      )}
      {item(Table2, table ? '절차 보기' : '표 보기', () => showTable(!table))}
      {item(Search, '전체 검색', () => panel('finder'))}
      {systems.length > 0 && (
        <>
          {item(FilePenLine, '저장한 초안', () =>
            launch({
              kind: 'drafts',
              systemId: systems.includes(initial.system) ? initial.system : systems[0],
            }),
          )}
          {item(Plus, '절차 등록', register)}
        </>
      )}
      {item(RefreshCw, '새로고침', () => refresh(), null, loading)}
      {item(UserRound, '내 계정', () => panel('account'))}
    </Modal>
  )
}

function ProcedureBook({ proc, job, reader, pick, detail, close }) {
  const { drawer } = useWork()
  const book = useRef()
  const [width] = useSize(book)
  const [wide, setWide] = useState(false)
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
  function select(item, read = false, inspect = false) {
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
      job={job}
      reader={reader}
      pick={select}
      peers={links.peers}
      stageId={stageId}
    />
  )
  const openTree = small && !focused ? () => showTree(true) : null
  return (
    <div className="book" ref={book}>
      {!small && structure}
      {reader && job ? (
        <Reader proc={proc} job={job} pick={select} openTree={openTree} />
      ) : (
        <TaskFlow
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
      {detail && job && !reader && (
        <Modal title="작업 상세" className="procedureDetail" close={close}>
          <Task proc={proc} job={job} pick={(item) => select(item, false, true)} close={close} />
        </Modal>
      )}
    </div>
  )
}

export default function Guide() {
  const { Header, data, initial, route, patch, register, launch, narrow } = useWork()
  const [table, showTable] = useState(false)
  const [sheet, openSheet] = useState(narrow && route.list ? 'index' : '')
  const [collapsed, toggle] = useState(!route.list)
  const proc = route.id ? data.byId.get(route.id) : data.byId.get(initial.workflow) || data.workflows[0]
  const stale = route.id && (!proc || (route.version != null && proc.version !== route.version))
  const reader = !!route.reader
  const job =
    proc?.byId.get(proc?.byId.get(route.job)?.ownerId || route.job) || (reader ? proc?.jobs[0] : null)
  const pickProc = (p) => {
    patch({
      id: p.id,
      version: p.version,
      job: '',
      reader: undefined,
      detail: undefined,
      list: undefined,
    })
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
  const index = <Index proc={proc} pick={pickProc} />
  const showIndex = !narrow && !collapsed && !table
  const visible = proc && !stale && !table
  const title = visible ? proc.name : '업무 절차'
  return (
    <>
      <Header
        procedureTitle={
          <>
            <button
              className="btn plain procedureListToggle"
              aria-label={showIndex ? '절차 목록 접기' : '절차 목록 펼치기'}
              aria-expanded={showIndex || sheet === 'index'}
              data-open-search
              onClick={() => {
                showTable(false)
                if (narrow) openSheet('index')
                else toggle(showIndex)
              }}
            >
              <Layers size={16} />
              <span>절차 목록</span>
            </button>
            <ChevronRight className="procedureDivider" size={14} />
            <h1 className="bookTitle ell" title={title}>
              {title}
            </h1>
            {visible && <Favorite item={proc} />}
          </>
        }
      >
        {visible && reader && (
          <button className="btn plain exitReader" onClick={() => pick(job)}>
            <PanelsTopLeft size={15} />
            작업 보기
          </button>
        )}
        {visible && (
          <button
            className="btn primary prepareProcedure"
            aria-label="수행 준비"
            title="수행 준비"
            onClick={() =>
              launch({
                kind: 'work',
                workflowId: proc.id,
                version: proc.version,
                systemId: proc.system_id,
              })
            }
          >
            <Play size={15} />
            <span>수행 준비</span>
          </button>
        )}
        <Icon label="절차 더보기" aria-haspopup="dialog" onClick={() => openSheet('more')}>
          <Ellipsis size={21} />
        </Icon>
      </Header>
      {table ? (
        <div className="procTable">
          {data.workflows.map((p) => (
            <button key={p.id} onClick={() => pickProc(p)}>
              <Purpose category={p.category} />
              <b>{p.name}</b>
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
        <div className="guideBody">
          {showIndex && index}
          {!proc || stale ? (
            <Empty
              title={stale ? '선택한 판은 현재 게시되어 있지 않습니다' : '게시된 업무 절차가 없습니다'}
              action={
                stale ? (
                  <button
                    className="btn"
                    onClick={() =>
                      proc
                        ? pickProc(proc)
                        : patch({ id: '', version: null, job: '', reader: undefined, detail: undefined })
                    }
                  >
                    {proc ? '현재 게시본 보기' : '목록으로'}
                  </button>
                ) : (
                  data.managed_systems.length > 0 && (
                    <button className="btn primary" onClick={register}>
                      절차 등록
                    </button>
                  )
                )
              }
            />
          ) : (
            <ProcedureBook
              key={JSON.stringify([proc.id, proc.version])}
              proc={proc}
              job={job}
              reader={reader}
              pick={pick}
              detail={route.detail}
              close={() => patch({ detail: undefined })}
            />
          )}
        </div>
      )}
      {sheet === 'index' && (
        <Modal title="업무 절차 찾기" close={() => openSheet('')} className="procedureDrawer">
          {index}
        </Modal>
      )}
      {sheet === 'more' && (
        <ProcedureMenu
          proc={stale ? null : proc}
          job={job}
          reader={reader}
          pick={pick}
          sheet={openSheet}
          table={table}
          showTable={showTable}
        />
      )}
      {sheet === 'copy' && visible && data.managed_systems.includes(proc.system_id) && (
        <CopyProcedure key={proc.id + ':' + proc.version} proc={proc} dismiss={() => openSheet('')} />
      )}
    </>
  )
}
