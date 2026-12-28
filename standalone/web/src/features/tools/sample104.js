// A small, typed response grid for a new contract. Preserve nested, sparse and
// mixed-type JSON as supplied. Never flatten it or discard its other branches.
import { parseJson101, safe101 } from './http101.js'
export const blankResult = (size = 1) => ({
  key: '',
  label: '',
  type: 'string',
  values: Array(size).fill(''),
})
export function fromResponse(text, fields = []) {
  if (!text?.trim()) return { items: [blankResult()], list: false }
  try {
    const sample = parseJson101(text)
    const list = Array.isArray(sample)
    const records = list ? sample : [sample]
    if (
      !records.length ||
      records.length > 20 ||
      records.some((r) => !r || Array.isArray(r) || typeof r !== 'object')
    )
      return null
    const keys = Object.keys(records[0])
    if (
      !keys.length ||
      keys.length > 100 ||
      keys.some((k) => k.includes('.') || !safe101(k)) ||
      records.some((r) => keys.length !== Object.keys(r).length || keys.some((k) => !Object.hasOwn(r, k)))
    )
      return null
    const items = keys.map((key) => {
      const type = typeof records[0][key]
      if (
        !['string', 'number', 'boolean'].includes(type) ||
        records.some((r) => typeof r[key] !== type || String(r[key]).trim() === '')
      )
        throw Error('preserve')
      const field = fields.find((x) => x.path === key || x.path === '$[].' + key)
      return { key, type, label: field?.label || '', values: records.map((r) => String(r[key])) }
    })
    return { items, list }
  } catch {
    return null
  }
}
export function responseDraft(d) {
  if (!d) return { issue: '응답 데이터를 확인해 주세요.' }
  const keys = new Set(),
    display = new Set(),
    labels = new Map()
  const records = Array.from({ length: d.items[0].values.length }, () => Object.create(null))
  for (let i = 0; i < d.items.length; i++) {
    const item = d.items[i]
    const key = item.key.trim()
    const name = item.label.trim() || key
    const err = (message, j) => ({ issue: message, i, j })
    if (!safe101(key) || key.includes('.'))
      return err(i + 1 + '번째 응답 항목에 문서의 이름을 적어 주세요. 인증 정보는 제외하세요.')
    if (keys.has(key)) return err('응답 항목 이름이 겹쳐요. ' + key + ' 중 하나를 바꿔 주세요.')
    if (display.has(name)) return err('업무에 보일 이름을 서로 다르게 지정해 주세요.')
    keys.add(key)
    display.add(name)
    labels.set(key, name)
    for (let j = 0; j < records.length; j++) {
      const value = item.values[j]
      const hint = name + (records.length > 1 ? ' ' + (j + 1) + '번' : '')
      if (value == null || !String(value).trim()) return err(hint + ' 시험값을 넣어 주세요.', j)
      if (item.type === 'number' && !Number.isFinite(Number(value)))
        return err(hint + ' 시험값은 숫자여야 해요.', j)
      if (item.type === 'boolean' && !['true', 'false'].includes(value))
        return err(hint + ' 시험값으로 참 또는 거짓을 선택해 주세요.', j)
      records[j][key] =
        item.type === 'boolean' ? value === 'true' : item.type === 'number' ? Number(value) : value
    }
  }
  const text = JSON.stringify(d.list || records.length > 1 ? records : records[0], null, 2)
  return { text, labels }
}
