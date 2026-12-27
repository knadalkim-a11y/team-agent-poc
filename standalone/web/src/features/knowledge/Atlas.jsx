import './atlas.css'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Braces,
  Check,
  ChevronRight,
  CircleDot,
  GitFork,
  Network as Tree,
  PanelRightOpen,
  Plus,
  Rows3,
  Search,
  SlidersHorizontal,
  Waypoints,
  X,
} from 'lucide-react'
import { categories, filterProcedures, kind } from '../../domain/graph/model.js'
import { overview, related } from './layout.js'
import Network from './Network.jsx'
import { MapExits, LargeGraph } from './Clarity.jsx'
import {
  Empty,
  Facts,
  Heading,
  Icon,
  JobIcon,
  Modal,
  ProcedureLink,
  SearchBox,
  Select,
  Tabs,
  useWork,
  useSize,
} from '../../shared/WorkspaceUI.jsx'

const mapTabs = [
  ['all', '전체 업무', null, Tree],
  ['connections', '업무 연결', null, Waypoints],
  ['apis', 'API 관계', null, Braces],
]
const blank = { query: '', system: '', category: '', connected: false }
function Legend({ view, items }) {
  return (
    <footer className="legend">
      {view === 'all' ? (
        <>
          {Object.entries(categories).map(([key, text]) => (
            <span key={key} className={key}>
              <i />
              {text} {items.filter((p) => p.category === key).length}
            </span>
          ))}
          <div className="grow" />
          <span className="dash">시스템 소속</span>
        </>
      ) : (
        <>
          <span className={view === 'apis' ? 'solid' : 'dash'}>
            {view === 'apis' ? 'API 사용' : '단계 소속'}
          </span>
          {view === 'connections' && <span className="arrow">실행 경로</span>}
          <span className="fieldLine">결과 → 입력</span>
          <span className="directionKey receive">입력</span>
          <span className="directionKey send">전달</span>
          <div className="grow" />
          <span className="wide">게시 설정</span>
        </>
      )}
    </footer>
  )
}
function Filters({ filter, setFilter }) {
  const { data } = useWork()
  return (
    <>
      <Select
        label="시스템"
        value={filter.system}
        change={(system) => setFilter({ ...filter, system })}
        options={[['', '전체 시스템'], ...data.systems.map((s) => [s, s])]}
      />
      <Select
        label="업무 목적"
        value={filter.category}
        change={(category) => setFilter({ ...filter, category })}
        options={[['', '전체 목적'], ...Object.entries(categories)]}
      />
    </>
  )
}
function Directory({ items, onPick, empty }) {
  if (!items.length) return empty
  return (
    <div className="directory">
      {items.map((proc) => (
        <ProcedureLink
          key={proc.id}
          proc={proc}
          sub={
            proc.system_id +
            ' · ' +
            categories[proc.category] +
            ' · ' +
            proc.stages.length +
            '단계 · 작업 ' +
            proc.jobs.length +
            '개 · 게시 ' +
            proc.version +
            '판'
          }
          onClick={() => onPick(proc)}
        />
      ))}
    </div>
  )
}

function EdgeRow({ edge, outgoing = false, focus }) {
  const { origin, dest } = edge
  const peer = outgoing ? edge.to : edge.from
  return (
    <button className="edgeRow" onClick={() => focus(peer)}>
      <b className={outgoing ? 'edgeKind out' : 'edgeKind'}>{outgoing ? '전달' : '입력'}</b>
      <span>
        {peer.no} {peer.name}
      </span>
      <small title={origin.path + ' → ' + dest.name}>
        {origin.label}
        <span className={origin.label === dest.label ? 'sameField' : undefined}>
          {' → ' + dest.label}
        </span>
      </small>
    </button>
  )
}

function Detail({ proc, job, stage, view, select, close, overlay }) {
  const { guide, tools, map, records, data } = useWork()
  const [tab, setTab] = useState(view === 'apis' ? 'api' : 'steps')
  const runs = data.history.filter(
    (r) => r.workflow_id === proc.id && (!job || r.version === proc.version),
  )
  const focus = (member) => select({ job: member?.id || '', stage: '' })
  const members = tab === 'api' ? proc.calls : proc.jobs
  const ref = useRef()
  useEffect(() => {
    if (overlay)
      ref.current?.querySelector('button[aria-label="상세 닫기"]')?.focus({ preventScroll: true })
  }, [overlay])
  useEffect(() => {
    ref.current.scrollTop = 0
    const list = ref.current.querySelector('.detailList')
    const picked = list.querySelector('[aria-current]')
    if (list.scrollHeight > list.clientHeight) {
      list.scrollTop = picked
        ? Math.max(
            0,
            list.scrollTop +
              picked.getBoundingClientRect().top -
              list.getBoundingClientRect().top -
              list.clientHeight / 2,
          )
        : 0
    }
  }, [job?.id, stage?.id, tab])
  const content = (
    <div className="detailScroll" ref={ref}>
      <div className="summary">
        <Heading proc={proc}>
          <Icon label="상세 닫기" onClick={close}>
            <X size={17} />
          </Icon>
        </Heading>
        <Facts proc={proc} />
        <div className="row actions">
          <button className="btn primary" onClick={() => guide(proc, job)}>
            절차 열기
          </button>
          <button className="btn" onClick={() => guide(proc, job, true)}>
            GSOP 읽기
          </button>
        </div>
      </div>
      {stage && (
        <div key={stage.id} className="nodeDetail">
          <div className="row">
            <strong>
              {stage.number}단계 · {stage.name}
            </strong>
            <div className="grow" />
            <Icon label="단계 선택 해제" onClick={() => focus(null)}>
              <X size={14} />
            </Icon>
          </div>
          {stage.instructions && <p>{stage.instructions}</p>}
          {stage.jobs.map((item) => (
            <button key={item.id} className="link" onClick={() => focus(item)}>
              <JobIcon job={item} />
              {item.no} {item.name}
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
      {job && (
        <div key={job.id} className="nodeDetail">
          <div className="row">
            <small>
              {job.stageNo}단계 · {job.stage}
            </small>
            <div className="grow" />
            <Icon label="작업 선택 해제" onClick={() => focus(null)}>
              <X size={14} />
            </Icon>
          </div>
          <button className="link" onClick={() => guide(proc, job)}>
            {job.no} {job.name}
            <ChevronRight size={15} />
          </button>
          {job.instructions && <p>{job.instructions}</p>}
          {job.op ? (
            <button className="link" onClick={() => tools(job.op, job, proc)}>
              <Braces size={15} />
              {job.op.name} · {job.op.version}판
            </button>
          ) : (
            <small>{job.api ? '명세 확인 불가' : kind(job) + ' 작업'}</small>
          )}
          {view === 'connections' && job.outcomes && <MapExits {...{ proc, job, focus }} />}
          {job.sources.map((edge) => (
            <EdgeRow key={edge.dest.name} edge={edge} focus={focus} />
          ))}
          {job.targets.map((edge) => (
            <EdgeRow
              key={JSON.stringify([edge.to.id, edge.dest.name])}
              edge={edge}
              outgoing
              focus={focus}
            />
          ))}
        </div>
      )}
      <div className="detailList">
        <Tabs
          label="절차 연결"
          items={[
            ['steps', '단계와 작업', proc.jobs.length],
            ['api', 'API 사용', proc.calls.length],
            ['data', '입력 연결', proc.flows.length],
          ]}
          value={tab}
          change={setTab}
        />
        {tab === 'data' ? (
          proc.flows.length ? (
            proc.flows.map(({ from, to, origin, dest }) => (
              <button key={JSON.stringify([to.id, dest.name])} className="jump" onClick={() => focus(to)}>
                <GitFork size={16} className="teal" />
                <span>
                  <strong>
                    {from.no} → {to.no} {to.name}
                  </strong>
                  <small>
                    {origin.label} → {dest.label}
                  </small>
                </span>
                <ChevronRight size={14} />
              </button>
            ))
          ) : (
            <Empty title="연결된 결과 필드가 없습니다" />
          )
        ) : members.length ? (
          members.map((member) => (
            <React.Fragment key={member.id}>
              {tab === 'steps' && member.no.endsWith('.1') && (
                <h4>
                  {member.stageNo}단계 · {member.stage}
                </h4>
              )}
              <button
                className={'jump ' + (job === member ? 'active' : '')}
                aria-current={job === member || undefined}
                onClick={() => focus(member)}
              >
                <JobIcon job={member} />
                <span>
                  <strong>{tab === 'api' ? member.op.name : member.no + ' ' + member.name}</strong>
                  {tab === 'api' && (
                    <small>
                      {member.no} {member.name} · {member.op.version}판
                    </small>
                  )}
                </span>
                <ChevronRight size={14} />
              </button>
            </React.Fragment>
          ))
        ) : (
          <Empty title="표시할 작업이 없습니다" />
        )}
      </div>
    </div>
  )
  return (
    <aside className="mapDetail" aria-label="절차 정보">
      {content}
      <div className="detailFoot">
        {view !== 'connections' && (
          <button onClick={() => map('connections', proc, job)}>
            <Waypoints size={15} />
            업무 연결
          </button>
        )}
        {view !== 'apis' && (
          <button onClick={() => map('apis', proc, job)}>
            <Braces size={15} />
            API 관계
          </button>
        )}
        <button onClick={() => records(proc, job)}>
          실행 기록 {runs.length}
          <ChevronRight size={14} />
        </button>
      </div>
    </aside>
  )
}

export default function Atlas() {
  const { data, Header, route, patch, guide, register, narrow } = useWork()
  const area = useRef()
  const [width] = useSize(area)
  const overlay = width ? width <= 960 : narrow
  const view = route.view || 'all',
    all = view === 'all'
  const filter = route.filter || blank
  const [search, setSearch] = useState('')
  const [dialog, show] = useState('')
  const rows = useMemo(() => filterProcedures(data.workflows, filter), [data, filter])
  const dataSet = all ? rows : data.workflows
  const selected = route.id && dataSet.find((p) => p.id === route.id)
  const only = all && !narrow && dataSet.length === 1
  const proc = selected || ((!all || only) && !route.id ? dataSet[0] : null)
  const stale = route.version != null && (!proc || proc.version !== route.version)
  const job = !stale && proc?.byId.get(route.job)
  const graph = useMemo(
    () =>
      all ? overview(rows) : proc && !stale ? related(proc, view === 'apis') : { nodes: [], links: [] },
    [rows, view, proc, stale],
  )
  const choose = (p, values = {}) => {
    patch({ id: p.id, version: p.version, job: '', stage: '', detail: true, list: false, ...values })
    show('')
  }
  function switchView(next) {
    if (view === next) return
    const p = proc || dataSet[0] || data.workflows[0]
    const keep = p && job && (next !== 'apis' || job.op)
    const reset = next === 'all' && p && !rows.includes(p)
    patch({
      view: next,
      filter: reset ? blank : filter,
      list: false,
      detail: next !== 'all' && !overlay,
      id: p?.id,
      version: p?.version,
      job: keep ? job.id : '',
      stage: '',
    })
  }
  function update(next) {
    patch({ filter: next, id: '', version: null, job: '', stage: '', detail: false })
  }
  function select(node) {
    if (node.system) {
      update({ ...filter, system: filter.system === node.system ? '' : node.system })
      return
    }
    if (node.stage) {
      choose(proc, { stage: node.stage.id })
      return
    }
    if (node.proc) {
      choose(node.proc)
      return
    }
    if (node.job) choose(proc, { job: node.job.id })
  }
  const focus =
    all && route.detail && selected
      ? 'proc:' + selected.id
      : !all && job && (view !== 'apis' || job.op)
        ? 'j:' + job.id
        : !all && route.stage
          ? 's:' + route.stage
          : ''
  const empty = !data.workflows.length ? (
    <Empty
      title="게시된 업무 절차가 없습니다"
      action={
        data.managed_systems.length > 0 && (
          <button className="btn primary" onClick={register}>
            <Plus size={15} />
            절차 등록
          </button>
        )
      }
    >
      {data.managed_systems.length
        ? '절차를 등록하고 게시하면 지도에서 살펴볼 수 있습니다.'
        : '접근할 수 있는 시스템에 게시된 절차가 이곳에 표시됩니다.'}
    </Empty>
  ) : (
    <Empty
      title="조건에 맞는 절차가 없습니다"
      action={
        <button className="btn" onClick={() => update(blank)}>
          필터 초기화
        </button>
      }
    />
  )
  const detail = !stale && proc && (route.detail ?? (!overlay && (!all || only)))
  return (
    <>
      <Header tabs={<Tabs label="업무 지도 보기" items={mapTabs} value={view} change={switchView} />}>
        <button className="btn" onClick={() => patch({ list: !route.list, detail: false })}>
          {route.list ? (
            <>
              <Tree size={15} />
              지도 보기
            </>
          ) : (
            <>
              <Rows3 size={15} />
              목록 보기
            </>
          )}
        </button>
      </Header>
      <div className="atlasControls">
        {all ? (
          <>
            <div className="segments">
              <button
                aria-pressed={!filter.connected}
                onClick={() => update({ ...filter, connected: false })}
              >
                전체 {data.workflows.length}
              </button>
              <button
                aria-pressed={filter.connected}
                onClick={() => update({ ...filter, connected: true })}
              >
                입력 연결
              </button>
            </div>
            <div className="wide">
              <SearchBox value={filter.query} primary change={(query) => update({ ...filter, query })} />
            </div>
            <Icon className="narrow" data-open-search label="절차 검색" onClick={() => show('filters')}>
              <Search size={16} />
            </Icon>
            <div className="row wide">
              <Filters filter={filter} setFilter={update} />
            </div>
            <button className="btn" onClick={() => show('filters')}>
              <SlidersHorizontal size={15} />
              필터
              {!!(filter.system || filter.category || filter.query) && (
                <CircleDot size={10} className="blue" />
              )}
            </button>
            <div className="grow" />
            <small>
              절차 <b>{rows.length}</b>개
            </small>
          </>
        ) : (
          <>
            <button
              className="btn selectProc"
              data-open-search
              onClick={() => {
                setSearch('')
                show('picker')
              }}
            >
              <Search size={15} />
              <span className="ell">{proc?.name || '절차 찾기'}</span>
              <kbd>/</kbd>
            </button>
            {view === 'connections' ? (
              <small className="wide">
                실행 경로와 전달값 · 작업을 누르면 분기 이유를 볼 수 있습니다
              </small>
            ) : (
              <small className="wide">
                게시 {proc?.version}판 · API 호출 작업 {proc?.calls.length || 0}개
              </small>
            )}
            <span className="grow" />
            {proc && !stale && !detail && !route.list && (
              <Icon label="절차 정보 펼치기" onClick={() => patch({ detail: true })}>
                <PanelRightOpen size={16} />
              </Icon>
            )}
            {proc && !stale && (
              <button className="link" onClick={() => guide(proc, job)}>
                절차 열기
                <ArrowRight size={14} />
              </button>
            )}
          </>
        )}
      </div>
      <div className="atlasBody" ref={area}>
        {stale ? (
          <Empty
            title="선택한 게시본이 변경되었거나 내려갔습니다"
            action={
              <button className="btn" onClick={() => update(blank)}>
                목록 갱신
              </button>
            }
          />
        ) : route.list || !dataSet.length ? (
          <Directory items={dataSet} onPick={(p) => choose(p)} empty={empty} />
        ) : (
          <div className="drawing" inert={Boolean(detail && overlay && width <= 580)}>
            {view === 'connections' && proc?.stages?.length > 6 ? (
              <LargeGraph
                key={proc.id + proc.version}
                proc={proc}
                graph={graph}
                selected={focus}
                select={select}
                label="업무 연결"
              />
            ) : graph.nodes.length ? (
              <Network
                key={all ? view : JSON.stringify([view, proc.id, proc.version])}
                graph={graph}
                selected={focus}
                select={select}
                label={mapTabs.find((t) => t[0] === view)[1]}
              />
            ) : (
              <Empty
                title="연결된 API가 없거나 명세를 볼 수 없습니다"
                action={
                  <button className="btn" onClick={() => switchView('connections')}>
                    단계와 작업 보기
                  </button>
                }
              />
            )}
            <Legend view={view} items={rows} />
          </div>
        )}
        {detail && !route.list && (
          <Detail
            key={view + proc.id}
            overlay={overlay}
            proc={proc}
            job={job}
            stage={proc.stages.find((item) => item.id === route.stage)}
            view={view}
            select={patch}
            close={() => patch({ detail: false, job: '', stage: '' })}
          />
        )}
      </div>
      {dialog === 'filters' && (
        <Modal title="업무 지도 필터" close={() => show('')}>
          <div className="filterBody">
            <SearchBox autoFocus value={filter.query} change={(query) => update({ ...filter, query })} />
            <Filters filter={filter} setFilter={update} />
            <div className="row">
              <button className="btn" onClick={() => update(blank)}>
                초기화
              </button>
              <span className="grow" />
              <button className="btn primary" onClick={() => show('')}>
                <Check size={16} />
                절차 {rows.length}개 보기
              </button>
            </div>
          </div>
        </Modal>
      )}
      {dialog === 'picker' && (
        <Modal title="절차 찾기" close={() => show('')}>
          <SearchBox value={search} autoFocus change={setSearch} />
          <Directory
            items={filterProcedures(data.workflows, { query: search })}
            onPick={(p) => choose(p)}
            empty={<Empty title="검색된 절차가 없습니다" />}
          />
        </Modal>
      )}
    </>
  )
}
