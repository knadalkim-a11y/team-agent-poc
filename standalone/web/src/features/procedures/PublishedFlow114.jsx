import { useLayoutEffect, useRef } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Braces,
  CheckCircle2,
  FileText,
  History,
  Layers,
  Maximize2,
  Minimize2,
  Network,
  PanelLeft,
  Workflow,
} from 'lucide-react'
import './publishedFlow114.css'

export function PublishedTabs114({ data, show, ctx }) {
  const { unit, openTree, reader } = ctx.publishedView
  return (
    <nav className="publishedTabs114" aria-label="게시본 보기">
      {data && openTree && (
        <button type="button" title="절차 구성 보기" aria-label="절차 구성 보기" onClick={openTree}>
          <PanelLeft size={15} />
        </button>
      )}
      <button type="button" aria-pressed={data} onClick={() => show(true)}>
        <Workflow size={16} />
        데이터 흐름
      </button>
      <button type="button" aria-pressed={!data} onClick={() => show(false)}>
        <Network size={16} />
        전체 그래프
      </button>
      <span />
      {data && !reader && unit.historyAction && !unit.io && (
        <button type="button" disabled={unit.busy} onClick={unit.toggleHistory}>
          <History size={15} />
          {unit.display?.history91 ? '설정 보기' : unit.historyAction}
        </button>
      )}
      {data && !!unit.ioCalls.length && (
        <button
          type="button"
          disabled={unit.busy && !unit.completed.length && !unit.io}
          title="API 입출력"
          aria-label="API 입출력"
          onClick={(e) =>
            unit.io && !reader ? unit.hideInspection() : unit.inspectData(e, unit.io || undefined)
          }
        >
          <ArrowRightLeft size={16} />
          <em>API 입출력</em>
        </button>
      )}
      {data && !reader && (
        <button
          type="button"
          title={ctx.wide ? '기본 크기' : '넓게 보기'}
          aria-label={ctx.wide ? '기본 크기' : '넓게 보기'}
          onClick={ctx.focusMap}
        >
          {ctx.wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      )}
    </nav>
  )
}

function DataCard({ step, unit, selected, choose, inspect, job, reader }) {
  const mark = unit.marks?.get(step.key)
  const disabled = !reader && unit.busy && !step.calls.some((call) => call.actual)
  return (
    <div className="publishedCard114" data-selected={selected || undefined}>
      <button
        type="button"
        className="pick114"
        onClick={() => choose(step.key)}
        disabled={disabled}
        aria-current={selected ? 'step' : undefined}
      >
        <span className="publishedTitle114">
          <b>{step.no}</b>
          <strong>{step.title}</strong>
          {mark && (
            <small data-done={mark.state === 'done' || undefined}>
              {mark.state === 'done' && <CheckCircle2 size={12} />}
              {mark.label}
            </small>
          )}
        </span>
        {!step.calls.length && <span className="manual114">{job.instructions || '담당자 확인'}</span>}
        {step.calls.map((call) => (
          <span className="publishedCall114" key={call.id}>
            {!call.open ? (
              <span className="manual114">조회 권한 필요</span>
            ) : (
              <>
                <span className="publishedApi114">
                  <b data-read={call.method === 'GET' || undefined}>{call.method}</b>
                  {call.title}
                </span>
                {call.params.length > 0 && (
                  <span className="publishedInputs114">
                    <small>작업 입력</small>
                    <span />
                    <small>API 요청 항목</small>
                  </span>
                )}
                {call.params.map((param) => (
                  <span className="publishedInputs114" key={param.key}>
                    <span className="publishedSource114" data-file={param.file || undefined}>
                      {param.file ? <FileText size={14} /> : <Braces size={14} />}
                      <span>{param.source}</span>
                    </span>
                    <ArrowRight size={15} aria-hidden />
                    <span>
                      {param.label}
                      {param.required && <b>*</b>} {param.key !== param.label && <code>{param.key}</code>}
                    </span>
                  </span>
                ))}
                {!!call.ports.length && (
                  <span className="publishedOutputs114">
                    <small>산출물</small>
                    {call.ports.map((field) => (
                      <span key={field.key} data-file={field.file || undefined}>
                        {field.file ? <FileText size={13} /> : <Braces size={13} />}
                        {field.label}
                        {field.array && (field.received?.length ? ' × ' + field.received.length : ' [ ]')}
                      </span>
                    ))}
                  </span>
                )}
              </>
            )}
          </span>
        ))}
      </button>
      {!reader && step.calls.length === 1 && step.calls[0].open && (
        <button
          type="button"
          className="readCall114"
          disabled={disabled}
          onClick={(e) => inspect(e, { job: step.key, id: step.calls[0].id })}
          title="API 입출력 보기"
          aria-label={step.title + ' API 입출력 보기'}
        >
          <ArrowRightLeft size={15} />
        </button>
      )}
    </div>
  )
}

export function PublishedFlow114({ index, ctx }) {
  const { unit, reader, proc, onStage } = ctx.publishedView
  const region = useRef(null)
  useLayoutEffect(() => {
    const selected = region.current?.querySelector('[data-selected]')
    if (selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const job = proc.byId.get(ctx.id)
    if (job) onStage(job.stageId)
  }, [ctx.id, ctx.wide])
  return (
    <div
      className="publishedFlow114"
      ref={region}
      role="region"
      aria-label="게시본 데이터 흐름"
      tabIndex={0}
    >
      {unit.p.stages.map((stage, i) => (
        <section key={stage.key} aria-label={stage.name}>
          <h3>
            <Layers size={14} />
            {i + 1}단계 · {stage.name}
          </h3>
          {stage.steps.map((s) => {
            const step = index.get(s.key)
            const job = proc.byId.get(s.key)
            return (
              <DataCard
                key={s.key}
                {...{ step, unit, reader, job }}
                choose={ctx.select}
                selected={s.key === ctx.id}
                inspect={unit.inspectData}
              />
            )
          })}
        </section>
      ))}
    </div>
  )
}
