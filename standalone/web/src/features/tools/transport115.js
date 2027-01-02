import { bodyPatch109, format109, octets109 } from './bodyDraft109.js'
import { source114 } from './registry114.js'
import { validKey } from './parameters.js'

function unsupported() {
  throw Error(
    '이 본문은 자동으로 변환할 수 없습니다. 상세 요청 설정에서 중첩 항목, 파일 개수와 데이터 타입을 확인하세요.',
  )
}

function toJson(draft, patch) {
  const value = Object.create(null),
    links = [],
    specRows = [],
    keys = new Set()
  for (const item of draft.bodyItems) {
    const key = draft.bodyType === 'binary' ? item.key || 'file' : item.key
    if (
      !['text', 'file'].includes(item.type) ||
      !validKey(key) ||
      keys.has(key) ||
      /^x-user-proof$/i.test(key)
    )
      unsupported()
    keys.add(key)
    const path = [key]
    const file = item.type === 'file'
    const source = file
      ? 'file'
      : item.variable
        ? item.source === 'prior'
          ? 'prior'
          : 'user'
        : item.optional && !item.value && item.source !== 'fixed'
          ? 'omit'
          : 'fixed'
    const title = file ? draft.fileLabel114 || item.alias || key : (item.alias ?? key)
    if (source !== 'omit') value[key] = file ? null : item.value
    if (['user', 'prior', 'file'].includes(source))
      links.push({ path, source, type: 'string', alias: title, ...(item.input && { input: item.input }) })
    specRows.push({
      path,
      type: 'string',
      title,
      required: file || !item.optional,
      contract114: true,
      ...(file && { file: true, mediaType: item.content_type || octets109 }),
    })
  }
  const doc = { type: 'json', id: 'json115', key: '', value: JSON.stringify(value), links, specRows }
  return { ...patch, ...bodyPatch109([doc], 'json', 'manual'), converted115: true }
}

function toMulti(draft, patch, rows) {
  const doc = draft.bodyItems[0]
  if (doc?.legacy || draft.bodyItems.length !== 1 || !doc?.value?.trim()) unsupported()
  const data = JSON.parse(doc.value)
  const members = rows.filter((r) => r.field)
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    Object.keys(data).some((key) => !members.some((r) => r.key === key))
  )
    unsupported()
  const items = members.map((r, index) => {
    const source = source114(r)
    if (
      r.array ||
      r.fileObject ||
      r.field.path.length !== 1 ||
      r.field.path[0] !== r.key ||
      !/^[A-Za-z_][A-Za-z0-9_.-]{0,79}$/.test(r.key) ||
      (!r.file && (r.base64 || r.type !== 'string' || (source === 'fixed' && r.field.value === null))) ||
      (r.file && source === 'omit') ||
      source === 'review'
    )
      unsupported()
    return {
      id: 'part115-' + index,
      key: r.key,
      type: r.file ? 'file' : 'text',
      alias: r.label,
      optional: !r.required,
      value: r.file ? '' : r.value,
      ...(r.file
        ? { content_type: r.type }
        : { variable: ['user', 'prior'].includes(source), source, input: r.field.input }),
    }
  })
  return { ...patch, ...bodyPatch109(items, 'multi', 'manual'), converted115: true }
}

// The body editor caches each explicitly chosen media type, including any
// alternative OpenAPI contracts. Synthesize a format only for a single flat
// schema. File bytes remain in the parent and are never cached here.
export function transfer115(draft, patch, requestRows) {
  const old = format109(draft.bodyType),
    next = format109(patch.bodyType)
  if (old === next || !draft.bodyItems.length) return patch
  if (draft.bodyCache?.[next] && (!draft.converted115 || old === 'binary')) return patch
  if (next === 'binary') {
    const file = requestRows.find((r) => r.file)
    if (!file) return patch
    const part = { ...patch.bodyItems[0], key: file.key, content_type: file.type }
    return { ...patch, ...bodyPatch109([part], 'binary', patch.bodyMode) }
  }
  if (next === 'json' && (old === 'multi' || old === 'binary')) return toJson(draft, patch)
  if (next === 'multi' && old === 'json' && draft.bodyType === 'jsonfile')
    return toMulti(draft, patch, requestRows)
  return patch
}
