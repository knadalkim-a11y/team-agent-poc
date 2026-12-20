import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  CircleCheck,
  Clock3,
  FileClock,
  History,
  Network as Tree,
} from 'lucide-react'
import { closed, date, findText, receipts } from './model.js'
import { actual } from './layout.js'
import Network from './Network.jsx'
import { CheckLine, Empty, JobIcon, SearchBox, Select, State, Tabs, useWork } from './shared.jsx'
import { Endpoint } from './Flow.jsx'

function runProgress(run) {
  return run.total === 0 ? '수행 대상 없음' : run.completed + ' / ' + run.total + '개 완료'
}

function Record({ run }) {
  const { Header, data, route, patch, guide, launch } = useWork()
  const record = data.record
  const selected = record.attempts.find((item) => item.id === route.attempt)
  const job =
    record.byId.get(selected?.job_id || route.job) ||
    record.jobs.find((item) => item.status === 'review_required') ||
    record.jobs.find((item) => item.current_attempt) ||
    record.jobs[0]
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
      <div className="receiptHead">
        <div className="row wrap">
          <State value={run.status} />
          <small>
            {run.system_id} · {run.factory_name || '시스템 전체'} · {date(run.created_at)}
          </small>
          <span className="grow" />
          {run.published && (
            <button className="link" onClick={() => guide(proc, proc.byId.get(job?.id), true)}>
              <BookOpenText size={14} />
              같은 판 GSOP
            </button>
          )}
        </div>
        <h2>{title}</h2>
        <small>
          실행 {run.id} · {runProgress(run)}
          {!run.published ? ' · 이전 게시본' : ''}
        </small>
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
                  <small>{item.stage}</small>
                </span>
                <State value={item.status} />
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
                <State value={job.status} />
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
                  {closed(run) ? '저장 기록 열기' : '업무 이어가기'}
                  <ArrowUpRight size={14} />
                </button>
              </div>
              {job.op && (
                <div className="row wrap">
                  <strong>
                    {job.op.name} · {job.op.version}판
                  </strong>
                  <Endpoint op={job.op} />
                </div>
              )}
              {job.instructions && <p className="instructions">{job.instructions}</p>}
              <CheckLine job={job} />
              <h4>실행 시도 {attempts.length}건</h4>
              {focus ? (
                <>
                  <div className="attempts">
                    {attempts.map((a) => (
                      <button key={a.id} aria-pressed={a === focus} onClick={() => choose(job, a)}>
                        <span>
                          {a.number}차{a.id === job.current_attempt ? ' · 현재' : ''}
                        </span>
                        <small>{date(a.created_at)}</small>
                        <State value={a.status} />
                      </button>
                    ))}
                  </div>
                  <h4>{focus.number}차에 사용한 입력 출처</h4>
                  {revised && (
                    <p className="priorChange">
                      선행 작업이 다시 실행됐습니다. 아래에는 이 시도에서 사용한 당시의 출처가 표시됩니다.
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
  const records = data.runs.filter(
    (run) =>
      (!route.id ||
        (run.workflow_id === route.id && (!route.version || run.version === route.version))) &&
      findText(query, run.id, run.name, run.factory_name, run.system_id),
  )
  const running = records.filter((r) => !closed(r))
  const done = records.filter(closed)
  const rows = tab === 'active' ? running : tab === 'closed' ? done : records
  const active = data.runs.find((run) => run.id === route.run)
  if (active && data.record) return <Record run={active} />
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
            <h2>작업과 실행 이력</h2>
            <p>
              {route.id
                ? (data.byId.get(route.id)?.name || '선택 절차') + ' · 게시 ' + route.version + '판'
                : '진행 중인 업무를 이어가거나 지난 회차의 입력 출처와 작업 상태를 확인하세요.'}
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
            ['active', '진행 중', running.length],
            ['closed', '종료', done.length],
          ]}
        />
        <div className="logTable">
          <div className="logRow heading">
            <span>회차 · 업무 절차</span>
            <span>시스템 또는 공장</span>
            <span>시작 · 진행</span>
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
                  {closed(run) ? <FileClock size={18} /> : <Clock3 size={18} />}
                </span>
                <span>
                  <b>{run.name}</b>
                  <small title={run.id}>
                    게시 {run.version}판 · {run.id}
                    {!run.published ? ' · 이전 게시본' : ''}
                  </small>
                </span>
              </span>
              <span>
                {run.system_id}
                {run.factory_name && ' · ' + run.factory_name}
              </span>
              <span>
                {date(run.created_at)}
                <small
                  className={run.total > 0 && run.status !== 'cancelled' ? 'runProgress' : undefined}
                  style={
                    run.total > 0
                      ? { '--progress': Math.min(100, (100 * run.completed) / run.total) + '%' }
                      : undefined
                  }
                >
                  {runProgress(run)}
                </small>
              </span>
              <State value={run.review && !closed(run) ? 'review_required' : run.status} />
              <ChevronRight size={15} />
            </button>
          ))}
          {!rows.length && (
            <Empty title="표시할 실행 기록이 없습니다">초안 시험은 업무 기록에 포함되지 않습니다.</Empty>
          )}
        </div>
      </div>
    </>
  )
}
