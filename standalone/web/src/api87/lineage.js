import { sensitive } from '../graph89/wires.js'
import { valueText } from '../connections/plan.js'
export const readable = (v, key = '') =>
  sensitive.test(key)
    ? '숨김'
    : v == null || (typeof v === 'string' && !v.trim())
      ? '값 없음'
      : valueText(v)
export function requestLabel87(c, req, onlyKeys) {
  return (
    Object.entries(req?.values || {})
      .filter(([key]) => !onlyKeys || onlyKeys.has(key))
      .map(([k, v]) => {
        const title = c.input_labels?.[k] || k
        const text = sensitive.test(k + ' ' + title)
          ? '숨김'
          : c.input_names87?.[k]?.[String(v)] || readable(v)
        return title + ' ' + text
      })
      .join(' · ') || '입력 없음'
  )
}
// An item's request_id is the only pairing key. Neither array position nor
// a coincidentally equal response field establishes the link.
export function pairs87(c) {
  const requests = c.requests || [],
    fields = c.field_labels || c.fields || {}
  const indexed = new Map(requests.filter((r) => hasId(r.id)).map((r) => [r.id, []]))
  const orphan = []
  for (const it of c.items || []) (indexed.get(it.request_id) || orphan).push(it)
  const varying = new Set(
    Object.keys(Object.assign({}, ...requests.map((r) => r.values))).filter(
      (k) => new Set(requests.map((r) => JSON.stringify(r.values?.[k]))).size > 1,
    ),
  )
  const common = Object.keys(requests[0]?.values || {}).filter((k) => !varying.has(k))
  const key = threadKey(varying, requests)
  const groups = requests.map((req, i) => ({
    req,
    title: key
      ? readable(req.values?.[key], key + ' ' + (c.input_labels?.[key] || ''))
      : varying.size
        ? requestLabel87(c, req, varying)
        : String(i + 1) + '번',
    source: requestLabel87(c, req),
    items: indexed.get(req.id) || [],
    failed: req.status === 'failed',
  }))
  if (orphan.length)
    groups.push({ req: { id: 'unassigned' }, title: '출처 미확인', source: '출처 미확인', items: orphan })
  return {
    groups,
    fields,
    common: common.length ? requestLabel87(c, requests[0], new Set(common)) : '',
    key,
  }
}
function threadKey(varying, requests) {
  const key = varying.size === 1 ? [...varying][0] : null
  return key && requests.every((r) => Object.hasOwn(r.values || {}, key)) ? key : null
}

// IDs are scoped to their source job and connection. A missing key cannot
// establish a match by comparing two missing IDs.
export const hasId = (id) => typeof id === 'string' && !!id
export const resultIds = (call, field) =>
  new Set(
    (call?.items || [])
      .filter((item) => hasId(item.id) && Object.hasOwn(item.row || {}, field))
      .map((item) => item.id),
  )
export function matchedRows(req, key, rows) {
  if (!hasId(req.id) || !Object.hasOwn(req.values || {}, key) || !rows) return []
  return (req.source_rows?.[key] || []).filter((id) => rows.has(id))
}
