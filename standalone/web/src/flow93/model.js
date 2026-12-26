// Only snapshots from the current attempt may be opened during processing.
// Decorations and their lifetimes never determine the run's state.
export function completed93(calls) {
  return calls.filter((c) => c.open && c.actual && c.actual.status !== 'skipped')
}
export function readable93(calls, view) {
  if (view?.link) return [view.link.origin, view.link.dest].every((id) => calls.some((c) => c.id === id))
  if (view?.id) return calls.some((c) => c.id === view.id)
  if (view?.job) return calls.some((c) => c.jobKey === view.job)
  return calls.length > 0
}
export function marks93(display, progress) {
  const marks = new Map()
  const r = display?.run
  if (!r?.path || r.status === 'cancelled') return marks
  for (const row of r.path.receipts) {
    if (!display.unit.keys.includes(row.job_id) || row.via === 'api') continue
    if (row.attempt_id && r.jobs[row.job_id]?.current_attempt !== row.attempt_id) continue
    const problem = !row.resolved && row.problem
    const state = row.incomplete
      ? 'uncertain'
      : row.via === 'fail'
        ? 'failed'
        : row.via === 'empty' || problem
          ? 'empty'
          : 'done'
    marks.set(row.job_id, {
      receipt: row,
      state,
      label: row.incomplete
        ? '미확인'
        : problem || (display.example90 ? '예시' : display.trial ? '시험 완료' : '수행 완료'),
      warn: state !== 'done',
    })
  }
  if (progress) {
    marks.set(progress.call.key, { state: 'running', label: '처리 중', running: true })
  } else if ((display.waiting || display.inputKey || display.files?.length) && r.path.current) {
    marks.set(r.path.current, {
      state: 'waiting',
      label: display.waiting ? '확인 대기' : display.ready ? '수행 대기' : '입력 대기',
      warn: true,
    })
  }
  return marks
}
export function now93(unit) {
  const d = unit.display
  if (!d || d.example90 || !unit.target) return null
  const current = unit.motion?.call.key || d.run.path.current
  const job = current && unit.p.byId.get(current)
  const status = unit.motion
    ? '처리 중'
    : d.run.status === 'cancelled'
      ? '취소'
      : d.waiting
        ? '확인 대기'
        : d.inputKey
          ? '입력 대기'
          : d.run.status === 'open'
            ? '이어서 수행'
            : d.run.outcome?.state === 'incomplete'
              ? '미확인'
              : d.trial
                ? '시험 완료'
                : '수행 완료'
  return { job, status }
}
