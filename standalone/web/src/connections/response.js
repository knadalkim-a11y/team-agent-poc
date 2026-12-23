// A result row has a single ancestry. Child collections inherit scalar fields
// from ancestor list rows, without expanding siblings into a Cartesian product.
const sensitive = /(?:password|passwd|secret|token|authorization|cookie|api[-_]?key|private[-_]?key)/i
const validName = (s) =>
  s && !/[\s.[\]/\\\u0000-\u001f]/.test(s) && !['__proto__', 'constructor', 'prototype'].includes(s)
const typeOf = (value) =>
  typeof value === 'number' && Number.isSafeInteger(value) ? 'integer' : typeof value
export function responseOptions(text, nullable = new Map()) {
  if (!text.trim()) return []
  if (new TextEncoder().encode(text).length > 96000) throw Error('96 KB 이내의 예시를 사용하세요.')
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw Error('예시 응답의 JSON 형식을 확인하세요.')
  }
  const groups = new Map()
  let visits = 0
  const group = (path, parent) => {
    if (path.length > 240 || (path.match(/\[\]/g) || []).length > 6)
      throw Error('목록 경로가 너무 깁니다. 한 번에 펼칠 목록은 6단계까지입니다.')
    if (!groups.has(path)) groups.set(path, { path, parent, count: 0, columns: new Map() })
    return groups.get(path)
  }
  const root = group('', null)
  root.count = 1
  function walk(v, path, owner, depth) {
    visits++
    if (depth > 14 || visits > 6000) throw Error('구조가 너무 큽니다. 대표적인 응답 몇 건만 남겨 주세요.')
    if (Array.isArray(v)) {
      if (path.endsWith('[]')) throw Error('연속된 배열은 이름이 있는 항목으로 나눠 주세요.')
      const key = (path || '$') + '[]',
        next = group(key, owner)
      next.count += v.length
      if (next.count > 500) throw Error('예시의 목록은 500건 이하로 줄여 주세요.')
      for (const row of v) walk(row, key, next, depth + 1)
    } else if (v !== null && typeof v === 'object') {
      for (const [part, child] of Object.entries(v)) {
        if (sensitive.test(part)) throw Error('인증 정보가 될 수 있는 항목을 삭제한 예시를 사용하세요.')
        if (!validName(part))
          throw Error('예시의 속성 이름에 공백이나 경로 구분자가 있습니다. 항목을 직접 등록해 주세요.')
        walk(child, path ? path + '.' + part : part, owner, depth + 1)
      }
    } else if (v !== null || nullable.has(path || '$')) {
      const key = path || '$',
        type = v === null ? nullable.get(key) : typeOf(v)
      if (key.length > 240) throw Error('항목 경로가 너무 깁니다.')
      const existing = owner.columns.get(key)
      if (!existing)
        owner.columns.set(key, {
          path: key,
          label: key === owner.path || !path ? '값' : key.split('.').at(-1),
          type,
          sample: v === null ? '' : String(v).slice(0, 75),
          ...(nullable.has(key) ? { nullable: true } : {}),
          count: 1,
          ...(!path ? { root_value: true } : {}),
        })
      else {
        existing.count++
        if (type !== existing.type)
          existing.type =
            ['integer', 'number'].includes(type) && ['integer', 'number'].includes(existing.type)
              ? 'number'
              : null
      }
    }
  }
  walk(value, '', root, 0)
  const result = []
  for (const g of groups.values()) {
    if (!g.count || !g.columns.size) continue
    let columns = [],
      missing = 0
    for (let o = g; o && (o.path || o === g); o = o.parent) {
      const local = [...o.columns.values()].filter((c) => c.count === o.count && c.type)
      missing += o.columns.size - local.length
      columns = [...local, ...columns]
    }
    if (columns.length) result.push({ path: g.path, count: g.count, columns, missing })
  }
  if (!result.length)
    throw Error('공통으로 확인할 수 있는 값이 없습니다. 예시를 추가하거나 직접 항목을 입력하세요.')
  return result.sort((a, b) => Number(!a.path) - Number(!b.path))
}
export function mappedColumns(columns, prior) {
  return columns.map(({ count, sample, ...col }) => {
    const old = prior.find((p) => p.path === col.path)
    if (old)
      return {
        ...col,
        label: old.label || col.label,
        ...(col.type === 'integer' && old.type === 'number' ? { type: 'number' } : {}),
      }
    return col
  })
}
