import { blocked108 as credentialLike, invalid109 } from './safe109.js'
import { validKey } from './parameters.js'

export const pretty109 = (value) => (value === undefined ? '' : JSON.stringify(value, null, 2))
export function parsePayload109(text, response = false) {
  if (!text.trim()) return undefined
  const key = response ? 'sample' : 'body'
  if (text.length > 64000) throw invalid109('JSON을 64,000자 이내로 입력하세요.', key)
  let value
  try {
    value = JSON.parse(text)
  } catch (e) {
    const position = /position (\d+)/.exec(e.message)
    const where = position
      ? text.slice(0, Number(position[1])).split('\n').length + '번째 줄 부근의 '
      : ''
    throw invalid109(where + 'JSON을 확인하세요. 이름과 문자 값은 큰따옴표로 감싸 주세요.', key)
  }
  let count = 0
  function inspect(v, d) {
    if (++count > 6000 || d > 12)
      throw invalid109('중첩이 깊거나 데이터가 너무 많아요. 작은 예시로 시험하세요.', key)
    if (typeof v === 'number' && !Number.isFinite(v))
      throw invalid109('표현 가능한 숫자를 입력해 주세요.', key)
    if (typeof v === 'string' && credentialLike(v))
      throw invalid109('인증 정보는 본문에 입력하지 마세요.', key)
    if (v && typeof v === 'object') {
      for (const [k, sub] of Object.entries(v)) {
        if (!validKey(k) || /^x-user-proof$/i.test(k))
          throw invalid109('인증값과 예약된 이름은 제외하고 입력하세요.', key)
        inspect(sub, d + 1)
      }
    }
  }
  inspect(value, 0)
  return value
}
export const isRecord109 = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
export const type109 = (value) =>
  Array.isArray(value)
    ? 'array'
    : value === null
      ? 'null'
      : typeof value === 'number' && Number.isSafeInteger(value)
        ? 'integer'
        : typeof value
export function leaves109(body) {
  const items = []
  function walk(node, bits) {
    if (isRecord109(node) && Object.keys(node).length) {
      for (const [k, v] of Object.entries(node)) walk(v, [...bits, k])
    } else if (bits.length) {
      const path = bits.join('.')
      items.push({
        path,
        bits,
        value: node,
        type: type109(node),
        editable: bits.every((k) => !k.includes('.') && validKey(k)),
        variable:
          bits.every((k) => !k.includes('.') && validKey(k)) && node !== null && typeof node !== 'object',
      })
    }
  }
  walk(body, [])
  return items
}
export function write109(source, path, value, remove = false, original) {
  const body = source === undefined ? {} : structuredClone(source)
  const parts = path.split('.')
  if (!parts.every((k) => validKey(k) && !/^x-user-proof$/i.test(k)))
    throw invalid109('인증값을 제외하고 필드 이름을 확인하세요.', 'body')
  let node = body
  const parents = []
  for (const k of parts.slice(0, -1)) {
    if (!isRecord109(node)) throw invalid109('겹치는 항목 이름이 있어요. 이름을 바꿔 주세요.', 'body')
    if (!Object.hasOwn(node, k)) node[k] = {}
    if (original) {
      parents.push([node, k, Object.hasOwn(original, k)])
      original = original[k] || {}
    }
    node = node[k]
  }
  if (!isRecord109(node)) throw invalid109('필드 경로와 값이 겹쳐요. 항목 이름을 확인하세요.', 'body')
  if (remove) {
    delete node[parts.at(-1)]
    for (const [parent, key, keep] of parents.reverse()) {
      if (keep || Object.keys(parent[key]).length) break
      delete parent[key]
    }
  } else node[parts.at(-1)] = value
  return body
}
export function bind109(body, paths, labels, inputs, values) {
  const keys = new Set(inputs.map((p) => p.name))
  let fixed = structuredClone(body)
  const options = leaves109(body)
  for (const path of new Set(paths)) {
    const leaf = options.find((l) => l.path === path && l.variable)
    if (!leaf) throw invalid109(path + ' 항목을 다시 확인하거나 실행 입력에서 빼 주세요.', 'body')
    if (typeof leaf.value === 'string' && !leaf.value.trim())
      throw invalid109(path + '에 이번 시험에 쓸 값을 입력하세요.', 'body')
    let name = path.replaceAll('.', '_')
    while (keys.has(name)) name = 'body_' + name
    keys.add(name)
    inputs.push({
      name,
      wire_name: path,
      label: labels[path]?.trim() || path,
      type: leaf.type,
      in: 'body',
      required: true,
      nested105: true,
      httpInput101: true,
    })
    values[name] = leaf.value
    fixed = write109(fixed, path, undefined, true)
  }
  return fixed
}
export function restore109(op, values = {}, editing = false) {
  let body = structuredClone(op.request_settings?.body)
  for (const f of op.inputs || []) {
    if (f.in !== 'body') continue
    const value = values[f.name]
    if (!editing && (value === undefined || value === null || String(value).trim() === ''))
      throw invalid109(f.label + ' 값을 입력하세요.', 'body')
    const actual =
      value === undefined
        ? ''
        : f.type === 'boolean'
          ? value === true || value === 'true'
          : ['number', 'integer'].includes(f.type)
            ? Number(value)
            : String(value)
    body = write109(body, f.wire_name, actual)
  }
  return body
}
// Keep response metadata and original JSON separate from normalized worksheet rows.
export function matrix109(raw, explicit) {
  if (!isRecord109(raw)) return null
  let mapping = explicit
  if (
    !mapping &&
    Array.isArray(raw.columns) &&
    Array.isArray(raw.rows) &&
    (raw.rows.length === 0 || raw.rows.some(Array.isArray))
  )
    mapping = { columns: 'columns', rows: 'rows' }
  if (!mapping) return null
  const names = raw[mapping.columns],
    rows = raw[mapping.rows]
  if (
    !Array.isArray(names) ||
    !names.length ||
    !Array.isArray(rows) ||
    names.some((k) => typeof k !== 'string' || !validKey(k) || k.includes('.')) ||
    new Set(names).size !== names.length
  )
    throw invalid109('표의 열 이름은 비어 있거나 겹칠 수 없어요. 응답 예시를 확인하세요.', 'sample')
  if (rows.some((r) => !Array.isArray(r) || r.length !== names.length))
    throw invalid109('열 이름 개수와 각 행의 값 개수가 달라요. 순서대로 맞는지 확인하세요.', 'sample')
  return { mapping, names, data: rows.map((row) => Object.fromEntries(names.map((k, i) => [k, row[i]]))) }
}
