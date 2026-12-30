import { readSpec } from './readSpec.mjs'
import { inspectOpenApi } from './openapi4.mjs'
import { draft, field, isJson, updateJSON, newHeader } from './request4.mjs'
import { indentParams } from '../109-3-unified/paramDraft.js'
import { sensitive, needsToken } from '../109-3-unified/headers3.mjs'

export function inspectText(text) {
  const spec = readSpec(text)
  const result = inspectOpenApi(spec)
  if (result.operations.length > 500) throw Error('요청이 500개를 넘습니다. 필요한 경로만 남겨 주세요.')
  return result
}
function asField(src) {
  const f = { ...field(src.type, src.name), optional: !src.required }
  if (src.type === 'file') return f
  const value = sensitive(src.value) ? '' : src.value
  if (!isJson(src.type)) return { ...f, value }
  if (!value) return f
  let text = value
  try {
    const pretty = indentParams(value)
    if (pretty.length <= 4096) text = pretty
  } catch {}
  return updateJSON(f, text)
}
export function applySpec(op, index = 0) {
  const d = draft(false)
  d.method = op.method
  d.url = op.url
  d.origin = op.id
  d.headers = op.headers.map((h) => {
    const token = h.token || needsToken(h.name) || sensitive(h.value)
    return {
      ...newHeader(h.name, token ? 'token' : 'fixed', token ? '' : h.value),
      optional: !h.required,
      bearer: h.bearer,
    }
  })
  d.parameters = op.parameters.map((p) => ({
    ...field('parameter', p.name, sensitive(p.value) ? '' : p.value),
    place: p.in,
    optional: p.in !== 'path' && !p.required,
  }))
  const first = op.bodies[index]
  if (!first) throw Error('바디 형식을 선택하세요.')
  d.format = first.format
  // A spec can describe more than one accepted representation. Keep each draft isolated.
  for (const b of [first, ...op.bodies.filter((other) => other.format !== first.format)]) {
    const target = b.format === 'url' ? 'urlform' : b.format
    d[target] = b.fields.map(asField)
  }
  return d
}
