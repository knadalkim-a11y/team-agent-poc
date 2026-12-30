import { indentParams } from './paramDraft.js'
import { checkHeader, needsToken, sensitive } from './headers3.mjs'
import { readBindings, composeBindings } from './jsonBindings3.mjs'

export const formats = {
  multi: 'multipart/form-data',
  json: 'application/json',
  url: 'application/x-www-form-urlencoded',
  text: 'text/plain',
  binary: 'application/octet-stream',
  none: '',
}
export const kinds = { file: '파일', json: 'JSON 문자열', text: '문자열', part: 'JSON 파트' }
export const tokens = { portal: '포털 토큰', api: 'API 키', bearer: 'Bearer 토큰' }
export const isMime = (name) => name.trim().toLowerCase() === 'content-type'
export const isJson = (k) => k === 'json' || k === 'part'
let serial = 0
export function field(type = 'text', name = '', value = '') {
  return { id: ++serial, name, type, value, source: 'fixed', rows: [] }
}
export const newHeader = (name = '', source = 'fixed', value = '') => ({
  ...field('header', name, value),
  source,
})
export function draft(sample) {
  return {
    method: 'POST',
    url: sample ? 'https://api.example.test/upload' : '',
    format: sample ? 'multi' : 'json',
    headers: sample ? [newHeader('X-Pygw-Secret-Dbgw', 'token', 'portal')] : [],
    multi: sample
      ? [
          field('file', 'file', 'sample.pdf'),
          field('json', 'params', '{}'),
          field('text', 'timeoutSeconds', '60'),
        ]
      : [field('file')],
    urlform: [field()],
    json: [field('json', '')],
    binary: [field('file', '')],
    text: [field('text', '')],
    none: [],
  }
}
export const active = (d) => (d.method === 'GET' ? 'none' : d.format)
export const group = (d) => (active(d) === 'url' ? 'urlform' : active(d))
export const body = (d) => d[group(d)]
export function bindings(f) {
  if (f.value.length > 4096) throw Error('시안은 JSON을 4,096자까지 지원합니다.')
  if (sensitive(f.value)) throw Error('인증 정보는 헤더에서 등록한 토큰으로 연결하세요.')
  const model = readBindings(f.value, f.rows)
  if (
    model.rows.some(
      (r) =>
        r.path.some((k) => typeof k === 'string' && needsToken(k) && k.toLowerCase() !== 'key') ||
        (typeof r.value === 'string' && sensitive(r.value)),
    )
  )
    throw Error('인증 정보는 헤더에서 등록한 토큰으로 연결하세요.')
  return model
}
export function updateJSON(f, text) {
  const next = { ...f, value: text }
  try {
    next.rows = bindings(next).rows
  } catch {} // Keep the last good connections while editing partial JSON.
  return next
}
export function inputList(d) {
  const inputs = []
  for (const f of [...d.headers, ...body(d)]) {
    if (f.type === 'header' && isMime(f.name)) continue
    if (isJson(f.type)) {
      for (const r of bindings(f).rows) {
        if (r.source === 'user')
          inputs.push({ ...r, id: f.id + '-' + r.id, name: r.alias || r.label, group: f.name })
      }
    } else if (f.type === 'file' || f.source === 'user') inputs.push(f)
  }
  return inputs
}
const key = (name) => name.toLowerCase().replaceAll('_', '-')
export function compile(d, inputs) {
  const method = d.method,
    format = active(d),
    url = d.url.trim(),
    mime = formats[format]
  const headers = [],
    parts = [],
    errors = {},
    seen = new Set()
  let address = ''
  if (!url) errors.url = '명세서에 있는 요청 주소를 입력하세요.'
  else
    try {
      const link = new URL(url)
      if (
        !['http:', 'https:'].includes(link.protocol) ||
        link.username ||
        link.password ||
        link.hash ||
        sensitive(url) ||
        [...link.searchParams.keys()].some(needsToken)
      )
        throw Error()
      address = url
    } catch {
      errors.url = '인증 정보가 없는 HTTP 또는 HTTPS 주소를 입력하세요.'
    }
  for (const f of d.headers) {
    const name = f.name.trim()
    if (isMime(name)) {
      if (seen.has('content-type')) errors[f.id] = '바디 형식은 한 번만 지정하세요.'
      seen.add('content-type')
      continue
    }
    const val = f.source === 'user' && inputs ? (inputs[f.id] ?? '') : f.value
    let message = checkHeader(name, val, f.source)
    if (!message && seen.has(key(name))) message = '같은 이름의 헤더가 있습니다.'
    if (!message && !val.trim()) message = '시험에 사용할 값을 입력하세요.'
    if (message) errors[f.id] = message
    else {
      seen.add(key(name))
      headers.push({
        name,
        value: f.source === 'token' ? (val === 'bearer' ? 'Bearer ' : '') + '••••••••' : val.trim(),
        hidden: f.source === 'token',
      })
    }
  }
  if (mime) headers.push({ name: 'Content-Type', value: mime, auto: true })
  const grouped = ['multi', 'url'].includes(format)
  const taken = new Map()
  for (const f of body(d)) {
    const type = f.type,
      name = f.name.trim()
    try {
      if (grouped) {
        if (!name) throw Error('바디 항목 이름을 입력하세요.')
        if (name.length > 80 || !/^[A-Za-z_][A-Za-z0-9_.-]*(?:\[\])?$/.test(name))
          throw Error('영문 또는 _로 시작하는 항목 이름을 입력하세요.')
        if (needsToken(name) && name.toLowerCase() !== 'key')
          throw Error('인증값은 헤더에서 등록한 토큰으로 연결하세요.')
        if (
          taken.has(name.toLowerCase()) &&
          !(type === 'file' && taken.get(name.toLowerCase()) === 'file')
        )
          throw Error('다른 항목 이름을 사용하세요.')
        taken.set(name.toLowerCase(), type)
      }
      let value = f.value
      if (isJson(type)) {
        const model = bindings(f)
        const values =
          inputs && Object.fromEntries(model.rows.map((r) => [r.id, inputs[f.id + '-' + r.id]]))
        value = composeBindings(model, values)
        if (sensitive(value)) throw Error('인증 정보를 제외하세요.')
        if (format === 'multi' && value.length > 4096)
          throw Error('JSON 문자열을 4,096자 이내로 입력하세요.')
      } else {
        if (inputs && (type === 'file' || f.source === 'user')) value = inputs[f.id] ?? ''
        if (type === 'file' && !value) throw Error('파일을 선택하세요.')
        if (!value.trim()) throw Error('값을 입력하세요.')
        if (sensitive(value)) throw Error('인증 정보는 헤더에서 등록한 토큰으로 연결하세요.')
      }
      parts.push({ name, type, value })
    } catch (e) {
      errors[f.id] = e.message
    }
  }
  if (grouped && !body(d).length) errors.body = '바디에 항목을 추가하세요.'
  const headerText = headers.map((h) => h.name + ': ' + h.value).join('\n')
  const plain = parts.map((f) => (f.type === 'file' ? '[' + f.value + ']' : f.value))
  const content =
    format === 'multi'
      ? parts.map((f, i) => f.name + ': ' + plain[i]).join('\n')
      : format === 'url'
        ? new URLSearchParams(parts.map((f) => [f.name, f.value])).toString()
        : plain[0] || ''
  const original = [address ? method + ' ' + address : '', headerText, content ? '\n' + content : '']
    .filter(Boolean)
    .join('\n')
  return { headers, parts, method, address, format, content, original, errors }
}
export function echo({ method, headers, parts, format, content }) {
  // The mock echoes only masked values and file names. Keep JSON literals exactly as supplied.
  const result = { method, headers: Object.fromEntries(headers.map((h) => [h.name, h.value])) }
  if (format === 'multi') {
    const files = Object.create(null)
    const form = []
    for (const { name, type, value } of parts) {
      if (type === 'file') {
        files[name] = Object.hasOwn(files, name) ? [files[name], value].flat() : value
      } else {
        form.push(JSON.stringify(name) + ':' + (type === 'part' ? value : JSON.stringify(value)))
      }
    }
    if (Object.keys(files).length) result.files = files
    if (form.length)
      return indentParams(JSON.stringify(result).slice(0, -1) + ',"form":{' + form.join(',') + '}}')
  } else if (format === 'json') {
    return indentParams(JSON.stringify(result).slice(0, -1) + ',"body":' + content + '}')
  } else if (format !== 'none') result.body = content
  return JSON.stringify(result, null, 2)
}
