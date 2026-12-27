import { requiredChecks, currentDecisions, verifiedChange } from '../graph/actions.js'
import { linksOf } from '../connections/plan.js'
import { emptyMode } from '../outcomes.js'
import { verdictName } from '../graph/impact.js'
import { needsFallback } from '../fields.js'

export const choices = [
  ['completed', '완료'],
  ['action_required', '조치 필요'],
  ['unknown', '미확인'],
  ['failed', '실패'],
]
const fallback = choices.map(([status, label]) => ({ status, label }))

function graphConfirmation(run, node, job, custom) {
  if (!run.path || custom?.length || node.completion?.kind === 'delivery') return false
  if ((node.mode || 'human') !== 'human' && !linksOf(node).length) return false
  if (!['human_confirm', 'checklist'].includes(node.result_block || 'human_confirm')) return false
  return (
    !job?.current_attempt ||
    !job.decisions?.some((d) => d.attempt_id === job.current_attempt) ||
    !!job.timeline?.some((d) => d.attempt === job.current_attempt)
  )
}

function options(node, custom, graphReview) {
  const base = node.route?.judge
    ? [
        { status: 'completed', label: verdictName(node, 'completed') },
        { status: 'action_required', label: verdictName(node, 'action_required') },
        { status: 'unknown', label: '판정 보류' },
      ]
    : custom?.length
      ? custom
      : fallback
  if (!graphReview) return base
  return [
    ...base
      .filter((j) => j.status !== 'failed')
      .map((j) => (j.status === 'unknown' ? { ...j, label: '판정 보류' } : j)),
    { status: 'unchecked', label: '확인 불가' },
  ]
}

function checkedItems(job, last, priorHold, checks, ticks) {
  if (job?.status === 'completed' || last?.verdict === 'unchecked') return last?.check_ids || []
  return checks
    .filter((c) => ticks[c.id] ?? (priorHold && last?.check_ids?.includes(c.id)))
    .map((c) => c.id)
}

function needsProof(run, node, attempt, holds, incomplete, checks) {
  const calls = attempt?.result?.connections
  const source = calls?.find((c) => c.id === node.route?.connection_id) || calls?.at(-1)
  const noEvidence = source?.items?.length === 0 && emptyMode(node) !== 'valid'
  return (
    needsFallback(run, node) ||
    incomplete ||
    node.confirmation_note_required ||
    (!holds && (noEvidence || (run.outcome?.pending && !checks.length)))
  )
}

// Derive the confirmation panel from the current attempt only. Editing the
// form must not mutate the recorded decision or select a pending branch.
export function taskReview(run, node, attempt, selection, ticks) {
  const job = run.jobs[node.id]
  const custom = node.judgments ?? run.definition.judgments
  const graphReview = graphConfirmation(run, node, job, custom)
  const judgments = options(node, custom, graphReview)
  const decision = selection === '' ? null : judgments[Number(selection)]
  const lastDecision = job?.timeline?.findLast((d) => d.attempt === job.current_attempt)
  const holds =
    !!decision &&
    ['unknown', 'failed', ...(node.route?.judge ? [] : ['action_required'])].includes(decision.status)
  const priorHold = lastDecision?.held && job.status === 'waiting_confirmation'
  const incomplete = decision?.status === 'unchecked'
  const checks = requiredChecks(node, attempt, graphReview)
  const checkedSteps = checkedItems(job, lastDecision, priorHold, checks, ticks)
  return {
    graphReview,
    judgments,
    decision,
    lastDecision,
    holds,
    priorHold,
    incomplete,
    checks,
    checkedSteps,
    remainingChecks: checks.length - checkedSteps.length,
    requireProof: needsProof(run, node, attempt, holds, incomplete, checks),
  }
}

// Match the first decision for each item, as in the audit trail. A previous
// attempt, or an obsolete result, must not count as a current confirmation.
function decisionsByItem(job) {
  const approved = new Map()
  for (const verdict of currentDecisions(job)) {
    if (!approved.has(verdict.item_id)) approved.set(verdict.item_id, verdict)
  }
  return approved
}

function mayDecide({ job, attempt, trial, canDo }, info, { human, change, each, review, approved }) {
  if (!canDo || job.status === 'completed' || !job.can_decide || job.failure_handled) return false
  if (!human && !review) return false
  if (change && (trial || !verifiedChange(job, attempt))) return false
  if (!info.graphReview && info.checks.length) return false
  return !!(trial || human || !approved.size || each || info.priorHold)
}

function verdictSelected({ human, list, each, items, approved }, selection, ticks) {
  if (!human && list) return true
  if (!human && each) return items.every((item) => ticks[item.id] || approved.has(item.id))
  return selection !== ''
}

export function decisionState(inputs, info) {
  const { job, node, attempt, selection, ticks } = inputs
  const items = attempt?.result?.items || []
  const state = {
    items,
    approved: decisionsByItem(job),
    human: (node.mode || 'human') === 'human',
    change: node.result_block === 'change_request',
    list: node.result_block === 'list_confirm',
    each: node.result_block === 'item_verdict' && items.length > 0,
    review:
      !!attempt &&
      ['succeeded', 'partial', 'waiting_confirmation'].includes(attempt.status) &&
      !job.result_stale,
  }
  return {
    ...state,
    shouldDecide: mayDecide(inputs, info, state),
    hasVerdict: verdictSelected(state, selection, ticks),
  }
}

export function reviewReminder({ holds, incomplete, remainingChecks, requireProof }, hasVerdict, note) {
  if (!holds && !incomplete && remainingChecks) return '남은 확인 항목 ' + remainingChecks + '개'
  if (!hasVerdict) return '판정을 선택하세요.'
  if (requireProof && !note.trim()) return incomplete ? '사유를 남기세요.' : '메모를 남기세요.'
  return ''
}
