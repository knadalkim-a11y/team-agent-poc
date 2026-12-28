import { evaluateRule } from './operands105.js'
export function rowSelection(result, rule, receipt) {
  if (!result) return null
  const { items = [] } = result
  const positions =
    rule?.field && rule.field !== '@verdict'
      ? (receipt?.indices ??
        evaluateRule(
          items.map((i) => i.row),
          rule,
        ).indices)
      : null
  const selected = positions && new Set(positions)
  const matching = selected ? items.filter((_, i) => selected.has(i)) : null
  const eachOnly = !!(matching && rule?.onlyMatches)
  const keep = eachOnly ? matching : items
  return {
    ...result,
    items: keep,
    count: keep.length,
    scope: {
      total: result.received ?? items.length,
      selected: items.length,
      matching: matching?.length,
      sent: keep.length,
      only: eachOnly,
      criteria: rule?.caption || '',
      kind: rule?.match,
    },
  }
}

// A branch's selection affects only inputs on its direct destination.
// The original response and uses outside the edge stay intact.
export function forLink(record, source, target, ref, env) {
  const route = source?.route
  if (
    !record ||
    !target ||
    ref.job_id === target ||
    route?.mode !== 'branch' ||
    route.judge ||
    route.connection_id !== ref.connection_id
  )
    return record
  let eligible, receipt
  for (const rule of route.rules) {
    if (!record.items.length) break
    const hit = evaluateRule(
      record.items.map((i) => i.row),
      rule,
      env,
    )
    if (hit.problem) return null
    if (hit.matches) {
      eligible = rule
      receipt = hit
      break
    }
  }
  if (!eligible || eligible.to !== target || !eligible.field) return record
  return {
    ...rowSelection(record, eligible, receipt),
    stamp: JSON.stringify([record.stamp, eligible, receipt.indices]),
  }
}
