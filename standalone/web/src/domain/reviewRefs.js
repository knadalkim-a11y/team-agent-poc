// Read-only references. The leading reference remains compatible with the
// single-source GSOP format. A reference never contains an execution value.
export function reviewSources(node) {
  if (!node?.review_source) return []
  const { additional = [], ...first } = node.review_source
  return [first, ...(Array.isArray(additional) ? additional : [])]
}
export function packSources(sources) {
  if (!sources.length) return undefined
  const [first, ...others] = sources.map(({ additional, auto103, ...r }) => r)
  return others.length ? { ...first, additional: others } : first
}
export const apiRef = (ref) => JSON.stringify([ref.job_id, ref.connection_id])
export const valueRef = (ref) => JSON.stringify([ref.job_id, ref.connection_id, ref.field])
export const sameApi = (a, b) =>
  !!a && !!b && a.job_id === b.job_id && a.connection_id === b.connection_id
export const keysOf = (ref) => (ref.field ? [ref.field] : ref.columns?.length ? ref.columns : [])
export const pointsTo = (source, ref) =>
  sameApi(source, ref) && (!keysOf(source).length || keysOf(source).includes(ref.field))
export const refFrom = (r, field) => ({ job_id: r.job_id, connection_id: r.connection_id, field })
export const checkRefs = (item) =>
  !item?.basis ? [] : Array.isArray(item.basis) ? item.basis : [item.basis]
export function withBasis(item, values) {
  const copy = { ...item }
  if (values.length) copy.basis = values
  else delete copy.basis
  return copy
}
export function removeOrigin(node, key) {
  if (!node.review_source) return
  const next = reviewSources(node).filter((r) => r.job_id !== key)
  if (next.length === reviewSources(node).length) return
  if (next.length) node.review_source = packSources(next)
  else {
    delete node.review_source
    node.review_hidden = true
    delete node.review_draft
  }
  if (node.confirmation_items)
    node.confirmation_items = node.confirmation_items.map((c) =>
      withBasis(
        c,
        checkRefs(c).filter((r) => r.job_id !== key),
      ),
    )
}
// Review and trial validation must use the same rows from the source
// attempt, independently of which rows another API receives.
export function matchedIndices(connection, rows, match) {
  if (
    !match ||
    match.connection_id !== connection ||
    match.total !== rows.length ||
    !Array.isArray(match.indices) ||
    !match.indices.length ||
    match.indices.some((i) => !Number.isInteger(i) || i < 0 || i >= rows.length)
  )
    return null
  return match.indices
}

export function sourceReceipt(history, job, attempt) {
  // A join can be several jobs downstream. Never pick an earlier attempt
  // of the same job, even if that earlier branch had the same destination.
  const row = history?.find((r) => r.job_id === job && r.attempt_id === attempt)
  return row || history?.find((r) => r.job_id === job && !r.attempt_id)
}

export function evidenceRows(rows, ref, match) {
  const indices = matchedIndices(ref.connection_id, rows, match)
  return indices ? indices.map((i) => rows[i]) : rows
}

export function hasResult(rows, ref) {
  if (!Array.isArray(rows) || !rows.length) return false
  const keys = keysOf(ref)
  const filled = (row, k) =>
    row != null &&
    Object.hasOwn(row, k) &&
    row[k] != null &&
    !(typeof row[k] === 'string' && !row[k].trim())
  // A zero or false is a real value. When selected fields are absent from any
  // member, a writer-requested fallback must not silently be bypassed.
  return keys.length
    ? rows.every((row) => keys.every((k) => filled(row, k)))
    : rows.some((row) => row && Object.keys(row).some((k) => filled(row, k)))
}

export const fromCall = (node, job_id, connection_id) =>
  reviewSources(node).find((r) => sameApi(r, { job_id, connection_id }))
export const describes = (r, key) => !keysOf(r).length || keysOf(r).includes(key)
export function addReviewValue(node, source, call) {
  const list = reviewSources(node)
  const prev = list.find((x) => sameApi(x, source))
  if (!prev) return packSources([...list, source])
  let next = { ...prev, whenMissing: source.whenMissing || prev.whenMissing }
  if (source.field && !describes(prev, source.field)) {
    const keys = [...keysOf(prev), source.field]
    const label = call?.fields?.find((f) => (f.path || f.key) === keys[0])?.label || prev.label || keys[0]
    delete next.field
    next.columns = keys
    next.label = label + ' 외 ' + (keys.length - 1) + '개'
  }
  return packSources(list.map((x) => (x === prev ? next : x)))
}
