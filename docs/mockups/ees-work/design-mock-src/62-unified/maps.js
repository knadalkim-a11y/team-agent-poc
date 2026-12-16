import { orbit, spread, sector, components } from './layout.js'
import { traces } from './evidence.js'
// These are projections of the very same #56–59 fixtures as the guide and tools.
// Only coordinates and representative choices are presentation data.
import { knowledge as k } from './knowledge.js'
import { SYSTEMS } from './model/model.js'
import { categories } from './model/plant.js'
import { rules, related } from './model/business.js'
import { sections, branchFor, familyFor, roleFor, inItem } from './context/context.js'
import { apiIndex } from './catalog/api59.js'
import { apiRoute } from './navigation.js'

const point = (id, name, where, kind, tone, more = {}) => ({ id, name, where, kind, tone, ...more })
const edge = (a, b, type = 'member', label = '', arc = 0) => ({ a, b, type, label, arc })
const procPoint = (proc, where, opts = {}) =>
  point(proc.id, proc.name, where, 'proc', proc.category, { proc, ...opts })
const goalNames = ['setup', 'ops', 'incident']
export const goalLegend = goalNames.map((id) => [id, categories[id].name])
const allLayout = {
  EMS: [50, 23, 50, 17],
  MES: [18, 68, 14, 67],
  FDC: [82, 68, 86, 67],
  ems1: [35, 46, 30, 34],
  ems2: [64, 44, 70, 34],
  ems3: [24, 6, 6, 10],
  ems4: [50, 0, 50, 0],
  ems5: [76, 6, 94, 10],
  mes1: [10, 35, 0, 45],
  mes2: [1, 61, 0, 82],
  mes3: [3, 89, 7, 100],
  mes4: [23, 100, 35, 83],
  mes5: [36, 81, 33, 52],
  fdc1: [90, 35, 100, 45],
  fdc2: [62, 78, 67, 52],
  fdc3: [77, 100, 65, 83],
  fdc4: [97, 89, 93, 100],
  fdc5: [99, 61, 100, 82],
}
const oneLayout = [
  [3, 31],
  [50, 4],
  [97, 31],
  [82, 92],
  [18, 92],
]
const singleSystem = (sys) => Object.values(sections).filter((s) => s.area.system === sys)
function overview(id, focus, anchor, jid) {
  const all = id === 'all'
  const systems = all ? Object.keys(SYSTEMS) : [id]
  const areas = systems.flatMap(singleSystem)
  const pick = focus || (all ? 'ems1' : id)
  const nodes = systems.map((s) =>
    point(s, s, all ? allLayout[s] : [50, 48], 'system', 'setup', { sections: singleSystem(s) }),
  )
  const links = []
  for (const [i, section] of areas.entries()) {
    const a = section.area
    nodes.push(
      point(
        a.id,
        a.name,
        all ? allLayout[a.id] || orbit(i, areas.length) : oneLayout[i] || orbit(i, areas.length),
        'area',
        'focus',
        { section },
      ),
    )
    links.push(edge(a.system, a.id))
  }
  // Collapse reciprocal handoffs into one line with two arrowheads, never
  // infer a handoff from common APIs. Include immediate neighbours of EMS 1.
  const visible = new Set(areas.map((t) => t.area.id))
  const around = new Set([pick])
  if (pick === 'ems1') around.add('ems2')
  if (systems.includes(pick)) for (const a of singleSystem(pick)) around.add(a.area.id)
  for (const r of rules) {
    const a = k.procs[r.from].area,
      b = k.procs[r.to].area
    if (!visible.has(a) || !visible.has(b) || a === b || (!around.has(a) && !around.has(b))) continue
    const both = links.find((t) => t.type === 'arrow' && t.a === b && t.b === a)
    if (both) both.type = 'both'
    else if (!links.some((t) => t.a === a && t.b === b)) links.push(edge(a, b, 'arrow'))
  }
  return {
    kind: 'all',
    anchor: sections[focus]?.forProc[anchor] ? k.procs[anchor] : null,
    anchored: k.byProc[anchor]?.find((p) => p.job.id === jid),
    id,
    key: 'overview:' + id,
    pick,
    nodes,
    links,
    areas,
    legend: [['member', '소속'], ...(links.some((l) => l.type !== 'member') ? [['arrow', '인계']] : [])],
    choose: (n) => ['atlas', id, n.id],
  }
}
function branches(id, pid, style) {
  const section = sections[id]
  const { area, items } = section
  const { proc, item } = branchFor(section, pid)
  const pick = style === 'root' ? id : !pid || style === 'branch' ? item.id : proc.id
  const nodes = [point(id, area.name, [2, 47, 0, 47], 'area', 'setup', { section })]
  const links = []
  items.forEach((t, i) => {
    const y = spread(i, items.length, 1, 97),
      offset = Math.sin((Math.PI * i) / Math.max(1, items.length - 1))
    nodes.push(
      point(t.id, t.name, [25 + offset * 12, y, 32 + offset * 5, y], 'scope', 'focus', {
        item: t,
        index: t.number,
      }),
    )
    links.push(edge(id, t.id))
  })
  const { shown } = sector(item.rows, proc, 4)
  const ys =
    { 1: [47], 3: [10, 45, 82], 4: [6, 32, 59, 86] }[shown.length] ||
    shown.map((_, i) => spread(i, shown.length))
  shown.forEach((p, i) => {
    const short =
      item.number && p.name.startsWith(item.name)
        ? p.name.slice(item.name.length).trim() || p.name
        : p.name
    nodes.push(
      procPoint(p, [[76, 91, 91, 76][i], ys[i], 87, ys[i]], { short, tag: categories[p.category].name }),
    )
    links.push(edge(item.id, p.id, 'branch'))
  })
  return {
    kind: 'area',
    key: 'area:' + id,
    pick,
    nodes,
    links,
    section,
    proc,
    item,
    legend: [
      ['member', id === 'ems1' ? '점검 범위' : '업무 범위'],
      ['branch', '선택한 범위의 절차'],
    ],
    choose: (n) =>
      [
        'atlas',
        id,
        n.proc?.id || (n.item ? inItem(n.item, proc).id : proc.id),
        n.item ? 'branch' : n.proc ? null : 'root',
      ].filter(Boolean),
  }
}

const handoffLayout = {
  transfer: [6, 17, 8, 1],
  shift: [43, 33, 11, 40],
  incident: [77, 48, 90, 40],
  anomaly: [92, 3, 90, 1],
  analysis: [69, 94, 90, 93],
  regular: [16, 87, 10, 93],
  work101: [7, 32, 50, 2],
  production: [50, 64, 50, 47],
  quality: [93, 32, 50, 93],
}
export const handoffGroups = components(rules)
const shortGates = { 'incident-shift': '복구 후 교대', 'anomaly-incident': '긴급 경보 판정' }
function handoff(id) {
  const proc = k.procs[id],
    group = handoffGroups.find((g) => g.includes(id)) || [id]
  if (group.length === 1) {
    const section = sections[proc.area],
      item = section.forProc[id]
    const others = item.rows.filter((p) => p !== proc)
    const scope = item.name
    const nodes = [procPoint(proc, [50, 42, 50, 42], { tag: '선택한 절차' })]
    const links = []
    for (const [i, p] of others.entries()) {
      const where =
        others.length === 3
          ? [
              [50, 2, 50, 2],
              [8, 85, 6, 84],
              [92, 85, 94, 84],
            ][i]
          : orbit(i, others.length)
      nodes.push(procPoint(p, where, { tag: categories[p.category].name }))
      links.push(edge(id, p.id, 'member'))
    }
    return {
      kind: 'home',
      key: 'family:' + item.id + ':' + id,
      proc,
      pick: id,
      nodes,
      links,
      group,
      scope,
      others,
      legend: [['member', '같은 업무 범위 · ' + scope]],
      choose: (n) => ['home', n.id],
      adjacent: [],
    }
  }
  const nodes = group.map((pid, i) =>
    procPoint(
      k.procs[pid],
      handoffLayout[pid] || orbit(i, group.length),
      group.length === 1 ? { tag: '등록된 인계 조건이 없습니다' } : {},
    ),
  )
  const links = rules
    .filter((r) => group.includes(r.from) && group.includes(r.to))
    .map((r) => {
      const reverse = rules.find((x) => x.from === r.to && x.to === r.from)
      const bend = reverse ? (r.from === 'shift' ? -0.48 : -0.67) : 0
      return { ...edge(r.from, r.to, 'arrow', shortGates[r.id] || r.condition, bend), rule: r }
    })
  return {
    kind: 'home',
    key: 'handoff:' + group[0],
    proc,
    pick: id,
    nodes,
    links,
    group,
    legend: goalLegend,
    choose: (n) => ['home', n.id],
    adjacent: related(id),
  }
}
function subject(id, pid, style) {
  const family = familyFor(id)
  const { proc } = roleFor(family, pid)
  const pick =
    !pid || style === 'topic' ? 'topic' : style === 'purpose' ? 'goal-' + proc.category : proc.id
  const nodes = [point('topic', family.name, [50, 2], 'topic', 'focus', { family })]
  const links = []
  for (const [i, g] of family.groups.entries()) {
    const row = g.rows.find((r) => r.proc.id === proc.id) || g.rows[0]
    const pos = [9, 50, 91][i],
      mx = [1, 50, 99][i]
    nodes.push(
      point('goal-' + g.id, g.name + ' ' + g.rows.length, [pos, 45, mx, 43], 'purpose', g.id, {
        group: g,
        row,
      }),
    )
    nodes.push(procPoint(row.proc, [pos, 93, mx, 91], { role: row.role, group: g }))
    links.push(edge('topic', 'goal-' + g.id), edge('goal-' + g.id, row.proc.id, 'member', row.role))
  }
  return {
    kind: 'subjects',
    key: 'subject:' + family.id,
    nodes,
    links,
    proc,
    family,
    pick,
    legend: [['member', '목적별 대표 절차']],
    choose: (n) =>
      [
        'subjects',
        family.id,
        n.proc?.id || n.row?.proc.id || proc.id,
        n.kind === 'topic' ? 'topic' : n.kind === 'purpose' ? 'purpose' : null,
      ].filter(Boolean),
  }
}

// A repeated call is an occurrence at a job, not a new API. Trace the actual
// job-to-job binding even when both endpoints reuse an operation.
export function transfersFor(pid) {
  const rows = []
  for (const place of k.byProc[pid]) {
    for (const input of place.inputs) {
      if (!input.from?.tid || !place.tid) continue
      const from = input.from,
        field = k.apis[from.job.api].outputs[input.ref.key]
      rows.push({
        from,
        to: place,
        key: input.ref.key,
        input: input.key,
        label: field.name,
        target: input.field.name,
      })
    }
  }
  return rows
}
const apiSpots = {
  2: [
    [15, 20, 14, 6],
    [85, 80, 86, 90],
  ],
  3: [
    [50, 1, 50, 0],
    [5, 81, 5, 87],
    [95, 81, 95, 87],
  ],
  4: [
    [9, 8, 4, 6],
    [91, 8, 96, 6],
    [9, 83, 4, 86],
    [91, 83, 96, 86],
  ],
  6: [
    [50, 1, 50, 0],
    [89, 21, 96, 20],
    [11, 21, 4, 20],
    [50, 93, 50, 94],
    [11, 68, 4, 65],
    [89, 68, 96, 65],
  ],
  7: [
    [50, 0, 50, 0],
    [92, 17, 96, 17],
    [96, 56, 99, 54],
    [74, 91, 85, 93],
    [26, 91, 15, 93],
    [4, 56, 1, 54],
    [8, 17, 4, 17],
  ],
}
function apiMap(pid, jid, style) {
  const proc = k.procs[pid],
    uses = k.byProc[pid].filter((p) => p.tid),
    op = new Map()
  for (const p of uses) {
    const id = p.job.api
    if (!op.has(id)) op.set(id, [])
    op.get(id).push(p)
  }
  const nodes = [procPoint(proc, [50, 43, 50, 44], { tone: 'focus' })],
    links = []
  const used = style === 'used' && pid === 'shift'
  const selected = uses.find((p) => p.job.id === jid)
  const operations = [...op.keys()]
  const { shown } = sector(operations, selected?.job.api)
  const allNodes = []
  let index = 0
  for (const [id, positions] of op) {
    const api = apiIndex[id]
    const place = positions.find((p) => p.job.id === jid) || positions[0]
    const node = point(
      'op-' + id,
      api.name,
      apiSpots[shown.length]?.[index] || orbit(index, shown.length),
      'api',
      'ops',
      {
        api,
        positions,
        place,
      },
    )
    allNodes.push(node)
    if (!shown.includes(id)) continue
    nodes.push(node)
    index++
    links.push(edge(pid, 'op-' + id))
  }
  const planned = transfersFor(pid)
  const transfers = used
    ? planned.flatMap((t) =>
        traces
          .filter(
            (v) => v.source === t.from && v.target === t.to && v.key === t.key && v.input.key === t.input,
          )
          .map((v) => ({ ...t, proof: v, label: t.label + ' · ' + v.origin.attempt + '차' })),
      )
    : planned
  const sample =
    selected ||
    uses.find((p) => p.job.id === proc.entry && p.consumers.length) ||
    uses.find((p) => p.consumers.length)
  const current = transfers.filter((t) =>
    selected ? t.from === selected || t.to === selected : t.from === sample,
  )
  for (const transfer of current) {
    const from = 'op-' + transfer.from.job.api,
      to = 'op-' + transfer.to.job.api
    if (from === to || !shown.includes(transfer.from.job.api) || !shown.includes(transfer.to.job.api))
      continue
    const existing = links.find((l) => l.a === from && l.b === to)
    if (existing) {
      if (!existing.label.includes(transfer.label)) existing.label += ' · ' + transfer.label
    } else links.push(edge(from, to, 'field', transfer.label))
  }
  return {
    kind: 'apis',
    allNodes,
    used,
    planned,
    key: 'apis:' + pid,
    nodes,
    links,
    proc,
    uses,
    transfers,
    sample,
    selected,
    pick: selected ? 'op-' + selected.job.api : proc.id,
    legend: [
      ['member', '호출'],
      ...(links.some((link) => link.type === 'field')
        ? [['field', used ? '입력에 쓴 시도' : selected ? '결과 전달' : '결과 전달 예시']]
        : []),
    ],
    choose: (n) => [...apiRoute(pid, n.place?.job.id), ...(used && n.place ? ['used'] : [])],
  }
}
export function makeMap([view, id, job, style, last]) {
  const m =
    view === 'apis'
      ? apiMap(id, job, style)
      : view === 'home'
        ? handoff(id)
        : view === 'subjects'
          ? subject(id, job, style)
          : Object.hasOwn(sections, id)
            ? branches(id, job, style)
            : overview(id, job, style, last)
  m.focus = m.nodes.find((n) => n.id === m.pick)
  return m
}
