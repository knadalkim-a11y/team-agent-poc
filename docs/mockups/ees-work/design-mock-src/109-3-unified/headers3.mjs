// 109-3 시안용 검사. 실제 인증값은 받거나 반환하지 않는다.
const id = (name) =>
  String(name ?? '')
    .trim()
    .toLowerCase()
    .replaceAll('_', '-')
const reserved =
  /^(?:(?:host|connection|transfer-encoding|expect|te|trailer|upgrade|forwarded|accept-encoding|keep-alive|cookie|set-cookie|origin|referer|via|x-real-ip|content-encoding|true-client-ip|client-ip|cf-connecting-ip|http2-settings|access-control-request-method)$|proxy|sec-|x-(?:forwarded|original|rewrite|http-method|method-override|user-proof|ees-|proxy))/
const tokenHint = '인증값은 직접 입력하지 말고 ‘등록한 토큰’을 선택하세요.'

export function needsToken(name) {
  return /password|passwd|secret|token|authorization|cookie|(?:api|private)[.-]?key|credential|^key$|(?:^|[.-])pat(?:$|[.-])|^x-user-proof$|비밀번호|인증키|인증값/i.test(
    id(name),
  )
}

export function sensitive(value) {
  let text = String(value ?? '')
  for (let round = 0; round < 4; round++) {
    if (
      /\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[a-z0-9_-]+|\b(?:basic|bearer)[\s+]+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+/i.test(
        text,
      )
    )
      return true
    for (const [, key] of text.matchAll(/(?:^|[\s"'{,;:/?=&])([\w.-]+)["']?\s*[:=]/g)) {
      if (needsToken(key)) return true
    }
    try {
      const decoded = decodeURIComponent(text)
      if (decoded === text) break
      text = decoded
    } catch {
      break
    }
  }
  return false
}

export function nameProblem(name) {
  const raw = String(name ?? '')
  const key = id(raw)
  if (!key) return '헤더 이름을 입력하세요.'
  if (/[\r\n\t]/.test(raw) || !/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(raw.trim())) {
    return '헤더 이름은 영문이나 숫자로 시작하고 영문, 숫자, 점, 하이픈, 밑줄로 100자까지 입력하세요.'
  }
  if (key === 'content-type') return 'Content-Type은 바디에서 선택한 형식에 따라 자동으로 설정됩니다.'
  if (key === 'content-length') return 'Content-Length는 바디 크기에 따라 자동으로 설정됩니다.'
  if (reserved.test(key)) return '전송을 제어하는 예약 헤더는 직접 설정할 수 없습니다.'
  return ''
}

export function checkHeader(name, value, kind = 'fixed') {
  const error = nameProblem(name)
  if (error) return error
  const text = String(value ?? '')
  if (kind === 'token') {
    if (id(name) === 'accept') return 'Accept는 일반 헤더로 설정하세요.'
    if (!text.trim() || sensitive(text) || /[\x00-\x1f\x7f]/.test(text)) return tokenHint
    return ''
  }
  if (needsToken(name) || sensitive(text)) return tokenHint
  if (kind !== 'fixed' && kind !== 'user') return '헤더 값의 출처를 선택하세요.'
  if (text.length > 2048 || /[^ -~]/.test(text))
    return '헤더 값은 줄바꿈 없이 영문, 숫자, 공백, 기호로 2,048자까지 입력하세요.'
  if (kind === 'fixed' && !text.trim()) return '고정 헤더 값을 입력하세요.'
  return ''
}
