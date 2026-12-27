import { RequestRows, RequestChain, requestLabel } from './Trace.jsx'
import {
  CheckCircle2,
  AlertTriangle,
  Link2,
  CornerDownRight,
  CirclePause,
  ShieldCheck,
} from 'lucide-react'
import { issueLabel } from '../../domain/dataflow/wires.js'
import { linksOf } from '../../domain/connections/plan.js'
import { emptyMode, needsFollowUp, outcomeOf } from '../../domain/outcomes.js'

export const outcomeValue = (x) =>
  x == null
    ? '미기록'
    : typeof x === 'boolean'
      ? x
        ? '예'
        : '아니요'
      : typeof x === 'object'
        ? JSON.stringify(x)
        : String(x)
export function OutcomeStatus({ run }) {
  const o = run.outcome
  const problem = o?.state === 'incomplete'
  const Icon = problem
    ? AlertTriangle
    : o?.state === 'recovered'
      ? ShieldCheck
      : o?.state === 'cancelled'
        ? CirclePause
        : CheckCircle2
  return (
    <span className={'status83 ' + (o?.state || run.status)}>
      <Icon size={14} />
      {o?.label || run.status}
    </span>
  )
}
export function Outcome({ run }) {
  const o = run.outcome || outcomeOf(run)
  const pending = o.state === 'incomplete'
  return (
    <div className={'finish83 ' + (pending ? 'warn83' : '')} role="status">
      <strong>
        <OutcomeStatus run={{ ...run, outcome: o }} />
        {pending
          ? '확인되지 않은 내용이 남았습니다.'
          : o.state === 'recovered'
            ? '대체 확인을 거쳐 업무를 마쳤습니다.'
            : '이번 회차의 수행 결과'}
      </strong>
      {o.reason && (
        <p>
          {o.reason}
          {o.recovered ? ' · ' + o.recovered : ''}
        </p>
      )}
      <small>
        {run.progress?.completed ?? run.completed} / {run.progress?.total ?? run.total}개 작업 완료
        {pending ? ' · 종료해도 완료로 집계되지 않습니다.' : ''}
      </small>
    </div>
  )
}
export function JobProof({ run, node, attempt, flow, past }) {
  const wires = linksOf(node)
  const shared = wires.flatMap((l) => Object.values(l.inputs).filter((s) => s.shared))
  const next = run.path?.receipts.find((r) => r.job_id === node.id)
  const from = run.path?.receipts.find((r) => r.to === node.id)
  const all = attempt?.result?.connections || []
  const primary =
    all.find((c) => issueLabel(c.status)) ||
    all.find((c) => c.id === node.route?.connection_id) ||
    all.at(-1)
  const missing = issueLabel(primary?.status)
  const zero = primary && !missing && !primary.items.length
  const problem = missing || (zero && emptyMode(node) !== 'valid')
  const incoming = flow.jobs.find((j) => j.node.id === from?.job_id)
  const destination = flow.jobs.find((j) => j.node.id === next?.to)
  const items = primary?.items || []
  const sorted = Array.from(items).sort(
    (a, b) =>
      +Object.values(b.row).some((v) => v == null || v === '미기록') -
      +Object.values(a.row).some((v) => v == null || v === '미기록'),
  )
  const sources = shared.filter((s, i, a) => a.findIndex((x) => x.input === s.input) === i)
  if (past || (!primary && !incoming && !sources.length)) return null
  return (
    <div className="proof83">
      {!primary && incoming && (
        <div className="why83">
          <CornerDownRight size={15} />
          <span>
            {incoming.no} {incoming.node.name} · <b>{from.caption}</b>
            {needsFollowUp(from) ? ' · 대체 확인 필요' : ''}
          </span>
        </div>
      )}
      {sources.map((s) => (
        <div className="why83 supplied" key={s.input}>
          <Link2 size={15} />
          <span>
            처음 입력한 {s.shared.label}{' '}
            <b>{outcomeValue((attempt?.snapshot?.inputs || run.inputs)[s.input])}</b> ·{' '}
            {run.definition.nodes[s.shared.job_id]?.name}
          </span>
        </div>
      ))}
      {primary && (
        <div className={'answer83 ' + (problem ? 'warn83' : '')} role="status">
          <strong>
            {problem ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {primary.name} ·{' '}
            {missing ||
              (zero
                ? primary.status === 'skipped'
                  ? '호출 생략'
                  : '조회 0건'
                : items.length + '건 조회')}
          </strong>
          {all.length > 1 ? (
            <RequestChain job={node.id} calls={all} definition={run.definition} />
          ) : primary.requests.length > 1 ? (
            <RequestRows call={primary} />
          ) : (
            <>
              {primary.requests.length > 0 && (
                <div className="sentHint87">보낸 값 · {requestLabel(primary, primary.requests[0])}</div>
              )}
              {sorted.slice(0, 3).map((item, i) => {
                const attention = (v) => v == null || v === '미기록' || v === '이상'
                const fields = Object.entries(item.row).sort(
                  (a, b) => Number(attention(b[1])) - Number(attention(a[1])),
                )
                return (
                  <div key={item.id || i} className="row83">
                    {fields.slice(0, 4).map(([key, v]) => (
                      <span key={key}>
                        {primary.field_labels[key] || key}{' '}
                        <b className={attention(v) ? 'needs83' : ''}>{outcomeValue(v)}</b>
                      </span>
                    ))}
                    {fields.length > 4 && <small>외 {fields.length - 4}개 항목</small>}
                  </div>
                )
              })}
              {items.length > 3 && (
                <small>외 {items.length - 3}건 · 아래에서 전체 결과를 확인하세요.</small>
              )}
            </>
          )}
          {next ? (
            <p>
              {next.caption} ·{' '}
              {destination ? '다음은 ' + destination.node.name : run.outcome?.label || '여기서 종료'}
            </p>
          ) : problem ? (
            <p>조회로 상태를 확인하지 못했습니다. 직접 확인한 근거를 남기거나 확인 불가로 기록하세요.</p>
          ) : zero ? (
            <p>이 절차는 0건도 유효한 결과로 사용합니다.</p>
          ) : null}
        </div>
      )}
    </div>
  )
}
