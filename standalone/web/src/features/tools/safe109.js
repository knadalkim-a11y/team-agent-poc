export const blockText106 = '인증 정보는 주소나 본문에 넣지 말고 토큰 등록에서 입력하세요.'
export function invalid109(message, field = 'address', code) {
  return Object.assign(Error(message), { field, code })
}
export const credentialLike = (value) => {
  let s = String(value || '')
  for (let i = 0; i < 4; i++) {
    if (
      /(?:\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[a-z0-9_-]+|\b(?:basic|bearer)[\s+]+\S+|(?:^|[\s"'{:/?=&])(?:x[-_]user[-_]proof|authorization|cookie|password|api[-_]?key|access[-_]?token|secret|token|credential)["']?\s*[:=])/i.test(
        s,
      )
    )
      return true
    try {
      const decoded = decodeURIComponent(s)
      if (decoded === s) break
      s = decoded
    } catch {
      break
    }
  }
  return false
}
export const safeHeader109 = (s) =>
  /^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(s) &&
  !/^(?:host|cookie|connection|accept-encoding|content-length|content-type|transfer-encoding|upgrade|forwarded|x-user-proof|authorization|proxy-.*|x-forwarded-.*|x-http-method.*)$/i.test(
    s,
  )

export const blocked108 = credentialLike
