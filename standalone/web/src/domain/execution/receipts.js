import { unverified, outcomeOf } from '../outcomes.js'
import { verdictName } from '../graph/impact.js'
import { insideScope } from './scope.js'

// Keep this index local to a single authorized response. A refresh may
// revoke access to an attempt that was visible in an older response.
function visibleAttempts(run) {
  const index = new Map()
  for (const a of run.attempts) if (!a.evidence_access && !index.has(a.id)) index.set(a.id, a)
  return index
}

function presentDecisions(run, attempts) {
  for (const [key, job] of Object.entries(run.jobs)) {
    if (!job.timeline?.length) continue
    const node = run.definition.nodes[key]
    const grouped = new Map()
    for (const d of job.timeline) {
      d.label = d.verdict === 'unchecked' ? unverified(run.definition.name) : verdictName(node, d.verdict)
      const attempt = attempts.get(d.attempt)
      if (!attempt) continue
      if (!grouped.has(attempt)) grouped.set(attempt, [])
      grouped.get(attempt).push(d)
    }
    for (const [attempt, verdicts] of grouped) attempt.verdicts = verdicts
  }
}

function receiptCaption(receipt, node, decision, name) {
  if (receipt.incomplete) return unverified(name)
  if (receipt.via === 'api') return 'API 조회 완료'
  if (receipt.via === 'fail') return '호출 실패'
  if (receipt.via === 'empty') return '결과 없음'
  if (node.route?.judge) return decision?.label
  if (receipt.via === 'match') return '조건 ' + receipt.rule + ' 일치'
  if (receipt.via === 'otherwise') return '그 외 결과'
  if (receipt.via === 'end') return '여기서 종료'
  return node.api_connections?.length ? '성공' : '확인 완료'
}

export function presentRun(r) {
  if (!r?.jobs) return r
  const byId = visibleAttempts(r)
  presentDecisions(r, byId)
  if (!r.path) return r
  for (const receipt of r.path.receipts) {
    const n = r.definition.nodes[receipt.job_id]
    const d = byId.get(receipt.attempt_id)?.verdicts?.at(-1)
    const recovery = byId.get(receipt.resolved_by)
    const proof = recovery?.verdicts?.at(-1)
    if (receipt.via === 'private') {
      receipt.caption = '근거 조회 권한 필요'
      // Older responses included a reason even for restricted lookups.
      if (receipt.problem && !receipt.resolved_by) receipt.unresolved = true
      delete receipt.problem
    } else {
      receipt.caption = receiptCaption(receipt, n, d, r.definition.name)
      if (receipt.incomplete) receipt.reason = d?.note || ''
    }
    if (receipt.resolved_by)
      receipt.resolved = proof
        ? r.definition.nodes[recovery.job_id].name + ' · ' + (proof.note || proof.checks.join(' · '))
        : '담당자 확인'
    if (r.unit84 && receipt.to && !insideScope(r.unit84, receipt.to)) receipt.outside84 = receipt.to
  }
  r.outcome = outcomeOf(r)
  return r
}

function sourceLabel(src, field) {
  if (field?.trial_source) return '단독 입력'
  if (src?.shared) return '처음 입력'
  if (src?.result) return '조회 결과'
  if (src?.input) return '수행 시 입력'
  return src?.table ? '표에서 가져옴' : '고정값'
}

function recordedInputs(nodes, jobId, call) {
  const job = nodes[jobId]
  const link = job?.api_connections?.find((l) => l.id === call.id)
  return call.requests.slice(0, 4).flatMap((q) =>
    Object.entries(q.values || {}).map(([name, value]) => {
      const src = link?.inputs[name]
      const origin = src?.shared || src?.result
      const field = job?.inputs?.find((f) => f.id === src?.input)
      return {
        name: call.input_labels?.[name] || name,
        value: Array.isArray(value) ? value.join(', ') : String(value ?? ''),
        label: sourceLabel(src, field),
        from: nodes[origin?.job_id]?.name,
        api: call.name,
      }
    }),
  )
}

// Do not put inputs and decisions in the map. A selected record may display
// only the attempts returned by the current user's permission-checked read.
export function presentRecord(record, run) {
  if (!record || !run || record.id !== run.id) return
  record.receipts = run.path?.receipts || []
  record.unit84 = run.unit84
  const attempts = visibleAttempts(run)
  const first = new Map()
  for (const row of record.receipts) if (!first.has(row.job_id)) first.set(row.job_id, row)
  for (const stage of record.stages)
    for (const job of stage.jobs) {
      job.verdicts = run.jobs[job.id]?.timeline || []
      job.chosen = first.get(job.id)
    }
  for (const a of record.attempts) {
    const item = !a.restricted && attempts.get(a.id)
    if (!item) continue
    a.verdicts = item.verdicts
    const calls = item.result?.connections || []
    a.call_count = item.result?.call_count
    if (run.unit84) a.outputs84 = calls.map((c) => ({ ...c, fields: c.field_labels }))
    a.inputs83 = calls.flatMap((c) => recordedInputs(run.definition.nodes, a.job_id, c))
  }
}
