import { otherBranches, publishedPaths } from './routing.js'
import { workflowOperation } from '../connections/workflowOperation.js'

// A job belongs to one (procedure, publication, stage) or one frozen run.
// Index APIs separately. Two calls of the same operation remain two jobs.
export const categories = { setup: '셋업', ops: '운영', incident: '장애대응' }
export const modes = { periodic: '정기', on_demand: '필요 시', emergency: '긴급' }
export const kinds = { human: '담당자', ai: 'AI', tool: '도구' }
export const blocks = {
  values: '값 입력',
  schedule: '일정 확인',
  checklist: '점검 항목 확인',
  list_confirm: '목록 확정',
  item_verdict: '항목별 판정',
  ai_review: 'AI 결과 검토',
  human_confirm: '담당자 확인',
  change_request: '변경 요청',
}
export const states = {
  completed: '완료',
  succeeded: '성공',
  open: '진행 중',
  running: '실행 중',
  failed: '실패',
  review_required: '재검토',
  waiting_confirmation: '확정 대기',
  api_pending: '다음 API 대기',
  waiting: '대기',
  unknown: '미확인',
  active: '사용 중',
  deprecated: '신규 사용 중지',
  withdrawn: '사용 중지',
  pending: '대기',
  ready: '준비',
  cancelled: '취소',
  partial: '일부 완료',
  blocked: '선행 작업 대기',
  action_required: '조치 필요',
  excluded: '제외',
  requested: '요청',
  approval_pending: '승인 대기',
  accepted: '접수',
  rejected: '반려',
  reported_complete: '완료 보고',
  effect_verified: '효과 확인',
  waiting_input: '입력 대기',
  timeout: '시간 초과',
  skipped: '건너뜀',
  not_started: '시작 전',
}
export const sourceNames = {
  input: '업무 입력',
  constant: '고정값',
  system_id: '시스템',
  factory_id: '공장',
  unavailable: '출처 확인 불가',
}
export const statusName = (status) => (Object.hasOwn(states, status) ? states[status] : '상태 확인 필요')
export const kind = (job) =>
  job.connections?.length
    ? 'API ' + job.connections.length + '개'
    : job.api
      ? 'API'
      : kinds[job.mode] || '담당자'
export const keyOf = ({ id, version }) => JSON.stringify([id, version])
export const findText = (query, ...values) =>
  query
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .every((term) =>
      values.some((value) =>
        String(value ?? '')
          .toLocaleLowerCase()
          .includes(term),
      ),
    )
export const endpoints = (api) => (api ? [api.name, api.method, api.path] : [])
export const closed = (run) => ['completed', 'cancelled'].includes(run.status)
// Split only after the system filter. Older installations may already have
// several unfinished runs, including runs of a withdrawn publication.
export function procedureRuns(graph) {
  if (!graph) return null
  const ongoing = new Map()
  const history = []
  for (const run of graph.runs) {
    if (closed(run)) history.push(run)
    else {
      if (!ongoing.has(run.workflow_id)) ongoing.set(run.workflow_id, [])
      ongoing.get(run.workflow_id).push(run)
    }
  }
  history.sort(
    (a, b) => Date.parse(b.closed_at || b.updated_at) - Date.parse(a.closed_at || a.updated_at),
  )
  return { ...graph, ongoing, history }
}

// Never apply an old snapshot's job identifiers to a newer publication.
export function currentJob(proc, run) {
  if (!proc || !run?.published || run.workflow_id !== proc.id || run.version !== proc.version) return null
  if (run.current_job != null) return proc.byId.get(run.current_job) || null
  return (
    proc.jobs.find((j) => run.job_states?.[j.id] === 'running') ||
    proc.jobs.find(
      (j) => run.job_states?.[j.id] && !['completed', 'excluded'].includes(run.job_states[j.id]),
    )
  )
}
export const date = (value) => {
  if (!value) return '—'
  const time = new Date(value)
  if (!Number.isFinite(+time)) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return (
    time.getFullYear() +
    '.' +
    pad(time.getMonth() + 1) +
    '.' +
    pad(time.getDate()) +
    ' ' +
    pad(time.getHours()) +
    ':' +
    pad(time.getMinutes())
  )
}

// A task can name the same column differently on each use of a shared API.
function operationForUse(api, contracts) {
  if (!api || api.restricted) return null
  const op = contracts.get(keyOf(api))
  if (!op || !api.output_labels) return op
  const labelled = (fields) =>
    fields.map((f) =>
      Object.hasOwn(api.output_labels, f.path) ? { ...f, label: api.output_labels[f.path] } : f,
    )
  return {
    ...op,
    fields: labelled(op.fields),
    ...(op.file_outputs && { file_outputs: labelled(op.file_outputs) }),
  }
}

function buildProcedure(def, contracts) {
  const stages = def.stages.map((stage, i) => ({
    ...stage,
    number: i + 1,
    jobs: stage.jobs.map((node, j) => ({
      ...node,
      no: node.planNo100 || i + 1 + '.' + (j + 1),
      stageId: stage.id,
      stage: stage.name,
      stageNo: i + 1,
      op: operationForUse(node.api, contracts),
      sources: [],
      targets: [],
      requires: [],
      next: [],
    })),
  }))
  const jobs = stages.flatMap((stage) => stage.jobs)
  const byId = new Map(jobs.map((job) => [job.id, job]))
  // Keep a single GSOP job and project each pinned use separately on the API map.
  // A reference to a use is local to its job. Reusing one operation never merges evidence.
  const ports = new Map()
  for (const job of jobs) {
    if (!job.connections?.length) continue
    job.uses = job.connections.map((api, index) => {
      const call = {
        ...job,
        connections: undefined,
        api,
        op: operationForUse(api, contracts),
        id: job.id + '~' + api.connection_id,
        ownerId: job.id,
        order: index + 1,
        no: job.no + ' · ' + (index + 1),
        sources: [],
        targets: [],
      }
      ports.set(JSON.stringify([job.id, api.connection_id]), call)
      byId.set(call.id, call)
      return call
    })
    job.api = job.uses[0].api
    job.op = job.uses[0].op
  }
  for (const job of jobs) {
    for (const id of job.deps) {
      const prior = byId.get(id)
      if (prior) {
        job.requires.push(prior)
        prior.next.push(job)
      }
    }
    if (job.uses) {
      for (const call of job.uses) {
        if (!call.op) continue
        const inputs = call.api.inputs.flatMap((input) =>
          input.kind === 'files'
            ? input.files.map((ref) => ({ ...ref, name: input.name, kind: 'result', file: true }))
            : input.kind === 'join'
              ? input.join
                  .filter((r) => r.job_id)
                  .map((ref) => ({ ...ref, name: input.name, kind: 'result' }))
              : [input],
        )
        for (const input of inputs) {
          if (input.kind !== 'result' || (input.job_id !== job.id && !job.deps.includes(input.job_id)))
            continue
          const prior = ports.get(JSON.stringify([input.job_id, input.connection_id]))
          const outputs = input.file ? prior?.op?.file_outputs : prior?.op?.fields
          const origin = outputs?.find((f) => f.path === input.field)
          const dest = call.op.inputs.find((f) => f.name === input.name)
          const selected = input.file ? prior?.api.file_outputs : prior?.api.outputs
          if (!origin || !dest || !selected?.includes(origin.path)) continue
          if (
            input.file &&
            call.sources.some((s) => s.from === prior && s.origin === origin && s.dest === dest)
          )
            continue
          const edge = { from: prior, to: call, origin, dest }
          call.sources.push(edge)
          prior.targets.push(edge)
          if (prior.ownerId !== job.id) {
            const from = byId.get(prior.ownerId)
            const cross = { ...edge, from, to: job, sourceCall: prior, targetCall: call }
            job.sources.push(cross)
            from.targets.push(cross)
          }
        }
      }
      continue
    }
    for (const input of job.api?.inputs || []) {
      const prior = byId.get(input.job_id)
      if (input.kind !== 'result' || !prior?.op || !job.op || !job.deps.includes(prior.id)) continue
      const origin = prior.op.fields.find((f) => f.path === input.field)
      const dest = job.op.inputs.find((f) => f.name === input.name)
      if (!origin || !dest || !prior.api.outputs.includes(origin.path)) continue
      const edge = { from: prior, to: job, origin, dest }
      job.sources.push(edge)
      prior.targets.push(edge)
    }
  }
  const calls = jobs.flatMap((job) => job.uses || [job]).filter((job) => job.op)
  const search = [
    def.name,
    def.system_id,
    categories[def.category],
    ...stages.map((s) => s.name),
    ...jobs.map((j) => j.name),
    ...calls.flatMap((j) => endpoints(j.op)),
  ].join(' ')
  return {
    ...def,
    stages,
    jobs,
    calls,
    byId,
    search,
    count: new Set(calls.map((job) => keyOf(job.op))).size,
    flows: jobs.flatMap((job) => job.sources),
  }
}

export function indexGraph(payload) {
  const services = new Map(payload.services.map((item) => [item.id, item.name]))
  const contracts = new Map(
    [...payload.apis, ...payload.versions].map((op) => [
      keyOf(op),
      { ...workflowOperation(op), service: services.get(op.service_id) || '이전 명세' },
    ]),
  )
  const workflows = payload.workflows.map((def) => buildProcedure(def, contracts))
  const byId = new Map(workflows.map((proc) => [proc.id, proc]))
  const uses = new Map()
  for (const proc of workflows) {
    for (const job of proc.calls) {
      if (!uses.has(job.op.id)) uses.set(job.op.id, [])
      uses.get(job.op.id).push({ proc, job })
    }
  }
  const tools = payload.apis
    .map((item) => ({ ...contracts.get(keyOf(item)), uses: uses.get(item.id) || [] }))
    .sort((a, b) => b.uses.length - a.uses.length || a.name.localeCompare(b.name, 'ko'))
  const record = payload.record ? buildProcedure(payload.record, contracts) : null
  return {
    ...payload,
    contracts,
    workflows,
    byId,
    tools,
    toolById: new Map(tools.map((tool) => [tool.id, tool])),
    record,
    runs: payload.runs.map((run) => {
      const proc = byId.get(run.workflow_id)
      const published = proc?.version === run.version
      if (published && run.current_job && proc?.jobs[0]?.outcomes) {
        const other = otherBranches(
          publishedPaths(proc),
          run.current_job,
          (id) => run.job_states?.[id] === 'pending',
        )
        if (other.size) return { ...run, published, other, pathTotal: run.total - other.size }
      }
      return { ...run, published }
    }),
  }
}

// Only frozen argument sources can draw value links on an attempt graph.
// In particular, never upgrade a reference to the latest attempt of a job.
export function receipts(record) {
  const attempts = new Map(record.attempts.map((item) => [item.id, item]))
  return record.attempts.flatMap((to) => {
    const later = record.byId.get(to.job_id)
    if (to.restricted || !later) return []
    return to.sources.flatMap((ref) => {
      const from = attempts.get(ref.attempt_id)
      const link = later.sources.find(
        (edge) =>
          (!ref.connection_id ||
            (edge.sourceCall?.api.connection_id === ref.connection_id &&
              edge.targetCall?.api.connection_id === ref.target_id)) &&
          edge.from.id === ref.job_id &&
          edge.origin.path === ref.field &&
          edge.dest.name === ref.name,
      )
      if (!link || !from || from.restricted || from.job_id !== ref.job_id || from.number !== ref.number)
        return []
      return [{ from, to, link }]
    })
  })
}

export function filterProcedures(workflows, filter) {
  return workflows.filter(
    (proc) =>
      (!filter.system || proc.system_id === filter.system) &&
      (!filter.category || proc.category === filter.category) &&
      (!filter.connected || proc.flows.length) &&
      (!filter.query || findText(filter.query, proc.search)),
  )
}

export function affectedJobs(job) {
  const seen = new Set([job])
  let more = job.targets.map((edge) => edge.to)
  const levels = []
  while (more.length) {
    const level = [...new Set(more)].filter((item) => !seen.has(item))
    if (!level.length) break
    level.forEach((item) => seen.add(item))
    levels.push(level)
    more = level.flatMap((item) => item.targets.map((edge) => edge.to))
  }
  return levels
}
