export const protectedKey =
  /(?:password|passwd|secret|token|authorization|cookie|api[-_]?key|credential|private[-_]?key|비밀번호|인증키|인증값|^key$)/i
export const validKey = (name) =>
  !!name &&
  !/[\s[\]{}&=?#\\\u0000-\u001f]/.test(name) &&
  !['__proto__', 'constructor', 'prototype'].includes(name) &&
  !protectedKey.test(name)
// Only separate values for a request preview. They never become defaults.
export function splitPath(raw) {
  const path = raw.trim().replace(/^GET\s+/i, '')
  if (!/^\/(?!\/)/.test(path) || /[\s\\#]|(?:^|\/)\.\.?(?:\/|$)/.test(path))
    throw Error('서비스 이름 뒤의 경로만 입력하세요. 예를 들면 /equipment입니다.')
  const split = path.indexOf('?')
  const url = split < 0 ? path : path.slice(0, split)
  const params = new URLSearchParams(split < 0 ? '' : path.slice(split + 1))
  const pairs = [...params]
  const names = [...url.matchAll(/\{([^{}]+)\}/g)].map((x) => x[1])
  const all = [...names, ...params.keys()]
  if (all.length > 40) throw Error('요청에 필요한 입력을 40개 이내로 줄여 주세요.')
  if (all.some((name) => !validKey(name)))
    throw Error('키와 비밀번호는 빼고 조회 조건 이름과 시험값만 입력하세요.')
  if (new Set(all).size !== all.length)
    throw Error('같은 이름의 조건이 두 번 있습니다. 요청 경로와 조건을 확인하세요.')
  return {
    url,
    values: Object.fromEntries(pairs),
    inputs: all.map((name) => ({
      name,
      label: name,
      in: names.includes(name) ? 'path' : 'query',
      type: 'string',
      required: true,
    })),
  }
}
export function localService(url, serviceId, catalog, method = 'GET', currentId) {
  // An address can serve several tools. Edits must never borrow another tool's contract.
  const matches = catalog.apis.filter(
    (a) =>
      (!currentId || a.id === currentId) &&
      a.url === url &&
      a.service_id === serviceId &&
      a.method === method &&
      !a.local &&
      a.can_use &&
      a.state === 'active',
  )
  return matches.length === 1 ? matches[0] : undefined
}
export const fieldName = (f) => f.path.split('.').at(-1).replace('[]', '') || f.path
export const safeMeta = (f) => {
  const { sample, count, selected, manual, ...field } = f
  return field
}
