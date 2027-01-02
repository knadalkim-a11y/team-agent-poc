import { bodyPatch109, format109 } from './bodyDraft109.js'
import { changeField109, fieldRows109, readJson109 } from './jsonBody109.js'
import { blocked108, blockText106 } from './safe109.js'

export function withVisibility115(field, include) {
  if (include === undefined || include === (field.workflow_hidden !== true)) return field
  const { workflow_hidden, ...rest } = field
  return include ? rest : { ...rest, workflow_hidden: true }
}

export const inputText115 = (f) =>
  f.absent || f.missing || f.value == null ? '' : typeof f.value === 'string' ? f.value : f.raw

// A user typing a new schema title must not introduce a missing optional
// member into the request. Titles stay on the link and its draft descriptor.
export function jsonValue115(doc, row, patch) {
  const f = row.field
  const matches = (l) => JSON.stringify(l.path) === f.id
  if ('label' in patch) {
    const links = doc.links?.map((l) => (matches(l) ? { ...l, alias: patch.label } : l))
    const specRows = doc.specRows?.map((s) => (matches(s) ? { ...s, title: patch.label } : s))
    return { ...doc, links, specRows, aliases115: { ...doc.aliases115, [f.id]: patch.label } }
  }
  if (patch.source) {
    const change = { source: patch.source, contract114: true, alias: row.label }
    if (patch.source === 'fixed' && (f.absent || f.source !== 'fixed')) {
      // Never convert a trial value into a persisted constant.
      change.raw = JSON.stringify(f.workflowDefault ?? (f.type === 'string' ? '' : null))
    }
    const next = changeField109(doc, f, change)
    if (row.label && row.label !== row.key) next.aliases115 = { ...doc.aliases115, [f.id]: row.label }
    return next
  }
  const value = patch.value
  if (blocked108(value)) throw Error(blockText106)
  const raw = f.type === 'string' ? JSON.stringify(value) : value.trim() || 'null'
  if (f.type !== 'string' && raw !== 'null') {
    let test
    try {
      test = JSON.parse(raw)
    } catch {
      throw Error('입력한 값의 자료형을 확인하세요.')
    }
    if (
      f.type === 'array'
        ? !Array.isArray(test)
        : f.type === 'integer'
          ? !Number.isInteger(test)
          : typeof test !== f.type
    )
      throw Error('입력한 값의 자료형을 확인하세요.')
  }
  return changeField109(doc, f, { raw })
}

export function changeEntry115(draft, row, patch) {
  const { entry, key } = row
  const input = entry.input || {
    in: entry.type,
    wire_name: key,
    name: key,
    type: 'string',
    required: row.required,
    label: row.label,
  }
  if ('label' in patch) {
    const field = entry.added ? 'query114' : 'addressInputs'
    const entries = draft[field] || []
    const rename = { ...input, label: patch.label }
    return {
      [field]: entries.some((p) => p.wire_name === key && p.in === entry.type)
        ? entries.map((p) => (p.wire_name === key && p.in === entry.type ? rename : p))
        : [...entries, rename],
    }
  }
  if ('value' in patch) {
    if (blocked108(patch.value)) throw Error(blockText106)
    if (!entry.added && !entry.variable && !entry.fixed115) {
      const url = new URL(draft.raw)
      url.searchParams.set(key, patch.value)
      return { raw: url.href.replace(/%7B/gi, '{').replace(/%7D/gi, '}') }
    }
    return { fills: { ...draft.fills, [key]: patch.value } }
  }
  const queryMode115 = { ...draft.queryMode115 }
  if (patch.source === 'user') delete queryMode115[key]
  else queryMode115[key] = patch.source
  const fills = { ...draft.fills, [key]: '' }
  const next = { queryMode115, fills }
  if (entry.added) return next
  // A literal or template parameter that changes role becomes a separate
  // typed input. Do not retain the old example in the URL.
  const url = new URL(draft.raw)
  url.searchParams.delete(key)
  return {
    ...next,
    raw: url.href.replace(/%7B/gi, '{').replace(/%7D/gi, '}'),
    variables: draft.variables.filter((k) => k !== key),
    addressInputs: draft.addressInputs.filter((p) => p.wire_name !== key || p.in !== 'query'),
    query114: [...draft.query114, input],
  }
}

export function changePart115(draft, row, patch) {
  const { bodyItem: f } = row
  if ('value' in patch && blocked108(patch.value)) throw Error(blockText106)
  let next
  if (row.link) {
    const link = row.link
    const field = (f.specRows ? fieldRows109(f) : readJson109(f.value, f.links)).find(
      (r) => r.id === JSON.stringify(link.path),
    )
    if (!field) throw Error('본문 설정에서 이 JSON 항목을 확인하세요.')
    next = jsonValue115(f, { ...row, field }, patch)
  } else if ('label' in patch) next = { ...f, alias: patch.label }
  else if ('value' in patch) next = { ...f, value: patch.value }
  else
    next = { ...f, variable: ['user', 'prior'].includes(patch.source), source: patch.source, value: '' }
  return bodyPatch109(
    draft.bodyItems.map((p) => (p === f ? next : p)),
    format109(draft.bodyType),
    draft.bodyMode,
  )
}

function fieldLocation(r) {
  if (r.entry?.type === 'query') return 'query'
  if (r.bodyItem?.type === 'text' && r.bodyItem.key) return 'form'
  if (r.field?.path.length === 1 && typeof r.field.path[0] === 'string') return 'json'
}

// Fixed values live only in the normal HTTP template. Omitted rows have no
// wire representation. This allow-list carries editor hints, never trial data.
export function metadata115(rows) {
  const hints = []
  const parts = [...new Set(rows.map((r) => r.bodyItem).filter(Boolean))]
  for (const r of rows) {
    const location = fieldLocation(r)
    if (!location || r.file || !['string', 'integer', 'number', 'boolean'].includes(r.type)) continue
    const source = r.field ? (r.field.absent ? 'omit' : r.field.source) : r.source
    if (!['fixed', 'omit'].includes(source)) continue
    const key = r.key
    if (
      !key ||
      key.length > 120 ||
      ['__proto__', 'constructor', 'prototype'].includes(key) ||
      /[\s{}?&#=/\\]/.test(key) ||
      hints.some((h) => h.key === key && h.location === location)
    )
      continue
    hints.push({
      key,
      location,
      type: r.type,
      label: r.label?.trim() || key,
      ...(r.array && { array: true }),
      ...(source === 'fixed' && { fixed: true, required: !!r.required }),
      ...(source === 'omit' && location === 'form' && { position: parts.indexOf(r.bodyItem) }),
    })
  }
  return hints
}

export function restoreMetadata115(draft, hints = []) {
  if (!hints.length) return draft
  const queryMode115 = {}
  const formHints = hints.filter((h) => h.location === 'form')
  let items = draft.bodyItems
  if (formHints.length && ['multi', 'url'].includes(format109(draft.bodyType))) {
    items = items.map((f) => {
      const hint = f.type === 'text' && formHints.find((h) => h.fixed && h.key === f.key)
      return hint && !f.variable ? { ...f, alias: hint.label, optional: !hint.required } : f
    })
    for (const h of formHints)
      if (!h.fixed && !items.some((f) => f.key === h.key))
        items.splice(h.position ?? items.length, 0, {
          type: 'text',
          id: 'omit-' + h.key,
          key: h.key,
          value: '',
          optional: true,
          source: 'omit',
          alias: h.label,
        })
  }
  for (const h of hints) {
    if (h.location === 'query') {
      const input = {
        in: 'query',
        name: h.key,
        wire_name: h.key,
        label: h.label,
        required: !!h.required,
        type: h.array ? 'array' : h.type,
        ...(h.array && { constraints: { items: { type: h.type } } }),
      }
      if (!draft.addressInputs.some((p) => p.in === 'query' && p.wire_name === h.key)) {
        if (h.fixed) draft.addressInputs.push(input)
        else if (!new URL(draft.raw).searchParams.has(h.key)) {
          draft.query114.push(input)
          queryMode115[h.key] = 'omit'
        }
      }
    }
  }
  const doc = items[0] && { ...items[0] }
  if (format109(draft.bodyType) === 'json' && doc && !doc.legacy && doc.value) {
    const specRows = [...(doc.specRows || [])]
    for (const h of hints.filter((h) => h.location === 'json')) {
      const i = specRows.findIndex((s) => s.path.length === 1 && s.path[0] === h.key)
      if (i >= 0) specRows[i] = { ...specRows[i], title: h.label }
      else if (!h.fixed)
        specRows.push({
          path: [h.key],
          title: h.label,
          required: false,
          contract114: true,
          type: h.array ? 'array' : h.type,
          ...(h.array && { itemType: h.type }),
        })
      else doc.aliases115 = { ...doc.aliases115, [JSON.stringify([h.key])]: h.label }
    }
    if (specRows.length) items = [{ ...doc, specRows }]
    else if (doc.aliases115) items = [doc]
  }
  return {
    ...draft,
    queryMode115,
    ...(items !== draft.bodyItems && bodyPatch109(items, format109(draft.bodyType), draft.bodyMode)),
  }
}

function matchesBinding(doc, field, name) {
  return doc?.bindings?.some(
    (b) => b.input === name && JSON.stringify(b.path) === JSON.stringify(field.path),
  )
}
// A late title edit is safe without replaying a POST. Resolve the immutable
// binding path (not row order or display name) to the operation input.
export function labelInputs115(api, rows) {
  const settings = api.request_settings
  return api.inputs.map((input) => {
    const match = rows.find((r) => {
      if (input.in === 'file') return r.file && !r.groupedFile
      if (r.entry) return input.in === r.entry.type && input.wire_name === r.key
      if (r.header) return input.in === 'header' && input.wire_name.toLowerCase() === r.key.toLowerCase()
      if (input.in !== 'body' || r.file) return false
      if (r.field) return matchesBinding(settings, r.field, input.name)
      if (!r.bodyItem) return false
      if (r.link)
        return (
          r.link.field?.name === input.name ||
          (settings?.form || []).some(
            (f) => f.key === r.bodyItem.key && matchesBinding(f, r.link, input.name),
          )
        )
      if (settings?.text_input === input.name) return true
      return settings?.form?.some((f) => f.key === r.key && f.input === input.name) && r.bodyItem.variable
    })
    return match?.label?.trim() ? { ...input, label: match.label.trim() } : input
  })
}
