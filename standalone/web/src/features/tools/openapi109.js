// Offline OpenAPI request reader. Never follow external references or server URLs.
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const list = (v) => (Array.isArray(v) ? v : [])
const own = (v, k) => (v && Object.hasOwn(v, k) ? v[k] : undefined)
const str = (v) => (typeof v === 'string' ? v.trim() : '')
const entries = (v) => Object.entries(object(v))
const confidential = (k) =>
  /password|passwd|secret|token|authorization|cookie|(?:api|private|access|auth)[_.-]?key|credential|^key$|(?:^|[_.-])pat(?:$|[_.-])|^x-user-proof$|비밀번호|인증키|인증값/i.test(
    k,
  )
const risky = (s) =>
  /\b(?:sdgp_|sdup_|gh[pousr]_|github_pat_|xox[baprs]-|ATATT|sk-)[\w-]+|\b(?:basic|bearer)\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|(?:password|passwd|secret|token|authorization|cookie|api[_.-]?key|credential)["']?\s*[:=]/i.test(
    s,
  )
const jsonMime = (s) => /^(?:application|text)\/(?:[\w.-]+\+)?json$/i.test(str(s).split(';')[0].trim())
const fileSchema = (s) => s.format === 'binary' || s.contentMediaType === 'application/octet-stream'
const asString = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

export function inspectOpenApi(doc) {
  if (!/^3\.[012](?:\.\d+)?(?:[-+].*)?$/.test(str(doc?.openapi)))
    throw Error('OpenAPI 3.0~3.2 명세서를 붙여 넣으세요.')
  if (!entries(doc.paths).length) throw Error('명세서의 paths에 요청 경로가 없습니다.')
  let warnings = new Set()
  let budget = 80000
  const warn = (msg) => warnings.add(msg)
  const protect = () => {
    if (--budget < 0) throw Error('명세서가 너무 복잡합니다. 필요한 경로와 스키마만 남겨 주세요.')
  }
  function resolve(value, depth = 0) {
    protect()
    const v = object(value)
    if (!v.$ref) return v
    if (depth > 15) {
      warn('반복되는 참조를 생략했습니다.')
      return {}
    }
    if (!str(v.$ref).startsWith('#/')) {
      warn('외부 참조는 불러오지 않습니다. 필요한 내용을 직접 확인하세요.')
      return {}
    }
    let node = doc
    try {
      const path = decodeURIComponent(v.$ref.slice(2)).split('/')
      for (const k of path) node = own(node, k.replace(/~1/g, '/').replace(/~0/g, '~'))
    } catch {
      node = undefined
    }
    if (!node) warn('찾을 수 없는 문서 내부 참조가 있습니다.')
    const { $ref, ...extra } = v
    return { ...resolve(node, depth + 1), ...extra }
  }
  function schema(input, depth = 0) {
    if (depth > 12) {
      warn('스키마의 깊은 참조를 생략했습니다.')
      return {}
    }
    const { allOf, oneOf, anyOf, ...base } = resolve(input)
    const choices = list(oneOf || anyOf).filter((option) => option?.type !== 'null')
    if (choices.length > 1) warn('여러 스키마 중 첫 번째를 적용했습니다. 요청 구조를 확인하세요.')
    const parts = [...list(allOf), ...choices.slice(0, 1)]
    let s = {}
    for (const item of [...parts, base]) {
      const p = item === base ? item : schema(item, depth + 1)
      const properties =
        s.properties || p.properties ? { ...object(s.properties), ...object(p.properties) } : undefined
      s = { ...s, ...p, properties, required: [...list(s.required), ...list(p.required)] }
    }
    if (Array.isArray(s.type)) s.type = s.type.find((t) => t !== 'null')
    return s
  }
  function clean(v, depth = 0) {
    protect()
    if (depth > 16) {
      warn('깊게 중첩된 예시를 생략했습니다.')
      return null
    }
    if (Array.isArray(v)) return v.map((x) => clean(x, depth + 1))
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        entries(v)
          .filter(([k]) => {
            if (!confidential(k)) return true
            warn('민감한 인증 예시값은 가져오지 않았습니다.')
            return false
          })
          .map(([k, x]) => [k, clean(x, depth + 1)]),
      )
    }
    if (typeof v === 'string' && risky(v)) {
      warn('민감한 인증 예시값은 가져오지 않았습니다.')
      return ''
    }
    return v
  }
  function example(v) {
    if (v.example !== undefined) return v.example
    if (Array.isArray(v.examples)) return v.examples[0]
    for (const [, item] of entries(v.examples)) {
      const e = resolve(item)
      if (e.externalValue) warn('외부 예시 파일은 불러오지 않습니다.')
      if (e.value !== undefined) return e.value
    }
    return v.default ?? v.const ?? list(v.enum)[0]
  }
  function sample(s, supplied, depth = 0) {
    protect()
    if (depth > 9) {
      warn('순환하거나 깊은 스키마의 일부 값을 생략했습니다.')
      return null
    }
    if (s.format === 'password') {
      warn('비밀번호 예시는 가져오지 않았습니다.')
      return ''
    }
    const v = supplied !== undefined ? supplied : example(s)
    if (s.type === 'array' || s.items || Array.isArray(v)) {
      const item = schema(s.items)
      return (Array.isArray(v) ? v : [undefined]).map((x) => sample(item, x, depth + 1))
    }
    if (s.type === 'object' || s.properties || (v && typeof v === 'object')) {
      const props = object(s.properties)
      const source = v && typeof v === 'object' ? v : props
      const result = Object.create(null)
      for (const [k, x] of entries(source)) {
        const p = schema(own(props, k))
        if (p.readOnly) continue
        if (confidential(k) || p.format === 'password') {
          warn('민감한 인증 예시값은 가져오지 않았습니다.')
          continue
        }
        result[k] = sample(p, source === props ? undefined : x, depth + 1)
      }
      return result
    }
    if (v !== undefined) return clean(v)
    if (!depth) return ''
    warn('JSON 예시가 없는 항목은 스키마에 따라 임시 값으로 채웠습니다. 실제 값을 확인하세요.')
    if (s.type === 'integer' || s.type === 'number') return typeof s.minimum === 'number' ? s.minimum : 0
    if (s.type === 'boolean') return false
    if (s.type === 'null') return null
    return ''
  }
  function address(servers, path) {
    const server = object(list(servers)[0])
    if (list(servers).length > 1) warn('첫 번째 서버 주소를 적용했습니다.')
    let base = str(server.url).replace(/\{([^{}]+)\}/g, (full, key) => {
      const v = own(server.variables, key)?.default
      if (confidential(key) || v == null) {
        warn('서버 변수를 직접 입력하세요.')
        return full
      }
      return String(v)
    })
    if (/^[^/]+:\/\/[^/]*@|[?#]|^\/\/|^(?!https?:)[a-z][\w.+-]*:/i.test(base) || risky(base)) {
      base = ''
      warn('인증 정보나 미지원 형식이 포함된 서버 주소를 제외했습니다.')
    }
    if (!/^https?:\/\//i.test(base)) warn('상대 경로입니다. 서버 주소를 입력하세요.')
    return base.replace(/\/+$/, '') + path
  }
  function requestValues(pathItem, op) {
    const params = new Map(),
      headers = new Map()
    const security = list(op.security ?? doc.security)
    const schemes = object(doc.components?.securitySchemes)
    const secured = new Set()
    for (const [, item] of entries(schemes)) {
      const scheme = resolve(item)
      if (scheme.type === 'apiKey') secured.add(str(scheme.name).toLowerCase())
    }
    for (const raw of [...list(pathItem.parameters), ...list(op.parameters)]) {
      const p = resolve(raw)
      const name = str(p.name)
      if (!name || !['header', 'query', 'path'].includes(p.in)) {
        warn('이름이 없거나 지원되지 않는 매개변수(쿠키 등)는 제외했습니다.')
        continue
      }
      const key = name.toLowerCase()
      const s = schema(p.schema)
      const secret = confidential(name) || secured.has(key) || s.format === 'password'
      const required = !!p.required || p.in === 'path'
      if (p.content || s.items || s.properties || (p.style && !['form', 'simple'].includes(p.style)))
        warn('복잡한 매개변수의 직렬화 방식은 직접 확인하세요.')
      const value = secret ? '' : asString(sample(s, example(p)))
      if (p.in === 'header') {
        if (['content-type', 'content-length'].includes(key)) {
          warn('Content-Type과 Content-Length는 직접 입력하지 않습니다.')
          continue
        }
        headers.set(key, {
          name,
          token: secret,
          bearer:
            secret &&
            key === 'authorization' &&
            /bearer/i.test(str(p.description) + ' ' + str(p.example)),
          value,
          required,
        })
      } else if (secret) warn('경로나 쿼리의 인증 정보는 가져오지 않았습니다.')
      else params.set(p.in + ' ' + name, { name, in: p.in, value, required })
    }
    if (security.length > 1) warn('여러 인증 방식 중 첫 번째를 적용했습니다.')
    for (const [k] of entries(security[0])) {
      const s = resolve(own(schemes, k))
      const bearer = s.type === 'http' && str(s.scheme).toLowerCase() === 'bearer'
      const name = bearer ? 'Authorization' : s.type === 'apiKey' && s.in === 'header' ? str(s.name) : ''
      if (!name) {
        warn('헤더 API 키와 Bearer 이외의 인증 방식은 직접 확인하세요.')
        continue
      }
      headers.set(name.toLowerCase(), {
        name,
        token: true,
        bearer,
        value: '',
        required: !security.some((x) => !entries(x).length),
      })
    }
    return { headers: [...headers.values()], parameters: [...params.values()] }
  }
  function formFields(s, media, isMulti) {
    const fields = []
    const values = object(example(media) ?? example(s))
    let files = 0
    for (const [name, raw] of entries(s.properties)) {
      const p = schema(raw)
      const required = s.required.includes(name)
      if (p.readOnly) continue
      if (confidential(name) || p.format === 'password') {
        warn('바디의 인증 정보는 제외했습니다.')
        continue
      }
      const item = p.items ? schema(p.items) : {}
      const enc = own(media.encoding, name)
      if (fileSchema(p) || fileSchema(item)) {
        if (!isMulti) {
          warn('폼 URL 인코딩에서는 파일을 보낼 수 없습니다.')
          continue
        }
        if (p.items) warn('파일 배열은 항목 한 개를 만들었습니다. 필요하면 같은 이름으로 추가하세요.')
        if (++files > 3) {
          warn('파일은 최대 3개까지 추가할 수 있습니다. 초과 항목은 제외했습니다.')
          continue
        }
        if (enc?.contentType) warn('파일별 Content-Type을 확인하세요.')
        fields.push({
          type: 'file',
          name,
          value: '',
          required,
          content_type: str(enc?.contentType) || undefined,
        })
        continue
      }
      let val = sample(p, own(values, name))
      const structured = p.type === 'object' || p.type === 'array' || p.properties || p.items
      let parsed
      if (typeof val === 'string' && /^\s*[[{]/.test(val)) {
        try {
          parsed = clean(JSON.parse(val))
        } catch {}
      }
      const isString = p.type === 'string' || !structured
      const hint = jsonMime(p.contentMediaType) || p.format === 'json' || /json/i.test(str(p.description))
      const part = isMulti && (jsonMime(enc?.contentType) || (structured && !enc?.contentType))
      const json =
        isMulti && isString && (hint || parsed !== undefined || (typeof val === 'object' && val !== null))
      const type = part ? 'part' : json ? 'json' : 'text'
      if (type !== 'text') {
        if (parsed !== undefined) val = parsed
        else if (json && !val) {
          warn('JSON 문자열의 예시가 없어 기본 구조를 만들었습니다. 내용을 확인하세요.')
          val = p.contentSchema ? sample(schema(p.contentSchema), undefined, 1) : {}
        } else if (json && typeof val === 'string') {
          try {
            val = clean(JSON.parse(val))
          } catch {
            warn('JSON 문자열 예시를 확인하세요.')
            val = {}
          }
        }
      } else if (structured) warn('중첩 폼 항목의 직렬화 방식은 직접 확인하세요.')
      fields.push({ type, name, value: type === 'text' ? asString(val) : JSON.stringify(val), required })
    }
    if (!fields.length) warn('폼 스키마에서 항목을 찾지 못했습니다. 직접 추가하세요.')
    return fields
  }
  function bodiesOf(op, method) {
    const req = resolve(op.requestBody)
    const required = !!req.required
    const bodies = []
    if (op.requestBody && ['GET', 'HEAD', 'OPTIONS'].includes(method))
      warn(method + ' 요청의 바디는 제외했습니다.')
    else
      for (const [key, media] of entries(req.content)) {
        if (!media) continue
        const mime = key.split(';')[0].trim().toLowerCase()
        const s = schema(media.schema)
        const single = (format, type, value) =>
          bodies.push({ format, fields: [{ type, name: '', value, required, content_type: mime }] })
        if (mime === 'multipart/form-data' || mime === 'application/x-www-form-urlencoded') {
          const multi = mime === 'multipart/form-data'
          bodies.push({ format: multi ? 'multi' : 'url', fields: formFields(s, media, multi) })
        } else if (jsonMime(mime)) {
          if (mime !== 'application/json')
            warn('JSON 바디는 application/json으로 설정합니다. 원래 형식을 확인하세요.')
          single('json', 'json', JSON.stringify(sample(s, example(media), 1)))
        } else if (mime === 'application/octet-stream' || fileSchema(s)) {
          single('binary', 'file', '')
        } else if (mime.startsWith('text/')) single('text', 'text', asString(sample(s, example(media))))
        else warn('지원하지 않는 요청 바디 형식이 있습니다. 직접 확인하세요.')
      }
    if (op.requestBody && method !== 'GET' && !bodies.length)
      warn('적용 가능한 바디가 없습니다. 직접 설정하세요.')
    return bodies.length ? bodies : [{ format: 'none', fields: [] }]
  }
  const operations = []
  for (const [path, raw] of entries(doc.paths)) {
    if (!path.startsWith('/') || /[?#\s]/.test(path) || risky(path)) continue
    warnings = new Set()
    const item = resolve(raw)
    if (item.query || item.additionalOperations) warn('QUERY 등 추가 요청 방식은 지원하지 않습니다.')
    if (item.trace) warn('TRACE 요청은 지원하지 않습니다.')
    const shared = [...warnings]
    for (const [verb, op] of entries(item)) {
      if (!methods.includes(verb) || !op || typeof op !== 'object' || Array.isArray(op)) continue
      warnings = new Set(shared)
      const method = verb.toUpperCase(),
        id = method + ' ' + path
      const summary = clean(str(op.summary) || str(op.operationId)) || id
      const url = address(op.servers ?? item.servers ?? doc.servers, path)
      const values = requestValues(item, op)
      const bodies = bodiesOf(op, method)
      operations.push({ id, summary, method, url, ...values, bodies, warnings: [...warnings] })
    }
  }
  if (!operations.length)
    throw Error('가져올 요청이 없습니다. paths에서 GET, POST, PUT, PATCH, DELETE 요청을 확인하세요.')
  return { operations, title: clean(str(doc.info?.title)) || 'OpenAPI' }
}
