import { book, types, valueOfRow, fileType } from '../115-unified/model'
import { samples, parseSpec } from './spec'

export const methods = {
  multi: {
    label: '파일 첨부',
    details: '파일명과 원본을 다른 값과 함께 보냅니다.',
    mime: 'multipart/form-data',
  },
  json: {
    label: 'JSON',
    details: '파일 내용을 Base64 문자열로 변환해 JSON에 담습니다.',
    mime: 'application/json',
  },
  binary: {
    label: '파일 원본만',
    details: '파일 한 개의 바이트만 보냅니다. 파일명과 다른 본문 항목은 제외됩니다.',
    mime: 'application/octet-stream',
  },
  query: { label: '주소 매개변수', details: '주소의 쿼리로 전송합니다.', mime: '' },
}
export const isFile = (r) => r.type === 'file'
export const files = ['파일', 'XLSX', 'PDF', 'CSV', 'TXT', 'PNG', 'JPG', 'ZIP']
export const titleOf = (r) => (isFile(r) ? r.ext || '파일' : types[r.type] || '문자')
export const fresh = (type = 'string', key = '', label = '') => ({
  type,
  key,
  label,
  required: true,
  array: false,
  files: [],
  value: '',
  ext: '파일',
})
export const blank = () => ({
  name: '',
  method: 'GET',
  url: '',
  mode: 'query',
  rows: [],
  outputs: [],
  spec: '',
  sourceName: '',
  allowed: [],
})
export const selectedFile = (d) =>
  d.rows.find((r) => isFile(r) && r.key === d.fileKey) || d.rows.find(isFile)
export const visible = (d) =>
  d.mode === 'binary'
    ? [selectedFile(d)].filter(Boolean)
    : d.mode === 'query'
      ? d.rows.filter((r) => !isFile(r))
      : d.rows
export const activeFiles = (d) => visible(d).filter(isFile)
export const mime = (d) =>
  d.mode === 'binary' ? d.binaryMime || methods.binary.mime : methods[d.mode].mime
export function formatLabel(d) {
  if (d.mode === 'json' && activeFiles(d).length) return 'JSON · Base64'
  return methods[d.mode].label
}
export const receiveLabel = (r) =>
  isFile(r) ? (r.raw ? '원본 파일' : 'Base64 복원') : r.encoded ? 'Base64 → 문자' : '일반 값'
export function sendLabel(d, r) {
  if (!isFile(r))
    return d.mode === 'query' ? '쿼리' : r.encoded && d.mode === 'json' ? '문자 Base64' : '일반 값'
  return d.mode === 'multi' ? '원본 첨부' : d.mode === 'binary' ? '파일 원본' : 'Base64 전송'
}
export const signature = (d) =>
  JSON.stringify([
    d.url,
    d.method,
    d.mode,
    ...visible(d).map((r) => [r.key, r.type, r.ext, r.array, r.required, !!r.fileObject, !!r.encoded]),
  ])
export function fromSpec(op, text) {
  const example = Object.values(samples).includes(text.trim())
  const source = op.url
  const options = parseSpec(text).filter((o) => o.url === source && o.method === op.method)
  const data = {
    ...blank(),
    ...op,
    spec: text,
    sourceName: op.name,
    allowed: [...new Set(options.map((o) => o.mode))],
    original: op.mode,
    binaryMime: options.find((o) => o.mode === 'binary')?.mime,
    rows: op.rows.map((r) => ({ ...r, files: example && isFile(r) ? [book] : [] })),
    outputs: [...op.outputs].sort((a, b) => Number(isFile(b)) - Number(isFile(a))),
  }
  if (data.mode === 'binary' && !activeFiles(data).length) data.rows = [fresh('file', 'file', '파일')]
  if (data.mode === 'binary') data.rows = convert(data, 'binary').rows
  return { ...data, signature: signature(data) }
}
export const initial = () => fromSpec(parseSpec(samples.multi)[0], samples.multi)
export const changed = (d) => d.signature && d.signature !== signature(d)
// A preview keeps the source rows for returning to a different request body.
// Only visible rows contribute to trial bytes, the task preview and saved fields.
export function convert(d, mode, fileKey) {
  const next = { ...d, mode, fileKey }
  if (d.mode === 'binary' && mode !== 'binary') {
    next.rows = next.rows.map((r) => {
      if (!r.beforeBinary) return r
      const { beforeBinary, ...base } = r
      const files = beforeBinary.files?.[0] === r.files?.[0] ? beforeBinary.files : r.files
      return { ...base, ...beforeBinary, files }
    })
  }
  if (mode === 'binary' && !selectedFile(next)) {
    let key = 'file'
    while (next.rows.some((r) => r.key === key)) key += '_1'
    next.rows = [{ ...fresh('file', key, '첨부 파일'), addedForBinary: true }, ...next.rows]
  }
  if (mode === 'binary') {
    const selected = selectedFile(next)
    next.rows = next.rows.map((r) =>
      r === selected
        ? {
            ...r,
            beforeBinary: { required: r.required, array: r.array, files: r.files },
            required: true,
            array: false,
            files: r.files?.slice(0, 1) || [],
          }
        : r,
    )
  }
  if (mode !== 'binary') next.rows = next.rows.filter((r) => !r.addedForBinary || r.files?.length)
  return next
}
export const queryUrl = (d) => {
  const qs = new URLSearchParams()
  for (const r of visible(d)) {
    if (!r.key || !r.value) continue
    for (const v of r.array ? r.value.split(',') : [r.value]) qs.append(r.key, v.trim())
  }
  return d.url + (qs.size ? (d.url.includes('?') ? '&' : '?') + qs.toString() : '')
}
function encode(value) {
  let bytes = new TextEncoder().encode(String(value)),
    data = ''
  for (const b of bytes) data += String.fromCharCode(b)
  return btoa(data)
}
export function jsonValue(r, full = false) {
  const v = valueOfRow(r, full)
  return r.encoded && r.type === 'string' && v != null
    ? Array.isArray(v)
      ? v.map(encode)
      : encode(v)
    : v
}
export function jsonBody(d, full = false) {
  const entries = visible(d).map((r) => [r.key, jsonValue(r, full)])
  return entries.length === 1 && entries[0][0] === '$' ? entries[0][1] : Object.fromEntries(entries)
}
export function wire(d, full = false) {
  if (d.mode === 'query') return 'GET ' + queryUrl(d)
  const head = 'POST ' + (d.url || '/') + '\nContent-Type: ' + mime(d)
  if (d.mode === 'binary') {
    const f = selectedFile(d)?.files?.[0]
    return head + '\n\n' + (f ? '[' + f.size + ' bytes]' : '[시험 파일 미선택]')
  }
  if (d.mode === 'json') return head + '\n\n' + JSON.stringify(jsonBody(d, full), null, 2)
  const parts = visible(d).flatMap((r) => {
    const line = '--EES\nContent-Disposition: form-data; name="' + r.key + '"'
    if (isFile(r))
      return (r.files || []).map(
        (f) =>
          line +
          '; filename="' +
          f.name +
          '"\nContent-Type: ' +
          fileType(f) +
          '\n\n[' +
          f.size +
          ' bytes]',
      )
    return (r.array ? r.value.split(',') : [r.value]).map((v) => line + '\n\n' + v)
  })
  return head + '; boundary=EES\n\n' + parts.join('\n') + '\n--EES--'
}
export function invalid(d) {
  if (!d.url.trim()) return 'API 경로를 입력하세요.'
  try {
    const url = new URL(d.url)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || /[{}]/.test(d.url))
      throw Error()
  } catch {
    return '고정된 HTTP 또는 HTTPS 주소를 입력하세요.'
  }
  const list = visible(d)
  for (const rows of [list, d.outputs]) {
    if (rows.some((r) => !r.key.trim() || /[\x00-\x20"\\]/.test(r.key)))
      return '공백이나 따옴표 없이 항목 키를 입력하세요.'
    if (new Set(rows.map((r) => r.key)).size !== rows.length) return '중복된 항목 키를 수정하세요.'
  }
  if (d.outputs.some((r) => r.raw) && (d.outputs.length !== 1 || d.outputs[0].array))
    return '원본 파일로 받으려면 응답 항목을 단일 파일 한 개로 설정하세요.'
  if (d.mode === 'binary' && !list.length) return '파일 항목이 필요합니다.'
  if (activeFiles(d).reduce((sum, r) => sum + (r.files?.length || 0), 0) > 3)
    return '시험 파일은 총 3개까지 선택하세요.'
  for (const r of list) {
    if (isFile(r)) {
      if (
        r.ext &&
        r.ext !== '파일' &&
        r.files?.some((f) => !f.name.toLowerCase().endsWith('.' + r.ext.toLowerCase()))
      )
        return (r.label || r.key) + '의 파일 형식을 확인하세요.'
      if ((r.required || d.mode === 'binary') && !r.files?.length)
        return (r.label || r.key) + ' 시험 파일을 선택하세요.'
      continue
    }
    if (r.required && !r.value.trim()) return (r.label || r.key) + ' 시험값을 입력하세요.'
    const values = r.array ? r.value.split(',') : [r.value]
    if (
      r.value &&
      ['integer', 'number'].includes(r.type) &&
      values.some(
        (v) => !v.trim() || !(r.type === 'integer' ? Number.isInteger : Number.isFinite)(Number(v)),
      )
    )
      return (r.label || r.key) + ' 항목의 숫자를 확인하세요.'
  }
  return ''
}
export function savedTool(d, id) {
  const clean = (r) => {
    const { files, value, addedForBinary, beforeBinary, ...rest } = r
    return { ...rest, value: r.source === 'fixed' && !isFile(r) ? value : '', files: [] }
  }
  return {
    ...blank(),
    id,
    name: d.name.trim(),
    method: d.method,
    url: d.url,
    mode: d.mode,
    rows: visible(d).map(clean),
    outputs: d.outputs.map(clean),
    binaryMime: d.mode === 'binary' ? mime(d) : undefined,
  }
}
