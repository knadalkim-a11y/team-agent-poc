// Registration is local and explicit. An edited document never changes the current
// registered GSOP or any trial that already took place.
import { allJobs, compute, defaults } from './engine.mjs'
import { columns, uid } from './schema.mjs'
import { summaryFor, opRef } from './work.mjs'

export function validDocument(doc) {
  return !!(
    doc?.stages?.length &&
    ['EMS', 'APC'].includes(doc.system) &&
    typeof doc.name === 'string' &&
    doc.id &&
    allJobs(doc).every(
      (s) =>
        Object.hasOwn(defaults, s.job.kind) &&
        s.job.id &&
        typeof s.job.name === 'string' &&
        (s.job.kind !== 'work' || (s.job.settings && s.job.workRefs?.length)),
    )
  )
}
export function registerLocal(doc, registry, plan, at = Date.now()) {
  if (doc.entryForm || !validDocument(doc) || plan.problem)
    throw Error(plan.problem || '절차를 먼저 작성하세요.')
  const current = registry.find((r) => r.doc.id === doc.id)
  if (current && JSON.stringify(current.doc) === JSON.stringify(doc)) return registry
  const edition = {
    id: current?.id || 'local-' + uid(),
    doc: structuredClone(doc),
    version: (current?.version || 0) + 1,
    at,
  }
  return [edition, ...registry.filter((r) => r.doc.id !== doc.id)]
}
const linkId = (a) => 'local-api-' + opRef(a)
const categoryOf = { 셋업: 'setup', 운영: 'ops', 장애대응: 'incident' }
const contractOf = (a) => ({
  id: linkId(a),
  service_id: 'local-service-' + a.system,
  name: a.name,
  purpose: a.purpose || '이 브라우저에 등록한 조회 기능',
  method: a.method,
  path: a.path,
  state: 'active',
  version: a.version,
  revision: a.version,
  can_use: true,
  inputs: a.inputs.map((p) => ({ name: p.key, label: p.label, type: p.type })),
  fields: columns(a).map((p) => ({ path: p.key, label: p.label, type: p.type })),
})
const bindings = {
  care: { jigId: 'data[].jigId', jigIds: 'data[].jigId' },
  guidance: { eqId: 'result.equipment[].eqId', code: 'result.equipment[].alarms[].code' },
  follow: { lotIds: 'data.lots[].lotId' },
}
// The existing guide accepts one contract per task. Keep only its direct call,
// and describe multi-call execution in the GSOP instead of inventing a value edge.
function toolFor(s, ops) {
  const j = s.job
  if (j.kind === 'api') return s.api
  if (j.kind !== 'work') return null
  const ref = j.workRefs[j.source ? (j.skill === 'care' && j.settings.strategy === 'batch' ? 2 : 1) : 0]
  if (!j.source && j.workRefs.length > 1) return null
  return ops.get(ref)
}
function link(a, s) {
  if (!a) return undefined
  const j = s.job
  const inputs = a.inputs.map((p) => {
    const key =
      j.kind === 'work'
        ? bindings[j.skill]?.[p.key]
        : j.args?.[p.key]?.from === 'field'
          ? j.args[p.key].key
          : null
    if (s.input && key)
      return { name: p.key, kind: 'result', job_id: s.input.job.id, field: key, confirmed: true }
    return { name: p.key, kind: j.args?.[p.key]?.from === 'prompt' ? 'input' : 'constant' }
  })
  return { id: linkId(a), version: a.version, inputs, outputs: columns(a).map((f) => f.key) }
}
export function withRegistered(source, registry, catalog) {
  if (!registry.length) return source
  const local = new Map(),
    ops = new Map(catalog.map((a) => [opRef(a), a]))
  const procedures = registry.map(({ id, doc: d, version, at }) => {
    const plan = compute(d, catalog)
    const steps = new Map(plan.steps.map((s) => [s.job.id, s]))
    const stages = d.stages.map((stage) => ({
      id: stage.id,
      name: stage.name,
      jobs: stage.jobs.map((j) => {
        const s = steps.get(j.id),
          a = toolFor(s, ops)
        const connections = (j.api_connections || []).map((binding) => {
          const op = ops.get(binding.operation_id + '@' + binding.version)
          if (!op) return { restricted: true, connection_id: binding.id }
          local.set(linkId(op), contractOf(op))
          return {
            id: linkId(op),
            version: op.version,
            connection_id: binding.id,
            outputs: binding.outputs,
            inputs: Object.entries(binding.inputs).map(([name, src]) =>
              src.result
                ? { name, kind: 'result', ...src.result }
                : { name, kind: src.input ? 'input' : 'constant' },
            ),
          }
        })
        if (a) local.set(linkId(a), contractOf(a))
        const deps = [
          ...new Set(
            [...(j.deps || []), s.input?.job.id, s.other?.job.id, s.gate?.job.id].filter(Boolean),
          ),
        ]
        const text = [
          j.instructions,
          j.kind === 'work' && !s.problem ? j.workName + ' · ' + summaryFor(j, s.input) : '',
          j.kind === 'manual' && s.input ? s.input.number + ' 작업 결과를 참고합니다.' : '',
          j.criteria ? '완료 기준 · ' + j.criteria : '',
          s.problem ? '설정 확인 · ' + s.problem : '',
        ]
          .filter(Boolean)
          .join('\n')
        return {
          id: j.id,
          name: j.name,
          instructions: text || j.name,
          mode: j.kind === 'manual' ? 'human' : 'tool',
          deps,
          inputs: [],
          check_items: [],
          block: 'human_confirm',
          api: link(a, s),
          connections,
          human_confirmation: j.human_confirmation,
          confirmation_notes: j.confirmation_notes || '',
        }
      }),
    }))
    return {
      id,
      version,
      system_id: d.system,
      local: true,
      localDocId: d.id,
      name: d.name,
      mode: 'on_demand',
      published_at: new Date(at).toISOString(),
      description: d.desc || '이 브라우저에 등록한 업무 절차',
      category: categoryOf[d.category] || 'ops',
      scope: 'system',
      stages,
    }
  })
  return {
    ...source,
    workflows: [...procedures, ...source.workflows],
    apis: [...source.apis, ...local.values()],
    services: [
      ...source.services,
      ...['EMS', 'APC'].map((id) => ({
        id: 'local-service-' + id,
        name: id + ' · 등록한 업무 기능',
        active: true,
        revision: 1,
      })),
    ],
  }
}
