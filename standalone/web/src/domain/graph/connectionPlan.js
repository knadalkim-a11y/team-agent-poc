import { forLink } from './selection.js'
import { newId, blank, outline } from './actions.js'
import { appendWork } from './editConnections.js'
import {
  fileCallIssue,
  duplicateFiles,
  inputRefs,
  makeKey,
  sendsNull,
  typed,
  pin,
  linksOf,
  outputFields,
  readMethod,
  fixedFileCount,
  join,
  compatibleFields,
} from '../connections/plan.js'
import { argumentsFor, repeatPlan } from '../connections/preview.js'
import { wireValues, same, initialInputs114 } from '../connections/inputs.js'

export function fromStart(form, targetId) {
  const d = blank(form.system)
  Object.assign(d, { name: form.name, category: form.axis, job_order: 'sequential' })
  const tasks = form.stages.flatMap((s) => s.tasks)
  appendWork(
    d,
    form.stages.map((s) => ({
      name: s.name,
      jobs: s.tasks.map((t) => ({ name: t.name, instructions: t.note || '', rule: t.criterion || '' })),
    })),
    true,
  )
  const { jobs } = outline(d)
  let target = jobs[0].node.id
  jobs.forEach(({ node }, index) => {
    const t = tasks[index]
    if (t.id === targetId) target = node.id
    if (t.wanted?.length) node.requested_outputs = t.wanted
    node.human_confirmation = !!t.confirm
  })
  return { d, target }
}

export const keyOf = (r) => makeKey(r.job_id, r.connection_id)

// Search may suggest a similar field. Coverage always uses an exact label on a selected output.
export function coverage(node, model) {
  const selected = linksOf(node).flatMap((link) => {
    const call = model.calls.get(makeKey(node.id, link.id))
    const fields = outputFields(link, call?.op).map((f) => ({
      ...f,
      original: call?.op?.fields.find((p) => p.path === f.path)?.label,
      blank: !!call?.result?.items.some(
        ({ row }) => row[f.path] == null || String(row[f.path]).trim() === '',
      ),
    }))
    for (const file of call?.op?.file_outputs || []) {
      if (!link.file_outputs?.includes(file.path)) continue
      fields.push({
        ...file,
        original: file.label,
        label: link.output_labels?.[file.path] || file.label,
        blank: !!call.result && !call.result.files?.[file.path]?.length,
      })
    }
    return fields
  })
  const binding = node.api_binding
  if (binding && !node.api_connections) selected.push(...outputFields(binding, pin(model.ops, binding)))
  const manual = node.human_confirmation ? node.manual_outputs || [] : []
  const missing = [],
    partial = []
  for (const label of node.requested_outputs || []) {
    if (manual.includes(label)) continue
    const found = selected.filter((f) => same(label, f.label) || same(label, f.original))
    if (!found.length) missing.push(label)
    else if (found.every((f) => f.blank)) partial.push(label)
  }
  return { manual, missing, partial, gaps: [...missing, ...partial] }
}

export function freshLink(op, prior, forward) {
  const initial = initialInputs114(op.request_settings)
  const link = {
    id: newId('c'),
    operation_id: op.id,
    version: op.version,
    inputs: {},
    outputs: op.fields.map((f) => f.path),
    ...(op.file_outputs?.length ? { file_outputs: op.file_outputs.map((f) => f.path) } : {}),
    filters: [],
    match: 'all',
  }
  for (const p of op.inputs) {
    if (p.in === 'file') {
      // External file forwarding requires an explicit mapping.
      if (!op.fileMode99) {
        link.inputs[p.name] = { input: newId('v') }
        continue
      }
      const choices = prior.flatMap((s) =>
        compatibleFields(s, p)
          .filter((f) => !forward || (forward.field === f.path && keyOf(forward) === s.key))
          .map((f) => ({ s, f })),
      )
      link.inputs[p.name] =
        choices.length === 1 ? join(choices[0].s, choices[0].f, p, 'one') : { input: newId('v') }
      continue
    }
    // An explicit previous-result slot must be chosen in the editor. A trial value
    // cannot silently become a run prompt or an automatic match with another job.
    if (p.prior && !forward) continue
    const exact = prior.flatMap((src) =>
      compatibleFields(src, p)
        .filter(
          (f) =>
            (!forward || (forward.field === f.path && keyOf(forward) === src.key)) &&
            (same(p.wire_name || p.name, f.path.split('.').at(-1)) ||
              (!!p.label && same(p.label, f.label))),
        )
        .map((f) => [src, f]),
    )
    if (exact.length === 1 && (p.required || forward)) link.inputs[p.name] = join(...exact[0], p)
    else if (!p.prior && initial.get(p.name) !== undefined)
      link.inputs[p.name] = { constant: initial.get(p.name) }
    else if (p.required && !p.prior) link.inputs[p.name] = { input: newId('v') }
  }
  return link
}

// Only input values explicitly supplied for this trial reach the network.
// Trial replies are ephemeral, invalidated if any source, filter, selection or argument changes.
export function signature(link, lookup, trial = {}) {
  const sources = Object.values(link.inputs).flatMap((x) =>
    inputRefs(x).map((ref) => lookup(ref)?.stamp ?? null),
  )
  const { output_labels, label, ...contract } = link
  return JSON.stringify([contract, trial, sources])
}
export function plan(jobs, ops, records) {
  const calls = new Map(),
    results = new Map()
  const inputs = Object.create(null)
  const byId = new Map(jobs.map((j) => [j.node.id, j.node]))
  const lookup = (ref, target) =>
    forLink(results.get(keyOf(ref)), byId.get(ref.job_id), target, ref, {
      rows: (r) => results.get(keyOf(r))?.items?.map((i) => i.row),
      inputs,
    })
  let count = 0,
    uses = 0
  for (const step of jobs) {
    linksOf(step.node).forEach((l, index) => {
      const op = pin(ops, l)
      const key = makeKey(step.node.id, l.id)
      const record = records.get(key)
      const valid =
        record && record.signature === signature(l, (ref) => lookup(ref, step.node.id), record.trial)
      const result = valid ? record : null
      if (result) {
        // Trial arguments are indexed by HTTP parameter, while a branch
        // references the stable GSOP input. Ignore stale or unrelated trials.
        for (const arg of op?.inputs || []) {
          const id = l.inputs?.[arg.name]?.input
          if (id && arg.in !== 'file' && Object.hasOwn(record.trial || {}, arg.name)) {
            inputs[id] = typed(record.trial[arg.name], arg.type)
          }
        }
        results.set(key, result)
        count += result.requests.length
      }
      uses += Object.values(l.inputs).flatMap(inputRefs).length
      calls.set(key, { step, index, l, op, result })
    })
  }
  return { calls, results, steps: jobs, count, uses, lookup, ops }
}

export function selectFiles(files, selection) {
  if (!files?.length) throw Error('파일을 만드는 앞 작업을 먼저 실행하세요.')
  if (!selection) return files
  const found =
    selection.by === 'name'
      ? files.filter((f) => f.named && f.name === selection.name)
      : [files[selection.index]]
  if (found.length !== 1 || !found[0])
    throw Error('선택한 파일을 찾을 수 없거나 파일명이 중복됩니다. 파일을 다시 지정하세요.')
  return found
}

export function trialPlan(op, link, trial, lookup, remaining = 100, existing = false) {
  if (!readMethod(op)) throw Error('조회 API만 호출할 수 있습니다.')
  const problem = fileCallIssue(op, link)
  if (problem) throw Error(problem)
  const inputs = {}
  for (const p of op.inputs) {
    const v = link.inputs[p.name]
    if (!v && p.required) throw Error((p.label || p.name) + ' 값을 설정하세요.')
    if (!v) continue
    if (v.files) {
      const files = v.files.flatMap((ref) => selectFiles(lookup(ref)?.files?.[ref.field], ref.selection))
      if (duplicateFiles(v.files) || new Set(files.map((f) => f.id ?? f)).size !== files.length)
        throw Error('같은 파일을 두 번 전송할 수 없습니다.')
      if (files.length > 3 || (fixedFileCount(op) && fixedFileCount(op) !== files.length))
        throw Error('요청 파일 수를 확인하세요.')
      inputs[p.name] = { constant: files }
      continue
    }
    if (v.table || (p.in === 'file' && !op.fileMode99 && !v.input))
      throw Error('작업 설정을 적용한 후 실행할 때 파일을 선택하세요.')
    if (v.input) {
      if (p.in === 'file') {
        const files = trial[p.name]
        if (!files?.length) throw Error('파일을 첨부하세요.')
        const count = fixedFileCount(op)
        if (count && (files.length !== count || files.filter(Boolean).length !== count))
          throw Error('파일 ' + count + '개를 모두 첨부하세요.')
      }
      if (!sendsNull(p, trial[p.name]) && (trial[p.name] == null || trial[p.name] === '')) {
        if (!p.required) continue
        throw Error((p.label || p.name) + ' 값을 입력하세요.')
      }
      inputs[p.name] = { constant: trial[p.name] }
    } else if (v.result) {
      const data = lookup(v.result)
      if (!data) {
        const issue = Error('입력값을 제공하는 API를 먼저 호출하세요.')
        issue.waitingFor = v.result
        throw issue
      }
      const missing = data.items.findIndex((it) => !String(it.row[v.result.field] ?? '').trim())
      if (missing >= 0)
        throw Error(
          '앞 결과 ' +
            (missing + 1) +
            '행에 ' +
            (p.label || p.name) +
            ' 값이 비어 있습니다. 앞 작업에서 값이 있는 행만 선별하세요. 이 API는 호출하지 않았습니다.',
        )
      if (v.result.mode === 'one' && data.items.length > 1)
        throw Error('한 건만 보내려면 결과를 한 건으로 좁히세요.')
      inputs[p.name] = v
    } else inputs[p.name] = v
  }
  const groups = repeatPlan(link, lookup)
  if (groups?.unique < groups?.total && !link.per && !existing)
    throw Error('같은 입력이 있습니다. 조회 단위를 선택하세요.')
  const args = argumentsFor(inputs, lookup, remaining, link.per, op.inputs)
  return args.map((args, i) => ({
    values: wireValues(op.inputs, args),
    sourceIndexes: link.per === 'unique' ? groups?.groups[i]?.indexes : groups ? [i] : [],
  }))
}
