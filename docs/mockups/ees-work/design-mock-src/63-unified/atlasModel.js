// Every dot represents one published procedure. A scope or a common API is
// useful as a filter, never as evidence of a transition between procedures.
import { knowledge as k } from './knowledge.js'
import { categories, AREAS } from './model/plant.js'
import { rules, normalizeSearch, topics } from './model/business.js'
import { sections } from './context/context.js'
import { subjectEvidence } from './semantics.js'
import { extraResults } from './search.js'
export const byId = k.procs
export const itemNames = Object.fromEntries(
  Object.values(sections).flatMap((s) => s.items.map((t) => [t.id, t.name])),
)
export const adj = new Map(k.procedures.map((p) => [p.id, []]))
for (const r of rules) {
  adj.get(r.from).push(r)
  adj.get(r.to).push(r)
}

export const overviewIds = [
  'transfer',
  'shift',
  'incident',
  'anomaly',
  'analysis',
  'regular',
  'work004',
  'work005',
  'work006',
  'work007',
  'work012',
  'work013',
  'work014',
  'work015',
]
export const purposes = (p) => p.purposes || [p.category]
export const goals = Object.values(categories)
export const areas = Object.values(AREAS)
export const systems = [...new Set(areas.map((a) => a.system))]
export const procInfo = Object.fromEntries(
  k.procedures.map((p) => {
    const places = k.byProc[p.id]
    const area = AREAS[p.area],
      scope = sections[p.area].forProc[p.id]
    const roles = subjectEvidence(p)
    const calls = new Set(places.map((t) => t.job.api).filter(Boolean))
    return [
      p.id,
      {
        p,
        area,
        scope,
        roles,
        calls,
        places,
        links: adj.get(p.id),
        terms: normalizeSearch(
          [
            p.name,
            p.system,
            area.name,
            scope.name,
            ...roles.map((x) => x.name),
            ...purposes(p).map((id) => categories[id].name),
            p.standardName,
            p.sampleTargetId,
            p.id,
          ].join(' '),
        ),
      },
    ]
  }),
)
const usedRoles = new Set(Object.values(procInfo).flatMap(({ roles }) => roles.map((t) => t.id)))
export const entities = Object.values(topics).filter((t) => usedRoles.has(t.id))
export const nameOf = (id) =>
  byId[id]?.name || AREAS[id]?.name || (id === 'all' ? '전체 업무' : id === 'featured' ? '대표 절차' : id)
export const sourceOf = (r) => k.byProc[r.from].find((p) => p.job.id === r.job)
export const other = (edge, id) => (edge.from === id ? edge.to : edge.from)
export const linkOf = (id) => rules.find((r) => r.id === id)
export function connections(pid, hops = 1, direction = 'both') {
  const visited = new Map([[pid, 0]])
  for (const [id, level] of visited) {
    if (level >= hops) continue
    for (const r of adj.get(id) || []) {
      if ((direction === 'before' && r.to !== id) || (direction === 'after' && r.from !== id)) continue
      const next = other(r, id)
      if (!visited.has(next)) visited.set(next, level + 1)
    }
  }
  return visited
}
export function scopeRows(scope, filters = {}, mode = 'atlas') {
  const { goal, subject, reviewed, relation, api } = filters
  const rows = k.procedures.filter((p) => {
    const data = procInfo[p.id]
    if (
      scope === 'featured'
        ? !overviewIds.includes(p.id)
        : scope && scope !== 'all' && scope !== p.area && scope !== p.system
    )
      return false
    if (goal && !purposes(p).includes(goal)) return false
    if (subject && !data.roles.some((r) => r.id === subject && (!reviewed || r.status === 'reviewed')))
      return false
    if (filters.item && data.scope.id !== filters.item) return false
    if (api && !data.calls.has(api)) return false
    if ((mode === 'home' || relation === 'linked') && !data.links.length) return false
    if (relation === 'isolated' && data.links.length) return false
    if (relation === 'cross' && !data.links.some((r) => byId[r.from].system !== byId[r.to].system))
      return false
    return true
  })
  return rows
}
export function projection(rows, relation) {
  const keys = new Set(rows.map((p) => p.id))
  const permitted = rules.filter((r) => relation !== 'cross' || byId[r.from].system !== byId[r.to].system)
  const inside = permitted.filter((r) => keys.has(r.from) && keys.has(r.to))
  const outside = permitted.filter((r) => keys.has(r.from) !== keys.has(r.to))
  return {
    keys,
    inside,
    outside,
    rows,
    incoming: outside.filter((r) => keys.has(r.to)),
    outgoing: outside.filter((r) => keys.has(r.from)),
  }
}
const lookup = k.placements.map((pl) => [
  pl,
  normalizeSearch([pl.job.name, pl.job.no, k.apis[pl.job.api]?.name, k.apis[pl.job.api]?.path].join(' ')),
])
export function findWork(input, scope = 'all', pid) {
  const q = normalizeSearch(input)
  if (!q) return []
  const hits = [],
    keys = new Set()
  function push(key, label, sub, route) {
    if (keys.has(key)) return
    keys.add(key)
    hits.push({ key, label, sub, route })
  }
  for (const item of extraResults(input, pid || 'shift').filter((t) => t.id.startsWith('receipt~')))
    push(item.id, item.name, item.caption, item.route)
  for (const a of areas)
    if (normalizeSearch(a.name).includes(q)) push(a.id, a.name, a.system + ' · 업무 영역', ['atlas', a.id])
  for (const topic of entities)
    if (normalizeSearch(topic.name) === q)
      push('t-' + topic.id, topic.name + ' 관련 절차', '대상으로 찾기', ['filter', topic.id])
  const inScope = (p) => p.area === scope || p.system === scope
  for (const field of ['name', 'terms']) {
    const sorted = k.procedures
      .filter((p) =>
        field === 'name' ? normalizeSearch(p.name).includes(q) : procInfo[p.id].terms.includes(q),
      )
      .sort((a, b) => Number(inScope(b)) - Number(inScope(a)) || a.name.length - b.name.length)
    for (const p of sorted)
      push(
        'p-' + p.id,
        p.name,
        p.system + ' · ' + AREAS[p.area].name + ' · ' + categories[p.category].name,
        ['atlas', p.area, p.id],
      )
  }
  for (const [id, api] of Object.entries(k.apis))
    if (normalizeSearch(api.name + api.path).includes(q))
      push('api-' + id, api.name, 'API · ' + api.service, ['tool', id])
  const exactJob = /^\d+\.\d+$/.test(q)
  const jobs = lookup
    .filter(([pl, s]) =>
      exactJob
        ? pl.job.no === q
        : s.includes(q) || normalizeSearch(pl.proc.name + pl.job.no + pl.job.name).includes(q),
    )
    .sort(
      ([a], [b]) =>
        Number(b.proc.id === pid) - Number(a.proc.id === pid) ||
        Number(inScope(b.proc)) - Number(inScope(a.proc)),
    )
  for (const [pl] of jobs)
    push('j-' + pl.id, pl.job.no + ' ' + pl.job.name, pl.proc.name + ' · 작업', [
      'procedures',
      pl.proc.id,
      pl.job.id,
    ])
  for (const r of rules)
    if (normalizeSearch(r.condition).includes(q))
      push('r-' + r.id, r.condition, nameOf(r.from) + ' → ' + nameOf(r.to), ['home', r.from, r.id])
  return hits
}
export function routeForFocus(mode, scope, p) {
  if (mode === 'home') return ['home', p.id]
  if (AREAS[scope]) return ['atlas', scope, p.id]
  return ['atlas', scope, p.area, p.id]
}
export function interpret(route) {
  const [mode, id, j, p] = route
  if (mode === 'home') {
    if (Object.hasOwn(byId, id))
      return { mode, scope: 'all', pid: id, edge: adj.get(id).find((r) => r.id === j) }
    return { mode, scope: AREAS[id] || systems.includes(id) ? id : 'all' }
  }
  if (mode === 'subjects') return { mode: 'atlas', scope: 'all', pid: byId[j] ? j : null, subject: id }
  if (AREAS[id]) return { mode, scope: id, pid: byId[j]?.area === id ? j : null }
  return { mode, scope: id || 'all', pid: byId[p] ? p : null }
}

export function focusData(id, hops, direction = 'both') {
  const around = connections(id, hops, direction)
  const view = projection([...around.keys()].map((key) => byId[key]))
  if (direction !== 'both')
    view.inside = view.inside.filter((r) =>
      direction === 'before'
        ? around.get(r.from) > around.get(r.to)
        : around.get(r.to) > around.get(r.from),
    )
  const prior = connections(id, hops, 'before')
  const next = connections(id, hops, 'after')
  const related = new Set([...around.keys()].filter((k) => !prior.has(k) && !next.has(k)))
  return { ...view, around, related }
}
