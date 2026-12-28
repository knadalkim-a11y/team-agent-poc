// Derive the view from authorized exits. Never synthesize an edge or duplicate a job.
import { alternatives, incomingJobs } from './editor.js'
import { decide } from './routing.js'

const pointsAt = (edges, key) => edges.filter((e) => e.to === key)
function groupsFor(source, destinations) {
  if (!source || source.route.mode !== 'branch' || !destinations.every(Boolean)) return null
  const groups = destinations.map((job) => pointsAt(source.exits, job.id))
  if (groups.some((g) => !g.length) || groups.flat().length !== source.exits.length) return null
  return groups
}
function arrivesFrom(job, from) {
  const got = incomingJobs(job)
  return got.length === from.length && from.every((j) => got.includes(j.id))
}
// A later task may be reached by an earlier decision or a second decision.
// Only use the shortcut lane if every outgoing edge can be represented.
function nestedLayout(f, stage) {
  if (stage.jobs.length !== 2) return null
  const [review, work] = stage.jobs
  const at = f.byJob[review.id].m
  const source = f.jobs[at - 1]?.job,
    join = f.jobs[at + 2]?.job
  const groups = groupsFor(source, [review, work, join])
  const second = groupsFor(review, [work, join])
  if (
    !groups ||
    !second ||
    !arrivesFrom(review, [source]) ||
    !arrivesFrom(work, [source, review]) ||
    !arrivesFrom(join, [source, review, work])
  )
    return null
  if (work.exits[0]?.id !== 'ok' || work.exits[0].to !== join.id || work.exits.slice(1).some((e) => e.to))
    return null
  return {
    kind: 'nested',
    source,
    join,
    review,
    work,
    groups,
    second,
    stage,
    lanes: [
      { edges: groups[0], jobs: [review] },
      { edges: groups[1], jobs: [work] },
      { edges: groups[2], jobs: [] },
    ],
  }
}
export function routeLayouts(f) {
  const { layouts, splits } = alternatives(f)
  const merged = new Set()
  for (const { stage } of f.stages) {
    const parallel = layouts.get(stage.id)
    if (parallel) {
      const complete = arrivesFrom(
        parallel.join,
        parallel.lanes.map((l) => l.jobs.at(-1)),
      )
      if (complete && parallel.lanes.every((l) => l.jobs.length === 1)) {
        layouts.set(stage.id, {
          ...parallel,
          kind: 'parallel',
          stage,
          groups: parallel.lanes.map((l) => l.edges),
        })
        merged.add(parallel.join.id)
      }
      continue
    }
    const layout = nestedLayout(f, stage)
    if (!layout) continue
    layouts.set(stage.id, layout)
    splits.add(layout.source.id)
    merged.add(layout.join.id)
    merged.add(layout.work.id)
  }
  return { layouts, splits, merged }
}

export const samples = [
  ['all', '전체 경로'],
  ['normal', '정상'],
  ['issue', '이상'],
  ['empty', '결과 없음'],
  ['fail', '호출 실패'],
]
// Only compare shared sample inputs for the two original, unmodified training contracts.
export function comparable(proc) {
  return (
    ['shift', 'inspection'].includes(proc?.alias) &&
    proc.version === 1 &&
    proc.jobs[0]?.op?.id === 'api-ees-v1-state'
  )
}
export function tracePath(p, sample, verdict = 'issue') {
  if (sample === 'all' || !samples.some(([id]) => id === sample)) return null
  const jobs = Object.create(null),
    order = []
  const value = sample === 'issue' ? '이상' : '정상'
  let k = p.steps[0]?.key
  while (k && p.byId.has(k) && !jobs[k]) {
    const step = p.byId.get(k)
    const first = order.length === 0
    const human = !!step.node.route?.judge
    const state =
      first && ['empty', 'fail'].includes(sample)
        ? sample
        : human && verdict === 'issue'
          ? 'action_required'
          : human
            ? 'completed'
            : 'ok'
    const e = decide(p, k, state, first && state === 'ok' ? [{ state: value }] : [])
    order.push(k)
    jobs[k] = { key: e?.id, to: e?.to || '', human, no: step.no }
    k = e?.to
  }
  return { jobs, order, asks: order.some((k) => jobs[k].human) }
}
