import { AREAS } from './model/model.js'
import { scopeOf } from './scopes.js'
import {
  semanticOf,
  actionNames,
  actionFor,
  rolesAt,
  subjectEvidence,
  portAddress,
  readingEvidence,
} from './semantics.js'

const coreServices = {
  equipment: 'equipment',
  state: 'equipment',
  criteria: 'equipment',
  alarm: 'alarms',
  history: 'alarms',
  guide: 'alarms',
  pm: 'maintenance',
  sensor: 'monitoring',
  rule: 'monitoring',
  recipe: 'process',
  lot: 'process',
  report: 'quality',
  shared_shift: 'shared',
}
// Namespace the synthetic area's provider independently from a core API
// provider that happens to display the same name.
export const serviceKey = (id, op) =>
  op.serviceId || (op.area ? 'catalogue-' + op.area : coreServices[id] || id)
// Associations and evidence never create a binding, prerequisite or handoff.
export function extend(index, address, add, relate, known) {
  function ensure(id, type, name, attrs) {
    if (!known.has(id)) add(id, type, name, attrs)
    return id
  }
  for (const [id, op] of Object.entries(index.apis)) {
    const api = address.api(id, op)
    const service = ensure('service:' + serviceKey(id, op), 'service', op.service)
    relate(api, 'SERVED_BY', service, api + '.service_id')
    for (const side of ['input', 'output']) {
      for (const key of Object.keys(op[side + 's'])) {
        const info = semanticOf(id, side, key, op)
        if (!info) continue
        const concept = ensure('concept:' + info.id, 'concept', info.name, {
          scope: info.scope,
          subject: info.subject,
        })
        const field = address.field(id, op, key, side)
        relate(field, side === 'input' ? 'INPUT_MEANS' : 'OUTPUT_MEANS', concept, field + '.meaning', {
          ...portAddress(id, side, key, index.apis),
          scope: info.scope,
        })
      }
    }
  }
  for (const proc of index.procedures) {
    const area = AREAS[proc.area],
      group = scopeOf.get(proc.id)
    if (area && group) {
      const aid = 'area:' + proc.area
      if (!known.has(aid)) {
        add(aid, 'area', area.name)
        relate(aid, 'IN_AREA', 'system:' + area.system, aid + '.system')
      }
      const scope = 'scope:' + group
      if (!known.has(scope)) {
        add(
          scope,
          'scope',
          area.subjects[Number(group.split('_').at(-1)) - 1] ||
            (proc.area === 'ems1' ? '공통 점검' : '영역 공통'),
        )
        relate(scope, 'IN_SCOPE', aid, scope + '.area')
      }
      relate(address.procedure(proc), 'COVERS', scope, address.procedure(proc) + '.scopeId')
    }
    if (proc.standardId && proc.standardName) {
      const standard = ensure('standard:' + proc.standardId, 'standard', proc.standardName)
      relate(address.procedure(proc), 'IMPLEMENTS', standard, address.procedure(proc) + '.standardId')
    }
    for (const x of index.byProc[proc.id]) {
      const act = actionFor(x)
      relate(x.id, 'PERFORMS', ensure('action:' + act, 'action', actionNames[act]), x.id + '.action')
      for (const subject of rolesAt(x)) {
        ensure('topic:' + subject.id, 'topic', subject.name)
        const role =
          'role:' +
          proc.id +
          '@' +
          proc.version +
          ':' +
          subject.id +
          ':' +
          subject.status +
          ':' +
          subject.role
        if (!known.has(role)) {
          add(role, 'role', subject.role, { parent: address.procedure(proc), state: subject.status })
          relate(role, 'ROLE_OF', 'topic:' + subject.id, role + '.subject', { basis: subject.status })
        }
        relate(x.id, 'HANDLES', role, x.id + (x.job.roles ? '.roles' : '.roleSlot'), {
          basis: subject.status,
          reason: subject.basis,
        })
      }
    }
  }
  for (const r of readingEvidence) {
    const place = index.byProc[r.pid]?.find((t) => t.job.id === r.jid)
    if (!place || !index.apis[place.job.api]?.outputs[r.key]) continue
    relate(
      place.id,
      'REVIEW_FIELD',
      address.field(place.job.api, index.apis[place.job.api], r.key, 'output'),
      place.id + '.criterion',
      { reason: r.basis },
    )
  }
}
export function roleStatus(index, source, role) {
  const proc = index.procs[source.slice('workflow:'.length).split('@')[0]]
  return proc && subjectEvidence(proc).find((r) => r.role === role)?.status
}
