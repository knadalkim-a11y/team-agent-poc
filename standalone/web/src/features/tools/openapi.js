import { safe101, structured101 } from './http101.js'

export const maxDocumentSize = 1750000

// Run this gate before uploading either source. Never persist the pasted
// document or put it in a URL, a credential field or a saved trial.
export function checkDocument(source) {
  if (!source.trim()) return
  const bytes = (s) => new TextEncoder().encode(s).length
  if (bytes(source) > maxDocumentSize || bytes(JSON.stringify(source)) > 1998000)
    throw Error('명세가 너무 큽니다. 필요한 API와 예시만 남겨 1.75 MB 이내로 줄여 주세요.')
  const decoded = source.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  if (
    /https?:\/\/[^/?#\s"@]+@/i.test(decoded) ||
    /\b(?:bearer|basic)[ \t]+(?!(?:authentication|authorization|information|credentials|parameters|description)\b)[a-z0-9_+./=-]{10,}|\b[a-z]{3,6}_[a-z0-9]{25,}\b/i.test(
      source,
    ) ||
    /(?:["']|\s|^)(?:authorization|cookie|password|passwd|private[-_]?key|(?:client[-_]?)?secret|(?:(?:access|refresh|id)[-_]?)?token|(?:x[-_]?)?api[-_]?key)["']?\s*:[ \t]*["']?[^\s{[}"',\]]+/im.test(
      source,
    ) ||
    /[?&](?:[^=\s&]*token|api[-_]?key|password)=/i.test(decoded)
  )
    throw Error('인증값으로 보이는 내용이 있어요. 토큰과 비밀번호를 빼고 인증 방식만 남겨 주세요.')
}

export async function previewDocument(source, submit, service = '') {
  checkDocument(source)
  if (!/(?:^|[{\s,])["']?openapi["']?\s*:/im.test(source))
    throw Error('OpenAPI 명세 전체를 복사하세요. 주소나 요청 예시만으로는 필요한 항목을 알 수 없어요.')
  const result = await submit({
    action: 'api_import_preview',
    expected_revision: 0,
    source_text: source,
    service_id: service,
  })
  const operations = result.operations.filter((op) => op.mode !== 'removed')
  if (!operations.length) throw Error('paths에서 등록할 API를 찾지 못했습니다.')
  return { ...result, operations }
}

export function authName(rules) {
  if (!rules) return '명세에 없음 · 연결 서비스 확인'
  if (!rules.length) return '인증 요구 없음'
  return rules
    .map(
      (group) =>
        group
          .map(({ header, scheme }) =>
            scheme === 'apiKey'
              ? header + ' · API 키'
              : 'Authorization · ' + (scheme === 'bearer' ? 'Bearer' : 'Basic'),
          )
          .join(' + ') || '인증 없이 가능',
    )
    .join(' 또는 ')
}

export function needsAuth(rules) {
  return !!rules?.length && rules.every((group) => group.length > 0)
}

export function importIssue(op) {
  if (!op) return ''
  if (op.error) return op.error
  if (op.state === 'deprecated') return '제공자가 사용 중단을 예고한 API입니다. 대체할 요청을 확인하세요.'
  if (op.inputs.length > 40) return '입력 항목이 40개를 넘어요. 필요한 API 한 건의 명세를 확인하세요.'
  if (op.inputs.some((p) => !safe101(p.name) || !safe101(p.wire_name || p.name)))
    return '입력 이름에 인증 정보나 지원하지 않는 기호가 있습니다. 전송할 이름을 확인하세요.'
  return ''
}

export function displayExample(v) {
  if (v === undefined) return '예시 없음'
  if (v === null) return 'null'
  if (typeof v === 'boolean') return v ? '예 · true' : '아니요 · false'
  if (typeof v === 'string') return v === '' ? '빈 문자열' : v
  return JSON.stringify(v)
}

export function documentInput(p, example) {
  const input = { ...p, source101: 'openapi' }
  if (p.format === 'date') input.type = 'date'
  if (example !== undefined && example !== null)
    input.example = structured101(p) ? JSON.stringify(example) : String(example)
  return input
}

export function documentAddress(op, origin) {
  if (!op.url.startsWith('/')) return op.url
  if (!/^https?:\/\/[^/?#\s\\@]+\/?$/i.test(origin))
    throw Error(
      '명세에 서버 주소가 없습니다. http:// 또는 https://로 시작하는 서버 주소와 포트를 입력하세요.',
    )
  try {
    return new URL(origin).origin + op.url
  } catch {
    throw Error('서버 주소와 포트 번호를 확인하세요.')
  }
}

// A documented example is not an HTTP result. Errors stay separate from the
// field selection and the response used by an offline training provider.
export function responseChoices(op) {
  const { response_examples: examples = [], statuses = [] } = op.preview || {}
  const items = statuses.flatMap(({ code, description, labels }) => {
    const cases = examples.filter((x) => x.code === code)
    return (cases.length ? cases : [{ code }]).map((sample) => ({
      ...sample,
      description,
      labels,
      success: code.startsWith('2'),
    }))
  })
  return [...items.filter((x) => x.success), ...items.filter((x) => !x.success)]
}

// Selection in the error/empty-state viewer is for understanding the contract.
// It must never become the offline provider's success example.
export function registrationSample(op, index) {
  const cases = responseChoices(op)
  const usable = (sample) => sample?.success && exampleRows(op, sample)?.count > 0
  const selected = usable(cases[index]) ? index : cases.findIndex(usable)
  return selected < 0
    ? { index: 0, value: op.example }
    : { index: selected, value: cases[selected].value }
}

// Look through the response envelope, never through the rows themselves.
// Two lists are alternatives, not a single record or a Cartesian product.
function listsIn(value, path = '') {
  if (Array.isArray(value)) return [{ path, rows: value }]
  if (value == null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => listsIn(child, path ? path + '.' + key : key))
}

export function exampleRows(op, sample) {
  if (sample?.value === undefined) return null
  const root = sample.success ? op.result_path : ''
  let at = sample.value
  for (const k of root?.split('.').filter(Boolean) || []) at = at?.[k]
  if (at === undefined) return null
  if (sample.success && !root && !Array.isArray(at)) {
    const lists = listsIn(at)
    if (lists.length > 1) return { lists: lists.map(({ path, rows }) => ({ path, count: rows.length })) }
    if (lists.length && !op.fields?.length) at = lists[0].rows
  }
  const rows = Array.isArray(at) ? at : [at]
  const first = rows[0]
  const fields =
    sample.success && op.fields?.length
      ? op.fields
      : first && typeof first === 'object'
        ? Object.keys(first).map((path) => ({
            path,
            label: Object.hasOwn(sample.labels || {}, path) ? sample.labels[path] : path,
          }))
        : [{ path: '$', label: '결과', root_value: true }]
  return {
    fields,
    count: rows.length,
    rows: rows
      .slice(0, 2)
      .map((row) =>
        fields
          .slice(0, 4)
          .map((f) =>
            f.root_value
              ? row
              : f.path
                  .split('.')
                  .reduce((v, k) => (v != null && Object.hasOwn(v, k) ? v[k] : undefined), row),
          ),
      ),
  }
}
