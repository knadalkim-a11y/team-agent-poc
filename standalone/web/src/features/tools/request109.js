import { blockText106, blocked108, invalid109, safeHeader109 } from './safe109.js'
import { parse101, safe101 } from './http101.js'
import { pretty109, parsePayload109, restore109, bind109, matrix109 } from './payload109.js'
import { detectResponse, selectResponseFields } from './discovery.js'
import { newId } from '../../domain/graph/actions.js'
import { encodeFile, openOriginals, sizeLabel } from '../../shared/files.js'
import { metadataOnly, previewOnly, hasFileInput } from '../../domain/connections/methods.js'

export { blocked108, blockText106 } from './safe109.js'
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
  const bodyFields = current?.inputs.filter((p) => p.in === 'body') || []
  return {
    raw: current?.url || '',
    method: current?.method || method,
    service: current?.service_id || '',
    body: settings ? pretty109(restore109(current, {}, true)) : '',
    bodyKeys: bodyFields.map((f) => f.wire_name),
    fieldLabels: Object.fromEntries(bodyFields.map((f) => [f.wire_name, f.label])),
    inputTypes: Object.fromEntries(bodyFields.map((f) => [f.wire_name, f.type])),
    variables: current?.inputs.filter((p) => p.in === 'query').map((p) => p.wire_name) || [],
    fills: {},
    headers: settings?.extra || [],
    timeout: settings?.timeout || 75,
    read: !!current?.read_only_post,
    fileKey: current?.inputs.find((p) => p.in === 'file')?.wire_name || 'file',
    jsonKey: settings?.json_part || 'payload',
  }
}

export const matchRoute = (routes, info) =>
  info && routes.find((r) => r.origin === info.origin && r.path === info.path && r.method === info.method)
function partName(value) {
  const name = value.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/.test(name) || !safe101(name) || /^x-user-proof$/i.test(name))
    throw invalid109('전송 이름은 영문이나 _로 시작하고 영문, 숫자, _, -로 80자까지 입력하세요.', 'parts')
  return name
}
export function prepare109(draft, current, route, legacy, file) {
  const info = read108(draft)
  if (!route && !legacy)
    throw invalid109('먼저 이 주소와 요청 방식의 호출을 허용하거나 허용된 서비스를 선택하세요.', 'auth')
  if (route && !route.ready) throw invalid109('이 요청에 사용할 토큰을 등록하세요.', 'auth')
  const { method, origin, path, entries } = info
  const inputs = [],
    values = {},
    fixed = new URLSearchParams(),
    query = new URLSearchParams()
  if (hasFileInput(current) && !file) throw invalid109('시험에 사용할 파일을 다시 첨부하세요.', 'file')
  if (file) {
    if (method !== 'POST' || !/^\/[A-Za-z0-9_.~/-]*$/.test(path) || path.includes('//'))
      throw invalid109('파일은 고정 경로의 POST 주소로만 보낼 수 있어요.')
    if (route && (!route.read || !matchRoute([route], info)))
      throw invalid109('파일은 이 주소의 조회 전용 POST 연결로만 보낼 수 있어요.', 'auth')
    inputs.push({
      in: 'file',
      type: 'array',
      name: 'attachment109',
      wire_name: partName(draft.fileKey),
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
  const timeout = Number(draft.timeout)
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 90)
    throw invalid109('응답 대기 시간을 1~90초로 설정하세요.', 'timeout')
  const settings = { timeout }
  const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
    ? parsePayload109(draft.body)
    : undefined
  if (body !== undefined) settings.body = bind109(body, draft.bodyKeys, draft.fieldLabels, inputs, values)
  const auth = route?.kind && route.kind !== 'none'
  const hdr = auth ? route.header : ''
  const headers = { Accept: 'application/json' }
  const seen = new Set()
  for (const pair of draft.headers) {
    const key = pair.key.trim(),
      value = pair.value.trim()
    if (!key && !value) continue
    if (
      !safeHeader109(key) ||
      !safe101(key) ||
      !value ||
      !/^[ -~]+$/.test(value) ||
      blocked108(value) ||
      seen.has(key.toLowerCase()) ||
      key.toLowerCase() === hdr.toLowerCase()
    )
      throw invalid109(
        '일반 헤더의 이름과 값을 확인하세요. 인증값은 토큰 등록에서 관리합니다.',
        'headers',
      )
    seen.add(key.toLowerCase())
    const field = key.toLowerCase() === 'accept' ? 'Accept' : key
    headers[field] = value
    ;(settings.extra ??= []).push({ key: field, value })
  }
  if (file) {
    headers['Content-Type'] = 'multipart/form-data'
    if (body !== undefined) {
      settings.json_part = partName(draft.jsonKey)
      if (settings.json_part.toLowerCase() === inputs[0].wire_name.toLowerCase())
        throw invalid109('파일과 JSON의 전송 이름을 다르게 지정하세요.', 'parts')
    }
  } else if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    headers[hdr] = ({ bearer: 'Bearer ', basic: 'Basic ' }[route.scheme] || '') + '••••••••'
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
      ? [[{ header: hdr, scheme: ['bearer', 'basic'].includes(route.scheme) ? route.scheme : 'apiKey' }]]
      : [],
  }
  return {
    op,
    values,
    headers,
    body,
    ...(file ? { file: { name: file.name, size: file.size } } : {}),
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
    ...(r.file
      ? [
          '',
          r.op.inputs.find((p) => p.in === 'file').wire_name +
            ' · ' +
            r.file.name +
            ' · ' +
            sizeLabel(r.file.size),
          ...(r.op.request_settings.json_part
            ? [r.op.request_settings.json_part + ' · application/json', pretty109(r.body)]
            : []),
        ]
      : r.body === undefined
        ? []
        : ['', pretty109(r.body)]),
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
      { ...r.op, fields: hinted, result_path: matrix ? '$[]' : current?.result_path },
      catalog,
    )
  } catch {
    return {
      ...r,
      unmapped: true,
      emptyMessage: '결과를 표로 바꾸지 못했어요. 원본 JSON에서 구조를 확인하고 상세 등록을 사용하세요.',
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
    await openOriginals([file], ['*'], 1, { forward: true })
    let content
    try {
      content = await encodeFile(file)
    } catch {
      throw invalid109('파일을 읽지 못했어요. 접근 권한을 확인하고 다시 첨부하세요.', 'file')
    }
    const { result } = await bridge.call('file-probe', {
      api: plan.op,
      arguments: plan.values,
      request_id: newId('req'),
      name: file.name,
      content,
      confirm_file: true,
    })
    return receive109(plan, result, current, catalog)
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
