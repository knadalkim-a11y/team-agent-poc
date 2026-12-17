// Index each published API once. A use always points to an existing position
// in one procedure, including its own completion rule and input bindings.
import { APIS } from '../model/model.js'
import { knowledge as k } from '../knowledge.js'
import { normalizeSearch, rolesOf } from '../model/business.js'
import { categories } from '../model/plant.js'

export const toolTabs = [
  { id: 'info', name: '기본 정보' },
  { id: 'fields', name: '입출력 명세' },
  { id: 'uses', name: '사용처' },
  {id:'impact',name:'영향 분석'}, { id: 'test', name: '테스트' },
]
const priority = [
  'alarm',
  'equipment',
  'ems1_assets_3_readings',
  'history',
  'guide',
  'shared_shift',
  'pm',
  'sensor',
  'criteria',
  'state',
]
const rank = (id) => (priority.includes(id) ? priority.indexOf(id) : priority.length)
const searchKeys = (v) => v.map(normalizeSearch)
const positionIndex = new Map()
const apiKeys = new Map()
export const apiIndex = Object.create(null)
export const catalogue = Object.entries(APIS)
  .map(([id, operation]) => {
    const uses = k.byApi[id].flatMap((t) => t.uses)
    const pids = [...new Set(uses.map((u) => u.proc.id))]
    const entry = { ...operation, id, operation, uses, pids }
    apiIndex[id] = entry
    apiKeys.set(
      id,
      searchKeys([
        id,
        operation.name,
        operation.path,
        operation.service,
        operation.method,
        ...[operation.inputs, operation.outputs].flatMap((fields) =>
          Object.entries(fields).flatMap(([key, f]) => [key, f.name]),
        ),
      ]),
    )
    for (const p of uses) {
      const roles = rolesOf(p.proc)
      positionIndex.set(p.key, {
        topics: roles.map((r) => r.id),
        keys: searchKeys([
          p.job.name,
          p.job.no,
          p.job.stageName,
          p.proc.system,
          p.proc.name,
          k.tasks[p.tid].name,
          categories[p.proc.category].name,
          ...roles.map((r) => r.name),
        ]),
      })
    }
    return entry
  })
  .sort((a, b) => rank(a.id) - rank(b.id))
export const services = [...new Set(catalogue.map((a) => a.service))]
  .sort((a, b) => a.localeCompare(b, 'ko'))
  .map((name) => ({ id: name, name }))
export function toolAt(api = 'alarm', pid = '', jid = '') {
  const entry = apiIndex[api] || apiIndex.alarm
  const place =
    entry.uses.find((p) => p.proc.id === pid && p.job.id === jid) ||
    entry.uses.find((p) => p.proc.id === pid) ||
    entry.uses[0]
  return { entry, place }
}
export function toolRoute(api = 'alarm', tab = 'uses', pid = '', jid = '') {
  const { entry, place } = toolAt(api, pid, jid)
  return ['tools', entry.id, toolTabs.some((t) => t.id === tab) ? tab : 'uses', place.proc.id, place.job.id]
}

export const allTools = {
  query: '',
  purpose: '',
  system: '',
  subject: '',
  service: '',
  pinned: false,
  sort: 'default',
}
const includes = (words, q) => words.some((word) => word.includes(q))
export function findApis(params = allTools, pins = []) {
  const { query, purpose, system, subject, service, pinned, sort } = params
  const q = normalizeSearch(query)
  const found = []
  for (const entry of catalogue) {
    if ((pinned && !pins.includes(entry.id)) || (service && service !== entry.service)) continue
    const apiMatch = !q || includes(apiKeys.get(entry.id), q)
    const matches = entry.uses.filter((p) => {
      const index = positionIndex.get(p.key)
      return (
        (!purpose || p.proc.category === purpose) &&
        (!system || p.proc.system === system) &&
        (!subject || index.topics.includes(subject)) &&
        (apiMatch || includes(index.keys, q))
      )
    })
    if (matches.length) found.push({ entry, matches, apiMatch })
  }
  return found.sort((a, b) =>
    sort === 'name'
      ? a.entry.name.localeCompare(b.entry.name, 'ko')
      : sort === 'count'
        ? b.entry.uses.length - a.entry.uses.length
        : Number(b.apiMatch) - Number(a.apiMatch),
  )
}

export function exampleInputs(operation) {
  return Object.fromEntries(Object.entries(operation.inputs).map(([key, f]) => [key, f.example]))
}
// Preview the form of a request and a fixed example payload. Never construct
// a network request or replace procedure bindings with the edited examples.
export function previewRequest(operation, values) {
  const errors = {}
  const request = {}
  for (const [key, field] of Object.entries(operation.inputs)) {
    const raw = String(values[key] ?? '').trim()
    if (!raw) errors[key] = field.name + ' 값을 입력하세요.'
    else if (
      field.type !== 'string' &&
      (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw)))
    )
      errors[key] = field.name + '에 숫자를 입력하세요.'
    else request[key] = field.type === 'string' ? raw : Number(raw)
  }
  if (Object.keys(errors).length) return { errors }
  const response = Object.fromEntries(
    Object.entries(operation.outputs).map(([key, f]) => [
      key,
      f.type === 'string' ? f.example : Number(f.example),
    ]),
  )
  return { errors, request, response }
}
