import { isFile, visible, savedTool } from '../115-2-unified/model'
import { withTitles } from './titles'

export const canFix = (r) => !isFile(r) && !r.array
export const useOf = (r) =>
  r.usage === 'fixed' && canFix(r) ? 'fixed' : r.usage === 'omit' && !r.required ? 'omit' : 'input'
export const selected = (r) => r.include ?? isFile(r)
export const labelOf = (r) => (r.label || '').trim()
export function configure(tool, text) {
  const next = withTitles(tool, text)
  const rename = (r) => ({ ...r, label: r.label === r.key ? '' : r.label || '' })
  return {
    ...next,
    rows: next.rows.map((r) => ({ ...rename(r), usage: r.required ? 'input' : 'omit' })),
    outputs: next.outputs.map((r) => ({ ...rename(r), include: isFile(r) })),
  }
}

export function selection(d) {
  const item = (r) => ({
    label: labelOf(r),
    type: r.type,
    ext: r.ext,
    required: r.required,
    array: r.array,
  })
  return {
    inputs: visible(d)
      .filter((r) => useOf(r) === 'input')
      .map(item),
    outputs: d.outputs.filter(selected).map(item),
  }
}
// The wire request stays keyed by the API schema. The response keeps all fields.
export function forCall(d) {
  return {
    ...d,
    rows: visible(d)
      .filter((r) => useOf(r) !== 'omit')
      .map((r) => (useOf(r) === 'fixed' ? { ...r, value: r.constant || '' } : r)),
  }
}
export function checkWorkflow(d) {
  const errors = new Map()
  for (const out of [false, true]) {
    const rows = out ? d.outputs : visible(d)
    const names = new Map()
    for (const r of rows) {
      if (out ? !selected(r) : useOf(r) !== 'input') continue
      const name = labelOf(r)
      if (!name) errors.set(r, '표시 이름을 입력하세요.')
      else if (names.has(name)) {
        errors.set(r, '같은 이름이 있습니다.')
        errors.set(names.get(name), '같은 이름이 있습니다.')
      } else names.set(name, r)
    }
  }
  for (const r of visible(d)) {
    if (useOf(r) !== 'fixed') continue
    const v = (r.constant || '').trim()
    if (!v) errors.set(r, '사용할 고정값을 입력하세요.')
    else if (
      (r.type === 'integer' && !Number.isInteger(Number(v))) ||
      (r.type === 'number' && !Number.isFinite(Number(v)))
    )
      errors.set(r, '고정값의 숫자 형식을 확인하세요.')
    else if (r.type === 'boolean' && !['true', 'false'].includes(v))
      errors.set(r, '참 또는 거짓을 선택하세요.')
  }
  return errors
}
export function storeTool(d, id) {
  const tool = savedTool(d, id)
  const clean = (r) => {
    const { constant, ...rest } = r
    return {
      ...rest,
      label: labelOf(r),
      ...(useOf(r) === 'fixed' ? { constant } : {}),
      value: '',
      files: [],
    }
  }
  return { ...tool, rows: tool.rows.map(clean), outputs: tool.outputs.map(clean) }
}
export function keepSettings(d, before) {
  const old = visible(before)
  return {
    ...d,
    rows: d.rows.map((r) => {
      const prior = old.find((v) => v.key === r.key && v.type === r.type)
      return prior ? { ...r, label: prior.label, usage: prior.usage, constant: prior.constant } : r
    }),
  }
}
