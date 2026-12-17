// Same values alone do not identify a receipt. For the synthetic catalogue
// one rule permits reusing a model-specific reference on a different unit.
const criteriaPolicy = {
  procedure: 'shift',
  revision: 3,
  source: 'eq',
  target: 'base',
  fromApi: 'equipment',
  api: 'criteria',
  apiVersion: 1,
  field: 'model',
}

function modelOnly(run, edge, inputs) {
  const rule = criteriaPolicy
  const { from, to } = edge
  const [input] = inputs
  return (
    ['current', 'practice'].includes(run.type) &&
    run.plan.proc.id === rule.procedure &&
    run.plan.proc.version === rule.revision &&
    from.job.id === rule.source &&
    to.job.id === rule.target &&
    from.job.api === rule.fromApi &&
    from.apiVersion === rule.apiVersion &&
    to.job.api === rule.api &&
    to.apiVersion === rule.apiVersion &&
    to.requirements.length === 1 &&
    to.inputs.length === 1 &&
    inputs.length === 1 &&
    input.key === rule.field &&
    input.ref.key === rule.field &&
    input.check.status === 'verified'
  )
}

export function changeOf(run, edge, row, before, now) {
  const { from, to } = edge
  const delta = (reason, retained = false) => ({ ...edge, before, now, reason, retained })
  if (!to.job.api || !from.job.api) return delta('manual')
  if (!edge.evidence.length || edge.evidence.some((e) => e.source !== 'binding'))
    return delta('condition')
  const inputs = to.inputs.filter((i) => i.from === from)
  if (!before?.confirmed || !now?.confirmed || !inputs.length) return delta('source')
  for (const i of inputs) {
    const source = row.sources?.[i.key]
    if (
      !source ||
      source.job !== from.job.id ||
      source.attempt !== before.attempt ||
      source.output !== i.ref.key ||
      source.selected !== (before.selected ?? null) ||
      source.hash !== before.hash ||
      !Object.hasOwn(row.inputs, i.key) ||
      !Object.is(row.inputs[i.key], before.outputs[i.ref.key])
    )
      return delta('source')
    if (!Object.is(row.inputs[i.key], now.outputs[i.ref.key])) return delta('value')
  }
  // Only a correction of an existing list may be equivalent. Fetching a new
  // list or re-running a source with the same data always needs review.
  const sameList =
    before.options &&
    now.options === before.options &&
    before.listAttempt != null &&
    now.listAttempt === before.listAttempt &&
    now.correctedFrom != null &&
    before.selected != null &&
    now.selected != null &&
    before.outputs === before.options[before.selected] &&
    now.outputs === now.options[now.selected]
  if (!sameList) return delta('source')
  if (before.selected === now.selected) return delta('sameRow', true)
  if (modelOnly(run, edge, inputs) && before.outputs.model) return delta('model', true)
  return delta('source')
}

// Show only steps with a receipt, including indirect effects. Opening the
// comparison never mutates drafts, acknowledgements or completed results.
export function impactOf(plan, original, proposed, jid) {
  const affected = new Set([jid])
  const items = []
  for (const place of plan.order) {
    const id = place.job.id
    if (!place.requirements.some((q) => affected.has(q.from.job.id))) continue
    affected.add(id)
    const previous = original.states.get(id)
    const projected = proposed.states.get(id)
    if (!projected.row || (!previous.row?.confirmed && !projected.stale)) continue
    const changed = projected.moved.find((m) => m.from.job.id === jid) || projected.moved[0]
    const kept = projected.retained.find((m) => m.from.job.id === jid)
    let reason = 'confirmed'
    if (projected.hold.length) reason = 'waiting'
    else if (changed) reason = changed.reason
    else if (kept) reason = kept.reason
    items.push({ place, previous, projected, reason })
  }
  const review = items.filter((x) => x.projected.stale)
  const kept = items.filter((x) => x.projected.status === 'confirmed')
  const added = review.filter((x) => !x.previous.stale)
  return { items, review, kept, added }
}
