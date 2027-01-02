import { reviewSources } from '../reviewRefs.js'
import { appendNode, outline, newId } from './actions.js'
import { freshLink, selectFiles } from './connectionPlan.js'
import { put100, protectedStages } from './free100.js'
import { updateConnections } from './editConnections.js'
import { httpFileOutputs } from '../connections/fileInputs.js'
import {
  valueText,
  typed,
  match,
  compatibleFields,
  join,
  linksOf,
  labelOf,
  withLinks,
  withInputMapping,
  usedBy,
  pin,
  inputRefs,
  duplicateFiles,
  fileRefKey,
} from '../connections/plan.js'

export function appendCard(d, { stage = false, ref } = {}) {
  const { jobs, root } = outline(d)
  const tail = jobs.at(-1)?.node
  if (Object.keys(d.nodes).length + (!tail || stage ? 2 : 1) > 250)
    throw Error('등록 가능한 작업 수를 초과했습니다.')
  if (tail?.route?.mode === 'branch' || tail?.route?.judge)
    throw Error('전체 그래프에서 분기의 도착지를 먼저 정하세요.')
  if (tail && !stage && protectedStages(d).has(tail.parent))
    throw Error('보호된 단계입니다. 새 단계를 추가하세요.')
  let key
  if (!tail || stage) {
    const group = d.nodes[appendNode(d, root.id)]
    if (!tail) group.name = '기본 단계'
    key = group.children[0]
  } else key = appendNode(d, tail.parent)
  if (!d.name.trim()) d.name = '제목 없는 절차'
  const task = d.nodes[key]
  task.name = '새 작업'
  if (ref) task.flow_inputs = [ref]
  if (tail?.route) put100(tail, 'ok', key)
  if (!d.canvas100.entry) d.canvas100.entry = key
  d.canvas100.view = 'data'
  if (!tail) d.canvas100.flat = false
  return key
}

export function ports(call) {
  return [
    ...call.fields,
    ...httpFileOutputs(call.op)
      .filter((f) => call.l.file_outputs?.includes(f.path))
      .map((f) => ({ ...f, key: f.path })),
  ]
}
export const portRef = (step, call, field) => ({
  job_id: step.key,
  connection_id: call.l.id,
  field: field.key,
})
export function selectedFile114(files, selection) {
  if (!selection || !files?.length) return undefined
  try {
    return selectFiles(files, selection)[0]
  } catch {
    // A missing or ambiguous name will also be rejected at execution time.
    return undefined
  }
}
// Index both staged inputs and API bindings. A selected member does not consume the entire array.
export function outputReceivers114(p) {
  const key = (r) => JSON.stringify([r.job_id, r.connection_id, r.field])
  const index = new Map()
  for (const step of p.steps) {
    const refs = [...(step.node.flow_inputs || []), ...step.inputs.flatMap((a) => inputRefs(a.src))]
    for (const r of refs) {
      if (!r.job_id) continue
      const id = key(r)
      if (!index.has(id)) index.set(id, [])
      index.get(id).push({ step, selection: r.selection })
    }
  }
  return (from, call, field, files, member) => {
    const targets = new Set()
    for (const { step, selection } of index.get(key(portRef(from, call, field))) || []) {
      if (!selection) targets.add(step)
      else if (files?.[member] && selectedFile114(files, selection) === files[member]) targets.add(step)
    }
    return [...targets]
  }
}
export const isFile = (f) => f?.type === 'file' || f?.file99
export const sameRef = (a, b) =>
  a?.label === b?.label && a?.constant === b?.constant && fileRefKey(a || {}) === fileRefKey(b || {})
export function fieldFor(p, r) {
  if (r.label) return { label: r.label, type: 'string' }
  const c = p.byId.get(r.job_id)?.calls.find((c) => c.l.id === r.connection_id)
  return c && ports(c).find((f) => f.key === r.field)
}
export const displayRef = (p, r) => {
  if (r.label) return r.label + ' · ' + r.constant
  const s = r.selection
  return (
    (p.byId.get(r.job_id)?.no || '?') +
    ' ' +
    (labelOf(fieldFor(p, r)) || r.field) +
    (s ? (s.by === 'name' ? ' · ' + s.name : ' · ' + (s.index + 1) + '번째') : '')
  )
}
export function inputText(p, src, trial) {
  if (src?.join)
    return (
      '조합 · ' +
      src.join.map((r) => (r.job_id ? displayRef(p, r) : (r.constant ?? '직접 입력'))).join(src.separator)
    )
  if (src?.files || src?.result)
    return inputRefs(src)
      .map((r) => displayRef(p, r))
      .join(' + ')
  if (src?.shared) return '처음 입력한 값 사용'
  if (src?.table) return '입력 표 · ' + src.table.field
  if (trial?.length) return trial.map((f) => f.name).join(', ')
  if (src && Object.hasOwn(src, 'constant')) return '직접 입력 · ' + valueText(src.constant)
  return src?.input ? '값 입력' : '선택 안 함'
}
export function candidates(p, step) {
  return p.steps
    .slice(0, step.index)
    .filter((s) => !s.node.local_result && s.node.route?.mode !== 'end')
    .flatMap((s) => s.calls.flatMap((c) => ports(c).map((f) => portRef(s, c, f))))
}
export function accepts(p, op, param, ref) {
  if (ref.label)
    return !param.prior && param.in !== 'file' && match(typed(ref.constant, param.type), param.type)
  const f = fieldFor(p, ref)
  if (!f) return false
  if (param.in === 'file') return op.fileMode99 ? !!f.file99 : f.type === 'file' && !f.file99
  return !!compatibleFields({ fields: [f] }, param).length && !isFile(f)
}
export function bindRefs(
  p,
  step,
  op,
  param,
  refs,
  link = step.calls.find((c) => c.op?.id === op.id && c.op.version === op.version)?.l,
) {
  if (refs.length === 1 && refs[0].label && accepts(p, op, param, refs[0]))
    return { constant: typed(refs[0].constant, param.type) }
  if (
    !refs.length ||
    !refs.every((ref) => p.byId.get(ref.job_id)?.index < step.index && accepts(p, op, param, ref))
  )
    throw Error('앞 작업에서 형식이 맞는 산출물을 선택하세요.')
  if (param.in === 'file' && !op.fileMode99) {
    if (duplicateFiles(refs)) throw Error('같은 파일을 두 번 연결할 수 없습니다.')
    return { files: refs }
  }
  const ref = refs[0]
  const binding = join(ref, fieldFor(p, ref), param)
  // Files belong to one request. Scalar inputs must resolve to exactly one
  // row, while an array may still gather several rows into that request.
  if (
    binding.result.mode === 'each' &&
    (op.inputs.some((t) => t.in === 'file') || (link || op).file_outputs?.length)
  ) {
    binding.result.mode = 'one'
  }
  return binding
}

function removeUsed(node, refs) {
  if (!node.flow_inputs) return
  node.flow_inputs = node.flow_inputs.filter((r) => !refs.some((t) => sameRef(t, r)))
  if (!node.flow_inputs.length) delete node.flow_inputs
}
// Specialized AI, verdict and multiple-call jobs retain their own editor and confirmation policy.
export function canEditCard(node) {
  return (
    !node.api_binding &&
    linksOf(node).length <= 1 &&
    node.mode !== 'ai' &&
    (!node.result_block || ['human_confirm', 'checklist'].includes(node.result_block))
  )
}
export function cardCriterion(node) {
  return node.completion?.rule ?? node.rule ?? ''
}
export function setCardContent(node, instructions, rule) {
  node.instructions = instructions.trim()
  node.completion = { ...node.completion, rule: rule.trim() }
  delete node.rule
}
// Replacing a source used by another job leaves its shared/fallback input dangling.
export function reusedInput(p, src) {
  if (!src?.input || src.shared) return false
  return p.steps.some((s) =>
    s.inputs.some(
      ({ src: ref }) =>
        (ref?.shared && ref.input === src.input) || ref?.result?.fallback98?.input === src.input,
    ),
  )
}
export function setMapping(d, p, key, param, source) {
  const n = d.nodes[key]
  if (!canEditCard(n)) throw Error('기존 API는 전체 그래프에서 수정하세요.')
  const [link] = linksOf(n)
  if (!link || linksOf(n).length !== 1) throw Error('먼저 API를 연결하세요.')
  const old = link.inputs[param.name]
  if (reusedInput(p, old) && source?.input !== old.input)
    throw Error('다른 작업에서 이 최초 입력을 사용 중이에요. 해당 연결을 먼저 확인하세요.')
  const value = source || (param.required && !param.prior ? { input: newId('v') } : null)
  if (source) removeUsed(n, inputRefs(source))
  const updated = withInputMapping(link, param.name, value)
  updateConnections(n, withLinks(n, [updated]), p.ops)
}
export function compatibleService(p, step, op) {
  const matches = (api) => !!api && !!api.local === !!op.local
  return p.steps.every(
    (s) =>
      s.key === step.key ||
      ((!op.local || s.node.mode !== 'ai') &&
        (!s.node.api_binding || matches(pin(p.ops, s.node.api_binding))) &&
        s.calls.every((c) => matches(c.op))),
  )
}
export function connectCard(d, p, step, op, mappings = {}) {
  if (op && !compatibleService(p, step, op))
    throw Error('내장 데이터 조회는 외부 API 및 AI 작업과 다른 절차에 연결해 주세요.')
  const node = d.nodes[step.key]
  const [old] = linksOf(node)
  if (!canEditCard(node)) throw Error('기존 API는 전체 그래프에서 수정하세요.')
  if (old) {
    if (
      usedBy(node, old.id, p.steps).length ||
      p.steps.some((s) =>
        reviewSources(s.node).some((r) => r.job_id === node.id && r.connection_id === old.id),
      ) ||
      p.steps.some((s) => s.node.flow_inputs?.some((r) => r.job_id === node.id)) ||
      node.route?.mode === 'branch'
    )
      throw Error('다른 작업 또는 분기에서 사용 중입니다. 연결을 먼저 해제하세요.')
    updateConnections(node, withLinks(node, []), p.ops)
  }
  if (!op) return
  const link = freshLink(op, [])
  for (const param of op.inputs) {
    const refs = mappings[param.name]
    if (refs?.length) {
      if ((param.in !== 'file' && refs.length > 1) || refs.length > 3)
        throw Error('요청 항목에 연결한 결과 개수를 확인하세요.')
      link.inputs[param.name] = bindRefs(p, step, op, param, refs, link)
      removeUsed(node, refs)
    }
  }
  if (node.name === '새 작업' || node.name === step.calls[0]?.title) node.name = op.name.slice(0, 80)
  updateConnections(
    node,
    {
      ...withLinks(node, [link]),
      human_confirmation: !!(
        step.node.review_source ||
        step.node.instructions ||
        cardCriterion(step.node) ||
        step.node.human_confirmation
      ),
    },
    p.ops,
  )
}
