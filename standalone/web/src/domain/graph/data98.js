import { pathIssues, receivesResult100 } from './editor.js'
import {
  sourcesFor,
  withLinks,
  linksOf,
  validateLink,
  isCompatible,
  labelOf,
  join,
  compatibleFields,
} from '../connections/plan.js'
import { meaningError } from '../outcomes.js'
import { project } from './routing.js'
import { outline } from './actions.js'
import { updateConnections } from './editConnections.js'

export function choices98(p, step, call, input) {
  const sources = sourcesFor(p.steps.slice(0, step.index), step.node, step.calls.indexOf(call), p.ops)
  if (!input || (input.in === 'file' && !call.op?.fileMode99)) return []
  return sources
    .flatMap((source) =>
      compatibleFields(source, input)
        .filter((f) => !meaningError(input, f))
        .map((field) => ({
          key: JSON.stringify([source.job_id, source.connection_id, field.path]),
          field,
          source,
          label: labelOf(field),
          title: source.title,
          exact: labelOf(field) === labelOf(input) || field.path === input.name,
        })),
    )
    .sort((a, b) => Number(b.exact) - Number(a.exact))
}
export function canBackup(p, k, arg, facts) {
  const ref = arg.src.result
  if (!ref || ref.mode === 'batch' || ref.job_id === k) return null
  const source = p.byId.get(ref.job_id)
  const candidates = source?.inputs.filter(
    (x) =>
      x.src.input &&
      x.f?.in !== 'file' &&
      isCompatible(x.f?.type, arg.f?.type) &&
      (x.name === arg.name || x.label === arg.label) &&
      facts.get(k)?.asked.has(x.src.input),
  )
  if (candidates?.length !== 1) return null
  const a = candidates[0]
  return { input: a.src.input, label: a.label, job: ref.job_id }
}
export function availableRepairs(d, ops) {
  const p = project(outline(d), ops)
  const facts = pathIssues(p, true)
  return p.steps.flatMap((step) =>
    step.inputs.flatMap((arg) => {
      const from = arg.src.result?.job_id
      if (
        !from ||
        from === step.key ||
        !facts.has(step.key) ||
        receivesResult100(p, facts.get(step.key), arg.src.result) ||
        arg.src.result.fallback98
      )
        return []
      const match = canBackup(p, step.key, arg, facts)
      return match
        ? [{ k: step.key, link: arg.link.id, name: arg.name, match, title: step.no + ' ' + step.title }]
        : []
    }),
  )
}
export function repairPlan(plan, ops, list) {
  const d = structuredClone(plan.draft)
  for (const x of list)
    linksOf(d.nodes[x.k]).find((l) => l.id === x.link).inputs[x.name].result.fallback98 = x.match
  const p = project(outline(d), ops)
  return { ...plan, draft: d, warnings: pathIssues(p, false, d.judgments) }
}
export function applyData(d, p, k, call, field, src) {
  const draft = structuredClone(d),
    node = draft.nodes[k],
    list = linksOf(node)
  const index = list.findIndex((l) => l.id === call.l.id)
  if (index < 0 || !field) throw Error('입력을 선택하세요.')
  list[index].inputs[field.name] = structuredClone(src)
  const step = p.byId.get(k)
  const sources = sourcesFor(p.steps.slice(0, step.index), node, index, p.ops)
  const err = validateLink(list[index], call.op, sources)
  if (err) throw Error(err)
  const old = call.l.inputs[field.name]?.input
  if (
    old &&
    src.input !== old &&
    p.steps.some((s) =>
      s.inputs.some(
        (a) => (a.src.input === old && a.src.shared) || a.src.result?.fallback98?.input === old,
      ),
    )
  )
    throw Error('다른 작업에서 이 최초 입력을 사용 중이에요. 해당 연결을 먼저 확인하세요.')
  updateConnections(node, withLinks(node, list), p.ops)
  const np = project(outline(draft), p.ops)
  return { draft, focus: k, warnings: pathIssues(np, false, draft.judgments) }
}
