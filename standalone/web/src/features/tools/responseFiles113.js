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
export function responseFiles113(op, resolve, schema, warn = () => {}) {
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
    const file = fileObject114(s, schema, true)
    const name = keys.find((k) => /^file[_.-]?name$/i.test(k) && !schema(props[k]).writeOnly)
    for (const k of keys) {
      if (!left || rules.size >= 12) break
      if (file && k === 'contentBase64' && path.length < 12) {
        if (file.inferred)
          warn('응답의 contentBase64 이름에서 파일 형식을 추정했습니다. 인코딩을 확인하세요.')
        add({
          kind: 'base64',
          path: [...path, k],
          name_path: [...path, 'name'],
          media_type: file.mediaType,
        })
      } else walk(props[k], [...path, k], name && k !== name ? [...path, name] : undefined)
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

// A wildcard describes the entire array, even when only some items have names.
const slot = (rule) => JSON.stringify([rule.kind, rule.path])
const responsePath = (rule) =>
  rule.kind === 'base64' ? (rule.path.length ? pathLabel(rule.path) : '$') : null

// A file-only probe must not silently drop unrelated columns of an existing tool.
export function fileOnlyMapping(files, rules = [], previous = []) {
  const keys = new Set(rules.map(ruleKey))
  const selected = files.filter(({ rule }) => keys.has(ruleKey(rule)))
  return (
    selected.length > 0 &&
    previous.every((f) => selected.some(({ rule }) => responsePath(rule) === f.path))
  )
}

// Remember explicit removals in this editor only, including edits in the response table.
export function editFileChoices(draft, change) {
  if (!change.responseFiles || 'skippedFiles' in change) return { ...draft, ...change }
  const skipped = new Set(draft.skippedFiles)
  for (const rule of draft.responseFiles || []) skipped.add(slot(rule))
  for (const rule of change.responseFiles) skipped.delete(slot(rule))
  return { ...draft, ...change, skippedFiles: [...skipped] }
}

// Only the server's successful file inspection supplies new rules. A sample alone
// doesn't make a file mandatory. Never copy attachment bytes into the draft.
export function receiveFiles113(draft, files) {
  const responseFiles = [...(draft.responseFiles || [])]
  const occupied = new Set([...responseFiles.map(slot), ...(draft.skippedFiles || [])])
  const detected = new Map()
  const received = files.map((file) => {
    if (file.declared !== false) return file
    const key = slot(file.rule)
    if (!detected.has(key)) {
      const field = draft.output114?.find((f) => f.path === responsePath(file.rule))
      const label = field?.label?.trim()
      const rule = {
        ...file.rule,
        required: field?.required ?? false,
        ...(field?.workflow_hidden &&
          !draft.autoFiles115?.includes(field.path) && { workflow_hidden: true }),
        ...(label && publicKey(label) && { label }),
      }
      detected.set(key, rule)
      if (!occupied.has(key) && responseFiles.length < 12) responseFiles.push(rule)
    }
    return { ...file, rule: detected.get(key) }
  })
  return { received, responseFiles }
}

// Recognize the documented file object, never a generic {name, data} pair.
// The name and media type travel with this file, including inside object arrays.
export function fileObject114(s, schema, response = false) {
  const props = object(s.properties)
  if (!props.name || !props.contentType || !props.contentBase64 || props.fileId) return
  if (!response && Object.keys(props).length !== 3) return
  const name = schema(props.name)
  const type = schema(props.contentType)
  const body = schema(props.contentBase64)
  if (
    [name, type, body].some(
      (p) =>
        p[response ? 'writeOnly' : 'readOnly'] ||
        (p.type && p.type !== 'string') ||
        p.format === 'password',
    )
  )
    return
  if (body.format === 'binary' || (body.contentEncoding && !/^base64$/i.test(body.contentEncoding)))
    return
  const options = [
    body.contentMediaType,
    s.contentMediaType,
    type.const,
    type.enum?.length === 1 && type.enum[0],
  ]
    .map(media)
    .filter(Boolean)
  if (new Set(options).size > 1 || options[0]?.startsWith('multipart/')) return
  // A request must send an allowed value. The response can contain a
  // different type per member, so leave a multi-type response unpinned.
  let mediaTypes
  if (!response && Array.isArray(type.enum) && type.enum.length > 1) {
    const allowed = [
      ...new Set(type.enum.map(media).filter((m) => m && !m.startsWith('multipart/') && !blocked108(m))),
    ]
    if (!allowed.length || (options.length && !allowed.includes(options[0]))) return
    if (!options.length) {
      mediaTypes = allowed
      options.push([type.default, type.example].map(media).find((m) => allowed.includes(m)) || allowed[0])
    }
  }
  return {
    mediaType: options[0] || 'application/octet-stream',
    ...(mediaTypes?.length > 1 ? { mediaTypes } : {}),
    inferred: body.format !== 'byte' && !body.contentEncoding,
  }
}

export function ruleFromField114({ key, kind, array, fileObject, mediaType, nameKey }) {
  if (kind === 'binary') return { kind, media_type: mediaType }
  if (kind === 'multipart') return { kind, media_type: 'multipart/mixed' }
  const parts = key === '$' ? [] : key.split('.')
  if (
    parts.length + Number(array) + Number(fileObject) > 12 ||
    parts.some((k) => !publicKey(k) || !/^[\w가-힣-]+$/.test(k))
  )
    throw Error('인증 정보나 특수문자가 없는 항목 키를 입력하세요.')
  const path = [...parts, ...(array ? ['*'] : [])]
  const rule = { kind: 'base64', path, media_type: mediaType }
  if (fileObject) {
    rule.path = [...path, 'contentBase64']
    rule.name_path = [...path, 'name']
  } else if (nameKey && !array) {
    if (
      !parts.length ||
      !publicKey(nameKey) ||
      !/^[\w가-힣-]+$/.test(nameKey) ||
      nameKey === parts.at(-1)
    )
      throw Error('같은 객체에 있는 파일 이름의 키를 확인하세요.')
    rule.name_path = [...parts.slice(0, -1), nameKey]
  }
  return rule
}
