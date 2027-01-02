import { runInputType, appendNode, outline, newId } from './actions.js'
import { workflowOperation } from '../connections/workflowOperation.js'
import {
  readMethod,
  fixedFileCount,
  linksOf,
  pin,
  newLink,
  firstIssue,
  connectionRows,
  withLinks,
  external,
} from '../connections/plan.js'

// "단계<TAB>작업<TAB>수행 내용<TAB>완료 기준", ordinary numbered lists,
// and pasted spreadsheet blocks share one parser. Never guess a binding.
export function parseWork(text) {
  const stages = []
  let name = '업무 진행'
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || /^단계(명| 이름)?\t작업(명| 이름)?(\t|$)/.test(line)) continue
    const group = line.match(/^\[([^\]]+)\]$/) || line.match(/^#{1,3}\s+(.+)/)
    if (group) {
      name = group[1].trim() || '업무 진행'
      continue
    }
    let title = line.replace(/^([-*•·]\s+|\d+[.)]\s+)/, '').trim(),
      instructions = '',
      rule = ''
    if (raw.includes('\t')) {
      const parts = raw.split('\t').map((v) => v.trim())
      name = parts[0] || name
      title = parts[1]
      instructions = parts[2] || ''
      rule = parts[3] || ''
    }
    if (!title) continue
    if (stages.at(-1)?.name !== name) stages.push({ name, jobs: [] })
    stages.at(-1).jobs.push({ name: title, instructions, rule })
  }
  return stages
}
export function appendWork(def, stages, replaceEmpty = false) {
  const { root } = outline(def)
  if (replaceEmpty) {
    for (const id of root.children) {
      for (const key of def.nodes[id].children) delete def.nodes[key]
      delete def.nodes[id]
    }
    root.children = []
  }
  let first
  for (const stage of stages) {
    const id = appendNode(def, root.id)
    def.nodes[id].name = stage.name
    stage.jobs.forEach(({ name, instructions, rule }, i) => {
      const key = i ? appendNode(def, id) : def.nodes[id].children[0]
      first ??= key
      Object.assign(def.nodes[key], { name, instructions, ...(rule ? { completion: { rule } } : {}) })
    })
  }
  return first
}
export function catalogForEditor(catalog, contracts) {
  const ops = catalog?.apis || [],
    services = new Map((catalog?.services || []).map((s) => [s.id, s.name]))
  const current = ops
    .filter((a) => a.can_use && a.state === 'active')
    .map((a) => ({ ...a, service: services.get(a.service_id) || a.service, selectable: !a.fileMode99 }))
  const pinned = [...(contracts?.values() || [])]
    .filter((old) => !current.some((a) => a.id === old.id && a.version === old.version))
    .map((a) => ({ ...a, selectable: false }))
  return [...current, ...pinned].map(workflowOperation)
}
// Local ID examples are suggestions. A declared enum (or an actual choice field)
// must never silently become free text.
export function suggestedId(field) {
  return (
    field?.type === 'string' &&
    !field.enum?.length &&
    !!field.options?.length &&
    [field.label, field.name].some((v) => /(?:^id$|\sID$|_id$|Id$|ID$|식별자$)/.test(v || ''))
  )
}
// Compare identities, not just counts. A pre-existing chain can be edited, reordered
// or shortened, but never extended, recreated on another job or mixed with a binding.
function checkLinks(node, links, binding) {
  if (!links.length) return
  if (
    binding ||
    (links.length > 1 &&
      (new Set(links.map((l) => l.id)).size !== links.length ||
        links.some(
          (l) => !linksOf(node).some((old) => old.id === l.id && old.operation_id === l.operation_id),
        )))
  )
    throw Error('한 작업에는 API를 하나만 연결할 수 있습니다. 다른 API는 새 작업에 연결하세요.')
}
export function checkApiChanges(previous, next) {
  for (const node of Object.values(next.nodes)) {
    if (node.type === 'j') checkLinks(previous.nodes[node.id], linksOf(node), node.api_binding)
  }
}
export function updateConnections(node, change, catalog) {
  if (change.api_connections || change.api_binding)
    checkLinks(node, change.api_connections || linksOf(node), change.api_binding || node.api_binding)
  Object.assign(node, change)
  if (!change.api_connections) return
  const links = linksOf(node)
  const keep = (node.inputs || []).filter((f) => !f.source?.api_connection_id)
  const tables = new Map()
  if (!links.length) {
    if (node.route?.mode === 'branch' && !node.route.judge) delete node.route
    if (node.route) {
      // A manual job still has its next step or two verdict destinations.
      node.route = { ...node.route }
      for (const key of ['connection_id', 'emptyMode', 'empty', 'fail']) delete node.route[key]
    }
    delete node.local_result
    delete node.api_connections
    delete node.connection_deps
    node.inputs = keep
    node.mode = 'human'
    node.human_confirmation = true
    node.result_block = node.confirmation_items?.length ? 'checklist' : 'human_confirm'
    return
  }
  if (node.route?.judge || node.confirmation_items?.length || node.confirmation_note_required)
    node.human_confirmation = true
  if (node.route?.judge && !links.some((l) => l.id === node.route.connection_id))
    Object.assign(node.route, {
      connection_id: links.at(-1).id,
      fail: '',
      empty: '',
      emptyMode: 'verify',
    })
  if (node.route?.mode === 'next' && !node.route.connection_id)
    Object.assign(node.route, { connection_id: links.at(-1).id, empty: '', fail: '' })
  node.mode = 'tool'
  node.result_block = 'human_confirm'
  const generated = links.flatMap((link, i) => {
    const op = pin(catalog, link)
    return (op?.inputs || []).flatMap((p) => {
      if (link.inputs[p.name]?.shared) return []
      const id = link.inputs[p.name]?.input
      const table = link.inputs[p.name]?.table
      if (table) {
        if (keep.some((f) => f.id === table.input)) return []
        if (!tables.has(table.input))
          tables.set(table.input, {
            id: table.input,
            name: (link.label || op.name) + ' · 엑셀 또는 CSV',
            type: 'list',
            scope: 'run',
            required: true,
            columns: [],
            source: { api_operation_id: op.id, api_connection_id: link.id },
          })
        tables.get(table.input).columns.push({
          key: table.field,
          label: p.label || p.name,
          type: p.type === 'array' ? 'string' : p.type,
        })
        return []
      }
      if (p.in === 'file' && id) {
        if (keep.some((f) => f.id === id)) return []
        const existing = node.inputs?.find(
          (f) => f.id === id && f.type === 'files' && f.purpose === 'analysis',
        )
        const count = fixedFileCount(op)
        if (existing) return [count ? { ...existing, max_files: count } : existing]
        return [
          {
            id,
            name: p.label || '첨부 파일',
            type: 'files',
            scope: 'run',
            purpose: 'analysis',
            extensions: op.fileMode99 ? p.extensions || ['xlsx', 'csv'] : ['*'],
            max_files: count || 1,
            required: true,
            source: { api_operation_id: op.id, api_connection_id: link.id },
          },
        ]
      }
      const prior = id && node.inputs?.find((f) => f.id === id)
      const style = link.inputs[p.name]?.inputStyle
      if (
        id &&
        !keep.some((f) => f.id === id) &&
        suggestedId(p) &&
        (style || prior?.type || 'text') === 'text'
      ) {
        return [
          {
            id,
            name: p.label || p.name,
            type: 'text',
            scope: 'run',
            required: p.required !== false,
            ...(op.local && link.inputs[p.name]?.initialExample === true
              ? { example: p.options[0].id }
              : prior?.type === 'text' && link.inputs[p.name]?.initialExample == null
                ? { example: prior.example, quick99: prior.quick99, blank99: prior.blank99 }
                : { blank99: true }),
            source: { api_operation_id: op.id, api_connection_id: link.id },
          },
        ]
      }
      const choice = node.inputs?.find(
        (f) =>
          f.id === id &&
          f.type === 'single' &&
          p.type === 'string' &&
          f.source?.api_operation_id === op.id &&
          f.source?.api_connection_id === link.id,
      )
      if (choice) return [choice]
      return !id || keep.some((f) => f.id === id)
        ? []
        : [
            {
              id,
              name: p.label || p.name,
              ...runInputType(p),
              scope: 'run',
              required: p.required !== false,
              source: { api_operation_id: op.id, api_connection_id: link.id },
            },
          ]
    })
  })
  const initial = [...keep, ...generated, ...tables.values()]
  // Use a source qualifier only where several prompts share the same name.
  node.inputs = initial.map((f) => {
    const i = links.findIndex((l) => l.id === f.source?.api_connection_id)
    if (i < 0 || !f.name || !initial.some((other) => other !== f && other.name === f.name)) return f
    return {
      ...f,
      name: i + 1 + '번 ' + (links[i].label || pin(catalog, links[i])?.name || 'API') + ' · ' + f.name,
    }
  })
}
export function attachFirst(node, op, used = []) {
  const link = newLink(op, newId('link'))
  for (const field of op.inputs)
    if (!field.prior && (field.required || used.includes(field.name)))
      link.inputs[field.name] = { input: newId('v') }
  updateConnections(node, withLinks(node, [link]), [op])
}
// Keep the existing single-binding contract on older publications, writes, lists
// with per-row decisions, and tools with a retry policy. Conversion is explicit.
export function canConvert(node, steps, catalog) {
  const prior = node.api_binding
  if (
    !prior ||
    !readMethod(pin(catalog, prior)) ||
    node.read_retry ||
    node.skills?.length ||
    !['human_confirm', 'list_confirm'].includes(node.result_block)
  )
    return false
  if (Object.values(prior.inputs).some((src) => src.result || src.context)) return false
  return !steps.some(
    ({ node: n }) =>
      Object.values(n.api_binding?.inputs || {}).some((src) => src.result?.job_id === node.id) ||
      external(n).some((r) => r.job_id === node.id),
  )
}
export function convert(node, catalog) {
  const link = { ...node.api_binding, id: newId('link'), filters: [], match: 'all' }
  delete node.api_binding
  delete node.api_generated_deps
  for (const f of node.inputs || [])
    if (f.source?.api_operation_id === link.operation_id) f.source.api_connection_id = link.id
  updateConnections(node, withLinks(node, [link]), catalog)
}
export function issuesFor(steps, ops) {
  const issues = []
  let localSource,
    hasExternal = false
  const chains = connectionRows(steps, ops)
  for (const [i, { node }] of steps.entries()) {
    const calls = chains[i]
    if (node.mode === 'ai') hasExternal = true
    for (const { op } of node.api_binding ? [{ op: pin(ops, node.api_binding) }] : calls) {
      if (op?.local) localSource ??= node
      else if (op) hasExternal = true
    }
    if (!calls.length) continue
    const message = firstIssue(calls)
    if (message) issues.push({ id: node.id, message: node.name + ' · ' + message })
  }
  if (localSource && hasExternal)
    issues.push({
      id: localSource.id,
      message:
        localSource.name + ' · 내장 데이터 조회는 외부 API 및 AI 작업과 다른 절차에 연결해 주세요.',
    })
  return issues
}
