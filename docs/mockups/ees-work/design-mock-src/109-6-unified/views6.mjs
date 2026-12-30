// Only accept a compiled request. Its credentials are already masked and no file contents are present.
import { indentParams } from '../109-3-unified/paramDraft.js'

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
  for (const { name, value, type } of parts) {
    const file = type === 'file'
    lines.push(
      '--' + delimiter,
      'Content-Disposition: form-data; name="' +
        name +
        '"' +
        (file ? '; filename="' + escapeFile(value) + '"' : ''),
    )
    if (file) lines.push('Content-Type: application/octet-stream')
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
