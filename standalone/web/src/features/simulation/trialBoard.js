import { makeKey } from '../connections/plan.js'
import { unverified } from '../execution/outcomes.js'

export function trialStatus(p, trace) {
  if (trace.incomplete) return unverified(p.title) + ' 종료'
  if (trace.waiting) return '확인 대기'
  if (trace.recovered) return '대체 확인 완료'
  return trace.steps.some((t) => t.state === 'fail') ? '호출 실패 포함' : '시험 완료'
}

function trialLabel(step, pending, onlyApi) {
  if (step.edge?.text === '확인 불가') return '미점검'
  if (pending) return '확인 대기'
  if (step.state === 'fail') return '호출 실패'
  if (onlyApi) return 'API 시험'
  return step.state === 'empty' ? '결과 없음' : '완료'
}

// Do not mark later steps skipped while a person can still change the route.
// An isolated API result also does not complete the entire job.
export function trialBoard(p, scope, trace, report, step, label) {
  const jobs = Object.create(null)
  const answers = Object.create(null)
  const skipped = new Set()
  const onlyApi = scope.kind === 'api' ? makeKey(scope.id, scope.connectionId) : null
  if (report) {
    for (const t of trace.steps) {
      const pending = t.wait && !t.checked
      jobs[t.key] = {
        failed: t.state === 'fail',
        pending: pending || !!onlyApi,
        label: trialLabel(t, pending, onlyApi),
        key: pending ? '' : t.edge.id,
        to: pending ? '' : t.edge.to,
      }
      for (const c of t.calls) answers[makeKey(t.key, c.evidence.id)] = c
    }
    const before = trace.waiting ? p.byId.get(trace.waiting).index : Infinity
    for (const s of scope.list) {
      if (!jobs[s.key] && s.index < before) skipped.add(s.key)
    }
  }
  return {
    jobs,
    answers,
    onlyApi,
    rehearsal95: report
      ? { result: { trace, spec: { id: 'trial-' + (onlyApi || scope.id) } }, revision: 0 }
      : null,
    active: report ? step?.key : scope.entry,
    scope: scope.keys,
    skipped,
    status: !report ? 'ready' : trace.waiting ? 'human' : 'done',
    summary: (report ? trialStatus(p, trace) : '시험 준비') + ' · ' + label,
  }
}
