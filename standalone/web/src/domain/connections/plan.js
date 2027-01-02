import { meaningError } from '../outcomes.js'
import { workflowFiles, workflowOutputs } from './workflowOperation.js'
// A connection identifies one use of an immutable API. The same version can be used
// more than once. Edges never depend on the position or on the Korean display name.
export const fileAnalysis = (op) => op?.method === 'POST' && op.inputs?.some((f) => f.in === 'file')
// Older multipart tools repeat one field up to a limit chosen in the procedure.
export const fixedFileCount = (op) =>
  op?.request_settings?.body_type === 'binary' ? 1 : op?.request_settings?.file_parts?.length
export const readMethod = (op) =>
  !!(op?.method === 'POST' && op?.read_only_post === true) ||
  fileAnalysis(op) ||
  ['GET', 'HEAD', 'OPTIONS'].includes(op?.method)
export const linksOf = (node) => node?.api_connections || []
export const pin = (catalog, link) =>
  catalog.find((a) => a.id === link.operation_id && a.version === link.version)
export const makeKey = (job, id) => JSON.stringify([job, id])
export const valueRefs = (src) =>
  Array.isArray(src?.join) ? src.join.filter((part) => part?.job_id) : src?.result ? [src.result] : []
export const inputRefs = (src) => src?.files || valueRefs(src)
export const fileRefKey = ({ job_id, connection_id, field, selection }) =>
  JSON.stringify([
    job_id,
    connection_id,
    field,
    selection?.by,
    selection?.by === 'name' ? selection.name : selection?.index,
  ])
export const duplicateFiles = (refs) => new Set(refs.map(fileRefKey)).size !== refs.length
export const external = (node) =>
  linksOf(node).flatMap((c) =>
    Object.values(c.inputs).flatMap((v) => inputRefs(v).filter((r) => r.job_id !== node.id)),
  )
export const labelOf = (f) => f?.label || f?.name || f?.path || ''
export const connName = (link, op) => link.label || op?.name || 'API 확인 필요'
export const valueText = (v) =>
  v === false
    ? '아니요'
    : v === true
      ? '예'
      : v == null
        ? '—'
        : Array.isArray(v)
          ? v
              .map((x) =>
                (x?.file99 || x?.sha256) && x?.id && x?.name
                  ? x.name
                  : typeof x === 'object' && x != null
                    ? JSON.stringify(x)
                    : String(x),
              )
              .join(', ')
          : typeof v === 'object'
            ? JSON.stringify(v)
            : String(v)
const numeric = (type) => ['integer', 'number'].includes(type)
export const isCompatible = (type, target) =>
  type === target ||
  (type === 'integer' && target === 'number') ||
  (type === 'date' && target === 'string')
export const match = (value, type) =>
  numeric(type)
    ? typeof value === 'number' &&
      Number.isFinite(value) &&
      (type !== 'integer' || Number.isSafeInteger(value))
    : type === 'array'
      ? Array.isArray(value)
      : type === 'object'
        ? !!value && typeof value === 'object' && !Array.isArray(value)
        : type === 'date'
          ? typeof value === 'string' && !!value
          : typeof value === type && (type !== 'string' || !!value.trim())
export function typed(value, type) {
  if (value == null || (typeof value === 'string' && !value.trim())) return ''
  if (numeric(type)) return Number.isFinite(Number(value)) ? Number(value) : value
  if (type === 'boolean')
    return value === 'true' || value === true ? true : value === 'false' || value === false ? false : ''
  if (type === 'array' || type === 'object') {
    if (typeof value === 'object') return value
    try {
      return JSON.parse(value)
    } catch {
      return value
    }
  }
  return String(value)
}
export const filterOps = (t) => ({
  ...(numeric(t) || t === 'date' ? { gte: '이상', gt: '초과', lte: '이하', lt: '미만' } : {}),
  eq: '같음',
  neq: '다름',
  ...(t === 'string' ? { contains: '포함' } : {}),
  empty: '값 없음',
  exists: '값 있음',
})
export const needsValue = (op) => !['empty', 'exists'].includes(op)
export function matches(row, rule) {
  const a = row[rule.field],
    b = rule.other ? row[rule.other] : rule.value
  if (rule.op === 'empty') return a == null || a === ''
  if (rule.op === 'exists') return a != null && a !== ''
  if (a == null || b == null) return false
  switch (rule.op) {
    case 'gte':
      return a >= b
    case 'gt':
      return a > b
    case 'lte':
      return a <= b
    case 'lt':
      return a < b
    case 'eq':
      return a === b
    case 'neq':
      return a !== b
    case 'contains':
      return String(a).toLowerCase().includes(String(b).toLowerCase())
    default:
      return false
  }
}
export function screened(link, row) {
  return (
    !link.filters?.length ||
    (link.match === 'any'
      ? link.filters.some((r) => matches(row, r))
      : link.filters.every((r) => matches(row, r)))
  )
}
export function outputFields(link, op) {
  return link.outputs.flatMap((path) => {
    const field = op?.fields.find((f) => f.path === path && !f.workflow_hidden)
    if (!field) return []
    return [link.output_labels?.[path] ? { ...field, label: link.output_labels[path] } : field]
  })
}
function sourceDetails({ node, no, link, index, op }, local) {
  const name = connName(link, op)
  return {
    job_id: node.id,
    connection_id: link.id,
    key: makeKey(node.id, link.id),
    no,
    local,
    position: index + 1,
    name,
    title: (local ? '현재 작업' : no + ' ' + node.name) + ' · ' + (index + 1) + '. ' + name,
    fields: outputFields(link, op),
    files: workflowFiles(op).filter((f) => link.file_outputs?.includes(f.path)),
  }
}
const publishes = (node) => !node.local_result && node.route?.mode !== 'end'

// The picker needs every eligible field; the workflow summary and validation
// only need the sources already chosen. They must agree on previous vs local.
export function sourcesFor(previous, node, index, catalog) {
  const locals = linksOf(node).slice(0, index)
  return [
    ...previous.filter((s) => publishes(s.node)),
    { node: { ...node, api_connections: locals }, local: true },
  ].flatMap(({ node, local, no }) =>
    linksOf(node).flatMap((link, index) => {
      const op = pin(catalog, link)
      return op ? [sourceDetails({ node, no, link, index, op }, local)] : []
    }),
  )
}

function selectedSources(inputs, previous, sameJob, id) {
  const sources = []
  const resolved = new Set()
  for (const ref of Object.values(inputs || {}).flatMap(inputRefs)) {
    if (!ref) continue
    const local = ref.job_id === id
    const known = local ? sameJob : previous.get(ref.job_id)
    const source = known?.get(ref.connection_id)
    if (!source || resolved.has(source)) continue
    resolved.add(source)
    sources.push(
      local ? sourceDetails({ ...source, no: undefined }, true) : sourceDetails(source, source.local),
    )
  }
  return sources
}

// Index calls in execution order. Insert the current call only after resolving
// its inputs. A local result stays available inside its own job only.
export function connectionRows(steps, catalog) {
  const previous = new Map()
  return steps.map(({ node, no, local }) => {
    const links = linksOf(node)
    if (!links.length) return []
    const sameJob = new Map()
    const rows = links.map((link, index) => {
      const op = pin(catalog, link)
      const sources = selectedSources(link.inputs, previous, sameJob, node.id)
      if (op && !sameJob.has(link.id)) sameJob.set(link.id, { node, no, local, link, index, op })
      return { link, op, sources }
    })
    if (publishes(node)) previous.set(node.id, sameJob)
    return rows
  })
}
export const sourceFor = (sources, ref) =>
  sources.find((s) => s.job_id === ref?.job_id && s.connection_id === ref.connection_id)
export const joinSeparators = [' · ', ', ', ' ', '\n', '']
export const canJoinField = (f) =>
  !f?.file99 && ['string', 'number', 'integer', 'boolean'].includes(f?.type)

// A join always supplies one string. Repeating and batching belong only to
// ordinary result references, even when the other inputs of this call repeat.
export function joinIssue(p, src, sources) {
  const hint = labelOf(p)
  if (p?.type !== 'string' || p.in === 'file') return '문자열 입력에만 텍스트를 합칠 수 있습니다.'
  if (!Array.isArray(src.join) || !src.join.length || src.join.length > 8)
    return hint + '에 합칠 값을 1~8개 선택하세요.'
  if (Object.keys(src).length !== 2 || !joinSeparators.includes(src.separator))
    return hint + '의 텍스트 조합과 구분자를 확인하세요.'
  const seen = new Set()
  for (const part of src.join) {
    if (!part || typeof part !== 'object') return hint + '에 합칠 값을 확인하세요.'
    let key
    if (Object.hasOwn(part, 'constant')) {
      if (
        Object.keys(part).length !== 1 ||
        !match(part.constant, 'string') ||
        Array.from(part.constant).length > 1000
      )
        return hint + '에 직접 입력한 텍스트를 확인하세요. 1~1,000자까지 입력할 수 있습니다.'
      key = JSON.stringify(part.constant)
    } else {
      const ref = [part.job_id, part.connection_id, part.field]
      if (
        Object.keys(part).length !== 3 ||
        !ref.every((v) => match(v, 'string')) ||
        part.field.startsWith('@file/')
      )
        return hint + '에 합칠 앞 작업의 결과를 다시 선택하세요.'
      if (sources) {
        const field = sourceFor(sources, part)?.fields.find((f) => f.path === part.field)
        if (!canJoinField(field))
          return hint + '에 합칠 앞 작업의 문자, 숫자 또는 참·거짓 값을 선택하세요.'
      }
      key = JSON.stringify(ref)
    }
    if (seen.has(key)) return hint + '에 같은 값을 두 번 연결할 수 없습니다.'
    seen.add(key)
  }
  return ''
}
export function compatibleFields(s, target) {
  return (s?.fields || []).filter((f) =>
    target.in === 'file'
      ? !!f.file99
      : !f.file99 &&
        (isCompatible(f.type, target.type) ||
          (target.type === 'array' && !['object', 'array'].includes(f.type))),
  )
}
export function suggested(sources, p) {
  // Never connect by keyword. Offer an exact, typed field only on explicit selection.
  for (const source of [...sources].reverse()) {
    const matches = compatibleFields(source, p).filter(
      (f) => f.path === p.name || (f.label && f.label === p.label),
    )
    if (matches.length === 1) return { source, field: matches[0] }
  }
  return null
}
export function join(source, field, target, mode) {
  return {
    result: {
      job_id: source.job_id,
      connection_id: source.connection_id,
      field: field.path,
      mode:
        mode ||
        (target.in === 'file'
          ? 'one'
          : target.type === 'array' && field.type !== 'array'
            ? 'batch'
            : 'each'),
    },
  }
}
export function newLink(op, id) {
  const inputs = {}
  for (const param of op.inputs) {
    if (param.prior) continue
    if (param.in === 'file') {
      // The catalog permits one required file part per call.
      inputs[param.name] = { input: 'file-' + id }
      continue
    }
    const value = typed(param.value, param.type)
    if (match(value, param.type)) inputs[param.name] = { constant: value }
    else if (param.required) inputs[param.name] = { constant: '' }
  }
  return {
    id,
    operation_id: op.id,
    version: op.version,
    inputs,
    ...workflowOutputs(op),
    filters: [],
    match: 'all',
  }
}
// Only an explicit null in a nullable JSON body is a value. A missing
// input, a blank form field and an unavailable upstream result stay distinct.
export const nullableBody = (p) => p?.in === 'body' && p.constraints?.nullable === true
export const sendsNull = (p, value) => value === null && nullableBody(p)

// A required property inside an optional requestBody is required only
// when another field actually selects that body.
export function bodyRequirement(fields, values) {
  if (!fields.some((p) => p.in === 'body' && Object.hasOwn(values, p.name))) return ''
  const missing = fields.find((p) => p.required_with_body && !Object.hasOwn(values, p.name))
  return missing ? '본문을 보낼 때 필요한 값입니다 · ' + (missing.label || missing.name) : ''
}

// Both the graph and the card editor must clear an old row/unique
// policy when a change removes or replaces the iteration source.
export function withInputMapping(link, name, value) {
  const previous = link.inputs[name]
  const next = { ...link, inputs: { ...link.inputs, [name]: value } }
  if (!value) delete next.inputs[name]
  if (!Object.values(next.inputs).some((x) => (x.result || x.table)?.mode === 'each')) delete next.per
  else if (value?.table?.mode === 'each' && !next.per) next.per = 'unique'
  else if (previous?.result?.mode === 'each' || value?.result?.mode === 'each') delete next.per
  return next
}

export function fileCallIssue(op, link) {
  if (link.file_outputs?.length && link.filters?.length)
    return '파일을 받는 조회에는 결과 선별을 적용할 수 없습니다.'
  if (
    (link.file_outputs?.length || fileAnalysis(op)) &&
    Object.values(link.inputs).some((v) => (v.result || v.table)?.mode === 'each')
  )
    return '파일을 주고받는 요청은 반복할 수 없습니다. 한 건 또는 목록 전체를 선택하세요.'
  return ''
}
export function validateLink(link, op, sources) {
  if (!op) return '연결한 API 버전을 찾을 수 없습니다. API를 다시 선택하세요.'
  if (!readMethod(op)) return '변경 요청은 별도 작업으로 등록하고 전송 전에 확인하세요.'
  const fields = op.fields.filter((f) => !f.workflow_hidden && link.outputs.includes(f.path))
  if (fields.length !== link.outputs.length) return 'API에서 사용할 결과를 다시 선택하세요.'
  if (link.file_outputs?.length) {
    const files = workflowFiles(op).filter((f) => link.file_outputs.includes(f.path))
    if (files.length !== link.file_outputs.length) return 'API에서 받을 파일을 다시 선택하세요.'
  }
  if (Object.keys(link.inputs).some((k) => !op.inputs.find((p) => p.name === k)))
    return 'API 입력 항목을 확인하세요.'
  const issue = fileCallIssue(op, link) || bodyRequirement(op.inputs, link.inputs)
  if (issue) return issue
  let group = ''
  for (const p of op.inputs) {
    const source = link.inputs[p.name]
    if (!source && !p.required) continue
    const hint = labelOf(p)
    if (!source) return hint + ' 값을 설정하세요.'
    if (Object.hasOwn(source, 'join')) {
      const error = joinIssue(p, source, sources || [])
      if (error) return error
      continue
    }
    if (source.files) {
      if (p.in !== 'file' || op.fileMode99 || !source.files.length || source.files.length > 3)
        return hint + '의 파일 연결을 확인하세요.'
      if (duplicateFiles(source.files)) return hint + '에 같은 파일을 두 번 연결할 수 없습니다.'
      for (const ref of source.files) {
        const file = sourceFor(sources, ref)?.files?.find((f) => f.path === ref.field)
        if (!file || (ref.selection && !file.array) || (ref.selection?.by === 'name' && !file.has_name))
          return hint + '에 사용할 앞 작업 파일을 다시 선택하세요.'
      }
      continue
    }
    if (p.in === 'file' && !source.input && (!op.fileMode99 || !source.result))
      return '원본 파일은 수행할 때 첨부하세요.'
    if (source.table) {
      const table = source.table
      if (
        !table.input ||
        !table.field ||
        !['one', 'batch', 'each'].includes(table.mode) ||
        (table.mode === 'batch') !== (p.type === 'array')
      )
        return hint + '에 사용할 표의 열을 확인하세요.'
      if (table.mode === 'each') {
        if (group && group !== table.input) return '같은 표의 열끼리 반복할 수 있습니다.'
        group = table.input
      }
    } else if (source.result) {
      const ref = source.result,
        s = sourceFor(sources, ref),
        f = s?.fields.find((x) => x.path === ref.field)
      if (!f) return hint + '에 사용할 앞선 API 결과를 다시 선택하세요.'
      if (p.in === 'file' && (!f.file99 || ref.mode !== 'one'))
        return hint + '에 사용할 결과 파일 한 개를 선택하세요.'
      if (p.in !== 'file' && f.file99) return '파일을 받을 수 있는 API 항목을 선택하세요.'
      if (meaningError(p, f)) return meaningError(p, f)
      if (
        !['one', 'each', 'batch'].includes(ref.mode) ||
        (ref.mode === 'batch'
          ? p.type !== 'array' || ['object', 'array'].includes(f.type)
          : !isCompatible(f.type, p.type))
      )
        return hint + '에 맞는 결과 항목을 선택하세요.'
      if (ref.mode === 'each') {
        if (group && group !== s.key)
          return '반복할 입력은 같은 목록에서 선택하세요. 다른 목록은 한 건만 전달할 수 있습니다.'
        group = s.key
      }
    } else if (!source.input && !sendsNull(p, source.constant) && !match(source.constant, p.type))
      return hint + ' 값을 확인하세요.'
  }
  for (const rule of link.filters || []) {
    const f = fields.find((f) => f.path === rule.field)
    if (!f || !Object.hasOwn(filterOps(f.type), rule.op)) return '선별 조건의 결과 항목을 확인하세요.'
    if (
      needsValue(rule.op) &&
      (rule.other
        ? !fields.find((t) => t.path === rule.other && isCompatible(t.type, f.type))
        : !match(rule.value, f.type))
    )
      return labelOf(f) + ' 조건을 확인하세요.'
  }
  return ''
}
export function firstIssue(rows) {
  for (const [i, { link, op, sources }] of rows.entries()) {
    const error = validateLink(link, op, sources)
    if (error) return i + 1 + '번 API · ' + error
  }
  return ''
}
export function connectionSummary(link, op, sources) {
  if (!op) return '권한과 API 버전을 확인하세요.'
  const inputs = op.inputs.flatMap((p) => {
    const src = link.inputs[p.name]
    if (!src) return []
    if (Array.isArray(src.join)) {
      const names = src.join.map((r) => {
        if (!r?.job_id) return '직접 입력'
        const s = sourceFor(sources, r)
        return (
          (s?.no || '?') +
          ' 작업 · ' +
          (labelOf(s?.fields.find((f) => f.path === r.field)) || '결과 다시 선택')
        )
      })
      return [labelOf(p) + ' 텍스트 조합 · ' + names.join(' + ')]
    }
    if (src.result) {
      const s = sourceFor(sources, src.result),
        field = s?.fields.find((f) => f.path === src.result.field)
      return [
        s && field
          ? (s.local ? '' : s.no + ' 작업 · ') +
            s.position +
            '번 ' +
            s.name +
            ' → ' +
            labelOf(field) +
            ({ each: link.per === 'unique' ? '별 한 번' : '별', one: ' 1건', batch: ' 목록' }[
              src.result.mode
            ] || '')
          : '결과 다시 선택',
      ]
    }
    if (src.files)
      return src.files.map((r) => {
        const s = sourceFor(sources, r)
        return (s?.no || '?') + ' 작업 · ' + labelOf(s?.files?.find((f) => f.path === r.field))
      })
    if (src.table) return [labelOf(p) + ' · 엑셀/CSV']
    if (src.shared) return [labelOf(p) + ' · 처음 입력한 값 사용']
    if (src.input) return [labelOf(p) + (p.in === 'file' ? ' · 원본 파일' : ' 직접 입력')]
    if (sendsNull(p, src.constant)) return [labelOf(p) + ' · null 보내기']
    return [
      labelOf(p) === '최근 일수'
        ? '최근 ' + valueText(src.constant) + '일'
        : labelOf(p) === '공장' && String(src.constant).endsWith('공장')
          ? valueText(src.constant)
          : labelOf(p) + ' ' + valueText(src.constant),
    ]
  })
  const conditions = (link.filters || []).map((r) => {
    const f = op.fields.find((f) => f.path === r.field)
    if (f && !r.other && (r.op === 'eq' || r.op === 'neq')) {
      const value = valueText(r.value)
      return labelOf(f) + ' ‘' + value + (r.op === 'eq' ? '’만 선택' : '’ 제외')
    }
    return [
      labelOf(f),
      needsValue(r.op)
        ? r.other
          ? labelOf(op.fields.find((q) => q.path === r.other))
          : valueText(r.value)
        : '',
      filterOps(f?.type)[r.op],
    ]
      .filter(Boolean)
      .join(' ')
  })
  return (
    [...inputs, conditions.join(link.match === 'any' ? ' 또는 ' : ' · ')].filter(Boolean).join(' · ') ||
    '입력 없이 한 번 조회'
  )
}
export function withLinks(node, links) {
  // Manual jobs retain their instructions, criteria and hand-authored prerequisites.
  const previous = node.connection_deps || []
  const deps = (node.deps || []).filter((id) => !previous.includes(id))
  const added = [
    ...new Set(
      external({ ...node, api_connections: links })
        .map((r) => r.job_id)
        .filter((id) => !deps.includes(id)),
    ),
  ]
  return {
    api_connections: links,
    connection_deps: added,
    deps: [...deps, ...added],
    human_confirmation: !links.length || node.human_confirmation !== false,
  }
}
export function usedBy(node, id, steps) {
  return steps.flatMap(({ node: consumer, no }) =>
    linksOf(consumer).flatMap((link, index) =>
      Object.values(link.inputs).some((src) =>
        inputRefs(src).some((r) => r.job_id === node.id && r.connection_id === id),
      )
        ? [no + ' 작업 ' + (index + 1) + '번 API']
        : [],
    ),
  )
}
