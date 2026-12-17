import {scopeOf} from '../scopes.js'
// #58 only. A catalogue branch, a role and an input binding are distinct facts.
// The #56 fixtures declare one pair of named tools per item. Use BOTH IDs as
// the join for this fixture, never procedure order, title text or an API path.
import { AREAS } from '../model/model.js'
import { categories } from '../model/plant.js'
import { knowledge as k } from '../knowledge.js'
import { rolesOf, topics, normalizeSearch, lookupJob } from '../model/business.js'

export const purposes = Object.values(categories)
export const inOrder = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const purposeOrder = (a, b) => purposes.indexOf(categories[a]) - purposes.indexOf(categories[b])
export const byGoal = (rows) =>
  purposes
    .map((goal) => ({
      ...goal,
      rows: rows.filter((row) => (row.proc || row).category === goal.id),
    }))
    .filter((goal) => goal.rows.length)

export function makeSection(area, procedures, index = k) {
  const items = area.subjects.map((name, i) => ({
    id: area.id + '_assets_' + (i + 1),
    name,
    number: i + 1,
    rows: [],
  }))
  if (area.core)
    items.unshift({
      id: area.id + '_common',
      number: 0,
      name: area.id === 'ems1' ? '공통 점검' : '영역 공통',
      rows: [],
    })
  const forProc = Object.create(null)
  const rows = procedures.filter((p) => p.area === area.id).sort(inOrder)
  for (const p of rows) {
    const found=items.filter(t=>t.id===scopeOf.get(p.id))
    if (found.length !== 1 || forProc[p.id]) throw Error('Check fixture scope for ' + p.id)
    found[0].rows.push(p)
    forProc[p.id] = found[0]
  }
  for (const item of items) item.groups = byGoal(item.rows)
  const entry =
    rows.find((p) => p.id === 'work009') ||
    items.find((t) => t.number)?.rows.find((p) => p.category === 'ops') ||
    rows[0]
  return { area, items, rows, forProc, entry }
}
export const sections = Object.fromEntries(
  Object.values(AREAS).map((a) => [a.id, makeSection(a, k.procedures)]),
)

export function branchFor(section, pid) {
  const proc = section.forProc[pid] ? k.procs[pid] : section.entry
  const item = section.forProc[proc.id]
  const group = item.groups.find((g) => g.id === proc.category)
  return { proc, item, group }
}
export function inItem(item, current) {
  if (item.rows.includes(current)) return current
  return (
    item.rows.find((p) => p.category === current.category) ||
    item.rows.find((p) => p.category === 'ops') ||
    item.rows[0]
  )
}
export function findProcedures(rows, query) {
  const q = normalizeSearch(query)
  if (!q) return rows
  return rows
    .flatMap((row) => {
      const { proc: p, role } = row
      const section = sections[p.area]
      if (
        [
          p.name,
          role,
          p.system,
          section.area.name,
          section.forProc[p.id].name,
          categories[p.category].name,
        ].some((x) => normalizeSearch(x).includes(q))
      )
        return [row]
      const hit = role && lookupJob(k, p, q)
      return hit ? [{ ...row, match: hit.job }] : []
    })
    .sort((a, b) => Number(!!a.match) - Number(!!b.match))
}

export function areaRoute(id, pid, display) {
  if (!Object.hasOwn(sections, id)) return ['atlas', 'all']
  const selected = sections[id].forProc[pid] ? pid : display === 'grid' ? sections[id].entry.id : ''
  return ['atlas', id, selected, display === 'grid' ? 'grid' : ''].filter(Boolean)
}

const samples = ['shift', 'transfer', 'incident', 'anomaly', 'production', 'quality', 'regular', 'analysis']
const indexSample = (p) => (samples.includes(p.id) ? samples.indexOf(p.id) : samples.length)
export const families = Object.values(topics).map((topic) => {
  const rows = k.procedures
    .flatMap((proc) =>
      rolesOf(proc)
        .filter((r) => r.id === topic.id)
        .map((r) => ({ proc, role: r.role })),
    )
    .sort((a, b) => indexSample(a.proc) - indexSample(b.proc) || inOrder(a.proc, b.proc))
  return { ...topic, rows, groups: byGoal(rows) }
})
export function familyFor(id) {
  return families.find((t) => t.id === id) || families[0]
}
export function roleFor(family, pid) {
  return family.rows.find((r) => r.proc.id === pid) || family.rows[0]
}
export function topicRoute(id, pid) {
  const family = familyFor(id)
  return ['subjects', family.id, family.rows.some((r) => r.proc.id === pid) ? pid : null].filter(Boolean)
}

// Counts of distinct procedures and of individual uses need not agree.
const pins = [
  'alarm',
  'equipment',
  'ems1_assets_3_readings',
  'history',
  'guide',
  'shared_shift',
  'pm',
  'watchAlarm',
  'state',
  'criteria',
]
const rank = (id) => (pins.includes(id) ? pins.indexOf(id) : pins.length)
export const tasks = [...k.list].sort((a, b) => rank(a.id) - rank(b.id))
export const filters = [
  { id: 'shared', name: '여러 절차에서 사용', test: (t) => t.pids.length > 1 },
  { id: 'repeat', name: '한 절차 안에서 반복', test: (t) => t.pids.length === 1 && t.uses.length > 1 },
  { id: 'unique', name: '한 곳에서 사용', test: (t) => t.uses.length === 1 },
  { id: 'separate', name: '별도 완료 기준', test: (t) => !t.base },
  { id: 'all', name: '전체 작업', test: () => true },
].map((f) => ({ ...f, name: f.name + ' · ' + tasks.filter(f.test).length }))
const words = new Map(
  tasks.map((t) => [t.id, normalizeSearch(t.search + ' ' + t.uses.map((u) => u.proc.name).join(' '))]),
)
export function findTasks(query = '', scope = 'shared', system = '', purpose = '') {
  const term = normalizeSearch(query)
  const option = filters.find((f) => f.id === scope) || filters[0]
  return tasks.filter(
    (t) =>
      option.test(t) &&
      (!term || words.get(t.id).includes(term)) &&
      t.uses.some(
        (p) => (!system || p.proc.system === system) && (!purpose || p.proc.category === purpose),
      ),
  )
}
export function useRows(task, query = '') {
  const term = normalizeSearch(query)
  return task.uses
    .filter(
      ({ proc: p, job: j }) =>
        !term ||
        [p.system, p.name, categories[p.category].name, j.name, j.stageName, j.no].some((x) =>
          normalizeSearch(x).includes(term),
        ),
    )
    .sort((a, b) => purposeOrder(a.proc.category, b.proc.category))
}
export function atTask(tid, pid, jid) {
  const task = k.tasks[tid] || k.tasks.alarm
  const place =
    task.uses.find((x) => x.proc.id === pid && x.job.id === jid) ||
    task.uses.find((x) => x.proc.id === pid) ||
    task.uses[0]
  return { task, place }
}
export function taskRoute(id, pid, jid) {
  const { task, place } = atTask(id, pid, jid)
  return ['tasks', task.id, place.proc.id, place.job.id]
}
// One example per purpose when possible. Keep the selected position visible,
// even on a tool with 250 uses or the last of 40 positions in one procedure.
export function sampleUses(task, place) {
  const rows = useRows(task)
  if (rows.length <= 4) return rows
  const groups = byGoal(rows)
  if (groups.length === 1) {
    const at = rows.indexOf(place)
    const first = Math.max(0, Math.min(at - 1, rows.length - 3))
    return rows.slice(first, first + 3)
  }
  return groups.map((g) => (g.rows.includes(place) ? place : g.rows[0]))
}
