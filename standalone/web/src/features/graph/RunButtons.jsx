import { Check, CircleAlert, LoaderCircle, Play } from 'lucide-react'
import { GraphCalls } from '../../shared/dataflow/Calls.jsx'
import { stageForJob } from '../../domain/execution/scope.js'

const PlayTag = ({ children }) => (
  <>
    <Play aria-hidden="true" size={12} strokeWidth={2.15} />
    {children}
  </>
)
export function RunStageButton({ unit, k }) {
  const j = unit.p.byId.get(k)
  const s = stageForJob(unit.p, k)
  const focused = unit.target?.kind === 'stage' && stageForJob(unit.p, unit.target.key) === s
  return (
    <button
      type="button"
      className="launch84 stageRun84"
      data-stage84={s.key}
      aria-label={j.stage + '단계 실행 · ' + s.name}
      aria-pressed={focused}
      onClick={(e) => unit.open({ kind: 'stage', key: s.steps[0].key }, e)}
      disabled={unit.busy}
    >
      <PlayTag>{j.stage}단계 실행</PlayTag>
    </button>
  )
}
export function RunJobButton({ unit, k }) {
  const j = unit.p.byId.get(k)
  return (
    <button
      type="button"
      className="launch84 jobRun84"
      title={j.no + ' ' + j.title + ' · 이 작업만 시험하거나 수행'}
      aria-label={j.no + ' ' + j.title + ' · 작업 실행'}
      aria-pressed={unit.target?.kind === 'job' && unit.target.key === k}
      disabled={unit.busy}
      onClick={(e) => unit.open({ kind: 'job', key: k }, e)}
    >
      <Play aria-hidden="true" size={14} strokeWidth={2.2} />
    </button>
  )
}
export function RunApiButton(props) {
  return <GraphCalls {...props} />
}

export function RunMark({ unit, k }) {
  const mark = unit.marks.get(k)
  return mark ? (
    <span className={'mark84 ' + (mark.warn ? 'attention84' : '')} data-state93={mark.state}>
      {mark.running ? (
        <LoaderCircle className="spin84" size={13} />
      ) : mark.warn ? (
        <CircleAlert size={13} />
      ) : (
        <Check size={12} />
      )}
      {mark.label}
    </span>
  ) : null
}
