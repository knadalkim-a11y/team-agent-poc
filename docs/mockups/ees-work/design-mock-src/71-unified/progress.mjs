import { compute } from './engine.mjs'
import { uid } from './schema.mjs'
import { opRef } from './work.mjs'

// Keep the original, pinned configuration for reproducible runs. No future step is
// considered executed if the operator puts a procedure on hold.
export function simulate(doc, catalog, bindings = {}, fail = '') {
  return compute(doc, catalog, new Set(fail ? [fail] : []), bindings)
}
export function stopAt(step) {
  if (!step || step.skipped) return ''
  if (step.problem) return 'problem'
  if (step.requests.some((r) => r.failed)) return 'failure'
  if (step.job.kind === 'manual') return 'manual'
  if (step.job.kind === 'linked' && step.job.human_confirmation !== false) return 'check'
  if (step.issues) return 'issue'
  if (step.job.settings?.check) return 'check'
  return ''
}
export function snapshot({
  doc,
  catalog,
  bindings,
  fail,
  plan,
  decisions,
  position,
  retryKey,
  scenario,
  held,
}) {
  const refs = new Set(
    plan.steps.flatMap((s) => [
      s.job.api,
      ...(s.job.workRefs || []),
      ...(s.job.api_connections || []).map((a) => a.operation_id + '@' + a.version),
    ]),
  )
  const recorded = plan.steps.slice(0, position + 1)
  const calls = recorded.reduce((total, s) => total + s.calls, 0)
  const concerns = recorded.some((s) => s.issues > 0)
  const follow = Object.values(decisions).some((d) => d.verdict === 'follow')
  const status = held ? '확인 보류' : follow ? '후속 조치 필요' : concerns ? '확인 사항 있음' : '완료'
  return structuredClone({
    id: uid(),
    guided: true,
    at: Date.now(),
    catalog: catalog.filter((a) => refs.has(opRef(a))),
    doc,
    decisions,
    bindings,
    fail,
    scenario,
    retryKey,
    retries: retryKey ? 1 : 0,
    status,
    held,
    position,
    calls,
  })
}
export function recall(report) {
  return simulate(report.doc, report.catalog, report.bindings, report.fail).steps.slice(
    0,
    report.position + 1,
  )
}
