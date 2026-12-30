import {
  initialBody109,
  setBody109,
  withFile109,
  bindBody109,
  partName,
  bodyLines109,
} from './requestBody109.js'
import { blockText106, blocked108, invalid109, headerId109 } from './safe109.js'
import { applyHeaders109, restoredHeaders109 } from './headers109.js'
import { parse101, safe101 } from './http101.js'
import { matrix109 } from './payload109.js'
import { detectResponse, selectResponseFields } from './discovery.js'
import { newId } from '../../domain/graph/actions.js'
import { encodeFile, openOriginals } from '../../shared/files.js'
import { metadataOnly, previewOnly, hasFileInput } from '../../domain/connections/methods.js'

export { blocked108, blockText106 } from './safe109.js'
export const MAX_TIMEOUT109 = 600
const labels = {
  eqId: '설비 ID',
  id: 'ID',
  line: '라인',
  lineCode: '라인 코드',
  status: '상태',
  limit: '개수',
  partCode: '자재 코드',
  warehouse: '창고',
}
const parameterName = (name) => (Object.hasOwn(labels, name) ? labels[name] : name)
export const splitPrefix108 = (s) => {
  const match = s.trim().match(/^(GET|POST|HEAD|OPTIONS|PUT|PATCH|DELETE)\s+(.+)$/i)
  return match ? { method: match[1].toUpperCase(), raw: match[2].trim() } : { raw: s }
}
function invalid108(message, field = 'address') {
  return Object.assign(new Error(message), { field })
}
export function read108(draft) {
  const { method, raw } = draft
  if (!raw.trim()) throw invalid108('호출할 API 주소를 입력하세요.')
  if (blocked108(raw)) throw invalid108(blockText106)
  let address
  try {
    address = parse101(raw, method)
  } catch (error) {
    throw invalid108(error.message)
  }
  const url = new URL(raw.trim())
  const origin = url.origin
  const names = [...address.url.matchAll(/\{([^{}]+)\}/g)].map((x) => x[1])
  const params = [
    ...names.map((k) => [k, '', 'path']),
    ...[...url.searchParams].map(([k, v]) => [k, v, 'query']),
  ]
  const entries = params.map(([key, v, type]) => {
    const a = type === 'path' || !v.trim() || /^(?:\{[^{}]+\}|:[\w-]+)$/.test(v)
    const variable = type === 'path' || draft.variables.includes(key) || /^\{[^}]+\}$/.test(v)
    const value = Object.hasOwn(draft.fills, key) ? draft.fills[key] : a ? '' : v
    return { key, type, value: String(value), variable, label: parameterName(key), blank: a }
  })

  return { entries, origin, path: address.url, method }
}
export function fieldURL108(raw, key, value, remove = false, insert = false) {
  const url = new URL(raw)
  if (!safe101(key) || blocked108(value))
    throw invalid108('인증 정보 없이 일반 조회 조건의 이름과 값을 입력하세요.', 'query')
  if (insert && (url.searchParams.has(key) || url.pathname.includes('%7B' + key + '%7D')))
    throw invalid108('이미 주소에 있는 조건입니다.', 'query')
  if (remove) url.searchParams.delete(key)
  else url.searchParams.set(key, value)
  return url.href.replace(/%7B/gi, '{').replace(/%7D/gi, '}')
}

export function initial109(current, method = 'GET') {
  const settings = current?.request_settings
  return {
    raw: current?.url || '',
    method: current?.method || method,
    service: current?.service_id || '',
    serviceHint: null,
    personalHints: [],
    personalBearer: [],
    variables: current?.inputs.filter((p) => p.in === 'query').map((p) => p.wire_name) || [],
    fills: {},
    headers: restoredHeaders109(current),
    timeout: settings?.timeout || 75,
    read: !!current?.read_only_post,
    ...initialBody109(current),
  }
}

export const matchRoute = (routes, info) =>
  info && routes.find((r) => r.origin === info.origin && r.path === info.path && r.method === info.method)
export function prepare109(draft, current, route, legacy, file) {
  const info = read108(draft)
  if (!route && !legacy)
    throw invalid109('먼저 이 주소와 요청 방식의 호출을 허용하거나 허용된 서비스를 선택하세요.', 'auth')
  if (route?.personal_ready === false)
    throw invalid109('내 계정에서 개인 인증 헤더 값을 먼저 등록하세요.', 'auth')
  if (route && !route.ready) throw invalid109('이 요청에 사용할 토큰을 등록하세요.', 'auth')
  const hint = draft.serviceHint
  if (
    hint &&
    (route?.kind !== 'service' ||
      headerId109(route.header || '') !== headerId109(hint.header) ||
      route.scheme !== hint.scheme)
  )
    throw invalid109(
      '명세의 서비스 인증 방식과 연결이 다릅니다. 인증에서 ' + hint.header + ' 설정을 확인하세요.',
      'auth',
    )
  for (const required of draft.personalHints || []) {
    const names =
      route?.kind === 'service'
        ? route.personal_headers
        : route?.kind === 'personal'
          ? [route.header, ...(route.extra_headers || [])]
          : []
    const name = names?.find((n) => headerId109(n) === headerId109(required))
    const bearer =
      name && (name === route?.header ? route?.scheme : route?.personal_profiles?.[name]) === 'bearer'
    if (!name || bearer !== !!draft.personalBearer?.includes(required))
      throw invalid109('개인 토큰 추가에서 ' + required + ' 인증 헤더를 확인하세요.', 'auth')
  }
  const { method, origin, path, entries } = info
  const inputs = [],
    values = {},
    fixed = new URLSearchParams(),
    query = new URLSearchParams()
  const files = file ? (Array.isArray(file) ? file : [file]) : []
  const kind =
    file && ['json', 'none'].includes(draft.bodyType)
      ? 'multipart'
      : draft.bodyType === 'none' && draft.body?.trim()
        ? 'json'
        : draft.bodyType
  if (files.some((f) => !f)) throw invalid109('시험 파일을 모두 첨부하세요.', 'file')
  if ((hasFileInput(current) || withFile109(kind)) && !files.length)
    throw invalid109('시험에 사용할 파일을 다시 첨부하세요.', 'file')
  if (file && !withFile109(kind)) throw invalid109('파일 전송 방식을 확인하세요.', 'file')
  if (file) {
    if (method !== 'POST' || !/^\/[A-Za-z0-9_.~/-]*$/.test(path) || path.includes('//'))
      throw invalid109('파일은 고정 경로의 POST 주소로만 보낼 수 있어요.')
    if (route && (!route.read || !matchRoute([route], info)))
      throw invalid109('파일은 이 주소의 조회 전용 POST 연결로만 보낼 수 있어요.', 'auth')
    inputs.push({
      in: 'file',
      type: 'array',
      name: 'attachment109',
      wire_name: kind === 'binary' ? 'file' : partName(draft.fileKey),
      label: '첨부 파일',
      required: true,
    })
  }
  let actual = path
  for (const f of entries) {
    if (blocked108(f.value)) throw invalid109(blockText106, 'field-' + f.key)
    if (!f.value.trim() && f.variable) throw invalid109(f.label + ' 값을 입력하세요.', 'field-' + f.key)
    if (f.variable) {
      if (file && f.key === 'attachment109')
        throw invalid109(
          'attachment109는 파일에 사용하는 이름입니다. 조회 조건 이름을 바꿔 주세요.',
          'query',
        )
      inputs.push({
        name: f.key,
        wire_name: f.key,
        label: f.label,
        in: f.type,
        type: 'string',
        required: true,
      })
      values[f.key] = f.value
    }
    if (f.type === 'query') {
      fixed.append(f.key, f.variable ? '{' + f.key + '}' : f.value)
      query.append(f.key, f.value)
    } else actual = actual.replace('{' + f.key + '}', encodeURIComponent(f.value))
  }
  const timeout = typeof draft.timeout === 'string' ? Number(draft.timeout) : draft.timeout
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > MAX_TIMEOUT109)
    throw invalid109(`응답 대기 시간을 1~${MAX_TIMEOUT109}초로 설정하세요.`, 'timeout')
  const settings = { timeout }
  const hasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
  const body = hasBody ? bindBody109(kind, draft, settings, inputs, values) : undefined
  const auth = route?.kind && route.kind !== 'none'
  const hdr = auth ? route.header : ''
  const headers = { Accept: 'application/json' }
  applyHeaders109(draft.headers, route, headers, settings, inputs, values)
  if (hasBody) setBody109(kind, draft, settings, headers, files.length, inputs, values)
  const fileInfo = files.map(({ name, size }) => ({ name, size }))
  if (auth) {
    headers[hdr] = ({ bearer: 'Bearer ', basic: 'Basic ' }[route.scheme] || '') + '••••••••'
    for (const key of route.extra_headers || [])
      headers[key] = (route.personal_profiles?.[key] === 'bearer' ? 'Bearer ' : '') + '••••••••'
    if (route.proof) headers['X-User-Proof'] = '••••••••'
  }
  const op = {
    name: current?.name || route?.name || path.split('/').filter(Boolean).at(-1) || 'HTTP 도구',
    purpose: current?.purpose || 'HTTP 요청',
    method,
    http101: true,
    url:
      origin +
      path +
      (fixed.size ? '?' + fixed.toString().replaceAll('%7B', '{').replaceAll('%7D', '}') : ''),
    service_id: route?.id || legacy.id,
    inputs,
    fields: [],
    result_path: '',
    request_settings: settings,
    state: current?.state || 'active',
    group_ids: current?.group_ids || [],
    read_only_post: !file && method === 'POST' && (route ? route.read : draft.read),
    auth_requirements: auth
      ? [
          [
            { header: hdr, scheme: ['bearer', 'basic'].includes(route.scheme) ? route.scheme : 'apiKey' },
            ...(route.extra_headers || []).map((header) => ({
              header,
              scheme:
                header.toLowerCase() === 'authorization' && route.personal_profiles?.[header] === 'bearer'
                  ? 'bearer'
                  : 'apiKey',
            })),
          ],
        ]
      : [],
  }
  return {
    op,
    values,
    headers,
    body,
    ...(file ? { file: fileInfo[0], files: fileInfo } : {}),
    protected: !!auth || !!legacy?.credential_scope,
    timeout,
    full: origin + actual + (query.size ? '?' + query : ''),
    legacyAuth: !!legacy?.credential_scope,
  }
}

export function wire109(r) {
  return [
    r.op.method + ' ' + r.full,
    ...Object.entries(r.headers).map(([k, v]) => k + ': ' + v),
    ...(r.legacyAuth ? ['서비스 인증 · 서버에서 적용'] : []),
    ...bodyLines109(r),
  ].join('\n')
}

export function project109(result, path) {
  const { fields, rows } = selectResponseFields(result.observed, path, result.previous || [])
  return { ...result, fields, rows, op: { ...result.op, fields, result_path: path } }
}

export function receive109(planned, response, current, catalog) {
  const { op } = planned,
    raw = response.observed
  const r = {
    ...planned,
    raw,
    status: response.http_status,
    preview: response.preview,
    groups: [],
    fields: [],
    rows: [],
  }
  // Without sample rows a prior result mapping cannot safely be replaced by an empty contract.
  function empty(message) {
    const keep = current?.fields?.length && !r.preview
    return { ...r, emptyMessage: message, unmapped: !!keep }
  }
  if (response.preview) return r
  if (response.status !== 'succeeded')
    throw invalid109('완전한 응답을 확인할 수 없습니다. 조회 조건을 확인하세요.', 'response')
  if (raw === undefined || raw === null) return empty('요청이 성공했어요. 응답 본문이 없습니다.')
  const matrix = matrix109(raw)
  const data = matrix?.data ?? raw
  if (matrix)
    r.op = { ...op, result_path: '$[]', request_settings: { ...op.request_settings, matrix: true } }
  if (Array.isArray(data) && !data.length)
    return empty('조건에 맞는 결과가 없습니다. 다른 값으로 시험하세요.')
  const previous = current?.fields || []
  // A null in the first row must not hide a whole column. Infer from another row or a prior contract.
  const hinted = matrix
    ? matrix.names.map((key) => {
        const path = '$[].' + key
        const values = data.map((row) => row[key])
        const sample = values.find((v) => v != null)
        const type =
          sample == null
            ? previous.find((f) => f.path === path)?.type || 'string'
            : Number.isSafeInteger(sample)
              ? 'integer'
              : typeof sample
        return { path, type, nullable: values.includes(null) }
      })
    : previous
  let observed
  try {
    observed = detectResponse(
      data,
      { ...r.op, id: current?.id, fields: hinted, result_path: matrix ? '$[]' : current?.result_path },
      catalog,
    )
  } catch {
    return {
      ...r,
      unmapped: true,
      emptyMessage: '표로 표시할 결과를 찾지 못했습니다. 원본 JSON에서 응답 구조를 확인하세요.',
    }
  }
  const lists = observed.groups.filter((g) => g.path.includes('[]'))
  const path = matrix ? '$[]' : lists.length === 1 && !current ? lists[0].path : observed.path
  if (!observed.groups.length) return empty('공통 결과 항목이 없습니다. 다른 조건으로 시험하세요.')
  return project109({ ...r, observed, previous, groups: observed.groups }, path)
}
export async function execute109(draft, current, route, legacy, bridge, catalog, file) {
  const plan = prepare109(draft, current, route, legacy, file)
  if (file) {
    // Use a one-use request. The command client's retry fingerprint must never hold file bytes.
    const selected = Array.isArray(file) ? file : [file]
    await openOriginals(selected, ['*'], 3, { forward: true })
    const files = []
    try {
      for (const f of selected) files.push({ name: f.name, content: await encodeFile(f) })
    } catch {
      throw invalid109('파일을 읽지 못했어요. 접근 권한을 확인하고 다시 첨부하세요.', 'file')
    }
    const { result, inspection } = await bridge.call('file-probe', {
      inspect: true,
      api: plan.op,
      arguments: plan.values,
      request_id: newId('req'),
      ...(files.length === 1 ? files[0] : { files }),
      confirm_file: true,
    })
    return { ...receive109(plan, result, current, catalog), inspection }
  }
  const { result, inspection } = await bridge.submit({
    action: 'api_probe',
    inspect: true,
    api: plan.op,
    arguments: plan.values,
    discover: !previewOnly(plan.op) && !metadataOnly(plan.op),
    expected_revision: 0,
  })
  return { ...receive109(plan, result, current, catalog), inspection }
}
