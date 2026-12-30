import { ports, displayRef } from '../../domain/graph/cards114.js'
import { inputRefs, labelOf, valueText } from '../../domain/connections/plan.js'
import { ReviewBadge, OutgoingReview } from '../review103/Review.jsx'
import { PickTarget99 } from './Gestures99.jsx'
import { useRef, useEffect } from 'react'
import {
  Braces,
  Check,
  ChevronRight,
  Filter,
  GripVertical,
  Paperclip,
  Link2,
  Link2Off,
  LoaderCircle,
  Plus,
  TriangleAlert,
  UserRoundCheck,
} from 'lucide-react'
import { RunJobButton, RunMark } from './RunButtons.jsx'
import { GraphCalls } from '../../shared/dataflow/Calls.jsx'
import { DataTransfer } from './Details.jsx'
import { coverage } from '../../domain/graph/connectionPlan.js'
import { Pic, Btn, cx } from '../../shared/GraphControls.jsx'
import { useFlow } from '../../shared/FlowContext.jsx'
import * as m from '../../domain/graph/editor.js'
import { apiStatus, jobNote, jobState, settled } from './jobStatus.js'
import { RunButton, Connector, Join, Split } from './Wires.jsx'

export const jobIssues = (x, j) => x.id === j.id || j.apis.some((a) => a.id === x.id)
const sourceOf = (f, job) =>
  job.apis.flatMap((a) =>
    Object.values(a.inputs)
      .filter((b) => b.via === 'result' && f.byApi[b.ref]?.job !== job)
      .map((b) => ({ from: f.byApi[b.ref], to: a, field: b.column })),
  )
export function DropSlot({ s, before, drag, small = false }) {
  const { move } = useFlow()
  const { from, over, point, clear } = drag
  const key = s.id + '-' + before
  if (!from) return null
  return (
    <div
      className={cx('drop80', small && 'first80', over === key && 'over80')}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        point(key)
      }}
      onDrop={(e) => {
        e.preventDefault()
        move(from, s.id, before)
        clear()
      }}
      onDragLeave={() => point(null)}
    >
      여기에 놓기
    </div>
  )
}

function insertionButton({ job, stage, no }, next, selected, addJob) {
  const between = next?.stage === stage && job.route.mode !== 'branch' && job.route.mode !== 'end'
  const where = between ? '사이에 추가' : '다음에 추가'
  return (
    <button
      className={cx('plug80', selected && 'insertNext80')}
      aria-label={no + ' 바로 다음에 작업 추가' + (selected ? ' · ' + where : '')}
      title={no + ' 다음에 작업 추가'}
      onClick={() => addJob(stage.id, job.id)}
    >
      <Pic icon={Plus} size={15} />
      {selected && <span>{where}</span>}
    </button>
  )
}

function dataLink(flow, job, next) {
  if (!next) return null
  const { f, trial, issues, publishedView, select } = flow
  const links = sourceOf(f, next.job)
  const first = links[0]
  if (!first) return null
  const belongs = first.from?.job === job
  const title = first.from ? (belongs ? '' : first.from.no + ' → ') + first.field : '출처 확인'
  const broken = issues.some((x) => x.id === first.to.id)
  return (publishedView || trial?.scenarioCheck) && first.from ? (
    <DataTransfer
      styleName="value80"
      from={first.from.job.id}
      to={next.job.id}
      field={first.field}
      amount={links.length}
      onFallback={() => select(first.to.id)}
    />
  ) : (
    <button
      className={cx('value80', broken && 'broken80')}
      title={
        (first.from ? first.from.no + ' ' + first.from.title + ' → ' : '') +
        next.no +
        ' ' +
        first.to.title
      }
      onClick={() => select(first.to.id)}
    >
      <Pic icon={broken ? Link2Off : Link2} size={14} />
      <span>
        {title}
        {links.length > 1 ? ' 외 ' + (links.length - 1) : ''}
      </span>
    </button>
  )
}

function Link({ entry, drag, split }) {
  const flow = useFlow()
  const { f, j, trial, addJob } = flow
  const { job, stage, k } = entry
  if (drag.from) return <DropSlot drag={drag} s={stage} before={stage.jobs[k + 1]?.id || ''} />
  const next = f.jobs[entry.m + 1]
  const insertion = !trial && insertionButton(entry, next, j?.job === job, addJob)
  if (split) return <Split job={job} insertion={insertion} />
  return <Connector entry={entry} insertion={insertion} datum={dataLink(flow, job, next)} />
}
export function NameHere({ object, itemNo, isStage = false }) {
  const { rename, writing, editName } = useFlow()
  const input = useRef()
  const key = object.id
  const description = isStage ? '단계' : '작업'
  const set = (v) => editName(key, v)
  // Closed dialogs restore focus in a passive cleanup. Apply the new focus after that.
  useEffect(() => {
    input.current.focus({ preventScroll: true })
    input.current.select()
  }, [])
  const finish = () => {
    writing(null)
    requestAnimationFrame(() =>
      Array.from(document.querySelectorAll('.edit80 [data-heading]'))
        .find((x) => x.dataset.heading === key)
        ?.focus({ preventScroll: true }),
    )
  }
  return (
    <span className={cx('nameHere80', isStage && 'stageName80')}>
      <b>{itemNo}</b>
      <input
        ref={input}
        maxLength={160}
        value={object.title}
        placeholder={description + ' 이름 입력'}
        aria-label={'흐름에서 ' + description + ' 이름 입력'}
        onChange={(e) => set(e.target.value)}
        onBlur={() => writing(null)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape') set(rename.before)
            finish()
          }
        }}
      />
      <Btn
        icon={Check}
        label={description + ' 이름 적용'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={finish}
      />
    </span>
  )
}

function ApiLine({ entry, api: a, index: i, runState }) {
  const { job: z, no } = entry
  const { id, select, issues, trial, model } = useFlow()
  const op = a.call.op,
    warn = issues.some((x) => x.id === a.id),
    preview = !trial && model?.results.get(a.id),
    result = trial?.answers?.[a.id] || (preview && { label: preview.count + '건' })
  const connected = Object.values(a.inputs).find((b) => b.via === 'result')
  return (
    <div className="apiRow81">
      <button
        className={cx('apiLine79', id === a.id && 'here80')}
        aria-pressed={id === a.id}
        onClick={() => select(a.id)}
        data-anchor={id === a.id}
      >
        <span className="ord79">{i + 1}</span>
        <span className="apiTag79">API</span>
        <b>{a.title}</b>
        <i />
        <span className={cx('apiVal79', result && 'count81')}>
          {warn ? (
            '입력 확인'
          ) : result || trial ? (
            apiStatus(a.id, result, trial, runState)
          ) : connected ? (
            <>
              <Pic icon={Link2} size={12} /> {connected.column}
            </>
          ) : (
            op?.inputs[0]?.label || ''
          )}
        </span>
        <Pic icon={ChevronRight} size={14} />
      </button>
      <RunButton kind="api" job={z.id} api={a.link} title={no + ' ' + (i + 1) + '번 ' + a.title} />
    </div>
  )
}

function jobInputs(flow, z) {
  const { trial, model, select } = flow
  const wanted = z.step.node.requested_outputs
  const goals = !trial && wanted?.length && model ? coverage(z.step.node, model) : null
  const sharedInputs = z.step.inputs.filter((x) => x.src.shared)
  const fallback = z.step.inputs.filter((x) => x.src.result?.fallback98)
  const fileInputs = flow.design?.enabled ? z.step.inputs.filter((i) => i.f?.in === 'file') : []
  if (!sharedInputs.length && !goals && !fallback.length && !fileInputs.length) return null
  return (
    <>
      {fileInputs.map((a) => {
        const title = z.step.calls.find((c) => c.l.id === a.link.id)?.title
        const origin =
          a.src.result &&
          flow.p.byId.get(a.src.result.job_id)?.calls.find((c) => c.l.id === a.src.result.connection_id)
        return (
          <button
            type="button"
            key={a.link.id + a.name}
            className="cardInput99"
            title={title + ' 파일 입력 설정'}
            onClick={() => flow.design.show('data', { from: z.id, api: a.link.id, name: a.name })}
          >
            {origin ? <Link2 size={14} aria-hidden /> : <Paperclip size={14} aria-hidden />}
            <span>{origin ? origin.title + '에서 받은 파일' : '실행할 때 ' + a.label + ' 첨부'}</span>
            <b>설정</b>
          </button>
        )
      })}
      {fallback.length > 0 && (
        <button
          className="goals81 shared83"
          type="button"
          onClick={() =>
            flow.design?.enabled
              ? flow.design.show('data', { from: z.id, api: fallback[0].link.id })
              : select(z.apis.find((a) => a.link === fallback[0].link.id)?.id || z.id)
          }
        >
          {fallback.map((x) => x.label).join(' · ')} · 결과 없으면 최초 입력
        </button>
      )}
      {!!sharedInputs.length && (
        <button
          className="goals81 shared83"
          onClick={() => select(z.apis.find((a) => a.link === sharedInputs[0].link.id)?.id || z.id)}
        >
          {sharedInputs.map((x) => x.label).join(' · ')} · 처음 입력한 값
        </button>
      )}
      {goals && (
        <button className={cx('goals81', goals.gaps.length > 0 && 'warn81')} onClick={() => select(z.id)}>
          {goals.gaps.length
            ? '결과 필요 · ' + goals.gaps.join(' · ')
            : goals.manual.length
              ? '직접 확인 · ' + goals.manual.join(' · ')
              : '결과 ' + wanted.length + '개 연결'}
        </button>
      )}
    </>
  )
}

function statusLabel(flow, card) {
  const {
    entry: { job: z },
    open,
    marked,
    runState,
  } = card
  const { publishedView, trial, issues } = flow
  const note = jobNote(z, open)
  if (publishedView)
    return marked ? <RunMark unit={publishedView.unit} k={z.id} /> : note && <span>{note}</span>
  if (trial) {
    const current = trial.active === z.id
    const state = trial.jobs?.[z.id]
    return (
      <span
        className={cx(
          'state80',
          current && 'current80',
          settled(state) && 'done80',
          state?.failed && 'error80',
        )}
      >
        {current && trial.status === 'running' && (
          <Pic icon={LoaderCircle} size={13} className="spin80" />
        )}
        {runState}
      </span>
    )
  }
  if (issues.some((issue) => jobIssues(issue, z)))
    return (
      <span className="amber80">
        <Pic icon={TriangleAlert} size={14} /> 확인
      </span>
    )
  return (
    <>
      {z.confirm && !!z.apis.length && <Pic icon={UserRoundCheck} className="passed80" size={14} />}
      {note && <span>{note}</span>}
    </>
  )
}

function jobHeading(flow, card, chooseHere) {
  const { entry, chosen, marked } = card
  const { job: z, no } = entry
  const { trial, publishedView, rename, id, nameHere } = flow
  const icon = !z.apis.length
    ? UserRoundCheck
    : z.apis.some((a) => a.call.l.filters?.length)
      ? Filter
      : Braces

  return rename?.key === z.id ? (
    <div className="nodeHeader79 inline80">
      <span className="taskIcon79">
        <Pic icon={icon} size={17} />
      </span>
      <NameHere object={z} itemNo={no} />
    </div>
  ) : (
    <button
      className="nodeHeader79"
      data-heading={z.id}
      onDoubleClick={() => nameHere(z.id)}
      aria-pressed={chosen && id === z.id}
      onClick={(e) => chooseHere(e, z.id)}
    >
      <span className="taskIcon79">
        <Pic icon={icon} size={17} />
      </span>
      <span className="nodeText79">
        <span className="taskHeading80">
          <span className="number79">{no}</span>
          <b>{m.jobTitle(z)}</b>
        </span>
      </span>
      <span
        className={cx('nodeStatus79', marked && 'markedJob92', trial && !publishedView && 'hasState80')}
      >
        {statusLabel(flow, card)}
        <Pic icon={ChevronRight} size={15} />
      </span>
    </button>
  )
}

function connectionClasses(wire, entry, f) {
  if (!wire) return ''
  return cx(
    f.byJob[wire.from]?.m < entry.m && 'available81',
    wire.hover === entry.job.id && 'dropTarget81',
    wire.from === entry.job.id && 'source81',
  )
}

function cardClass(flow, card, moving) {
  const { entry, chosen, open, hasCalls, marked } = card
  const { job: z } = entry
  const { trial, wire, f } = flow
  const state = trial?.jobs?.[z.id]
  return cx(
    'node79 card80',
    hasCalls && 'hasCalls91',
    marked && 'markedJob92',
    chosen && 'chosen79',
    open && !!z.apis.length && 'opened79',
    !z.apis.length && 'person79',
    moving && 'moving80',
    settled(state) && 'settled80',
    state?.failed && 'failed81',
    state?.untested && 'untested96',
    connectionClasses(wire, entry, f),
  )
}

function progress(unit, id) {
  return {
    'data-scope92': unit?.target?.kind,
    'data-progress93': unit?.marks.get(id)?.state,
    'data-live93': unit?.motion?.call.key === id || undefined,
    'data-inspect-job': unit?.ioJob === id || undefined,
  }
}

function callsForJob(flow, card) {
  const { entry, open, unit, runState } = card
  const { job: z } = entry
  if (unit)
    return (
      <GraphCalls unit={unit} k={z.id} compact={!open} showLinks={flow.publishedView?.links ?? true} />
    )
  if (!open || !z.apis.length) return null
  return (
    <div className="nodeApis79">
      {z.apis.map((api, index) => (
        <ApiLine key={api.id} entry={entry} api={api} index={index} runState={runState} />
      ))}
    </div>
  )
}

function jobPresentation({ publishedView, editorPreview, f, j, trial }, z, expand) {
  const unit = publishedView?.unit || editorPreview
  const hasCalls = !!unit?.p.byId.get(z.id)?.calls.length
  const marked = !!publishedView?.unit.marks.get(z.id)
  const runState = jobState(trial, z.id)
  const entry = f.byJob[z.id]
  const chosen = j?.job === z,
    open = chosen || expand || trial?.active === z.id
  return { entry, unit, chosen, open, hasCalls, marked, runState }
}

function MappingSummary({ flow, step }) {
  const [call] = step.calls
  const op = call?.op
  if (!op || step.calls.length !== 1) return null
  return (
    <div className="summary114">
      <b>
        {op.method} · {call.title}
      </b>
      {!!op.inputs.length && (
        <div>
          <b>작업 INPUT</b>
          <b>API 요청 항목</b>
        </div>
      )}
      {op.inputs.map((t) => {
        const src = call.l.inputs[t.name]
        const text =
          inputRefs(src)
            .map((r) => displayRef(flow.p, r))
            .join(' + ') ||
          (src && 'constant' in src ? valueText(src.constant) : src?.input ? '직접 입력' : '—')
        return (
          <div key={t.name}>
            <span title={text}>{text}</span>
            <span>
              → {labelOf(t)}
              {t.required ? ' *' : ''}
            </span>
          </div>
        )
      })}
      <small>산출물　{ports(call).map(labelOf).join(' · ') || '없음'}</small>
    </div>
  )
}
export function JobCard({ z, drag, expand, chooseHere, split, inLane, joined }) {
  const flow = useFlow()
  const { id, trial, phone, rename, wire, connect, publishedView } = flow
  const card = jobPresentation(flow, z, expand)
  const { entry, chosen } = card
  const { no } = entry
  const activeRow = chosen && (id !== z.id || !!publishedView?.unit.io?.id)

  return (
    <>
      <div
        className={cardClass(flow, card, drag.from === z.id)}
        data-anchor={chosen && !activeRow}
        data-job={no}
        data-target={z.id}
        data-task={z.id}
        {...progress(publishedView?.unit, z.id)}
        onClickCapture={(e) => {
          if (wire) {
            e.preventDefault()
            e.stopPropagation()
            connect(wire, z.id)
          }
        }}
      >
        {!joined && <Join job={z} />}
        {flow.design?.drag && <PickTarget99 id={z.id} />}
        {flow.free ? null : flow.design?.enabled && inLane ? (
          <button
            type="button"
            className="grip80 grip98"
            disabled={flow.f?.jobs?.length === 1}
            {...flow.design.gesture({ type: 'task', key: z.id })}
            onClick={() => flow.design.arm99({ type: 'task', key: z.id })}
            aria-label={no + ' 작업 이동'}
            title={
              flow.f?.jobs?.length === 1
                ? '작업을 하나 더 추가하면 옮길 수 있어요'
                : '연결선에 끌어 놓거나 눌러서 위치 선택'
            }
          >
            <Pic icon={GripVertical} size={15} />
            <span>이동</span>
          </button>
        ) : (
          !trial &&
          !phone &&
          !publishedView && (
            <span
              className="grip80"
              draggable="true"
              title="끌어서 작업 이동"
              aria-hidden="true"
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', no)
                e.dataTransfer.setDragImage(e.currentTarget.parentElement, 20, 22)
                drag.grab(z.id)
              }}
              onDragEnd={drag.clear}
            >
              <Pic icon={GripVertical} size={16} />
            </span>
          )
        )}
        {jobHeading(flow, card, chooseHere)}
        {publishedView ? (
          <RunJobButton unit={publishedView.unit} k={z.id} />
        ) : (
          !rename && <RunButton kind="job" job={z.id} title={no + ' ' + m.jobTitle(z)} />
        )}
        {flow.def?.canvas100?.view === 'data' && !trial && z.apis.length === 1 ? (
          <MappingSummary flow={flow} step={flow.p.byId.get(z.id)} />
        ) : (
          jobInputs(flow, z)
        )}
        <OutgoingReview flow={flow} z={z} card={card}>
          {callsForJob(flow, card)}
        </OutgoingReview>
        <ReviewBadge flow={flow} z={z} />
      </div>
      {!inLane && <Link entry={entry} drag={drag} split={split} />}
    </>
  )
}
