// A result grain is either the response itself ($), or one array path.
// Only the chosen branch is traversed. Parent fields travel with each item.
export const uid = (() => {
  let i = 0
  return () => Date.now().toString(36) + '-' + (++i).toString(36)
})()
export const types = { string: '문자', number: '숫자', boolean: '참·거짓', date: '날짜' }
export const inTypes = { ...types, array: '목록' }
export const roles = { value: '일반 값', id: '식별자', measure: '측정값', state: '상태', time: '일시' }
export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
export const systems = { EMS: '설비·지그 유지보전', APC: '공정 조건 관리' }
export const localDate = '2026-12-20'
export const scalar = (x) => x != null && typeof x !== 'object'
export const keyLabel = (p) =>
  p === '자체' || p === '$'
    ? '응답 값'
    : p
        .split('.')
        .at(-1)
        .replace(/\[\]$/, '')
        .replaceAll('~1', '.')
        .replaceAll('~2', '[')
        .replaceAll('~3', ']')
        .replaceAll('~0', '~')
const part = (s) =>
  s.replaceAll('~', '~0').replaceAll('.', '~1').replaceAll('[', '~2').replaceAll(']', '~3')
const path = (a, b) => (a && a !== '$' ? a + '.' : '') + part(b)
const guess = (v) =>
  typeof v === 'number'
    ? 'number'
    : typeof v === 'boolean'
      ? 'boolean'
      : typeof v === 'string' && /^\d{4}-\d\d-\d\d(T.+)?$/.test(v) && Number.isFinite(Date.parse(v))
        ? 'date'
        : 'string'
export const roleOf = (k, type) =>
  /(id|code|번호|코드)$/i.test(k)
    ? 'id'
    : type === 'date'
      ? 'time'
      : type === 'boolean' || /(status|state)$/i.test(k)
        ? 'state'
        : type === 'number'
          ? 'measure'
          : 'value'
export const sampleText = (obj) => JSON.stringify(obj, null, 2)
export const safe = (name) =>
  !/password|authorization|token|cookie|(?:api[_-]?key)|secret|__proto__|constructor|prototype/i.test(
    name,
  )
export function parse(text) {
  if (typeof text !== 'string' || !text.trim())
    throw Error('예시 응답 JSON 또는 OpenAPI 명세를 입력하세요.')
  if (text.length > 240000) throw Error('예시는 240,000자 이내로 줄여 주세요.')
  let obj
  try {
    obj = JSON.parse(text)
  } catch {
    throw Error('JSON 형식을 확인하세요. 괄호와 쉼표, 큰따옴표를 확인해 주세요.')
  }
  return obj
}
export function analyse(value) {
  const arrays = new Map()
  const leaves = new Map()
  let nodes = 0
  function walk(v, p, owner, depth) {
    if (++nodes > 45000 || depth > 15)
      throw Error('예시의 중첩이나 크기를 줄여 주세요. 최대 15단계까지 분석합니다.')
    if (Array.isArray(v)) {
      const key = p + '[]'
      if (!arrays.has(key))
        arrays.set(key, { key, parent: owner, count: 0, label: p === '$' ? '전체 목록' : keyLabel(p) })
      arrays.get(key).count += v.length
      for (const item of v) walk(item, key, key, depth + 1)
    } else if (v !== null && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (!safe(k)) throw Error('인증·보안 항목을 제거한 합성 데이터로 다시 시도하세요.')
        if (!k || k === '$') throw Error('비어 있거나 $로만 된 키는 예시에서 다른 이름으로 바꿔 주세요.')
        walk(x, path(p, k), owner, depth + 1)
      }
    } else {
      const old = leaves.get(p)
      if (!old || old.example == null) {
        const label = p === owner && owner === '$' ? '응답 값' : p === '$[]' ? '항목 값' : keyLabel(p)
        const type = guess(v)
        leaves.set(p, {
          key: p,
          label,
          type,
          role: roleOf(label, type),
          owner,
          enabled: true,
          example: v,
        })
      } else if (v != null && guess(v) !== old.type) old.mixed = true
    }
  }
  walk(value, '$', '$', 0)
  if (leaves.size > 120 || arrays.size > 30)
    throw Error('예시 필드는 120개, 목록은 30개까지 분석할 수 있습니다.')
  const roots = [...arrays.values()]
  if (!roots.length || [...leaves.values()].some((x) => x.owner === '$'))
    roots.unshift({ key: '$', label: '응답 자체', parent: '', count: 1 })
  const score = (r) => (r.key.match(/\[\]/g) || []).length
  const preferred =
    roots.filter((r) => r.count).sort((a, b) => score(b) - score(a))[0]?.key || roots[0]?.key || '$'
  return { arrays: roots, fields: [...leaves.values()], preferred }
}
export function lineage(model, grain) {
  const owners = ['$']
  let here = grain
  while (here && here !== '$') {
    const arr = model.arrays.find((x) => x.key === here)
    if (!arr) throw Error('현재 응답에서 선택한 목록을 찾을 수 없습니다. 결과 단위를 다시 선택하세요.')
    owners.push(here)
    here = arr.parent
  }
  return owners
}
export function schemaFor(model, grain, previous = []) {
  const owners = lineage(model, grain)
  return model.fields
    .filter((f) => owners.includes(f.owner))
    .map((f) => {
      const old = previous.find((x) => x.key === f.key)
      const { example, mixed, ...clean } = f
      return old
        ? { ...clean, label: old.label, role: old.role, enabled: old.enabled, type: old.type }
        : clean
    })
}
export const shortRoot = (key) => (key === '$' ? '응답 한 건' : key === '$[]' ? '목록의 각 항목' : key)
export const columns = (api) => api.fields.filter((x) => x.enabled)
export function validType(v, type) {
  if (v == null) return true
  if (type === 'date') return typeof v === 'string' && Number.isFinite(Date.parse(v))
  if (type === 'array') return Array.isArray(v)
  if (type === 'number') return Number.isFinite(v)
  return typeof v === type
}
export function project(api, raw = undefined) {
  const payload = raw === undefined ? parse(api.sample) : raw
  const model = analyse(payload)
  const owners = lineage(model, api.grain)
  const fields = columns(api)
  const keys = new Set(model.fields.filter((f) => owners.includes(f.owner)).map((f) => f.key))
  if (!fields.length) throw Error('사용할 결과 항목을 하나 이상 선택하세요.')
  if (fields.some((f) => !keys.has(f.key)))
    throw Error('결과 단위와 항목이 일치하지 않습니다. 응답을 다시 분석하세요.')
  function collect(v, p, values, children) {
    if (Array.isArray(v)) {
      const name = p + '[]'
      if (owners.includes(name)) children.push({ v, name })
    } else if (v !== null && typeof v === 'object') {
      for (const [key, child] of Object.entries(v)) collect(child, path(p, key), values, children)
    } else values[p] = v
  }
  const rows = []
  function visit(v, p, trail, inherited) {
    const values = { ...inherited },
      children = []
    collect(v, p, values, children)
    if (p === api.grain) {
      if (rows.length >= 500)
        throw Error('모의 응답은 500행까지 사용할 수 있습니다. 예시 데이터 범위를 줄이세요.')
      const vals = {}
      for (const f of fields) {
        const actual = Object.hasOwn(values, f.key) ? values[f.key] : null
        if (!validType(actual, f.type))
          throw Error(
            rows.length + 1 + '행의 ' + f.label + ' 값이 ' + types[f.type] + ' 형식과 다릅니다.',
          )
        vals[f.key] = actual ?? null
      }
      rows.push({ key: 'row' + (trail.join('-') || '1'), trail, vals })
    } else
      for (const { v: list, name } of children)
        list.forEach((x, i) => visit(x, name, [...trail, i + 1], values))
  }
  visit(payload, '$', [], {})
  return rows
}
export const emptyApi = (system = 'EMS') => ({
  id: uid(),
  version: 1,
  system,
  name: '',
  path: '',
  method: 'GET',
  sample: '',
  purpose: '',
  grain: '$',
  fields: [],
  inputs: [],
})
export const newParam = (key = '', type = 'string', opts = {}) => ({
  id: uid(),
  key,
  label: key,
  type,
  required: false,
  where: 'query',
  match: '',
  compare: 'eq',
  value: '',
  ...opts,
})
export function checkApi(api) {
  if (!api.name.trim()) throw Error('API 이름을 입력하세요.')
  if (!/^\/(?!\/)[^\s?#]*$/.test(api.path) || api.path.length < 2)
    throw Error('서버 주소를 제외하고 /로 시작하는 경로를 입력하세요.')
  if (/[{}]/.test(api.path.replace(/\{[\w가-힣.-]+\}/g, '')))
    throw Error('경로 입력은 {이름} 형식으로 작성하세요.')
  const names = new Set()
  for (const f of api.inputs) {
    if (!f.key || !safe(f.key) || !/^[\w가-힣.-]+$/.test(f.key))
      throw Error('입력 이름에는 한글, 영문, 숫자와 밑줄, 점, 하이픈을 사용하세요.')
    if (!f.label?.trim()) throw Error(f.key + ' 입력의 표시 이름을 입력하세요.')
    if (f.where === 'path' && !f.required) throw Error('경로 입력은 필수입니다.')
    if (names.has(f.key)) throw Error('중복된 입력 이름이 있습니다. 각 입력에 다른 이름을 지정하세요.')
    if (f.where === 'path' && !api.path.includes('{' + f.key + '}'))
      throw Error(f.key + ' 경로 값은 주소에 {' + f.key + '} 형태로 넣어 주세요.')
    if (f.where === 'path' && f.type === 'array') throw Error('경로에는 단일 값만 지정할 수 있습니다.')
    if (f.type === 'array' && f.value && !Array.isArray(parse(f.value)))
      throw Error(f.key + '의 예시 값은 JSON 목록이어야 합니다.')
    if (
      f.match &&
      !columns(api).find(
        (x) =>
          x.key === f.match &&
          (x.type === f.type ||
            f.type === 'array' ||
            (f.type === 'number' && x.type === 'date' && f.compare === 'recent')),
      )
    )
      throw Error(f.label + ' 입력의 예시 필터에 사용할 결과 항목을 다시 선택하세요.')
    names.add(f.key)
  }
  for (const m of api.path.matchAll(/\{([^}]+)\}/g)) {
    if (!api.inputs.find((i) => i.where === 'path' && i.key === m[1]))
      throw Error('경로 입력 ' + m[1] + '을 추가하세요.')
  }
  const seen = new Set()
  for (const f of columns(api)) {
    if (!f.label.trim()) throw Error('표시 이름을 입력하세요.')
    if (seen.has(f.label.trim()))
      throw Error('같은 이름의 항목이 있습니다. 업무에서 구분할 수 있게 표시 이름을 바꿔 주세요.')
    seen.add(f.label.trim())
  }
  return project(api)
}
export function inferSample(doc, requested) {
  if (!(doc && typeof doc === 'object' && doc.paths && (doc.openapi || doc.swagger))) return { data: doc }
  const operations = Object.entries(doc.paths).flatMap(([url, body]) =>
    Object.entries(body)
      .filter(([m]) => methods.includes(m.toUpperCase()))
      .map(([m, entry]) => ({ url, entry, method: m.toUpperCase(), id: m.toUpperCase() + ' ' + url })),
  )
  const op = operations.find((o) => o.id === requested) || operations[0]
  if (!op) throw Error('지원하는 API 경로를 찾을 수 없습니다.')
  const resolve = (x) => {
    if (x?.$ref) {
      if (!x.$ref.startsWith('#/'))
        throw Error('외부 참조는 사용할 수 없습니다. 예시 응답을 붙여넣으세요.')
      const out = x.$ref
        .slice(2)
        .split('/')
        .reduce((n, k) => (n && Object.hasOwn(n, k) ? n[k] : undefined), doc)
      if (!out) throw Error('참조를 읽을 수 없습니다. JSON 예시를 사용하세요.')
      return out
    }
    return x || {}
  }
  let budget = 1500
  function example(schema, d = 0) {
    if (--budget < 0 || d > 12)
      throw Error('명세에 순환 참조가 있거나 너무 깊습니다. JSON 예시를 사용하세요.')
    const s = resolve(schema)
    if (s.example !== undefined) return s.example
    if (s.default !== undefined) return s.default
    if (s.enum) return s.enum[0]
    if (s.oneOf || s.anyOf || s.allOf)
      throw Error('여러 응답 형태를 포함한 명세입니다. 사용할 JSON 예시를 붙여넣으세요.')
    if (s.items || s.type === 'array') return [example(s.items, d + 1)]
    if (s.properties)
      return Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, example(v, d + 1)]))
    if (s.format === 'date' || s.format === 'date-time') return localDate
    return { boolean: true, number: 0, integer: 0 }[s.type] ?? '예시'
  }
  const data = op.entry,
    response = resolve(
      Object.entries(data.responses || {}).find(([status]) => /^2/.test(status))?.[1] ||
        data.responses?.default,
    )
  const media = response.content?.['application/json'] || response
  const real =
    media.example ?? Object.values(media.examples || {})[0]?.value ?? resolve(media.schema).example
  if (real == null && !media.schema) throw Error('JSON 응답 예시나 스키마를 찾을 수 없습니다.')
  const kind = (t) => (t === 'integer' ? 'number' : inTypes[t] ? t : 'string')
  const params = [...(doc.paths[op.url].parameters || []), ...(data.parameters || [])].map(resolve)
  const inputs = params
    .filter((p) => ['path', 'query'].includes(p.in) && safe(p.name))
    .map((p) =>
      newParam(p.name, kind(p.schema?.type ?? p.type), {
        where: p.in,
        required: p.in === 'path' || !!p.required,
        value: String(p.example ?? p.schema?.example ?? ''),
      }),
    )
  const body = resolve(resolve(data.requestBody).content?.['application/json']?.schema)
  for (const [key, raw] of Object.entries(body.properties || {})) {
    const prop = resolve(raw)
    if (!safe(key)) continue
    if (prop.properties || prop.type === 'object')
      throw Error(
        '중첩 요청 본문은 이 시안의 입력 편집 범위를 벗어납니다. 응답 JSON을 직접 넣어 분석하세요.',
      )
    inputs.push(
      newParam(key, kind(prop.type), { where: 'body', required: !!body.required?.includes(key) }),
    )
  }
  return {
    data: real ?? example(media.schema),
    generated: real == null,
    operations: operations.map((o) => [o.id, o.id]),
    selected: op.id,
    meta: {
      path: op.url,
      name: data.summary || data.operationId || op.url,
      method: op.method,
      purpose: data.description || '',
      inputs,
    },
  }
}
