import { valueText, match, bodyRequirement, sendsNull } from './plan.js'

// Declared defaults seed new connections and the editor, never a running request.
export function initialInputs114(settings) {
  const defaults = new Map(
    (settings?.json_fields || [])
      .filter((f) => f.initial !== undefined)
      .map((f) => [JSON.stringify(f.path), f.initial]),
  )
  return new Map((settings?.bindings || []).map((b) => [b.input, defaults.get(JSON.stringify(b.path))]))
}

export const types = {
  string: '문자',
  integer: '정수',
  number: '숫자',
  boolean: '예 / 아니요',
  array: '목록',
  object: '객체',
}
export const shapeOf = (op, columns, items) =>
  !items.length
    ? 'empty'
    : items.length === 1 && columns.length === 1
      ? 'value'
      : items.length === 1 && !op.result_path?.includes('[]')
        ? 'record'
        : 'table'
export const quantity = (op, n) => n + (/^(설비|장비|차량|계측기|지그)$/.test(op?.unit) ? '대' : '건')
export const rowCount = (op, n) => (op?.unit ? op.unit + ' ' : '') + quantity(op, n)
export const optionName = (p, v) => {
  const alias = p?.aliases?.find((o) => o.value === v)?.text?.trim()
  return alias
    ? alias + ' (' + String(v) + ')'
    : p?.options?.find((o) => o.id === v)?.name || valueText(v)
}
// Shared by the HTTP trial and GSOP bindings. Patterns are evaluated only by
// the bounded server engine. Never compile a regular expression from a document here.
export function constraintHint(p) {
  const r = p.constraints || {}
  return [
    p.required_with_body && '본문을 보내면 필수',
    r.minLength != null && '최소 ' + r.minLength + '자',
    r.maxLength != null && '최대 ' + r.maxLength + '자',
    r.minimum != null && r.minimum + ' 이상',
    r.maximum != null && r.maximum + ' 이하',
    r.exclusiveMinimum != null && r.exclusiveMinimum + ' 초과',
    r.exclusiveMaximum != null && r.exclusiveMaximum + ' 미만',
    r.minItems != null && '최소 ' + r.minItems + '개',
    r.maxItems != null && '최대 ' + r.maxItems + '개',
    r.items && types[r.items.type] + ' 목록',
    r.required?.length && '필수 항목 ' + r.required.join(', '),
    r.pattern && '형식 ' + r.pattern,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function constraintIssue(p, value, name = p.label || p.name) {
  const r = p.constraints
  if (!r) return ''
  if (value === null && r.nullable) return ''
  const hint = () => name + ' · ' + constraintHint(p)
  if (typeof value === 'string') {
    const n = Array.from(value).length
    if (n < r.minLength || n > r.maxLength) return hint()
  }
  if (
    typeof value === 'number' &&
    (value < r.minimum || value > r.maximum || value <= r.exclusiveMinimum || value >= r.exclusiveMaximum)
  )
    return hint()
  const nested = (child, v, label) => {
    if (v === null && child.nullable) return ''
    if (
      (!match(v, child.type) && !(v === '' && child.type === 'string')) ||
      (child.enum && !child.enum.includes(v))
    )
      return label + ' 형식과 허용값을 확인하세요.'
    return constraintIssue({ constraints: child, name: label }, v, label)
  }
  if (Array.isArray(value)) {
    if (value.length < r.minItems || value.length > r.maxItems) return hint()
    if (r.items)
      for (const [i, item] of value.entries()) {
        const issue = nested(r.items, item, name + ' ' + (i + 1) + '번째 값')
        if (issue) return issue
      }
  } else if (value && typeof value === 'object') {
    const missing = r.required?.find((key) => !Object.hasOwn(value, key))
    if (missing) return name + '에 ' + missing + ' 값이 필요합니다.'
    for (const [key, v] of Object.entries(value)) {
      const rule = Object.hasOwn(r.properties || {}, key) ? r.properties[key] : r.additionalProperties
      if (rule === false) return name + '에 ' + key + ' 항목은 보낼 수 없습니다.'
      if (rule && rule !== true) {
        const issue = nested(rule, v, name + ' · ' + key)
        if (issue) return issue
      }
    }
  }
  return ''
}

export function validateValue(p, v) {
  const name = p.label || p.name
  if (sendsNull(p, v)) return ''
  if (v == null || (typeof v === 'string' && !v.trim()))
    return p.required ? name + ' 값을 입력하세요.' : ''
  if (!match(v, p.type)) return name + ' 항목에 ' + types[p.type] + ' 형식의 값을 입력하세요.'
  if (p.enum?.length && !p.enum.includes(v)) return name + ' 목록에서 값을 선택하세요.'
  if (
    p.format === 'date' &&
    (!/^\d{4}-\d\d-\d\d$/.test(v) ||
      !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0, 10) !== v)
  )
    return name + ' 날짜를 확인하세요.'
  return constraintIssue(p, v)
}
export const wireValues = (fields, values) => {
  const entries = []
  for (const p of fields) {
    const v = Object.hasOwn(values, p.name) ? values[p.name] : undefined
    const error = validateValue(p, v)
    if (error) throw Error(error)
    if (sendsNull(p, v) || (v != null && (typeof v !== 'string' || v.trim()))) entries.push([p.name, v])
  }
  const result = Object.fromEntries(entries)
  const issue = bodyRequirement(fields, result)
  if (issue) throw Error(issue)
  return result
}

export const clean = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .toLowerCase()
export const same = (a, b) => clean(a) === clean(b)
export function uniqueLabels(labels) {
  return labels.map((v) => v.trim()).filter((v, i, a) => v && a.findIndex((w) => same(v, w)) === i)
}

// Use copied rows only to infer a draft. No cell value enters the API definition.
export function columnsFromTable(raw) {
  if (new TextEncoder().encode(raw).length > 96000) throw Error('96 KB 이내의 표를 붙여넣으세요.')
  const [head, ...rows] = raw
    .replace(/[\n\r]+$/, '')
    .split(/\r\n?|\n/)
    .map((line) => line.split('\t').map((x) => x.trim()))
  if (head.length > 24 || rows.length > 500) throw Error('열 24개, 행 500개까지 넣을 수 있습니다.')
  if (!rows.length || !head.every(Boolean) || rows.some((r) => r.length !== head.length))
    throw Error('첫 줄에 열 이름을 넣고, 같은 열 수의 데이터를 한 행 이상 붙여넣으세요.')
  if (new Set(head).size !== head.length) throw Error('같은 이름의 열이 있습니다. 첫 줄을 확인하세요.')
  if (
    head.some((x) =>
      /(password|passwd|secret|token|authorization|credential|cookie|(?:private|api)[-_]?key|인증키|비밀번호)/i.test(
        x,
      ),
    )
  )
    throw Error('인증 관련 열을 제거하고 다시 붙여넣으세요.')
  return head.map((label, i) => {
    const vals = rows.map((r) => r[i]).filter(Boolean)
    let type = 'string'
    if (vals.length && vals.every((x) => /^(true|false|예|아니요)$/i.test(x))) type = 'boolean'
    else if (
      vals.length &&
      vals.every(
        (x) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(x) && Math.abs(Number(x)) <= Number.MAX_SAFE_INTEGER,
      )
    )
      type = vals.some((x) => x.includes('.')) ? 'number' : 'integer'
    return { label, path: /[.\s[\]\\]/.test(label) ? '' : label, type }
  })
}
