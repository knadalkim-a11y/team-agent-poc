// A closed run and a successful business outcome are separate facts.
export const unverified = (name = '') => (/점검|설비|검사/.test(name) ? '미점검' : '미확인')
export function emptyMode(n) {
  if (n.route?.mode === 'end')
    return n.route.emptyMode === 'valid' ? 'valid' : n.human_confirmation !== false ? 'verify' : 'jump'
  if (n.route?.judge) return n.route.emptyMode || 'verify'
  if (n.route?.emptyMode === 'valid') return 'valid'
  return !n.route && n.human_confirmation !== false ? 'verify' : 'jump'
}
function dependencyOutcome(r) {
  if (r.status === 'completed') return 'completed'
  // The server's remaining count also accounts for explicitly confirmed
  // partial results. These runs never produce a routing receipt.
  const jobs = Object.values(r.jobs || {}).filter((j) => j.status !== 'excluded')
  const total = r.progress?.total ?? jobs.length
  const finished =
    r.progress?.remaining != null
      ? r.progress.remaining === 0
      : jobs.length === total && jobs.every((j) => j.status === 'completed')
  return total > 0 && finished ? 'completed' : 'open'
}
export function needsFollowUp(receipt) {
  return !!(receipt.problem || receipt.unresolved) && !receipt.resolved && !receipt.resolved_by
}
export function outcomeOf(r) {
  const receipts = r.path?.receipts || []
  const last = receipts.at(-1)
  const incompletes = receipts.filter(needsFollowUp)
  const problem = incompletes.at(-1)
  const resolved = receipts.find((t) => t.resolved)
  const state =
    r.status === 'cancelled'
      ? 'cancelled'
      : !r.path
        ? dependencyOutcome(r)
        : last?.incomplete
          ? 'incomplete'
          : r.path?.current
            ? 'open'
            : problem || !receipts.length
              ? 'incomplete'
              : resolved
                ? 'recovered'
                : 'completed'
  return {
    state,
    label:
      r.unit84?.kind === 'api' && state !== 'cancelled'
        ? state === 'incomplete'
          ? '조회 실패'
          : state === 'open'
            ? '조회 중'
            : '조회 완료'
        : state === 'incomplete'
          ? unverified(r.definition.name)
          : state === 'recovered'
            ? '대체 확인 완료'
            : state === 'completed'
              ? '완료'
              : state === 'cancelled'
                ? '취소'
                : '진행 중',
    reason: last?.incomplete ? last.reason : problem?.problem || resolved?.problem || '',
    recovered: resolved?.resolved,
    source: problem?.job_id || resolved?.job_id || last?.job_id,
    pending: !!problem && !last?.incomplete,
  }
}
export function sharedCandidates(p, k, link, field, facts) {
  const current = p.byId.get(k)
  if (!current) return []
  const choices = []
  for (const s of p.steps.slice(0, current.index + 1)) {
    for (const c of s.calls) {
      if (s.key === k && c.l.id === link.id) break
      for (const f of c.op?.inputs || []) {
        const src = c.l.inputs[f.name]
        if (!src?.input || src.shared || f.in === 'file' || f.type !== field.type) continue
        const match = f.name === field.name || (field.label && field.label === f.label)
        if (!match || meaningError(field, f) || !s.node.inputs?.some((x) => x.id === src.input)) continue
        const value = {
          input: src.input,
          shared: { job_id: s.key, connection_id: c.l.id, name: f.name, label: f.label || f.name },
        }
        choices.push({
          value,
          key: src.input,
          title: s.no + ' ' + c.title,
          label: f.label || f.name,
          all: s.key === k || !!facts?.get(k)?.asked.has(src.input),
        })
      }
    }
  }
  return choices
}

// Reject only conflicting, declared catalog meanings. A custom API can have arbitrary keys.
export function meaningError(input, field) {
  if (!input?.concept83 || !field?.concept83 || field.concept83 === input.concept83) return ''
  return (
    '‘' +
    (field.label || field.path) +
    '’ 대신 ' +
    (input.label || input.name) +
    '에 맞는 값을 선택하세요.'
  )
}
