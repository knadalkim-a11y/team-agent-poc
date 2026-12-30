import { blocked108, invalid109, validHeaderName109, reservedHeader109, headerId109 } from './safe109.js'
import { protectedKey } from './parameters.js'

export function restoredHeaders109(op) {
  return [
    ...(op?.request_settings?.extra || []),
    ...(op?.inputs || [])
      .filter((f) => f.in === 'header')
      .map((f) => ({
        key: f.wire_name,
        value: '',
        variable: true,
        input: f.name,
        definition: f,
      })),
  ]
}

export function authNames109(route) {
  if (!route?.ready || route.kind === 'none') return []
  return [route.header, ...(route.extra_headers || []), ...(route.proof ? ['X-User-Proof'] : [])].filter(
    Boolean,
  )
}

function privateName109(name) {
  return protectedKey.test(name) || /(^|[-_])pat($|[-_])/i.test(name)
}

export function needsSecure109(row, route) {
  const name = row.key.trim()
  return (
    !!row.secure ||
    privateName109(name) ||
    blocked108(row.value) ||
    authNames109(route).some((field) => headerId109(field) === headerId109(name))
  )
}

export function headerIssue109(rows, i, route) {
  const { key: raw, value, variable, secure } = rows[i]
  const key = raw.trim()
  if (!key && !value && !secure && !variable) return null
  const id = headerId109(key)
  if (!validHeaderName109(key))
    return {
      message: '헤더 이름은 영문 또는 숫자로 시작하고 영문, 숫자, 점, -, _로 100자까지 입력하세요.',
    }
  if (id === 'content-type' || id === 'content-length')
    return { message: '본문 형식과 크기에 따라 자동으로 설정됩니다. 이 행을 삭제하세요.' }
  if (id === 'x-user-proof')
    return { message: '서비스 Bearer의 사용자 증명은 내 계정 → 내 API 인증에서 등록하세요.' }
  if (reservedHeader109(key) && id !== 'accept')
    return { message: '전송을 제어하는 예약 헤더입니다. 이 행을 삭제하세요.' }
  if (authNames109(route).some((name) => headerId109(name) === id))
    return { message: '연결에서 이미 보내는 인증 헤더입니다. 이 행을 삭제하세요.' }
  if (rows.slice(0, i).some((h) => headerId109(h.key.trim()) === id))
    return { message: '위에 같은 이름의 헤더가 있습니다. 중복된 행을 삭제하세요.' }
  if (id === 'accept' && secure) return { message: 'Accept는 일반 헤더로 지정하세요.' }
  if (secure || privateName109(key) || blocked108(value))
    return { message: '인증값은 도구에 저장하지 않습니다. 보안 등록에서 값을 입력하세요.', auth: true }
  if (!value.trim() && variable && rows[i].definition?.required === false) return null
  if (!value.trim())
    return { message: variable ? '시험에 쓸 값을 입력하세요.' : '헤더 값을 입력하세요.', value: true }
  if (value.trim().length > 2048 || !/^[ -~]+$/.test(value))
    return { message: '값은 줄바꿈 없이 영문, 숫자, 공백, 기호로 2,048자까지 입력하세요.', value: true }
  return null
}

export function applyHeaders109(rows, route, headers, settings, inputs, values) {
  for (const [i, row] of rows.entries()) {
    if (row.optional && !row.value.trim() && !needsSecure109(row, route)) continue
    const problem = headerIssue109(rows, i, route)
    if (problem) throw invalid109('요청 헤더 ' + (i + 1) + '행 · ' + problem.message, 'headers')
    if (!row.key.trim()) continue
    const field = row.key.trim().toLowerCase() === 'accept' ? 'Accept' : row.key.trim()
    const value = row.value.trim()
    if (value) headers[field] = value
    if (!row.variable) {
      if (settings.extra?.length >= 20)
        throw invalid109('고정 헤더는 20개까지 등록할 수 있습니다.', 'headers')
      ;(settings.extra ??= []).push({ key: field, value })
      continue
    }
    const name = row.input || 'header_' + field
    if (inputs.some((f) => f.name === name))
      throw invalid109('요청 헤더 ' + (i + 1) + '행의 입력 이름이 다른 입력과 겹칩니다.', 'headers')
    inputs.push(
      row.definition || {
        name,
        wire_name: field,
        in: 'header',
        label: field,
        type: 'string',
        required: true,
      },
    )
    if (value) values[name] = value
  }
}
