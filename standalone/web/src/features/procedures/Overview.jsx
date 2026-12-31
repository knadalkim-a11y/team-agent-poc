import { reviewSources } from '../../domain/reviewRefs.js'
import { ReviewOverview } from '../review103/Review.jsx'
import { reviewInfo, incomingSources } from '../review103/result.js'
import { Field99 } from '../../shared/Inputs99.jsx'
import { Braces, ChevronRight, ListChecks, Play, ArrowDown, Route, ArrowRightLeft } from 'lucide-react'
import { outcomeTitle } from '../../domain/graph/routing.js'
import { publishedData114 } from '../../domain/graph/publishedData114.js'
import { ReceivedOutput114 } from '../../shared/dataflow/ReceivedFiles114.jsx'
import { useMemo } from 'react'

// The inspector describes the selected job. Its input sources are the actual
// bindings from describe90; a matching field name by itself is not a link.
function NextSteps({ human, job, next, proc, unit, choose }) {
  return (
    <>
      {human && (
        <section>
          <h3>담당자 확인</h3>
          <p>
            {job.review_source?.label
              ? reviewSources(job)
                  .map((r) => r.label || '조회 결과')
                  .join(' · ') + ' 확인'
              : '작업을 마친 뒤 직접 판정합니다.'}
          </p>
        </section>
      )}
      <section>
        <h3>
          다음 경로 <small>{next.length > 1 ? '조건에 따라 한 경로로 진행' : ''}</small>
        </h3>
        {next.length ? (
          next.map((r, i) => {
            const to = r.to && proc.byId.get(r.to)
            return (
              <div className="route94" key={i}>
                <span>{outcomeTitle(r)}</span>
                {to ? (
                  <button disabled={unit.busy} onClick={() => choose(to)}>
                    {to.no} {to.name}
                    <ChevronRight size={14} aria-hidden />
                  </button>
                ) : (
                  <b>여기서 종료</b>
                )}
              </div>
            )
          })
        ) : (
          <p>이 작업에서 마칩니다.</p>
        )}
      </section>
    </>
  )
}

export function ProcedureOverview({ proc, job, unit, choose, detail, inProgress }) {
  const published = useMemo(
    () => (proc.data_flow ? publishedData114(unit) : null),
    [proc.data_flow, unit.ioCalls, unit.p, unit.display?.run],
  )
  const steps = unit.ioCalls.filter((c) => c.jobKey === job.id)
  const selected = published?.get(job.id)?.calls[0]
  const card = selected?.open && steps.length === 1 ? selected : null
  const externalFiles = card?.params.some((param) => param.file && param.refs.length)
  const inputs = steps.flatMap((c) => c.inputs.map((input) => ({ input, call: c })))
  const external = inputs.filter(({ input }) => input.ref?.job_id !== job.id)
  const Glyph = steps.length ? Braces : ListChecks
  const next = job.outcomes || []
  const human = !steps.length || job.human_confirmation === true
  const node = unit.p.byId.get(job.id)
  const explanation =
    human &&
    !node?.node.review_hidden &&
    (reviewInfo(unit.p, job.id) ||
      (!steps.length &&
        incomingSources(unit.p, job.id).some((s) => !s.node.local_result && s.calls.length)))
  const show = (e, c) => unit.inspectData(e, { job: job.id, id: c.id })
  return (
    <aside className={'overview94' + (card ? ' publishedOverview114' : '')} aria-label="선택한 작업">
      <header>
        <i>
          <Glyph size={20} aria-hidden />
        </i>
        <div>
          <span>
            {card ? '작업 상세' : '작업 정보'}{' '}
            <small>
              {job.no} · {job.stage}
              {card && ' · 게시본'}
            </small>
          </span>
          <h2>{job.name}</h2>
        </div>
      </header>
      <div key={job.id} className="overviewScroll94">
        {card && (
          <section>
            <h3>
              연결 API <small>1 / 1</small>
            </h3>
            <button
              type="button"
              className="call94"
              disabled={unit.busy && !card.actual}
              onClick={(e) => show(e, card)}
            >
              <span>
                <strong>{card.title}</strong>
                <small>
                  {card.method} {job.op?.path}
                </small>
                {card.status && <span>{card.status}</span>}
              </span>
              <ChevronRight size={15} aria-hidden />
            </button>
          </section>
        )}
        {explanation && <ReviewOverview unit={unit} job={job} />}
        {job.instructions && <p>{job.instructions}</p>}
        {(!explanation || external.length > 0) && (
          <section>
            <h3>
              {card ? '요청 항목' : '입력'}{' '}
              <small>{card ? card.params.length : external.length ? external.length + '개' : ''}</small>
            </h3>
            {external.length ? (
              external.map(({ input, call }) => {
                const param = card?.params.find((f) => f.key === input.key)
                const source = unit.ioCalls.find((c) => c.id === input.origin)
                const field = unit.fields99.find((f) => f.jobKey === job.id && f.id === input.field99)
                if (
                  field &&
                  !call.actual &&
                  !unit.display &&
                  call.open &&
                  input.raw99?.input &&
                  !input.raw99.shared
                ) {
                  if (field.call99 && field.call99 !== call.api) return null
                  return (
                    <Field99
                      key={call.id + input.key}
                      field={field}
                      value={unit.prepared99[field.id]}
                      receiver={call.title}
                      disabled={unit.busy}
                      onChange={(v) => unit.prepare99(field.id, v)}
                    />
                  )
                }
                return (
                  <div className="field94" key={call.id + input.key}>
                    <strong>
                      {input.label}
                      {param?.required && <sup>*</sup>}
                    </strong>
                    {param?.refs.length ? (
                      <span data-file={param.file || undefined}>{param.source}</span>
                    ) : source ? (
                      <button
                        className="link"
                        disabled={unit.busy && !source.actual}
                        onClick={(e) => unit.inspectData(e, { job: source.jobKey, id: source.id })}
                      >
                        {source.no} {source.title} · {input.from}
                      </button>
                    ) : (
                      <span>{(call.actual && input.value) || input.value || input.hint}</span>
                    )}
                  </div>
                )
              })
            ) : (
              <p>
                {reviewSources(job)
                  .map((r) => r.label || '조회 결과')
                  .join(' · ') || (job.requires?.length ? '이전 작업 완료 후 진행' : '별도 입력 없음')}
              </p>
            )}
            {card?.params
              .filter((f) => !card.inputs.some((a) => a.key === f.key))
              .map((f) => (
                <div className="field94" key={f.key}>
                  <strong>{f.label}</strong>
                  <span>선택 안 함</span>
                </div>
              ))}
          </section>
        )}
        {card && (
          <section>
            <h3>
              산출물 <small>{card.ports.length}개</small>
            </h3>
            {card.ports.map((field) =>
              field.received?.length ? (
                <ReceivedOutput114
                  key={field.key + ':' + card.actual.attempt}
                  field={field}
                  run={unit.display.run}
                />
              ) : (
                <div className="field94" key={field.key}>
                  <strong>{field.label}</strong>
                  {field.file && !field.file99 ? (
                    <span data-file>
                      {field.type}
                      {field.array ? ' 배열' : ''}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="link"
                      disabled={unit.busy && !card.actual}
                      onClick={(e) => unit.inspectData(e, { job: job.id, id: card.id, field: field.key })}
                    >
                      {field.value || '항목 보기'}
                    </button>
                  )}
                </div>
              ),
            )}
            {!card.ports.length && <p>선택한 산출물이 없습니다.</p>}
          </section>
        )}
        {!card && !!steps.length && (
          <section>
            <h3>
              API 실행 순서 <small>{steps.length}개</small>
            </h3>
            {steps.map((c, i) => (
              <div key={c.id}>
                {c.inputs
                  .filter((v) => v.ref?.job_id === job.id)
                  .map((v) => (
                    <div className="carry94" key={v.key}>
                      <ArrowDown size={13} aria-hidden />
                      {v.from || v.label} 전달
                    </div>
                  ))}
                <button
                  className="call94"
                  onClick={(e) => show(e, c)}
                  disabled={!c.open || (unit.busy && !c.actual)}
                >
                  <b>{i + 1}</b>
                  <span>
                    <strong>{c.title}</strong>
                    <small>
                      {c.open ? c.method : '권한 필요'}
                      {c.status && c.open ? ' · ' + c.status : ''}
                    </small>
                    {!!c.outputs.length && (
                      <span>
                        결과　
                        {c.outputs
                          .slice(0, 3)
                          .map((v) => v.label)
                          .join(' · ')}
                        {c.outputs.length > 3 ? ' 외 ' + (c.outputs.length - 3) + '개' : ''}
                      </span>
                    )}
                  </span>
                  <ChevronRight size={15} aria-hidden />
                </button>
              </div>
            ))}
          </section>
        )}
        <NextSteps {...{ human: human && !explanation, job, next, proc, unit, choose }} />
        <button type="button" className="link details94" onClick={detail} disabled={unit.busy}>
          <Route size={15} />
          작업 상세 보기
        </button>
      </div>
      {(!inProgress || steps.length > 0) && (
        <footer>
          {!!steps.length && (
            <button
              type="button"
              className="btn plain"
              disabled={unit.busy && !steps.some((c) => c.actual)}
              onClick={(e) => unit.inspectData(e, { job: job.id })}
            >
              <ArrowRightLeft size={14} />
              입출력 보기
            </button>
          )}
          {!inProgress && (
            <button
              type="button"
              className="btn"
              disabled={unit.busy}
              onClick={(e) =>
                externalFiles ? unit.openWhole(e) : unit.open({ kind: 'job', key: job.id }, e)
              }
            >
              <Play size={14} />
              {unit.busy ? '실행 중' : externalFiles ? '앞 작업부터 실행' : '이 작업 실행'}
            </button>
          )}
        </footer>
      )}
    </aside>
  )
}
