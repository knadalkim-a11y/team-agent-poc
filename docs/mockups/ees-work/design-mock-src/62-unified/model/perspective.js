// The business map is a projection of typed, versioned edges. A scenario selects
// the neighbourhood to frame. It cannot create an edge, or imply a run occurred.
import { graphSnapshot, knowledge as k } from '../knowledge.js'
import { topics, browse, tracks } from './business.js'
import { categories } from './plant.js'

export const purposes = Object.values(categories)
export const scenes = tracks.filter((t) => t.id !== 'return')
export const sceneFor = (pid) => scenes.find((t) => t.steps.includes(pid)) || scenes[0]

export function project(snapshot) {
  const index = new Map(snapshot.nodes.map((n) => [n.id, n]))
  const links = new Map()
  for (const edge of snapshot.edges) {
    if (!links.has(edge.source)) links.set(edge.source, [])
    links.get(edge.source).push(edge)
  }
  const out = (id, rel) => (links.get(id) || []).filter((e) => e.relation === rel)
  const events = [],
    roles = new Map(),
    outlines = new Map(),
    classifications = new Map()
  const positions = new Map(),
    fields = new Map()
  const note = (key, item) => {
    if (!fields.has(key)) fields.set(key, [])
    fields.get(key).push(item)
  }
  const pair = (w, topic) => w + '|' + topic
  for (const revision of snapshot.nodes.filter((n) => n.type === 'workflow')) {
    const pid = revision.workflowId
    const member = out(revision.id, 'CLASSIFIED_AS')[0]
    classifications.set(pid, { group: member.target.slice(8), edge: member.id })
    for (const edge of out(revision.id, 'INVOLVES')) roles.set(pair(pid, edge.target.slice(6)), edge)
    const level = out(revision.id, 'HAS_STAGE').map((edge) => {
      const stage = index.get(edge.target)
      const contents = out(stage.id, 'HAS_POSITION').map((connection) => {
        const position = index.get(connection.target)
        positions.set(position.id, { revision, stage, position })
        return { ...position, edge: connection.id }
      })
      return { ...stage, edge: edge.id, contents }
    })
    outlines.set(
      pid,
      level.sort((a, b) => a.order - b.order),
    )
  }
  for (const e of snapshot.edges.filter((e) => e.relation === 'BINDS')) {
    const a = positions.get(e.source),
      b = positions.get(e.target)
    if (!a || !b || a.revision.id !== b.revision.id)
      throw Error('Value edges require a single workflow revision')
    const output = index.get(e.output),
      input = index.get(e.input)
    const transfer = {
      id: e.id,
      from: a.position.jobId,
      to: b.position.jobId,
      source: output.key,
      target: input.key,
      output,
      input,
    }
    note(e.source, transfer)
    note(e.target, transfer)
  }
  for (const e of snapshot.edges.filter((e) => e.relation === 'ASSESSES')) {
    const origin = positions.get(e.source)
    const gate = index.get(e.target)
    const result = out(gate.id, 'MAY_START')
    for (const to of result) {
      const next = index.get(to.target)
      const evaluations = snapshot.edges.filter((r) => r.target === gate.id && r.relation === 'EVALUATES')
      const requests = evaluations.flatMap((r) => out(r.source, 'REQUESTED'))
      const receipts = requests.flatMap((r) => out(r.target, 'RECEIVED_AS'))
      const records = receipts
        .flatMap((r) => out(r.target, 'HANDLED_BY'))
        .filter((r) => out(r.target, 'SNAPSHOT_OF').some((s) => s.target === next.id))
      events.push({
        id: gate.id.slice(5),
        criterionId: gate.id,
        condition: gate.name,
        meaning: gate.criterion,
        from: origin.revision.workflowId,
        to: next.workflowId,
        job: origin.position.jobId,
        source: origin.revision,
        stage: origin.stage,
        position: origin.position,
        target: next,
        proof: [e.id, to.id],
        evaluated: evaluations.length > 0,
        requested: requests.length > 0,
        received: records.length > 0,
      })
    }
  }
  return { events, outlines, classifications, fields, role: (pid, topic) => roles.get(pair(pid, topic)) }
}

let model
export const context = () => (model ||= project(graphSnapshot()))
export function topicSelection(topic, pid) {
  const key = Object.hasOwn(topics, topic) ? topic : 'equipment'
  const candidates = browse(k, { subject: key })
  const samePurpose = candidates.find((r) => r.proc.category === k.procs[pid]?.category)
  const id = context().role(pid, key)
    ? pid
    : samePurpose?.proc.id || (key === 'equipment' ? 'shift' : candidates[0].proc.id)
  return ['bytopic', key, id]
}
export function networkRoute(pid, option) {
  const m = context(),
    edge = m.events.find((g) => g.id === option && (g.from === pid || g.to === pid))
  const scene = scenes.find((t) => 'path.' + t.id === option)
  return ['home', pid, edge?.id || (scene && 'path.' + scene.id)].filter(Boolean)
}
export function diagramRoute(pid, item) {
  const p = k.procs[pid],
    found = k.byProc[pid].find((x) => x.job.id === item)
  const step = /^step\.([1-9]\d*)$/.test(item) && Number(item.slice(5)) <= p.stages.length
  return ['outline', pid, found?.job.id || (step && item)].filter(Boolean)
}
export function resolveScene(pid, option) {
  const g = context().events.find((e) => e.id === option)
  return (
    scenes.find((s) =>
      g ? s.steps.includes(g.from) && s.steps.includes(g.to) : 'path.' + s.id === option,
    ) || sceneFor(pid)
  )
}
export function stageChoice(proc, item) {
  const place = k.byProc[proc.id].find((x) => x.job.id === item)
  const n =
    place?.job.stageNo || (/^step\.\d+$/.test(item) ? Number(item.slice(5)) : proc.id === 'shift' ? 2 : 1)
  const stages = context().outlines.get(proc.id)
  const stage = stages[n - 1] || stages[0]
  return { place, stage, stages }
}

// The graph contains the selected revision even if it is not a featured example.
// A shared subject is a class. Labels state the role in each procedure, never a
// statement about an individual machine, scheduling or form input bindings.
export function neighbourhood(pid, option, subject = '', limit = 4) {
  const m = context()
  const rows = browse(k, { subject })
  const scene = resolveScene(pid, option)
  const groups = purposes.map((group) => {
    const members = rows.map((r) => r.proc).filter((p) => m.classifications.get(p.id).group === group.id)
    const selected = members.find((p) => p.id === pid)
    const main = subject
      ? [selected || members[0]].filter(Boolean)
      : scene.steps.map((id) => members.find((p) => p.id === id)).filter(Boolean)
    const anchors = new Set(main)
    const rest = members.filter((p) => !anchors.has(p))
    const visible = rest.slice(0, limit)
    if (selected && !anchors.has(selected) && !visible.includes(selected))
      visible.splice(Math.max(0, visible.length - 1), 1, selected)
    const examples = [...main, ...visible].map((proc) => ({
      proc,
      featured: anchors.has(proc),
      edge: m.classifications.get(proc.id).edge,
      role: subject ? m.role(proc.id, subject) : undefined,
    }))
    return { group, count: members.length, examples }
  })
  const primary = groups.flatMap((g) => g.examples.filter((e) => e.featured))
  const ids = primary.map((a) => a.proc.id)
  const gates = subject ? [] : m.events.filter((e) => ids.includes(e.from) && ids.includes(e.to))
  return { scene, groups, gates, primary, count: rows.length, subject }
}
export function linkedTo(place) {
  if (!place) return []
  const proc = place.proc
  return (context().fields.get(place.id) || []).map((link) => ({
    ...link,
    from: k.byProc[proc.id].find((p) => p.job.id === link.from).job,
    to: k.byProc[proc.id].find((p) => p.job.id === link.to).job,
  }))
}
