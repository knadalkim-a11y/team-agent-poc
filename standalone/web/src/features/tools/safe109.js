export const blockText106 = '인증 정보는 주소나 본문에 넣지 말고 토큰 등록에서 입력하세요.'
export function invalid109(message, field = 'address', code) {
  return Object.assign(Error(message), { field, code })
}
export const credentialLike = (value) => {
  let s = String(value || '')
  for (let i = 0; i < 4; i++) {
    if (
      /(?:\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[a-z0-9_-]+|\b(?:basic|bearer)[\s+]+\S+|(?:^|[\s"'{:/?=&])(?:x[-_]user[-_]proof|authorization|cookie|password|passwd|(?:api|private)[-_]?key|access[-_]?token|secret|token|credential)["']?\s*[:=])/i.test(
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
export const validHeaderName109 = (name) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name)
export const headerId109 = (name) => name.toLowerCase().replaceAll('_', '-')
// Match credentials.reserved_header. Accept is allowed only as a non-secret field.
export const reservedHeader109 = (name) =>
  /^(?:(?:host|connection|content-length|content-type|transfer-encoding|expect|te|trailer|upgrade|forwarded|accept-encoding|keep-alive|cookie|set-cookie|accept|origin|referer|via|x-real-ip|content-encoding|true-client-ip|client-ip|cf-connecting-ip|http2-settings|access-control-request-method)$|proxy|sec-|x-(?:forwarded|original|rewrite|http-method|method-override|user-proof|ees-|proxy))/.test(
    headerId109(name),
  )

export const blocked108 = credentialLike
