// Build-time projection of #63's synthetic definitions only. No private or runtime data.
import { ALL_PROCEDURES, APIS } from '../63-unified/model/model.js'

const examples = [
  'shift',
  'regular',
  'incident',
  'transfer',
  'anomaly',
  'analysis',
  'work004',
  'work005',
  'work006',
  'work007',
  'work195',
  'work198',
  'work098',
  'work099',
  'work101',
]
const apis = new Map()
const services = new Map()
function operation(id) {
  if (apis.has(id)) return apis.get(id)
  const schema = APIS[id]
  if (!services.has(schema.service))
    services.set(schema.service, {
      id: 'service-' + services.size,
      name: schema.service,
      active: true,
      revision: 1,
    })
  const operation = {
    id,
    service_id: services.get(schema.service).id,
    name: schema.name,
    purpose: schema.description,
    method: schema.method,
    path: schema.path,
    state: 'active',
    version: 1,
    revision: 1,
    can_use: true,
    inputs: Object.entries(schema.inputs).map(([name, field]) => ({
      name,
      label: field.name,
      type: 'string',
    })),
    fields: Object.entries(schema.outputs).map(([path, field]) => ({
      path,
      label: field.name,
      type: 'string',
    })),
  }
  apis.set(id, operation)
  return operation
}

function task(job) {
  const item = {
    id: job.id,
    name: job.name,
    instructions: job.description,
    deps: [...(job.deps || [])],
    mode: job.api ? 'tool' : 'human',
    block: 'human_confirm',
    check_items: [],
    inputs: [],
  }
  if (job.api) {
    const op = operation(job.api)
    const inputs = Object.entries(job.inputs || {}).map(([name, input]) => {
      if (input.kind !== 'result') return { name, kind: 'constant' }
      if (!item.deps.includes(input.job)) item.deps.push(input.job)
      return { name, kind: 'result', job_id: input.job, field: input.key, confirmed: true }
    })
    item.api = { id: op.id, version: op.version, inputs, outputs: op.fields.map((x) => x.path) }
  }
  return item
}
function publication(id, index) {
  const { name, version, system, description, category, stages } = ALL_PROCEDURES[id]
  return {
    id,
    version,
    name,
    category,
    description,
    scope: 'system',
    mode: 'on_demand',
    system_id: system === 'MES' ? 'APC' : system,
    published_at: new Date(Date.UTC(2026, 11, 15 - index, 0)).toISOString(),
    stages: stages.map((s) => ({ id: s.id, name: s.name, jobs: s.jobs.map(task) })),
  }
}
export function dataset() {
  const workflows = examples.map(publication)
  return { workflows, services: [...services.values()], apis: [...apis.values()], versions: [] }
}
