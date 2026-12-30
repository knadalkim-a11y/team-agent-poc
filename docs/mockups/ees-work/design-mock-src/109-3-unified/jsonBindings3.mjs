import { parseParams, renderParams } from './paramDraft.js'

const examples = [
  { id: 'id', name: '예시 · ID', value: 'A-001' },
  { id: 'name', name: '예시 · 이름', value: '항목 A' },
  { id: 'count', name: '예시 · 건수', value: 3 },
  { id: 'index', name: '예시 · 순번', value: 1 },
  { id: 'enabled', name: '예시 · 사용 여부', value: true },
]

export function choicesFor(row) {
  return examples.filter((item) => typeof item.value === row.type)
}

function pathLabel(path) {
  return path
    .map((part, i) => {
      if (typeof part === 'number') return '[' + part + ']'
      if (!part || /[.[\]"\\\s]/u.test(part)) return '[' + JSON.stringify(part) + ']'
      return (i ? '.' : '') + part
    })
    .join('')
}

export function readBindings(text, previous = []) {
  const { template, leaves } = parseParams(text)
  const old = new Map(previous.map((row) => [row.id, row]))
  const rows = leaves.map((leaf) => {
    const id = JSON.stringify(leaf.path)
    const prev = old.get(id)
    const choices = choicesFor(leaf)
    const keep = prev?.type === leaf.type && choices.length > 0
    const source = keep && ['user', 'prior'].includes(prev.source) ? prev.source : 'fixed'
    const link = keep && choices.some((c) => c.id === prev.link) ? prev.link : (choices[0]?.id ?? '')
    return {
      ...leaf,
      id,
      label: pathLabel(leaf.path),
      source,
      link,
      ...(keep && prev.alias ? { alias: prev.alias } : {}),
    }
  })
  return { rows, template }
}

export function composeBindings({ rows, template }, inputs) {
  const updates = []
  const numbers = new Map()
  let numberIndex = 0
  for (const row of rows) {
    const { id, path, type, source, label } = row
    if (type === 'number') numberIndex++
    if (source === 'fixed') continue
    if (source === 'prior') {
      const choice = choicesFor(row).find((c) => c.id === row.link)
      if (!choice) throw new Error(label + ' 항목의 이전 작업 결과를 선택하세요.')
      updates.push({ path, value: choice.value })
      continue
    }
    if (inputs === undefined) continue
    const input = inputs[id]
    if (typeof input !== 'string') throw new Error(label + ' 항목의 값을 입력하세요.')
    if (type === 'string') {
      updates.push({ path, value: input })
    } else if (type === 'boolean') {
      const raw = input.trim()
      if (!['true', 'false'].includes(raw))
        throw new Error(label + ' 항목에 true 또는 false를 입력하세요.')
      updates.push({ path, value: raw === 'true' })
    } else if (type === 'number') {
      const raw = input.trim()
      if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw) || !Number.isFinite(Number(raw)))
        throw new Error(label + ' 항목에 올바른 숫자를 입력하세요.')
      numbers.set(numberIndex, raw)
    }
  }
  const text = renderParams(template, updates)
  if (!numbers.size) return text
  // Keep numeric literals exact, including integers beyond Number.MAX_SAFE_INTEGER.
  // The parser yields leaves in source order. Ignore quoted keys and string values.
  let i = 0
  return text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) =>
    token.startsWith('"') ? token : (numbers.get(++i) ?? token),
  )
}
