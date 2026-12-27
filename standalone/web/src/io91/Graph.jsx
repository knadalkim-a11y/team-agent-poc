import { Fragment, useState } from 'react'
import { ArrowDown, ChevronRight, LoaderCircle, Play, ArrowRightLeft } from 'lucide-react'
import { wires89, issueLabel91 } from '../graph89/wires.js'
import { summary91 } from './view.js'

function Wire91({ unit, k, call }) {
  const links = wires89(unit, k, call)
  if (!links.length) return null
  return (
    <div className="flowWire89 innerWire91" aria-label="API 간 데이터 전달" role="group">
      {links.map((link) => {
        const matched = unit.io?.link
        const selected =
          !!matched &&
          matched.dest === JSON.stringify([k, link.receiverId]) &&
          matched.input === link.input
        const enabled = link.sent || (!unit.busy && (!unit.display || !!unit.draft92))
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

function Call91({ unit, job, call, c, index }) {
  const selected = unit.io?.id === call.id,
    crossed = unit.io?.link
  const linked = crossed && (call.id === crossed.origin || call.id === crossed.dest)
  const running =
    unit.target?.kind === 'api' && unit.target.key === job.key && unit.target.connectionId === call.api
  const editing = !!unit.draft92
  const preview = unit.preview92?.(call.id)
  const invalid = unit.apiProblem?.(call.id)
  const unavailable = (!editing && !call.open) || (unit.busy && !unit.completed?.includes(call))
  const source = unit.source89?.job === job.key && unit.source89?.api === call.api
  const label =
    unit.testing92?.onlyApi && unit.testing92.onlyApi !== call.id
      ? '범위 밖'
      : issueLabel91(call.actual?.status)
        ? call.actual.status === 'failed'
          ? '실패'
          : issueLabel91(call.actual.status)
        : call.actual?.status === 'skipped'
          ? '생략'
          : call.actual
            ? call.actual.count + '건'
            : ''
  const warn = !!issueLabel91(call.actual?.status)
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
        onClick={(e) => unit.inspect90(e, { job: job.key, id: call.id })}
      >
        {call.running ? (
          <LoaderCircle className="spin84" size={14} aria-label="조회 중" />
        ) : (
          <span className="number91" aria-hidden>
            {index + 1}
          </span>
        )}
        <span className="callName84">{c.title}</span>
        {invalid ? (
          <small className="bad91">입력 확인</small>
        ) : preview ? (
          <small>시험 {preview.count}건</small>
        ) : !call.open ? (
          <small>권한 필요</small>
        ) : (
          label && <small className={warn ? 'bad91' : ''}>{label}</small>
        )}
      </button>
      {!unit.testing92 && (
        <button
          type="button"
          data-api84={call.api}
          className="apiRun84 startCall91"
          data-working={call.running || undefined}
          aria-label={
            editing
              ? job.no + ' ' + (index + 1) + '번 ' + call.title + ' · 시험 조회'
              : job.no + ' ' + call.title + ' · API 실행'
          }
          aria-pressed={!!running}
          disabled={unit.busy || unavailable || !call.open || (editing && !unit.canTest)}
          title={call.title + (editing ? ' · 이 API만 조회' : ' · 이 API만 시험하거나 수행')}
          onClick={(e) => unit.open({ kind: 'api', key: job.key, connectionId: call.api }, e)}
        >
          <Play size={11} aria-hidden fill="currentColor" strokeWidth={1.5} />
          {editing && <span>시험 조회</span>}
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

export function GraphCalls91({ unit, k, compact, showLinks = true }) {
  const [more, setMore] = useState(false)
  const job = unit.p.byId.get(k)
  if (!job?.calls.length) return null
  const all = unit.ioCalls.filter((c) => c.jobKey === k)
  const active = unit.target?.kind === 'api' && unit.target.key === k
  const cap = compact ? 0 : job.calls.length
  const expanded =
    more || active || (!compact && unit.source89?.job === k) || (!!unit.io && unit.ioJob === k)
  const display = expanded ? job.calls : job.calls.slice(0, cap)
  const brief = summary91(job, all, unit.display, unit.marks.get(k)?.receipt)
  const scope = !!unit.io && !unit.io.id && unit.io.job === k
  return (
    <div
      className="calls84 graphCalls91"
      data-single-plan={(unit.draft92 && !compact && singleLinePlan(job, brief)) || undefined}
    >
      {display.map((c, i) => {
        const call = all.find((a) => a.api === c.l.id)
        if (!call) return null
        return (
          <Fragment key={c.l.id}>
            {showLinks && call.open && <Wire91 unit={unit} k={k} call={c} />}
            <Call91 unit={unit} job={job} call={call} c={c} index={i} />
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
          title={job.title + (unit.draft92 ? ' · 이 작업의 입출력 설정' : ' · 이 작업의 입출력 보기')}
          aria-description={job.no + ' 작업의 입출력 보기'}
          disabled={unit.busy && !unit.completed?.some((c) => c.jobKey === k)}
          onClick={(e) => unit.inspect90(e, { job: k })}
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
