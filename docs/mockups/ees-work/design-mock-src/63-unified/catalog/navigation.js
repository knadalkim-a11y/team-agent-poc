// Top-level navigation and the selected procedure are kept separate: tab switches
// change the presentation, not the type of relationship represented in the data.
import { knowledge as k } from '../knowledge.js'
import { rolesOf, caseAt } from '../model/business.js'
import { areaRoute, sections, branchFor, topicRoute, familyFor, roleFor } from '../context/context.js'
import { guideRoute } from '../guide/guide.js'
import { toolRoute, apiIndex } from './api59.js'

export const workspaces = [
  {
    id: 'atlas',
    name: '업무 지도',
    views: ['atlas', 'home', 'subjects', 'bytopic', 'outline', 'tree', 'handoff'],
  },
  { id: 'procedures', name: '업무 절차', views: ['procedures', 'work', 'flow', 'edit', 'model'] },
  { id: 'records', name: '실행 기록', views: ['records', 'run'] },
  { id: 'tools', name: '도구', views: ['tools', 'map', 'path', 'impact', 'graph'] },
]
export const perspectives = [
  { id: 'atlas', name: '전체 업무', views: ['atlas'] },
  { id: 'home', name: '업무 연결', views: ['home', 'handoff', 'tree', 'outline'] },
  { id: 'subjects', name: '대상별 보기', views: ['subjects', 'bytopic'] },
]
export const where = (view) => workspaces.find((s) => s.views.includes(view)) || workspaces[0]
export const lensOf = (view) => perspectives.find((t) => t.views.includes(view))?.id

export function taskLink(tid, pid = '', jid = '') {
  const task = k.tasks[tid] || k.tasks.alarm
  const p =
    task.uses.find((x) => x.proc.id === pid && x.job.id === jid) ||
    task.uses.find((x) => x.proc.id === pid) ||
    task.uses[0]
  return toolRoute(task.api, 'uses', p.proc.id, p.job.id)
}
export function legacyUsage(tid, focus = '') {
  const [pid, jid] = focus.replace(/^x-/, '').split(/[.~]/)
  return taskLink(tid, pid, jid)
}
export function selectedWork([view, id, j, part, item]) {
  switch (view) {
    case 'atlas':
      return Object.hasOwn(sections, id) ? { proc: branchFor(sections[id], j).proc } : null
    case 'subjects':
      return roleFor(familyFor(id), j)
    case 'bytopic':
    case 'handoff':
      return { proc: k.procs[j] }
    case 'tools':
      return apiIndex[id]?.uses.find((x) => x.proc.id === part && x.job.id === item)
    case 'records': {
      const { event } = caseAt(id)
      return k.byProc[event.pid].find((x) => x.job.id === event.job)
    }
    case 'home':
    case 'tree':
      return { proc: k.procs[id] }
    case 'work':
    case 'procedures':
    case 'edit':
    case 'model':
    case 'run':
    case 'outline':
    case 'flow': {
      if (!Object.hasOwn(k.procs, id)) return null
      const pid = view === 'flow' ? part : j
      return k.byProc[id].find((x) => x.job.id === pid) || { proc: k.procs[id] }
    }
    default:
      return null
  }
}

export function mapSwitch(target, route, lastMap) {
  const [view, id, attr] = route
  const selected = selectedWork(route)
  const proc = selected?.proc
  if (target === 'atlas') {
    if (view === 'atlas') return ['atlas', 'all']
    if (proc) return areaRoute(proc.area, proc.id)
    return lastMap || ['atlas', 'all']
  }
  if (target === 'subjects') {
    if (view === 'bytopic') return topicRoute(id, attr)
    const role = proc && rolesOf(proc)[0]
    return topicRoute(role?.id || 'equipment', proc?.id)
  }
  return ['home', proc?.id || 'shift']
}
export function jump(section, route, memory) {
  const [view, id] = route
  const chosen = selectedWork(route)
  const pid = chosen?.proc?.id
  if (section === 'atlas') {
    if (where(view).id === 'atlas') return ['atlas', 'all']
    if (pid && view !== 'records' && view !== 'run') {
      if (selectedWork(memory.map)?.proc?.id === pid) return memory.map
      return mapSwitch('atlas', route, memory.map)
    }
    return memory.map
  }
  if (section === 'procedures') {
    if (view === 'procedures' && id !== 'table') return route
    if (pid) {
      if (!chosen.job && memory.guide[1] === pid) return memory.guide
      return guideRoute(pid, chosen.job?.id)
    }
    return memory.guide
  }
  if (section === 'records') return memory.records
  if (section === 'tools') {
    if (view === 'tools') return route
    const place = chosen?.job
      ? chosen
      : view === 'procedures' && pid && k.byProc[pid].find((x) => x.job.id === chosen.proc.entry)
    if (place?.tid) return taskLink(place.tid, pid, place.job.id)
    return memory.tools
  }
  return ['atlas', 'all']
}
