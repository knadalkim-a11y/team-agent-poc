import { renderJson109 } from './jsonBody109.js'
import { sendsNull } from '../../domain/connections/plan.js'
import { constraintIssue } from '../../domain/connections/inputs.js'
import { lessonResponse } from '../../domain/simulation/inspectionSamples.js'
import { validKey, protectedKey } from './parameters.js'
import { suggestFieldName } from './address.js'
import { meanings } from '../../domain/connections/methods.js'

// No network transport. An operation owns a method, an origin, a template and its contract.
// Request-specific values are intentionally separate from that contract.
export const domain101 = 'http://ems.example.test:8080'
export const method101 = Object.keys(meanings)
export const places101 = {
  path: '주소 안',
  query: '주소 뒤',
  body: '요청 본문',
  header: '요청 헤더',
  file: '첨부 파일',
}
export const types101 = {
  string: '문자',
  integer: '정수',
  number: '숫자',
  boolean: '예 / 아니요',
  date: '날짜',
  object: 'JSON 객체 · { }',
  array: 'JSON 목록 · [ ]',
}
const id = {
  name: 'eqId',
  label: '설비 ID',
  in: 'query',
  hint: '설비 명판에 적힌 관리 번호를 입력하세요.',
  example: 'EQ-0007',
  required: true,
  type: 'string',
}
export const lessons101 = {
  status: {
    method: 'GET',
    url: '/api/equipment/status',
    name: '설비 가동 상태 조회',
    title: '설비 상태 조회',
    description: '설비 한 대의 현재 상태와 알람 코드를 확인합니다.',
    inputs: [
      id,
      {
        name: 'line',
        label: '라인 코드',
        in: 'query',
        type: 'string',
        hint: '라인을 지정할 때만 입력하세요. 비워 두면 전체 라인에서 찾습니다.',
        example: 'A',
        required: false,
      },
    ],
    values: { eqId: 'EQ-0007' },
    labels: { eqId: '설비 ID', state: '가동 상태', alarmCode: '알람 코드', vibration: '진동값 (mm/s)' },
  },
  alarms: {
    method: 'GET',
    url: '/api/equipment/{eqId}/alarms',
    name: '설비 알람 이력 조회',
    title: '알람 이력 조회',
    description: '지정한 날짜 이후 설비에서 발생한 알람을 조회합니다.',
    inputs: [
      { ...id, in: 'path' },
      {
        name: 'from',
        label: '조회 시작일',
        type: 'date',
        in: 'query',
        hint: '이 날짜부터 조회합니다. 생략하면 최근 7일을 조회합니다.',
        example: '2026-04-01',
        required: false,
      },
    ],
    values: { eqId: 'EQ-0007', from: '2026-04-01' },
    labels: { date: '발생일', alarmCode: '알람 코드', message: '알람 내용' },
  },
  history: {
    method: 'POST',
    url: '/api/maintenance/search',
    name: '설비 보전 이력 검색',
    title: '보전 이력 검색',
    description: '설비 ID와 알람 코드로 조치 이력을 검색합니다. 기록을 변경하지 않습니다.',
    inputs: [
      { ...id, in: 'body' },
      {
        name: 'alarmCode',
        label: '알람 코드',
        type: 'string',
        in: 'body',
        hint: '설비 상태 조회에서 받은 코드입니다. 비우면 모든 조치를 찾습니다.',
        example: 'E104',
        required: false,
      },
    ],
    values: { eqId: 'EQ-0007', alarmCode: 'E104' },
    labels: {
      eqId: '설비 ID',
      date: '보전일',
      alarmCode: '알람 코드',
      action: '조치 내용',
      team: '담당 부서',
    },
  },
}
export function origin101(op) {
  if (op.origin101) return op.origin101
  return /^https?:\/\//i.test(op.url || '') ? new URL(op.url).origin : ''
}
export function definition101(op) {
  const path = op.url || op.path || ''
  return /^https?:\/\//i.test(path) || !op.origin101
    ? path
    : op.origin101 + (path.startsWith('/') ? '' : '/') + path
}
export function practice101(op) {
  if (!op.origin101) return false
  const host = new URL(op.origin101).hostname
  return host === 'example.test' || host.endsWith('.example.test')
}
export const filled101 = (x) => x != null && (typeof x === 'object' || String(x).trim() !== '')
export const structured101 = (p) => p.type === 'object' || p.type === 'array'
// The editor keeps incomplete JSON as text while typing. Only send a checked
// structured value to the probe. Never copy trial values into the contract.
function structuredValue(p, raw) {
  const value = parseJson101(typeof raw === 'string' ? raw : JSON.stringify(raw))
  if (Array.isArray(value) !== (p.type === 'array'))
    throw Error(types101[p.type] + ' 형식으로 입력하세요.')
  return value
}
const wireValue = (value) => (typeof value === 'string' ? value : JSON.stringify(value))

export const safe101 = (k) => validKey(k) && !k.split('.').some((x) => !validKey(x))
const keyOf = (k) => String(k).replace(/[-_]/g, '').toLowerCase()
const dictionary101 = {
  eqid: ['설비 ID', 'EQ-0007', '설비를 구분하는 관리 번호입니다.'],
  equipmentid: ['설비 ID', 'EQ-0007'],
  eqpid: ['설비 ID', 'EQ-0007'],
  deviceid: ['장치 ID', 'EQ-0007'],
  device: ['설비 ID', 'EQ-0007'],
  equipmentno: ['설비 번호', 'EQ-0007'],
  jigid: ['지그 ID', 'JG-001'],
  lotid: ['LOT ID', 'LOT-001'],
  line: ['라인 코드', 'A'],
  lineid: ['라인 ID', 'L01'],
  plantcd: ['공장 코드', 'P01'],
  id: ['ID', '1001'],
  alarmcode: ['알람 코드', 'E104'],
  code: ['코드', 'E104'],
  date: ['날짜', '2026-04-01'],
  from: ['시작일', '2026-04-01'],
  to: ['종료일', '2026-04-30'],
  page: ['페이지', '1'],
  size: ['건수', '20'],
  limit: ['조회 건수', '10'],
  keyword: ['검색어', '센서'],
  state: ['상태', '정상'],
}
export function suggest101(name) {
  const key = keyOf(name)
  const [label, example, hint] = Object.hasOwn(dictionary101, key) ? dictionary101[key] : []
  return { label: label || suggestFieldName(name) || name, example: example || '', hint: hint || '' }
}
export function parse101(raw, method = 'GET', previous) {
  raw = raw.trim()
  const prefix = raw.match(/^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s+/i)
  if (prefix) {
    method = prefix[1].toUpperCase()
    raw = raw.slice(prefix[0].length)
  }
  if (raw.length > 4096) throw Error('주소 길이를 4,096자 이내로 줄여 주세요.')
  if (
    !/^https?:\/\/[^/\s\\?#]+(?:[/?]|$)/i.test(raw) ||
    /[\s#\\]|(?:^|\/)\.\.?(?:[/?]|$)/.test(raw) ||
    !method101.includes(method)
  )
    throw Error('http:// 또는 https:// 로 시작하는 전체 주소를 확인하세요. 공백이나 #은 넣을 수 없어요.')
  let dest
  try {
    dest = new URL(raw)
  } catch {
    throw Error(
      '서버 이름과 포트 번호를 확인하세요. 예를 들어 http://ems.example.test:8080/api/status처럼 입력하세요.',
    )
  }
  if (dest.username || dest.password || raw.match(/^https?:\/\/[^/?]+@/i))
    throw Error('주소에서 계정과 비밀번호를 빼 주세요.')
  const url = dest.pathname
    .replace(/%7b/gi, '{')
    .replace(/%7d/gi, '}')
    .replace(/\/:([a-z_][\w-]*)(?=\/|$)/gi, '/{$1}')
  const pat = /\{([^{}]+)\}/g,
    params = [...url.matchAll(pat)].map((x) => x[1]),
    pairs = [...dest.searchParams]
  if (/[{}]/.test(url.replace(pat, '')))
    throw Error('주소에서 바꿀 값은 {eqId}처럼 이름을 중괄호로 감싸 주세요.')
  const all = [...params, ...pairs.map(([k]) => k)]
  if (all.length > 40) throw Error('요청에 필요한 값은 40개까지 넣을 수 있어요.')
  if (all.some((k) => !safe101(k)) || pairs.some(([, v]) => /^(?:bearer|basic)\s/i.test(v)))
    throw Error('비밀번호·인증 키는 제거하고 일반 조회 조건만 입력하세요. 이름에 공백은 쓸 수 없어요.')
  if (new Set(all).size !== all.length)
    throw Error('같은 이름이 두 번 나왔어요. 하나의 입력에 한 값만 지정하세요.')
  const same =
    previous && previous.method === method && previous.origin101 === dest.origin && previous.url === url
  const lesson = Object.keys(lessons101).find(
    (k) => dest.origin === domain101 && lessons101[k].method === method && lessons101[k].url === url,
  )
  const scenario = lessons101[lesson]
  const draft = !previous?.url && previous?.inputs?.length ? previous : null
  const prior = same ? previous.inputs : [...(scenario?.inputs || [])]
  // Rows entered before the address are real fields, not placeholder data.
  if (draft) {
    for (const p of draft.inputs) {
      if (p.in === 'body' && !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
        throw Error(
          '이 방식에는 본문을 보낼 수 없어요. 본문 항목의 위치를 바꾸거나 다른 방식을 선택하세요.',
        )
      const pos = prior.findIndex((item) => item.name === p.name)
      const next = params.includes(p.name) ? { ...p, in: 'path', required: true, undecided: false } : p
      if (pos === -1) prior.push(next)
      else prior[pos] = next
    }
  }
  const inputs = prior
    .filter((x) => x.in !== 'path' || params.includes(x.name))
    .map((x) => ({ ...x, source101: x.source101 || (scenario ? 'doc' : 'manual') }))
  const values = same || draft ? { ...previous.values } : {}
  for (const name of all) {
    const path = params.includes(name)
    const old = inputs.find((p) => p.name === name)
    if (old && old.in !== (path ? 'path' : 'query'))
      throw Error('주소와 본문에 같은 이름이 있습니다. 입력 위치를 확인하세요.')
    if (!old)
      inputs.push({
        name,
        ...suggest101(name),
        type: 'string',
        in: path ? 'path' : 'query',
        required: path,
        source101: path ? 'path' : 'inferred',
        undecided: !path,
      })
  }
  if (inputs.length > 40) throw Error('요청에 필요한 값은 40개까지 넣을 수 있어요.')
  for (const [k, v] of pairs) values[k] = /^(?:\{[^{}]+\}|:[\w-]+)$/.test(v) ? '' : v
  return {
    method,
    url,
    origin101: dest.origin,
    inputs,
    values,
    name: same ? previous.name : scenario?.name || '',
    purpose: same ? previous.purpose : scenario?.description || '',
    lesson101: lesson || '',
    http101: true,
    read101: same
      ? previous.read101
      : method === 'GET' || !!scenario || ['HEAD', 'OPTIONS'].includes(method),
  }
}
export function lesson101(key) {
  const item = lessons101[key]
  const result = parse101(domain101 + item.url, item.method)
  return { ...result, values: { ...item.values } }
}
export function includesValue(p, value) {
  return filled101(value) || sendsNull(p, value)
}
export function valueError101(p, value, op) {
  if (p.wireError102) return p.wireError102
  if (typeof p.label === 'string' && !p.label.trim()) return '업무에 보일 이름을 입력하세요.'
  if (value === null && includesValue(p, value)) return ''
  if (
    !filled101(value) &&
    p.required_with_body &&
    op?.inputs.some((i) => i.in === 'body' && includesValue(i, op.values[i.name]))
  )
    return '다른 본문 항목을 보낼 때 이 값이 필요합니다.'
  if (!filled101(value))
    return p.required
      ? '필수 값입니다. ' + (p.example ? '예시 ' + p.example + '을 넣어 보세요.' : '값을 입력해 주세요.')
      : ''
  if (structured101(p)) {
    try {
      return constraintIssue(p, structuredValue(p, value))
    } catch (error) {
      return error.message
    }
  }
  if (typeof value === 'object') return '값의 형식을 확인하세요.'
  if (String(value).length > 350) return '값을 350자 이내로 입력하세요.'
  if (p.type === 'integer' && (!/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))))
    return '소수점이 없는 정수를 입력하세요.'
  if (p.type === 'number' && (!Number.isFinite(Number(value)) || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)))
    return '숫자를 입력하세요.'
  if (p.type === 'boolean' && !['true', 'false'].includes(String(value)))
    return '예 또는 아니요를 선택하세요.'
  if (
    p.type === 'date' &&
    (!/^\d{4}-\d\d-\d\d$/.test(value) ||
      isNaN(new Date(value).getTime()) ||
      new Date(value).toISOString().slice(0, 10) !== value)
  )
    return '날짜를 연-월-일 형식으로 입력하세요.'
  if (p.enum?.length && !p.enum.map(String).includes(String(value)))
    return '목록에서 허용한 값을 선택하세요.'
  if (p.source101 === 'doc' && (p.lessonKey102 || p.name) === 'eqId' && !/^EQ-\d{4}$/i.test(value))
    return 'EQ- 뒤에 숫자 네 자리를 넣으세요. 예시 EQ-0007'
  if (p.source101 === 'doc' && (p.lessonKey102 || p.name) === 'line' && !/^[AB]$/i.test(value))
    return '라인 코드는 A 또는 B입니다.'
  if (p.source101 === 'doc' && (p.lessonKey102 || p.name) === 'alarmCode' && !/^[a-z]\d{3}$/i.test(value))
    return '문자 한 자리와 숫자 세 자리를 입력하세요. 예시 E104'
  if (p.in === 'header' && /[\r\n]/.test(value)) return '헤더에는 한 줄만 입력하세요.'
  return constraintIssue(p, ['integer', 'number'].includes(p.type) ? Number(value) : value)
}
export function base64Text114(value) {
  if (typeof value !== 'string') return value
  const bytes = new TextEncoder().encode(value)
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

// Only the preview is encoded here. Probe arguments stay as logical values
// until the server serializes the request and checks the destination.
function previewBody114(settings, wire, inputs) {
  const body = JSON.parse(renderJson109(settings, wire))
  for (const b of settings.bindings || []) {
    if (Object.hasOwn(wire, b.input) || !inputs.some((p) => p.name === b.input && p.required === false))
      continue
    const last = b.path.at(-1)
    const parent = b.path.slice(0, -1).reduce((v, k) => v?.[k], body)
    if (typeof last === 'string' && parent && Object.hasOwn(parent, last)) delete parent[last]
  }
  return body
}
export function request101(op, values = {}, safe = false) {
  let url = definition101(op)
  const settings = op.request_settings
  let body = settings && Object.hasOwn(settings, 'body') ? structuredClone(settings.body) : {}
  const headers = Object.fromEntries((settings?.extra || []).map(({ key, value }) => [key, value])),
    args = {},
    wire = {},
    query = new URLSearchParams()
  for (const p of op.inputs || []) {
    const k = p.wire_name || p.name,
      raw = values[p.name]
    if (!includesValue(p, raw) || !safe101(k) || !safe101(p.name) || p.in === 'file') continue
    let val = raw
    if (raw === null) {
      val = null
    } else if (structured101(p)) {
      if (safe) continue
      try {
        val = structuredValue(p, raw)
      } catch {
        // The field displays the error and blocks probing until it is fixed.
        continue
      }
    } else {
      if (typeof raw === 'object' || (safe && String(raw).length > 96)) continue
      if (['number', 'integer'].includes(p.type) && Number.isFinite(Number(raw))) val = Number(raw)
      if (p.type === 'boolean' && ['true', 'false'].includes(String(raw))) val = String(raw) === 'true'
    }
    args[p.name] = val
    if (p.base64) val = Array.isArray(val) ? val.map(base64Text114) : base64Text114(val)
    wire[p.name] = val
    if (
      p.in === 'body' &&
      (settings?.json ||
        settings?.text_input === p.name ||
        settings?.form?.some(
          (row) => row.input === p.name || row.bindings?.some((b) => b.input === p.name),
        ))
    )
      continue
    if (p.in === 'path') url = url.replaceAll('{' + k + '}', encodeURIComponent(wireValue(val)))
    else if (p.in === 'body' && p.whole_body) body = val
    else if (p.in === 'body') {
      if (!body || typeof body !== 'object' || Array.isArray(body)) continue
      const parts = p.body_path || k.split('.')
      let target = body
      for (const segment of parts.slice(0, -1)) {
        if (!Object.hasOwn(target, segment)) target[segment] = {}
        if (!target[segment] || typeof target[segment] !== 'object') {
          target = null
          break
        }
        target = target[segment]
      }
      if (target) target[parts.at(-1)] = val
    } else if (p.in === 'header') headers[k] = structured101(p) ? wireValue(val) : val
    else if (settings && url.includes('{' + k + '}')) {
      url = url.replaceAll('{' + k + '}', encodeURIComponent(wireValue(val)))
    } else for (const item of Array.isArray(val) ? val : [val]) query.append(k, wireValue(item))
  }
  return {
    url: url + (query.size ? (url.includes('?') ? '&' : '?') + query.toString() : ''),
    body:
      settings?.body_type === 'text'
        ? settings.text_input
          ? wire[settings.text_input]
          : settings.text
        : settings?.json
          ? previewBody114(settings, wire, op.inputs || [])
          : body,
    ...(settings?.form
      ? {
          form: settings.form.map((f) => ({
            key: f.key,
            value: f.json ? renderJson109(f, wire) : f.input ? wire[f.input] : f.value,
            ...(f.part ? { part: true } : {}),
          })),
        }
      : {}),
    headers,
    args,
  }
}
export function parseJson101(text, request = false) {
  if (!text?.trim()) throw Error('가상의 JSON 예시를 붙여 넣어 주세요.')
  if (text.length > 60000) throw Error('60,000자까지 읽을 수 있어요.')
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw Error('JSON 형식을 확인하세요. 이름과 문자 값은 큰따옴표로 감싸 주세요.')
  }
  if (!data || typeof data !== 'object' || (request && Array.isArray(data)))
    throw Error(
      request
        ? '요청 본문은 { }로 시작하는 객체를 넣으세요.'
        : '응답은 여러 건의 목록 또는 객체를 넣어 주세요.',
    )
  function check(x, d = 0) {
    if (d > 10) throw Error('중첩이 너무 깊습니다. 예시를 10단계 이내로 줄여 주세요.')
    if (x && typeof x === 'object')
      for (const [k, v] of Object.entries(x)) {
        if (!safe101(k) || protectedKey.test(k))
          throw Error('인증 정보와 비밀번호를 제외한 가상의 데이터만 넣어 주세요.')
        if (request && Array.isArray(v))
          throw Error(
            k +
              ' 항목이 목록입니다. 한 단계 안의 값은 문자, 숫자, 참·거짓 또는 객체로 넣어 주세요. 요청 목록은 지원하지 않습니다.',
          )
        if (request && (v === null || (typeof v === 'object' && !Object.keys(v).length)))
          throw Error(k + ' 값이 비어 있어요. 예시 값을 넣거나 사용하지 않는 항목을 지워 주세요.')
        if (request && k.includes('.'))
          throw Error('본문 이름에 점이 들어 있어요. 중첩 구조는 JSON 객체로 넣어 주세요.')
        check(v, d + 1)
      }
  }
  check(data)
  return data
}
export function fromBody101(form, text) {
  const obj = parseJson101(text, true)
  const inputs = form.inputs.filter((x) => x.in !== 'body')
  const values = Object.fromEntries(inputs.map((x) => [x.name, form.values[x.name] ?? '']))
  if (!Object.keys(obj).length) throw Error('요청 본문에 입력 이름과 값을 하나 이상 넣으세요.')
  function leaves(x, trail = []) {
    return Object.entries(x).flatMap(([k, v]) =>
      typeof v === 'object' ? leaves(v, [...trail, k]) : [[[...trail, k].join('.'), v]],
    )
  }
  for (const [k, v] of leaves(obj)) {
    if (inputs.some((x) => x.name === k))
      throw Error('같은 이름이 주소나 헤더에 있습니다. 서로 다른 이름을 사용하세요.')
    const old = form.inputs.find((p) => p.name === k && p.in === 'body')
    const nested105 = k.includes('.')
    inputs.push(
      old
        ? { ...old, nested105 }
        : {
            name: k,
            nested105,
            ...suggest101(k.split('.').at(-1)),
            type: typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v,
            in: 'body',
            required: false,
            source101: 'body',
            undecided: true,
          },
    )
    values[k] = v
  }
  if (inputs.length > 40) throw Error('입력은 40개까지 지원합니다.')
  return { ...form, inputs, values }
}
export function answer101(op, values) {
  for (const p of op.inputs || []) {
    const err = valueError101(p, values[p.name])
    if (err) throw Error((p.label || p.name) + ' · ' + err)
  }
  return lessonResponse(op, values)
}

export function wireIssue102(inputs, index, key) {
  if (!safe101(key)) return '공백이나 인증 정보 없이 API 문서에 나온 이름을 입력하세요.'
  if (inputs.some((item, i) => i !== index && item.name === key)) return '이미 사용 중인 요청 이름입니다.'
  if (
    inputs[index]?.in === 'body' &&
    inputs.some(
      (item, i) =>
        i !== index &&
        item.in === 'body' &&
        ((item.nested105 && item.name.startsWith(key + '.')) ||
          (inputs[index].nested105 && key.startsWith(item.name + '.'))),
    )
  )
    return '다른 항목과 본문 경로가 겹칩니다. 이름을 확인하세요.'
  return ''
}
export function renameParam102(op, index, key) {
  const inputs = op.inputs.slice(),
    before = inputs[index]
  const { wireDraft102, wireError102, ...p } = before
  const error = wireIssue102(inputs, index, key)
  if (error) {
    inputs[index] = { ...p, wireDraft102: key, wireError102: error }
    return { ...op, inputs }
  }
  const values = { ...op.values }
  if (key !== p.name && Object.hasOwn(values, p.name)) {
    values[key] = values[p.name]
    delete values[p.name]
  }
  const url =
    p.in === 'path' ? op.url.replace('{' + (p.wire_name || p.name) + '}', '{' + key + '}') : op.url
  inputs[index] = {
    ...p,
    name: key,
    wire_name: key,
    ...(op.lesson101 ? { lessonKey102: p.lessonKey102 || p.name } : {}),
  }
  return { ...op, url, inputs, values }
}
