import { compare } from './workbench/paths.js'
export function rowSelection(result, rule) {
  if (!result) return null
  const { items = [] } = result
  const matching =
    rule?.field && rule.field !== '@verdict'
      ? items.filter((i) => compare(i.row[rule.field], rule))
      : null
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
export function forLink(record, source, target, ref) {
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
  const eligible = route.rules.find((rule) => {
    const rows = record.items
    const values = rule.field ? rows.map((i) => i.row[rule.field]) : [rows.length]
    return (
      !!rows.length && values[rule.match === 'all' ? 'every' : 'some']((value) => compare(value, rule))
    )
  })
  if (!eligible || eligible.to !== target || !eligible.field) return record
  return { ...rowSelection(record, eligible), stamp: JSON.stringify([record.stamp, eligible]) }
}
