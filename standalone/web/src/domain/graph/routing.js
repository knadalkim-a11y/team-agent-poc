import { returnsMany } from '../connections/preview.js'
import { sourceKey, sourceLabel, identify, candidates, evaluateRule } from './operands105.js'
export { compare } from './operands105.js'
import { reviewSources, removeOrigin, apiRef, pointsTo, checkRefs, valueRef } from '../reviewRefs.js'
// The map is a projection of the saved GSOP and its pinned ports. It never
// chooses a live path. That receipt comes from the server after each attempt.
import { newId } from './actions.js'
import {
  linksOf,
  valueRefs,
  pin,
  outputFields,
  withLinks,
  valueText,
  match,
  labelOf,
  connName,
} from '../connections/plan.js'
import { updateConnections } from './editConnections.js'

export const STOP = ''
export const jobOf = (p, k) => p.byId.get(k)
export const jobName = (p, k, short = false) => {
  if (!k) return '여기서 종료'
  const j = jobOf(p, k)
  return j ? (short ? '' : j.no + ' ') + j.title : '작업을 다시 선택하세요'
}
export const canRoute = (def, jobs) =>
  def.job_order === 'sequential' &&
  // The task canvas cannot render an unfinished stage with no cards. Leave
  // these drafts in the structured editor so even their guidance survives.
  !Object.values(def.nodes || {}).some((n) => n.type === 't' && !n.children?.length) &&
  jobs.every(
    ({ node }) =>
      !node.api_binding &&
      (linksOf(node).length || !node.mode || node.mode === 'human') &&
      node.result_block !== 'change_request',
  )
// Mirror routing.graph_execution separately from the canvas rules. Older
// procedures can be edited here but need the original per-task decision UI.
export const canExecuteInline = (def, jobs) =>
  (def.mode ?? 'on_demand') === 'on_demand' &&
  jobs.every(
    ({ node }) =>
      ['checklist', 'human_confirm'].includes(node.result_block ?? 'human_confirm') &&
      !(node.judgments ?? def.judgments)?.length &&
      !node.schedule &&
      !node.trigger &&
      node.completion?.kind !== 'delivery',
  )
export function project(flow, ops) {
  // Index stages once. Repeatedly filtering every job for each stage made
  // opening a long procedure quadratic even when no API was attached.
  const stages = flow.stages.map(({ node }) => ({
    key: node.id,
    name: node.name,
    deps: node.deps,
    group100: node.group100,
    loose100: node.loose100,
    steps: [],
  }))
  const stageNumber = new Map(stages.map((stage, index) => [stage.key, index + 1]))
  const steps = flow.jobs.map(({ node, stage, no }, i) => {
    const calls = linksOf(node).map((l) => {
      const op = pin(ops, l)
      return {
        l,
        op,
        title: connName(l, op),
        fields: outputFields(l, op).map((f) => ({ ...f, key: f.path, label: labelOf(f), values: [] })),
      }
    })
    const inputs = calls.flatMap(({ l, op }) =>
      Object.keys(l.inputs).map((name) => {
        const src = l.inputs[name],
          f = op?.inputs.find((v) => v.name === name)
        return { name, label: labelOf(f) || name, src, link: l, f }
      }),
    )
    return {
      key: node.id,
      title: node.name,
      node,
      no,
      index: i,
      stage: stageNumber.get(stage.id) ?? 0,
      type: calls.length ? 'api' : 'manual',
      calls,
      inputs,
      outgoing: [],
    }
  })
  const p = {
    canvas100: flow.canvas100,
    title: flow.root?.name || '',
    steps,
    ops,
    byId: new Map(steps.map((s) => [s.key, s])),
    stages,
  }
  for (const step of steps) {
    stages[step.stage - 1]?.steps.push(step)
    for (const arg of step.inputs) {
      for (const ref of valueRefs(arg.src)) {
        const producer = jobOf(p, ref.job_id)
        if (!producer || producer === step) continue
        const port = producer.calls
          .find((x) => x.l.id === ref.connection_id)
          ?.fields.find((f) => f.path === ref.field)
        producer.outgoing.push({ ...arg, to: step.key, field: port?.label || ref.field })
      }
    }
  }
  return p
}
// Published navigation contains destinations, never comparison operands.
// Keep it separate from editable rules and the simulator.
export function outcomeTitle({ via, rule, caption }, proc, job, matched = false) {
  if (caption) return caption
  // Fixed copy for the original, server-identified lesson only. Republishing
  // or cloning it must never suggest that the original comparison still applies.
  if (
    ['inspection', 'shift'].includes(proc?.alias) &&
    proc.version === 1 &&
    job?.id === 'lookup' &&
    job.op?.local &&
    via === 'match' &&
    (rule === 1 || (proc.alias === 'shift' && rule === 2))
  )
    return rule === 1 ? '가동 상태 = 이상' : '가동 상태 = 정상'
  return (
    {
      next: '완료',
      match: '조건',
      otherwise: '그 외 결과',
      empty: '결과 없음',
      fail: '호출 실패',
      end: '완료',
    }[via] +
    (rule ? ' ' + rule : '') +
    (matched ? ' 일치' : '')
  )
}

export function publishedPaths(proc) {
  const steps = proc.jobs.map((job, index) => {
    const uses = job.uses || (job.api ? [job] : [])
    const exits = job.outcomes
      .filter(({ via, to }) => via !== 'end' && (via !== 'next' || to || job.outcomes.length > 1))
      .map((e) => ({
        id: e.via === 'match' ? 'match' + e.rule : e.via,
        kind: e.via === 'next' ? 'ok' : e.via === 'otherwise' ? 'other' : e.via,
        text: e.via === 'next' ? (uses.length ? '성공' : '확인 완료') : outcomeTitle(e, proc, job),
        to: e.to,
      }))
    return {
      key: job.id,
      title: job.name,
      node: job,
      no: job.no,
      stage: job.stageNo,
      type: uses.length ? 'api' : 'manual',
      index,
      calls: uses.map(({ op, api }) => ({
        fields: op
          ? [...api.outputs, ...(api.file_outputs || [])].map((path) => ({
              label:
                labelOf(
                  op.fields.find((f) => f.path === path) || op.file_outputs?.find((f) => f.path === path),
                ) || path,
            }))
          : [],
      })),
      inputs: uses.flatMap(({ op, api }) =>
        op
          ? api.inputs.map((arg) => ({
              src: {},
              label: arg.label || labelOf(op.inputs.find((f) => f.name === arg.name)) || arg.name,
            }))
          : [],
      ),
      restricted: uses.some(({ op }) => !op),
      outgoing: job.targets.map(({ to, origin }) => ({ to: to.id, field: labelOf(origin) })),
      exits,
    }
  })
  const byId = new Map(steps.map((s) => [s.key, s]))
  const stages = proc.stages.map((s) => ({
    name: s.name,
    steps: s.jobs.map((j) => byId.get(j.id)),
  }))
  return { published: true, steps, byId, stages }
}

export const fieldsFor = (p, k) => jobOf(p, k)?.calls.flatMap((c) => c.fields) || []
export const following = (p, k) => p.steps[jobOf(p, k)?.index + 1]?.key || STOP
export const targets = (p, k) => [
  ...p.steps.slice(jobOf(p, k).index + 1).map((j) => [j.key, jobName(p, j.key)]),
  [STOP, '여기서 종료'],
]
export const policy = (p, k) => {
  const j = jobOf(p, k)
  return {
    mode: following(p, k) ? 'next' : 'end',
    next: following(p, k),
    empty: p.canvas100 && !j?.node.route && j?.calls.length ? following(p, k) : STOP,
    fail: STOP,
    otherwise: STOP,
    rules: [],
    connection_id: j?.calls.at(-1)?.l.id,
    ...j?.node.route,
    local: !!j?.node.local_result,
  }
}
export const selectedCall = (p, k, s = policy(p, k)) =>
  jobOf(p, k)?.calls.find((x) => x.l.id === s.connection_id)
export const predicates = (p, k, s) => [
  ...(selectedCall(p, k, s)?.fields.filter((f) =>
    ['integer', 'number', 'string', 'boolean'].includes(f.type),
  ) || []),
  { key: '', label: '결과 건수', type: 'integer', unit: '건', values: [] },
]
export const multiRows = (p, k, selection) => returnsMany(selectedCall(p, k, selection))
export const operators = (f) => [
  ['eq', '같음'],
  ['neq', '다름'],
  ...(f?.type === 'string'
    ? [
        ['contains', '포함'],
        ['notContains', '미포함'],
      ]
    : f?.type === 'boolean'
      ? []
      : [
          ['gte', '이상 ≥'],
          ['gt', '초과 >'],
          ['lt', '미만 <'],
          ['lte', '이하 ≤'],
        ]),
]
export function makeCondition(p, k, field, idx = 0, s) {
  const fields = predicates(p, k, s)
  const f = fields.find((v) => v.key === field) || fields[0]
  return {
    field: f.key,
    match: 'any',
    op: f.type === 'string' || f.type === 'boolean' ? 'eq' : 'gte',
    value: f.type === 'boolean' ? true : f.type === 'string' ? '' : idx + 1,
    to: following(p, k),
  }
}
function reviewIssue(p, job) {
  const sources = reviewSources(job?.node)
  if (new Set(sources.map(apiRef)).size !== sources.length) return '중복된 API 출처를 다시 선택하세요.'
  for (const item of job?.node?.confirmation_items || []) {
    const refs = checkRefs(item)
    if (
      new Set(refs.map(valueRef)).size !== refs.length ||
      refs.some((ref) => !ref.field || !sources.some((s) => pointsTo(s, ref)))
    )
      return '확인할 일에 연결한 결과를 다시 선택하세요.'
  }
  for (const review of sources) {
    const source = jobOf(p, review.job_id)
    if (
      !source ||
      source.index >= job.index ||
      source.node.local_result ||
      job.node.human_confirmation === false ||
      !source.calls.some(
        (c) =>
          c.l.id === review.connection_id &&
          c.l.outputs?.length &&
          (!review.field || c.l.outputs.includes(review.field)) &&
          (!review.columns ||
            (Array.isArray(review.columns) && review.columns.every((k) => c.l.outputs.includes(k)))),
      ) ||
      (review.whenMissing && !['skip', 'note'].includes(review.whenMissing))
    )
      return '함께 볼 이전 결과를 다시 선택하세요.'
  }
  return ''
}

// Route targets are either STOP or a strictly later step. Building the
// labelled dropdown for each validation used to scan the entire suffix.
function validTarget(p, job, to) {
  return to === STOP || jobOf(p, to)?.index > job.index
}

function judgmentIssue(p, job, s) {
  if (job.calls.length && job.node.human_confirmation === false)
    return '판정 분기에는 담당자 확인이 필요합니다.'
  const permits = (to) => validTarget(p, job, to)
  if (job.calls.length && (!permits(s.fail || '') || (s.emptyMode === 'jump' && !permits(s.empty || ''))))
    return '결과 없음과 호출 실패의 다음 작업을 확인하세요.'
  const first = s.rules?.[0]
  if (!permits(first?.to) || !permits(s.otherwise))
    return '담당자 판정 뒤에 수행할 작업을 다시 선택하세요.'
  if ((first.caption?.trim() || '조치 필요') === (s.otherCaption?.trim() || '정상'))
    return '두 판정 이름을 구별할 수 있게 적어 주세요.'
  if (first.to === s.otherwise)
    return '두 판정의 도착지를 다르게 선택하세요. 경로가 같으면 다음 작업을 선택하세요.'
  return ''
}

export function operandsFor(p, k, s, field) {
  const reachable = new Map()
  return candidates(p, k, s, field).filter(({ ref }) => {
    if (!ref.job_id || ref.job_id === k) return true
    if (!reachable.has(ref.job_id)) reachable.set(ref.job_id, deliveryCoverage(p, ref.job_id, k))
    const gate = reachable.get(ref.job_id)
    return gate.possible && !gate.partial
  })
}

export function invalidRule(p, k, s) {
  const fields = predicates(p, k, s)
  const seen = new Set()
  for (const [i, r] of s.rules.entries()) {
    const f = fields.find((x) => x.key === r.field)
    if (!f || !operators(f).some(([v]) => v === r.op))
      return { index: i, message: '조건 ' + (i + 1) + '의 결과 항목과 비교 방법을 확인하세요.' }
    if (r.rhs) {
      if (!operandsFor(p, k, s, f).some((x) => x.key === sourceKey(r.rhs)))
        return {
          index: i,
          message:
            '조건 ' +
            (i + 1) +
            '의 비교 기준이 바뀌었어요. 모든 경로에서 사용할 수 있는 값을 선택하세요.',
        }
    } else if (
      !match(r.value, f.type) ||
      (typeof r.value === 'string' && (!r.value.trim() || r.value.trim().length > 240)) ||
      (!f.key && (r.value < 0 || r.value > 1000))
    )
      return { index: i, message: '조건 ' + (i + 1) + '의 비교값을 입력하세요.' }
    const key = JSON.stringify([
      r.field,
      r.op,
      r.rhs ? ['reference', sourceKey(r.rhs)] : typeof r.value === 'string' ? r.value.trim() : r.value,
      r.field ? r.match : 'any',
    ])
    if (seen.has(key))
      return {
        index: i,
        message: '조건 ' + (i + 1) + '과 같은 조건이 위에 있습니다. 다른 값이나 비교 기준을 선택하세요.',
      }
    seen.add(key)
  }
  return ''
}

export function validatePolicy(p, k) {
  const s = policy(p, k),
    job = jobOf(p, k)
  if (job?.node?.confirmation_items?.some((c) => !c.name.trim()))
    return '확인할 항목의 이름을 입력하거나 빈 항목을 삭제하세요.'
  const review = reviewIssue(p, job)
  if (review) return review
  if (!job?.node.route || s.mode === 'end') return ''
  if (s.judge) return judgmentIssue(p, job, s)
  if (!job.calls.length && s.mode === 'branch')
    return '분기에서 판단할 API를 연결하거나 담당자 판정을 선택하세요.'
  if (job.calls.length && !selectedCall(p, k, s)) return '결과를 판단할 API를 선택하세요.'
  const destinations = [s.next, s.otherwise, s.empty, s.fail, ...s.rules.map((r) => r.to)]
  if (destinations.some((id) => !validTarget(p, job, id))) return '뒤에 있는 작업을 선택하세요.'
  return invalidRule(p, k, s)?.message || ''
}
const signs = {
  eq: '=',
  neq: '≠',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  contains: '포함',
  notContains: '미포함',
}
export function conditionLabel(r, p, k) {
  if (r.caption?.trim()) return r.caption.trim()
  const f = predicates(p, k).find((x) => x.key === r.field)
  return (
    (r.field && multiRows(p, k) ? (r.match === 'all' ? '모두 · ' : '하나라도 · ') : '') +
    (f?.label || '결과 선택') +
    ' ' +
    signs[r.op] +
    ' ' +
    (r.rhs ? sourceLabel(p, k, policy(p, k), f, r.rhs) : valueText(r.value) || '값 입력')
  )
}
// A single verdict destination no longer needs a decision, but it is not
// permission to change the chosen API or either independent recovery path.
export function joinedVerdictRoute(route) {
  const to = route.otherwise
  return {
    mode: 'next',
    next: to,
    empty: route.emptyMode === 'jump' ? route.empty : to,
    fail: route.fail || '',
    connection_id: route.connection_id,
    ...(route.emptyMode === 'valid' ? { emptyMode: 'valid' } : {}),
  }
}

// The editor can split an implicit sequence's outcomes. Until the author
// actually edits the connection it stays one sequential step for execution.
export function stepsOut(p, k, editImplicit = false) {
  const job = jobOf(p, k)
  if (p.published) return job?.exits || []
  const s = policy(p, k)
  if (!job || s.mode === 'end') return []
  if (s.judge)
    return [
      {
        id: 'match0',
        kind: 'match',
        to: s.rules[0].to,
        text: s.rules[0].caption?.trim() || '조치 필요',
        rule: s.rules[0],
        judge: true,
      },
      {
        id: 'other',
        kind: 'other',
        to: s.otherwise,
        text: s.otherCaption?.trim() || '정상',
        judge: true,
      },
      ...(job.type === 'api' && s.emptyMode === 'jump'
        ? [{ id: 'empty', kind: 'empty', to: s.empty || '', text: '결과 없음' }]
        : []),
      ...(job.type === 'api' ? [{ id: 'fail', kind: 'fail', to: s.fail, text: '호출 실패' }] : []),
    ]
  if ((!job.node.route && !editImplicit) || job.type === 'manual')
    return [{ id: 'ok', kind: 'ok', to: s.next, text: job.type === 'manual' ? '확인 완료' : '성공' }]
  const ok =
    s.mode === 'next'
      ? [{ id: 'ok', kind: 'ok', to: s.next, text: '성공' }]
      : [
          ...s.rules.map((rule, i) => ({
            id: 'match' + i,
            kind: 'match',
            text: conditionLabel(rule, p, k),
            to: rule.to,
            rule,
          })),
          { id: 'other', kind: 'other', text: '그 외 결과', to: s.otherwise },
        ]
  return [
    ...ok,
    { id: 'empty', kind: 'empty', to: s.empty, text: '결과 없음' },
    { id: 'fail', kind: 'fail', to: s.fail, text: '호출 실패' },
  ]
}
// Highlight a path using only the graph. No values, requests or decisions
// are inferred, including at joins and at explicit terminal outcomes.
export function previewPath(p, choices = {}) {
  const order = []
  const jobs = Object.create(null)
  let key = p.steps[0]?.key
  while (key && p.byId.has(key) && !jobs[key]) {
    order.push(key)
    const exits = stepsOut(p, key)
    const edge = exits.find((e) => e.id === choices[key]) || exits[0]
    jobs[key] = { key: edge?.id, to: edge?.to, edge, exits }
    key = edge?.to
  }
  return { order, jobs }
}

export function pathTo(p, target) {
  const first = p.steps[0]?.key
  if (!first || !p.byId.has(target)) return null
  const queue = [first]
  const parents = new Map([[first, null]])
  for (const from of queue) {
    if (from === target) break
    for (const edge of stepsOut(p, from)) {
      if (!edge.to || !p.byId.has(edge.to) || parents.has(edge.to)) continue
      parents.set(edge.to, { from, id: edge.id })
      queue.push(edge.to)
    }
  }
  if (!parents.has(target)) return null
  const selected = Object.create(null)
  for (let item = parents.get(target); item; item = parents.get(item.from)) selected[item.from] = item.id
  return selected
}

export function grouped(p, k) {
  const groups = []
  for (const e of stepsOut(p, k)) {
    if (e.to && !jobOf(p, e.to)) continue
    let g = groups.find((x) => x.to === e.to)
    if (!g) {
      g = { to: e.to, normal: false, list: [] }
      groups.push(g)
    }
    g.list.push(e)
    if (!['empty', 'fail'].includes(e.kind)) g.normal = true
  }
  return groups
}
// A published reader is a projection with redacted rules. Only combine
// visible, unambiguous forward paths within the reader's three-hop preview.
export function commonContinuation(p, groups) {
  if (!p.published || groups.length < 2 || groups.length > 3 || groups.some((g) => !g.to)) return ''
  const roots = new Set(groups.map((g) => g.to))
  const paths = groups.map(({ to }) => {
    const chain = []
    for (let i = 0; i < 3; i++) {
      const here = jobOf(p, to)
      const exits = here?.exits || []
      const next = exits[0]
      if (
        !next?.to ||
        next.kind !== 'ok' ||
        roots.has(next.to) ||
        exits.slice(1).some((e) => e.to || !['empty', 'fail'].includes(e.kind)) ||
        !(jobOf(p, next.to)?.index > here.index)
      )
        break
      to = next.to
      chain.push(to)
    }
    return chain
  })
  return paths[0].find((key) => paths.every((path) => path.includes(key))) || ''
}
export function graphReachable(p, start = p.steps[0]?.key) {
  const reach = new Set([start])
  for (const j of p.steps)
    if (reach.has(j.key)) for (const edge of stepsOut(p, j.key)) if (edge.to) reach.add(edge.to)
  return reach
}
export const fieldsOut = (p, k) => [...new Set(jobOf(p, k).outgoing.map((x) => x.field))]
export const transfer = (p, k, to) => {
  const fields = jobOf(p, k)
    .outgoing.filter((x) => x.to === to)
    .map((x) => x.field)
  for (const review of reviewSources(p.byId.get(to)?.node))
    if (review.job_id === k) fields.push(review.label || '조회 결과')
  return [...new Set(fields)]
}
export function disconnectPorts(def, p, k, only) {
  if (!only)
    for (const target of Object.values(def.nodes)) {
      removeOrigin(target, k)
    }
  for (const { to, link, name } of jobOf(p, k).outgoing) {
    if (only && (only.link.id !== link.id || only.name !== name || only.to !== to)) continue
    const consumer = def.nodes[to],
      all = linksOf(consumer),
      current = all.find((x) => x.id === link.id)
    current.inputs[name] = { input: newId('v') }
    if (!Object.values(current.inputs).some((src) => (src.result || src.table)?.mode === 'each'))
      delete current.per
    updateConnections(consumer, withLinks(consumer, all), p.ops)
  }
}
function judgmentRoute(p, k, s, api) {
  const keep = !!s.judge
  const next = following(p, k)
  const other = p.steps[jobOf(p, k).index + 2]?.key || STOP
  return {
    mode: 'branch',
    judge: true,
    rules: keep
      ? s.rules
      : [
          {
            field: '@verdict',
            op: 'eq',
            value: 'action_required',
            match: 'any',
            caption: '조치 필요',
            to: next,
          },
        ],
    otherwise: keep ? s.otherwise : other,
    otherCaption: keep ? s.otherCaption : '정상',
    ...(api
      ? {
          connection_id: s.connection_id,
          fail: s.fail,
          emptyMode: s.emptyMode || (s.empty ? 'jump' : 'verify'),
          empty: s.empty || '',
        }
      : {}),
  }
}

export function writePolicy(def, p, k, part) {
  const node = def.nodes[k]
  if (part === null) {
    delete node.route
    return
  }
  if ('local' in part) {
    if (part.local) {
      node.local_result = true
      disconnectPorts(def, p, k)
    } else delete node.local_result
    return
  }
  const s = { ...policy(p, k), ...part }
  const api = jobOf(p, k).type === 'api'
  if (s.mode === 'end') {
    disconnectPorts(def, p, k)
    node.route = { mode: 'end', ...(s.emptyMode === 'valid' ? { emptyMode: 'valid' } : {}) }
    return
  }
  if (
    s.mode === 'judge' ||
    (s.mode === 'branch' && !api) ||
    (s.judge && s.mode === 'branch' && !('mode' in part))
  ) {
    node.human_confirmation = true
    node.route = judgmentRoute(p, k, s, api)
    return
  }
  if (s.mode === 'branch' && (s.judge || !s.rules.length || 'connection_id' in part))
    s.rules = [makeCondition(p, k, undefined, 0, s)]
  node.route = {
    mode: s.mode,
    ...(api
      ? {
          empty: s.empty,
          fail: s.fail,
          connection_id: s.connection_id,
          ...(s.emptyMode === 'valid' ? { emptyMode: 'valid' } : {}),
        }
      : {}),
    ...(s.mode === 'branch' ? { rules: s.rules, otherwise: s.otherwise } : { next: s.next }),
  }
}
export function decide(p, k, state, rows = [], context = {}) {
  const edges = stepsOut(p, k)
  const job = jobOf(p, k)
  if (!edges.length) return { id: 'end', kind: 'end', to: STOP, text: '여기서 종료' }
  if (state === 'fail' || state === 'empty')
    return (
      edges.find((x) => x.id === state) ||
      (state === 'fail' ? { id: 'fail', kind: 'fail', text: '호출 실패 · 중지', to: STOP } : edges[0])
    )
  if (job.node.route?.judge)
    return edges.find((e) => e.id === (state === 'action_required' ? 'match0' : 'other'))
  if (job.type === 'manual') return edges[0]
  const s = policy(p, k)
  for (const e of edges) {
    if (!e.rule) {
      if (e.kind === 'other' || e.kind === 'ok') return e
      continue
    }
    const r = e.rule
    const field = predicates(p, k, s).find((f) => f.key === r.field)
    const operand = r.rhs && identify(p, k, s, field, r.rhs)
    const result =
      r.rhs && !operand
        ? { problem: '비교 기준을 다시 선택하세요.' }
        : evaluateRule(rows, r, context, field, operand)
    if (result.problem)
      return { id: 'missing', kind: 'missing', to: STOP, text: result.problem, problem: result.problem }
    if (result.matches)
      return !r.field
        ? e
        : {
            ...e,
            matched_rows: { connection_id: s.connection_id, indices: result.indices, total: rows.length },
          }
  }
}

// Two bits per node, independent of the number of possible routes. A failed / empty
// departure cannot supply a result. Keep mixed predecessors mixed after a merge.
export function deliveryCoverage(p, source, destination) {
  const rows = []
  const states = new Map([[p.steps[0]?.key, 1]])
  for (const s of p.steps) {
    if (s.key === destination) break
    const incoming = states.get(s.key)
    if (!incoming) continue
    for (const e of stepsOut(p, s.key)) {
      if (!e.to) continue
      const arrival = s.key !== source ? incoming : ['empty', 'fail'].includes(e.kind) ? 1 : 2
      states.set(e.to, (states.get(e.to) || 0) | arrival)
      if (e.to === destination)
        rows.push({ key: s.key, from: s.no, title: s.title, variant: e.text, mask: arrival })
    }
  }
  const mask = states.get(destination) || 0
  return { rows, possible: !!(mask & 2), partial: !!(mask & 1) }
}
export function otherBranches(p, current, pending) {
  const other = new Set()
  if (!current || !p.byId.has(current)) return other
  const remaining = graphReachable(p, current)
  for (const { key } of p.steps) if (!remaining.has(key) && pending(key)) other.add(key)
  return other
}
