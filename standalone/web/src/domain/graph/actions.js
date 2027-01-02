import { listResult } from '../connections/preview.js'
import { workflowOperation } from '../connections/workflowOperation.js'
import { reviewSources } from '../reviewRefs.js'
import { optionalSource } from '../fields.js'
import { external, linksOf } from '../connections/plan.js'
// Edit the authoritative definition in its native shape. The map is a lossy,
// read-only projection and must never be used to rebuild an existing draft.
export function newId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return prefix + '-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
export const isRead = (op) =>
  !!(op?.method === 'POST' && op?.read_only_post === true) ||
  ['GET', 'HEAD', 'OPTIONS'].includes(op.method)
export const asText = (v) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v))
export const inputTypes = {
  string: 'text',
  number: 'number',
  integer: 'number',
  boolean: 'boolean',
  array: 'list',
  object: 'json_object',
}
// Only bind a native date control when it can represent the saved ISO value.
// In particular, datetime-local would silently render an offset as empty.
export function dateControl(value) {
  if (!value) return 'datetime-local'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date'
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(value)) return 'datetime-local'
  return 'text'
}

export function optionValue(option) {
  if (option == null || typeof option !== 'object') return option
  // Shared-tool enums use {value, label}. Workspace choices use {id, name}.
  return Object.hasOwn(option, 'id') ? option.id : option.value
}

export function parseValue(value, field) {
  const type = field.type
  if (value === '' || value == null) {
    if (field.required) throw Error((field.label || field.name) + ' 값을 입력하세요.')
    return undefined
  }
  if (type === 'single') {
    if (field.options_source && field.options_source !== 'manual') return value
    // Select elements return strings. Retain numeric IDs, including zero.
    const ids = (field.options || []).map(optionValue)
    if (ids.includes(value)) return value
    return ids.find((id) => String(id) === value) ?? value
  }
  if (['string', 'text', 'datetime'].includes(type)) return value
  try {
    const v = typeof value === 'string' ? JSON.parse(value) : value
    const ok = ['array', 'list', 'multi'].includes(type)
      ? Array.isArray(v)
      : ['json_object', 'object'].includes(type)
        ? !!v && typeof v === 'object' && !Array.isArray(v)
        : type === 'integer'
          ? Number.isSafeInteger(v)
          : type === 'number'
            ? Number.isFinite(v)
            : type === 'boolean'
              ? typeof v === 'boolean'
              : true
    if (ok) return v
  } catch {
    /* report the field below */
  }
  throw Error((field.label || field.name) + '의 자료형을 확인하세요. (' + type + ')')
}
export function entries(values, fields, key = 'name') {
  const result = []
  for (const field of fields) {
    const k = field[key]
    const parsed = parseValue(Object.hasOwn(values, k) ? values[k] : '', field)
    if (parsed !== undefined) result.push([k, parsed])
  }
  return Object.fromEntries(result)
}

// Only the job's declared option prerequisites belong in a choices query.
// Saved run inputs and settings are resolved again by the server.
function dependencies(field) {
  const links = Object.values(field.options_query?.argument_bindings || {}).map((b) => b.input)
  const declared = typeof field.depends_on === 'string' ? [field.depends_on] : field.depends_on || []
  return [...new Set([...declared, ...links].filter(Boolean))]
}
export function inputsWithPrerequisites(fields, refs) {
  const byId = new Map(fields.map((field) => [field.id, field]))
  const included = new Set(refs.filter(Boolean))
  // Set iteration visits newly added prerequisites once, even for shared parents.
  for (const id of included) {
    const field = byId.get(id)
    if (field) for (const parent of dependencies(field)) included.add(parent)
  }
  return fields.filter((field) => included.has(field.id))
}
export function choiceInputs(field, all, values) {
  const inputs = []
  for (const key of dependencies(field)) {
    const dep = all.find((f) => f.id === key)
    if (!dep) return { issue: '선행 입력 설정을 확인하세요.' }
    const value = values[key]
    if (value == null || value === '' || (Array.isArray(value) && !value.length))
      return { issue: (dep.name || key) + ' 항목을 먼저 입력하세요.' }
    try {
      inputs.push([key, parseValue(value, dep)])
    } catch (e) {
      return { issue: e.message }
    }
  }
  return { inputs: Object.fromEntries(inputs) }
}
export function editInput(fields, draft, key, value) {
  const changed = new Set([key])
  const next = { ...draft, [key]: value }
  // Remove obsolete selections all the way down a cascade, including
  // values inherited from the saved run. Other fields are untouched.
  for (const parent of changed) {
    for (const f of fields) {
      if (changed.has(f.id) || !dependencies(f).includes(parent)) continue
      changed.add(f.id)
      next[f.id] = ''
    }
  }
  return next
}
// Each setting has its own revision. A factory overlays only its explicitly
// saved keys. An edit to one job must not copy defaults or drop other jobs.
export function jobSettings(rows, fields, factoryId) {
  const common = rows.find((s) => !s.factory_id)?.values || {}
  const scoped = rows.find((s) => s.factory_id === factoryId)
  const values = scoped?.values || {}
  const visible = fields.filter((f) => f.scope === 'workflow' || (factoryId && f.scope === 'factory'))
  const defaults = Object.fromEntries(
    visible
      .filter((f) => factoryId && f.scope === 'workflow' && Object.hasOwn(common, f.id))
      .map((f) => [f.id, common[f.id]]),
  )
  return {
    fields: visible,
    defaults,
    values,
    effective: { ...defaults, ...values },
    revision: scoped?.revision ?? 0,
  }
}

export function settingsValues(scope, edits) {
  const values = new Map(Object.entries(scope.values))
  for (const f of scope.fields) {
    if (!Object.hasOwn(edits, f.id)) continue
    const v = edits[f.id]
    if ((v == null || v === '') && Object.hasOwn(scope.defaults, f.id)) {
      values.delete(f.id)
      continue
    }
    const parsed = parseValue(v, f)
    if (parsed === undefined) values.delete(f.id)
    else values.set(f.id, parsed)
  }
  return Object.fromEntries(values)
}

// Inactive checklist settings must not appear on a whole-job manual confirmation.
export const graphChecks = (node) => requiredChecks(node, null, true)

export function requiredChecks(node, attempt, graphReview = false) {
  if (graphReview && node.api_connections?.length && node.confirmation_items?.length)
    return node.confirmation_items
  if (node.result_block !== 'checklist') return []
  if ((node.mode || 'human') === 'human') return node.confirmation_items || []
  const items = attempt?.result?.items
  if (!Array.isArray(items)) return []
  return items
    .filter((item) => item?.id != null && (item.required === undefined || item.required))
    .map((item) => ({ ...item, id: String(item.id) }))
}

export function executionModel(models, selected) {
  if (selected) return models.some((m) => m.id === selected) ? selected : ''
  return models.length === 1 ? models[0].id : ''
}

const pendingEffect = (r) =>
  ['requested', 'accepted', 'running', 'reported_complete', 'unknown'].includes(r.state)
export function canRelease(job, actor, requests) {
  return (
    !!actor &&
    actor === job.claim_actor &&
    !['excluded', 'running'].includes(job.status) &&
    !requests?.some((r) => r.job_id === job.job_id && pendingEffect(r))
  )
}

export function currentDecisions(job) {
  if (job.result_stale || job.status === 'review_required') return []
  return job.decisions.filter((d) => d.attempt_id === job.current_attempt)
}
export function currentRequest(requests, jobId, job, runRevision) {
  // The server returns UUID order. Unresolved dispatches take precedence
  // over a prepared request and over any history of completed changes.
  const same = (requests || []).filter((r) => r.job_id === jobId)
  const active = same.find(pendingEffect)
  if (active) return active
  // The server binds a preparation and its approvals to this exact run
  // revision. A dispatched request must still be reconciled across revisions.
  const prepared = same
    .filter(
      (r) =>
        r.run_revision === runRevision && ['prepared', 'approval_pending', 'ready'].includes(r.state),
    )
    .sort((a, b) => b.created_at - a.created_at)[0]
  if (prepared) return prepared
  if (job.status === 'review_required' || job.result_stale) return undefined
  return same.find((r) => r.state === 'effect_verified' && r.attempt_id === job.current_attempt)
}

export function verifiedChange(job, attempt) {
  return !!(
    attempt &&
    attempt.id === job.current_attempt &&
    !job.result_stale &&
    job.status === 'waiting_confirmation' &&
    attempt.status === 'succeeded' &&
    attempt.result?.effect_verified === true
  )
}
export function startingFactory(scope, selected, factories) {
  // Pre-scope GSOPs support both a factory and a system-level run.
  if (scope === 'system') return ''
  return factories.find((f) => f.id === selected)?.id || ''
}
export function blank(system) {
  const p = newId('p')
  const d = {
    name: '',
    description: '',
    system_id: system,
    category: 'ops',
    execution_scope: 'system',
    nodes: { [p]: { id: p, name: '', type: 'p', parent: null, children: [], deps: [] } },
  }
  appendNode(d, p)
  return d
}
export function appendNode(def, parent) {
  const owner = def.nodes[parent],
    stage = owner.type === 'p',
    id = newId(stage ? 't' : 'j')
  const node = {
    id,
    type: stage ? 't' : 'j',
    name: (stage ? '단계 ' : '작업 ') + (owner.children.length + 1),
    parent,
    children: [],
    deps: [],
  }
  if (!stage) Object.assign(node, { mode: 'human', result_block: 'human_confirm', review_hidden: true })
  def.nodes[id] = node
  owner.children.push(id)
  if (stage) appendNode(def, id)
  return id
}
export function outline(def) {
  const root = Object.values(def.nodes).find((n) => n.type === 'p')
  const stages = root.children.map((key, index) => {
    const node = def.nodes[key],
      no = index + 1
    return {
      node,
      no,
      items: node.children.map((id, i) => ({ node: def.nodes[id], no: no + '.' + (i + 1), stage: node })),
    }
  })
  const jobs = stages.flatMap((s) => s.items)
  if (def.canvas100?.flat && stages.some(({ node }) => node.loose100))
    jobs.forEach((j, i) => (j.no = String(i + 1).padStart(2, '0')))
  return { root, stages, jobs, ...(def.canvas100 ? { canvas100: def.canvas100 } : {}) }
}
export function requires(def, node, runJobs) {
  const result = new Set()
  if (node.type === 'j') {
    // A field for a person to read can be absent on a different route.
    // Explicit dependencies and API mappings are checked separately below.
    for (const ref of reviewSources(node)) if (!optionalSource(ref)) result.add(ref.job_id)
    let waiting = null
    for (const { node: n } of outline(def).jobs) {
      if (n.id === node.id) {
        if (waiting) result.add(waiting)
        break
      }
      if (runJobs?.[n.id]?.status === 'excluded') continue
      if (def.job_order === 'sequential' || (linksOf(n).length && n.human_confirmation !== false))
        waiting = n.id
    }
    if (runJobs) {
      // A previous result is still required when the editor relied on implicit order.
      const refs = [
        ...sources(node),
        ...external(node),
        ...Object.values(node.argument_bindings || {}).map((b) => b?.result),
      ]
      for (const id of [node.result_source_job_id, ...refs.map((s) => s?.job_id)])
        if (id && id !== node.id && runJobs[id]?.status === 'excluded') result.add(id)
    }
  }
  const stage = def.nodes[node.parent]
  for (const id of [...(node.deps || []), ...(stage?.deps || [])]) {
    const dep = def.nodes[id]
    if (dep?.type === 't') for (const j of dep.children) result.add(j)
    else if (dep?.type === 'j') result.add(id)
  }
  return [...result]
}
export const sources = (node) =>
  Object.values(node.api_binding?.inputs || {}).flatMap((s) => (s.result ? [s.result] : []))
export function reconcile(node) {
  const linked = new Set(sources(node).map((s) => s.job_id))
  const manual = (node.deps || []).filter((k) => !(node.api_generated_deps || []).includes(k))
  const generated = [...linked].filter((k) => !manual.includes(k))
  node.deps = [...manual, ...generated]
  if (generated.length) node.api_generated_deps = generated
  else delete node.api_generated_deps
}
export function setSource(node, field, value) {
  const inputs = node.api_binding.inputs
  const old = Object.hasOwn(inputs, field.name) ? inputs[field.name] : null
  if (value === null) delete inputs[field.name]
  else node.api_binding.inputs = { ...inputs, [field.name]: value }
  // Only remove fields owned by the connection being edited. Other inputs
  // (including existing manually configured fields) survive a source change.
  if (old?.input && !Object.values(node.api_binding.inputs).some((v) => v.input === old.input))
    node.inputs = (node.inputs || []).filter(
      (f) => f.id !== old.input || f.source?.api_operation_id !== node.api_binding.operation_id,
    )
  reconcile(node)
}
export function runInputType(field) {
  if (field.enum?.length) {
    return {
      type: field.type === 'string' ? 'single' : inputTypes[field.type],
      options: field.enum.map((id) => {
        const alias = field.aliases?.find((o) => o.value === id)?.text
        const name = typeof id === 'boolean' ? (id ? '예' : '아니요') : String(id)
        return { id, name: alias ? alias + ' (' + id + ')' : name }
      }),
    }
  }
  if (field.format === 'date') return { type: 'text', format: 'date' }
  return field.type === 'string' && field.options?.length
    ? { type: 'single', options: field.options }
    : { type: inputTypes[field.type] }
}
export function promptInput(node, field) {
  const id = newId('w63')
  node.inputs = [
    ...(node.inputs || []),
    {
      id,
      name: field.label || field.name,
      ...runInputType(field),
      scope: 'run',
      required: !!field.required,
      source: { api_operation_id: node.api_binding.operation_id },
    },
  ]
  setSource(node, field, { input: id })
}
// Relinking is an explicit draft edit. Never change a saved version or a run snapshot.
export function formerConnection(node) {
  return Boolean(
    node.tool_reference ||
    node.shared_tool_id ||
    node.tool_contract_id ||
    node.execution?.reference ||
    node.skills?.length ||
    node.inputs?.some((field) => field.options_source === 'tool') ||
    (node.mode === 'tool' && !node.api_binding && !linksOf(node).length),
  )
}

export function bind(node, op) {
  // Never lower a write approval threshold when changing its API.
  const approvals = node.approval_count
  if (node.api_binding) {
    for (const name of Object.keys(node.api_binding.inputs)) setSource(node, { name }, null)
    delete node.api_binding
  }
  for (const field of [
    'read_retry',
    'tool_reference',
    'shared_tool_id',
    'tool_contract_id',
    'tool_contract_revision',
    'argument_bindings',
    'execution',
    'skills',
    'model_id',
    'result_source_job_id',
    'effect_criterion',
    'approval_count',
    'request_contract',
    'dependency_policy',
  ]) {
    delete node[field]
  }
  if (node.completion?.kind === 'delivery') node.completion.kind = 'review'
  for (const input of node.inputs || []) {
    if (input.options_source === 'tool') {
      // A disconnected lookup cannot invent permitted values.
      delete input.options_query
      delete input.options_source
      delete input.options
      input.type = input.type === 'multi' ? 'list' : 'text'
    }
  }
  if (!op) {
    Object.assign(node, { mode: 'human', result_block: 'human_confirm' })
    return
  }
  delete node.confirmation_items
  if (!isRead(op) && approvals !== undefined) node.approval_count = approvals
  node.mode = 'tool'
  node.human_confirmation = true
  node.result_block = isRead(op) ? (listResult(op) ? 'list_confirm' : 'human_confirm') : 'change_request'
  node.api_binding = {
    operation_id: op.id,
    version: op.version,
    inputs: {},
    outputs: workflowOperation(op).fields.map((f) => f.path),
  }
  for (const field of op.inputs) promptInput(node, field)
}
export function bindReview(node) {
  bind(node, null)
  delete node.confirmation_items
  Object.assign(node, { mode: 'ai', result_block: 'ai_review', human_confirmation: true })
}

export function checkFlow(d) {
  const { stages, jobs } = outline(d),
    refs = new Map(),
    downstream = new Map()
  let wires = 0
  const errors = []
  if (!d.name.trim()) errors.push({ id: '', message: '절차 이름을 입력하세요.' })
  if (!jobs.length) errors.push({ id: '', message: '첫 작업을 추가하세요.' })
  for (const { node } of [...stages, ...jobs]) {
    if (!node.name.trim())
      errors.push({ id: node.id, message: (node.type === 't' ? '단계' : '작업') + ' 이름을 입력하세요.' })
    if (node.type === 't' && !node.children.length)
      errors.push({ id: node.id, message: '단계에 작업을 추가하세요.' })
  }
  for (const { node } of jobs) {
    const deps = requires(d, node)
    refs.set(node.id, deps.length)
    for (const dep of deps) {
      if (!downstream.has(dep)) downstream.set(dep, [])
      downstream.get(dep).push(node.id)
    }
    for (const link of linksOf(node))
      wires += Object.values(link.inputs).filter((src) => src.result).length
    for (const ref of external(node)) {
      if (
        !deps.includes(ref.job_id) ||
        !linksOf(d.nodes[ref.job_id]).some(
          (c) =>
            c.id === ref.connection_id &&
            (c.outputs.includes(ref.field) || c.file_outputs?.includes(ref.field)),
        )
      )
        errors.push({ id: node.id, message: node.name + '의 연결된 결과를 다시 선택하세요.' })
    }
    for (const { job_id: key, field } of sources(node)) {
      wires++
      if (!deps.includes(key) || !d.nodes[key]?.api_binding?.outputs.includes(field))
        errors.push({ id: node.id, message: node.name + '의 이전 작업 결과 연결을 확인하세요.' })
    }
  }
  const ready = jobs.filter((j) => !refs.get(j.node.id)).map((j) => j.node.id)
  for (const key of ready)
    for (const id of downstream.get(key) || []) {
      refs.set(id, refs.get(id) - 1)
      if (!refs.get(id)) ready.push(id)
    }
  if (ready.length !== jobs.length)
    errors.push({
      id: jobs.find((j) => refs.get(j.node.id))?.node.id,
      message: '선행 작업이 순환합니다. 앞뒤 연결을 확인하세요.',
    })
  return { errors, wires, deps: [...downstream.values()].reduce((sum, v) => sum + v.length, 0) }
}
export function prepareDefinition(draft) {
  const def = structuredClone(draft)
  def.name = def.name.trim()
  outline(def).root.name = def.name
  return def
}
export function assertVersion(workflow, action) {
  if (
    !workflow ||
    workflow.id !== action.workflowId ||
    workflow.system_id !== action.systemId ||
    (action.version != null && action.version !== workflow.published_version)
  )
    throw Error('게시 상태가 변경되었습니다. 목록에서 절차를 다시 선택해 주세요.')
}
// The backend total already omits excluded jobs. A confirmed partial can
// release its dependants, but must remain distinct from a completed result.
export function canFinishRun(run, jobs) {
  return (
    !run.path?.unavailable &&
    !run.path?.current &&
    run.progress.remaining === 0 &&
    jobs.length > 0 &&
    jobs.every(({ node }) => {
      const job = run.jobs[node.id]
      return (
        job &&
        (['completed', 'excluded'].includes(job.status) ||
          job.partial_confirmed === true ||
          job.failure_handled === true)
      )
    })
  )
}

export function progressText(
  { completed, total, confirmed_partial = 0, excluded = 0, handled = 0 },
  other = 0,
) {
  if (total === 0 && excluded > 0) return '전체 ' + excluded + '개 제외'
  return [
    completed + ' / ' + (total - other) + ' 완료',
    other && '다른 경로 ' + other,
    confirmed_partial && '부분 확정 ' + confirmed_partial,
    handled && '실패 경로 ' + handled,
    excluded && '제외 ' + excluded,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function canStartAt(access, systemId, factoryId = '') {
  if (!access || !systemId || access.system_id !== systemId) return false
  return factoryId
    ? Array.isArray(access.factory_ids) && access.factory_ids.includes(factoryId)
    : access.system === true
}
export function availableJob(run, id) {
  const node = run.definition.nodes[id],
    job = run.jobs[id]
  if (!job || !node || job.status === 'excluded' || job.path_ready === false) return false
  const review =
    node.dependency_policy === 'all_resolved' && node.mode === 'ai' && node.result_block === 'ai_review'
  return requires(run.definition, node, run.jobs).every((key) => {
    const up = run.jobs[key]
    if (!up || up.reason === 'delivery_unconfigured') return false
    if (up.status === 'completed' || up.partial_confirmed || up.failure_handled) return true
    if (!review || up.result_stale || !up.current_attempt) return false
    const a = run.attempts.find((t) => t.id === up.current_attempt)
    if (!a || !['succeeded', 'partial', 'waiting_confirmation'].includes(a.status)) return false
    const required = (a.result?.items || []).filter((i) => i.required !== false).map((i) => i.id)
    return (required.length ? required : ['job']).every((k) =>
      up.decisions.some((d) => d.attempt_id === a.id && d.item_id === k),
    )
  })
}

// A saved prefix belongs only to its current attempt. Edited inputs and
// failed reads require an explicit restart from the first API.
export function nextReadId(job, links, attempt) {
  if (!job?.can_execute) return ''
  if (job.status === 'api_pending')
    return !job.result_stale && job.current_attempt === attempt?.id
      ? attempt?.result?.next_connection_id || ''
      : ''
  if (['pending', 'review_required', 'failed'].includes(job.status)) return links[0]?.id || ''
  return ''
}

/** Explicit one-shot reads only. Every pass rechecks the authoritative snapshot.
 * Only explicit graph controls may include already saved inputs and a paused API group.
 * Files, human steps, writes, retries and legacy DAGs stay interactive.
 */
export function readSequence(run, jobs, from, graph = false) {
  if (!run?.can_write || run.definition?.job_order !== 'sequential') return []
  const idx = jobs.findIndex((j) => j.node.id === from)
  if (idx < 0) return []
  const plan = []
  for (const { node, no } of jobs.slice(idx)) {
    const job = run.jobs[node.id]
    if (plan.length && job?.status === 'excluded') continue
    const paused = graph && job?.status === 'api_pending'
    const saved =
      graph && job?.missing_inputs?.length === 0 && node.inputs?.every((f) => f.type !== 'files')
    if (
      !job ||
      (!paused && job.status !== 'pending') ||
      !job.can_execute ||
      (!paused && job.current_attempt) ||
      job.result_stale ||
      node.mode !== 'tool' ||
      node.result_block !== 'human_confirm' ||
      !linksOf(node).length ||
      (node.inputs?.length && !saved) ||
      node.skills?.length ||
      node.api_binding ||
      node.condition ||
      job.permission_reason ||
      job.tool_connection_required
    )
      break
    if (!plan.length && !availableJob(run, node.id)) break
    if (
      plan.length &&
      requires(run.definition, node, run.jobs).some((id) => run.jobs[id]?.status === 'excluded')
    )
      break
    plan.push({ id: node.id, name: node.name, no, wait: node.human_confirmation !== false })
    if (node.human_confirmation !== false) break
  }
  return plan
}
