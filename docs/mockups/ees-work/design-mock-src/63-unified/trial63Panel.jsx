import { useRef } from 'react'
import { ArrowRight, ChevronRight, CircleCheckBig, Inbox, X } from 'lucide-react'
import { jobTitle } from './evidence.js'
import { knowledge as k } from './knowledge.js'
import { categories } from './model/plant.js'
import { handoffLabel, requestHandoff, receiveHandoff, trialPurpose, statusName } from './simulation.js'

export function RunPurpose({ run, update }) {
  const { purposes } = run.plan.proc
  if (!run.purpose) return null
  const label = categories[run.purpose]?.name
  return purposes?.length > 1 && !run.archived && !run.done && !run.rows.length ? (
    <label className="t63-purpose">
      수행 목적
      <select
        aria-label="수행 목적"
        value={run.purpose}
        onChange={(e) => update(trialPurpose(run, e.target.value))}
      >
        {purposes.map((id) => (
          <option key={id} value={id}>
            {categories[id].name}
          </option>
        ))}
      </select>
    </label>
  ) : (
    <span>{label}</span>
  )
}

function proofSummary(run, p, row) {
  const outputs = row.outputs
  if (!p.job.api) return [outputs.outcome, outputs.note].join(' · ')
  if (p.job.id === 'compare' && row.predecessors.rules && row.predecessors.signal) {
    const rule = run.rows.find((r) => r.jid === 'rules' && r.attempt === row.predecessors.rules)
    const signal = run.rows.find((r) => r.jid === 'signal' && r.attempt === row.predecessors.signal)
    if (rule?.outputs.high != null && signal?.outputs.reading != null && outputs.result)
      return [
        signal.inputs.targetId,
        run.plan.proc.sampleTargetId
          ? '누적 ' + signal.outputs.reading + '회 / 허용 ' + rule.outputs.high + '회'
          : '측정 ' + signal.outputs.reading + ' · 기준 ' + rule.outputs.low + '–' + rule.outputs.high,
        outputs.result,
      ].join(' · ')
  }
  const fields = run.apis[p.job.api].outputs
  return Object.entries(outputs)
    .slice(0, 3)
    .map(([key, value]) => (fields[key]?.name || key) + ' ' + value)
    .join(' · ')
}

export function EvidenceList({ run, summary, p, select }) {
  if (!p.deps.length || p.job.api) return null
  return (
    <section className="v-playGroup t63-evidence">
      <h3>
        판정 근거
        <span>
          {p.deps.filter((x) => summary.states.get(x.job.id).status === 'confirmed').length} /{' '}
          {p.deps.length} 확정
        </span>
      </h3>
      {p.deps.map((from) => {
        const step = summary.states.get(from.job.id)
        const ready = step.status === 'confirmed'
        return (
          <button key={from.job.id} onClick={() => select(from.job.id)}>
            <span>{jobTitle(from)}</span>
            <span>
              {ready
                ? proofSummary(run, from, step.row)
                : step.hold.length
                  ? step.hold.map((edge) => edge.from.job.no).join(', ') + ' 확정 필요'
                  : '작업을 열어 결과를 확정하세요.'}
            </span>
            <small className={ready ? 'confirmed' : ''}>
              {ready ? step.row.attempt + '차 확정' : statusName[step.status]}
            </small>
            <ChevronRight size={15} />
          </button>
        )
      })}
    </section>
  )
}

export function TrialHandoffs({ items, run, update, select }) {
  const modal = useRef(null)
  if (!items.length) return null
  const pending = items.filter((x) => x.status === 'requested').length
  const eligible = items.filter((x) => x.status === 'eligible').length
  const open = (job, attempt) => {
    modal.current.close()
    select(job, attempt)
  }
  return (
    <>
      <button
        className="btn outline t63-inbox"
        onClick={() => modal.current.showModal()}
        aria-haspopup="dialog"
      >
        <Inbox size={16} />{' '}
        {pending
          ? '접수 대기 ' + pending + '건'
          : eligible
            ? '인계 가능 ' + eligible + '건'
            : '인계 기록 ' + items.length + '건'}
      </button>
      <dialog className="t63-dialog" ref={modal} aria-labelledby="t63-title">
        <header>
          <div>
            <small>
              {run.caseId} · {categories[run.purpose]?.name} · 모의 수행
            </small>
            <h2 id="t63-title">업무 인계</h2>
          </div>
          <button aria-label="인계 창 닫기" onClick={() => modal.current.close()}>
            <X size={20} />
          </button>
        </header>
        <p>이 탭에서 요청과 접수를 연습합니다. 외부로 전송하거나 다음 업무를 시작하지 않습니다.</p>
        {items.map((item) => (
          <section key={item.job + '-' + item.attempt}>
            <div className="t63-state" aria-live="polite">
              <strong>{item.condition}</strong>
              <span data-state={item.status}>{handoffLabel[item.status] || '요청 가능'}</span>
            </div>
            <div className="t63-path">
              {k.procs[item.from].name} {item.fromVersion}판 <ArrowRight size={15} />
              {k.procs[item.to].name} {item.toVersion}판
            </div>
            <p>{item.meaning}</p>
            <button className="v-inline" onClick={() => open(item.job, item.attempt)}>
              {jobTitle(run.plan.local.get(item.job))} · {item.attempt}차 확정
              <ChevronRight size={14} />
            </button>
            <p>
              <b>{item.outcome}</b> · {item.note}
            </p>
            {item.reason && <p>인계 사유 · {item.reason}</p>}
            <details>
              <summary>
                근거 기록 {item.proof.length}건 · 인계 규칙 {item.ruleVersion}판
              </summary>
              {item.proof.map(({ job, attempt }) => (
                <button key={job + ':' + attempt} onClick={() => open(job, attempt)}>
                  {jobTitle(run.plan.local.get(job))} · {attempt}차<ChevronRight size={14} />
                </button>
              ))}
            </details>
            {item.id && (
              <p className="t63-receipt">
                요청 {item.id}
                {item.receipt && (
                  <>
                    {' '}
                    <ArrowRight size={13} /> 접수 {item.receipt.id}
                  </>
                )}
              </p>
            )}
            {item.status === 'stale' && (
              <p>
                판정 또는 선행 기록이 바뀌어 이 인계는 과거 기록으로 남습니다. 재검토 후 새 요청을 보내세요.
              </p>
            )}
            {item.status === 'received' && (
              <p className="t63-done">
                <CircleCheckBig size={15} /> {k.procs[item.to].name}에서 모의 접수를 마쳤습니다.
              </p>
            )}
            {!run.archived && item.status === 'eligible' && (
              <button className="btn primary" onClick={() => update(requestHandoff(run, item.job))}>
                인계 요청
              </button>
            )}
            {!run.archived && item.status === 'requested' && (
              <button className="btn primary" onClick={() => update(receiveHandoff(run, item.id))}>
                모의 접수
              </button>
            )}
          </section>
        ))}
      </dialog>
    </>
  )
}
