import { comparisonJobs } from './operands105.js'
import { reviewSources } from '../reviewRefs.js'
import {
  add100,
  compile100,
  control100,
  rawJobs,
  arms100,
  successors100,
  reach100,
  judge100,
  insert100,
  membership100,
  next100,
  put100,
} from './free100.js'
import { linksOf } from '../connections/plan.js'
import { newId, outline } from './actions.js'
import { project } from './routing.js'
import { pathIssues } from './editor.js'
const nextKey = (node) => (node?.route?.mode === 'next' ? node.route.next || '' : '')
const groupOf = (d, key) => {
  const g = d.nodes[d.nodes[key]?.parent]
  return g && !g.loose100 ? g.group100 || g.id : ''
}
const unique = (xs) => [...new Set(xs.filter(Boolean))]
export function appendRows101(d, names, { from = '', edge, stage = '' } = {}) {
  const list = names.map((v) => v.trim()).filter(Boolean)
  if (!list.length) throw Error('작업 이름을 한 줄에 하나씩 입력해 주세요.')
  if (list.some((n) => n.length > 80)) throw Error('작업 이름은 80자 이내로 써 주세요.')
  const added = []
  let id = from
  if (!id && rawJobs(d).length) throw Error('어느 작업 뒤에 넣을지 선택하세요.')
  for (const title of list) {
    if (!id) id = add100(d, title, null)
    else {
      const n = d.nodes[id]
      if (!n) throw Error('앞 작업을 다시 선택하세요.')
      const all = arms100(n),
        targets = unique(all.map((x) => x.to))
      if (!edge && (targets.length > 1 || n.route?.mode === 'branch'))
        throw Error('나뉜 경로에서 어느 조건 뒤에 넣을지 선택하세요.')
      const to = edge?.to ?? nextKey(n)
      const ids = edge?.ids?.length
        ? edge.ids
        : to
          ? all.filter((a) => a.to === to).map((a) => a.id)
          : ['ok']
      if (edge && edge.from !== id) throw Error('행을 다시 선택하세요.')
      id = insert100(d, id, ids, to, title, null)
      edge = undefined
    }
    added.push(id)
  }
  if (stage.trim()) membership100(d, added, stage)
  return id
}
// A new branch is inserted before an existing successor. The original continuation
// stays the common tail unless the author explicitly ends one of the new arms.
export function forkRows101(d, from, spec) {
  const n = d.nodes[from],
    stage = groupOf(d, from)
  if (!n || n.route?.mode === 'branch') throw Error('기존 분기의 조건 설정을 열어 주세요.')
  const tail = nextKey(n)
  const names = [spec.aName, spec.bName, spec.joinName].map((v) => v?.trim() || '')
  if (!names[0] || (!spec.skip && !names[1]) || (spec.join && !tail && !names[2]))
    throw Error('새 작업의 이름을 입력하세요.')
  const first = add100(d, names[0], null, stage)
  const paths = spec.additional || []
  if (paths.length > 5 || (paths.length && spec.by !== 'api'))
    throw Error('다른 조건은 5개까지 추가할 수 있어요.')
  const extra = paths.map((x) => {
    if (!x.name.trim()) throw Error('각 조건에 해당하는 작업 이름을 입력하세요.')
    return [add100(d, x.name.trim(), null, stage), x.id]
  })
  const other = spec.skip ? '' : add100(d, names[1], null, stage)
  const end = tail || (spec.join ? add100(d, names[2], null, stage) : '')
  const second = other || (spec.stopOther ? '' : end)
  if (!first || first === second) throw Error('서로 다른 경로를 선택해 주세요.')
  if (end) {
    control100(d, first, end)
    for (const [id] of extra) control100(d, id, end)
    if (other) control100(d, other, end)
  }
  if (spec.by === 'api') {
    if (!spec.api || !spec.rule || !linksOf(n).some((x) => x.id === spec.api))
      throw Error('연결된 API와 결과값을 다시 선택하세요.')
    // A new manual step can opt into the values behind its route. Keep
    // explicit references and the user's own instruction, never sample values.
    for (const [key, slot] of [[first, 'first'], ...extra, [other, 'second']]) {
      const review = spec.reviews?.[slot]
      if (!key || !review) continue
      const fields = review.fields
      const src = linksOf(n).find((x) => x.id === spec.api)
      if (
        n.local_result ||
        !review.name?.trim() ||
        !fields?.length ||
        fields.some((f) => !src.outputs?.includes(f))
      )
        throw Error('확인할 결과와 확인할 일을 다시 선택하세요.')
      const base = { job_id: from, connection_id: spec.api }
      const task = d.nodes[key]
      task.review_source = {
        ...base,
        ...(fields.length === 1 ? { field: fields[0] } : { columns: fields }),
        whenMissing: 'note',
      }
      delete task.review_hidden
      task.human_confirmation = true
      task.result_block = 'checklist'
      const basis = fields.map((field) => ({ ...base, field }))
      const ref = review.reference
      if (ref?.kind === 'previous') {
        const prior = { job_id: ref.job_id, connection_id: ref.connection_id, field: ref.field }
        task.review_source.additional = [{ ...prior, whenMissing: 'note' }]
        basis.push(prior)
      } else if (ref?.kind === 'input') {
        task.context_input = { job_id: ref.job_id, input: ref.input }
      }
      task.confirmation_items = [{ id: newId('check'), name: review.name.trim(), basis }]
    }
    const exceptions = (kind) => {
      const choice = spec.exception?.[kind] || 'keep'
      const targets = {
        keep: n.route?.[kind] || '',
        first,
        second,
        join: end,
        stop: '',
        ...Object.fromEntries(extra.map(([id, slot]) => [slot, id])),
      }
      if (!Object.hasOwn(targets, choice)) throw Error('결과 없음과 호출 실패의 다음 작업을 확인하세요.')
      return targets[choice]
    }
    n.route = {
      mode: 'branch',
      connection_id: spec.api,
      rules: [
        { ...spec.rule, to: first },
        ...extra.map(([id], i) => ({ ...spec.rule, value: paths[i].value, to: id })),
      ],
      otherwise: second,
      empty: exceptions('empty'),
      fail: exceptions('fail'),
    }
  } else {
    if (!spec.yes?.trim() || !spec.no?.trim() || spec.yes.trim() === spec.no.trim())
      throw Error('두 경로의 조건을 다르게 적어 주세요.')
    judge100(n, first, second, spec.yes, spec.no)
  }
  compile100(d)
  return from
}
function straight101(n) {
  const r = n?.route
  if (r?.mode === 'end') return true
  return r?.mode === 'next' && !!r.next && !r.fail && (!r.empty || r.empty === r.next)
}
// A one-in/one-out chain can be spliced after explicit preview. On a branch
// or a join the person editing the procedure must choose how it continues.
export function splicePlan101(d, keys) {
  if (keys.length !== 1 || !d?.canvas100) return null
  const k = keys[0],
    node = d.nodes[k],
    to = nextKey(node)
  if (!to || !straight101(node) || !d.nodes[to] || node.route?.empty) return null
  const incoming = rawJobs(d).filter((x) => arms100(x).some((a) => a.to === k))
  if (incoming.length !== 1) return null
  const [from] = incoming
  if (!straight101(from) || nextKey(from) !== k || from.route?.empty) return null
  if (!d.canvas100.entry || d.canvas100.entry === k) return null
  return { from: from.id, to }
}
function point101(n, to) {
  const before = nextKey(n),
    wasEmpty = !!before && n.route.empty === before
  if (!before || !to) {
    n.route = next100(n, to, wasEmpty ? to : '')
    return
  }
  put100(n, 'ok', to)
  if (wasEmpty) put100(n, 'empty', to)
}
// Reorder inside one unambiguous chain only. Reconnect neighbours as one
// history entry, never rewrite a branch, a join, or an input dependency.
export function moveRows101(def, from, to, ops = []) {
  const d = structuredClone(def)
  const list = rawJobs(d),
    i = list.findIndex((n) => n.id === from),
    j = list.findIndex((n) => n.id === to)
  if (i < 0 || j < 0 || i === j) throw Error('이동할 다른 행을 골라 주세요.')
  const lo = Math.min(i, j),
    hi = Math.max(i, j),
    segment = list.slice(lo, hi + 1)
  if (segment.some((n) => groupOf(d, n.id) !== groupOf(d, from)))
    throw Error('다른 단계로 옮길 때는 해당 작업들을 선택해 단계로 다시 묶으세요.')
  const next = successors100(list)
  const incoming = (key) => list.filter((n) => next.get(n.id)?.includes(key))
  const before = incoming(segment[0].id),
    after = nextKey(segment.at(-1))
  const err = '분기·합류를 지나 자동으로 순서를 바꿀 수 없어요. 다음 작업 칸에서 경로를 지정하세요.'
  if (
    before.length > 1 ||
    before.some((n) => !straight101(n)) ||
    (!before.length && segment[0].id !== d.canvas100.entry)
  )
    throw Error(err)
  for (const [k, n] of segment.entries()) {
    if (!straight101(n) || (k && (incoming(n.id).length !== 1 || nextKey(segment[k - 1]) !== n.id)))
      throw Error(err)
  }
  const changed = [...segment]
  changed.splice(j - lo, 0, changed.splice(i - lo, 1)[0])
  if (before.length) point101(before[0], changed[0].id)
  else d.canvas100.entry = changed[0].id
  if (
    segment.some(
      (n) => n.route?.empty && n.route.empty === n.route.next && n.id === changed.at(-1)?.id && !after,
    )
  )
    throw Error('결과가 없을 때의 경로가 사라집니다. 경로 설정에서 먼저 확인해 주세요.')
  changed.forEach((n, k) => point101(n, changed[k + 1]?.id || after))
  compile100(d)
  const indexes = new Map(rawJobs(d).map((n, i) => [n.id, i]))
  for (const n of rawJobs(d)) {
    const deps = [
      ...(n.deps || []),
      ...reviewSources(n).map((r) => r.job_id),
      ...comparisonJobs(n),
      n.context_input?.job_id,
      ...linksOf(n).flatMap((l) =>
        Object.values(l.inputs || {}).flatMap((v) => [v.result?.job_id, v.shared?.job_id]),
      ),
    ]
    if (deps.some((key) => key && key !== n.id && indexes.get(key) >= indexes.get(n.id)))
      throw Error('앞 작업의 입력이나 결과가 먼저 필요합니다. 값 연결을 확인하세요.')
  }
  if (ops?.length) {
    const fingerprint = (a) => a.id + '|' + a.message
    const old = new Set(pathIssues(project(outline(def), ops)).map(fingerprint))
    if (pathIssues(project(outline(d), ops)).some((x) => !old.has(fingerprint(x))))
      throw Error('이 순서에서는 먼저 필요한 작업 결과가 없습니다. 입력값의 출처를 확인하세요.')
  }
  const names = (nodes) =>
    [...before, ...nodes, ...(after ? [d.nodes[after]] : [])].map((n) => n.name).join('  →  ')
  return { d, from, before: names(segment), after: names(changed) }
}
export function pathCaption101(parts) {
  if (!parts.length) return '종료'
  if (parts.length === 1) return parts[0].text
  const ids = parts.map((x) => x.id)
  if (ids.length === 2 && ids.includes('empty') && ids.includes('fail')) return '없음 · 실패'
  if (ids.length === 2 && ids.includes('ok') && ids.includes('empty')) return '성공 · 없음'
  if (ids.length === 3 && ['other', 'empty', 'fail'].every((id) => ids.includes(id)))
    return '그 외 · 없음 · 실패'
  return parts.map((x) => x.text).join(' · ')
}
export function exitRows101(entry, f) {
  const groups = new Map()
  for (const e of entry.job.exits) {
    const target = f.byJob[e.to] ? e.to : ''
    if (!groups.has(target)) groups.set(target, [])
    groups.get(target).push(e)
  }
  if (!groups.size)
    return [
      {
        key: entry.job.id + '~end',
        from: entry.job.id,
        to: '',
        ids: [],
        label: '여기서 종료',
        full: '여기서 종료',
        parts: [],
        kind: 'end',
      },
    ]
  // Outer bends leave first. A port represents exactly the conditions shown.
  return [...groups.entries()]
    .map(([to, parts]) => {
      const ids = parts.map((p) => p.id),
        from = entry.job.id
      return {
        key: from + '~' + ids.join('~'),
        from,
        to,
        ids,
        parts,
        label: pathCaption101(parts),
        full: parts.map((e) => e.text).join(' · '),
        kind: parts.every((e) => ['fail', 'empty'].includes(e.kind))
          ? 'exception'
          : entry.job.route.mode === 'branch'
            ? 'condition'
            : 'normal',
      }
    })
    .sort((x, y) => (f.byJob[y.to]?.m ?? -1) - (f.byJob[x.to]?.m ?? -1))
}
const clamp = (lo, x, hi) => Math.min(hi, Math.max(lo, x))
export function layout101(
  f,
  { width = 700, editing = false, expand = true, folded = [], visibleLinks = true } = {},
) {
  const compact = width < 645,
    mobile = width < 435,
    items = [],
    tasks = new Map(),
    groups = []
  const multi =
    f.stages.length > 1 || f.stages.some((x) => !['작업 흐름', '업무 수행'].includes(x.stage.title))
  let y = 0
  for (const { stage, i, no } of f.stages) {
    const showGroup = !stage.loose101 && (multi || !['업무 수행', '작업 흐름'].includes(stage.title))
    const closed = folded.includes(stage.id)
    if (showGroup) {
      items.push({ id: '~' + stage.id, kind: 'stage', stage, i, no, y, h: 42, closed })
      groups.push(stage)
      y += 42
    }
    if (closed) continue
    for (const job of stage.jobs) {
      const entry = f.byJob[job.id],
        paths = exitRows101(entry, f)
      const count = job.apis.length,
        incoming = unique(job.incoming.map((e) => e.from))
      const step = mobile ? 31 : 33
      const inHeight = incoming.length > 1 ? Math.max(23, incoming.length * 8) : 0
      const apiH =
        expand && count
          ? count * (visibleLinks ? 52 : 35) + (editing ? 22 : 0)
          : count
            ? 42
            : editing
              ? 64
              : 48
      const routesH = paths.length * step
      const h = mobile
        ? Math.max(54, inHeight + 36) + Math.max(apiH, routesH, 55) + 23
        : Math.max(compact ? 107 : 87, apiH + 23, routesH + 23, inHeight + 60, inHeight * 2 + routesH + 9)
      const pathY = mobile
        ? h - Math.max(apiH, routesH, 55) - 12 + (Math.max(apiH, routesH, 55) - routesH) / 2
        : (h - routesH) / 2
      const node = { id: job.id, y, kind: 'job', h, entry, paths, step, pathY, incoming, apiH, inHeight }
      items.push(node)
      tasks.set(job.id, node)
      y += h
    }
  }
  const edges = []
  for (const n of tasks.values()) {
    n.paths.forEach((edge, i) => {
      const dest = tasks.get(edge.to)
      if (!dest) return
      // Nearest origin enters along the first point, avoiding coincident join stubs.
      const keys = dest.incoming
        .filter((k) => tasks.has(k))
        .sort((a, b) => tasks.get(b).y - tasks.get(a).y)
      const entryY =
        dest.incoming.length > 1
          ? 11 + keys.indexOf(n.id) * 8
          : mobile
            ? 23
            : Math.min(23, Math.floor(dest.pathY * 0.55))
      const sy = Math.round(n.y + n.pathY + (i + 0.5) * n.step)
      const ty = dest.y + Math.max(9, entryY)
      edges.push({ ...edge, sy, ty, sy0: sy - n.y, ty0: ty - dest.y })
    })
  }
  // Allocate short segments first. Two overlapping intervals never share a lane.
  const tracks = []
  for (const edge of edges.sort((a, b) => a.ty - a.sy - (b.ty - b.sy) || a.sy - b.sy)) {
    let lane = tracks.findIndex((t) => t.every((x) => x.ty + 5 < edge.sy || edge.ty + 5 < x.sy))
    if (lane < 0) lane = tracks.push([]) - 1
    tracks[lane].push(edge)
    edge.lane = lane
  }
  const gutter =
    f.jobs.length > 1
      ? Math.max(35, Math.min(mobile ? 85 : compact ? 99 : 154, 28 + 12 * tracks.length))
      : editing
        ? 26
        : 12
  const gap = Math.min(12, (gutter - 23) / Math.max(1, tracks.length - 1))
  const w = Math.max(210, width - gutter)
  for (const e of edges) {
    e.x = w
    e.rail = w + 14 + e.lane * gap
    e.crossings = edges
      .filter(
        (t) =>
          t.lane > e.lane &&
          ((t.sy > e.sy + 5 && t.sy < e.ty - 5) || (t.ty > e.sy + 5 && t.ty < e.ty - 5)),
      )
      .flatMap((t) => [t.sy, t.ty].filter((v) => v > e.sy + 5 && v < e.ty - 5))
  }
  for (const n of tasks.values()) {
    n.out = edges.filter((e) => e.from === n.id)
    n.in = edges.filter((e) => e.to === n.id)
  }
  return { items, tasks, edges, groups, width, height: y, w, gutter, compact, mobile }
}
export function arc101(x, sy, y, rail) {
  const sign = y > sy ? 1 : -1,
    r = Math.max(0, Math.min(8, (Math.abs(y - sy) - 2) / 2, rail - x - 4))
  return (
    'M ' +
    x +
    ' ' +
    sy +
    ' H ' +
    (rail - r) +
    ' Q ' +
    rail +
    ' ' +
    sy +
    ' ' +
    rail +
    ' ' +
    (sy + sign * r) +
    ' V ' +
    (y - sign * r) +
    ' Q ' +
    rail +
    ' ' +
    y +
    ' ' +
    (rail - r) +
    ' ' +
    y +
    ' H ' +
    (x + 2)
  )
}
