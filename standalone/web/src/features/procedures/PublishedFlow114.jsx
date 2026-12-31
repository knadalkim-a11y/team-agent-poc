import { useLayoutEffect, useRef } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Braces,
  CheckCircle2,
  FileText,
  History,
  GitBranch,
  Play,
  RotateCw,
  Eye,
  Maximize2,
  Minimize2,
  Network,
  PanelLeft,
  Workflow,
} from 'lucide-react'
import { ReceivedOutput114 } from '../../shared/dataflow/ReceivedFiles114.jsx'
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

function ApiName({ call }) {
  return (
    <span className="publishedApi114">
      <b data-read={call.method === 'GET' || undefined}>{call.method}</b>
      <span>{call.title}</span>
    </span>
  )
}

function CallPorts({ call, unit, reader, disabled }) {
  if (!call.open) return <div className="manual114">조회 권한 필요</div>
  const inspect = (event, view) => unit.inspectData(event, { job: call.jobKey, id: call.id, ...view })
  function inspectButton(side) {
    if (reader) return null
    const reply = side === 'response'
    const json = reply
      ? call.actual?.items?.length && call.outputs.length
      : call.actual?.requests?.some((r) => Object.keys(r.values || {}).length)
    const label = (reply ? '응답' : '요청') + (json ? ' JSON' : call.actual ? ' 보기' : ' 명세')
    return (
      <button type="button" disabled={disabled} onClick={(e) => inspect(e, { side, json: !!json })}>
        <Braces size={13} /> {label}
      </button>
    )
  }
  return (
    <div className="publishedCall114">
      <div className="publishedRequest114">
        <div className="publishedInputs114 labels114">
          <span>작업 INPUT</span>
          <span />
          <span>API 요청 항목 {inspectButton('request')}</span>
        </div>
        {call.params.map((param) => (
          <div className="publishedInputs114" key={param.key}>
            <span
              className="publishedSource114"
              data-input={param.key}
              data-file={param.file || undefined}
            >
              {param.file ? <FileText size={14} /> : <Braces size={14} />}
              <span>{param.source}</span>
            </span>
            <ArrowRight size={17} aria-hidden />
            <span>
              {param.label}
              {param.required && <b>*</b>}{' '}
              {param.wireName !== param.label && <code>{param.wireName}</code>}
              {param.array && <small> 배열</small>}
              {param.base64 && <small> Base64</small>}
            </span>
          </div>
        ))}
        {!call.params.length && <small>요청 항목 없음</small>}
      </div>
      <div className="publishedOutputs114">
        <div className="labels114">산출물 {inspectButton('response')}</div>
        {call.ports.map((field) =>
          !reader && field.received?.length ? (
            <ReceivedOutput114
              key={field.key + ':' + call.actual.attempt}
              field={field}
              run={unit.display.run}
            />
          ) : (
            <div
              key={field.key}
              className="publishedOutput114"
              data-file={field.file || undefined}
              data-output={field.key}
            >
              {field.file ? <FileText size={15} /> : <Braces size={15} />}
              <span>
                <strong>{field.label}</strong>
                <small>
                  {[
                    field.value || (field.type !== 'array' ? field.type : ''),
                    field.array && '배열',
                    field.base64 && (field.value ? 'Base64 복원' : 'Base64'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              {!reader && !field.file && call.actual && (
                <button
                  type="button"
                  aria-label={field.label + ' 결과 보기'}
                  disabled={disabled}
                  onClick={(e) => inspect(e, { side: 'response', field: field.key })}
                >
                  <Eye size={15} />
                </button>
              )}
            </div>
          ),
        )}
        {!call.ports.length && <small>산출물 없음</small>}
      </div>
    </div>
  )
}

function DataCard({ step, unit, selected, choose, job, reader }) {
  const mark = unit.marks?.get(step.key)
  const disabled = !reader && unit.busy && !step.calls.some((call) => call.actual)
  const single = step.calls.length === 1 && step.calls[0].open ? step.calls[0] : null
  const externalFiles = single?.params.some((param) => param.file && param.refs.length)
  const label = externalFiles ? '앞 작업부터 실행' : single?.actual ? '다시 실행' : 'API 실행'
  const select = () => choose(step.key)
  return (
    <article
      className="publishedCard114"
      data-selected={selected || undefined}
      data-job={step.no}
      onClick={(event) => {
        if (!disabled && !event.target.closest('button,dialog,select,input,a')) select()
      }}
    >
      <header className="publishedTitle114">
        <button
          type="button"
          className="pick114"
          onClick={select}
          disabled={disabled}
          aria-current={selected ? 'step' : undefined}
        >
          <b>{step.no}</b>
          <strong>{step.title}</strong>
        </button>
        {single && <ApiName call={single} />}
        <span className="publishedState114" data-done={mark?.state === 'done' || undefined}>
          {mark?.state === 'done' && <CheckCircle2 size={12} />}
          {mark?.label || single?.status || (single ? '실행 전' : '')}
        </span>
        {!reader && single && (
          <>
            <button
              type="button"
              className={externalFiles ? 'runPublished114' : 'runPublished114 apiRun84'}
              data-api84={externalFiles ? undefined : single.api}
              aria-label={step.no + ' ' + label}
              disabled={unit.busy}
              onClick={(e) =>
                externalFiles
                  ? unit.openWhole(e)
                  : unit.open({ kind: 'api', key: step.key, connectionId: single.api }, e)
              }
            >
              {single.actual ? <RotateCw size={14} /> : <Play size={14} />}
              {label}
            </button>
            <button
              type="button"
              className="readCall114"
              disabled={disabled}
              onClick={(e) => unit.inspectData(e, { job: step.key, id: single.id })}
              title="API 입출력 보기"
              aria-label={step.title + ' API 입출력 보기'}
            >
              <ArrowRightLeft size={15} />
            </button>
          </>
        )}
      </header>
      {!step.calls.length && <div className="manual114">{job.instructions || '담당자 확인'}</div>}
      {step.calls.map((call) => (
        <div key={call.id}>
          {!single && call.open && <ApiName call={call} />}
          <CallPorts {...{ call, unit, reader, disabled }} />
        </div>
      ))}
    </article>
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
      {unit.p.steps.map((item, i) => {
        const step = index.get(item.key)
        const job = proc.byId.get(item.key)
        const previous = unit.p.steps[i - 1]
        const route = previous && ctx.f.byJob[previous.key].job.route
        return (
          <div className="publishedUnit114" key={item.key}>
            {previous &&
              (route.mode === 'branch' || route.next !== item.key ? (
                <div className="publishedBranch114">
                  <GitBranch size={14} />
                  {route.mode === 'branch' ? '분기 경로' : '별도 경로'}
                </div>
              ) : (
                <div className="publishedLink114" aria-hidden />
              ))}
            <DataCard
              {...{ step, unit, reader, job }}
              choose={ctx.select}
              selected={item.key === ctx.id}
            />
          </div>
        )
      })}
    </div>
  )
}
