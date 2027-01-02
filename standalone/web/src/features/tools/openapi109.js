// Offline OpenAPI request reader. Never follow external references or server URLs.
import { blocked108 } from './safe109.js'
import { fileMediaType, fileObject114, responseFiles113 } from './responseFiles113.js'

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
const fileSchema = (s) =>
  s.format === 'binary' || (!s.contentEncoding && fileMediaType(s.contentMediaType))
const encodedFile = (s) =>
  (!s.type || s.type === 'string') &&
  (s.format === 'byte' || str(s.contentEncoding).toLowerCase() === 'base64')
const asString = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const defaultOf = (s) => (s.default !== undefined ? s.default : s.const)
// Only a declared scalar default may seed a new task. Examples and edited
// trial values never enter this metadata, even when they have the same type.
function workflowDefault(type, value) {
  if (type === 'string')
    return (
      typeof value === 'string' &&
      value.trim() &&
      value.length <= 4096 &&
      !/[\0\ud800-\udfff]/u.test(value) &&
      !risky(value) &&
      !blocked108(value)
    )
  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'integer') return Number.isSafeInteger(value)
  return type === 'number' && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER
}
function decodedJson(v) {
  if (typeof v !== 'string') return v
  if (/^\s*[[{]/.test(v)) {
    try {
      return JSON.parse(v)
    } catch {
      return undefined
    }
  }
}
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
    const alternatives = list(oneOf || anyOf).map((option) => (option?.$ref ? resolve(option) : option))
    const choices = alternatives.filter((option) => option?.type !== 'null')
    if (choices.length > 1) warn('여러 스키마 중 첫 번째를 적용했습니다. 요청 구조를 확인하세요.')
    const parts = [...list(allOf), ...(choices.length ? choices : alternatives).slice(0, 1)]
    let s = {}
    for (const item of [...parts, base]) {
      const p = item === base ? item : schema(item, depth + 1)
      const properties =
        s.properties || p.properties ? { ...object(s.properties), ...object(p.properties) } : undefined
      s = { ...s, ...p, properties, required: [...list(s.required), ...list(p.required)] }
    }
    // Retain nullability before reducing a union to its editable scalar type.
    if (choices.length < alternatives.length || list(s.type).includes('null')) s.nullable = true
    if (Array.isArray(s.type)) s.type = s.type.find((t) => t !== 'null') ?? s.type[0]
    return s
  }
  function clean(v) {
    protect()
    if (typeof v === 'string' && (risky(v) || blocked108(v))) {
      warn('민감한 인증 예시값은 가져오지 않았습니다.')
      return ''
    }
    return v
  }
  const title = (node) => {
    const label = clean(str(node.title))?.trim().slice(0, 120)
    return label ? { title: label } : {}
  }
  function example(v, useEnum = true) {
    if (v.example !== undefined) return v.example
    if (Array.isArray(v.examples) && v.examples.length) return v.examples[0]
    for (const [, item] of entries(v.examples)) {
      const e = resolve(item)
      if (e.externalValue) warn('외부 예시 파일은 불러오지 않습니다.')
      if (e.value !== undefined) return e.value
    }
    if (defaultOf(v) !== undefined) return defaultOf(v)
    if (useEnum) return list(v.enum)[0]
  }
  function jsonField(s, supplied, fileMethod) {
    const specRows = []
    const value = sample(s, supplied, 1, {
      specRows,
      path: [],
      optionalParents: [],
      nullableParents: [],
      fileMethod,
    })
    if (specRows.filter((r) => r.file && !r.omitted).length > 3)
      warn('파일은 한 번에 최대 3개까지 보낼 수 있습니다. 전송할 항목을 확인하세요.')
    return { value: JSON.stringify(value), specRows }
  }
  // Only JSON fields collect paths. Headers and plain form values still use the plain sample.
  function sample(s, supplied, depth = 0, row) {
    protect()
    if (depth > 9) {
      warn('순환하거나 깊은 스키마의 일부 값을 생략했습니다.')
      return null
    }
    if (s.format === 'password') {
      warn('비밀번호 예시는 가져오지 않았습니다.')
      return ''
    }
    // A supplied example or default may be a complete encoded file. Never retain it.
    const fileObject = row?.fileMethod && fileObject114(s, schema)
    if (row?.fileMethod && (encodedFile(s) || fileObject)) {
      if (row.fileMethod !== 'POST') {
        warn('파일은 조회 전용 POST에만 첨부할 수 있습니다. Base64 예시값은 제외했습니다.')
        return ''
      }
      if (fileObject?.inferred)
        warn('요청의 contentBase64 이름에서 파일 형식을 추정했습니다. 인코딩을 확인하세요.')
      const mime = fileObject?.mediaType || fileMediaType(s.contentMediaType)
      row.specRows.push({
        path: fileObject ? [...row.path, 'contentBase64'] : row.path,
        type: 'string',
        ...title(s),
        file: true,
        ...(fileObject ? { fileObject: true } : {}),
        ...(fileObject?.mediaTypes ? { mediaTypes: fileObject.mediaTypes } : {}),
        ...(mime ? { mediaType: mime } : {}),
        required: row.required ?? true,
        ...(row.fileCount ? { fileCount: row.fileCount } : {}),
        ...(row.optionalParents.length ? { optionalParents: row.optionalParents } : {}),
        ...(row.nullableParents.length ? { nullableParents: row.nullableParents } : {}),
        ...(row.omitted ? { omitted: true } : {}),
      })
      return fileObject ? { name: null, contentType: null, contentBase64: null } : null
    }
    const fallback = defaultOf(s) !== undefined ? defaultOf(s) : row?.fallback
    const explicit = supplied !== undefined ? supplied : example(s, !row)
    const placeholder = explicit === undefined && fallback === undefined
    const v = explicit !== undefined ? explicit : placeholder ? list(s.enum)[0] : fallback
    const optionalParents =
      row?.required === false ? [...row.optionalParents, row.path] : row?.optionalParents
    const nullableParents =
      row?.path.length && s.nullable === true ? [...row.nullableParents, row.path] : row?.nullableParents
    if (v !== null && (s.type === 'array' || s.items || Array.isArray(v))) {
      const item = schema(s.items)
      if (item.readOnly || item.format === 'password') return []
      let values = Array.isArray(v) ? v : [undefined]
      let fileCount
      if (row?.fileMethod === 'POST' && (encodedFile(item) || fileObject114(item, schema))) {
        const min = Number.isSafeInteger(s.minItems) ? Math.max(1, s.minItems) : 1
        const max = Number.isSafeInteger(s.maxItems) ? Math.max(0, Math.min(3, s.maxItems)) : 3
        if (!max) return []
        fileCount = { min, max }
        if (min > max) warn('명세서의 최소 파일 개수를 확인하세요. 최대 3개까지 가능합니다.')
        // Do not expand untrusted minItems into an unbounded array, or import actual file examples.
        values = Array(Math.min(max, Math.max(min, values.length))).fill(undefined)
      }
      return values.map((x, i) =>
        sample(
          item,
          x,
          depth + 1,
          row && {
            ...row,
            path: [...row.path, i],
            required: s.items ? true : undefined,
            fileCount,
            optionalParents,
            nullableParents,
            fallback: own(fallback, i),
          },
        ),
      )
    }
    if (
      v !== null &&
      (s.type === 'object' || s.properties || s.required?.length || (v && typeof v === 'object'))
    ) {
      const props = object(s.properties)
      const source = v && typeof v === 'object' ? v : undefined
      const keys = new Set(Object.keys(source || props))
      const required = new Set(list(s.required).filter((key) => typeof key === 'string'))
      if (row) {
        for (const key of Object.keys(props)) keys.add(key)
        for (const key of required) keys.add(key)
      }
      const result = Object.create(null)
      for (const k of keys) {
        const p = schema(own(props, k))
        if (p.readOnly) continue
        if (
          confidential(k) ||
          p.format === 'password' ||
          ['__proto__', 'prototype', 'constructor'].includes(k)
        ) {
          warn('민감한 인증 예시값은 가져오지 않았습니다.')
          continue
        }
        const provided = own(source, k)
        const value = provided === undefined ? example(p, !row) : provided
        // Missing optional keys remain available in the editor, never injected into a supplied example.
        const needed = required.has(k) ? true : Object.hasOwn(props, k) ? false : undefined
        const omitted =
          row &&
          (row.omitted ||
            (needed === false && provided === undefined && (!!source || value === undefined)))
        const child = sample(
          p,
          value,
          depth + 1,
          row && {
            specRows: row.specRows,
            fileMethod: row.fileMethod,
            path: [...row.path, k],
            required: needed,
            omitted,
            optionalParents,
            nullableParents,
            fallback: own(fallback, k),
          },
        )
        if (!omitted) result[k] = child
      }
      return result
    }
    let value = v === undefined ? '' : clean(v)
    if (depth && placeholder && !row?.omitted) warn('예시가 없는 필수 항목은 값을 직접 입력하세요.')
    if (depth && v === undefined) {
      if (s.type === 'integer' || s.type === 'number')
        value = typeof s.minimum === 'number' ? s.minimum : 0
      if (s.type === 'boolean') value = false
      if (s.type === 'null') value = null
    }
    if (row?.path.length) {
      const declared = ['integer', 'number', 'boolean', 'string', 'null'].includes(s.type)
      const nullable = declared && s.type !== 'null' && (s.nullable === true || value === null)
      const type =
        value === null
          ? 'null'
          : Number.isInteger(value) && s.type !== 'number'
            ? 'integer'
            : typeof value
      row.specRows.push({
        path: row.path,
        ...title(s),
        type: declared ? s.type : type,
        ...(!declared ? { inferred: true } : {}),
        ...(nullable ? { nullable: true } : {}),
        ...(row.required !== undefined ? { required: row.required } : {}),
        ...(row.optionalParents.length ? { optionalParents: row.optionalParents } : {}),
        ...(row.nullableParents.length ? { nullableParents: row.nullableParents } : {}),
        ...(fallback !== undefined ? { hasDefault: true } : {}),
        ...(s.const !== undefined
          ? { constant: true }
          : row.fileMethod &&
            !row.path.some(Number.isInteger) &&
            workflowDefault(s.type, fallback) && { workflowDefault: fallback }),
        ...(placeholder ? { placeholder: true } : {}),
        ...(row.omitted ? { omitted: true, value } : {}),
      })
    }
    return value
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
      else
        params.set(p.in + ' ' + name, {
          name,
          in: p.in,
          ...title(s),
          value,
          required,
          ...(p.schema && {
            type: ['integer', 'number', 'string', 'boolean', 'array'].includes(s.type)
              ? s.type
              : 'string',
          }),
        })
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
      const partType = str(enc?.contentType)
      const partFile = fileMediaType(partType || p.contentMediaType || item.contentMediaType)
      if (
        fileSchema(p) ||
        fileSchema(item) ||
        (isMulti && partFile && !encodedFile(p) && !encodedFile(item))
      ) {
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
          ...title(p),
          name,
          value: '',
          required,
          content_type: partType || partFile || undefined,
        })
        continue
      }
      const provided = own(values, name)
      const val = provided === undefined ? example(p) : provided
      const structured =
        p.type === 'object' || p.type === 'array' || p.properties || p.items || p.required?.length
      const data = isMulti ? decodedJson(val) : undefined
      const isString = p.type === 'string' || !structured
      const hint =
        p.contentSchema ||
        jsonMime(p.contentMediaType) ||
        p.format === 'json' ||
        /json/i.test(str(p.description))
      const part = isMulti && (jsonMime(enc?.contentType) || (structured && !enc?.contentType))
      const json = isMulti && isString && (hint || (data && typeof data === 'object'))
      const type = part ? 'part' : json ? 'json' : 'text'
      if (type === 'text') {
        if (structured) warn('중첩 폼 항목의 직렬화 방식은 직접 확인하세요.')
        fields.push({
          type,
          name,
          ...title(p),
          value: asString(sample(p, val)),
          required,
          ...(defaultOf(p) !== undefined ? { hasDefault: true } : {}),
        })
        continue
      }
      // A JSON string's schema describes its envelope. Use contentSchema for its decoded leaves.
      const inner = structured ? p : schema(p.contentSchema)
      if (!structured && defaultOf(p) !== undefined)
        inner.default = val === defaultOf(p) ? data : decodedJson(defaultOf(p))
      if (!structured && data === undefined)
        warn(
          val
            ? 'JSON 문자열 예시를 확인하세요.'
            : 'JSON 문자열의 예시가 없어 기본 구조를 만들었습니다. 내용을 확인하세요.',
        )
      fields.push({
        type,
        name,
        required,
        ...jsonField(inner, !structured && !p.contentSchema && data === undefined ? {} : data),
      })
    }
    if (!fields.length) warn('폼 스키마에서 항목을 찾지 못했습니다. 직접 추가하세요.')
    return fields
  }
  // Extract named, typed members from the first successful JSON response.
  // File paths use the same resolver as the existing download rules. Never
  // retain response examples or arbitrary properties of an imported schema.
  function registrySchema(op, files) {
    const outputs = []
    const requiredFiles = []
    const arrays = []
    const scalar = (s) => ['integer', 'number', 'string', 'boolean'].includes(s.type)
    const safe = (k) =>
      /^[\w가-힣-]{1,120}$/.test(k) &&
      !confidential(k) &&
      !blocked108(k) &&
      !['__proto__', 'constructor', 'prototype'].includes(k)
    for (const [mime, media] of entries(resolve(op.requestBody).content)) {
      if (!jsonMime(mime)) continue
      const body = schema(media?.schema)
      for (const [key, prop] of entries(body.properties)) {
        if (!safe(key)) continue
        const node = schema(prop)
        if (node.readOnly || node.type !== 'array') continue
        const item = schema(node.items)
        if (!scalar(item) || encodedFile(item) || item.format === 'password' || item.readOnly) continue
        arrays.push({ key, ...title(node), type: item.type, required: body.required.includes(key) })
      }
      break
    }
    for (const [status, raw] of entries(op.responses)) {
      if (!/^2(?:\d\d|XX)$/i.test(status) || ['204', '205'].includes(status)) continue
      const media = entries(resolve(raw).content).find(([mime]) => jsonMime(mime))?.[1]
      if (!media?.schema) continue
      const body = schema(media.schema)
      for (const [key, prop] of entries(body.properties)) {
        if (!safe(key)) continue
        const node = schema(prop)
        if (node.writeOnly || node.format === 'password') continue
        const required = body.required.includes(key)
        if (files.some((rule) => rule.path?.[0] === key)) {
          if (required) requiredFiles.push(key)
          const label = title(node).title
          if (label && !/[/\\]/.test(label)) {
            for (const rule of files) if (rule.path?.[0] === key && !rule.label) rule.label = label
          }
          continue
        }
        const item = node.type === 'array' ? schema(node.items) : node
        if (!scalar(item) || item.writeOnly || item.format === 'password' || encodedFile(item)) continue
        outputs.push({
          path: key,
          label: clean(str(node.title))?.slice(0, 120) || key,
          type: node.type,
          required,
          ...(node.nullable && { nullable: true }),
        })
      }
      break
    }
    return { outputs, requiredFiles, arrays }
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
          bodies.push({
            format,
            fields: [{ type, name: '', ...title(s), value, required, content_type: mime }],
          })
        if (mime === 'multipart/form-data' || mime === 'application/x-www-form-urlencoded') {
          const multi = mime === 'multipart/form-data'
          bodies.push({ format: multi ? 'multi' : 'url', fields: formFields(s, media, multi) })
        } else if (jsonMime(mime)) {
          if (mime !== 'application/json')
            warn('JSON 바디는 application/json으로 설정합니다. 원래 형식을 확인하세요.')
          bodies.push({
            format: 'json',
            fields: [
              {
                type: 'json',
                name: '',
                ...jsonField(s, example(media), method),
                required,
                content_type: mime,
              },
            ],
          })
        } else if (
          fileSchema(s) ||
          (fileMediaType(mime) && (!mime.startsWith('text/') || !media.schema))
        ) {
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
      const { responseFiles, accept } =
        method === 'HEAD' ? { responseFiles: [] } : responseFiles113(op, resolve, schema, warn)
      if (
        responseFiles.length &&
        accept &&
        accept !== 'application/json' &&
        accept.length <= 1024 &&
        !values.headers.some((h) => h.name.toLowerCase() === 'accept')
      ) {
        values.headers.push({ name: 'Accept', value: accept, required: true })
      }
      operations.push({
        id,
        summary,
        method,
        url,
        ...values,
        bodies,
        ...(method !== 'HEAD' && { registry114: registrySchema(op, responseFiles) }),
        ...(responseFiles.length ? { responseFiles } : {}),
        warnings: [...warnings],
      })
    }
  }
  if (!operations.length)
    throw Error('가져올 요청이 없습니다. paths에서 GET, POST, PUT, PATCH, DELETE 요청을 확인하세요.')
  return { operations, title: clean(str(doc.info?.title)) || 'OpenAPI' }
}
