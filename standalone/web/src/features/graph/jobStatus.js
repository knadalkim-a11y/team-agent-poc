import { graphChecks } from '../../domain/graph/actions.js'

// A scope or skipped route takes precedence over a previous answer for the same job.
export function jobState(trial, id) {
  if (!trial) return '대기'
  if (trial.scope && !trial.scope.has(id)) return '범위 밖'
  if (trial.status === 'ready') return '입력 확인'
  if (trial.skipped?.has(id)) return '건너뜀'
  if (trial.other?.has(id)) return '다른 경로'
  const result = trial.jobs?.[id]
  if (result?.label) return result.label
  if (result) return result.failed ? '조회 실패' : '완료'
  if (trial.active !== id) return trial.status === 'done' ? '건너뜀' : '대기'
  if (trial.status === 'human') return '확인 대기'
  return trial.status === 'stopped' ? '일시정지' : '실행 중'
}

export function settled(result) {
  return result && !result.untested && !result.failed && !result.pending
}

export function jobNote(job, open) {
  if (job.apis.length) {
    const count = open ? '' : 'API ' + job.apis.length + '개'
    if (!job.confirm) return count
    return count ? count + ' · 담당자 확인' : '담당자 확인'
  }
  const checks = graphChecks(job.step.node).length
  if (checks) return '확인 ' + checks + '개'
  return job.route.judge ? '담당자 판정' : '직접 수행'
}

export function apiStatus(id, result, trial, state) {
  if (result) return result.label || (result.failed ? '실패' : result.rows.length + '건')
  if (trial.onlyApi && trial.onlyApi !== id) return '범위 밖'
  return ['다른 경로', '건너뜀', '범위 밖'].includes(state) ? state : '대기'
}
