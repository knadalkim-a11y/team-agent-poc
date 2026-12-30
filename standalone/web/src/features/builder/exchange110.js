import { request101, definition101 } from '../tools/http101.js'
// Ephemeral handoff by object identity. The seed is never part of the saved definition.
export const registrationView = new WeakMap()
export function withRegistration(seed, result) {
  if (
    result &&
    !result.preview &&
    !result.file &&
    result.raw !== undefined &&
    result.status >= 200 &&
    result.status < 300
  )
    registrationView.set(seed, { ...result.inspection, http_status: result.status, response: result.raw })
  return seed
}
export const has = (obj, key) => obj != null && Object.hasOwn(obj, key)
export function requestView(op, values) {
  const clean = request101(op, values)
  const settings = op.request_settings
  const kind = settings?.body_type
  const fileInputs = op.inputs.filter((p) => p.in === 'file')
  const multipart = kind === 'multipart' || (kind !== 'binary' && !!fileInputs.length)
  const withBody =
    kind === 'text'
      ? clean.body !== undefined
      : !kind &&
        (has(settings, 'json') ||
          has(settings, 'body') ||
          (!clean.form &&
            (op.body_required || op.inputs.some((p) => p.in === 'body' && has(values, p.name)))))
  const attachments = fileInputs
    .filter((p) => values?.[p.name])
    .flatMap((p) => {
      const list = values[p.name]
      return (Array.isArray(list) ? list : [list]).map((v, i) => ({
        key: settings?.file_parts?.[i]?.name || p.wire_name || p.name,
        name: v.name || v.file?.name || v.filename || '첨부 파일',
        size: v.size || v.file?.size,
      }))
    })
  const headers = {}
  for (const [key, val] of Object.entries(clean.headers || {})) {
    headers[key] =
      /authorization|cookie|secret|password|proof|api.?key|access.?key|token/i.test(key) ||
      op.auth_requirements?.flat().some((f) => f.header.toLowerCase() === key.toLowerCase())
        ? (/^Bearer /i.test(val) ? 'Bearer ' : '') + '••••••'
        : val
  }
  if (kind === 'binary')
    headers['Content-Type'] = settings.file_parts?.[0]?.content_type || 'application/octet-stream'
  else if (kind === 'text') headers['Content-Type'] = settings.content_type
  else if (kind === 'urlencoded') headers['Content-Type'] = 'application/x-www-form-urlencoded'
  else if (multipart || clean.form) headers['Content-Type'] = 'multipart/form-data'
  else if (withBody) headers['Content-Type'] = 'application/json'
  return {
    url: clean.url || definition101(op),
    method: op.method,
    headers,
    ...(withBody ? { body: clean.body } : {}),
    ...(clean.form && {
      form: clean.form.map((f) => (f.part ? { ...f, value: JSON.parse(f.value) } : f)),
    }),
    ...(multipart && withBody && settings?.json_part ? { json_part: settings.json_part } : {}),
    files: attachments,
  }
}

// The physical JSON location is distinct from the logical column selected for a step.
// Resolve by path (or the column name on this specific response), never by value.
export function responseColumn(op, data, path) {
  if (
    op.request_settings?.matrix ||
    (Array.isArray(data?.columns) &&
      Array.isArray(data?.rows?.[0]) &&
      !op.result_path?.startsWith('rows'))
  ) {
    const [key, row, col] = path
    if (key !== 'rows' || path.length !== 3 || !Number.isInteger(row) || !Number.isInteger(col)) return
    const name = data.columns?.[col]
    if (typeof name !== 'string' || data.columns.indexOf(name) !== data.columns.lastIndexOf(name)) return
    return op.fields.find((f) => f.path === name || f.path === '$[].' + name)
  }
  if (!path.length && (data === null || typeof data !== 'object'))
    return op.fields.find((f) => f.root_value || f.path === 'value')
  let full = ''
  for (const segment of path) {
    if (typeof segment === 'number') full = (full || '$') + '[]'
    else {
      if (!segment || /[.\[\]]/.test(segment)) return
      full += (full ? '.' : '') + segment
    }
  }
  const group = op.result_path || ''
  return op.fields.find((f) => {
    if (f.root_value) return full === group || (!group && !path.length)
    if (f.path.includes('[]')) return full === f.path
    const key = group ? group + '.' + f.path : f.path
    // Older tools store a simple array property as result_path and relative column names.
    return full === key || (!group.includes('[]') && full === (group || '$') + '[].' + f.path)
  })
}

export function bodyArgument(op, path) {
  return op.inputs.find((p) => {
    if (p.in !== 'body' || p.secret) return false
    if (p.whole_body) return true
    const settings = op.request_settings
    if (settings?.text_input === p.name) return !path.length
    if (settings?.json)
      return settings.bindings?.some(
        (b) =>
          b.input === p.name && b.path.length === path.length && b.path.every((k, i) => k === path[i]),
      )
    const keys = p.body_path || (p.wire_name || p.name).split('.')
    return keys.length > 0 && keys.length <= path.length && keys.every((key, i) => key === path[i])
  })
}

// Generate visible rows lazily. Large payloads should not create thousands of DOM controls.
export function linesForJson(value, closed, search, limit) {
  const lines = []
  const query = search.trim().toLowerCase()
  function walk(v, path, key, comma) {
    if (lines.length >= limit) return
    const id = JSON.stringify(path)
    const label = typeof key === 'string' ? JSON.stringify(key) + ': ' : ''
    const container = !!v && typeof v === 'object'
    const list = Array.isArray(v)
    const keys = container && Object.keys(v)
    const foldable = container && keys.length > 0
    const folded = !query && foldable && closed.has(id)
    const first = list ? '[' : '{'
    const last = list ? ']' : '}'
    const text = container
      ? folded
        ? first + ' … ' + last
        : first + (foldable ? '' : last)
      : JSON.stringify(v)
    const hit = query && (label + text).toLowerCase().includes(query)
    const simple = { id, path, hit, label, text, folded, foldable, value: v, comma }
    if (!query && lines.length >= limit) return
    if (!query || hit) lines.push({ ...simple, comma: foldable && !folded ? '' : comma })
    if (!foldable || folded) return
    for (let i = 0; i < keys.length && lines.length < limit; i++) {
      const k = list ? i : keys[i]
      walk(v[k], [...path, k], k, i < keys.length - 1 ? ',' : '')
    }
    if (!query && lines.length < limit)
      lines.push({ id: id + 'end', path, label: '', text: last, comma, end: true })
  }
  walk(value, [], null, '')
  return lines
}
