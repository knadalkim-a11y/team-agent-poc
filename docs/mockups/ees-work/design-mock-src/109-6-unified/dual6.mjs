import {
  draft as baseDraft,
  fromSpec as readDraft,
  compile as prepare,
  inputList as entries,
  authHeader,
  isMime,
  renameHeader as rename,
} from '../109-5-unified/compose5.mjs'
import { checkHeader, nameProblem } from '../109-3-unified/headers3.mjs'

export * from '../109-5-unified/compose5.mjs'

export const schemes = {
  bearer: 'Bearer Token',
  api: 'API Key · 헤더',
  raw: 'Authorization · 접두사 없음',
}
export const personalTypes = { portal: '포털 토큰', api: '개인 API 키', bearer: 'Bearer 토큰' }
const key = (name) => name.trim().toLowerCase().replaceAll('_', '-')
const authorization = (name) => key(name) === 'authorization'
export function serviceHeader(scheme = 'bearer', name = '') {
  return {
    ...authHeader(),
    name: scheme === 'api' ? name.trim() : 'Authorization',
    scheme,
    bearer: scheme === 'bearer',
  }
}
export function draft(sample) {
  const d = baseDraft(sample)
  return { ...d, service: sample ? { ...serviceHeader(), value: 'bearer' } : null }
}
export function fromSpec(input) {
  const d = readDraft(input)
  const auth = d.headers.find(
    (h) =>
      h.source === 'token' &&
      (input.serviceName == null ? authorization(h.name) : key(h.name) === key(input.serviceName)),
  )
  return {
    ...d,
    service: auth
      ? {
          ...auth,
          scheme: auth.bearer ? 'bearer' : authorization(auth.name) ? 'raw' : 'api',
          value: '',
          declared: true,
        }
      : null,
    headers: d.headers
      .filter((h) => h !== auth)
      .map((h) =>
        h.source === 'token' ? { ...h, declared: true, profile: h.bearer ? 'bearer' : undefined } : h,
      ),
  }
}
export function renameHeader(d, h, name) {
  const next = rename(d, h, name)
  if (key(h.name) === key(name)) return next
  return { ...next, profile: undefined }
}
export function checkName(d, name, id) {
  const checked = nameProblem(name)
  if (checked) return checked
  if (d.service && d.service.id !== id && key(d.service.name) === key(name))
    return '인증 영역에서 이미 보내는 헤더입니다. 다른 이름을 입력하세요.'
  if (d.headers.some((h) => h.id !== id && key(h.name) === key(name)))
    return '같은 이름의 헤더가 있습니다.'
  return checkHeader(name, 'api', 'token')
}
const clearPrivate = (rows) => rows.map((h) => (h.source === 'token' ? { ...h, value: '' } : h))
// In this mock every token value is an enum. Never put the contents of a password field in a draft.
export function linkService(d, scheme, name) {
  const service = serviceHeader(scheme, name)
  if (d.service?.declared && (d.service.scheme !== scheme || key(d.service.name) !== key(service.name)))
    throw Error('명세의 인증 방식과 헤더 이름을 유지하세요.')
  const error = checkName(d, service.name, d.service?.id)
  if (error) throw Error(error)
  if (!Object.hasOwn(schemes, scheme)) throw Error('인증 방식을 확인하세요.')
  return {
    service: { ...d.service, ...service, value: scheme === 'bearer' ? 'bearer' : 'api' },
    headers: d.service?.value ? clearPrivate(d.headers) : d.headers,
  }
}
export function unlinkService(d) {
  const service = d.service?.declared && !d.service.optional ? { ...d.service, value: '' } : null
  return { service, headers: clearPrivate(d.headers) }
}
export function linkPersonal(d, id, name, profile) {
  const error = checkName(d, name, id)
  if (error) throw Error(error)
  const before = d.headers.find((h) => h.id === id)
  if (!before && d.headers.filter((h) => h.source === 'token').length >= 8)
    throw Error('추가 인증 헤더는 8개까지 연결할 수 있습니다.')
  if (!Object.hasOwn(personalTypes, profile)) throw Error('토큰 종류를 확인하세요.')
  if (before?.declared && key(before.name) !== key(name))
    throw Error('명세의 인증 헤더 이름을 유지하세요.')
  if (before?.bearer && profile !== 'bearer') throw Error('명세의 Bearer 토큰이 필요합니다.')
  const header = {
    ...(before || authHeader()),
    name: name.trim(),
    source: 'token',
    auth: true,
    profile,
    value: profile,
  }
  return { headers: before ? d.headers.map((h) => (h === before ? header : h)) : [...d.headers, header] }
}
export function changeTarget(d, patch) {
  if (
    !d.url.trim() ||
    ((patch.url ?? d.url).trim() === d.url.trim() && (patch.method ?? d.method) === d.method)
  )
    return patch
  return {
    ...patch,
    service: d.service ? { ...d.service, value: '' } : null,
    headers: clearPrivate(d.headers),
  }
}

export function inputList(d) {
  return entries(d).filter((f) => f.source !== 'token')
}
export function compile(d, inputs) {
  const service = d.service
  const rows = service ? [service, ...d.headers] : d.headers
  const request = prepare({ ...d, headers: rows }, inputs)
  const pending = []
  const tokens = rows.filter((h) => h.source === 'token' && !isMime(h.name))
  const seen = new Set()
  for (const h of tokens) {
    const name = h.name.trim(),
      base = h === service
    const duplicate = seen.has(key(name))
    if (name) seen.add(key(name))
    if (!base && duplicate && service && key(service.name) === key(name))
      request.errors[h.id] = '인증 영역에서 이미 보내는 헤더입니다. 다른 이름을 입력하세요.'
    else if (name && !h.value && !h.optional && !nameProblem(name)) {
      request.errors[h.id] = base
        ? '서비스 토큰을 등록하세요.'
        : '이 헤더에 사용할 개인 토큰을 등록하세요.'
      pending.push({ label: name, action: base ? '서비스 토큰 등록' : '개인 토큰 등록' })
    }
    const header = request.headers.find((r) => r.hidden && key(r.name) === key(name))
    if (header && h.value && !request.errors[h.id]) header.owner = base ? 'service' : 'personal'
  }
  if (tokens.filter((h) => h !== service).length > 8)
    request.errors[tokens.at(-1).id] = '추가 인증 헤더는 8개까지 연결할 수 있습니다.'
  request.pending = [...pending, ...(request.pending ?? []).filter((r) => r.action !== '토큰 선택')]
  return request
}
