import { comparisonJobs } from './operands105.js'
import { reviewSources } from '../reviewRefs.js'
// The graph is the source of execution. Positions are presentation data.
// Keep the 99 reader/executor contract by projecting explicit control edges onto
// a stable topological list. Never infer a link from distance or drag order.
import { appendNode, newId, outline } from './actions.js'
import { linksOf, external } from '../connections/plan.js'
import { graphReachable, validatePolicy, project, joinedVerdictRoute, following } from './routing.js'
import { pathIssues, remapInputs, remapReferences } from './editor.js'

export const rawJobs = (d) => outline(d).jobs.map((j) => j.node)
const titleOf = (d, key) => d.nodes[key]?.name || '작업'
const stop = () => ({ mode: 'end' })
export function next100(n, to, empty = '') {
  const op = linksOf(n).at(-1)
  return to
    ? { mode: 'next', next: to, ...(op ? { connection_id: op.id, empty, fail: '' } : {}) }
    : stop()
}
function normalizeNext100(d) {
  const list = rawJobs(d)
  for (const [i, j] of list.entries()) {
    const to = list[i + 1]?.id || ''
    if (j.route?.mode === 'next' && j.route.next == null) j.route.next = to
  }
  return d
}
export function init100(def, loose = false) {
  const d = structuredClone(def)
  if (!d.canvas100) {
    d.canvas100 = { xy: {}, entry: rawJobs(d)[0]?.id || '', bends: {} }
    const protectedIds = protectedStages(d)
    for (const { node } of outline(d).stages)
      if (!protectedIds.has(node.id) && (loose || node.name === '업무 수행')) node.loose100 = true
    if (outline(d).stages.every(({ node }) => node.loose100)) d.canvas100.flat = true
  }
  return normalizeNext100(d)
}
export function blank100(def) {
  const d = init100(def, true)
  const { root } = outline(d)
  root.children = []
  d.nodes = { [root.id]: root }
  d.canvas100.entry = ''
  d.canvas100.flat = true
  return d
}
// An absent route is the original sequential policy, including its retry
// and scalar-result semantics. Keep it implicit through layout-only edits.
export function arms100(n, following = '') {
  const r = n.route
  if (!r) return following ? [{ id: 'ok', to: following }] : []
  if (r.mode === 'end') return []
  const result =
    r.mode === 'branch'
      ? [
          ...r.rules.map((item, i) => ({ id: 'match' + i, to: item.to })),
          { id: 'other', to: r.otherwise },
        ]
      : [{ id: 'ok', to: r.next }]
  if (linksOf(n).length) {
    if (!r.judge || r.emptyMode === 'jump') result.push({ id: 'empty', to: r.empty })
    result.push({ id: 'fail', to: r.fail })
  }
  return result
}
export function put100(n, port, to) {
  const r = n.route
  if (port === 'ok') {
    if (!r || r.mode === 'end') {
      n.route = next100(n, to)
      return
    }
    if (r.mode === 'branch') throw Error('바꿀 분기 조건을 선택하세요.')
    r.next = to
    if (!to && !r.fail && !r.empty) n.route = stop()
  } else if (port === 'empty' || port === 'fail') {
    r[port] = to
    if (port === 'empty' && r.judge) r.emptyMode = 'jump'
  } else if (port === 'other') r.otherwise = to
  else if (port.startsWith('match') && r.rules?.[Number(port.slice(5))])
    r.rules[Number(port.slice(5))].to = to
  else throw Error('연결을 다시 선택하세요.')
}
function combineVerdicts(n) {
  const r = n.route
  if (r?.judge && r.rules[0].to === r.otherwise)
    n.route = linksOf(n).length ? joinedVerdictRoute(r) : next100(n, r.otherwise)
}
export function successors100(list) {
  return new Map(
    list.map((n, i) => [
      n.id,
      [
        ...new Set(
          arms100(n, list[i + 1]?.id)
            .map((x) => x.to)
            .filter(Boolean),
        ),
      ],
    ]),
  )
}
export function reach100(next, start) {
  const set = new Set(),
    queue = start ? [start] : []
  while (queue.length) {
    const k = queue.pop()
    if (!k || set.has(k)) continue
    set.add(k)
    for (const v of next.get(k) || []) queue.push(v)
  }
  return set
}
// A new neighbour must never silently become an execution destination.
function retainOrder100(before, after) {
  const next = new Map(after.map((n, i) => [n.id, after[i + 1]?.id || '']))
  before.forEach((n, i) => {
    const to = before[i + 1]?.id || ''
    if (!n.route && next.has(n.id) && next.get(n.id) !== to) n.route = next100(n, next.has(to) ? to : '')
  })
}
function sort100(d, list) {
  const next = successors100(list),
    rank = new Map(list.map((x, i) => [x.id, i]))
  const count = new Map(list.map((n) => [n.id, 0]))
  for (const dests of next.values())
    for (const to of dests) {
      if (!count.has(to)) throw Error('삭제된 작업에 연결되어 있어요. 도착지를 다시 정해 주세요.')
      count.set(to, count.get(to) + 1)
    }
  const roots = list.map((t) => t.id).filter((k) => count.get(k) === 0)
  const prefer = d.canvas100.entry
  const first = roots.includes(prefer)
    ? prefer
    : roots.find((k) => reach100(next, k).has(prefer)) || roots[0] || ''
  const connected = reach100(next, first)
  const result = []
  // Among independent limbs of a new SOP, read the first condition before
  // its alternative. The dependency count still holds back a shared join.
  if (d.canvas100.flat) {
    const seen = new Set()
    const visit = (k) => {
      if (!k || seen.has(k)) return
      rank.set(k, seen.size)
      seen.add(k)
      for (const dest of next.get(k) || []) visit(dest)
    }
    visit(first)
    for (const n of list) visit(n.id)
  }
  while (roots.length) {
    roots.sort(
      (a, b) =>
        Number(b === first) - Number(a === first) ||
        Number(connected.has(b)) - Number(connected.has(a)) ||
        rank.get(a) - rank.get(b),
    )
    const k = roots.shift()
    result.push(d.nodes[k])
    for (const to of next.get(k)) {
      count.set(to, count.get(to) - 1)
      if (count.get(to) === 0) roots.push(to)
    }
  }
  if (result.length !== list.length)
    throw Error('이 선을 이으면 이전 작업으로 되돌아오는 순환이 생겨요. 다른 도착지를 선택하세요.')
  d.canvas100.entry = first
  return result
}
function stageNode(id, title, root, loose = false) {
  return {
    id,
    name: title,
    type: 't',
    parent: root.id,
    children: [],
    deps: [],
    ...(loose ? { loose100: true } : {}),
  }
}
// A stage's guidance and execution constraints belong to its whole set
// of tasks. Regrouping must not drop them or apply them to other tasks.
export const hasGuidance100 = (n) => !!(n?.instructions || n?.description)
export function protectedStages(d) {
  const ids = new Set()
  for (const n of Object.values(d.nodes)) {
    if (n.type === 't' && (hasGuidance100(n) || n.condition || n.deps?.length || n.inputs?.length))
      ids.add(n.id)
    for (const dep of n.deps || []) if (d.nodes[dep]?.type === 't') ids.add(dep)
  }
  return ids
}
const keepStage = '안내문이나 실행 조건이 있는 단계는 구성을 유지하고 작업 위치만 옮겨 주세요.'

// Loose tasks use an internal, unlabelled execution range; a person never
// needs to make a stage. If a group is interrupted, keep its visual identity
// and represent each encounter as a separate range in the GSOP.
export function compile100(d) {
  if (!d.canvas100) return d
  normalizeNext100(d)
  const { root, stages } = outline(d)
  const list = rawJobs(d)
  const order = sort100(d, list)
  retainOrder100(list, order)
  const prior = new Map(stages.map((s) => [s.node.id, s.node]))
  const locked = protectedStages(d)
  const ranges = []
  const occupied = new Set()
  for (const n of order) {
    const old = prior.get(n.parent)
    const group = old && !old.loose100 ? old.group100 || old.id : ''
    let range = ranges.at(-1)
    const boundary =
      range && range.node.id !== old?.id && (locked.has(range.node.id) || locked.has(old?.id))
    if (!range || range.g !== group || boundary) {
      if (locked.has(old?.id) && occupied.has(old.id)) throw Error(keepStage)
      const id = old && !occupied.has(old.id) ? old.id : newId('t')
      range = {
        g: group,
        node: {
          ...(old || stageNode(id, '작업 흐름', root, true)),
          id,
          children: [],
          ...(group ? { group100: group } : {}),
        },
      }
      ranges.push(range)
      occupied.add(id)
    }
    n.parent = range.node.id
    range.node.children.push(n.id)
  }
  for (const { node } of stages) delete d.nodes[node.id]
  root.children = ranges.map(({ node }) => node.id)
  for (const { node } of ranges) d.nodes[node.id] = node
  for (const k of Object.keys(d.canvas100.xy)) if (!d.nodes[k]) delete d.canvas100.xy[k]
  return d
}
export function stageGroups100(p) {
  const groups = new Map()
  for (const s of p.stages) {
    if (s.loose100) continue
    const id = s.group100 || s.key
    if (!groups.has(id)) groups.set(id, { id, name: s.name, parts: [], keys: [] })
    const g = groups.get(id)
    g.parts.push(s.key)
    g.keys.push(...s.steps.map((t) => t.key))
  }
  return [...groups.values()]
}
// A split group can be read as several sections. The inherited trial engine
// scopes a stage to one continuous section, so never offer a partial group run.
export function runnableGroups100(p) {
  return stageGroups100(p).filter((group) => group.keys.length && group.parts.length === 1)
}
export function workSize100(stages, count) {
  const groups = new Set(
    stages
      .map((s) => s.node || s)
      .filter((n) => !n.loose100)
      .map((n) => n.group100 || n.id || n.key),
  )
  return (groups.size ? groups.size + '단계 · ' : '') + '작업 ' + count + '개'
}
export function membership100(d, keys, title) {
  const { root, stages } = outline(d)
  const keySet = new Set(keys)
  const parent = newId('t')
  const node = stageNode(parent, title?.trim() || '작업 흐름', root, !title?.trim())
  const all = rawJobs(d)
  if (!keySet.size || !all.some((n) => keySet.has(n.id))) throw Error('묶을 작업을 선택하세요.')
  const locked = protectedStages(d)
  if (all.some((n) => keySet.has(n.id) && locked.has(n.parent))) throw Error(keepStage)
  if (!node.loose100) node.group100 = node.id
  // Split the projection where necessary. This operation cannot reorder or rewire jobs.
  const old = new Map(stages.map((t) => [t.node.id, t.node]))
  root.children = []
  let last = null
  for (const task of all) {
    const base = keySet.has(task.id) ? node : old.get(task.parent)
    if (!last || last.source !== base.id) {
      const id = !root.children.includes(base.id) ? base.id : newId('t')
      const part = {
        ...base,
        id,
        children: [],
        ...(!base.loose100 ? { group100: base.group100 || base.id } : {}),
      }
      last = { source: base.id, part }
      d.nodes[id] = part
      root.children.push(id)
    }
    task.parent = last.part.id
    last.part.children.push(task.id)
  }
  for (const k of old.keys()) if (!root.children.includes(k)) delete d.nodes[k]
  return parent
}
export function renameGroup100(d, g, value) {
  for (const { node } of outline(d).stages)
    if ((node.group100 || node.id) === g) node.name = value.trim() || node.name
}
export function add100(d, name, pt, group = '') {
  if (Object.keys(d.nodes).length >= 249) throw Error('등록할 수 있는 작업 수를 넘었어요.')
  const { root, stages } = outline(d)
  let stage = (group ? stages.find((s) => (s.node.group100 || s.node.id) === group) : null)?.node
  if (stage && protectedStages(d).has(stage.id)) throw Error(keepStage)
  const tail = stages.at(-1)?.node
  if (!stage && tail?.loose100 && !protectedStages(d).has(tail.id)) stage = tail
  if (!stage) {
    const k = newId('t')
    stage = stageNode(k, '작업 흐름', root, true)
    d.nodes[k] = stage
    root.children.push(k)
  }
  const before = rawJobs(d)
  const key = appendNode(d, stage.id)
  const n = d.nodes[key]
  n.name = name?.trim().slice(0, 80) || '작업 ' + (before.length + 1)
  n.route = stop()
  retainOrder100(before, rawJobs(d))
  if (pt) d.canvas100.xy[key] = { x: pt.x, y: pt.y }
  if (!d.canvas100.entry) d.canvas100.entry = key
  return key
}
export function drop100(d, keys) {
  const gone = new Set(keys),
    list = rawJobs(d)
  const keep = list.filter((x) => !gone.has(x.id))
  const locked = protectedStages(d)
  for (const n of Object.values(d.nodes)) {
    if (
      n.type === 't' &&
      (n.deps?.some((k) => gone.has(k)) || (locked.has(n.id) && n.children.some((k) => gone.has(k))))
    )
      throw Error(keepStage)
  }
  for (const n of keep) {
    const uses = [
      ...(n.flow_inputs || []).map((r) => r.job_id),
      ...external(n).map((r) => r.job_id),
      ...linksOf(n).flatMap((l) => Object.values(l.inputs).map((v) => v.shared?.job_id)),
      ...reviewSources(n).map((r) => r.job_id),
      ...comparisonJobs(n),
      n.context_input?.job_id,
      ...(n.deps || []),
    ]
    if (uses.some((k) => gone.has(k)))
      throw Error('‘' + n.name + '’의 입력 연결에서 사용 중입니다. 값을 먼저 변경하세요.')
    for (const a of arms100(n)) if (gone.has(a.to)) put100(n, a.id, '')
    combineVerdicts(n)
  }
  retainOrder100(list, keep)
  for (const id of gone) {
    const old = d.nodes[id]
    if (!old) continue
    const owner = d.nodes[old.parent]
    owner.children = owner.children.filter((x) => x !== id)
    delete d.nodes[id]
  }
  if (gone.has(d.canvas100.entry)) d.canvas100.entry = ''
  return keep[0]?.id || ''
}
export const diagnostics100 = (d, ops) => {
  const p = project(outline(d), ops)
  return [
    ...p.steps.map((t) => ({ id: t.key, message: validatePolicy(p, t.key) })).filter((x) => x.message),
    ...pathIssues(p, false, d.judgments),
  ]
}
export function control100(d, from, to, which = 'ok') {
  if (!from || !d.nodes[from] || (to && !d.nodes[to])) throw Error('출발 작업과 도착 작업을 확인하세요.')
  if (from === to) throw Error('같은 작업에는 연결할 수 없어요.')
  const n = d.nodes[from]
  const ports = Array.isArray(which) ? which : [which]
  if (!n.route) {
    const list = rawJobs(d)
    const following = list[list.indexOf(n) + 1]?.id || ''
    n.route = next100(n, following, following)
  }
  for (const port of ports) put100(n, port, to)
  combineVerdicts(n)
  if (to && reach100(successors100(rawJobs(d)), to).has(from))
    throw Error(
      '‘' + titleOf(d, to) + '’에서 이미 이 작업에 도달할 수 있어요. 순환 연결은 만들 수 없습니다.',
    )
}
export function judge100(node, yes, no, label = '조치 필요', other = '정상') {
  const old = node.route
  const calls = linksOf(node)
  const op = calls.find((call) => call.id === old?.connection_id) || calls.at(-1)
  node.human_confirmation = true
  node.route = {
    mode: 'branch',
    judge: true,
    rules: [
      {
        field: '@verdict',
        op: 'eq',
        value: 'action_required',
        match: 'any',
        caption: label.trim(),
        to: yes,
      },
    ],
    otherwise: no,
    otherCaption: other.trim(),
    ...(op
      ? { connection_id: op.id, emptyMode: 'jump', empty: old?.empty || '', fail: old?.fail || '' }
      : {}),
  }
}
export function insert100(d, from, ids, to, name, pt) {
  const stage = d.nodes[d.nodes[from]?.parent]
  const key = add100(d, name, pt, stage && !stage.loose100 ? stage.group100 || stage.id : '')
  if (to) d.nodes[key].route = next100(d.nodes[key], to)
  control100(d, from, key, ids)
  return key
}
// Insert a consumer on the success path only. Never choose a branch on the author's behalf.
export function insertRecipient(d, p, from) {
  const node = d.nodes[from]
  const route = node.route
  if (route?.mode === 'branch' || route?.judge)
    throw Error('분기에서 받을 작업을 먼저 연결한 뒤, 전달할 작업을 선택하세요.')
  const to = route?.mode === 'end' ? '' : (route?.next ?? following(p, from))
  if (d.canvas100) return insert100(d, from, ['ok'], to)
  const siblings = d.nodes[node.parent].children
  const id = appendNode(d, node.parent)
  siblings.pop()
  siblings.splice(siblings.indexOf(from) + 1, 0, id)
  if (route) {
    put100(node, 'ok', id)
    d.nodes[id].route = next100(d.nodes[id], to)
  }
  return id
}
export function copy100(d, id, pt) {
  const n = d.nodes[id]
  if (protectedStages(d).has(n.parent)) throw Error(keepStage)
  const copy = add100(d, n.name + ' 복사', pt)
  const next = d.nodes[copy]
  Object.assign(next, structuredClone(n), {
    id: copy,
    name: next.name,
    parent: next.parent,
    route: stop(),
  })
  const map = new Map((next.inputs || []).map((input) => [input.id, newId('v')]))
  const fieldId = (k) => map.get(k) || k
  remapInputs(next, fieldId)
  remapReferences(next, (k) => (k === id ? copy : k), fieldId)
  return copy
}
export const graphIssues100 = (p) => {
  const live = graphReachable(p)
  return p.steps
    .filter((j) => !live.has(j.key))
    .map((j) => ({ id: j.key, message: j.title + ' · 시작 작업과 연결되지 않았습니다.' }))
}
