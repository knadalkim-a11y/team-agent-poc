// Generate visible rows lazily. Large payloads should not create thousands of DOM controls.
export function linesForJson(value, closed, search, limit) {
  const lines = []
  const query = search.trim().toLowerCase()
  function walk(v, path, key, comma) {
    if (lines.length >= limit) return
    const id = JSON.stringify(path)
    const label = typeof key === 'string' ? JSON.stringify(key) + ': ' : ''
    const container = !!v && typeof v === 'object'
    const list = Array.isArray(v)
    const keys = container && Object.keys(v)
    const foldable = container && keys.length > 0
    const folded = !query && foldable && closed.has(id)
    const first = list ? '[' : '{'
    const last = list ? ']' : '}'
    const text = container
      ? folded
        ? first + ' … ' + last
        : first + (foldable ? '' : last)
      : JSON.stringify(v)
    const hit = query && (label + text).toLowerCase().includes(query)
    const simple = { id, path, hit, label, text, folded, foldable, value: v, comma }
    if (!query && lines.length >= limit) return
    if (!query || hit) lines.push({ ...simple, comma: foldable && !folded ? '' : comma })
    if (!foldable || folded) return
    for (let i = 0; i < keys.length && lines.length < limit; i++) {
      const k = list ? i : keys[i]
      walk(v[k], [...path, k], k, i < keys.length - 1 ? ',' : '')
    }
    if (!query && lines.length < limit)
      lines.push({ id: id + 'end', path, label: '', text: last, comma, end: true })
  }
  walk(value, [], null, '')
  return lines
}
