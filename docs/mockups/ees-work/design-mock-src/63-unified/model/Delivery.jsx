import { useMemo } from 'react'
import { ArrowRight, Braces, ChevronRight, History, ListFilter, GitBranch } from 'lucide-react'
import { knowledge as k } from '../knowledge.js'
import { deliveryRows } from './business'
import { shiftRun } from './execution'
import { Pick, useK } from './Kits'

function JobLabel({ job, select, source = false }) {
  return (
    <button
      className={'jDeliverJob ' + (source ? 'origin' : 'target')}
      data-delivery-job={job.id}
      onClick={() => select(job.id)}
    >
      <span>
        <b>{job.no}</b>
        {job.stageName}
      </span>
      <strong>{job.name}</strong>
      <small>
        <Braces size={14} />
        {k.apis[job.api]?.name}
      </small>
      <ChevronRight size={14} />
    </button>
  )
}
function Segment({ row, origin, select, live }) {
  const nav = useK()
  const { field, input, link, values } = row
  const target = link.to
  return (
    <div className="jSegment" data-binding-pair={origin.id + '-' + target.id + '-' + link.input}>
      <button
        className="jOutputField"
        onClick={() => select(origin.id)}
        title={origin.no + ' ' + origin.name + ' 열기'}
      >
        <b>{field.name}</b>
        <code>{link.key}</code>
      </button>
      <div className={'jTransferLine ' + (live ? 'observed' : '')}>
        {live &&
          (values.length ? (
            values.map(({ source, target, value }) => (
              <button
                onClick={() => nav.run(target.id, target.attempt)}
                key={source.key + '-' + target.key}
                className="jRecordedValue"
                title={
                  origin.no +
                  ' 작업 ' +
                  source.attempt +
                  '차 → ' +
                  target.job.no +
                  ' 작업 ' +
                  target.attempt +
                  '차 실행 기록'
                }
              >
                <span>
                  {source.attempt}차 → {target.attempt}차
                </span>
                <strong>{value}</strong>
              </button>
            ))
          ) : (
            <small>기록 없음</small>
          ))}
        <ArrowRight size={14} />
      </div>
      <button
        className="jInputField"
        onClick={() => select(target.id)}
        title={target.no + ' ' + target.name + ' 열기'}
      >
        <b>{input.name}</b>
        <code>{link.input}</code>
      </button>
      <JobLabel job={target} select={select} />
    </div>
  )
}
export default function Delivery({ proc, select, live, only = '', change }) {
  const pinned = proc.id === shiftRun.procedure.id && proc.version === shiftRun.procedure.version
  const data = useMemo(() => deliveryRows(k, proc, pinned ? shiftRun : null), [proc])
  const jobs = k.byProc[proc.id]
  const options = jobs
    .filter((p) => p.consumers.length || p.inputs.some((v) => v.from))
    .map((p) => ({ id: p.job.id, name: p.job.no + ' ' + p.job.name }))
  const rows = data
    .map(({ from, links }) => ({
      from,
      links: links.filter((r) => !only || r.link.from.id === only || r.link.to.id === only),
    }))
    .filter((g) => g.links.length)
  const constraints = jobs
    .flatMap((p) => p.deps.map((prior) => ({ from: prior.job, to: p.job })))
    .filter((g) => !only || g.from.id === only || g.to.id === only)
  const inputs = jobs.flatMap((p) => p.inputs.filter((i) => !i.from && (!only || only === p.job.id)))
  const count = rows.reduce((n, g) => n + g.links.length, 0)
  return (
    <div className="jDelivery">
      <div className="jDeliveryBar">
        <div>
          <ListFilter size={17} />
          <Pick
            label="연결된 작업 선택"
            chosen={only}
            onChange={(v) => change(live, v)}
            items={options}
            empty="모든 연결 작업"
          />
        </div>
        <span>입력 연결 {count}개</span>
        {pinned && (
          <button
            className="btn outline jValueToggle"
            aria-pressed={live}
            onClick={() => change(!live, only)}
          >
            <History size={16} />
            <span>R041</span> 전달값 {live ? '숨기기' : '보기'}
          </button>
        )}
      </div>
      <div className="jDeliveryScroll" key={only}>
        <div className="jDeliveryCaption">
          <span>결과를 만든 작업</span>
          <span>결과 필드</span>
          <span>{live ? '보낸 시도 → 받은 시도' : '전달 방향'}</span>
          <span>입력 필드</span>
          <span>결과를 쓰는 작업</span>
        </div>
        {rows.map(({ from, links }) => (
          <div className="jBundle" key={from.key}>
            <JobLabel job={from.job} select={select} source />
            <div>
              {links.map((row) => (
                <Segment
                  key={row.link.to.id + row.link.input}
                  origin={from.job}
                  {...{ row, select, live }}
                />
              ))}
            </div>
          </div>
        ))}
        {!rows.length && <p className="jUnlinked">다른 작업의 결과를 입력으로 쓰는 작업이 없습니다.</p>}
        {constraints.length > 0 && (
          <div className="jDependencies">
            <h4>
              <GitBranch size={16} />
              선행 조건
            </h4>
            {constraints.map(({ from, to }) => (
              <div key={from.id + to.id}>
                <button className="jLink" onClick={() => select(from.id)}>
                  {from.no} {from.name}
                </button>{' '}
                완료 후
                <button className="jLink" onClick={() => select(to.id)}>
                  {to.no} {to.name}
                </button>{' '}
                실행
              </div>
            ))}
          </div>
        )}
        <p className="jDeliveryFoot">
          작업을 선택하면 API와 필드 연결을 자세히 볼 수 있습니다.
          {inputs.length > 0 &&
            ' 담당자 입력, 고정값, 실행 환경에서 받는 입력 ' +
              inputs.length +
              '개는 작업 상세에서 확인하세요.'}
        </p>
      </div>
    </div>
  )
}
