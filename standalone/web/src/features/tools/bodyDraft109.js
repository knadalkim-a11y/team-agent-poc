import { pretty109, restore109 } from './payload109.js'
import { importJson109, readJson109, restoreLinks109 } from './jsonBody109.js'
import { invalid109 } from './safe109.js'

export const octets109 = 'application/octet-stream'
export const withFile109 = (kind) => ['multipart', 'binary', 'jsonfile'].includes(kind)
export const withJson109 = (kind) => ['json', 'multipart', 'jsonfile'].includes(kind)
export const isJson109 = (f) => f.type === 'json' || f.type === 'part'
const isFile = (f) => f.type === 'file'
export const format109 = (kind) =>
  ({ multipart: 'multi', fields: 'multi', urlencoded: 'url', jsonfile: 'json' })[kind] || kind
export const grouped109 = (format) => format === 'multi' || format === 'url'
let seq = 0
const item = (type, key = '', value = '') => ({ id: ++seq, type, key, value })
const fileItem = (key = 'file', content_type = octets109) => ({ ...item('file', key), content_type })
// Trial files are indexed by the same stable list of typed JSON paths used by the server.
export function jsonFiles109(field) {
  return (field?.links || []).filter((l) => l.source === 'file').map(({ path }) => ({ path }))
}

// The editor keeps a separate set of fields for each explicitly chosen media type.
// File contents are never part of the draft. Only the active fields enter a request.
export function bodyPatch109(rows, format, bodyMode) {
  const jsonFiles = format === 'json' ? jsonFiles109(rows[0]) : []
  const parts = jsonFiles.length
    ? jsonFiles.map(() => ({ key: 'file', content_type: octets109 }))
    : rows.filter(isFile)
  const data = rows.find((f) => format === 'json' || (f.legacy && f.type === 'part' && parts.length))
  const raw = format === 'text' && rows[0]
  const form = grouped109(format) ? rows.filter((f) => !isFile(f) && f !== data) : []
  const bodyType =
    format === 'multi'
      ? parts.length
        ? 'multipart'
        : 'fields'
      : format === 'url'
        ? 'urlencoded'
        : jsonFiles.length
          ? 'jsonfile'
          : format
  return {
    bodyItems: rows,
    bodyType,
    bodyMode,
    body: data?.value ?? '',
    bodyKeys: [],
    fieldLabels: {},
    inputTypes: {},
    jsonKey: data?.type === 'part' ? data.key : 'payload',
    text: raw?.value || '',
    textType: raw?.content_type || 'text/plain',
    form,
    fileKey: parts[0]?.key ?? 'file',
    fileType: parts[0]?.content_type ?? octets109,
    moreFiles: parts.slice(1).map(({ key: name, content_type }) => ({ name, content_type })),
  }
}

export function initialBody109(current) {
  const s = current?.request_settings || {}
  const inputs = current?.inputs || []
  const file = inputs.find((p) => p.in === 'file')
  const fields = inputs.filter(
    (p) =>
      p.in === 'body' &&
      p.name !== s.text_input &&
      !s.bindings?.some((b) => b.input === p.name) &&
      !s.form?.some((f) => f.input === p.name || f.bindings?.some((b) => b.input === p.name)),
  )
  const rows = []
  const format = format109(
    s.body_type ||
      (s.json_files?.length
        ? 'json'
        : file
          ? 'multipart'
          : s.json || Object.hasOwn(s, 'body') || fields.length
            ? 'json'
            : 'none'),
  )
  if (file && !s.json_files) {
    for (const part of s.file_parts || [{ name: file.wire_name || 'file' }])
      rows.push(fileItem(part.name, part.content_type))
  }
  function load(f) {
    if (f.json != null) {
      const links = restoreLinks109(f, inputs)
      const row = { ...item(f.part ? 'part' : 'json', f.key, f.json), links }
      if (f.json_fields || f.json_files) {
        const labels = new Map((f.json_fields || []).map((s) => [JSON.stringify(s.path), s]))
        // Only an explicit OpenAPI type constrains later edits to this field.
        try {
          // Only the chosen file positions survive a save, so preserve that count on reopen.
          const template = f.json_files?.length ? JSON.parse(f.json) : null
          row.specRows = readJson109(f.json, links).map(({ id, path, type, source }) => {
            const saved = labels.get(id)
            const count =
              source === 'file' && Number.isInteger(path.at(-1))
                ? path.slice(0, -1).reduce((node, key) => node[key], template).length
                : 0
            return {
              path,
              required: saved?.required,
              type: source === 'file' ? 'string' : (saved?.nullable_type ?? saved?.schema_type ?? type),
              inferred: source !== 'file' && !saved?.nullable_type && !saved?.schema_type,
              ...(source === 'file' ? { file: true } : {}),
              ...(count ? { fileCount: { min: count, max: count } } : {}),
              nullable: !!saved?.nullable_type,
              optionalParents: saved?.optional_parents?.map((length) => path.slice(0, length)),
              nullableParents: saved?.nullable_parents?.map((length) => path.slice(0, length)),
            }
          })
        } catch {
          // Older documents with unsupported paths remain accessible as raw JSON.
          row.specRows = f.json_fields
        }
      }
      return row
    }
    return {
      ...item('text', f.key, f.value),
      input: f.input,
      variable: !!f.input,
      source: inputs.find((p) => p.name === f.input)?.prior ? 'prior' : f.input ? 'user' : 'fixed',
    }
  }
  const loadedForm = (s.form || []).map(load)
  rows.push(...loadedForm)
  if (s.body_type === 'text')
    rows.push({ ...load({ value: s.text, input: s.text_input }), content_type: s.content_type })
  if (s.json != null) {
    const f = load(s)
    rows.push(file && !s.json_files ? { ...f, key: s.json_part, type: 'part', legacy: true } : f)
  }
  if (Object.hasOwn(s, 'body') || fields.length) {
    const text = fields[0]?.whole_body
      ? ''
      : pretty109(restore109({ ...current, inputs: fields }, {}, true))
    rows.push({
      ...item(file ? 'part' : 'json', s.json_part, text),
      legacy: true,
      // Older HTTP tools have only named inputs. Missing optional inputs must
      // not cause an empty fixed body to be sent when reopening such a tool.
      fixed: s.body,
      requiredBody: !!current?.body_required,
      links: fields.map((p) => ({
        source: p.prior ? 'prior' : 'user',
        path: p.whole_body ? [] : p.wire_name.split('.'),
        field: p,
        type: p.type,
        alias: p.label,
        missing: true,
      })),
    })
  }
  return {
    ...bodyPatch109(rows, format, current && rows.length ? 'manual' : 'auto'),
    bodyCache: {},
    // Preserve the old single JSON part and flat form contract when reopening a tool.
    form: (s.form || []).map((f, i) =>
      f.json != null || loadedForm[i].source === 'prior'
        ? loadedForm[i]
        : f.input
          ? { ...f, variable: true, value: '' }
          : f,
    ),
    bodyKeys: fields.map((p) => p.wire_name),
    fieldLabels: Object.fromEntries(fields.map((p) => [p.wire_name, p.label])),
    inputTypes: Object.fromEntries(fields.map((p) => [p.wire_name, p.type])),
  }
}

export function importBody109(d) {
  const cache = {}
  for (const format of ['multi', 'json', 'url', 'binary', 'text']) {
    const fields = d[format === 'url' ? 'urlform' : format] || []
    if (format !== d.format && !fields.some((f) => f.optional != null || f.value || f.name)) continue
    cache[format] = fields.map((f) => ({
      ...(isFile(f) ? fileItem(f.name, f.content_type) : item(f.type, f.name, f.value)),
      optional: !!f.optional,
      ...(f.specRows && isJson109(f) ? importJson109(f) : {}),
      ...(f.type === 'text' && f.required && !f.hasDefault ? { variable: true, source: 'user' } : {}),
      ...(format === 'text' && f.content_type ? { content_type: f.content_type } : {}),
    }))
  }
  return {
    ...bodyPatch109(cache[d.format] || [], d.format, 'spec'),
    specType: d.format,
    bodyCache: cache,
  }
}

export function formatFor109(d, type) {
  const current = format109(d.bodyType)
  if (current === 'none') return type === 'file' ? 'multi' : type === 'json' ? 'json' : 'url'
  if (current === 'url' && type === 'text') return 'url'
  return 'multi'
}

export function switchBody109(d, format) {
  const old = format109(d.bodyType)
  const cache = { ...d.bodyCache, [old]: d.bodyItems }
  let rows = cache[format]
  if (!rows) {
    const items = d.bodyType === 'jsonfile' ? [] : d.bodyItems
    const solo = items.length === 1 && items[0]
    if (format === 'none') rows = []
    else if (format === 'multi')
      rows = items.map((f) => (isFile(f) && !f.key ? { ...f, key: 'file' } : f))
    else if (format === 'url') rows = items.filter((f) => f.type === 'text')
    else if (format === 'binary') rows = [items.find(isFile) || fileItem()]
    else if (format === 'json')
      rows = [solo && isJson109(solo) ? { ...solo, type: 'json', key: '' } : item('json')]
    else rows = [solo && solo.type === 'text' ? { ...solo, key: '' } : item('text')]
  }
  return { ...bodyPatch109(rows, format, format === d.specType ? 'spec' : 'manual'), bodyCache: cache }
}

export function addBodyItem109(d, type) {
  const current = format109(d.bodyType)
  const next = formatFor109(d, type)
  const changed = current !== next && d.bodyMode !== 'auto'
  const patch = changed ? switchBody109(d, next) : {}
  if (changed && current === 'none' && !grouped109(next)) return patch
  const rows = [...(patch.bodyItems || d.bodyItems)]
  if (changed && next === 'multi') {
    for (const original of d.bodyItems) {
      // When adding a file to an existing JSON tool, preserve its application/json payload.
      const f =
        current === 'json' && type === 'file' && d.bodyMode === 'manual'
          ? { ...original, key: d.jsonKey, type: 'part' }
          : original
      const index = rows.findIndex((row) => row.id === f.id)
      if (index < 0) rows.push(f)
      else rows[index] = { ...f, key: f.key || rows[index].key }
    }
  }
  if (type === 'file' && rows.filter(isFile).length >= 3)
    throw invalid109('파일은 최대 3개까지 추가할 수 있어요.', 'file')
  rows.push(type === 'file' ? fileItem(rows.some((f) => f.key === 'file') ? '' : 'file') : item(type))
  return { ...patch, ...bodyPatch109(rows, next, patch.bodyMode || d.bodyMode) }
}

export function removeBodyItem109(d, id) {
  const rows = d.bodyItems.filter((f) => f.id !== id)
  let format = format109(d.bodyType)
  if (!rows.length && (d.bodyMode === 'auto' || !grouped109(format))) format = 'none'
  else if (d.bodyMode === 'auto' && format === 'multi') {
    if (rows.every((f) => f.type === 'text')) format = 'url'
    else if (rows.length === 1 && isJson109(rows[0]) && !rows[0].key.trim()) format = 'json'
  }
  return bodyPatch109(rows, format, format === 'none' ? 'auto' : d.bodyMode)
}

// A multi-selection fills the declared upload slots first. Preserve part names,
// media types and the position of text and JSON fields when more slots are needed.
export function attachFiles109(d, count) {
  if (d.bodyType !== 'multipart') return {}
  const rows = [...d.bodyItems]
  for (let n = rows.filter(isFile).length; n < Math.min(count, 3); n++) rows.push(fileItem(d.fileKey))
  return bodyPatch109(rows, 'multi', d.bodyMode)
}
export function removeFiles109(d) {
  if (d.bodyType === 'jsonfile') return bodyPatch109([], 'none', 'auto')
  const rows = d.bodyItems.filter((f) => !isFile(f))
  const format = !rows.length ? 'none' : rows.some(isJson109) ? 'multi' : 'url'
  return bodyPatch109(rows, format, 'auto')
}
