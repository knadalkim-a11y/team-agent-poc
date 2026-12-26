// A case is an input, a fixed set of responses and a business expectation.
// None of these are regenerated from the branch being tested. No run or bridge here.
import { outline } from '../actions.js'
import { project } from '../workbench/paths.js'
import { makeKey } from '../connections/plan.js'

export const project95 = (d, ops) => (d?.nodes ? project(outline(d), ops) : null)
export function stepName(p, key) {
  const s = p?.byId.get(key)
  return !key ? '여기서 종료' : s ? s.no + ' ' + s.title : '삭제된 작업'
}
export const verdictNames = { match: '일치', miss: '불일치', unknown: '미확인' }
export function origin95(p, ref) {
  const s = p?.byId.get(ref?.job_id)
  const c = s?.calls.find((c) => c.l.id === ref?.connection_id)
  if (!ref) return '다른 입력 방식'
  const label = c?.fields.find((f) => f.key === ref.field)?.label
  return !s || !c || !label ? '출처 확인 필요' : s.no + ' ' + c.title + ' · ' + label
}
// Even the very last task may need a person to confirm it. The number of
// pending successors cannot tell us whether that confirmation took place.
export const matchesToWait = (result) => result.verdict === 'match' && !!result.trace.waiting

export function board95(p, result, active, revision) {
  const jobs = Object.create(null),
    answers = Object.create(null)
  for (const t of result.trace.steps) {
    const waiting = t.wait && !t.checked
    jobs[t.key] = {
      failed: t.state === 'fail' || (result.verdict === 'miss' && result.at === t.key),
      pending: waiting || (result.verdict === 'unknown' && result.at === t.key),
      untested: result.verdict === 'unknown' && result.at === t.key,
      label:
        result.at === t.key
          ? result.verdict === 'miss'
            ? '첫 차이'
            : '미확인'
          : waiting
            ? '확인 대기'
            : t.checked && t.edge?.text === '확인 불가'
              ? '미점검'
              : t.checked
                ? '확인 가정'
                : t.state === 'fail'
                  ? '실패 가정'
                  : t.state === 'empty'
                    ? '0건 가정'
                    : '예상 경로',
      key: waiting ? '' : t.edge?.id || '',
      to: waiting ? '' : t.edge?.to || '',
    }
    for (const c of t.calls) answers[makeKey(t.key, c.evidence.id)] = c
  }
  const coverage = result.coverage
  for (const id of coverage.remaining) {
    jobs[id] = { untested: true, label: '미검증', key: '', to: '' }
  }
  const off = new Set(coverage.skipped)
  return {
    status: result.trace.waiting ? 'human' : 'done',
    jobs,
    answers,
    active,
    scope: new Set(coverage.inScope),
    onlyApi:
      result.spec.pick.kind === 'api'
        ? makeKey(result.spec.pick.key, result.spec.pick.connectionId)
        : null,
    other: off,
    summary:
      '가정 · ' +
      result.spec.name +
      '  /  ' +
      (matchesToWait(result) ? '대기까지 일치' : verdictNames[result.verdict]),
    check95: { result, revision },
  }
}
