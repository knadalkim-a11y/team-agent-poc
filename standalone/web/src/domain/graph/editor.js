import { reviewSources, packSources, checkRefs } from '../reviewRefs.js'
import { optionalSource, visibleInput } from '../fields.js'
import { deliveryCoverage } from './routing.js'
import { meaningError } from '../outcomes.js'
// A view of the GSOP. Only stable job, connection and field IDs cross the editor boundary.
import { newId } from './actions.js'
import { makeKey, linksOf, inputRefs, labelOf } from '../connections/plan.js'
import { policy, stepsOut, jobOf, writePolicy, following } from './routing.js'

export const stageTitle = (s) => s.title || '단계 이름 입력'
export const jobTitle = (j) => j.title || '작업 이름 입력'
export const neighbors = (f, key) => {
  const i = f.byJob[key].m
  return [f.jobs[i - 1], f.jobs[i + 1]]
}
// Published edges use the authorization-checked navigation captions from
// loadPublication. Never derive display text from a private rule's operand.
function exitsFor(p, key, published) {
  const exits = stepsOut(p, key, !!p.canvas100 && !published)
  if (!published) return exits
  const visible = published.byId.get(key)?.outcomes || []
  return exits.map((exit, i) => {
    const caption = visible[i]
    const fallback = exit.kind === 'match' ? '조건 ' + (i + 1) : exit.text
    const text = caption?.caption && caption.to === (exit.to || '') ? caption.caption : fallback
    return { ...exit, text }
  })
}
export function graph(p, published = null) {
  const f = {
    jobs: [],
    stages: [],
    apis: [],
    byJob: Object.create(null),
    byApi: Object.create(null),
    byStage: Object.create(null),
  }
  for (const [i, s] of p.stages.entries()) {
    const stage = { id: s.key, title: s.name, jobs: [], loose101: !!s.loose100 }
    const entry = { stage, i, no: String(i + 1).padStart(2, '0') }
    f.stages.push(entry)
    f.byStage[s.key] = entry
    for (const [k, step] of s.steps.entries()) {
      const job = {
        id: step.key,
        title: step.title,
        confirm: !step.calls.length || step.node.human_confirmation !== false,
        route: policy(p, step.key),
        apis: [],
        step,
        exits: exitsFor(p, step.key, published),
        incoming: [],
      }
      const item = { job, stage, k, i, m: step.index, no: step.no }
      f.jobs.push(item)
      f.byJob[step.key] = item
      stage.jobs.push(job)
      for (const [index, call] of step.calls.entries()) {
        const id = makeKey(step.key, call.l.id)
        const api = { id, link: call.l.id, title: call.title, call, inputs: {}, slot: index + 1 }
        for (const [name, src] of Object.entries(call.l.inputs)) {
          const r = src.result
          if (!r) continue
          const field = jobOf(p, r.job_id)
            ?.calls.find((c) => c.l.id === r.connection_id)
            ?.fields.find((x) => x.key === r.field)
          api.inputs[name] = {
            via: 'result',
            ref: makeKey(r.job_id, r.connection_id),
            column: labelOf(field) || r.field,
          }
        }
        const port = { ...item, ...api }
        job.apis.push(api)
        f.apis.push(port)
        f.byApi[id] = port
      }
    }
  }
  for (const { job } of f.jobs)
    for (const exit of job.exits) {
      const dest = f.byJob[exit.to]?.job
      if (dest) dest.incoming.push({ from: job.id, exit })
    }
  return f
}

export const incomingJobs = (job) => [...new Set(job.incoming.map((e) => e.from))]
export function attachRoute(def, p, key, exit, to) {
  const j = jobOf(p, key)
  if (!j || (to && !(jobOf(p, to)?.index > j.index))) return false
  const edge = stepsOut(p, key).find((e) => e.id === exit)
  if (!edge && (exit !== 'ok' || stepsOut(p, key).length)) return false
  if (edge?.to === to) return false
  const s = policy(p, key)
  if (exit === 'ok') {
    // An implicit successful read, including zero rows, continues in order.
    // Only a separately configured empty outcome should break that convention.
    const part = { mode: 'next', next: to }
    if (!j.node.route || s.mode === 'end') part.empty = to
    writePolicy(def, p, key, part)
  } else if (edge.rule) {
    writePolicy(def, p, key, { rules: s.rules.map((r) => (r === edge.rule ? { ...r, to } : r)) })
  } else writePolicy(def, p, key, { [exit === 'other' ? 'otherwise' : exit]: to })
  return true
}

// A request input exists even on the failure/empty exits. An API result may not.
// At a join only offer required scalar inputs known along every incoming path.
export function contextChoices(p, key, facts = pathIssues(p, true)) {
  const asked = facts.get(key)?.asked
  const end = p.byId.get(key)?.index
  if (!asked?.size || end == null) return []
  return p.steps.slice(0, end).flatMap((s) =>
    (s.node.inputs || []).flatMap((f) =>
      visibleInput(f) && f.required && asked.has(f.id)
        ? [
            {
              job_id: s.key,
              input: f.id,
              label: f.label || f.name || f.id,
              title: s.no + ' ' + s.title,
            },
          ]
        : [],
    ),
  )
}
function checkReview(p, s, known, defaultJudgments, warnings) {
  const context = s.node.context_input
  if (context) {
    const parent = p.byId.get(context.job_id)
    const field = parent?.node.inputs?.find((v) => v.id === context.input)
    if (
      !field?.required ||
      !visibleInput(field) ||
      parent.index >= s.index ||
      !known.asked.has(context.input)
    )
      warnings.push({
        id: s.key,
        message: s.no + ' ' + s.title + ' · 모든 경로에서 받을 수 있는 처음 입력값을 다시 선택하세요.',
      })
  }
  const refs = reviewSources(s.node)
  if ((s.node.judgments ?? defaultJudgments)?.length) {
    const prefix = s.no + ' ' + s.title + ' · 사용자 정의 판정을 사용 중입니다. '
    if (s.node.route?.judge)
      warnings.push({
        id: s.key,
        message: prefix + '실행 조건에서 판정 분기를 ‘다음 작업’으로 변경하세요.',
      })
    if (refs.some((r) => r.whenMissing === 'note'))
      warnings.push({
        id: s.key,
        message: prefix + '‘결과가 없을 때’를 ‘결과가 있을 때만 표시’로 변경하세요.',
      })
  }
  for (const review of refs) {
    const c =
      !review.field && !optionalSource(review)
        ? { possible: known.done.has(review.job_id), partial: false }
        : deliveryCoverage(p, review.job_id, s.key)
    if (!c.possible || (c.partial && !optionalSource(review)))
      warnings.push({
        id: s.key,
        message: c.possible
          ? s.no + ' 일부 경로에는 이전 결과가 없습니다. ‘결과가 없을 때’를 선택하세요.'
          : s.no + ' 이 작업으로 오는 경로에 조회 결과가 없습니다. 출처를 바꾸세요.',
      })
  }
}
function checkSharedInput(p, s, a, known, warnings) {
  if (!a.src.shared) return
  const origin = p.byId.get(a.src.shared.job_id)
  const ref = origin?.calls.find((c) => c.l.id === a.src.shared.connection_id)
  const position = s.calls.indexOf(ref)
  const local = origin === s && position >= 0 && position < s.calls.findIndex((c) => c.l.id === a.link.id)
  if (ref?.l.inputs[a.src.shared.name]?.input !== a.src.input || !(local || known.asked.has(a.src.input)))
    warnings.push({
      id: s.key,
      link: a.link.id,
      message:
        s.no +
        ' ' +
        a.label +
        '의 원래 입력을 모든 경로에서 얻을 수 없습니다. 입력 출처를 다시 고르세요.',
    })
}
// A confirmed empty collection is distinct from an absent/failed source.
// Implicit sequences continue on a confirmed empty result. For an explicit
// policy only the shared success/zero route can pass an empty iteration.
// The request planner emits zero calls for zero rows, never a blank parameter.
export function receivesResult100(p, known, ref) {
  if (!ref || !known) return false
  if (known.data.has(ref.job_id)) return true
  if (!known.done.has(ref.job_id)) return false
  const step = p.byId.get(ref.job_id),
    route = step?.node.route
  if (!step || (route && (route.mode !== 'next' || !route.next || route.empty !== route.next)))
    return false
  const call = step.calls.find((c) => c.l.id === ref.connection_id)
  if (!call || (route && call.l.id !== route.connection_id)) return false
  const field = call.fields.find((f) => f.path === ref.field)
  return !!field && (ref.mode === 'each' || (ref.mode === 'one' && field.file99 === true))
}
function checkInputs(p, s, known, warnings) {
  const sources = new Set()
  for (const a of s.inputs) {
    checkSharedInput(p, s, a, known, warnings)
    for (const file of a.src.files || []) {
      sources.add(file.job_id)
      if (!known.done.has(file.job_id) && !known.data.has(file.job_id))
        warnings.push({
          id: s.key,
          link: a.link.id,
          message: s.no + '에 도착하는 일부 경로에서는 앞 작업의 파일을 얻을 수 없습니다.',
        })
    }
    if (a.src.join) {
      for (const ref of inputRefs(a.src)) {
        sources.add(ref.job_id)
        if (!receivesResult100(p, known, ref))
          warnings.push({
            id: s.key,
            link: a.link.id,
            message: s.no + '에 도착하는 일부 경로에서는 ' + a.label + '에 합칠 값을 얻을 수 없습니다.',
          })
      }
    }
    const ref = a.src.result
    const source =
      ref &&
      p.byId
        .get(ref.job_id)
        ?.calls.find((c) => c.l.id === ref.connection_id)
        ?.fields.find((f) => f.path === ref.field)
    const error = meaningError(a.f, source)
    if (error) warnings.push({ id: s.key, link: a.link.id, message: s.no + ' ' + error })
    if (!ref || ref.job_id === s.key) continue
    sources.add(ref.job_id)
    if (!receivesResult100(p, known, ref) && !(ref.fallback98 && known.asked.has(ref.fallback98.input))) {
      const from = jobOf(p, ref.job_id)
      warnings.push({
        id: s.key,
        link: a.link.id,
        message:
          s.no +
          ' ' +
          s.title +
          '에 도착하는 일부 경로에서는 ' +
          (from ? from.no + ' ' + from.title + '의 ' : '') +
          '‘' +
          a.label +
          '’ 값을 얻을 수 없습니다. API 설정에서 처음 입력한 값을 사용하거나 다시 입력받으세요.',
      })
    }
  }
  return sources
}
function checkPrerequisites(p, s, stageJobs, sources, known, warnings) {
  const stage = p.stages[s.stage - 1]
  for (const dep of new Set([...(s.node.deps || []), ...(stage.deps || [])])) {
    const jobs = stageJobs.get(dep) || [dep]
    if (jobs.some((k) => !sources.has(k) && !known.done.has(k)))
      warnings.push({
        id: s.key,
        message: s.no + ' ' + s.title + '의 필수 선행 작업을 거치지 않는 경로가 있습니다.',
      })
  }
}
function extendPaths(p, s, facts, known) {
  for (const edge of stepsOut(p, s.key)) {
    if (!edge.to) continue
    const prev = facts.get(edge.to)
    const merge = (type, adds) => {
      const next = new Set(known[type])
      if (type === 'asked') for (const v of s.node.inputs || []) if (v.required) next.add(v.id)
      if (adds) next.add(s.key)
      return prev ? new Set([...next].filter((k) => prev[type].has(k))) : next
    }
    facts.set(edge.to, {
      asked: merge('asked', false),
      data: merge(
        'data',
        !['empty', 'fail'].includes(edge.kind) &&
          (!s.calls.length || !s.node.route?.judge || s.node.route.emptyMode === 'jump'),
      ),
      done: merge('done', edge.kind !== 'fail'),
    })
  }
}

// Route validation and the API picker share the same forward traversal.
// Intersect predecessor facts at every join. The picker only needs facts.
export function pathIssues(p, collect = false, defaultJudgments = []) {
  const warnings = []
  if (!p.steps.length) return collect ? new Map() : warnings
  const facts = new Map([[p.steps[0].key, { data: new Set(), done: new Set(), asked: new Set() }]])
  const stageJobs = collect ? null : new Map(p.stages.map((t) => [t.key, t.steps.map((x) => x.key)]))
  for (const s of p.steps) {
    const known = facts.get(s.key)
    if (!known) {
      warnings.push({
        id: s.key,
        message: s.no + ' ' + s.title + '에 도착하는 경로가 없습니다. 앞 작업의 다음 작업을 확인하세요.',
        unreachable: true,
      })
      continue
    }

    if (!collect) {
      checkReview(p, s, known, defaultJudgments, warnings)
      const sources = checkInputs(p, s, known, warnings)
      checkPrerequisites(p, s, stageJobs, sources, known, warnings)
    }
    extendPaths(p, s, facts, known)
  }
  return collect ? facts : warnings
}

export function insertAfter(def, p, after, id) {
  const node = def.nodes[after]
  const next = following(p, after)
  if (!node?.route || node.route.mode !== 'next') return
  const old = node.route.next
  node.route.next = id
  if (old && node.route.empty === old) node.route.empty = id
  if (old !== next) def.nodes[id].route = { mode: 'next', next: old }
}

export function remapInputs(n, fieldId) {
  if (n.deadline?.input) n.deadline.input = fieldId(n.deadline.input)
  for (const field of n.inputs || []) {
    field.id = fieldId(field.id)
    if (field.depends_on)
      field.depends_on = Array.isArray(field.depends_on)
        ? field.depends_on.map(fieldId)
        : fieldId(field.depends_on)
    for (const src of Object.values(field.options_query?.argument_bindings || {}))
      if (src.input) src.input = fieldId(src.input)
  }
}
export function remapReferences(n, nodeId, fieldId) {
  for (const ref of n.flow_inputs || []) if (ref.job_id) ref.job_id = nodeId(ref.job_id)
  for (const l of linksOf(n))
    for (const src of Object.values(l.inputs)) {
      if (src.input) src.input = fieldId(src.input)
      if (src.table) src.table.input = fieldId(src.table.input)
      for (const ref of inputRefs(src)) ref.job_id = nodeId(ref.job_id)
      if (src.shared) src.shared.job_id = nodeId(src.shared.job_id)
      if (src.result?.fallback98) {
        src.result.fallback98.input = fieldId(src.result.fallback98.input)
        src.result.fallback98.job = nodeId(src.result.fallback98.job)
      }
    }
  if (n.context_input) {
    n.context_input.job_id = nodeId(n.context_input.job_id)
    n.context_input.input = fieldId(n.context_input.input)
  }
  if (n.review_source)
    n.review_source = packSources(reviewSources(n).map((r) => ({ ...r, job_id: nodeId(r.job_id) })))
  for (const c of n.confirmation_items || [])
    for (const source of checkRefs(c)) source.job_id = nodeId(source.job_id)
  if (n.route) {
    for (const name of ['next', 'empty', 'otherwise', 'fail'])
      if (n.route[name]) n.route[name] = nodeId(n.route[name])
    for (const r of n.route.rules || []) {
      r.to = nodeId(r.to)
      if (r.rhs?.job_id) r.rhs.job_id = nodeId(r.rhs.job_id)
      if (r.rhs?.input) r.rhs.input = fieldId(r.rhs.input)
    }
  }
}
// Link ids are local to a job. Run input ids are global to the procedure.
export function duplicateNode(def, key) {
  const original = def.nodes[key]
  const keys = [key, ...original.children]
  const ids = new Map(keys.map((k) => [k, newId(def.nodes[k].type)]))
  const inputs = new Map(keys.flatMap((k) => (def.nodes[k].inputs || []).map((f) => [f.id, newId('v')])))
  const nodeId = (k) => ids.get(k) || k,
    fieldId = (k) => inputs.get(k) || k
  const copy = ids.get(key)
  for (const k of keys) {
    const n = structuredClone(def.nodes[k])
    n.id = nodeId(k)
    n.parent = nodeId(n.parent)
    n.children = n.children.map(nodeId)
    if (k === key) n.name = (n.name || '').slice(0, 72) + ' 복사본'
    for (const name of ['deps', 'connection_deps']) if (n[name]) n[name] = n[name].map(nodeId)
    remapInputs(n, fieldId)
    remapReferences(n, nodeId, fieldId)
    def.nodes[n.id] = n
  }
  const list = def.nodes[original.parent].children
  list.splice(list.indexOf(key) + 1, 0, copy)
  return copy
}

function connectedLanes(stage, source, join, groups) {
  const lanes = []
  for (const job of stage.jobs) {
    if (groups.has(job.id)) lanes.push({ edges: groups.get(job.id), jobs: [] })
    const lane = lanes.at(-1)
    const prev = lane.jobs.at(-1)?.id || source.id
    if (job.incoming.some((r) => r.from !== prev)) return null
    lane.jobs.push(job)
  }
  for (const { jobs } of lanes)
    for (const [idx, job] of jobs.entries()) {
      const to = jobs[idx + 1]?.id || join.id
      if (
        job.exits[0]?.id !== 'ok' ||
        job.exits[0].to !== to ||
        job.exits.slice(1).some((x) => x.to && x.to !== to)
      )
        return null
    }

  return lanes
}

// Lay out complete alternatives side by side only when all links can be shown
// without duplicating or hiding work. Each lane can contain several jobs.
export function alternatives(f) {
  const layouts = new Map(),
    splits = new Set()
  for (const { stage } of f.stages) {
    const entry = f.byJob[stage.jobs[0]?.id]
    if (!entry) continue
    const source = f.jobs[entry.m - 1]?.job,
      join = f.jobs[entry.m + stage.jobs.length]?.job
    if (!source || !join || source.route.mode !== 'branch') continue
    const groups = new Map()
    for (const edge of source.exits) {
      if (!groups.has(edge.to)) groups.set(edge.to, [])
      groups.get(edge.to).push(edge)
    }
    if (
      groups.size < 2 ||
      groups.size > 3 ||
      !groups.has(entry.job.id) ||
      [...groups.keys()].some((k) => f.byJob[k]?.stage !== stage)
    )
      continue
    const lanes = connectedLanes(stage, source, join, groups)
    if (!lanes) continue
    layouts.set(stage.id, { source, lanes, join })
    splits.add(source.id)
  }
  return { layouts, splits }
}
