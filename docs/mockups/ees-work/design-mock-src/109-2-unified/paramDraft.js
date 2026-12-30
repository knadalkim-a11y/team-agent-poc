// Keep source positions outside the user's JSON, including for numeric-looking keys.
const sources = new WeakMap()
const unsafe = new Set(['__proto__', 'constructor', 'prototype'])
const kind = (value) => (value === null ? 'null' : typeof value)

export function parseParams(text) {
  let template
  try {
    template = JSON.parse(text)
  } catch {
    throw new Error('JSON 형식을 확인하세요. 이름과 문자열은 큰따옴표로 감싸세요.')
  }
  if (template === null || typeof template !== 'object' || typeof text !== 'string')
    throw new Error('요청 본문은 JSON 객체 { } 또는 배열 [ ]로 시작해야 합니다.')

  // JSON.parse checked the syntax. Walk the original tokens because JSON.parse
  // retains only the last occurrence of a duplicated property.
  const tokens = /"(?:\\.|[^"\\])*"|[{}\[\]]|[^\s,:{}\[\]"]+/g
  const leaves = []
  const spans = new Map()
  function visit(token, path) {
    const raw = token[0]
    if (raw === '{') {
      const names = new Set()
      for (let key = tokens.exec(text); key[0] !== '}'; key = tokens.exec(text)) {
        const name = JSON.parse(key[0])
        if (unsafe.has(name)) throw new Error('안전을 위해 사용할 수 없는 항목 이름입니다. ' + name)
        if (names.has(name)) throw new Error('같은 객체에 중복된 항목 이름이 있습니다. ' + name)
        names.add(name)
        visit(tokens.exec(text), [...path, name])
      }
    } else if (raw === '[') {
      let i = 0
      for (let item = tokens.exec(text); item[0] !== ']'; item = tokens.exec(text))
        visit(item, [...path, i++])
    } else {
      const value = JSON.parse(raw)
      const type = kind(value)
      if (type === 'number' && !Number.isFinite(value)) throw new Error('숫자가 너무 큽니다.')
      leaves.push({ path, type, value })
      spans.set(JSON.stringify(path), { type, start: token.index, end: tokens.lastIndex })
    }
  }
  visit(tokens.exec(text), [])
  sources.set(template, { text, spans })
  return { template, leaves }
}

export function renderParams(template, updates = []) {
  if (!sources.has(template)) template = parseParams(JSON.stringify(template)).template
  const { text, spans } = sources.get(template)
  const changes = new Map()
  for (const { path, value } of updates) {
    const span = Array.isArray(path) && spans.get(JSON.stringify(path))
    if (!span) throw new Error('바꿀 항목의 위치를 확인하세요.')
    if (kind(value) !== span.type || (span.type === 'number' && !Number.isFinite(value)))
      throw new Error('원래 항목과 같은 자료형의 값을 입력하세요.')
    if (changes.has(span)) throw new Error('같은 항목의 값을 두 번 지정했습니다.')
    changes.set(span, JSON.stringify(value))
  }
  let output = '',
    start = 0
  for (const span of spans.values()) {
    if (!changes.has(span)) continue
    output += text.slice(start, span.start) + changes.get(span)
    start = span.end
  }
  return output + text.slice(start)
}

// Whitespace-only formatting keeps large IDs, exponent notation and key order intact.
export function indentParams(text) {
  parseParams(text)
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
