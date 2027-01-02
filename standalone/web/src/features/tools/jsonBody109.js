import { parsePayload109, type109 } from './payload109.js'
import { blocked108, invalid109 } from './safe109.js'

function problem(message) {
  throw invalid109(message, 'body')
}

const labelOf = (path) =>
  path
    .map((key, i) => {
      if (typeof key === 'number') return '[' + key + ']'
      if (/[."]/.test(key)) return '[' + JSON.stringify(key) + ']'
      return (i ? '.' : '') + key
    })
    .join('')

// Validate first, then walk the source tokens. Neither replacing selected leaves with
// null nor indenting a JSON string should round a large ID or reorder numeric keys.
export function readJson109(text, previous = [], nodes) {
  const data = parsePayload109(text)
  const whole = previous.find((p) => p.field?.whole_body)
  const rootFile = data === null && previous.some((p) => p.source === 'file' && !p.path.length)
  if (!whole && !rootFile && (data == null || typeof data !== 'object'))
    problem('JSON 객체 { } 또는 배열 [ ]을 입력하세요.')
  if (whole && data === undefined)
    return [{ ...whole, id: '[]', label: whole.field.wire_name, start: 0, end: 0, missing: true }]
  const tokens = /"(?:\\.|[^"\\])*"|[{}\[\]]|[^\s,:{}\[\]"]+/g
  const prior = new Map(previous.map((p) => [JSON.stringify(p.path), p]))
  const rows = []
  function visit(token, path, member = token.index) {
    const raw = token[0]
    const id = JSON.stringify(path)
    const old = prior.get(id)
    const start = rows.length
    if (raw === '{') {
      const seen = new Set()
      for (let k = tokens.exec(text); k[0] !== '}'; k = tokens.exec(text)) {
        const key = JSON.parse(k[0])
        if (seen.has(key)) problem('같은 객체에 중복된 항목 이름이 있습니다. ' + key)
        seen.add(key)
        visit(tokens.exec(text), [...path, key], k.index)
      }
    } else if (raw === '[') {
      let index = 0
      for (let v = tokens.exec(text); v[0] !== ']'; v = tokens.exec(text)) visit(v, [...path, index++])
    }
    // Spec fields also need container spans to distinguish absent parents
    // from empty or explicitly null parents, and to insert optional members.
    nodes?.set(id, { member, start: token.index, end: tokens.lastIndex, raw })
    // An object/array declared as one input must stay one value. Walk its
    // children first so duplicate keys are still rejected at every depth.
    if (raw === '{' || raw === '[') {
      if (!old?.field && old?.type !== 'array') return
      rows.length = start
    }
    const literal = text.slice(token.index, tokens.lastIndex)
    const value = JSON.parse(literal)
    // A whole-number sample such as 0 is also valid for a decimal input. Keep
    // the binding when replacing a trial value or reopening a saved template.
    const type = old?.type === 'number' && typeof value === 'number' ? 'number' : type109(value)
    const retain =
      old &&
      (old.field ||
        old.source === 'file' ||
        type === old.type ||
        !old.type ||
        (old.type === 'integer' && type === 'number') ||
        (old.missing && (value == null || value === '')))
    const row = {
      path,
      id,
      raw: literal,
      value,
      type,
      label: labelOf(path) || old?.field?.wire_name,
      start: token.index,
      end: tokens.lastIndex,
      source: 'fixed',
    }
    if (retain) {
      row.source = old.source
      row.input = old.input
      row.alias = old.alias
      if (old.field) {
        // A mistyped trial value must never become a stored constant.
        row.field = old.field
        row.type = old.field.type
        row.missing =
          (typeof value === 'string' && !value.trim()) ||
          (value === null && !old.field.constraints?.nullable)
      } else if (old.missing && (value == null || value === '')) {
        row.type = old.type
        row.missing = true
      }
    }
    rows.push(row)
  }
  visit(tokens.exec(text), [])
  return rows
}

export function links109(rows) {
  return rows
    .filter((row) => row.source !== 'fixed')
    .map(({ path, source, type, alias, input, missing, field }) => ({
      path,
      source,
      type,
      alias,
      input,
      missing,
      ...(field && { field }),
    }))
}

const arrayShape = (path) => JSON.stringify(path.map((key) => (typeof key === 'number' ? null : key)))
// Bindings address individual array positions. Extend a repeated schema when the
// author pastes a longer list, without sharing an input id or storing a shifted trial value.
function syncSpecRows(field, rows) {
  const known = new Map(field.specRows.map((s) => [JSON.stringify(s.path), s]))
  const templates = new Map(field.specRows.map((s) => [arrayShape(s.path), s]))
  const sources = new Map(
    field.links.filter((l) => l.path.some(Number.isInteger)).map((l) => [arrayShape(l.path), l.source]),
  )
  const slots = new Set(rows.map((r) => r.id))
  const links = field.links.filter(
    (l) =>
      known.has(JSON.stringify(l.path)) && (l.source !== 'file' || slots.has(JSON.stringify(l.path))),
  )
  const bound = new Set(links.map((l) => JSON.stringify(l.path)))
  let previous
  const added = []
  for (const row of rows) {
    const shape = arrayShape(row.path)
    if (known.has(row.id)) {
      const spec = known.get(row.id)
      if (spec.file && !bound.has(row.id) && row.value === null) {
        links.push({ path: row.path, type: 'string', source: 'file' })
        continue
      }
      if (spec.inferred && (row.value !== null || !bound.has(row.id)))
        known.set(row.id, { ...spec, type: row.type })
      // Mixed fixed/dynamic positions can change meaning after a raw insert or reorder.
      // Require an explicit choice before a moved value can be persisted as a constant.
      if (sources.has(shape) && !bound.has(row.id)) {
        if (!previous) {
          previous = new Map()
          try {
            for (const old of readJson109(field.value)) previous.set(old.id, old.raw)
          } catch {
            // The previous keystroke may have left an incomplete document.
          }
        }
        if (previous.get(row.id) !== row.raw)
          links.push({ path: row.path, type: row.type, source: 'review' })
      }
      continue
    }
    const template = templates.get(shape)
    if (template && row.path.some(Number.isInteger)) {
      const { required, inferred, nullable, optionalParents, nullableParents, hasDefault } = template
      added.push({
        path: row.path,
        required,
        type: inferred ? row.type : template.type,
        inferred,
        nullable,
        hasDefault,
        optionalParents: optionalParents?.map((p) => row.path.slice(0, p.length)),
        nullableParents: nullableParents?.map((p) => row.path.slice(0, p.length)),
        ...(template.file ? { file: true } : {}),
        ...(template.fileObject ? { fileObject: true } : {}),
        ...(template.mediaType ? { mediaType: template.mediaType } : {}),
        ...(template.mediaTypes ? { mediaTypes: template.mediaTypes } : {}),
        ...(template.fileCount ? { fileCount: template.fileCount } : {}),
      })
      row.source = sources.get(shape) || (template.file ? 'file' : row.source)
    }
    links.push(...links109([row]))
  }
  return { specRows: [...known.values(), ...added], links }
}

// Preserve the last valid connections while the author is editing incomplete JSON.
export function editJson109(f, value) {
  const next = { ...f, value }
  try {
    const rows = readJson109(value, f.links)
    if (f.specRows) Object.assign(next, syncSpecRows(f, rows))
    else {
      next.links = links109(rows)
      // Keep a named input when its key temporarily disappears in the raw editor.
      for (const link of f.links || [])
        if (link.field && !rows.some((row) => row.id === JSON.stringify(link.path))) next.links.push(link)
    }
  } catch {
    /* The editor shows the parse issue when a binding or call is attempted. */
  }
  return next
}

function replace(text, rows, toLiteral) {
  let result = '',
    pos = 0
  for (const row of rows) {
    result += text.slice(pos, row.start) + toLiteral(row)
    pos = row.end
  }
  return result + text.slice(pos)
}

export function importJson109({ value, specRows }) {
  // A nullable example is still a trial input unless the example itself is null.
  const nullable = specRows.some((s) => s.nullable && s.required)
  const nulls = new Set(
    nullable && value
      ? readJson109(value)
          .filter((r) => r.value === null)
          .map((r) => r.id)
      : [],
  )
  const links = specRows
    .filter(
      (s) =>
        (s.file || (s.required && !s.hasDefault)) &&
        !s.omitted &&
        s.type !== 'null' &&
        !(s.nullable && nulls.has(JSON.stringify(s.path))),
    )
    .map(({ path, type, file }) => ({ path, type, source: file ? 'file' : 'user' }))
  // A generated 0 or false is not an example supplied by the API owner.
  const placeholders = new Set(
    specRows
      .filter((r) => r.placeholder && !r.omitted && r.type !== 'string')
      .map((s) => JSON.stringify(s.path)),
  )
  if (placeholders.size && value) {
    const rows = readJson109(value).filter((r) => placeholders.has(r.id))
    value = replace(value, rows, () => 'null')
  }
  return { value, specRows, links }
}

// The actual JSON remains authoritative, including newly added keys, order and literal precision.
// Metadata contains typed paths, so a property "a.b" is different from a nested a.b.
export function fieldRows109(field) {
  const nodes = new Map()
  const rows = readJson109(field.value, field.links, nodes)
  const byPath = new Map(rows.map((r) => [r.id, r]))
  const sources = new Map(field.links.map((l) => [JSON.stringify(l.path), l]))
  const result = []
  for (const spec of field.specRows) {
    const { path, optionalParents = [], nullableParents = [] } = spec
    // Null replaces the whole container. Keep its literal, without exposing
    // or binding descendants until the author supplies an object or array.
    if (nullableParents.some((p) => nodes.get(JSON.stringify(p))?.raw === 'null')) continue
    const id = JSON.stringify(path)
    const row = byPath.get(id)
    byPath.delete(id)
    const absentParent = optionalParents.some((p) => !nodes.has(JSON.stringify(p)))
    const member = spec.fileObject ? path.slice(0, -1) : path
    if (absentParent && spec.fileCount && member.at(-1) > 0) continue
    if (spec.fileObject && nodes.has(JSON.stringify(member))) {
      // Restoring an omitted object in the raw editor must not turn a pasted
      // file into a fixed literal that is saved and sent without an attachment.
      if (row?.raw !== 'null' || sources.get(id)?.source !== 'file')
        problem(labelOf(path) + ' 파일 위치에는 JSON 원문에서 null을 입력하세요.')
      const metadata = spec.savedSlot
        ? [spec.savedSlot.name_path, spec.savedSlot.type_path].filter(Boolean)
        : [
            [...member, 'name'],
            [...member, 'contentType'],
          ]
      for (const target of metadata) {
        const sibling = JSON.stringify(target)
        if (byPath.get(sibling)?.raw !== 'null' || sources.has(sibling))
          problem(labelOf(target) + ' 항목은 전송할 때 채웁니다. 원문에서 null로 두세요.')
        byPath.delete(sibling)
      }
    }
    const required = spec.required && !absentParent
    const source = sources.get(id)
    if (!row && nodes.has(id)) {
      if (spec.inferred && !source) continue
      problem(labelOf(path) + '의 자료형을 확인하세요.')
    }
    if (!row && spec.inferred && spec.required == null) continue
    // Removing an array element in the raw editor removes all its child inputs.
    if (
      !row &&
      !absentParent &&
      path.some((k, i) => typeof k === 'number' && !nodes.has(JSON.stringify(path.slice(0, i + 1))))
    )
      continue
    // Examples suggest a control, not a schema restriction. Keep a trial slot
    // editable when its value is cleared instead of converting it to fixed null.
    const type =
      spec.inferred && row && row.value !== null
        ? row.type
        : (spec.type ?? source?.type ?? row?.type ?? 'string')
    result.push({
      ...row,
      path,
      id,
      label: labelOf(member) || '파일 원본',
      ...(spec.fileObject ? { fileObject: true } : {}),
      ...(spec.savedSlot ? { savedSlot: spec.savedSlot } : {}),
      ...(spec.customFile ? { customFile: true } : {}),
      ...(spec.mediaType ? { mediaType: spec.mediaType } : {}),
      ...(spec.mediaTypes ? { mediaTypes: spec.mediaTypes } : {}),
      type,
      inferred: spec.inferred,
      ...(spec.contract114 ? { contract114: true } : {}),
      ...(spec.base64 ? { base64: true } : {}),
      ...(spec.itemType ? { itemType: spec.itemType } : {}),
      ...(spec.workflowDefault !== undefined && { workflowDefault: spec.workflowDefault }),
      required,
      source:
        source?.source ||
        (spec.file && required && !row
          ? 'file'
          : required && !row && !spec.hasDefault
            ? 'user'
            : 'fixed'),
      ...(spec.file ? { file: true } : {}),
      ...(spec.fileCount ? { fileCount: spec.fileCount } : {}),
      alias: source?.alias ?? spec.title,
      input: source?.input,
      nullable: spec.nullable,
      optionalParents,
      nullableParents,
      conditional: spec.required && (absentParent || (spec.contract114 && optionalParents.length > 0)),
      absent: !row,
      missing: !row || (row.value === null && type !== 'null' && !(spec.nullable && !source)),
      initial:
        spec.initial ??
        (spec.placeholder || spec.value === undefined ? undefined : JSON.stringify(spec.value)),
    })
  }
  return [...result, ...byPath.values()]
}

function addMember(text, path, raw) {
  const nodes = new Map()
  readJson109(text, [], nodes)
  for (let i = 0; i < path.length; i++) {
    const parent = nodes.get(JSON.stringify(path.slice(0, i)))
    if (nodes.has(JSON.stringify(path.slice(0, i + 1)))) continue
    if (parent?.raw !== '{' || typeof path[i] !== 'string')
      problem(labelOf(path) + '의 상위 구조를 JSON 원문에서 확인하세요.')
    for (let n = path.length - 1; n > i; n--) {
      const k = path[n]
      if (typeof k === 'number' && k !== 0) problem('배열 항목은 JSON 원문에서 추가하세요.')
      raw = k === 0 ? '[' + raw + ']' : '{' + JSON.stringify(k) + ':' + raw + '}'
    }
    const end = parent.end - 1
    const comma = text.slice(parent.start + 1, end).trim() ? ',' : ''
    return text.slice(0, end) + comma + JSON.stringify(path[i]) + ':' + raw + text.slice(end)
  }
}

function omitMember(text, row) {
  const nodes = new Map()
  readJson109(text, [], nodes)
  const { member, end } = nodes.get(row.id)
  const before = text.slice(0, member),
    after = text.slice(end)
  return /^\s*,/.test(after)
    ? before + after.replace(/^\s*,\s*/, '')
    : before.replace(/,\s*$/, '') + after
}

export function changeField109(field, row, patch) {
  const member = row.fileObject ? row.path.slice(0, -1) : row.path
  const container = row.fileCount ? member.slice(0, -1) : member
  if (Object.hasOwn(patch, 'mediaType')) {
    if (!row.mediaTypes?.includes(patch.mediaType))
      problem(row.label + ' 파일 형식을 명세서와 맞춰 주세요.')
    // Keep the order of the linked slots and their selected trial files unchanged.
    const specRows = field.specRows.map((s) =>
      JSON.stringify(s.path) === row.id ? { ...s, mediaType: patch.mediaType } : s,
    )
    return { ...field, specRows }
  }
  if (patch.removeFile && row.customFile) {
    const keep = (entry) => entry.path[0] !== container[0]
    return {
      ...field,
      value: row.absent ? field.value : omitMember(field.value, { id: JSON.stringify(container) }),
      links: field.links.filter(keep),
      specRows: field.specRows.filter(keep),
    }
  }
  const empty = row.fileObject ? { name: null, contentType: null, contentBase64: null } : null
  if ((row.fileCount || row.fileObject) && row.absent && patch.source === 'file') {
    const raw = JSON.stringify(row.fileCount ? Array(Math.min(3, row.fileCount.min)).fill(empty) : empty)
    return editJson109(field, addMember(field.value, container, raw))
  }
  if ((row.fileCount || row.fileObject) && patch.source === 'omit') {
    return editJson109(field, omitMember(field.value, { id: JSON.stringify(container) }))
  }
  if (patch.fileCount) {
    if (patch.fileCount < row.fileCount?.min || patch.fileCount > row.fileCount?.max)
      problem(row.label + ' 파일 수를 명세서와 맞춰 주세요.')
    const nodes = new Map()
    readJson109(field.value, field.links, nodes)
    const parent = nodes.get(JSON.stringify(container))
    const array = JSON.parse(field.value.slice(parent.start, parent.end))
    if (
      !Array.isArray(array) ||
      !array.every((item) => JSON.stringify(item) === JSON.stringify(empty)) ||
      ![1, 2, 3].includes(patch.fileCount)
    )
      problem('파일 배열의 항목을 확인하세요.')
    const next = replace(field.value, [parent], () => JSON.stringify(Array(patch.fileCount).fill(empty)))
    return editJson109(field, next)
  }
  if (patch.source === 'file') patch = { ...patch, raw: 'null' }
  else if (row.source === 'file' && patch.source && patch.source !== 'omit')
    patch = { ...patch, raw: '""' }
  const next = { ...row, ...patch }
  let value = field.value
  let specRows = field.specRows
  if (
    patch.contract114 &&
    ['user', 'prior'].includes(patch.source) &&
    (row.absent || row.source === 'fixed')
  ) {
    specRows = specRows?.map((s) => (JSON.stringify(s.path) === row.id ? { ...s, contract114: true } : s))
  }
  if (next.source === 'omit') {
    value = row.optionalParents?.length
      ? omitInputs114(value, [jsonFieldMetadata(row)])
      : omitMember(value, row)
    // Keep explicitly fixed values in this draft only. Never turn a trial into a fallback.
    if (row.source === 'fixed')
      specRows = specRows.map((s) =>
        JSON.stringify(s.path) === row.id ? { ...s, initial: row.raw, type: row.type } : s,
      )
  } else if (row.absent || Object.hasOwn(patch, 'raw')) {
    const raw = patch.raw ?? row.initial ?? (row.type === 'string' ? '""' : 'null')
    value = row.absent ? addMember(value, row.path, raw) : replace(value, [row], () => raw)
  }
  const links = field.links.filter((l) => JSON.stringify(l.path) !== row.id)
  if (next.source !== 'omit') links.push(...links109([{ ...next, missing: false }]))
  readJson109(value, links)
  return { ...field, value, links, specRows }
}

// Drop an optional object only if all its contents were omitted. Keep
// explicit empty containers, nulls and array indices. Work on token spans
// so unrelated large integer literals survive the request preview.
function omitInputs114(text, missing) {
  if (!missing.length) return text
  const removals = new Map(missing.map((r) => [JSON.stringify(r.path), r.path]))
  const parents = new Map()
  for (const row of missing) {
    for (const n of row.optional_parents || []) {
      const path = row.path.slice(0, n)
      if (typeof path.at(-1) === 'string') parents.set(JSON.stringify(path), path)
    }
  }
  if (parents.size) {
    const nodes = new Map()
    readJson109(text, [], nodes)
    const empty = new Map(removals)
    const children = new Map()
    for (const [id, node] of nodes) {
      const path = JSON.parse(id)
      const descendants = children.get(id)
      if (node.raw === '{' && descendants?.every((key) => empty.has(key))) {
        empty.set(id, path)
        if (parents.has(id)) removals.set(id, path)
      }
      const parent = JSON.stringify(path.slice(0, -1))
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent).push(id)
    }
  }
  for (const [id, path] of removals) {
    if (!path.some((_, i) => removals.has(JSON.stringify(path.slice(0, i)))))
      text = omitMember(text, { id })
  }
  return text
}

export function renderJson109({ json, bindings = [], json_fields = [] }, values, inputs = []) {
  if (!bindings.length) return json
  const lookup = new Map(bindings.map((b) => [JSON.stringify(b.path), b.input]))
  const result = replace(
    json,
    readJson109(json).filter((row) => lookup.has(row.id)),
    (row) => JSON.stringify(values[lookup.get(row.id)] ?? null),
  )
  const optional = new Set(inputs.filter((p) => p.required === false).map((p) => p.name))
  const fields = new Map(json_fields.map((f) => [JSON.stringify(f.path), f]))
  const missing = bindings.filter((b) => optional.has(b.input) && !Object.hasOwn(values, b.input))
  return omitInputs114(
    result,
    missing.map((b) => fields.get(JSON.stringify(b.path)) || b),
  )
}

export function jsonFilePreview109(text, slots, files, parts) {
  if (!slots.length) return text
  const lookup = new Map()
  slots.forEach(({ path, name_path, type_path }, i) => {
    const name = files?.[i]?.name
    const display = name && !blocked108(name) ? name : ''
    lookup.set(JSON.stringify(path), display ? '[Base64 · ' + display + ']' : '[파일 내용 생략]')
    if (name_path && display) lookup.set(JSON.stringify(name_path), display)
    if (type_path && parts?.[i]?.content_type)
      lookup.set(JSON.stringify(type_path), parts[i].content_type)
  })
  const links = slots.map(({ path }) => ({ path, source: 'file' }))
  const rows = readJson109(text, links).filter((row) => lookup.has(row.id))
  return replace(text, rows, (row) => JSON.stringify(lookup.get(row.id)))
}

const missingTrial = (value) => value == null || (typeof value === 'string' && !value.trim())

export const optionalInput114 = (row) =>
  !!row.contract114 &&
  typeof row.path.at(-1) === 'string' &&
  (row.required === false || (row.optionalParents?.length > 0 && !row.path.some(Number.isInteger)))

export function newSlot109(inputs, values, field, value, index) {
  const label = field.alias?.trim() || field.label || field.key
  if (!label || label.length > 180 || blocked108(label)) problem('인증 정보 없이 표시 이름을 입력하세요.')
  const optional = optionalInput114(field)
  if (missingTrial(value) && !optional) problem(label + '에 이번 시험에 쓸 값을 입력하세요.')
  if (
    field.base64 &&
    !(
      typeof value === 'string' ||
      (Array.isArray(value) && value.every((v) => typeof v === 'string')) ||
      (optional && value == null)
    )
  )
    problem(label + '의 Base64 입력에는 문자 또는 문자 배열을 사용하세요.')
  if (typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value))
    problem(label + '의 값이 너무 큽니다. 정확한 숫자를 보내려면 고정값으로 두세요.')
  let name = field.input || 'form109_' + (index ?? inputs.length + 1)
  while (inputs.some((p) => p.name === name || p.wire_name === name)) name += '_'
  inputs.push({
    name,
    wire_name: name,
    in: 'body',
    type:
      optional && missingTrial(value)
        ? field.type
        : field.type === 'number' && typeof value === 'number'
          ? 'number'
          : type109(value),
    required: !optional,
    ...(field.base64 && { base64: true }),
    ...(field.itemType && field.type === 'array' && { constraints: { items: { type: field.itemType } } }),
    label,
    ...(field.source === 'prior' ? { prior: true } : {}),
  })
  if (!missingTrial(value)) values[name] = value
  return name
}

function jsonFieldMetadata({
  path,
  required,
  optionalParents,
  nullableParents,
  inferred,
  nullable,
  type,
  workflowDefault,
  source,
  base64,
}) {
  const saved = { path, required }
  if (workflowDefault !== undefined && source === 'user' && !base64 && !inferred)
    saved.initial = workflowDefault
  if (optionalParents?.length) saved.optional_parents = optionalParents.map((p) => p.length)
  if (nullableParents?.length) saved.nullable_parents = nullableParents.map((p) => p.length)
  if (!inferred) saved[nullable ? 'nullable_type' : 'schema_type'] = type
  return saved
}

export function bindJson109(f, inputs, values, limit) {
  if (f.value.length > limit) problem('JSON을 ' + limit.toLocaleString('ko-KR') + '자 이내로 입력하세요.')
  const fields = f.specRows ? fieldRows109(f) : readJson109(f.value, f.links)
  if (f.specRows) {
    if (fields.filter((r) => r.source === 'file' && !r.absent).length > 3)
      problem('파일은 최대 3개까지 보낼 수 있습니다.')
    // An empty array has no visible file row, so validate the original array paths.
    let body
    for (const spec of f.specRows) {
      const { fileCount } = spec
      const path = spec.fileObject ? spec.path.slice(0, -1) : spec.path
      if (!fileCount || path.at(-1) !== 0) continue
      body ??= JSON.parse(f.value)
      const at = (prefix) => prefix.reduce((obj, key) => obj?.[key], body)
      if (
        spec.optionalParents?.some((prefix) => at(prefix) === undefined) ||
        spec.nullableParents?.some((prefix) => at(prefix) === null)
      )
        continue
      const array = at(path.slice(0, -1))
      if (!Array.isArray(array) || array.length < fileCount.min || array.length > fileCount.max)
        problem(labelOf(path) + ' 파일 수를 명세서와 맞춰 주세요.')
    }
    for (const r of fields) {
      if (r.absent && !r.required) continue
      if (r.source === 'file') {
        if (r.absent || r.value !== null)
          problem(r.label + ' 파일 위치에는 JSON 원문에서 null을 입력하세요.')
        continue
      }
      if (r.source === 'review') problem(r.label + ' 값의 출처를 항목별 입력에서 다시 선택하세요.')
      if (r.nullable && r.value === null && r.source === 'fixed') continue
      if (!r.absent && optionalInput114(r) && r.source !== 'fixed' && missingTrial(r.value)) continue
      // Required means present. Only dynamic inputs need a nonblank trial value.
      if (r.missing || (r.source !== 'fixed' && missingTrial(r.value)))
        problem(
          r.label + (r.source === 'fixed' ? ' 값을 입력하세요.' : '에 이번 시험에 쓸 값을 입력하세요.'),
        )
      // An integer token can be sent exactly as written. Dynamic values still
      // pass through newSlot109, which rejects unsafe JavaScript integers.
      if (r.type === 'integer' && /^-?\d+$/.test(r.raw)) continue
      if (
        !r.inferred &&
        r.type !== type109(r.value) &&
        !(r.type === 'number' && typeof r.value === 'number')
      )
        problem(r.label + '의 자료형을 확인하세요.')
    }
  }
  const rows = fields
    .filter((row) => !row.absent && row.source !== 'fixed' && row.source !== 'file')
    .sort((a, b) => a.start - b.start)
  const bindings = rows.map((row) => {
    const input = newSlot109(inputs, values, row, row.missing ? null : row.value)
    return { path: row.path, input }
  })
  return {
    json: replace(f.value, rows, () => 'null'),
    ...(f.specRows
      ? {
          json_fields: fields.filter((r) => !r.absent && r.required != null).map(jsonFieldMetadata),
        }
      : {}),
    ...(bindings.length ? { bindings } : {}),
  }
}

export function restoreLinks109(settings, inputs) {
  const links = (settings.bindings || []).map(({ path, input }) => {
    const slot = inputs.find((p) => p.name === input)
    return {
      path,
      input,
      source: slot?.prior ? 'prior' : 'user',
      alias: slot?.label,
      type: slot?.type,
      missing: true,
    }
  })
  for (const { path } of settings.json_files || []) links.push({ path, source: 'file', type: 'string' })
  return links
}
export function indentParams(text) {
  // Older direct tools may have a scalar JSON body. It has no editable paths,
  // but the request inspector can still show its original literal.
  const raw = text.trim()
  if (raw && !raw.startsWith('{') && !raw.startsWith('[')) {
    parsePayload109(text)
    return raw
  }
  readJson109(text)
  const tokens = text.match(/"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s,:{}\[\]"]+/g)
  let depth = 0,
    result = ''
  const line = () => '\n' + '  '.repeat(depth)
  tokens.forEach((part, i) => {
    if (part === '{' || part === '[') {
      result += part
      if (!['}', ']'].includes(tokens[i + 1])) {
        depth++
        result += line()
      }
    } else if (part === '}' || part === ']') {
      if (!['{', '['].includes(tokens[i - 1])) {
        depth--
        result += line()
      }
      result += part
    } else if (part === ',') result += ',' + line()
    else if (part === ':') result += ': '
    else result += part
  })
  return result
}

// The registry and the advanced JSON editor edit the same document. Use token
// boundaries so editing one row cannot round an unrelated numeric identifier.
export function changeMember114(field, key, next, options = {}) {
  const text = field.value.trim() || '{}'
  const nodes = new Map()
  const rows = readJson109(text, field.links, nodes)
  if (nodes.get('[]')?.raw !== '{') problem('항목을 추가하려면 JSON 객체를 입력하세요.')
  const old = nodes.get(JSON.stringify([key]))
  const specRows = field.specRows || rows.map(({ path, type }) => ({ path, type, inferred: true }))
  if (
    next &&
    next !== key &&
    (nodes.has(JSON.stringify([next])) || specRows.some((s) => s.path[0] === next))
  )
    problem('이미 사용 중인 항목 키입니다.')
  const keep = (r) => r.path[0] !== key
  if (!next)
    return {
      ...field,
      value: old ? omitMember(text, { id: JSON.stringify([key]) }) : text,
      links: (field.links || []).filter(keep),
      specRows: specRows.filter(keep),
    }
  const rename = (r) =>
    keep(r)
      ? r
      : {
          ...r,
          path: [next, ...r.path.slice(1)],
          ...(r.optionalParents && {
            optionalParents: r.optionalParents.map((p) => [next, ...p.slice(1)]),
          }),
        }
  if (options.file) {
    const value =
      old && key !== next
        ? text.slice(0, old.member) + JSON.stringify(next) + ':' + text.slice(old.start)
        : text
    return {
      ...field,
      value,
      links: field.links.map(rename),
      specRows: specRows.map((r) =>
        keep(r)
          ? r
          : {
              ...rename(r),
              mediaType: options.mediaType,
              required: options.required,
              ...(r.fileCount && { optionalParents: options.required ? [] : [[next]] }),
            },
      ),
    }
  }
  const raw =
    options.reset || !old ? (options.type === 'string' ? '""' : 'null') : text.slice(old.start, old.end)
  const value =
    options.source === 'omit'
      ? text
      : old
        ? text.slice(0, old.member) + JSON.stringify(next) + ':' + raw + text.slice(old.end)
        : addMember(text, [next], raw)
  const prior = (field.links || []).find((l) => !keep(l))
  const spec = specRows.find((r) => !keep(r))
  const path = [next]
  const entry = {
    ...spec,
    ...(options.reset || key !== next ? { workflowDefault: undefined } : {}),
    path,
    nullable: options.type !== 'array' && spec?.nullable,
    type: options.type,
    required: options.required,
    inferred: false,
    contract114: true,
    base64: options.base64,
    itemType: options.itemType,
  }
  const link = {
    ...prior,
    path,
    type: options.type,
    alias: options.label,
    source: prior?.source === 'prior' ? 'prior' : 'user',
  }
  const replaceEntry = (entries, r) =>
    entries.some((v) => !keep(v)) ? entries.map((v) => (keep(v) ? v : r)) : [...entries, r]
  return {
    ...field,
    value,
    links:
      options.source === 'fixed' || options.source === 'omit'
        ? (field.links || []).filter(keep)
        : replaceEntry(field.links || [], link),
    specRows: replaceEntry(specRows, entry),
  }
}

// Work on literal spans in the preview only. Neither a trial argument nor the
// registered template should contain the preview's Base64 representation.
export function previewJson114(field, encode) {
  if (!field.specRows?.some((s) => s.base64 || optionalInput114(s))) return field.value
  const rows = fieldRows109(field).filter((r) => !r.absent && ['user', 'prior'].includes(r.source))
  const omit = rows.filter((r) => optionalInput114(r) && missingTrial(r.value))
  const encoded = rows.filter((r) => r.base64 && !missingTrial(r.value)).sort((a, b) => a.start - b.start)
  const text = replace(field.value, encoded, (r) =>
    JSON.stringify(Array.isArray(r.value) ? r.value.map(encode) : encode(r.value)),
  )
  return omitInputs114(text, omit.map(jsonFieldMetadata))
}
