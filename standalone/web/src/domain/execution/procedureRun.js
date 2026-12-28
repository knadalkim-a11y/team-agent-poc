import { planScope, pendingDecisions, scopedInput, validateScope } from './scope.js'

// Always derive the available inputs from the published definition, not from a caller's scope.
export const wholePick = (p) => ({ kind: 'all', key: p.steps[0].key })
export const wholePlan = (p) => planScope(p, wholePick(p))
export function stepPlan(plan, key) {
  const fields = plan.fields.filter((field) => field.jobKey === key)
  const job = plan.list.find((j) => j.key === key)
  const calls = plan.calls.filter((c) => c.key === key)
  const constants = calls.flatMap((c) =>
    job.inputs
      .filter((a) => a.link.id === c.l.id && Object.hasOwn(a.src, 'constant'))
      .map((a) => ({ title: c.title, name: a.label, value: a.src.constant })),
  )
  const values = Object.fromEntries(
    fields.map((f) => [f.id, f.options?.length || f.enum?.length ? '' : f.example]),
  )
  return { ...plan, job, fields, calls, values, constants, transfers: [], list: job ? [job] : [] }
}
export function pendingFields(r) {
  const key = r.path?.current
  const node = r.definition.nodes[key]
  if (!node || r.jobs[key].status === 'waiting_confirmation') return []
  const used =
    r.jobs[key].status === 'api_pending'
      ? r.attempts.find((a) => !a.evidence_access && a.id === r.jobs[key].current_attempt)?.result
          ?.connections || []
      : []
  return (node.inputs || []).filter(
    (f) =>
      (f.scope || 'run') === 'run' &&
      scopedInput(f) &&
      !used.some((c) => c.id === f.source?.api_connection_id),
  )
}
export function restoreWhole(p, r) {
  const plan = wholePlan(p)
  const here = r.path.current
  const step = stepPlan(plan, here)
  // The server has accepted these inputs and recorded the result. A review
  // must survive reload even though local file handles cannot survive it.
  const confirmedInputs = here && r.jobs[here].status === 'waiting_confirmation'
  const valid = here && (confirmedInputs || !validateScope(step, r.inputs))
  const files = valid ? pendingFields(r) : []
  const waiting = !!valid && !files.length && !!pendingDecisions(r)
  return {
    run: r,
    unit: plan.unit,
    trial: !!r.trial,
    whole: true,
    files,
    waiting,
    ready: !!valid && !waiting && !files.length,
    inputKey: !waiting && !files.length && here ? here : '',
    start: here || plan.unit.entry,
  }
}
