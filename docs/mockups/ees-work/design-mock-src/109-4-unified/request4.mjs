import {
  draft as initial,
  field,
  active,
  compile as prepare,
  inputList as priorInputList,
  group,
  body,
} from '../109-3-unified/request.mjs'

export * from '../109-3-unified/request.mjs'

export function draft(sample) {
  const d = initial(sample)
  if (!sample) {
    d.format = 'choose'
    d.multi[0].name = 'file'
  }
  return { ...d, choose: [], parameters: [] }
}

// Do not invent values for blank, optional parameters from the imported spec.
function included(f) {
  return !f.optional || f.source === 'user' || !!f.value.trim()
}
function filterDraft(d) {
  const selected = group(d)
  return { ...d, headers: d.headers.filter(included), [selected]: d[selected].filter(included) }
}
export function inputList(d) {
  return [...d.parameters.filter((f) => f.source === 'user'), ...priorInputList(filterDraft(d))]
}
export function compile(d, inputs) {
  const pending = active(d) === 'choose'
  const data = filterDraft(d)
  const extra = {}
  let url = d.url.trim()
  for (const f of d.parameters) {
    const value = (inputs && f.source === 'user' ? inputs[f.id] : f.value)?.trim()
    if (!value) {
      if (!f.optional) extra[f.id] = f.name + ' 값을 입력하세요.'
      continue
    }
    let encoded
    try {
      encoded = encodeURIComponent(value)
    } catch {
      extra[f.id] = '입력을 확인하세요.'
      continue
    }
    if (f.place === 'path') {
      const placeholder = '{' + f.name + '}'
      if (!url.includes(placeholder)) extra[f.id] = '주소에서 ' + placeholder + ' 위치를 확인하세요.'
      else if (value === '.' || value === '..') extra[f.id] = '다른 경로 값을 입력하세요.'
      else url = url.replaceAll(placeholder, encoded)
    } else url += (url.includes('?') ? '&' : '?') + encodeURIComponent(f.name) + '=' + encoded
  }
  const request = prepare({ ...data, url, format: pending ? 'none' : d.format }, inputs)
  if (pending) request.errors.body = '전송 방식을 고르세요. 본문이 필요 없으면 ‘바디 없음’을 선택하세요.'
  if (!pending && ['json', 'binary', 'text'].includes(active(d)) && !data[group(d)].length)
    return {
      ...prepare({ ...data, url, format: 'none' }, inputs),
      errors: { ...request.errors, ...extra },
    }
  if (!pending && ['multi', 'url'].includes(active(d)) && d[group(d)].length && !data[group(d)].length)
    delete request.errors.body
  if (!request.errors.url && /\{[^{}]+\}/.test(url) && !Object.keys(extra).length)
    request.errors.url = '주소에 남은 경로 변수를 확인하세요.'
  const missing = []
  for (const f of [...d.headers, ...body(d)]) {
    if (!request.errors[f.id] || f.value.trim() || !f.name.trim()) continue
    if (f.source === 'token') missing.push({ label: f.name, action: '토큰 선택' })
    else if (f.type === 'file') missing.push({ label: f.name, action: '시험 파일 선택' })
  }
  request.pending = missing
  Object.assign(request.errors, extra)
  return request
}

// The optional example supplies only missing multipart field names. Never replace data the user entered.
export const examples = [
  { type: 'json', name: 'params', value: '{}' },
  { type: 'text', name: 'timeoutSeconds', value: '60' },
]
export function missingExamples(rows) {
  return examples.filter(
    (item) => !rows.some((r) => r.name.trim().toLowerCase() === item.name.toLowerCase()),
  )
}
export function addExamples(rows) {
  return [...rows, ...missingExamples(rows).map((r) => field(r.type, r.name, r.value))]
}
