import { comparisonJobs } from './operands105.js'
import { reviewSources } from '../reviewRefs.js'
// One transaction edits the same definition used for publication, trials and runs.
// The physical list is a topological order; screen coordinates are never stored.
import { appendNode, outline, newId } from './actions.js'
import {
  project,
  stepsOut,
  validatePolicy,
  graphReachable,
  following,
  joinedVerdictRoute,
} from './routing.js'
import { pathIssues, remapInputs, remapReferences } from './editor.js'
import { linksOf, external } from '../connections/plan.js'

export const describe = (f, k) =>
  k
    ? f.byJob[k]
      ? f.byJob[k].no + ' ' + (f.byJob[k].job.title || '작업')
      : '도착지 없음'
    : '여기서 종료'
const unique = (xs) => [...new Set(xs)]
const fail = (t) => {
  throw new Error(t)
}
const jobList = (d) => outline(d).jobs.map(({ node }) => node.id)
const isControl = (e) => !['empty', 'fail'].includes(e.id)
const idx = (p, key) => p.byId.get(key)?.index ?? -1
export function slotFor(job, exits) {
  const list = exits?.length ? exits : [{ id: 'ok', text: '완료 후', to: '' }]
  return { kind: 'edge', from: job.id, ids: list.map((e) => e.id), to: list[0].to || '' }
}
export const beforeSlot = (job) => ({ kind: 'before', to: job.id })
export const slotKey = (s) => (s?.kind === 'before' ? 'all/' + s.to : s?.from + '/' + s?.ids?.join('+'))
export function slotInfo(f, s) {
  if (!s) return null
  const to = f.byJob[s.to]?.job
  if (s.kind === 'before') {
    if (!to) return null
    const entries = to.incoming
    return {
      entries,
      to,
      caption: entries.length ? '들어오는 모든 경로' : '절차 시작',
      source: unique(entries.map((i) => f.byJob[i.from].no)).join(' · ') || '시작',
      range: entries.map((i) => describe(f, i.from) + ' · ' + i.exit.text),
    }
  }
  const job = f.byJob[s.from]?.job
  if (!job) return null
  let edges = job.exits.filter((e) => s.ids.includes(e.id))
  if (!edges.length && !job.exits.length && s.ids.includes('ok'))
    edges = [{ id: 'ok', text: '완료 후', to: '' }]
  if (!edges.length) return null
  return {
    job,
    to,
    entries: edges.map((exit) => ({ from: s.from, exit })),
    caption: edges.map((e) => e.text).join(' 또는 '),
    source: describe(f, s.from),
    range: edges.map((e) => describe(f, s.from) + ' · ' + e.text),
  }
}
export function positions(f) {
  const all = []
  f.jobs.forEach(({ job }, i) => {
    if (!i || new Set(job.incoming.map((r) => r.from)).size > 1) all.push(beforeSlot(job))
    if (!job.exits.length) all.push(slotFor(job))
    else {
      for (const e of job.exits) all.push(slotFor(job, [e]))
      const into = unique(job.exits.map((e) => e.to).filter(Boolean))
      for (const k of into) {
        const edges = job.exits.filter((e) => e.to === k)
        if (edges.length > 1) all.push(slotFor(job, edges))
      }
    }
  })
  return all
}
// Freeze only implicit links whose neighbors change. Do not accidentally chain
// neighboring branches just because a node was inserted in the GSOP.
function snapshot(p) {
  return new Map(
    p.steps.map((s) => [s.key, stepsOut(p, s.key).map((e) => ({ id: e.id, to: e.to || '' }))]),
  )
}
function plain(node, to, automatic = false) {
  const calls = linksOf(node)
  if (automatic) {
    delete node.route
    return
  }
  if (!to) {
    node.route = { mode: 'end' }
    return
  }
  node.route = {
    mode: 'next',
    next: to,
    ...(calls.length ? { connection_id: calls.at(-1).id, fail: '', empty: to } : {}),
  }
}
function replace(node, id, to) {
  let r = node.route
  if (!r || r.mode === 'end') {
    const api = linksOf(node).at(-1)
    r = node.route = {
      mode: 'next',
      next: '',
      ...(api ? { empty: '', fail: '', connection_id: api.id } : {}),
    }
  }
  if (id === 'ok') r.next = to
  else if (id === 'other') r.otherwise = to
  else if (id.startsWith('match')) {
    const rule = r.rules?.[Number(id.slice(5))]
    if (!rule) fail('분기가 변경됐어요. 조건을 다시 선택하세요.')
    rule.to = to
  } else r[id] = to
}
function writeSnapshot(d, p, edges, skip = new Set()) {
  const order = jobList(d)
  for (const [i, k] of order.entries()) {
    if (!edges.has(k) || skip.has(k)) continue
    const outs = edges.get(k),
      n = d.nodes[k],
      orig = p.byId.get(k)?.node || n
    const next = order[i + 1] || ''
    if (!orig?.route || orig.route.mode === 'end') {
      const to = outs.find((e) => e.id === 'ok')?.to || ''
      if (orig?.route?.mode === 'end' && !to) continue
      plain(n, to, to === next)
    } else {
      for (const e of outs) replace(n, e.id, e.to)
      // Once the unique conditional task is removed, both decisions may meet here.
      const r = n.route
      if (r.judge && r.rules[0].to === r.otherwise) {
        const to = r.otherwise
        if (linksOf(n).length) n.route = joinedVerdictRoute(r)
        else plain(n, to, to === next)
      }
    }
  }
}
function redirect(edges, slot, to, skip = new Set()) {
  if (slot.kind === 'before') {
    for (const [k, out] of edges)
      if (!skip.has(k)) for (const item of out) if (item.to === slot.to) item.to = to
  } else {
    const out = edges.get(slot.from)
    if (!out) fail('연결을 다시 선택하세요.')
    if (!out.length && slot.ids.includes('ok')) out.push({ id: 'ok', to })
    else for (const item of out) if (slot.ids.includes(item.id)) item.to = to
  }
}
function atSlot(d, slot, parent) {
  const root = outline(d).root
  const from = d.nodes[slot.from],
    target = d.nodes[slot.to]
  const dest = slot.kind === 'before' || (parent && parent === target?.parent && parent !== from?.parent)
  const owner = d.nodes[parent || (dest ? target?.parent : from?.parent) || root.children.at(-1)]
  if (!owner || owner.type !== 't') fail('작업을 넣을 단계를 선택하세요.')
  // If the edge belongs to one successor, preserve the order of its siblings.
  const inline = slot.stable && target?.parent === owner.id && owner.children.includes(slot.to)
  const at = dest || inline ? owner.children.indexOf(slot.to) : owner.children.indexOf(slot.from) + 1
  return { owner, at: Math.max(at, 0) }
}
function create(d, place, name) {
  if (!name?.trim()) fail('추가할 작업의 이름을 입력하세요.')
  if (Object.keys(d.nodes).length >= 250) fail('단계와 작업을 합쳐 249개까지 등록할 수 있어요.')
  const { owner } = place
  const key = appendNode(d, owner.id)
  d.nodes[key].name = name.trim().slice(0, 80)
  owner.children.pop()
  owner.children.splice(place.at++, 0, key)
  return key
}
function finish(d, p, focus, opts = {}) {
  const np = project(outline(d), p.ops)
  const errors = []
  const ids = new Set(np.steps.map((s) => s.key))
  const earlier = (key, j) => ids.has(key) && idx(np, key) < j.index
  for (const j of np.steps) {
    for (const e of stepsOut(np, j.key))
      if (e.to && (!ids.has(e.to) || idx(np, e.to) <= j.index))
        fail('같은 작업이나 이전 작업에 연결할 수 없어요. 뒤에 있는 작업을 선택하세요.')
    const refs = [
      ...external(j.node).map((a) => a.job_id),
      ...reviewSources(j.node).map((r) => r.job_id),
      ...comparisonJobs(j.node),
      j.node.context_input?.job_id,
      ...(j.node.deps || []).filter((id) => ids.has(id)),
      ...j.inputs.map((a) => a.src.shared?.job_id),
    ].filter(Boolean)
    if (refs.some((key) => key !== j.key && !earlier(key, j)))
      fail(j.no + ' ' + j.title + '에서 사용하는 값이나 선행 작업이 있어요. 연결을 먼저 변경하세요.')
    const error = validatePolicy(np, j.key)
    if (error) errors.push({ id: j.key, message: j.no + ' ' + error })
  }
  const warnings = [...errors, ...pathIssues(np, false, d.judgments)]
  const before = graphReachable(p),
    after = graphReachable(np)
  const orphan = np.steps.filter((s) => !after.has(s.key) && before.has(s.key))
  if (opts.strict && orphan.length)
    fail(orphan[0].title + ' 작업으로 가는 경로가 사라져요. 연결을 먼저 바꿔 주세요.')
  return { draft: d, focus, warnings, orphan }
}
function stableSlot(p, slot) {
  if (!slot.to || slot.kind === 'before') return slot
  const hasOther = p.steps.some(
    (j) => j.key !== slot.from && stepsOut(p, j.key).some((e) => e.to === slot.to),
  )
  return { ...slot, stable: !hasOther }
}
export function insertAt(def, p, slot, name, parent) {
  const d = structuredClone(def),
    map = snapshot(p)
  const key = create(d, atSlot(d, stableSlot(p, slot), parent), name)
  redirect(map, slot, key)
  writeSnapshot(d, p, map)
  const order = jobList(d)
  plain(d.nodes[key], slot.to || '', (order[order.indexOf(key) + 1] || '') === (slot.to || ''))
  return finish(d, p, key)
}
export function wireTo(def, p, s, to) {
  const d = structuredClone(def),
    map = snapshot(p)
  if (s.kind === 'before' || s.from === to || (to && idx(p, to) <= idx(p, s.from)))
    fail('뒤에 있는 작업을 선택하세요.')
  if (to === s.to) fail('이미 이 경로에 연결돼 있어요.')
  // An explicit redirect of one condition must never silently remove another.
  const box = d.nodes[s.from]?.route
  if (
    box?.judge &&
    s.ids.some((k) => k === 'match0' || k === 'other') &&
    to === (s.ids.includes('match0') ? box.otherwise : box.rules[0].to)
  )
    fail('두 판정이 같은 곳으로 이어져요. 판정을 없애려면 실행 조건에서 ‘다음 작업’을 선택하세요.')
  redirect(map, s, to)
  writeSnapshot(d, p, map)
  return finish(d, p, s.from)
}
export function addBranch(def, p, from, config) {
  const d = structuredClone(def),
    node = d.nodes[from],
    s = p.byId.get(from),
    map = snapshot(p)
  if (!node || !s) fail('분기할 작업을 선택하세요.')
  const old = stepsOut(p, from),
    good = old.filter(isControl)
  if (node.route?.mode === 'branch') fail('이미 조건이 있어요. 기존 분기 설정에서 변경하세요.')
  const origin = good[0]?.to || ''
  const place = atSlot(d, { from, to: origin })
  const parts = config.arms || []
  if (parts.length < 2) fail('최소 두 가지 경로가 필요해요.')
  const judge = config.type === 'judge'
  if (
    judge &&
    (!parts[0].label.trim() || !parts[1].label.trim() || parts[0].label.trim() === parts[1].label.trim())
  )
    fail('서로 다른 판정 이름 두 개를 입력하세요.')
  const join = config.join
  const created = parts.map((a) => (a.mode === 'task' ? create(d, place, a.name) : ''))
  const common =
    join === 'new'
      ? create(d, place, config.name)
      : join === 'stop'
        ? ''
        : join === 'next'
          ? origin
          : join
  const items = parts.map(
    (a, i) => created[i] || (a.mode === 'stop' ? '' : a.mode === 'direct' ? a.to : common),
  )
  if (new Set(items).size < 2)
    fail('두 경로의 도착지가 같아요. 한쪽에 작업을 추가하거나 종료로 변경하세요.')
  if (join === 'new' && !parts.some((a) => ['task', 'join'].includes(a.mode)))
    fail('새 공통 작업으로 연결되는 경로가 없어요.')
  if (join === 'new' && parts.every((a) => a.mode === 'join' || a.mode === 'stop'))
    fail('공통 작업 전에 실행할 작업을 한 가지 이상 적어 주세요.')
  if (parts.some((a) => a.mode === 'join' && !common))
    fail('합류할 작업을 고르거나 이 경로를 종료로 바꾸세요.')
  if (judge) node.human_confirmation = true
  const api = s.calls.length > 0,
    link = config.link || s.calls.at(-1)?.l.id
  const rules = judge
    ? [
        {
          field: '@verdict',
          op: 'eq',
          value: 'action_required',
          match: 'any',
          caption: parts[0].label.trim(),
          to: items[0],
        },
      ]
    : config.rules.map((rule, i) => ({ ...rule, to: items[i] }))
  node.route = {
    mode: 'branch',
    ...(judge ? { judge: true, otherCaption: parts[1].label.trim() } : {}),
    rules,
    otherwise: items.at(-1),
    ...(api
      ? {
          connection_id: link,
          empty: config.empty === 'join' ? common : config.empty || '',
          fail: config.fail === 'join' ? common : config.fail || '',
          ...(judge
            ? {
                emptyMode: config.empty === 'verify' ? 'verify' : 'jump',
                empty:
                  config.empty === 'verify' ? '' : config.empty === 'join' ? common : config.empty || '',
              }
            : {}),
        }
      : {}),
  }
  writeSnapshot(d, p, map, new Set([from]))
  const order = jobList(d)
  const linkNext = (id, to) => plain(d.nodes[id], to, (order[order.indexOf(id) + 1] || '') === to)
  created.forEach((id) => {
    if (id) linkNext(id, common)
  })
  if (join === 'new') linkNext(common, origin)
  const np = project(outline(d), p.ops)
  const problem = validatePolicy(np, from)
  if (problem) fail(problem)
  return finish(d, p, from, { strict: true })
}
export function addAfterStage(def, p, after, name) {
  const d = structuredClone(def),
    root = outline(d).root
  const before = d.nodes[after || root.children.at(-1)]
  const created = appendNode(d, root.id)
  if (Object.keys(d.nodes).length > 250) fail('단계와 작업은 합쳐서 249개까지 만들 수 있어요.')
  if (after) {
    root.children.pop()
    root.children.splice(root.children.indexOf(after) + 1, 0, created)
  }
  const stage = d.nodes[created],
    first = stage.children[0]
  if (name?.trim()) stage.name = name.trim()
  const prior = before?.children.at(-1)
  const next = prior ? following(p, prior) : ''
  if (prior) {
    const edges = snapshot(p)
    if (next) redirect(edges, { kind: 'before', to: next }, first)
    else {
      const ends = p.steps
        .filter((o) => !o.node.route || o.node.route.mode === 'next')
        .filter((o) => !following(p, o.key) || o.node.route?.next === '')
      for (const t of ends) redirect(edges, { from: t.key, ids: ['ok'] }, first)
    }
    writeSnapshot(d, p, edges)
  }
  return finish(d, p, created)
}

// A branch can travel with its descendants up to the first shared continuation.
// Protect an incoming link from a different branch, even if that link is rare.
export function movable(p, key) {
  const exits = (k) => stepsOut(p, k)
  const dest = (k) =>
    unique(
      exits(k)
        .map((e) => e.to)
        .filter(Boolean),
    )
  const starts = dest(key)
  const split = starts.length > 1
  let continuation = starts[0] || ''
  const keys = new Set([key])
  if (split) {
    const reachable = starts.map((k) => graphReachable(p, k))
    continuation = p.steps.find((s) => reachable.every((set) => set.has(s.key)))?.key || ''
    const collect = (k) => {
      if (!k || keys.has(k) || k === continuation) return
      keys.add(k)
      dest(k).forEach(collect)
    }
    starts.forEach(collect)
    for (const step of p.steps)
      if (!keys.has(step.key) && exits(step.key).some((e) => keys.has(e.to) && e.to !== key))
        return { error: '다른 경로도 이 분기 안으로 들어옵니다. 공유하는 작업을 먼저 분리하세요.' }
    if (new Set([...keys].map((k) => p.byId.get(k).stage)).size > 1)
      return { error: '여러 단계에 걸친 분기예요. 한 경로의 작업을 선택해 옮기세요.' }
  }
  if (!p.byId.has(key)) return { error: '작업을 다시 선택하세요.' }
  const inside = p.steps.filter((s) => keys.has(s.key))
  const name = split ? '분기 포함 ' + keys.size + '개 작업' : '작업'
  return { keys, inside, continuation, split, name }
}
function refsTo(d, keys) {
  return Object.values(d.nodes).find(
    (n) =>
      !keys.has(n.id) &&
      [
        ...(n.deps || []),
        ...(n.connection_deps || []),
        ...external(n).map((a) => a.job_id),
        ...linksOf(n).flatMap((l) => Object.values(l.inputs).map((v) => v.shared?.job_id)),
        n.context_input?.job_id,
        ...reviewSources(n).map((r) => r.job_id),
        ...comparisonJobs(n),
      ].some((id) => keys.has(id)),
  )
}
export function moveOrRemove(def, p, key, slot, options = {}) {
  const block = movable(p, key)
  if (block.error) fail(block.error)
  const { keys, inside, continuation, split } = block
  const d = structuredClone(def),
    edges = snapshot(p),
    first = p.steps[0].key
  const stage = d.nodes[d.nodes[key].parent]
  if (slot && (keys.has(slot.from) || keys.has(slot.to)))
    fail('이미 연결된 위치예요. 다른 경로나 합류점을 선택하세요.')
  if (!slot) {
    const consumer = refsTo(d, keys)
    if (consumer)
      fail('‘' + consumer.name + '’에서 이 작업의 결과를 사용해요. 입력 출처를 먼저 변경하세요.')
  }
  if (inside.length >= p.steps.length) fail('절차에 작업을 한 개 이상 남겨 주세요.')
  if (slot && split && !continuation)
    fail('합류 없이 종료되는 여러 경로가 있어요. 종료를 유지하려면 개별 작업을 옮겨 주세요.')
  if (!slot && split && !options.withBranches) fail('이 작업에서 갈라진 경로도 함께 선택하세요.')
  if (key === first && continuation && p.steps.find((s) => !keys.has(s.key))?.key !== continuation)
    fail('첫 작업이 바뀌면 다른 경로가 끊겨요. 시작할 작업을 먼저 연결하세요.')
  stage.children = stage.children.filter((k) => !keys.has(k))
  redirect(edges, beforeSlot({ id: key }), continuation)
  if (slot) {
    const place = atSlot(d, stableSlot(p, slot), options.parent)
    place.owner.children.splice(place.at, 0, ...inside.map((s) => s.key))
    for (const s of inside) d.nodes[s.key].parent = place.owner.id
    redirect(edges, slot, key, keys)
    for (const s of inside) {
      const outs = edges.get(s.key)
      if (!outs.length && slot.to && !continuation) outs.push({ id: 'ok', to: slot.to })
      for (const e of outs)
        if (e.to === continuation && (continuation || e.id === 'ok')) e.to = slot.to || ''
    }
  } else for (const k of keys) delete d.nodes[k]
  if (!stage.children.length)
    fail('단계에 작업을 한 개 이상 남겨 주세요. 마지막 작업은 단계와 함께 관리할 수 있어요.')
  writeSnapshot(d, p, edges)
  return finish(d, p, slot ? key : continuation || stage.children.at(-1), { strict: true })
}

export function moveDescription(f, s, block) {
  const info = slotInfo(f, s)
  if (!info) return ''
  if (s.kind === 'before')
    return (info.entries.length ? '합류 뒤' : '시작') + ' · ' + describe(f, s.to) + ' 앞'
  return f.byJob[s.from].no + ' ' + info.caption + ' → ' + describe(f, s.to)
}

export function duplicateJob(def, p, from) {
  const block = movable(p, from)
  if (block.error) fail(block.error)
  if (block.split && !block.continuation)
    fail('합류 없이 끝나는 분기는 한 번에 복제할 수 없어요. 그 안의 개별 작업을 선택하세요.')
  const { inside, keys, continuation } = block
  const d = structuredClone(def),
    edges = snapshot(p)
  if (Object.keys(d.nodes).length + keys.size > 250)
    fail('단계와 작업을 합쳐 249개까지 등록할 수 있어요.')
  const ids = new Map(inside.map((s) => [s.key, newId('j')]))
  const inputs = new Map(inside.flatMap((s) => (s.node.inputs || []).map((el) => [el.id, newId('v')])))
  const nodeId = (k) => ids.get(k) || k,
    fieldId = (k) => inputs.get(k) || k
  const head = nodeId(from),
    owner = d.nodes[d.nodes[from].parent]
  const last = owner.children.indexOf(inside.at(-1).key)
  const more = []
  for (const s of inside) {
    const k = s.key,
      n = structuredClone(s.node)
    n.id = nodeId(k)
    n.name = (n.name || '작업').slice(0, 73) + ' 복사본'
    for (const name of ['deps', 'connection_deps']) if (n[name]) n[name] = n[name].map(nodeId)
    remapInputs(n, fieldId)
    remapReferences(n, nodeId, fieldId)
    const exits = edges.get(k)
    edges.set(
      n.id,
      exits.map((e) => ({ ...e, to: nodeId(e.to) })),
    )
    if (!exits.length && !block.split) exits.push({ id: 'ok', to: head })
    else for (const e of exits) if (e.to === continuation && (continuation || e.id === 'ok')) e.to = head
    d.nodes[n.id] = n
    more.push(n.id)
  }
  owner.children.splice(last + 1, 0, ...more)
  writeSnapshot(d, p, edges)
  return finish(d, p, head, { strict: true })
}
export function slideAlong(def, p, f, key, direction) {
  const j = f.byJob[key]
  const branch = movable(p, key)
  if (branch.error) fail(branch.error)
  const n = direction < 0 ? j.job.incoming[0]?.from : branch.continuation
  const dest = f.byJob[n]
  if (!dest || dest.stage !== j.stage)
    fail('이 경로 안에서 더 옮길 수 없어요. 위치 이동에서 다른 경로를 선택하세요.')
  const before = direction < 0
  if (
    dest.job.route.mode === 'branch' ||
    (before ? j.job.incoming : dest.job.incoming).some(
      (x) => !(before ? x.from === n : branch.keys.has(x.from)),
    )
  )
    fail('분기나 합류를 넘어가요. 위치 이동에서 원하는 경로를 선택하세요.')
  const s = before
    ? beforeSlot(dest.job)
    : slotFor(
        dest.job,
        dest.job.exits.filter((e) => e.id === 'ok'),
      )
  return moveOrRemove(def, p, key, s)
}
