// Only the view models used by the preview. Never import a client or a session.
export const example = __CASES__
export const notice = '71번 시안에서는 GSOP 편집기에서만 초안 저장과 모의 실행을 지원합니다.'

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
export function sample(id, completed, day) {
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
// Read-only source. The per-scope adapter supplies the filtered catalog and capabilities.
const rows = example.workflows.map(row)
const refused = () => {
  throw Error(notice)
}
export const bridge = {
  memory: {},
  async submit() {
    refused()
  },
  async inspect(kind, params = {}) {
    if (kind !== 'state' || !params.system_id) refused()
    const workflows = rows.filter((w) => w.system_id === params.system_id)
    return structuredClone({
      capabilities: {},
      groups_directory: [],
      factories: [],
      workflow_active_runs: [],
      workflows,
      workflow: workflows.find((w) => w.id === params.workflow_id),
    })
  },
}
