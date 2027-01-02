import { checkDocument } from './openapi.js'
import { readSpec } from './readSpec109.js'
import { inspectOpenApi } from './openapi109.js'
import { initial109 } from './request109.js'
import { importBody109, bodyPatch109, format109 } from './requestBody109.js'
import { blocked108, blockText106 } from './safe109.js'
import { needsSecure109 } from './headers109.js'

export function inspectText(text) {
  checkDocument(text)
  const result = inspectOpenApi(readSpec(text))
  if (result.operations.length > 500) throw Error('요청이 500개를 넘습니다. 필요한 경로만 남겨 주세요.')
  for (const op of result.operations) {
    if (blocked108(op.url)) throw Error(blockText106)
    for (const h of op.headers) {
      if (h.token || needsSecure109({ key: h.name, value: h.value })) {
        h.token = true
        h.value = ''
      }
    }
  }
  return result
}

// Never import a token or grant a network permission from a specification.
export function applySpec(op, index = 0, serviceName = '') {
  const draft = initial109(null, op.method)
  const qs = new URLSearchParams()
  const fills = new Map()
  for (const p of op.parameters) {
    const value = blocked108(p.value) ? '' : p.value
    const input = {
      in: p.in,
      name: p.name,
      wire_name: p.name,
      type: p.type || 'string',
      label: p.title || p.name,
      required: p.required,
    }
    if (p.in === 'query' && !p.required && !value) {
      draft.query114.push(input)
      continue
    }
    if (p.type) {
      draft.addressInputs.push(input)
      if (p.in === 'query') {
        draft.variables.push(p.name)
        if (!p.required) draft.separate.push(p.name)
      }
    }
    if (p.in === 'path') fills.set(p.name, value)
    else if (p.required || value) qs.set(p.name, value || '{' + p.name + '}')
  }
  draft.raw = op.url + (qs.size ? '?' + qs.toString().replace(/%7B/gi, '{').replace(/%7D/gi, '}') : '')
  draft.fills = Object.fromEntries(fills)
  for (const h of op.headers) {
    if (h.token) {
      if (h.name === serviceName)
        draft.serviceHint = {
          header: h.name,
          scheme: h.bearer ? 'bearer' : h.name.toLowerCase() === 'authorization' ? 'raw' : 'apikey',
        }
      else {
        draft.personalHints.push(h.name)
        if (h.bearer) draft.personalBearer.push(h.name)
      }
    } else draft.headers.push({ key: h.name, value: h.value, variable: !h.value, optional: !h.required })
  }
  const first = op.bodies[index]
  if (!first) throw Error('바디 형식을 선택하세요.')
  const fields = { format: first.format }
  for (const b of [first, ...op.bodies]) {
    const key = b.format === 'url' ? 'urlform' : b.format
    if (Object.hasOwn(fields, key)) continue
    fields[key] = b.fields.map((f) => ({
      ...f,
      optional: !f.required,
      value: blocked108(f.value) ? '' : f.value,
    }))
  }
  return {
    ...draft,
    ...importBody109(fields),
    fileLabel114:
      first.fields.find((f) => f.type === 'file')?.title ||
      first.fields.flatMap((f) => f.specRows || []).find((s) => s.file)?.title ||
      '',
    importedName114: op.summary === op.id ? '' : op.summary?.slice(0, 80),
    output114: op.registry114?.outputs || [],
    contract114: !!op.registry114?.outputs.length,
    ...(op.responseFiles?.length ? { responseFiles: op.responseFiles } : {}),
  }
}

// Promote the schema's object members at registration only. Reopening an
// existing tool must not silently reinterpret its fixed values as inputs.
function workflowJson114(doc) {
  if (!doc?.specRows || !doc.value) return doc
  const data = JSON.parse(doc.value)
  const links = new Map(doc.links.map((l) => [JSON.stringify(l.path), l]))
  const eligible = (s) =>
    !s.file &&
    !s.constant &&
    s.required != null &&
    s.type !== 'null' &&
    s.path.every((key) => typeof key === 'string')
  // Do not create a missing object if doing so would require an attachment,
  // a literal or an indexed group that the author hasn't selected.
  const deferred = new Set()
  for (const s of doc.specRows) {
    if (!s.omitted || !s.required || eligible(s)) continue
    const parent = s.optionalParents?.at(-1)
    if (parent) deferred.add(JSON.stringify(parent))
  }
  const specRows = doc.specRows.map((s) => {
    if (!eligible(s) || s.optionalParents?.some((p) => deferred.has(JSON.stringify(p)))) return s
    let parent = data
    for (const key of s.path.slice(0, -1)) {
      if (!Object.hasOwn(parent, key)) parent[key] = Object.create(null)
      parent = parent[key]
      if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return s
    }
    const key = s.path.at(-1)
    if (!Object.hasOwn(parent, key)) {
      parent[key] = s.workflowDefault ?? (s.type === 'string' ? '' : null)
    } else if (
      parent[key] === null &&
      s.nullable &&
      !s.placeholder &&
      !s.contract114 &&
      (s.required || !s.hasDefault)
    ) {
      // An intentional nullable literal is different from a missing trial.
      return s
    }
    links.set(JSON.stringify(s.path), {
      path: s.path,
      type: s.type,
      source: 'user',
      ...(s.title && { alias: s.title }),
    })
    return { ...s, contract114: true }
  })
  return { ...doc, value: JSON.stringify(data), links: [...links.values()], specRows }
}

// In the workflow editor a primitive list is one API input. Keep the low-level
// spec reader's indexed controls for nested records and attachment slots.
export function registryDraft114(op, index, service) {
  const draft = applySpec(op, index, service)
  const schema = op.registry114
  if (!schema) return draft
  if (draft.responseFiles?.length)
    draft.responseFiles = draft.responseFiles.map((rule) =>
      schema.requiredFiles.includes(rule.path?.[0]) ? { ...rule, required: true } : rule,
    )
  if (['json', 'jsonfile'].includes(draft.bodyType)) {
    let doc = draft.bodyItems[0]
    for (const { key, type, required, title } of schema.arrays) {
      const rows = doc.specRows?.filter((r) => r.path[0] === key)
      if (!rows || rows.some((r) => r.file || r.path.length !== 2 || r.constant)) continue
      if (!rows.length && !Array.isArray(JSON.parse(doc.value)?.[key])) continue
      doc = {
        ...doc,
        links: [
          ...doc.links.filter((r) => r.path[0] !== key),
          { path: [key], type: 'array', source: 'user' },
        ],
        specRows: [
          ...doc.specRows.filter((r) => r.path[0] !== key),
          { path: [key], type: 'array', itemType: type, required, contract114: true, title },
        ],
      }
    }
    Object.assign(draft, bodyPatch109([workflowJson114(doc)], 'json', 'spec'))
  }
  return draft
}

// Defaults for a NEW tool. Existing tools use initial109 and are never
// reinterpreted according to a later import convention.
export function registryDraft115(op, index = 0, service = '') {
  const parameters = op.parameters.map((p) => (p.in === 'query' && !p.required ? { ...p, value: '' } : p))
  const draft = registryDraft114({ ...op, parameters }, index, service)
  // A schema may describe a Base64 file as plain text. A successful probe
  // can enable it unless a user has already chosen its workflow visibility.
  draft.autoFiles115 = draft.output114.map((f) => f.path)
  draft.output114 = draft.output114.map((field) => ({ ...field, workflow_hidden: true }))
  draft.queryMode115 = Object.fromEntries(
    draft.query114.filter((p) => !p.required).map((p) => [p.wire_name, 'omit']),
  )
  if (['multipart', 'fields', 'urlencoded'].includes(draft.bodyType)) {
    const items = draft.bodyItems.map((f) => {
      if (f.type !== 'text') return f
      if (f.optional) return { ...f, value: '', source: 'omit', variable: false }
      return { ...f, variable: true, source: 'user' }
    })
    Object.assign(draft, bodyPatch109(items, format109(draft.bodyType), draft.bodyMode))
  }
  if (['json', 'jsonfile'].includes(draft.bodyType) && draft.bodyItems[0]?.specRows) {
    // An optional scalar remains editable but is absent from a new request.
    // Keep explicitly documented initial values and structured parents intact.
    const doc = draft.bodyItems[0]
    const omitted = new Set(
      doc.specRows
        .filter(
          (r) =>
            r.path.length === 1 &&
            r.required === false &&
            !r.file &&
            !r.constant &&
            !r.hasDefault &&
            !r.base64,
        )
        .map((r) => r.path[0]),
    )
    if (omitted.size) {
      const contents = JSON.parse(doc.value)
      for (const key of omitted) delete contents[key]
      const next = {
        ...doc,
        value: JSON.stringify(contents),
        links: doc.links.filter((l) => !omitted.has(l.path[0])),
      }
      Object.assign(draft, bodyPatch109([next], 'json', draft.bodyMode))
    }
  }
  return draft
}
