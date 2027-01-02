import { checkDocument } from '../../../../../standalone/web/src/features/tools/openapi.js'
import { inspectOpenApi } from '../../../../../standalone/web/src/features/tools/openapi109.js'
import { readSpec } from '../../../../../standalone/web/src/features/tools/readSpec109.js'
import { protectedKey, validKey } from '../../../../../standalone/web/src/features/tools/parameters.js'
import { blocked108 } from '../../../../../standalone/web/src/features/tools/safe109.js'

const record = (v) => v && typeof v === 'object' && !Array.isArray(v)
const json = /^(?:application|text)\/(?:[\w.-]+\+)?json$/i
const multipart = /^multipart\/form-data$/i

// Never follow links. Ambiguous references and compositions keep the existing field label.
function local(doc, node, depth = 0) {
  if (!record(node) || depth > 15) return
  if (!Object.hasOwn(node, '$ref')) return node
  if (typeof node.$ref !== 'string' || !node.$ref.startsWith('#/')) return
  let target = doc
  for (const token of decodeURIComponent(node.$ref.slice(2)).split('/')) {
    const key = token.replace(/~1/g, '/').replace(/~0/g, '~')
    if (!record(target) || !Object.hasOwn(target, key)) return
    target = target[key]
  }
  const base = local(doc, target, depth + 1)
  if (!base) return
  const { $ref, ...extra } = node
  return { ...base, ...extra }
}

function properties(doc, bodies, mime) {
  const schemas = []
  for (const body of bodies) {
    const content = local(doc, body)?.content
    if (!record(content)) continue
    for (const [type, media] of Object.entries(content)) {
      if (mime.test(type.split(';')[0].trim())) schemas.push(local(doc, media?.schema))
    }
  }
  const fields = schemas.length === 1 && schemas[0]?.properties
  return record(fields) ? fields : {}
}

function titleOf(schema, response) {
  if (!schema || schema.format === 'password' || (response ? schema.writeOnly : schema.readOnly)) return
  if (typeof schema.title !== 'string') return
  const title = schema.title.trim()
  if (!title || title.length > 120 || blocked108(title) || protectedKey.test(title)) return
  if (
    /[\p{C}<>/\\]|^(__proto__|constructor|prototype|\*|\.{1,2})$|x[-_]user[-_]proof|\beyJ[\w-]+\.[\w-]+\.[\w-]+/iu.test(
      title,
    )
  )
    return
  return title
}

export function withTitles(tool, text) {
  if (!record(tool)) return tool
  const result = { ...tool }
  if (typeof text !== 'string' || !text.trim() || tool.method !== 'POST') return result
  try {
    checkDocument(text)
    const doc = readSpec(text)
    const matches = inspectOpenApi(doc).operations.filter(
      (o) =>
        o.method === tool.method && o.url === tool.url && o.bodies.some((b) => b.format === tool.mode),
    )
    if (matches.length !== 1) return result
    const path = matches[0].id.slice(tool.method.length + 1)
    const op = local(doc, doc.paths[path])?.post
    if (!record(op)) return result
    const success = Object.entries(op.responses || {})
      .filter(([code]) => /^2(?:\d\d|XX)$/i.test(code) && !['204', '205'].includes(code))
      .map(([, body]) => body)
    const request =
      tool.mode === 'binary'
        ? {}
        : properties(doc, [op.requestBody], tool.mode === 'multi' ? multipart : json)
    const response = properties(doc, success, json)
    function rename(rows, fields) {
      if (!Array.isArray(rows)) return rows
      return rows.map((row) => {
        if (!record(row) || row.raw || typeof row.key !== 'string') return row
        if (!validKey(row.key) || row.key.includes('.') || !Object.hasOwn(fields, row.key)) return row
        if (
          row.label != null &&
          (typeof row.label !== 'string' || (row.label.trim() && row.label !== row.key))
        )
          return row
        const title = titleOf(local(doc, fields[row.key]), fields === response)
        return title ? { ...row, label: title } : row
      })
    }
    return { ...result, rows: rename(tool.rows, request), outputs: rename(tool.outputs, response) }
  } catch {
    // A failed label suggestion must not discard the original import or its warnings.
    return result
  }
}
