import { fileFormats } from '../../domain/connections/fileInputs.js'
import { source114, requestRows114, responseRows114, workflowRows114, types114 } from './registry114.js'
import { format109 } from './bodyDraft109.js'
import { ruleKey } from './responseFiles113.js'

export const titleOf = (r) =>
  types114[r.type] || fileFormats[r.type] || (r.file ? '파일' : r.type === 'object' ? '객체' : r.type)
export const isInput = (r) => ['user', 'prior', 'file'].includes(source114(r))
export const included = (r) =>
  r.include !== false && !r.input?.workflow_hidden && !r.rule?.workflow_hidden
export const sendLabel = (d, r) =>
  r.file
    ? d.mode === 'json'
      ? 'Base64 전송'
      : d.mode === 'binary'
        ? '파일 원본'
        : '원본 첨부'
    : '문자 Base64'
export const receiveLabel = (r) => (r.file ? (r.base64 ? 'Base64 복원' : '파일 원본') : 'Base64 → 문자')
export const formatLabel = (d) =>
  ({
    binary: '파일 원본만',
    json: d.bodyType === 'jsonfile' ? 'JSON · Base64' : 'JSON',
    multi: '파일 첨부',
    url: '폼',
    text: '텍스트',
    none: '전송 형식',
  })[d.mode] || '전송 형식'

export function describe115(draft, info, result, files = []) {
  let request = [],
    error = ''
  try {
    request = requestRows114(draft, info)
  } catch (e) {
    error = e.message
  }
  const response = responseRows114(draft, result)
    .map((r) =>
      r.file ? { ...r, received: files.filter((f) => ruleKey(f.rule) === ruleKey(r.rule)) } : r,
    )
    .sort((a, b) => Number(!!b.file) - Number(!!a.file))
  // Keep the original row identities for the registry patch functions.
  const selected = { inputs: workflowRows114(request), outputs: response.filter(included) }
  const problems = new Map()
  for (const rows of [request.filter(isInput), selected.outputs]) {
    const names = new Map()
    for (const row of rows) {
      const name = row.label?.trim()
      if (!name) problems.set(row, '표시 이름을 입력하세요.')
      else if (names.has(name) && !row.groupedFile) {
        problems.set(row, '같은 표시 이름이 있습니다.')
        problems.set(names.get(name), '같은 표시 이름이 있습니다.')
      } else names.set(name, row)
    }
  }
  return { request, response, selected, problems, error }
}

export function trialResult(result, r) {
  const path = r.key
  if (!result || result.preview) return ''
  const raw = result.inspection?.response ?? result.raw
  let value = raw
  if (path !== '$')
    for (const name of path.split('.')) {
      if (name === '$[]') {
        value = value?.[0]
        continue
      }
      const k = name.replace(/\[\]$/, '')
      if (value == null || !Object.hasOwn(value, k)) {
        value = undefined
        break
      }
      value = value[k]
      if (name.endsWith('[]')) value = value?.[0]
    }
  if (value === undefined) value = result.rows?.[0]?.[path]
  if (value === undefined) return ''
  return (typeof value === 'string' ? value : JSON.stringify(value)).slice(0, 240)
}

const modes = {
  file: '작업 입력',
  user: '작업 입력',
  prior: '이전 작업 결과',
  fixed: '고정값',
  omit: '전송 안 함',
}
export function review115(before, after, old, draft, oldTitle, title) {
  const diff = []
  function add(what, a, b) {
    if (a !== b) diff.push([what, a || '없음', b || '없음'])
  }
  add('도구 이름', oldTitle, title.trim())
  add('요청 방식', old.method, draft.method)
  add('API 주소', old.raw, draft.raw)
  add('전송 형식', format109(old.bodyType), format109(draft.bodyType))
  for (const side of ['request', 'response']) {
    const out = side === 'response'
    const section = out ? '응답' : '요청'
    const key = (r, i) => [r.location, r.key, i].join('/')
    function rows(items) {
      const counts = new Map()
      return new Map(
        items.map((r) => {
          const n = counts.get(r.key) || 0
          counts.set(r.key, n + 1)
          return [key(r, n), r]
        }),
      )
    }
    const a = rows(before[side]),
      b = rows(after[side])
    for (const [k, r] of a) {
      const next = b.get(k)
      if (!next) {
        add(section + ' 삭제', r.label || r.key, '삭제')
        continue
      }
      const id = next.label || next.key
      add(section + ' · ' + r.key, r.label, next.label)
      const description = (row) =>
        [
          titleOf(row),
          row.required ? '필수' : '선택',
          row.array ? '배열' : '',
          row.base64 ? 'Base64' : '',
          row.fileObject ? '파일 객체' : '',
          row.nameKey,
        ]
          .filter(Boolean)
          .join(' · ')
      add(id + ' 형식', description(r), description(next))
      if (out) add(id + ' 산출물', included(r) ? '표시' : '숨김', included(next) ? '표시' : '숨김')
      else {
        add(id + ' 사용 방식', modes[source114(r)], modes[source114(next)])
        if (source114(next) === 'fixed' && source114(r) === 'fixed' && next.value !== r.value)
          add(id + ' 고정값', '기존 값', '변경됨')
      }
    }
    for (const [k, r] of b) if (!a.has(k)) add(section + ' 추가', '', r.label || r.key)
  }
  return diff
}
