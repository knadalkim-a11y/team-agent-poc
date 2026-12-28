import { reviewSources } from '../../domain/reviewRefs.js'
import { BriefResults } from './Brief.jsx'
import { reviewBrief, fieldList, planned } from './brief.js'
import { makeKey } from '../../domain/connections/plan.js'
import { Link2, ClipboardCheck, FileSearch, PencilLine } from 'lucide-react'
import { deliveryCoverage } from '../../domain/graph/routing.js'
import { reviewInfo, incomingSources, usableFields } from './result.js'

export function ReviewBadge({ flow, z }) {
  const view = flow.publishedView,
    unit = view?.unit
  const p = unit?.p || flow.p
  if (
    !p?.byId ||
    !z.confirm ||
    (!z.step.node.review_source && z.step.node.review_hidden && (view || flow.trial))
  )
    return null
  const info = reviewInfo(p, z.id)
  const run = unit?.display?.run
  const trace = !view && flow.trial?.rehearsal95?.result?.trace
  const item = trace?.steps?.find((t) => t.key === z.id)
  const brief =
    run && !unit?.display?.example90
      ? reviewBrief(p, z.id, { run })
      : item
        ? reviewBrief(p, z.id, { trace })
        : null
  const done = brief?.info
  const groups = planned(p, z.id)
  const meta = done || info
  const can = !view && !flow.trial
  const hasChoice =
    !meta &&
    !z.apis.length &&
    (can
      ? flow.f.apis.some((a) => a.m < z.step.index && !a.job.route.local)
      : incomingSources(p, z.id).some(
          (s) => !s.node.local_result && s.calls.some((c) => usableFields(c).length),
        ))
  if (!meta && !hasChoice) return null
  const waiting = unit?.packet?.waiting && run?.path?.current === z.id
  // In a task-only run the recipient is out of scope. Its card can
  // still open an observed sender, without claiming the handoff ran.
  const sender =
    view &&
    !view.reader &&
    run &&
    !done &&
    groups.length === 1 &&
    unit.ioCalls?.find(
      (c) => c.id === makeKey(groups[0].step.key, groups[0].call.l.id) && c.open && c.actual,
    )
  function click(e) {
    e.stopPropagation()
    if (waiting && !unit.busy) {
      unit.returnToRun()
      return
    }
    if (sender) {
      unit.inspectData(e, { job: sender.jobKey, id: sender.id })
      return
    }
    if (view && !view.reader && run && done) {
      unit.inspectData(e, { job: done.step.key, id: done.api })
      return
    }
    flow.select(z.id, 'main', true, false)
    if (can)
      requestAnimationFrame(() => {
        const target = document.querySelector('.inspector79 .setup103')
        target?.scrollIntoView({ block: 'start' })
      })
  }
  const labels = fieldList(groups).map((c) => c.label)
  const samples = brief?.lines.map((v) => v.label + ' ' + v.value) || []
  const entries = samples.length ? samples : labels
  const line =
    done?.reason ||
    entries.slice(0, 3).join(' · ') + (entries.length > 3 ? ' 외 ' + (entries.length - 3) + '개' : '')
  return (
    <button
      type="button"
      className={'receive103 nodrag nopan ' + (done ? 'now103 ' : '') + (done?.reason ? 'empty103' : '')}
      onClick={click}
      aria-description={
        (can ? '확인할 결과 설정' : '확인할 결과') +
        ' · ' +
        z.title +
        (meta ? ' · ' + meta.step.no + ' ' + meta.call.title : '')
      }
    >
      <ClipboardCheck size={15} />
      <span>
        <strong>
          {done
            ? done.reason
              ? '확인 필요'
              : (brief.caption || '확인') + ' 내용'
            : meta
              ? '확인할 결과'
              : can
                ? '이전 결과 선택'
                : '직전 작업 결과 확인'}
          {meta && (
            <small>
              {done && brief.groups.some((g) => g.incomplete)
                ? '일부 값 없음'
                : groups.length > 1 || done
                  ? '표시 항목 ' + labels.length + '개'
                  : meta.step.no + ' ' + meta.call.title}
            </small>
          )}
        </strong>
        {line && <span>{line}</span>}
        {sender && <span className="visually-hidden">전달 보기</span>}
      </span>
      {can && <PencilLine size={14} />}
    </button>
  )
}

export function ReviewOverview({ unit, job }) {
  const groups = planned(unit.p, job.id)
  const tested =
    unit.display && !unit.display.example90 && reviewBrief(unit.p, job.id, { run: unit.display.run })
  if (tested)
    return (
      <BriefResults brief={tested} inspect={(e, v) => unit.inspectData(e, { job: v.job, id: v.id })} />
    )
  return (
    <section className="expect103" aria-label="확인할 결과">
      <div className="label103">
        <ClipboardCheck size={17} />
        <strong>확인할 결과</strong>
        <span>실행 전</span>
      </div>
      {groups.map((info) => (
        <button
          key={makeKey(info.step.key, info.call.l.id)}
          disabled={unit.busy}
          type="button"
          onClick={(e) =>
            unit.inspectData(e, { job: info.step.key, id: makeKey(info.step.key, info.call.l.id) })
          }
        >
          <Link2 size={15} />
          <span>
            <b>
              {info.step.no} {info.call.title}
            </b>
            <small>
              {fieldList([info])
                .map((f) => f.label)
                .join(' · ')}
            </small>
          </span>
          <FileSearch size={16} />
        </button>
      ))}
      <p>
        {groups.length
          ? '전체 실행 중 선택한 항목의 조회값이 여기에 표시됩니다.'
          : '직전 작업에서 조회한 값이 있으면 여기에 표시됩니다.'}
      </p>
    </section>
  )
}

// The same API can occur in several steps. Match both IDs, never the label.
export function OutgoingReview({ flow, z, card, children }) {
  const target = flow.j?.job
  const { reviewPicker: picker, publishedView: view } = flow
  if (
    !target?.confirm ||
    !z.apis.length ||
    target === z ||
    z.route.local ||
    target.step.index <= z.step.index
  )
    return children
  const p = view?.unit?.p || flow.p
  if (!p) return children
  const selected = reviewInfo(p, target.id)
  if (picker && picker.to === target.id && !flow.trial && !view) {
    const options = z.apis
      .map((a) => flow.f.byApi[a.id])
      .filter((a) => a?.call.l.outputs?.length && usableFields(a.call).length)
    if (!options.length || !deliveryCoverage(p, z.id, target.id).possible) return children
    return (
      <div className="send103 pick103 nodrag nopan">
        {options.map((a) => (
          <button
            key={a.id}
            type="button"
            className="nodrag nopan"
            onClick={(e) => {
              e.stopPropagation()
              picker.choose(a)
            }}
            aria-label={a.no + ' ' + a.title + ' 결과 선택'}
          >
            <Link2 size={15} />
            <span>{a.title}</span>
            <b>선택</b>
          </button>
        ))}
      </div>
    )
  }
  const display = view?.unit?.display
  const trace = !view && flow.trial?.rehearsal95?.result?.trace
  const brief =
    display && !display.example90
      ? reviewBrief(p, target.id, { run: display.run })
      : trace
        ? reviewBrief(p, target.id, { trace })
        : null
  const matches = (brief?.groups || planned(p, target.id)).filter((g) => g.step.key === z.id && !g.reason)
  const info = matches[0]
  if (card.open || !info || (view && !view.links)) return children
  const api = z.apis.find((a) => a.link === info.call.l.id)
  if (!api) return children
  const done = brief?.groups?.find((g) => g.step.key === z.id && !g.reason)
  const delivery =
    view &&
    !view.reader &&
    !display &&
    !view.unit.target &&
    !view.unit.busy &&
    reviewSources(target.step.node).some((src) => src.job_id === z.id)
  function inspect(ev) {
    ev.stopPropagation()
    if (delivery) return flow.select(z.id, 'data', { to: target.id })
    if (view && !view.reader) {
      view.unit.inspectData(ev, { job: z.id, id: api.id })
      return
    }
    flow.select(api.id)
  }
  return (
    <div className="send103 nodrag nopan">
      <button
        type="button"
        className="nodrag nopan"
        aria-description={api.title + ' 결과 출처 보기'}
        onClick={inspect}
      >
        <Link2 size={15} />
        <span>
          {api.title}
          {matches.length > 1 ? ' 외 ' + (matches.length - 1) + '개' : ''}
        </span>
        <b>
          {flow.f.byJob[target.id]?.no}에 {done ? '전달됨' : '표시'}
          {delivery && <span className="visually-hidden">전달 보기</span>}
        </b>
      </button>
      {(z.apis.length > 1 || display) && children}
    </div>
  )
}
