import { linksOf, pin } from '../connections/plan.js'

// Resolve names only from this run's current evidence. The server resolves the
// original files independently, using the revision sent with execute_job.
function selectedFiles(run, ref) {
  const job = run.jobs[ref.job_id]
  const attempt = run.attempts.find(
    (a) => a.job_id === ref.job_id && a.id === job?.current_attempt && !a.evidence_access,
  )
  const link = attempt?.result?.connections?.find((c) => c.id === ref.connection_id)
  const files = link?.files?.[ref.field]
  if (job?.result_stale || attempt?.status !== 'succeeded' || !files?.length)
    throw Error('앞 작업의 응답 파일을 찾지 못했습니다. 해당 작업의 실행 결과를 확인하세요.')
  const choice = ref.selection
  if (!choice) return files
  const selected = files.filter((file, i) =>
    choice.by === 'name'
      ? file.named && file.name === choice.name
      : choice.by === 'position' && i === choice.index,
  )
  if (selected.length !== 1)
    throw Error('파일 이름이 중복되거나 선택한 파일이 없습니다. 이름 또는 순서를 확인하세요.')
  return selected
}

export function forwardedFiles(run, node, operations, connectionId) {
  const job = run.jobs[node.id]
  let links = linksOf(node)
  if (job.status === 'api_pending') {
    const next = run.attempts.find((a) => a.id === job.current_attempt)?.result?.next_connection_id
    const start = links.findIndex((link) => link.id === next)
    if (start < 0) throw Error('이어서 실행할 API를 확인하세요.')
    links = links.slice(start)
  }
  if (connectionId) links = links.filter((link) => link.id === connectionId)
  const transfers = []
  for (const link of links) {
    for (const source of Object.values(link.inputs)) {
      if (!source.files) continue
      const op = pin(operations, link)
      if (!op?.name) throw Error('파일을 받을 API의 버전과 사용 권한을 확인하세요.')
      const files = source.files.flatMap((ref) => selectedFiles(run, ref))
      if (files.some((f) => !f.received || !f.name || !f.id || f.run_id !== run.id))
        throw Error('현재 회차에서 받은 파일인지 확인하세요.')
      if (!files.length || files.length > 3 || new Set(files.map((f) => f.id)).size !== files.length)
        throw Error('중복 없이 파일을 1~3개 선택하세요.')
      const target = [op.service, op.name, op.url].filter(Boolean).join(' · ')
      transfers.push(files.map((file) => file.name).join(', ') + ' → ' + target)
    }
  }
  return transfers
}

export async function approveFiles(ask, transfers, trial) {
  return (
    (await ask?.(
      '원본 파일을 API로 보낼까요?',
      transfers.join(' / ') + (trial ? ' · 연결된 API에 원본이 전송됩니다.' : ''),
      '원본 파일 전송',
    )) === true
  )
}

export const cancelledSend = '파일 전송을 취소했습니다. 이 작업은 실행하지 않았습니다.'
