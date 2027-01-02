// Only accept a compiled request. Its credentials are already masked and no file contents are present.
import { indentParams, jsonFilePreview109 } from './jsonBody109.js'
import { bodyPreview109 } from './requestBody109.js'
import { authNames109, headerIssue109 } from './headers109.js'
import { blocked108, headerId109 } from './safe109.js'
import { base64Text114 } from './http101.js'
import { typed } from '../../domain/connections/plan.js'

const quote = JSON.stringify
function record(entries) {
  if (!entries.length) return '{}'
  return (
    '{\n' +
    entries.map(([k, value]) => '  ' + quote(k) + ': ' + value.replaceAll('\n', '\n  ')).join(',\n') +
    '\n}'
  )
}
function formJSON(parts) {
  const fields = new Map()
  for (const { name, type, value } of parts) {
    const item =
      type === 'file' ? quote({ filename: value }) : type === 'part' ? indentParams(value) : quote(value)
    if (!fields.has(name)) fields.set(name, [])
    fields.get(name).push(item)
  }
  return record(
    Array.from(fields, ([name, values]) => [
      name,
      values.length === 1 ? values[0] : '[' + values.join(', ') + ']',
    ]),
  )
}
export function requestJSON({ method, address, headers, parts, format, content }) {
  const rows = [
    ['method', quote(method)],
    ['url', quote(address)],
    ['headers', record(headers.map((h) => [h.name, quote(h.value)]))],
  ]
  if (parts.length) {
    const body =
      format === 'multi'
        ? formJSON(parts)
        : format === 'json'
          ? indentParams(content)
          : format === 'binary'
            ? quote({ filename: parts[0].value })
            : quote(content)
    rows.push(['body', body])
  }
  return record(rows)
}
const escapeFile = (value) =>
  value
    .replaceAll('%', '%25')
    .replaceAll('"', '%22')
    .replaceAll('\\', '%5C')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
const line = '\r\n'
function multipart(parts, delimiter) {
  const lines = []
  for (const { name, value, type, content_type } of parts) {
    const file = type === 'file'
    lines.push(
      '--' + delimiter,
      'Content-Disposition: form-data; name="' +
        name +
        '"' +
        (file ? '; filename="' + escapeFile(value) + '"' : ''),
    )
    if (file) lines.push('Content-Type: ' + (content_type || 'application/octet-stream'))
    if (type === 'part') lines.push('Content-Type: application/json')
    lines.push('', file ? '[파일 내용 생략]' : value)
  }
  lines.push('--' + delimiter + '--', '')
  return lines.join(line)
}
export function requestHTTP({ method, address, headers, parts, format, content }) {
  if (!address) return ''
  const url = new URL(address)
  const lines = [method + ' ' + url.pathname + url.search + ' HTTP/1.1', 'Host: ' + url.host]
  let boundary = 'EES-Preview'
  while (parts.some((p) => p.value.includes(boundary))) boundary += '-x'
  for (const h of headers) {
    const suffix = h.auto && format === 'multi' ? '; boundary=' + boundary : ''
    lines.push(h.name + ': ' + h.value + suffix)
  }
  const payload =
    format === 'multi'
      ? multipart(parts, boundary)
      : format === 'binary' && parts.length
        ? '[파일 내용 생략]'
        : content
  return lines.join(line) + line + line + payload
}

// Render only the safe, public draft until the runtime sends back an inspected request.
export function preview109(draft, info, route, file, result) {
  const body = bodyPreview109(draft, file)
  const headers = new Map()
  const put = (name, value, auto = false, owner = '') =>
    headers.set(headerId109(name), { name, value, auto, owner })
  for (const name of authNames109(route)) {
    const scheme = name === route.header ? route.scheme : route.personal_profiles?.[name]
    const personal =
      route.kind === 'personal' || route.personal_headers?.includes(name) || name === 'X-User-Proof'
    put(
      name,
      ({ bearer: 'Bearer ', basic: 'Basic ' }[scheme] || '') + '••••••••',
      false,
      personal ? '개인별' : '서비스 공용',
    )
  }
  for (const [i, row] of draft.headers.entries()) {
    if (row.key.trim() && row.value.trim() && !headerIssue109(draft.headers, i, route))
      put(row.key.trim(), row.value.trim())
  }
  if (!headers.has('accept')) put('Accept', 'application/json')
  if (body.mime && (body.format !== 'json' || body.parts.length)) put('Content-Type', body.mime, true)
  let address = ''
  if (info) {
    let path = info.path
    const query = new URLSearchParams()
    for (const { key, value, type, input, omitted115 } of info.entries) {
      if (omitted115) continue
      if (input?.required === false && !value.trim()) continue
      const safe = value && !blocked108(value) ? value : '{' + key + '}'
      const parsed = input && safe === value ? typed(safe, input.type) : safe
      const wire = (v) =>
        input?.base64 && safe === value ? base64Text114(v) : typeof v === 'string' ? v : JSON.stringify(v)
      if (type === 'path') path = path.replace('{' + key + '}', () => encodeURIComponent(wire(parsed)))
      else for (const item of Array.isArray(parsed) ? parsed : [parsed]) query.append(key, wire(item))
    }
    address = info.origin + path + (query.size ? '?' + query : '')
  }
  const observed = result?.inspection?.request
  if (!observed) return { ...body, method: draft.method, address, headers: [...headers.values()] }
  const actual = Object.entries(observed.headers || {}).map(([name, value]) => {
    const id = headerId109(name)
    if (id === 'content-type' && body.format === 'multi')
      return { name, value: 'multipart/form-data', auto: true }
    const masked = headers.get(id)?.value
    return {
      name,
      owner: headers.get(id)?.owner,
      value: typeof masked === 'string' && masked.endsWith('••••••••') ? masked : value,
    }
  })
  const parts = (observed.json_files ? [] : observed.files || []).map(({ key, name }, i) => ({
    type: 'file',
    name: key,
    value: name,
    content_type: body.parts.filter((p) => p.type === 'file')[i]?.content_type,
  }))
  for (const f of observed.form || [])
    parts.push({
      name: f.key,
      type: f.part ? 'part' : 'text',
      value: f.part ? JSON.stringify(f.value) : String(f.value),
    })
  let content = ''
  if (Object.hasOwn(observed, 'body')) {
    content = body.format === 'text' ? observed.body : JSON.stringify(observed.body)
    if (observed.json_files) {
      try {
        content = jsonFilePreview109(
          content,
          observed.json_files,
          observed.files,
          result.op?.request_settings?.file_parts,
        )
      } catch {
        // Keep only the server's redacted view, even when it cannot be mapped back to a JSON slot.
      }
    }
    parts.push({
      name: observed.json_part || draft.jsonKey,
      type: body.format === 'multi' ? 'part' : body.format,
      value: content,
    })
  }
  if (body.format === 'url') content = new URLSearchParams(parts.map((p) => [p.name, p.value])).toString()
  return {
    method: observed.method,
    address: observed.url,
    headers: actual,
    parts,
    format: body.format,
    content,
  }
}
