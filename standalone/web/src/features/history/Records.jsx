import '../knowledge/atlas.css'
import { archivedNarrative } from '../simulation/narrative.js'
import { ReplayPlayer } from '../simulation/Playback.jsx'
import { Play, X } from 'lucide-react'
import { SavedOutput } from '../../shared/dataflow/Trace.jsx'
import { OutcomeStatus } from '../../shared/dataflow/Outcome.jsx'
import { Timeline, ActualPath, VerdictBadge } from '../knowledge/Clarity.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  CircleCheck,
  FileClock,
  History,
  Network as Tree,
} from 'lucide-react'
import { date, findText, receipts } from '../../domain/graph/model.js'
import { actual } from '../knowledge/layout.js'
import Network from '../knowledge/Network.jsx'
import {
  CheckLine,
  Empty,
  JobIcon,
  SearchBox,
  Select,
  State,
  Tabs,
  useWork,
} from '../../shared/WorkspaceUI.jsx'
import { Endpoint } from '../knowledge/Flow.jsx'

function runProgress(run) {
  if (run.unit84?.kind === 'api') return '이 API만 조회'
  if (run.unit84) return run.completed + ' / ' + run.total + '개 작업 완료'
  if (!run.total) return '수행 대상 없음'
  return (
    run.completed +
    ' / ' +
    run.total +
    '개 완료' +
    (run.handled ? ' · 실패 후 분기 ' + run.handled + '건' : '')
  )
}

function Record({ run }) {
  const { Header, data, route, patch, guide, launch } = useWork()
  const record = data.record
  const archived = useMemo(() => archivedNarrative(record), [record])
  const [replay, toggleReplay] = useState(route.entry === 'replay95')
  const path = useRef(null)
  const selected = record.attempts.find((item) => item.id === route.attempt)
  const job =
    record.byId.get(selected?.job_id || route.job) ||
    record.jobs.find((item) => item.status === 'review_required') ||
    record.jobs.find((item) => item.current_attempt) ||
    record.jobs[0]
  const usedApi =
    record.unit84?.kind === 'api'
      ? job?.uses?.find((c) => c.api.connection_id === record.unit84.connectionId)?.op
      : job?.op
  const attempts = record.attempts.filter((a) => a.job_id === job?.id)
  const focus = selected || attempts.find((item) => item.id === job?.current_attempt) || attempts.at(-1)
  const graph = useMemo(() => actual(record), [record])
  const links = useMemo(() => receipts(record), [record])
  const prior = links.filter((link) => link.to === focus),
    later = links.filter((link) => link.from === focus)
  const proc = data.byId.get(record.workflow_id)
  const revised = prior.some(
    ({ from, link }) => link.from.current_attempt && link.from.current_attempt !== from.id,
  )
  const choose = (job, attempt) => patch({ job: job.id, attempt: attempt?.id || '', diagram: false })
  const title = record.name + ' · 게시 ' + record.version + '판'
  const active = useRef()
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [job?.id])
  return (
    <>
      <Header>
        <button className="btn" onClick={() => patch({ run: '', job: '', attempt: '', diagram: false })}>
          <ArrowLeft size={14} />
          기록 목록
        </button>
        {!!record.attempts.length && (
          <button
            className="btn"
            aria-label={route.diagram ? '기록 보기' : '시도 관계도'}
            onClick={() => patch({ diagram: !route.diagram })}
          >
            <Tree size={15} />
            <span className="wide">{route.diagram ? '기록 보기' : '시도 관계도'}</span>
          </button>
        )}
      </Header>
      <div className="receiptHead" ref={path}>
        <div className="row wrap">
          <OutcomeStatus run={run} />
          {run.unit84 && (
            <strong className="unitScope84">
              {run.unit84.label} · {run.unit84.title}
            </strong>
          )}
          <small>
            {run.system_id} · {run.factory_name || '시스템 전체'} · {date(run.created_at)} 시작 ·{' '}
            {date(run.closed_at || run.updated_at)} 종료
          </small>
          <span className="grow" />
          {!route.diagram && archived.length > 0 && (
            <button
              type="button"
              className="link replay95"
              aria-pressed={replay}
              onClick={() => toggleReplay((v) => !v)}
              title="저장된 기록으로만 설명합니다. API를 다시 호출하지 않습니다."
            >
              {replay ? <X size={14} /> : <Play size={14} />}
              {replay ? '재생 닫기' : '기록 재생'}
            </button>
          )}
          {proc?.byId?.has(job?.id) && (
            <button
              type="button"
              className="link"
              onClick={() =>
                launch({
                  kind: 'edit',
                  systemId: run.system_id,
                  workflowId: run.workflow_id,
                  jobId: job.id,
                  origin83:
                    '게시 ' +
                    run.version +
                    '판 · ' +
                    job.name +
                    ' · ' +
                    (run.outcome?.reason || run.outcome?.label || '수행 기록'),
                })
              }
            >
              <History size={14} />이 작업 개선
            </button>
          )}
          {run.published && (
            <button className="link" onClick={() => guide(proc, proc.byId.get(job?.id), true)}>
              <BookOpenText size={14} />
              같은 판 GSOP
            </button>
          )}
        </div>
        <h2>{title}</h2>
        <small>
          게시 {run.version}판 · 실행 {run.id} · {runProgress(run)}
          {!run.published ? ' · 이전 게시본' : ''}
        </small>
        {run.outcome?.reason && (
          <div className={'why83 ' + (run.outcome.state === 'incomplete' ? 'warn83' : '')}>
            <span>
              {run.outcome.reason}
              {run.outcome.recovered ? ' · ' + run.outcome.recovered : ''}
            </span>
            {record.byId.has(run.outcome.source) && (
              <button className="link" onClick={() => choose(record.byId.get(run.outcome.source))}>
                근거 보기
              </button>
            )}
          </div>
        )}
        {!route.diagram && <ActualPath record={record} choose={choose} />}
        {!route.diagram && replay && archived.length > 0 && (
          <div className="replayBody95">
            <ReplayPlayer
              key={record.id}
              container={path}
              beats={archived}
              mode="기록 설명"
              archive={(beat) =>
                choose(
                  record.byId.get(beat.key),
                  record.attempts.find((a) => a.id === beat.attempt),
                )
              }
            />
          </div>
        )}
      </div>
      {route.diagram ? (
        <div className="drawing">
          <Network
            label="실행 시도와 실제 입력 출처"
            selected={focus ? 'a:' + focus.id : ''}
            graph={graph}
            select={(node) => (node.job ? choose(node.job, node.attempt) : patch({ diagram: false }))}
          />
          <footer className="legend">
            <span className="dash">실행 시도</span>
            <span className="fieldLine">확인된 입력 출처 {links.length}건</span>
          </footer>
        </div>
      ) : (
        <div className="receiptBody">
          <div className="receiptIndex">
            {record.jobs.map((item) => (
              <button
                key={item.id}
                ref={item === job ? active : null}
                aria-current={item === job ? 'true' : undefined}
                className="jump"
                onClick={() => choose(item)}
              >
                <JobIcon job={item} />
                <span>
                  <strong>
                    {item.no} {item.name}
                  </strong>
                  <small>
                    {item.verdicts?.length > 1
                      ? item.verdicts.map((d) => d.label).join(' → ')
                      : item.stage}
                  </small>
                </span>
                {item.verdicts?.length === 1 ? (
                  <VerdictBadge event={item.verdicts[0]} />
                ) : item.verdicts?.length > 1 ? (
                  <small>{item.verdicts.length}회 판정</small>
                ) : (
                  <>
                    {run.unit84?.kind === 'api' && item.status === 'completed' ? (
                      <small>API만 조회</small>
                    ) : (
                      <State value={item.status} />
                    )}
                  </>
                )}
              </button>
            ))}
          </div>
          {job && (
            <section className="receipt" key={job.id}>
              <Select
                className="jobSelect"
                label="기록 작업 선택"
                value={job.id}
                change={(id) => choose(record.byId.get(id))}
                options={record.jobs.map((j) => [j.id, j.no + ' ' + j.name])}
              />
              <div className="row wrap">
                <h3>
                  {job.no} {job.name}
                </h3>
                {job.verdicts?.length ? (
                  <VerdictBadge event={job.verdicts.at(-1)} />
                ) : (
                  <>
                    {run.unit84?.kind === 'api' && job.status === 'completed' ? (
                      <small>API만 조회</small>
                    ) : (
                      <State value={job.status} />
                    )}
                  </>
                )}
                <span className="grow" />
                <button
                  className="btn primary"
                  onClick={() =>
                    launch({
                      kind: 'record',
                      workflowId: run.workflow_id,
                      runId: run.id,
                      jobId: job.id,
                      attemptId: focus?.id,
                      systemId: run.system_id,
                      factoryId: run.factory_id,
                    })
                  }
                >
                  저장 기록 열기
                  <ArrowUpRight size={14} />
                </button>
              </div>
              {focus?.outputs84?.length > 0 && <SavedOutput calls={focus.outputs84} />}
              {focus?.inputs83?.length > 0 && (
                <details className="inputs83">
                  <summary>입력 출처</summary>
                  {focus.inputs83.map((i, n) => (
                    <div key={n}>
                      <strong>
                        {i.name} · {i.value}
                      </strong>
                      <small>
                        {i.api} · {i.label}
                        {i.from ? ' · ' + i.from : ''}
                      </small>
                    </div>
                  ))}
                </details>
              )}
              {usedApi && (
                <div className="row wrap">
                  <strong>
                    {usedApi.name} · {usedApi.version}판
                  </strong>
                  <Endpoint op={usedApi} />
                </div>
              )}
              {job.instructions && <p className="instructions">{job.instructions}</p>}
              <CheckLine job={job} />
              <Timeline items={job.verdicts} />
              {job.chosen?.to && (
                <div className="nextHistory82">
                  <span>선택 경로 · {job.chosen.caption}</span>
                  <button
                    className="link"
                    type="button"
                    onClick={() => choose(record.byId.get(job.chosen.to))}
                  >
                    {record.byId.get(job.chosen.to)?.name}
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
              <h4>
                {job.verdicts?.length && !job.op ? '판정 기록' : '실행 시도'} {attempts.length}건
              </h4>
              {focus ? (
                <>
                  <div className="attempts">
                    {[...attempts]
                      .sort((a, b) => a.number - b.number)
                      .map((a) => (
                        <button key={a.id} aria-pressed={a === focus} onClick={() => choose(job, a)}>
                          <span>
                            {a.number}차{a.id === job.current_attempt ? ' · 현재' : ''}
                          </span>
                          <small>{date(a.created_at)}</small>
                          {a.verdicts?.length ? (
                            <VerdictBadge event={a.verdicts.at(-1)} />
                          ) : (
                            <span>
                              {a.call_count > 0 && <small>조회 {a.call_count}회 </small>}
                              <State value={a.status} />
                            </span>
                          )}
                        </button>
                      ))}
                  </div>
                  {job.op && (
                    <>
                      <h4>{focus.number}차에 사용한 입력 출처</h4>
                      {revised && (
                        <p className="priorChange">
                          선행 작업이 다시 실행됐습니다. 아래에는 이 시도에서 사용한 당시의 출처가
                          표시됩니다.
                        </p>
                      )}
                      {focus.restricted ? (
                        <p>현재 계정으로 원본 근거를 확인할 수 없습니다.</p>
                      ) : (
                        <>
                          {prior.map(({ from, link }) => (
                            <button
                              key={link.dest.name}
                              className="jump receiptIn"
                              onClick={() => choose(link.from, from)}
                            >
                              <History size={16} />
                              <span>
                                <strong>
                                  {link.from.no} {link.from.name} · {from.number}차
                                </strong>
                                <small>
                                  {link.origin.label} ({link.origin.path}) → {link.dest.label} (
                                  {link.dest.name})
                                </small>
                              </span>
                              <ChevronRight size={15} />
                            </button>
                          ))}
                          {!prior.length && <p>이 시도에서 확인할 수 있는 선행 결과 참조가 없습니다.</p>}
                          <h4>이 결과를 사용한 시도</h4>
                          {later.map(({ to, link }) => (
                            <button
                              key={JSON.stringify([to.id, link.dest.name])}
                              className="jump receiptOut"
                              onClick={() => choose(link.to, to)}
                            >
                              <CircleCheck size={16} />
                              <span>
                                <strong>
                                  {link.to.no} {link.to.name} · {to.number}차
                                </strong>
                                <small>
                                  {link.origin.label} → {link.dest.label}
                                </small>
                              </span>
                              <ChevronRight size={15} />
                            </button>
                          ))}
                          {!later.length && <p>이 시도의 결과를 사용한 후속 시도가 확인되지 않습니다.</p>}
                        </>
                      )}
                    </>
                  )}
                </>
              ) : (
                <p>
                  {job.status === 'excluded'
                    ? '수행 조건에서 제외되어 실행 시도가 없습니다.'
                    : '아직 저장된 시도가 없습니다.'}
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </>
  )
}

export default function Records() {
  const { Header, data, route, patch, record } = useWork()
  const [query, set] = useState(''),
    [tab, change] = useState('all')
  const records = data.history.filter(
    (run) =>
      (!route.id ||
        (run.workflow_id === route.id && (!route.version || run.version === route.version))) &&
      findText(
        query,
        run.id,
        run.name,
        run.factory_name,
        run.system_id,
        run.unit84?.title,
        run.unit84?.label,
      ),
  )
  const completed = records.filter((r) => r.status === 'completed').length
  const rows = tab === 'all' ? records : records.filter((r) => r.status === tab)
  const selected = data.history.find((run) => run.id === route.run)
  if (selected && data.record) return <Record run={selected} />
  return (
    <>
      <Header>
        {route.id && (
          <button className="btn" onClick={() => patch({ id: '', version: null, job: '' })}>
            전체 기록 보기
          </button>
        )}
      </Header>
      <div className="ledger">
        <div className="row ledgerIntro">
          <div>
            <h2>{route.id ? data.byId.get(route.id)?.name || '선택한 절차' : '업무 수행 이력'}</h2>
            <p>
              {route.id && route.version ? '게시 ' + route.version + '판 · ' : ''}
              종료한 회차의 업무 결과와 판단 근거를 확인하세요.
            </p>
          </div>
          <SearchBox primary value={query} change={set} placeholder="절차, 공장, 실행 번호 검색" />
        </div>
        <Tabs
          label="실행 상태"
          value={tab}
          change={change}
          items={[
            ['all', '전체', records.length],
            ['completed', '종료', completed],
            ['cancelled', '취소', records.length - completed],
          ]}
        />
        <div className="logTable">
          <div className="logRow heading">
            <span>업무 절차 · 회차</span>
            <span>시스템 또는 공장</span>
            <span>종료 일시 · 결과</span>
            <span>상태</span>
          </div>
          {rows.map((run) => (
            <button
              className="logRow"
              key={run.id}
              data-status={run.status}
              onClick={() => record(run.id, route.job)}
            >
              <span className="row">
                <span className="mark">
                  <FileClock size={18} />
                </span>
                <span>
                  <b>{run.name}</b>
                  {run.unit84 && (
                    <small className="unitScope84" title={run.unit84.title}>
                      {run.unit84.label} · {run.unit84.title}
                    </small>
                  )}
                  <small title={run.id}>
                    게시 {run.version}판 · 실행 {run.id.slice(0, 8)}
                    {!run.published ? ' · 이전 게시본' : ''}
                  </small>
                </span>
              </span>
              <span>
                {run.system_id}
                {run.factory_name && ' · ' + run.factory_name}
              </span>
              <span>
                {date(run.closed_at || run.updated_at)}
                <small className="runProgress">{runProgress(run)}</small>
              </span>
              <OutcomeStatus run={run} />
              <ChevronRight size={15} />
            </button>
          ))}
          {!rows.length && (
            <Empty title="표시할 실행 기록이 없습니다">
              {query || tab !== 'all'
                ? '검색어나 상태를 바꿔 보세요.'
                : '진행 중인 업무는 업무 절차에서 확인할 수 있습니다.'}
            </Empty>
          )}
        </div>
      </div>
    </>
  )
}
