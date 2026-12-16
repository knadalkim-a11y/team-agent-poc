import { orbit, sector } from './layout.js'
import { traces } from './evidence.js'
import { knowledge as k } from './knowledge.js'
import { apiIndex } from './catalog/api59.js'
import { apiRoute } from './navigation.js'

const point = (id, name, where, kind, tone, more = {}) => ({ id, name, where, kind, tone, ...more })
const edge = (a, b, type = 'member', label = '', arc = 0) => ({ a, b, type, label, arc })
const procPoint = (proc, where, opts = {}) =>
  point(proc.id, proc.name, where, 'proc', proc.category, { proc, ...opts })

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
// One operation may be used in many jobs. Count its input bindings per field,
// retaining the receiving position so a summary can always open the exact job.
export function inputGroups(positions) {
  const fields = new Map()
  for (const place of positions) {
    for (const input of place.inputs) {
      const { key, ref, field } = input
      if (!fields.has(key)) fields.set(key, { key, name: field.name, count: 0, groups: [] })
      const summary = fields.get(key)
      let group = summary.groups.find((g) => g.kind === ref.kind)
      if (!group) {
        group = { kind: ref.kind, entries: [] }
        summary.groups.push(group)
      }
      summary.count++
      group.entries.push({ place, input })
    }
  }
  return [...fields.values()]
}

function transferCaption(t, positions) {
  if (t.proof || positions.length === 1) return t.label
  // Only count matches for this source operation and this exact field pair.
  const matches = positions.filter((p) =>
    p.inputs.some((i) => i.key === t.input && i.from?.job.api === t.from.job.api && i.ref.key === t.key),
  )
  return t.label + ' · ' + positions.length + '곳 중 ' + matches.length + '곳'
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
export function makeMap([, pid, jid, style]) {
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
        fields: positions.length > 1 ? inputGroups(positions) : [],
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
    const caption = transferCaption(transfer, op.get(transfer.to.job.api))
    if (existing) {
      if (!existing.label.includes(caption)) existing.label += ' · ' + caption
    } else links.push(edge(from, to, 'field', caption))
  }
  const pick = selected ? 'op-' + selected.job.api : proc.id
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
    pick,
    focus: nodes.find((n) => n.id === pick),
    legend: [
      ['member', 'API 사용'],
      ...(links.some((link) => link.type === 'field')
        ? [
            [
              'field',
              used
                ? '실제 수신 기록'
                : current.length === transfers.length
                  ? '입력 연결 설정'
                  : selected
                    ? '선택 작업의 입력 연결'
                    : '입력 연결 예시',
            ],
          ]
        : []),
    ],
    choose: (n) => [...apiRoute(pid, n.place?.job.id), ...(used && n.place ? ['used'] : [])],
  }
}
