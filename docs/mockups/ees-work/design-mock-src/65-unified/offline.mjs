// Only the view models used by the preview. Never import a client or a session.
const example = __CASES__
const systems = [...new Set(example.workflows.map((p) => p.system_id))]
export const user = { id: 'preview', role: 'admin', name: '김보전' }
export const notice = '비교 시안입니다. 변경 사항은 저장되지 않으며 실제 API를 실행할 수 없습니다.'

function row(proc) {
  const { id, system_id, name, description, category, mode, version } = proc
  const root = {
    id: 'root',
    type: 'p',
    parent: null,
    name,
    deps: [],
    children: proc.stages.map((s) => s.id),
  }
  const nodes = { root }
  for (const stage of proc.stages) {
    nodes[stage.id] = {
      type: 't',
      id: stage.id,
      name: stage.name,
      parent: root.id,
      children: stage.jobs.map((j) => j.id),
      deps: [],
    }
    for (const job of stage.jobs) {
      const { api, block, ...node } = job
      nodes[job.id] = { ...node, result_block: block, type: 'j', parent: stage.id, children: [] }
      if (api)
        nodes[job.id].api_binding = {
          operation_id: api.id,
          version: api.version,
          outputs: api.outputs,
          inputs: Object.fromEntries(
            api.inputs.map((i) => [
              i.name,
              i.kind === 'result'
                ? { result: { job_id: i.job_id, field: i.field, confirmed: true } }
                : { constant: '예시' },
            ]),
          ),
        }
    }
  }
  const draft = { name, description, system_id, category, mode, execution_scope: 'system', nodes }
  return {
    id,
    name,
    system_id,
    revision: 1,
    published_version: version,
    draft,
    published: draft,
    draft_hash: 'example',
    can_manage: true,
    updated_at: proc.published_at,
  }
}
function sample(id, completed, day) {
  const proc = example.workflows.find((p) => p.id === id)
  const record = structuredClone(proc)
  const jobs = record.stages.flatMap((s) => s.jobs)
  const total = jobs.length
  const count = Math.min(total, completed)
  const time = (n) => new Date(Date.UTC(2026, 11, day, 0, n)).toISOString()
  const run = {
    id: 'r' + day,
    name: proc.name,
    system_id: proc.system_id,
    workflow_id: proc.id,
    version: proc.version,
    factory_id: '',
    status: count === total ? 'completed' : 'open',
    total,
    completed: count,
    review: 0,
    created_at: time(0),
    updated_at: time(count),
    closed_at: count === total ? time(count) : null,
  }
  const attempts = jobs.slice(0, count).map((job, i) => {
    job.status = 'completed'
    job.current_attempt = 'a-' + job.id
    return {
      id: job.current_attempt,
      job_id: job.id,
      number: 1,
      status: 'succeeded',
      created_at: time(i),
      finished_at: time(i + 1),
      sources: (job.api?.inputs || [])
        .filter((x) => x.kind === 'result')
        .map((x) => ({ ...x, attempt_id: 'a-' + x.job_id, number: 1 })),
    }
  })
  for (const job of jobs.slice(count)) job.status = 'waiting'
  return { run, record: { ...record, ...run, attempts } }
}
const samples = [
  sample('shift', 5, 17),
  sample('work005', Infinity, 16),
  sample('incident', Infinity, 15),
  sample('shift', Infinity, 14),
]
const runs = samples.map((s) => s.run)
const rows = example.workflows.map(row)
const refused = () => {
  throw Error(notice)
}
export const bridge = {
  initial: { system: 'EMS' },
  memory: { pins: ['proc:shift', 'api:alarm', 'proc:work005'], recent: ['shift', 'regular', 'work005'] },
  persistPins() {},
  async read(runId) {
    const record = samples.find((s) => s.run.id === runId)?.record || null
    return structuredClone({
      ...example,
      is_admin: true,
      actor_id: user.id,
      name: user.name,
      systems,
      managed_systems: systems,
      runs,
      record,
    })
  },
  checkAction(action) {
    if (action.runId || action.kind === 'trial' || action.kind === 'test') refused()
  },
  async submit() {
    refused()
  },
  async inspect(kind, params = {}) {
    if (kind === 'catalog')
      return structuredClone({
        api_catalog: {
          apis: example.apis.map((a) => ({ ...a, url: 'https://api.example.test' + a.path })),
          services: example.services,
          can_manage: true,
        },
      })
    if (kind !== 'state') refused()
    const system_id = params.system_id || 'EMS'
    return structuredClone({
      capabilities: {
        managed_systems: systems,
        start_access: { system_id, system: true, factory_ids: [] },
      },
      groups_directory: [],
      factories: [],
      runs,
      workflow_active_runs: [],
      workflows: rows.filter((w) => w.system_id === system_id),
      workflow: rows.find((w) => w.id === params.workflow_id),
    })
  },
}
