import {
  draft as original,
  field,
  newHeader,
  isMime,
  body,
  group,
  inputList as fieldsForRun,
  compile as prepare,
} from '../109-4-unified/request4.mjs'
import { needsToken, sensitive } from '../109-3-unified/headers3.mjs'
export * from '../109-4-unified/request4.mjs'

const normalize = (name) => name.trim().toLowerCase().replaceAll('_', '-')
const secretName = (name) =>
  needsToken(name) || /(?:^|[.-])(?:access|auth)[.-]?key(?:$|[.-])/i.test(normalize(name))
export function fromSpec(d) {
  const protectedNames = d.headers.filter((h) => h.source === 'token').map((h) => normalize(h.name))
  return {
    ...d,
    mode: 'spec',
    specType: d.format,
    protectedNames,
    multi: d.multi.filter((f) => f.optional != null),
    urlform: d.urlform.filter((f) => f.optional != null),
    headers: d.headers.map((h) =>
      h.source === 'token' || secretName(h.name)
        ? { ...h, source: 'token', auth: true, value: '', bearerName: h.bearer ? normalize(h.name) : '' }
        : h,
    ),
  }
}
export function draft(sample) {
  const d = original(sample)
  return {
    ...d,
    mode: 'auto',
    protectedNames: [],
    format: sample ? 'multi' : 'none',
    multi: sample ? d.multi : [],
    urlform: [],
    headers: d.headers.map((h) => ({ ...h, auth: true })),
  }
}
export const authHeader = () => ({ ...newHeader('', 'token'), auth: true })
const isProtected = (d, name) => secretName(name) || d.protectedNames?.includes(normalize(name))
export function renameHeader(d, h, name) {
  if (isMime(name)) return { ...h, name, value: '', source: 'fixed', bearer: false }
  if (h.auth || isProtected(d, name)) {
    return {
      ...h,
      name,
      source: 'token',
      value: normalize(h.name) === normalize(name) && h.source === 'token' ? h.value : '',
      bearer: !!h.bearerName && h.bearerName === normalize(name),
    }
  }
  return h.source === 'token' || isMime(h.name)
    ? { ...h, name, source: 'fixed', value: '', bearer: false }
    : { ...h, name }
}
export function changeSource(h, source) {
  if (h.source === source || h.auth || h.source === 'token' || !['fixed', 'user'].includes(source))
    return h
  return { ...h, source, value: '' }
}
export function enterHeaderValue(h, value) {
  return sensitive(value) ? { ...h, auth: true, source: 'token', value: '' } : { ...h, value }
}
function guarded(d) {
  return {
    ...d,
    headers: d.headers.map((h) => {
      if (isMime(h.name)) return { ...h, value: '', source: 'fixed' }
      if (!h.auth && !isProtected(d, h.name) && h.source !== 'token' && !sensitive(h.value)) return h
      const allowed = h.bearer ? ['bearer'] : ['portal', 'api', 'bearer']
      return {
        ...h,
        source: 'token',
        value: h.source === 'token' && allowed.includes(h.value) ? h.value : '',
      }
    }),
  }
}
export function inputList(d) {
  const data = guarded(d)
  // An optional upload is still available at run time if no trial file was picked.
  data[group(d)] = body(d).map((f) => (f.type === 'file' ? { ...f, source: 'user' } : f))
  return fieldsForRun(data)
}
export function compile(d, inputs) {
  const data = guarded(d)
  if (inputs) {
    const optionalValue = (f) => {
      if (!f.optional || (f.source !== 'user' && f.type !== 'file')) return f
      const value = inputs[f.id] ?? ''
      return { ...f, source: value.trim() ? 'user' : 'fixed', value }
    }
    data.headers = data.headers.map(optionalValue)
    data[group(d)] = body(d).map(optionalValue)
  }
  const request = prepare(data, inputs)
  for (const [key, error] of Object.entries(request.errors)) {
    if (error.includes('‘등록한 토큰’')) request.errors[key] = '인증에 사용할 토큰을 선택하세요.'
    else if (error.includes('등록한 토큰'))
      request.errors[key] = '인증 정보는 헤더의 ‘인증 추가’에서 연결하세요.'
  }
  return request
}

const slot = (format) => (format === 'url' ? 'urlform' : format)
const multiKinds = ['multi', 'url']
export function formatFor(d, type) {
  if (d.format === 'none') return type === 'file' ? 'multi' : type === 'json' ? 'json' : 'url'
  return d.format === 'url' && type === 'text' ? 'url' : 'multi'
}
const asPart = (f) => ({ ...f, name: f.name || (f.type === 'file' ? 'file' : '') })
export function addItem(d, type) {
  const format = formatFor(d, type)
  const existing = body(d)
  const rows = existing.map(asPart)
  // When adding to a locked draft the UI asks before combining it with a second format.
  const change = d.format !== format && d.mode !== 'auto'
  const parts =
    change && multiKinds.includes(format)
      ? d[slot(format)].filter((f) => f.name || f.value || f.optional != null)
      : []
  const fields = [...parts, ...rows.filter((r) => !parts.some((p) => p.id === r.id))]
  const item = field(type, type === 'file' && !fields.some((r) => r.name === 'file') ? 'file' : '')
  const merged = [...fields, item]
  return {
    format,
    [slot(format)]: merged,
    mode: change ? (format === d.specType ? 'spec' : 'manual') : d.mode,
  }
}
export function removeItem(d, id) {
  const rows = body(d).filter((r) => r.id !== id)
  const patch = { [group(d)]: rows }
  if (!rows.length && (d.mode === 'auto' || !multiKinds.includes(d.format))) {
    return { ...patch, format: 'none', mode: d.mode === 'spec' ? 'manual' : d.mode }
  }
  if (d.mode === 'auto' && d.format === 'multi') {
    if (rows.every((r) => r.type === 'text')) return { format: 'url', urlform: rows, multi: [] }
    if (rows.length === 1 && rows[0].type === 'json' && !rows[0].name.trim())
      return { format: 'json', json: rows, multi: [] }
  }
  return patch
}

// Explicit changes retain the other representations, including alternative OpenAPI request bodies.
export function setFormat(d, format) {
  const mode = d.specType === format ? 'spec' : 'manual'
  if (format === d.format || format === 'none') return { format, mode }
  const dest = slot(format)
  const existing = d[dest]
  if (existing.some((r) => r.name || r.value || r.optional != null)) return { format, mode }
  const rows = body(d)
  const kind = { binary: 'file', json: 'json', text: 'text' }[format]
  if (kind) {
    const same =
      rows.length === 1 && (rows[0].type === kind || (kind === 'json' && rows[0].type === 'part'))
    return { format, mode, [dest]: [same ? { ...rows[0], type: kind, name: '' } : field(kind)] }
  }
  if (format === 'multi') return { format, mode, multi: rows.map(asPart) }
  return { format, mode, urlform: rows.filter((f) => f.type === 'text') }
}
