import { blocked108, invalid109 } from './safe109.js'
import { safe101, base64Text114 } from './http101.js'
import { pretty109, bind109, parsePayload109, write109, isRecord109 } from './payload109.js'
import { wireValues } from '../../domain/connections/inputs.js'
import {
  previewJson114,
  bindJson109,
  newSlot109,
  readJson109,
  renderJson109,
  jsonFilePreview109,
} from './jsonBody109.js'
import {
  octets109,
  withFile109,
  withJson109,
  format109,
  isJson109,
  jsonFiles109,
} from './bodyDraft109.js'
export * from './bodyDraft109.js'
import { sizeLabel } from '../../shared/files.js'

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

function withoutInputs(f, body, fields) {
  for (const input of fields) body = write109(body, input.wire_name, undefined, true, f.fixed || {})
  return f.fixed !== undefined || Object.keys(body).length ? body : undefined
}

// Named document inputs can have aliases, conditional requirements and types
// that cannot be inferred from a single new example. Retain that contract.
function bindNamedBody(f, body, rows, settings, inputs, values) {
  const named = f.links
    .filter((link) => link.field)
    .map((link) => rows.find((r) => r.field === link.field) || link)
  const fresh = rows.filter((r) => !r.field)
  if (fresh.some((r) => r.path.some((key) => typeof key !== 'string' || key.includes('.'))))
    throw invalid109(
      '기존 입력과 함께 연결할 항목에는 배열 인덱스나 점이 포함된 이름을 쓸 수 없습니다.',
      'body',
    )
  const fields = named.map(({ field, source, alias }) => {
    const { prior, ...input } = field
    if (inputs.some((p) => p.name === field.name))
      throw invalid109(field.label + ' 항목의 입력 이름이 겹칩니다.', 'body')
    if (blocked108(alias)) throw invalid109('인증 정보 없이 표시 이름을 입력하세요.', 'body')
    return { ...input, label: alias?.trim() || field.label, ...(source === 'prior' && { prior: true }) }
  })
  const samples = Object.fromEntries(named.map((r) => [r.field.name, r.value]))
  try {
    Object.assign(values, wireValues(fields, samples))
  } catch (error) {
    throw invalid109(error.message, 'body')
  }
  inputs.push(...fields)
  if (fields[0]?.whole_body) return values[fields[0].name]
  const sent = withoutInputs(
    f,
    body,
    fields.filter((input) => !Object.hasOwn(values, input.name)),
  )
  const fixed = bind109(
    withoutInputs(f, body, fields) || {},
    fresh.map((r) => r.label),
    Object.fromEntries(fresh.map((r) => [r.label, r.alias])),
    inputs,
    values,
  )
  for (const row of fresh)
    if (row.source === 'prior')
      inputs.find((p) => p.in === 'body' && p.wire_name === row.label).prior = true
  if (f.fixed !== undefined || Object.keys(fixed).length || f.type === 'part') settings.body = fixed
  return f.requiredBody ? sent || {} : sent
}

export function bindBody109(kind, draft, settings, inputs, values) {
  if (!withJson109(kind)) return
  const f = draft.bodyItems?.find(
    (f) => isJson109(f) && (format109(kind) === 'json' || (f.legacy && f.type === 'part')),
  )
  if (f && !f.legacy) {
    if (!f.value.trim() && f.optional) return
    Object.assign(settings, bindJson109(f, inputs, values, 64000))
    return JSON.parse(f.value)
  }
  const body = parsePayload109(draft.body)
  const named = f?.links?.find((r) => r.field)
  if (named?.field.whole_body) {
    if (kind !== 'json') throw invalid109('전체 본문 입력은 JSON 형식으로 보내세요.', 'body')
  } else if (named && !isRecord109(body))
    throw invalid109('기존 본문 입력이 있는 JSON 객체를 입력하세요.', 'body')
  if (body === undefined && !named) return
  if (f?.legacy && f.links && (named || (body && typeof body === 'object'))) {
    const rows = readJson109(f.value, f.links).filter((row) => row.source !== 'fixed')
    if (named) return bindNamedBody(f, body, rows, settings, inputs, values)
    if (rows.some((row) => row.missing))
      throw invalid109('JSON 원문에 이번 시험에 쓸 값을 입력하세요.', 'body')
    if (
      rows.some(
        (row) => row.source === 'prior' || row.path.some((p) => typeof p !== 'string' || p.includes('.')),
      )
    ) {
      Object.assign(settings, bindJson109(f, inputs, values, 64000))
    } else
      settings.body = bind109(
        body,
        rows.map((r) => r.label),
        Object.fromEntries(rows.map((r) => [r.label, r.alias])),
        inputs,
        values,
      )
  } else settings.body = bind109(body, draft.bodyKeys, draft.fieldLabels, inputs, values)
  return body
}

// Only the active body format enters the persisted request. No File objects or trial names here.
export function setBody109(kind, draft, settings, headers, count, inputs, values) {
  if (kind === 'none') return
  if (kind === 'jsonfile') {
    const slots = jsonFiles109(draft.bodyItems[0])
    if (!settings.json || !count || count > 3 || count !== slots.length)
      throw invalid109(
        'JSON의 파일 항목마다 시험 파일을 하나씩 선택하세요. 최대 3개까지 보낼 수 있습니다.',
        'file',
      )
    settings.json_files = slots
    settings.file_parts = parts109(draft, count)
    headers['Content-Type'] = 'application/json'
    return
  }
  if (kind === 'json') {
    if (
      settings.json ||
      Object.hasOwn(settings, 'body') ||
      draft.bodyItems?.[0]?.requiredBody ||
      inputs.some((p) => p.in === 'body' && Object.hasOwn(values, p.name))
    )
      headers['Content-Type'] = 'application/json'
    return
  }
  if (kind !== 'multipart') settings.body_type = kind === 'fields' ? 'multipart' : kind
  if (kind === 'text') {
    const f = draft.bodyItems?.[0]
    const value = fixedText(draft.text, 64000)
    if (f?.variable) settings.text_input = newSlot109(inputs, values, { ...f, label: '텍스트' }, value)
    else settings.text = value
    settings.content_type = mediaType(draft.textType, true)
    headers['Content-Type'] = settings.content_type
    return
  }
  const used = new Set()
  if (withFile109(kind)) {
    if (!count || count > 3 || (kind === 'binary' && count !== 1))
      throw invalid109('파일은 최대 3개, 바이너리는 1개만 첨부하세요.', 'file')
    if (draft.bodyItems?.filter((f) => f.type === 'file').length > count)
      throw invalid109('시험 파일을 모두 첨부하세요.', 'file')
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
    if (settings.json || Object.hasOwn(settings, 'body')) {
      settings.json_part = partName(draft.jsonKey)
      if (used.has(settings.json_part.toLowerCase()))
        throw invalid109('파일과 JSON의 전송 이름을 다르게 지정하세요.', 'parts')
      used.add(settings.json_part.toLowerCase())
    }
  }
  if (kind === 'urlencoded') headers['Content-Type'] = 'application/x-www-form-urlencoded'
  if (kind === 'fields') headers['Content-Type'] = 'multipart/form-data'
  const rows = draft.form.filter(
    (f) => f.source !== 'omit' && (!f.optional || f.value.trim() || f.variable || f.source === 'fixed'),
  )
  if (rows.length > 40 || (kind !== 'multipart' && !rows.length))
    throw invalid109('폼 항목을 1~40개 입력하세요.', 'parts')
  if (rows.length)
    settings.form = rows.map((f, index) => {
      const key = partName(f.key)
      if (used.has(key.toLowerCase()))
        throw invalid109('폼 이름은 파일 및 JSON 전송 이름과 다르게 지정하세요.', 'parts')
      if (isJson109(f)) {
        if (kind === 'urlencoded') throw invalid109('JSON은 multipart/form-data로 보내세요.', 'parts')
        return {
          key,
          ...bindJson109(f, inputs, values, 4096),
          ...(f.type === 'part' ? { part: true } : {}),
        }
      }
      const value = fixedText(f.value, 4096)
      if ((f.optional === false || (f.optional && f.source === 'fixed')) && !value.trim() && !f.variable)
        throw invalid109(key + ' 값을 입력하세요.', 'parts')
      if (!f.variable) return { key, value }
      if (!value.trim()) throw invalid109(key + '에 이번 시험에 쓸 값을 입력하세요.', 'parts')
      const input = newSlot109(inputs, values, { ...f, key }, value, index + 1)
      return { key, input }
    })
}

export function bodyLines109(r) {
  const settings = r.op.request_settings
  const form = (settings.form || []).map((f) => ({
    key: f.key + (f.part ? ' · application/json' : ''),
    value: f.json ? renderJson109(f, r.values) : f.input ? r.values[f.input] : f.value,
  }))
  if (settings.body_type === 'urlencoded') {
    const encode = (s) =>
      encodeURIComponent(s)
        .replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
        .replaceAll('%20', '+')
    return ['', form.map(({ key, value }) => encode(key) + '=' + encode(value)).join('&')]
  }
  if (settings.body_type === 'text')
    return ['', settings.text_input ? r.values[settings.text_input] : settings.text]
  if (settings.json_files)
    return [
      '',
      jsonFilePreview109(
        renderJson109(settings, r.values, r.op.inputs),
        settings.json_files,
        r.files,
        settings.file_parts,
      ),
    ]
  if (!r.file && settings.json) return ['', renderJson109(settings, r.values, r.op.inputs)]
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
    ...(settings.json_part
      ? [
          settings.json_part + ' · application/json',
          settings.json ? renderJson109(settings, r.values, r.op.inputs) : pretty109(r.body),
        ]
      : []),
  ]
}

// A partial preview excludes invalid rows and never reads a file's contents.
export function bodyPreview109(draft, file) {
  const format = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(draft.method)
    ? format109(draft.bodyType)
    : 'none'
  const parts = []
  let index = 0
  for (const f of format === 'none' ? [] : draft.bodyItems || []) {
    const chosen = f.type === 'file' ? file?.[index++] : undefined
    try {
      const name = ['multi', 'url'].includes(format) ? partName(f.key) : ''
      if (f.source === 'omit' || (f.optional && !f.value?.trim() && f.type !== 'file')) continue
      if (f.type === 'file') {
        if (!chosen || blocked108(chosen.name)) continue
        parts.push({ type: 'file', name, value: chosen.name, content_type: mediaType(f.content_type) })
      } else if (isJson109(f)) {
        let value = previewJson114(f, base64Text114)
        if (f.legacy) {
          const body = parsePayload109(f.value)
          if (f.links?.some((l) => l.field?.whole_body)) {
            if (body === undefined || (body === null && !f.links[0].field.constraints?.nullable)) continue
          } else if (f.links?.some((l) => l.field && !l.field.required)) {
            const missing = readJson109(value, f.links)
              .filter((r) => r.missing && r.field && !r.field.required)
              .map((r) => r.field)
            const sent = withoutInputs(f, body, missing)
            if (!sent && !f.requiredBody) continue
            value = pretty109(sent || {})
          }
        } else if (draft.bodyType === 'jsonfile')
          value = jsonFilePreview109(
            value,
            jsonFiles109(f),
            file,
            parts109(draft, 1 + draft.moreFiles.length),
          )
        else if (f.specRows) readJson109(value, f.links)
        else bindJson109(f, [], {}, format === 'multi' ? 4096 : 64000)
        parts.push({ name, type: f.type, value })
      } else {
        if (f.variable && !f.value.trim()) continue
        parts.push({ name, type: 'text', value: fixedText(f.value, format === 'text' ? 64000 : 4096) })
      }
    } catch {
      /* Let the editor report the failing row on submit. */
    }
  }
  let content = parts[0]?.value || ''
  if (format === 'url') content = new URLSearchParams(parts.map((p) => [p.name, p.value])).toString()
  if (format === 'multi') content = parts.map((p) => p.name + ': ' + p.value).join('\n')
  let mime = {
    multi: 'multipart/form-data',
    url: 'application/x-www-form-urlencoded',
    json: 'application/json',
    none: '',
  }[format]
  if (format === 'binary' || format === 'text') {
    try {
      mime = format === 'text' ? mediaType(draft.textType, true) : mediaType(draft.fileType)
    } catch {
      mime = ''
    }
  }
  return { format, parts, content, mime }
}
