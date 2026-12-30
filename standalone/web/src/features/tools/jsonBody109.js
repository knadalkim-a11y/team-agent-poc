import { parsePayload109, type109 } from './payload109.js'
import { blocked108, invalid109 } from './safe109.js'

function problem(message) {
  throw invalid109(message, 'body')
}

const labelOf = (path) =>
  path
    .map((key, i) => {
      if (typeof key === 'number') return '[' + key + ']'
      if (/[."]/.test(key)) return '[' + JSON.stringify(key) + ']'
      return (i ? '.' : '') + key
    })
    .join('')

// Validate first, then walk the source tokens. Neither replacing selected leaves with
// null nor indenting a JSON string should round a large ID or reorder numeric keys.
export function readJson109(text, previous = []) {
  const data = parsePayload109(text)
  if (data == null || typeof data !== 'object') problem('JSON 객체 { } 또는 배열 [ ]을 입력하세요.')
  const tokens = /"(?:\\.|[^"\\])*"|[{}\[\]]|[^\s,:{}\[\]"]+/g
  const prior = new Map(previous.map((p) => [JSON.stringify(p.path), p]))
  const rows = []
  function visit(token, path) {
    const raw = token[0]
    if (raw === '{') {
      const seen = new Set()
      for (let k = tokens.exec(text); k[0] !== '}'; k = tokens.exec(text)) {
        const key = JSON.parse(k[0])
        if (seen.has(key)) problem('같은 객체에 중복된 항목 이름이 있습니다. ' + key)
        seen.add(key)
        visit(tokens.exec(text), [...path, key])
      }
    } else if (raw === '[') {
      let index = 0
      for (let v = tokens.exec(text); v[0] !== ']'; v = tokens.exec(text)) visit(v, [...path, index++])
    } else {
      const id = JSON.stringify(path)
      const value = JSON.parse(raw)
      const old = prior.get(id)
      // A whole-number sample such as 0 is also valid for a decimal input. Keep
      // the binding when replacing a trial value or reopening a saved template.
      const type = old?.type === 'number' && typeof value === 'number' ? 'number' : type109(value)
      const retain =
        old &&
        (type === old.type ||
          !old.type ||
          (old.type === 'integer' && type === 'number') ||
          (old.missing && (value == null || value === '')))
      const row = {
        path,
        id,
        raw,
        value,
        type,
        label: labelOf(path),
        start: token.index,
        end: tokens.lastIndex,
        source: 'fixed',
      }
      if (retain) {
        row.source = old.source
        row.input = old.input
        row.alias = old.alias
        if (old.missing && (value == null || value === '')) {
          row.type = old.type
          row.missing = true
        }
      }
      rows.push(row)
    }
  }
  visit(tokens.exec(text), [])
  return rows
}

export function links109(rows) {
  return rows
    .filter((row) => row.source !== 'fixed')
    .map(({ path, source, type, alias, input, missing }) => ({
      path,
      source,
      type,
      alias,
      input,
      missing,
    }))
}

// Preserve the last valid connections while the author is editing incomplete JSON.
export function editJson109(f, value) {
  const next = { ...f, value }
  try {
    next.links = links109(readJson109(value, f.links))
  } catch {
    /* The editor shows the parse issue when a binding or call is attempted. */
  }
  return next
}

function replace(text, rows, toLiteral) {
  let result = '',
    pos = 0
  for (const row of rows) {
    result += text.slice(pos, row.start) + toLiteral(row)
    pos = row.end
  }
  return result + text.slice(pos)
}

export function renderJson109({ json, bindings = [] }, values) {
  if (!bindings.length) return json
  const lookup = new Map(bindings.map((b) => [JSON.stringify(b.path), b.input]))
  return replace(
    json,
    readJson109(json).filter((row) => lookup.has(row.id)),
    (row) => JSON.stringify(values[lookup.get(row.id)] ?? null),
  )
}

export function newSlot109(inputs, values, field, value, index) {
  const label = field.alias?.trim() || field.label || field.key
  if (!label || label.length > 180 || blocked108(label)) problem('인증 정보 없이 표시 이름을 입력하세요.')
  if (value == null || (typeof value === 'string' && !value.trim()))
    problem(label + '에 이번 시험에 쓸 값을 입력하세요.')
  if (typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value))
    problem(label + '의 값이 너무 큽니다. 정확한 숫자를 보내려면 고정값으로 두세요.')
  let name = field.input || 'form109_' + (index ?? inputs.length + 1)
  while (inputs.some((p) => p.name === name || p.wire_name === name)) name += '_'
  inputs.push({
    name,
    wire_name: name,
    in: 'body',
    type: field.type === 'number' && typeof value === 'number' ? 'number' : type109(value),
    required: true,
    label,
    ...(field.source === 'prior' ? { prior: true } : {}),
  })
  values[name] = value
  return name
}

export function bindJson109(f, inputs, values, limit) {
  if (f.value.length > limit) problem('JSON을 ' + limit.toLocaleString('ko-KR') + '자 이내로 입력하세요.')
  const rows = readJson109(f.value, f.links).filter((row) => row.source !== 'fixed')
  const bindings = rows.map((row) => {
    const input = newSlot109(inputs, values, row, row.missing ? null : row.value)
    return { path: row.path, input }
  })
  return {
    json: replace(f.value, rows, () => 'null'),
    ...(bindings.length ? { bindings } : {}),
  }
}

export function restoreLinks109(settings, inputs) {
  return (settings.bindings || []).map(({ path, input }) => {
    const slot = inputs.find((p) => p.name === input)
    return {
      path,
      input,
      source: slot?.prior ? 'prior' : 'user',
      alias: slot?.label,
      type: slot?.type,
      missing: true,
    }
  })
}
export function indentParams(text) {
  // Older direct tools may have a scalar JSON body. It has no editable paths,
  // but the request inspector can still show its original literal.
  const raw = text.trim()
  if (raw && !raw.startsWith('{') && !raw.startsWith('[')) {
    parsePayload109(text)
    return raw
  }
  readJson109(text)
  const tokens = text.match(/"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s,:{}\[\]"]+/g)
  let depth = 0,
    result = ''
  const line = () => '\n' + '  '.repeat(depth)
  tokens.forEach((part, i) => {
    if (part === '{' || part === '[') {
      result += part
      if (!['}', ']'].includes(tokens[i + 1])) {
        depth++
        result += line()
      }
    } else if (part === '}' || part === ']') {
      if (!['{', '['].includes(tokens[i - 1])) {
        depth--
        result += line()
      }
      result += part
    } else if (part === ',') result += ',' + line()
    else if (part === ':') result += ': '
    else result += part
  })
  return result
}
