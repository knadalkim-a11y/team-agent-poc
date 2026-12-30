// Keep response contracts independent of examples, credentials and remote resources.
import { blocked108 } from './safe109.js'

const hidden =
  /password|passwd|authorization|secret|cookie|token|credential|(?:api|private)[-_]?key|(^|_)pat($|_)|x[-_]user[-_]proof|^(__proto__|constructor|prototype|\*|\.{1,2})$|[\x00-\x1f\x7f/\\]/i
const publicKey = (k) => k.length > 0 && k.length <= 180 && !hidden.test(k) && !blocked108(k)
const media = (s) => {
  const type = typeof s === 'string' ? s.split(';')[0].trim().toLowerCase() : ''
  return type.length <= 127 && /^[\da-z][\w.+-]*\/[\da-z][\w.+-]*$/.test(type) ? type : ''
}
const fileType =
  /^(?:(image|audio|video)\/|text\/(csv|tab-separated-values)$|application\/(octet-stream|pdf|zip|gzip|msword|vnd\.ms-[\w.-]+|vnd\.openxmlformats-officedocument\.[\w.-]+)$)/
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
export const fileMediaType = (value) => {
  const type = media(value)
  return fileType.test(type) ? type : ''
}
export function ruleKey(rule) {
  return JSON.stringify([rule.kind, rule.path, rule.name_path, rule.media_type])
}
export function responseFiles113(op, resolve, schema) {
  const rules = new Map()
  const types = new Set()
  let left = 1200
  function add(rule) {
    if (rules.size < 12) rules.set(ruleKey(rule), rule)
  }
  function walk(source, path = [], namePath) {
    if (!source || !left || path.length > 12 || rules.size >= 12) return
    left--
    const s = schema(source)
    if (s.writeOnly) return
    if (s.format === 'byte' || /^base64$/i.test(s.contentEncoding)) {
      const mime = media(s.contentMediaType)
      add({
        kind: 'base64',
        path,
        ...(namePath ? { name_path: namePath } : {}),
        ...(mime && !mime.startsWith('multipart/') ? { media_type: mime } : {}),
      })
      return
    }
    if (s.items) walk(s.items, [...path, '*'])
    const props = object(s.properties)
    const keys = Object.keys(props).filter(publicKey)
    const name = keys.find((k) => /^file[_.-]?name$/i.test(k) && !props[k]?.writeOnly)
    for (const k of keys) {
      if (!left || rules.size >= 12) break
      walk(props[k], [...path, k], name && k !== name ? [...path, name] : undefined)
    }
  }
  // No "default" response: it often documents an error instead of a successful download.
  for (const [status, source] of Object.entries(object(op.responses))) {
    if (!/^2(?:\d\d|XX)$/i.test(status) || ['204', '205'].includes(status)) continue
    const res = resolve(source)
    for (const [key, entry] of Object.entries(object(res.content))) {
      const mime = media(key)
      if (!mime) continue
      types.add(mime)
      if (/^(application|text)\/(?:[\w.-]+\+)?json$/.test(mime)) walk(entry?.schema)
      else if (mime.startsWith('multipart/')) add({ kind: 'multipart', media_type: mime })
      else if (
        fileMediaType(mime) ||
        schema(entry?.schema).format === 'binary' ||
        Object.keys(object(res.headers)).some((k) => /^content-disposition$/i.test(k))
      ) {
        add({ kind: 'binary', media_type: mime })
      }
    }
  }
  return { responseFiles: [...rules.values()], accept: [...types].join(', ') }
}

export const fileKind = (rule) =>
  ({ base64: 'JSON · Base64', binary: '파일 원본', multipart: 'Multipart' })[rule.kind]

export const pathLabel = (path) =>
  path
    ?.map((part, i) =>
      part === '*' ? '[]' : typeof part === 'number' ? '[' + part + ']' : (i ? '.' : '') + part,
    )
    .join('') || '응답 본문'

// Choosing a detected file is local editing. Replaying a POST merely to change the result is unsafe.
export function setResponseRule(rules = [], rule, checked) {
  const key = ruleKey(rule)
  const next = rules.filter((r) => ruleKey(r) !== key)
  if (checked) next.push(rule)
  return next
}
