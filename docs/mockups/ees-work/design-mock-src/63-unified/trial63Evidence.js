// In-memory trial evidence. Every link identifies a confirmed attempt in this run.
export function prerequisiteFor(summary, jid) {
  const waiting = new Set()
  function visit(id) {
    if (waiting.has(id)) return
    waiting.add(id)
    for (const { from } of summary.states.get(id).hold) visit(from.job.id)
  }
  for (const { from } of summary.states.get(jid).hold) visit(from.job.id)
  return summary.all.find((step) => waiting.has(step.place.job.id) && !step.hold.length)
}

export const needsReason = (form) =>
  form.decision === '해당' && form.outcome && form.outcome !== '조치 필요'

export function proofFor(run, row) {
  const seen = new Map()
  function visit(task) {
    for (const [job, attempt] of Object.entries(task.predecessors)) {
      const key = job + '/' + attempt
      if (seen.has(key)) continue
      const receipt = run.rows.find((r) => r.jid === job && r.attempt === attempt && r.confirmed)
      if (!receipt) throw Error('선행 작업의 확정 기록을 확인하세요.')
      seen.set(key, { job, attempt, hash: receipt.hash, direct: row.predecessors[job] === attempt })
      visit(receipt)
    }
  }
  visit(row)
  return [...seen.values()]
}

export const handoffLabel = { requested: '접수 대기', received: '접수 완료', stale: '재검토' }

export function trialPurpose(run, purpose) {
  if (
    run.archived ||
    run.done ||
    run.rows.length ||
    !(run.plan.proc.purposes || [run.plan.proc.category]).includes(purpose)
  )
    throw Error('새 회차의 첫 작업을 기록하기 전에 수행 목적을 선택하세요.')
  return { ...run, purpose }
}
