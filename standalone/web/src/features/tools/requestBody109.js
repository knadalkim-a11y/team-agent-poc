import { blocked108, invalid109 } from './safe109.js'
import { safe101 } from './http101.js'
import { pretty109 } from './payload109.js'
import { sizeLabel } from '../../shared/files.js'

export const octets109 = 'application/octet-stream'
export const withFile109 = (kind) => kind === 'multipart' || kind === 'binary'
export const withJson109 = (kind) => kind === 'json' || kind === 'multipart'

export function initialBody109(current) {
  const settings = current?.request_settings
  const file = current?.inputs.find((p) => p.in === 'file')
  return {
    bodyType:
      settings?.body_type === 'multipart'
        ? 'fields'
        : settings?.body_type || (file ? 'multipart' : 'json'),
    text: settings?.text ?? '',
    textType: settings?.content_type || 'text/plain',
    form: (settings?.form || []).map((row) => (row.input ? { ...row, variable: true, value: '' } : row)),
    fileKey: file?.wire_name || 'file',
    fileType: settings?.file_parts?.[0].content_type || octets109,
    moreFiles: settings?.file_parts?.slice(1) || [],
    jsonKey: settings?.json_part || 'payload',
  }
}

export function partName(value) {
  const name = value.trim()
  if (
    name.length > 80 ||
    !/^[A-Za-z_][A-Za-z0-9_.-]*(?:\[\])?$/.test(name) ||
    !safe101(name.replace(/\[\]$/, '')) ||
    /^x-user-proof$/i.test(name)
  )
    throw invalid109(
      '전송 이름은 영문이나 _로 시작하고 인증 정보 없이 80자까지 입력하세요. 예) files[]',
      'parts',
    )
  return name
}

function mediaType(value, text = false) {
  const kind = value.trim().toLowerCase()
  if (
    kind.length > 128 ||
    !/^[a-z0-9][a-z0-9.+_-]*\/[a-z0-9][a-z0-9.+_-]*$/.test(kind) ||
    kind.startsWith('multipart/')
  )
    throw invalid109('Content-Type은 매개변수 없이 image/png처럼 입력하세요.', 'parts')
  if (text && !/^(?:text\/|application\/(?:xml|graphql|yaml|x-yaml|[a-z0-9.+_-]+\+xml)$)/.test(kind))
    throw invalid109('문자 본문은 text/plain, XML, GraphQL 또는 YAML 형식을 사용하세요.', 'parts')
  return kind
}

function fixedText(value, limit) {
  if (
    blocked108(value) ||
    /(?:^|[\s"'{:?=&<])(?:x[-_]user[-_]proof|authorization|cookie|password|passwd|(?:api|private)[-_]?key|(?:access[-_]?)?token|secret|credential)["']?\s*[:=>]/i.test(
      value,
    )
  )
    throw invalid109('인증 정보는 본문에서 빼고 토큰 등록에서 설정하세요.', 'parts')
  if (value.includes('\0') || [...value].length > limit)
    throw invalid109('본문의 문자와 길이를 확인하세요.', 'parts')
  return value
}

export function parts109(draft, count) {
  return Array.from({ length: count }, (_, i) =>
    i === 0
      ? { name: draft.fileKey, content_type: draft.fileType }
      : draft.moreFiles[i - 1] || { name: draft.fileKey, content_type: octets109 },
  )
}

// Only the active body format enters the persisted request. No File objects or trial names here.
export function setBody109(kind, draft, settings, headers, count, inputs, values) {
  if (kind === 'json') {
    if (Object.hasOwn(settings, 'body')) headers['Content-Type'] = 'application/json'
    return
  }
  if (kind !== 'multipart') settings.body_type = kind === 'fields' ? 'multipart' : kind
  if (kind === 'text') {
    settings.text = fixedText(draft.text, 64000)
    settings.content_type = mediaType(draft.textType, true)
    headers['Content-Type'] = settings.content_type
    return
  }
  const used = new Set()
  if (withFile109(kind)) {
    if (!count || count > 3 || (kind === 'binary' && count !== 1))
      throw invalid109('파일은 최대 3개, 바이너리는 1개만 첨부하세요.', 'file')
    const parts = parts109(draft, count).map((f) => ({
      name: kind === 'binary' ? 'file' : partName(f.name),
      content_type: mediaType(f.content_type),
    }))
    // Retain the compact wire contract of existing single uploads.
    if (kind === 'binary' || count > 1 || parts[0].content_type !== octets109) settings.file_parts = parts
    if (kind === 'binary') {
      headers['Content-Type'] = parts[0].content_type
      return
    }
    headers['Content-Type'] = 'multipart/form-data'
    for (const p of parts) used.add(p.name.toLowerCase())
    if (Object.hasOwn(settings, 'body')) {
      settings.json_part = partName(draft.jsonKey)
      if (used.has(settings.json_part.toLowerCase()))
        throw invalid109('파일과 JSON의 전송 이름을 다르게 지정하세요.', 'parts')
      used.add(settings.json_part.toLowerCase())
    }
  }
  if (kind === 'urlencoded') headers['Content-Type'] = 'application/x-www-form-urlencoded'
  if (kind === 'fields') headers['Content-Type'] = 'multipart/form-data'
  const rows = draft.form.filter(({ key, value, variable }) => key.trim() || value || variable)
  if (rows.length > 40 || (kind !== 'multipart' && !rows.length))
    throw invalid109('폼 항목을 1~40개 입력하세요.', 'parts')
  if (rows.length)
    settings.form = rows.map((f, index) => {
      const key = partName(f.key)
      if (used.has(key.toLowerCase()))
        throw invalid109('폼 이름은 파일 및 JSON 전송 이름과 다르게 지정하세요.', 'parts')
      const value = fixedText(f.value, 4096)
      if (!f.variable) return { key, value }
      if (!value.trim()) throw invalid109(key + '에 이번 시험에 쓸 값을 입력하세요.', 'parts')
      let input = f.input || 'form109_' + (index + 1)
      while (inputs.some((p) => p.name === input || p.wire_name === input)) input += '_'
      inputs.push({
        in: 'body',
        type: 'string',
        name: input,
        wire_name: input,
        label: key,
        required: true,
      })
      values[input] = value
      return { key, input }
    })
}

export function bodyLines109(r) {
  const settings = r.op.request_settings
  const form = (settings.form || []).map(({ key, value, input }) => ({
    key,
    value: input ? r.values[input] : value,
  }))
  if (settings.body_type === 'urlencoded') {
    const encode = (s) =>
      encodeURIComponent(s)
        .replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
        .replaceAll('%20', '+')
    return ['', form.map(({ key, value }) => encode(key) + '=' + encode(value)).join('&')]
  }
  if (settings.body_type === 'text') return ['', settings.text]
  if (settings.body_type === 'multipart')
    return ['', ...form.map(({ key, value }) => key + ' = ' + value)]
  if (!r.file) return r.body === undefined ? [] : ['', pretty109(r.body)]
  if (settings.body_type === 'binary') return ['', r.file.name + ' · ' + sizeLabel(r.file.size)]
  const primary = r.op.inputs.find((f) => f.in === 'file')
  return [
    '',
    ...(r.files || [r.file]).map((file, i) => {
      const part = settings.file_parts?.[i]
      return [
        part?.name || primary.wire_name,
        file.name,
        sizeLabel(file.size),
        part?.content_type || octets109,
      ].join(' · ')
    }),
    ...form.map(({ key, value }) => key + ' = ' + value),
    ...(settings.json_part ? [settings.json_part + ' · application/json', pretty109(r.body)] : []),
  ]
}
