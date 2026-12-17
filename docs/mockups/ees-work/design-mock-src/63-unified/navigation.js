import { overviewIds } from './atlasModel.js'
import * as base from './catalog/navigation.js'
import { knowledge as k } from './knowledge.js'
import { rolesOf, rules } from './model/business.js'
import { areaRoute, sections, familyFor, roleFor, topicRoute } from './context/context.js'
import { SYSTEMS } from './model/model.js'
import { guideRoute } from './guide/guide.js'
import { toolRoute } from './catalog/api59.js'

export { taskLink, legacyUsage } from './catalog/navigation.js'
export const workspaces = base.workspaces.map((w) =>
  w.id === 'atlas'
    ? { ...w, views: [...w.views, 'apis'] }
    : w.id === 'records'
      ? { ...w, views: [...w.views, 'ledger', 'play', 'history'] }
      : w.id === 'procedures'
        ? { ...w, views: [...w.views, 'compose'] }
        : w,
)
export const perspectives = [
  { ...base.perspectives[0], views: ['atlas', 'subjects', 'bytopic'] },
  base.perspectives[1],
  { id: 'apis', name: 'API 관계', views: ['apis'] },
]
export const where = (view) => workspaces.find((w) => w.views.includes(view)) || workspaces[0]
export const lensOf = (view) => perspectives.find((l) => l.views.includes(view))?.id
export const isMapPage = (view) => workspaces[0].views.includes(view)
export const isBoard = ([view, , part, detail]) =>
  view === 'apis' ||
  view === 'home' ||
  (view === 'subjects' && detail !== 'roles') ||
  (view === 'atlas' && detail !== 'grid')

export function apiRoute(pid, jid) {
  const id = Object.hasOwn(k.procs, pid) ? pid : 'shift'
  const place = k.byProc[id].find((p) => p.job.id === jid && p.tid)
  return ['apis', id, place?.job.id].filter(Boolean)
}
export function parseBoard(v, id, j, option, last) {
  if (v === 'handoff') return parseBoard('home', j || 'all', option)
  if (v === 'home') {
    if (Object.hasOwn(k.procs, id)) {
      const edge = rules.find((r) => r.id === j && (r.from === id || r.to === id))
      return ['home', id, edge?.id].filter(Boolean)
    }
    return ['home', Object.hasOwn(sections, id) || Object.hasOwn(SYSTEMS, id) ? id : 'all']
  }
  if (v === 'apis') {
    const route = apiRoute(id, j)
    if (route[1] === 'shift' && option === 'used' && route[2]) return [...route, 'used']
    return route
  }
  if (v === 'subjects') {
    const family = familyFor(id),
      r = roleFor(family, j)
    if (['roles', 'purpose', 'topic'].includes(option)) return ['subjects', family.id, r.proc.id, option]
  }
  if (v !== 'atlas') return null
  if (id === 'featured')
    return overviewIds.includes(option) && k.procs[option].area === j
      ? ['atlas', id, j, option]
      : ['atlas', id]
  if (id === 'all' || Object.hasOwn(SYSTEMS, id)) {
    const focus = Object.hasOwn(sections, j)
      ? sections[j].area.system
      : Object.hasOwn(SYSTEMS, j)
        ? j
        : null
    if (
      j &&
      focus &&
      (id === 'all' || focus === id) &&
      Object.hasOwn(sections, j) &&
      Object.hasOwn(sections[j].forProc, option)
    ) {
      return ['atlas', id, j, option, k.byProc[option].find((x) => x.job.id === last)?.job.id].filter(
        Boolean,
      )
    }
    return ['atlas', id, focus && (id === 'all' || focus === id) ? j : null].filter(Boolean)
  }
  if (Object.hasOwn(sections, id) && ['branch', 'root'].includes(option)) {
    const p = Object.hasOwn(sections[id].forProc, j) ? j : sections[id].entry.id
    return ['atlas', id, p, option]
  }
  return null
}

export function selectedWork(route) {
  const [view, id, j] = route
  if (view === 'ledger') return null
  if (['play', 'compose'].includes(view)) return k.procs[id] ? { proc: k.procs[id] } : null
  if (view === 'history') return k.byProc.shift.find((p) => p.job.id === j)
  if (view === 'apis') return k.byProc[id]?.find((p) => p.job.id === j) || { proc: k.procs[id] }
  if (view === 'home') return Object.hasOwn(k.procs, id) ? { proc: k.procs[id] } : null
  if (view === 'atlas') {
    if (Object.hasOwn(sections, id)) return sections[id].forProc[j] ? { proc: k.procs[j] } : null
    if (!route[3] || !sections[j]?.forProc[route[3]]) return null
    return k.byProc[route[3]].find((x) => x.job.id === route[4]) || { proc: k.procs[route[3]] }
  }
  return base.selectedWork(route)
}
export function mapSwitch(target, route, remembered = {}) {
  const [view, id, j] = route
  const current = selectedWork(route)
  if (!current && ['home', 'atlas'].includes(view) && ['home', 'atlas'].includes(target))
    return [target, view === target || id === 'featured' ? 'all' : id || 'all']
  const p = current?.proc || sections[id]?.entry || k.procs.shift
  if (target === 'atlas') {
    if (view === 'atlas') return ['atlas', 'all']
    return ['atlas', 'all', p.area, p.id, selectedWork(route)?.job?.id || remembered[p.id]].filter(Boolean)
  }
  if (target === 'apis') return apiRoute(p.id, selectedWork(route)?.job?.id || remembered[p.id])
  if (target === 'subjects') {
    if (view === 'bytopic' || view === 'subjects') return topicRoute(id, j)
    const role = rolesOf(p)[0],
      family = familyFor(role?.id)
    return ['subjects', family.id, roleFor(family, p.id).proc.id, 'topic']
  }
  return ['home', p.id]
}
export function jump(section, route, memory) {
  const [view] = route
  const sel = selectedWork(route),
    proc = sel?.proc
  if (section === 'records') return view === 'ledger' ? route : ['ledger']
  if (section === 'procedures' && ['compose', 'play'].includes(view))
    return proc ? guideRoute(proc.id) : memory.guide
  if (section === 'atlas') {
    if (isMapPage(view)) return ['atlas', 'all']
    if (view === 'records' || view === 'run' || !proc) return memory.map
    const previous = selectedWork(memory.map)
    if (previous?.proc?.id === proc.id) {
      if (memory.map[0] === 'apis' && sel?.tid) return apiRoute(proc.id, sel.job.id)
      return memory.map
    }
    return areaRoute(proc.area, proc.id)
  }
  if (isBoard(route) && proc) {
    if (section === 'procedures') {
      if (!sel.job && memory.guide[1] === proc.id) return memory.guide
      return guideRoute(proc.id, sel.job?.id)
    }
    if (section === 'tools' && view === 'apis' && sel.job)
      return toolRoute(sel.job.api, 'uses', proc.id, sel.job.id)
  }
  return base.jump(section, route, memory)
}
