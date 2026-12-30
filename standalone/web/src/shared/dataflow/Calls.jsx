import { CallBadge99 } from '../Inputs99.jsx'
import { Fragment, useState } from 'react'
import { ArrowDown, ChevronRight, LoaderCircle, Play, Braces, ArrowRightLeft } from 'lucide-react'
import { transferWires, issueLabel } from '../../domain/dataflow/wires.js'
import { transferSummary } from '../../domain/dataflow/view.js'

function TransferWire({ unit, k, call }) {
  const links = transferWires(unit, k, call)
  if (!links.length) return null
  return (
    <div className="flowWire89 innerWire91" aria-label="API 간 데이터 전달" role="group">
      {links.map((link) => {
        const matched = unit.io?.link
        const selected =
          !!matched &&
          matched.dest === JSON.stringify([k, link.receiverId]) &&
          matched.input === link.input
        const enabled = link.sent || (!unit.busy && (!unit.display || !!unit.editingDraft))
        const title = link.fromTitle + '의 ' + link.label + ' → ' + link.toTitle + '의 ' + link.dest
        const line = (
          <>
            <ArrowDown size={13} aria-hidden />
            <span>
              {link.showSource && <small>{link.sourcePosition}번 · </small>}
              {link.label}
              {link.dest !== link.label ? ' → ' + link.dest : ''}
              {link.text && <b> {link.text}</b>}
            </span>
          </>
        )
        return (
          <div
            key={link.receiverId + link.input}
            data-set={link.sent || undefined}
            data-chosen={selected || undefined}
            title={title}
          >
            {enabled ? (
              <button
                type="button"
                aria-description={title + ' · 전달 상세 보기'}
                onClick={(e) => unit.inspectLink(e, k, k, link)}
              >
                {line}
              </button>
            ) : (
              <span>{line}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function ApiCallRow({ unit, job, call, c, index }) {
  const selected = (unit.io?.id || unit.io?.focus) === call.id,
    crossed = unit.io?.link
  const linked = crossed && (call.id === crossed.origin || call.id === crossed.dest)
  const running =
    unit.target?.kind === 'api' && unit.target.key === job.key && unit.target.connectionId === call.api
  const editing = !!unit.editingDraft
  const preview = unit.previewResult?.(call.id)
  const invalid = unit.apiProblem?.(call.id)
  const unavailable = (!editing && !call.open) || (unit.busy && !unit.completed?.includes(call))
  const source = unit.source89?.job === job.key && unit.source89?.api === call.api
  const label =
    unit.trialActive?.onlyApi && unit.trialActive.onlyApi !== call.id
      ? '범위 밖'
      : issueLabel(call.actual?.status)
        ? call.actual.status === 'failed'
          ? '실패'
          : issueLabel(call.actual.status)
        : call.actual?.status === 'skipped'
          ? '생략'
          : call.actual
            ? call.actual.count + '건'
            : ''
  const warn = !!issueLabel(call.actual?.status)
  return (
    <div
      className="nodeApi91"
      data-anchor={selected || undefined}
      data-highlight={selected ? 'selected' : linked ? 'related' : undefined}
      data-from-tool={source || undefined}
    >
      <button
        type="button"
        data-io-call={call.api}
        className="inspect91"
        title={call.title + (editing ? ' · API 연결 설정' : ' · 입력과 출력 보기')}
        disabled={unavailable}
        aria-pressed={selected}
        aria-description={job.no + (editing ? ' 작업의 API 연결 설정' : ' 작업의 API 입출력 보기')}
        onClick={(e) => unit.inspectData(e, { job: job.key, id: call.id })}
      >
        {call.running ? (
          <LoaderCircle className="spin84" size={14} aria-label="조회 중" />
        ) : (
          <span className="number91" aria-hidden>
            {index + 1}
          </span>
        )}
        <span className="callName84">{c.title}</span>
        <CallBadge99 {...{ unit, c, call }} />
        {invalid ? (
          <small className="bad91">입력 확인</small>
        ) : preview ? (
          <small>조회 {preview.count}건</small>
        ) : !call.open ? (
          <small>권한 필요</small>
        ) : (
          label && <small className={warn ? 'bad91' : ''}>{label}</small>
        )}
      </button>
      {!unit.trialActive && (
        <button
          type="button"
          data-api84={call.api}
          className="apiRun84 startCall91"
          data-working={call.running || undefined}
          aria-label={
            editing
              ? job.no + ' ' + (index + 1) + '번 ' + call.title + ' · API 입출력'
              : job.no + ' ' + call.title + ' · API 실행'
          }
          aria-pressed={!!running}
          disabled={unit.busy || unavailable || !call.open}
          title={call.title + (editing ? ' · 요청과 응답 열기' : ' · 이 API만 실행')}
          onClick={(e) => unit.open({ kind: 'api', key: job.key, connectionId: call.api }, e)}
        >
          {editing ? (
            <>
              <Braces size={13} aria-hidden />
              <span>입출력</span>
            </>
          ) : (
            <Play size={11} aria-hidden fill="currentColor" strokeWidth={1.5} />
          )}
        </button>
      )}
    </div>
  )
}
// Keep a wide margin for both of the visible labels, the arrow and the
// controls in a 600px editor. Longer or collapsed rows use natural layout.
function singleLinePlan(job, brief) {
  return (
    job.calls.length === 1 &&
    job.calls[0].title?.length <= 14 &&
    brief?.planned &&
    brief.label.length <= 10 &&
    brief.value.length <= 14
  )
}

export function GraphCalls({ unit, k, compact, showLinks = true }) {
  const [more, setMore] = useState(false)
  const job = unit.p.byId.get(k)
  if (!job?.calls.length) return null
  const all = unit.ioCalls.filter((c) => c.jobKey === k)
  const active = unit.target?.kind === 'api' && unit.target.key === k
  const cap = compact ? 0 : job.calls.length
  const expanded =
    more || active || (!compact && unit.source89?.job === k) || (!!unit.io && unit.ioJob === k)
  const display = expanded ? job.calls : job.calls.slice(0, cap)
  const brief = transferSummary(job, all, unit.display, unit.marks.get(k)?.receipt)
  const scope = !!unit.io && !unit.io.id && unit.io.job === k
  return (
    <div
      className="calls84 graphCalls91"
      data-single-plan={(unit.editingDraft && !compact && singleLinePlan(job, brief)) || undefined}
    >
      {display.map((c, i) => {
        const call = all.find((a) => a.api === c.l.id)
        if (!call) return null
        return (
          <Fragment key={c.l.id}>
            {showLinks && call.open && <TransferWire unit={unit} k={k} call={c} />}
            <ApiCallRow unit={unit} job={job} call={call} c={c} index={i} />
          </Fragment>
        )
      })}
      {job.calls.length > cap && !active && !(unit.io && unit.ioJob === k) && (
        <button className="apiMore84" type="button" aria-expanded={more} onClick={() => setMore(!more)}>
          {more
            ? '접기'
            : cap
              ? '나머지 API ' + (job.calls.length - cap) + '개 보기'
              : 'API ' + job.calls.length + '개 보기'}
        </button>
      )}
      {brief && (!unit.motion || all.some((c) => c.actual)) && (!compact || expanded) && (
        <button
          type="button"
          className="jobResult91"
          data-info={brief.planned ? 'plan' : brief.warn ? 'error' : brief.quiet ? 'quiet' : 'value'}
          aria-pressed={scope}
          title={
            job.title + (unit.editingDraft ? ' · 이 작업의 입출력 설정' : ' · 이 작업의 입출력 보기')
          }
          aria-description={job.no + ' 작업의 입출력 보기'}
          disabled={unit.busy && !unit.completed?.some((c) => c.jobKey === k)}
          onClick={(e) => unit.inspectData(e, { job: k })}
        >
          {brief.planned && <ArrowRightLeft size={13} aria-hidden />}
          <span>{brief.label}</span>
          {brief.between && <span aria-hidden>→</span>}
          <strong>{brief.value}</strong>
          <ChevronRight size={14} aria-hidden />
        </button>
      )}
    </div>
  )
}
