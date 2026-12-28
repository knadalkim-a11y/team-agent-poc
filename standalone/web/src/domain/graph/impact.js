import { linksOf, pin, screened } from '../connections/plan.js'
import { rowsFromExample, repeatPlan } from '../connections/preview.js'
import { rowSelection } from './selection.js'
export { rowSelection } from './selection.js'
import { trialPlan } from './connectionPlan.js'

export const verdictTitle = {
  unchecked: '확인 불가',
  completed: '완료',
  action_required: '조치 필요',
  unknown: '미확인',
  failed: '실패',
}
export const verdictName = (node, status) =>
  node?.route?.judge && status === 'unknown'
    ? '판정 보류'
    : node?.route?.judge && ['completed', 'action_required'].includes(status)
      ? status === 'completed'
        ? node.route.otherCaption?.trim() || '정상'
        : node.route.rules[0].caption?.trim() || '조치 필요'
      : verdictTitle[status] || status

export function selectedFor(run, target, ref, live) {
  const step = run.jobs[ref.job_id]
  const last = run.attempts.find((t) => t.id === step?.current_attempt)
  const rows = target === ref.job_id && live ? live : last?.result?.connections
  const c = rows?.find((c) => !ref.connection_id || c.id === ref.connection_id)
  const rule = run.path?.receipts.find(
    (e) => e.job_id === ref.job_id && (e.to === target || e.outside84 === target) && e.via === 'match',
  )
  const r = run.definition.nodes[ref.job_id]?.route
  const condition = rule && r?.connection_id === c?.id && !r.judge ? r.rules[rule.rule - 1] : null
  return rowSelection(c, condition, rule?.matched_rows)
}
export function planForRun(run, node, ops, only) {
  if (run.path?.current !== node.id || run.jobs[node.id]?.status === 'waiting_confirmation') return []
  const step = run.jobs[node.id]
  const current = run.attempts.find((t) => t.id === step?.current_attempt)
  const offset = step.status === 'api_pending' ? current?.result?.connections?.length || 0 : 0
  return linksOf(node)
    .slice(offset)
    .filter((l) => !only || l.id === only)
    .flatMap((l, idx) => {
      const op = pin(ops, l)
      if (!op) return []
      const refs = Object.values(l.inputs)
        .map((v) => v.result)
        .filter(Boolean)
      if (!refs.length) return []
      const lookup = (ref) => selectedFor(run, node.id, ref, offset ? current?.result?.connections : [])
      const sources = refs.map(lookup)
      if (!sources[0]) return []
      const ref = refs[0]
      const src = sources[0]
      const trial = Object.fromEntries(
        Object.entries(l.inputs).map(([name, v]) => [name, run.inputs[v.input]]),
      )
      let requests = [],
        error = ''
      try {
        requests = trialPlan(op, l, trial, lookup, 100, true)
      } catch (e) {
        error = e.message
      }
      const field = src.field_labels?.[ref.field] || ref.field
      return [
        {
          id: l.id,
          source: src.name,
          title: l.label || op.name,
          field,
          ...src.scope,
          requests: requests.length,
          mode: ref.mode,
          unit: l.per,
          error,
          values: src.items.map((i) => String(i.row[ref.field] ?? '')),
        },
      ]
    })
}

export function sampleScope(c, rule, link) {
  if (!c?.op?.example || (rule?.rhs && rule.rhs.kind !== 'row')) return null
  try {
    const rows = rowsFromExample(c.op)
    const all = {
      received: rows.length,
      items: rows.map((row, i) => ({ id: String(i), row })).filter((t) => screened(c.l, t.row)),
    }
    const s = rowSelection(all, rule)
    const args = Object.values(link?.inputs || {}).filter((x) => x.result?.connection_id === c.l.id)
    const repeats = link && repeatPlan(link, () => s)
    let calls = null
    if (args.length) {
      if (args.some((x) => x.result.mode === 'each'))
        calls = link?.per === 'unique' ? repeats?.unique : repeats?.total
      else if (args.some((x) => x.result.mode === 'batch') || s.count === 1) calls = s.count ? 1 : 0
    }
    const meets =
      !rule || (s.scope.matching > 0 && (rule.match !== 'all' || s.scope.matching === s.scope.selected))
    return { ...s.scope, calls: meets ? calls : 0, meets }
  } catch {
    return null
  }
}

export function routedUsage(job, path) {
  const uses = job.targets.filter((e) => e.origin.path === path)
  const match =
    job.outcomes?.filter((o) => o.field === path && o.connection_id === job.api?.connection_id) || []
  const filter = job.api?.filters?.find((f) => f.field === path)
  return { uses, match, filter }
}
export function countHint(result) {
  if (!result) return ''
  const { total, selected, matching, sent, only, requests, calls, mode, unit, meets } = result
  if (meets === false) return '예시에서 이 경로는 선택되지 않습니다.'
  const plan = Number.isInteger(requests) ? requests : calls
  return [
    '조회 ' + total + '건',
    selected !== total && '선별 ' + selected + '건',
    matching != null && '조건 일치 ' + matching + '건',
    (only ? '일치 항목만 ' : sent === total ? '전체 ' : '선별한 ') + sent + '건 전달',
    Number.isInteger(plan) &&
      (mode === 'batch' ? '한 번에 ' : unit === 'unique' && sent > plan ? '중복 제외 ' : '') +
        plan +
        '회 조회',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function buildTransfer(p, job, edge) {
  if (!edge.to || !edge.rule?.field || edge.judge) return []
  const con = job.calls.find((x) => x.l.id === job.node.route?.connection_id)
  if (!con) return []
  const next = p.byId.get(edge.to)
  return (
    next?.calls.flatMap((call) => {
      const inputs = Object.values(call.l.inputs || {})
      const uses = inputs.filter(
        (x) => x.result?.job_id === job.key && x.result?.connection_id === con.l.id,
      )
      if (!uses.length) return []
      const hint = sampleScope(con, edge.rule, call.l)
      return [
        {
          id: call.l.id,
          source: con.l.id,
          fields: uses.map((x) => x.result.field),
          title: call.title,
          hint,
          scope: edge.rule.onlyMatches ? '조건 일치만' : '전체 결과',
        },
      ]
    }) || []
  )
}
export const pathBadge = (o) =>
  o.caption ||
  {
    otherwise: '그 외 결과',
    next: '완료',
    match: '조건 충족',
    fail: '호출 실패',
    empty: '결과 없음',
    end: '종료',
  }[o.via] ||
  '다음 작업'
export function neighborsOf(job, proc) {
  return (job.outcomes || []).map((o) => ({ ...o, label: pathBadge(o), target: proc.byId.get(o.to) }))
}
