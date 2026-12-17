// A guide orders the published positions. Only an explicit binding draws a
// field connector. A position's number describes its place in the document.
import { knowledge as k } from '../knowledge.js'
import { normalizeSearch, related, limits } from '../model/business.js'
import { subjectEvidence } from '../semantics.js'

export const purposesOf = (proc) => proc.purposes || [proc.category]

export const emptyFilters = { q: '', purpose: '', system: '', subject: '', saved: false, sort: false }
const lookups = k.procedures.map((proc) => {
  const roles = subjectEvidence(proc)
  const names = [proc.name, proc.system, ...roles.map((r) => r.name)].map(normalizeSearch)
  const steps = k.byProc[proc.id].map((p) => {
    const op = k.tasks[p.tid]?.operation
    return { job: p.job, names: [p.job.name, p.job.stageName, op?.name, op?.path].map(normalizeSearch) }
  })
  return { proc, roles, names, steps }
})

// Some roles (reviewer, criterion, ...) exist only on individual tasks.
export const procedureSubjects = new Set(lookups.flatMap(({ roles }) => roles.map((r) => r.id)))

export function catalog(filters = emptyFilters, pins = []) {
  const { q, purpose, subject, system, saved, sort } = filters
  const term = normalizeSearch(q)
  const entries = []
  for (const { proc, roles, names, steps } of lookups) {
    if (
      (purpose && !purposesOf(proc).includes(purpose)) ||
      (subject && !roles.some((r) => r.id === subject)) ||
      (system && proc.system !== system) ||
      (saved && !pins.includes(proc.id))
    )
      continue
    const match = !term || names.some((n) => n.includes(term))
    const hit = term
      ? steps.find(
          ({ job, names }) =>
            job.no === term || job.stageNo + '.' === term || names.some((n) => n.includes(term)),
        )?.job
      : undefined
    if (match || hit)
      entries.push({ proc, hit, title: match, subject: roles.find((r) => r.id === subject) })
  }
  return entries.sort(
    (a, b) =>
      Number(b.title) - Number(a.title) || (sort ? a.proc.name.localeCompare(b.proc.name, 'ko') : 0),
  )
}
export function guideRoute(pid = 'shift', jid = '', reading = false) {
  if (!Object.hasOwn(k.procs, pid)) return ['procedures', 'shift']
  const found = k.byProc[pid].find((p) => p.job.id === jid)
  return [
    'procedures',
    pid,
    found?.job.id || (reading ? k.byProc[pid][0].job.id : ''),
    reading ? 'read' : '',
  ].filter(Boolean)
}

export function guideFor(pid) {
  const proc = k.procs[pid]
  const places = k.byProc[pid]
  const stages = proc.stages.map((stage, i) => ({
    id: stage.id,
    name: stage.name,
    number: i + 1,
    places: places.filter((p) => p.job.stageNo === i + 1),
  }))
  // Explicit prerequisites gate completion. Keep them separate from the fields
  // consumed by an API, even if the same two positions have both connections.
  const afterCompletion = new Map(places.map((p) => [p, []]))
  for (const to of places) {
    for (const from of to.deps) afterCompletion.get(from).push(to)
  }
  const transitions = related(pid)
  return {
    proc,
    places,
    stages,
    afterCompletion,
    ...limits(proc),
    roles: subjectEvidence(proc),
    incoming: transitions.filter((g) => g.to === pid),
    gates: transitions.filter((g) => g.from === pid),
  }
}
export function focusOf(guide, jid = '') {
  return guide.places.find((p) => p.job.id === jid) ?? guide.places[0]
}

const sourceNames = { context: '업무 환경', constant: '고정값', user: '담당자 입력' }
export function trace(place) {
  const task = k.tasks[place.tid]
  if (!task) return null
  const op = task.operation
  const sources = place.inputs.map((i) => ({
    job: i.from?.job,
    name: i.from?.job.name || sourceNames[i.ref.kind],
    text: i.output?.name || i.field.name,
    field: i.field.name,
    producer: i.ref.key ?? String(i.ref.value ?? ''),
    consumer: i.key,
    kind: i.ref.kind,
  }))
  const targets = place.consumers.map((c) => {
    const dest = k.byProc[place.proc.id].find((p) => p.job.id === c.to.id)
    const input = dest.inputs.find((i) => i.key === c.input)
    return {
      job: c.to,
      name: c.to.name,
      text: op.outputs[c.key].name,
      field: input.field.name,
      producer: c.key,
      consumer: c.input,
      kind: 'result',
    }
  })
  const retained = Object.keys(op.outputs)
    .filter((key) => !targets.some((t) => t.producer === key))
    .map((key) => ({ key, name: op.outputs[key].name }))
  return { op, task, sources, targets, retained }
}
export function positionHits(guide, query) {
  const term = normalizeSearch(query)
  return guide.places.filter(({ job, tid }) => {
    const op = k.tasks[tid]?.operation
    if (/^\d+$/.test(term)) return job.stageNo === Number(term)
    return (
      !term ||
      job.no === term ||
      job.stageNo + '.' === term ||
      [job.name, job.stageName, op?.name, op?.path].some((v) => normalizeSearch(v).includes(term))
    )
  })
}
