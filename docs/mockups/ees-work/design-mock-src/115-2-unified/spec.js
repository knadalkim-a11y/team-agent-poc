import { parseSpec as readOperations, samples } from '../115-unified/spec.js'

import { readSpec } from '../../../../../standalone/web/src/features/tools/readSpec109.js'
import { inspectOpenApi } from '../../../../../standalone/web/src/features/tools/openapi109.js'

export { samples }

// Group the product reader's body alternatives by their source operation.
// Preserve the actual MIME even when several binary formats map to the same mode.
export const operationKey = ({ method, url, name }) => JSON.stringify([method, url, name])

// The product emits a single multipart slot for a repeated file field.
// Keep that slot and its warnings, restoring only the array flag in the mock.
function repeatedFiles(text) {
  const doc = readSpec(text)
  function local(node, depth = 0) {
    if (!node?.$ref || depth >= 15) return node
    if (typeof node.$ref !== 'string' || !node.$ref.startsWith('#/')) return
    let target = doc
    try {
      for (const token of decodeURIComponent(node.$ref.slice(2)).split('/')) {
        const key = token.replace(/~1/g, '/').replace(/~0/g, '~')
        if (!target || !Object.hasOwn(target, key)) return
        target = target[key]
      }
    } catch {
      return
    }
    const { $ref, ...extra } = node
    return { ...local(target, depth + 1), ...extra }
  }

  const names = new Map()
  for (const { method, id, url } of inspectOpenApi(doc).operations) {
    if (method !== 'POST') continue
    const request = local(local(doc.paths[id.slice(5)])?.post?.requestBody)
    for (const [mime, media] of Object.entries(request?.content || {})) {
      if (mime.split(';')[0].trim().toLowerCase() !== 'multipart/form-data') continue
      const props = local(media?.schema)?.properties
      const keys = Object.keys(props || {}).filter((key) => local(props[key])?.items)
      if (keys.length) names.set(url, new Set(keys))
    }
  }
  return names
}

export function parseSpec(text) {
  const operations = readOperations(text)
  const modes = new Map()
  let repeated
  for (const op of operations) {
    const key = operationKey(op)
    if (!modes.has(key)) modes.set(key, new Set())
    modes.get(key).add(op.mode)
    if (op.mode === 'multi' && op.rows.some((r) => r.type === 'file')) {
      repeated ??= repeatedFiles(text)
      for (const row of op.rows) {
        if (row.type === 'file' && repeated.get(op.url)?.has(row.key)) row.array = true
      }
    }
  }
  return operations.map((op) => ({
    ...op,
    allowed: [...modes.get(operationKey(op))],
  }))
}
