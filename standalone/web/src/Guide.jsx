import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  Braces,
  Cable,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  FilePenLine,
  FoldVertical,
  History,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelsTopLeft,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  UnfoldVertical,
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
  useMedia,
  useWork,
} from './shared.jsx'
import Flow, { BindingList } from './Flow.jsx'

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

function Dependencies({ job, pick }) {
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

function Structure({ proc, job, pick, reader }) {
  const { map, records, data } = useWork()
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
  const runs = data.runs.filter((run) => run.workflow_id === proc.id && run.version === proc.version)
  const active = runs.filter((run) => !run.closed_at && !['completed', 'cancelled'].includes(run.status))
  useEffect(() => {
    if (!job) return
    setFold((prev) => {
      const next = new Set(prev)
      next.delete(job.stageId)
      return next
    })
  }, [job?.id])
  useEffect(() => {
    tree.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [job?.id, fold])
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
      <div className="runEntry">
        <button className="row" onClick={() => records(proc, job)}>
          <History size={14} />
          실행 기록 {runs.length}건
          <span className="grow" />
          {active.length > 0 && <span className="blue">진행 중 {active.length}건</span>}
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="stageScroll" ref={tree}>
        {matches.map((stage) => {
          const expanded = !!query || !fold.has(stage.id)
          return (
            <div key={stage.id} className={'stage ' + (job?.stageId === stage.id ? 'current' : '')}>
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
                    aria-current={job === item ? 'step' : undefined}
                    onClick={() => pick(item, reader)}
                  >
                    <small>{item.no}</small>
                    <span>{item.name}</span>
                    <JobIcon job={item} />
                    {job === item && <ChevronRight size={13} />}
                  </button>
                ))}
            </div>
          )
        })}
        {!matches.length && <Empty title="단계나 작업을 찾을 수 없습니다" />}
      </div>
      <div className="treeFoot">
        <span>
          <Braces size={14} className="blue" /> API 작업
        </span>
        <span className="grow" />
        <button onClick={() => map('connections', proc, job)}>
          <Network size={15} />
          단계 그래프
        </button>
      </div>
    </section>
  )
}

function Reader({ proc, job, pick }) {
  const active = useRef()
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'start' })
  }, [proc.id, proc.version, job.id])
  return (
    <section className="reader" aria-label="GSOP">
      <div className="row readerBar">
        <BookOpenText size={16} />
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
                <Dependencies job={item} pick={(j) => pick(j, true)} />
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

function Task({ proc, job, pick }) {
  const { map, record, data, launch } = useWork()
  const [detail, set] = useState(false)
  const current = proc.jobs.indexOf(job)
  const runs = data.runs.filter((r) => r.workflow_id === proc.id && r.version === proc.version)
  const lookup = (item) => {
    set(false)
    pick(item, false)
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
        {job.uses && (
          <ol className="c71-chain-list">
            {job.uses.map((c) => (
              <li key={c.id}>
                <span>{c.order}</span>
                <div>
                  <b>{c.op?.name || '접근 제한'}</b>
                  {c.sources.map((e) => (
                    <small key={e.dest.name}>
                      {e.from.no} {e.from.op.name} · {e.origin.label} → {e.dest.label}
                    </small>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
        {job.instructions && <p className="instructions">{job.instructions}</p>}
        {!!runs.length && (
          <button className="recordLink" onClick={() => record(runs[0].id, job.id)}>
            <History size={14} />
            <span>최근 실행 · {date(runs[0].created_at)}</span>
            <State value={runs[0].status} />
            <ChevronRight size={14} />
          </button>
        )}
        {job.op ? (
          <Flow proc={proc} job={job} onPick={lookup} />
        ) : (
          <BindingList job={job} pick={lookup} />
        )}
        {job.op && <Dependencies job={job} pick={lookup} />}
        <CheckLine job={job} />
      </div>
      <footer className="taskFoot">
        {job.op && (
          <button className="link" onClick={() => set(true)}>
            <Cable size={15} />
            데이터 연결
          </button>
        )}
        <button className="link" onClick={() => map('connections', proc, job)}>
          <Network size={14} />
          연결 근거
        </button>
        <span className="grow" />
        <button
          className="btn"
          onClick={() =>
            launch({ kind: 'work', workflowId: proc.id, version: proc.version, systemId: proc.system_id })
          }
        >
          업무 열기
          <ArrowUpRight size={14} />
        </button>
      </footer>
      {detail && (
        <Modal title={job.no + ' ' + job.name + ' · 데이터 연결'} close={() => set(false)} large>
          <p>
            게시 {proc.version}판 · {job.op.name} {job.op.version}판
          </p>
          <BindingList job={job} pick={lookup} />
        </Modal>
      )}
    </section>
  )
}

function CopyProcedure({ proc }) {
  const { bridge, locks, launch } = useWork()
  const [name, setName] = useState(null)
  const request = useAction(locks)
  function close() {
    if (locks.pending) return
    setName(null)
    request.setError('')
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
    <>
      <Icon label="절차 복제" aria-haspopup="dialog" onClick={() => setName(proc.name + ' 복사본')}>
        <Copy size={16} />
      </Icon>
      {name !== null && (
        <Modal title="절차 복제" close={close}>
          <form className="aStack" onSubmit={copy}>
            <p>
              {proc.system_id}에 게시된 {proc.version}판의 단계, 작업과 API 연결을 새 초안에 복사합니다.
              실행 기록은 원본에 남습니다.
            </p>
            <Field
              label="새 절차 이름"
              value={name}
              change={setName}
              autoFocus
              disabled={request.pending}
            />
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
      )}
    </>
  )
}

function completionLabel(job) {
  if (!job.uses) return blocks[job.block]
  return job.human_confirmation !== false ? '담당자 확인' : '조회 후 진행'
}

export default function Guide() {
  const { Header, data, initial, route, patch, register, launch, map } = useWork()
  const [table, showTable] = useState(false)
  const [collapsed, toggle] = useState(false)
  const [sheet, openSheet] = useState('')
  const small = useMedia('(max-width: 767px)')
  const mid = useMedia('(max-width: 1100px)')
  const proc = route.id ? data.byId.get(route.id) : data.byId.get(initial.workflow) || data.workflows[0]
  const stale = route.id && (!proc || (route.version != null && proc.version !== route.version))
  const job = proc?.byId.get(proc?.byId.get(route.job)?.ownerId || route.job) || proc?.jobs[0]
  const reader = !!route.reader
  const active = !!route.job || reader
  const create = data.managed_systems.length > 0
  const pickProc = (p) => {
    patch({ id: p.id, version: p.version, job: '', reader: false })
    openSheet('')
    showTable(false)
  }
  function pick(item, read = false) {
    patch({ id: proc.id, version: proc.version, job: item.id, reader: read })
    openSheet('')
  }
  const index = <Index proc={proc} pick={pickProc} />
  const showIndex = !mid && !collapsed && !table
  const structure = proc && (
    <Structure
      key={JSON.stringify([proc.id, proc.version])}
      proc={proc}
      job={job}
      reader={reader}
      pick={pick}
    />
  )
  const work =
    job &&
    (reader ? <Reader proc={proc} job={job} pick={pick} /> : <Task proc={proc} job={job} pick={pick} />)
  return (
    <>
      <Header>
        {mid && (
          <Icon label="절차 검색" data-open-search onClick={() => openSheet('index')}>
            <Search size={17} />
          </Icon>
        )}
        {!mid && !table && (
          <Icon
            label={collapsed ? '절차 목록 펼치기' : '절차 목록 접기'}
            onClick={() => toggle(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </Icon>
        )}
        <button
          className="btn plain tableToggle"
          aria-label={table ? '절차 보기' : '표 보기'}
          title={table ? '절차 보기' : '표 보기'}
          onClick={() => showTable(!table)}
        >
          <Table2 size={15} />
          <span>{table ? '절차 보기' : '표 보기'}</span>
        </button>
        {create && (
          <button
            className="btn draftsButton"
            onClick={() =>
              launch({
                kind: 'drafts',
                systemId: data.managed_systems.includes(initial.system)
                  ? initial.system
                  : data.managed_systems[0],
              })
            }
          >
            저장한 초안
          </button>
        )}
        {create && (
          <button className="btn primary" onClick={register}>
            <Plus size={16} />
            절차 등록
          </button>
        )}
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
                      proc ? pickProc(proc) : patch({ id: '', version: null, job: '', reader: false })
                    }
                  >
                    {proc ? '현재 게시본 보기' : '목록으로'}
                  </button>
                ) : (
                  create && (
                    <button className="btn primary" onClick={register}>
                      절차 등록
                    </button>
                  )
                )
              }
            />
          ) : (
            <div className="book">
              <div className="bookHead">
                <div className="row bookMeta">
                  <Purpose category={proc.category} />
                  <small>
                    {proc.system_id} · 게시 {proc.version}판
                  </small>
                  <button className="link" onClick={() => map('connections', proc, job)}>
                    <Network size={14} />
                    업무 흐름
                  </button>
                  <div className="grow" />
                  {data.managed_systems.includes(proc.system_id) && (
                    <button
                      className="btn plain"
                      title="저장한 초안 편집과 시험"
                      onClick={() =>
                        launch({
                          kind: 'edit',
                          workflowId: proc.id,
                          version: proc.version,
                          systemId: proc.system_id,
                        })
                      }
                    >
                      <FilePenLine size={16} />
                      편집·시험
                    </button>
                  )}
                  {job && (
                    <button className="btn light" onClick={() => pick(job, !reader)}>
                      {reader ? (
                        <>
                          <PanelsTopLeft size={16} />
                          작업 보기
                        </>
                      ) : (
                        <>
                          <BookOpenText size={16} />
                          GSOP 읽기
                        </>
                      )}
                    </button>
                  )}
                  <button
                    className="btn primary"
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
                    수행 준비
                  </button>
                </div>
                <div className="row bookTitle">
                  <h2>{proc.name}</h2>
                  <Favorite item={proc} />
                  {data.managed_systems.includes(proc.system_id) && (
                    <CopyProcedure key={proc.id + ':' + proc.version} proc={proc} />
                  )}
                </div>
                <div className="row bookSub">
                  <CircleDot size={14} />
                  <span>
                    {modes[proc.mode]} ·{' '}
                    {proc.scope === 'system'
                      ? '시스템 단위'
                      : proc.scope === 'factory'
                        ? '공장 단위'
                        : '범위 미지정'}
                  </span>
                  {proc.description && (
                    <>
                      <ArrowRight size={14} />
                      <span className="ell" title={proc.description}>
                        {proc.description}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="bookGrid">
                {structure}
                {!small && work}
              </div>
              {small && active && work && (
                <Modal
                  title={reader ? 'GSOP 읽기' : '작업 안내'}
                  close={() => patch({ job: '', reader: false })}
                  large
                >
                  {work}
                </Modal>
              )}
            </div>
          )}
        </div>
      )}
      {sheet && (
        <Modal title="업무 절차 찾기" close={() => openSheet('')} large>
          {index}
        </Modal>
      )}
    </>
  )
}
