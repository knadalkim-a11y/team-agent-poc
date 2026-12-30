import {
  apiRef,
  checkRefs,
  describes,
  packSources,
  reviewSources,
  sameApi,
  valueRef,
} from '../../domain/reviewRefs.js'
import { deliveryCoverage, stepsOut } from '../../domain/graph/routing.js'
import {
  incomingSources,
  reviewInfo,
  chosenFields,
  setColumns,
  columnId,
  usableFields,
} from '../review103/result.js'

// Only definitions are exchanged here. Observed values never become constants in the draft.
export function editorLinks(p, model, job, link) {
  const source = { job_id: job, connection_id: link.id }
  const call = p.byId.get(job)?.calls?.find((c) => c.l.id === link.id)
  const outputs = new Map()
  function add(key, info) {
    if (!outputs.has(key)) outputs.set(key, [])
    outputs.get(key).push(info)
  }
  for (const c of model.calls.values()) {
    if (!c.op || c.op.restricted || c.l.restricted || c.op.can_use === false) continue
    for (const [key, input] of Object.entries(c.l.inputs || {})) {
      if (!sameApi(input.result, source)) continue
      const label = c.op.inputs.find((f) => f.name === key)?.label || key
      add(input.result.field, {
        kind: 'api',
        input: key,
        step: c.step,
        api: c.l.id,
        label: label + ' 입력',
        title: c.l.label || c.op.name,
      })
    }
  }
  const route = p.byId.get(job)?.node.route
  if (route?.connection_id === link.id)
    for (const rule of route.rules || []) {
      const step = p.byId.get(rule.to)
      if (step) add(rule.field, { kind: 'branch', step, title: step.title, label: '분기 조건' })
    }
  const people = []
  if (call && !p.byId.get(job).node.local_result) {
    const direct = new Set(stepsOut(p, job).map((edge) => edge.to))
    for (const step of p.steps) {
      const n = step.node
      if (
        step.index <= p.byId.get(job).index ||
        n.human_confirmation === false ||
        n.api_binding ||
        n.result_block === 'change_request' ||
        (!step.calls.length && (n.mode || 'human') !== 'human')
      )
        continue
      const refs = reviewSources(n)
      // Preserve the automatic handoff from the immediately preceding job if
      // making one of its fields explicit would otherwise replace that handoff.
      if (!refs.length && direct.has(step.key) && !n.review_hidden) {
        const auto = reviewInfo(p, step.key, job)
        // Replacing an implicit join would also remove the other routes’ handoffs.
        if (
          incomingSources(p, step.key).some(
            (owner) => owner.key !== job && reviewInfo(p, step.key, owner.key),
          )
        )
          continue
        if (auto) refs.push({ job_id: job, connection_id: auto.call.l.id, whenMissing: 'skip' })
      }
      const current = refs.find((r) => sameApi(r, source))
      if (current)
        for (const f of chosenFields(call, current)) {
          add(columnId(f), { kind: 'human', step, label: f.label, title: step.title })
        }
      if (!direct.has(step.key) && !current) continue
      const coverage = deliveryCoverage(p, job, step.key)
      if (!coverage.possible) continue
      people.push({ step, refs, current, source, call, partial: coverage.partial })
    }
  }
  return { outputs, recipient: people.length === 1 ? people[0] : null }
}

export function reviewChoice(recipient, field) {
  if (!recipient || !field) return
  const { step, refs, current, source, call, partial } = recipient
  if (!usableFields(call).some((f) => columnId(f) === field.path)) return
  const checked = !!current && describes(current, field.path)
  const basis = (step.node.confirmation_items || [])
    .flatMap(checkRefs)
    .some((ref) => valueRef(ref) === valueRef({ ...source, field: field.path }))
  const keys = chosenFields(call, current).map(columnId)
  const last = checked && keys.length === 1 && refs.length === 1
  if ((checked && (basis || (last && step.node.review_draft))) || (!current && refs.length >= 100)) return
  return {
    checked,
    to: step.key,
    title: step.title,
    needsFallback: partial && !current?.whenMissing && !checked,
    source: { ...source, field: field.path, label: field.label || field.path },
    update(whenMissing) {
      const next = checked
        ? keys.filter((key) => key !== field.path)
        : current
          ? [...keys, field.path]
          : [field.path]
      const remaining = refs.filter((r) => apiRef(r) !== apiRef(source))
      if (!next.length) return packSources(remaining)
      const combined = setColumns(
        current || { ...source, whenMissing: whenMissing || 'skip' },
        call,
        next,
      )
      if (whenMissing) combined.whenMissing = whenMissing
      return packSources(current ? refs.map((r) => (r === current ? combined : r)) : [...refs, combined])
    },
  }
}
