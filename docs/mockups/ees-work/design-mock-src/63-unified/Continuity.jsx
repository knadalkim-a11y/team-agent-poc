import { createContext, useContext, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CirclePause,
  CircleAlert,
  FlaskConical,
  History,
  Play,
  RefreshCw,
} from 'lucide-react'
import { useK } from './model/Kits'
import { knowledge } from './knowledge.js'
import { inputsFor, status, statusName } from './simulation.js'
import { jobTitle, traceCalls } from './evidence.js'

// Showing a GSOP, switching procedures or scrolling the reader is read-only.
// Only an explicit button may create or re-open a trial. Its plan, not its
// name or an API id, determines whether the guide can show its state.
const GuideRun = createContext(null)
export function useGuideRunId() {
  return useContext(GuideRun).run?.id
}
const keyFor = (proc) => 'guide-trial-' + proc.id
function available(trials, proc) {
  const plan = knowledge.history.published[proc.id]
  return ['current', 'practice']
    .map((type) => trials[proc.id + '-' + type])
    .filter((r) => r && !r.archived && r.plan === plan)
}
function selected(runs, preference) {
  return runs.find((run) => run.type === preference) || runs.find((run) => !run.done) || runs[0]
}
export function GuideTrials({ proc, children }) {
  const nav = useK()
  const [, refresh] = useState(0)
  const runs = available(nav.trialState, proc)
  const run = selected(runs, nav.memory[keyFor(proc)])
  const progress = useMemo(() => (run ? status(run) : null), [run])
  const switchTo = (type) => {
    nav.memory[keyFor(proc)] = type
    refresh((v) => v + 1)
  }
  const open = (id) => {
    nav.memory[keyFor(proc)] = run.type
    nav.reopen(proc.id, run.type, id)
  }
  return <GuideRun.Provider value={{ runs, run, progress, open, switchTo }}>{children}</GuideRun.Provider>
}

export function TrialLauncher({ proc }) {
  const nav = useK()
  const { run, runs } = useContext(GuideRun)
  const current = runs.find((r) => r.type === 'current')
  const active = nav.isActive(proc.id)
  const start = () => {
    nav.memory[keyFor(proc)] = 'current'
    nav.trial(proc.id)
  }
  return (
    <button className="btn primary v-try" onClick={start}>
      <Play size={14} />
      <span>
        {current && current !== run && current.id + ' '}
        {active ? '이어 하기' : current?.done ? '수행 기록' : '모의 수행'}
      </span>
    </button>
  )
}

export function ListProgress({ proc }) {
  const nav = useK()
  const { run: live } = useContext(GuideRun)
  const run =
    live?.plan.proc.id === proc.id
      ? live
      : selected(available(nav.trialState, proc), nav.memory[keyFor(proc)])
  const progress = useMemo(() => (run ? status(run) : null), [run])
  if (!run || run.done) return null
  const warn = progress.review.length
  return (
    <small className={'ct-list' + (warn ? ' review' : '')}>
      <FlaskConical size={13} />
      모의 {run.id} ·{' '}
      {warn ? '재검토 ' + warn + '건' : progress.completed + ' / ' + progress.all.length + ' 확정'}
    </small>
  )
}

// Open the earliest actionable step when a dependency blocks another row.
// If all steps are confirmed, return to the last step to finish the trial.
function resumeStep(run, progress) {
  const actionable = (s) => !s.hold.length
  return (
    progress.review.find(actionable) ||
    progress.all.find((s) => actionable(s) && ['failure', 'pending'].includes(s.status)) ||
    progress.next ||
    progress.states.get(run.current)
  )
}

export function RunProgress() {
  const { run, progress, open, runs, switchTo } = useContext(GuideRun)
  if (!progress) return null
  const step = resumeStep(run, progress)
  const warn = step.status === 'review' || step.status === 'failure'
  const next = run.done
    ? '모의 수행 완료'
    : progress.canComplete
      ? '전체 확정 · 종료 대기'
      : jobTitle(step.place)
  const action = run.done
    ? '기록'
    : progress.canComplete
      ? '마치기'
      : warn || step.status === 'pending'
        ? statusName[step.status]
        : '다음'
  return (
    <div className="ct-run" aria-label="게시본 모의 수행 진행" role="group">
      <div className="ct-stats">
        <FlaskConical size={14} />
        {runs.length > 1 ? (
          <label className="ct-choose">
            <select aria-label="모의 수행 회차" value={run.type} onChange={(e) => switchTo(e.target.value)}>
              {runs.map((r) => (
                <option key={r.id} value={r.type}>
                  모의 {r.id}
                </option>
              ))}
            </select>
            <ChevronDown size={12} />
          </label>
        ) : (
          <b>모의 {run.id}</b>
        )}
        <div className="ct-meter" aria-hidden="true">
          <i style={{ width: (progress.completed / progress.all.length) * 100 + '%' }} />
        </div>
        <span>
          {progress.completed} / {progress.all.length} 확정
        </span>
      </div>
      <button
        onClick={() => open(step.place.job.id)}
        className={warn ? 'ct-next review' : 'ct-next'}
        title={run.id + ' · ' + next}
      >
        <b>{action}</b>
        <span>{next}</span>
        <ChevronRight size={14} />
      </button>
    </div>
  )
}
const mark = { confirmed: CircleCheck, pending: CirclePause, review: RefreshCw, failure: CircleAlert }
export function StepMark({ place }) {
  const state = useContext(GuideRun).progress?.states.get(place.job.id)
  const Marker = mark[state?.status]
  if (!Marker) return null
  const label = state.status === 'confirmed' ? '확정' : statusName[state.status]
  return (
    <span className={'ct-mark ' + state.status} title={label}>
      <Marker size={14} />
      <span className="bSr">{label}</span>
    </span>
  )
}
export function StageProgress({ stage }) {
  const { progress } = useContext(GuideRun)
  if (!progress) return <small>작업 {stage.places.length}개</small>
  const states = stage.places.map((p) => progress.states.get(p.job.id))
  const review = states.filter((s) => s.status === 'review')
  const completed = states.filter((s) => s.status === 'confirmed')
  return review.length ? (
    <small className="ct-alert">재검토 {review.length}건</small>
  ) : (
    <small>
      {completed.length} / {stage.places.length} 확정
    </small>
  )
}

function reviewReason(run, progress, step) {
  if (step.hold.length) {
    const first = step.hold[0].from
    return '선행 ' + jobTitle(first) + ' 확정 필요'
  }
  const moved = step.moved[0]
  if (!moved) return '선행 작업 변경'
  const changed = inputsFor(run, step.place, progress).find(
    (i) =>
      i.from &&
      i.source &&
      step.moved.some((m) => i.from.id === m.from.id) &&
      !Object.is(step.row.inputs[i.key], i.value),
  )
  if (changed) {
    return (
      changed.from.job.no +
      ' ' +
      changed.field.name +
      ' · ' +
      step.row.inputs[changed.key] +
      ' → ' +
      changed.value
    )
  }
  const reason =
    moved.reason === 'manual' ? '판정 근거' : moved.reason === 'condition' ? '선행 조건' : '입력 출처'
  return (
    reason +
    ' 변경 · ' +
    moved.from.job.no +
    ' 작업 ' +
    step.row.predecessors[moved.from.job.id] +
    '차 → ' +
    progress.lastOK.get(moved.from.job.id)?.attempt +
    '차'
  )
}

function stepSummary(run, progress, step) {
  const { row, status: phase, retained } = step
  if (phase === 'review' || phase === 'blocked') return reviewReason(run, progress, step)
  if (phase === 'confirmed' && retained.length) {
    return (retained[0].reason === 'model' ? '같은 설비 모델' : '같은 선택값') + ' · 확정 유지'
  }
  if (phase === 'failure') return row.error
  if (!row) return statusName[phase]
  return row.attempt + '차 ' + (phase === 'confirmed' ? '확정' : statusName[phase])
}

function TrialStep({ step, progress, run, open }) {
  const { status: phase, place } = step
  const Marker = mark[phase] || FlaskConical
  const summary = stepSummary(run, progress, step)
  return (
    <button
      className={'ct-step ' + phase}
      onClick={() => open(place.job.id)}
      title={jobTitle(place) + ' · ' + summary}
    >
      <Marker size={14} />
      <b>
        모의 {run.id}
        {phase === 'review' && ' · 재검토'}
      </b>
      <span>{summary}</span>
      <ChevronRight size={14} />
    </button>
  )
}

export function StepEvidence({ place, reading = false }) {
  const nav = useK()
  const session = useContext(GuideRun)
  const step = session.progress?.states.get(place.job.id)
  const calls = reading ? [] : traceCalls(place)
  const visible =
    step && (!reading || step.row || step === session.progress.next || place.job.id === session.run.current)
  if (!visible && !calls.length) return null
  return (
    <div className="ct-evidence">
      {visible && <TrialStep step={step} {...session} />}
      {calls.length > 0 && (
        <div className="ct-calls">
          <History size={14} /> 실행 예시
          {calls.map(({ run, call }) => (
            <button
              key={run.id + call.key}
              onClick={() => nav.history(run.id, call.id, call.attempt)}
              title={place.job.name + ' · ' + call.time}
            >
              {run.id} · {call.attempt}차
              <ChevronRight size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
