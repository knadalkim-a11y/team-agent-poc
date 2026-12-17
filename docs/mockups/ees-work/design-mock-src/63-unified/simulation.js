import { proofFor, needsReason } from './trial63Evidence.js'
export { prerequisiteFor, needsReason, handoffLabel, trialPurpose } from './trial63Evidence.js'
import { rules } from './model/business.js'
import { changeOf, impactOf } from './review.js'
// Pure in-memory rehearsal. Even the failure path has no transport.
import { knowledge as k } from './knowledge.js'
import { toValue } from './operation.js'
import { stamp } from './plans.js'
import { previewRequest } from './catalog/api59.js'

export function decisionFor(run, jid) {
  if (run.type === 'preview') return
  const { id, version } = run.plan.proc
  const choices = rules.filter((x) => x.from === id && x.fromVersion === version && x.job === jid)
  if (choices.length === 1) return choices[0]
}
export function begin(plan, apis = k.apis, type = 'current', serial = 1) {
  const id = type === 'practice' && serial === 0 ? 'T017' : 'T' + String(17 + serial).padStart(3, '0')
  return {
    plan,
    apis,
    serial,
    type,
    id,
    purpose: plan.proc.category,
    caseId: 'CASE-' + id,
    handoffs: [],
    current: plan.places[0].job.id,
    forms: {},
    rows: [],
    done: false,
  }
}
export function status(run) {
  const attempts = new Map(),
    latest = new Map(),
    lastOK = new Map(),
    states = new Map()
  for (const r of run.rows) {
    if (!attempts.has(r.jid)) attempts.set(r.jid, new Map())
    attempts.get(r.jid).set(r.attempt, r)
    latest.set(r.jid, r)
    if (r.confirmed) lastOK.set(r.jid, r)
  }
  let completed = 0
  for (const p of run.plan.order) {
    const jid = p.job.id,
      row = latest.get(jid)
    const hold = p.requirements.filter(({ from }) => states.get(from.job.id).status !== 'confirmed')
    const moved = [],
      retained = []
    if (row)
      for (const edge of p.requirements) {
        const key = edge.from.job.id
        const priorAttempt = row.predecessors[key]
        const now = lastOK.get(key)
        if (priorAttempt === now?.attempt) continue
        const change = changeOf(run, edge, row, attempts.get(key)?.get(priorAttempt), now)
        if (change.retained) retained.push(change)
        else moved.push(change)
      }
    const stale = !!row && !!(moved.length || hold.length)
    const state = stale
      ? 'review'
      : hold.length
        ? 'blocked'
        : !row
          ? 'ready'
          : row.error
            ? 'failure'
            : row.confirmed
              ? 'confirmed'
              : 'pending'
    if (state === 'confirmed') completed++
    states.set(jid, {
      place: p,
      hold,
      moved,
      retained,
      stale,
      status: state,
      row,
      last: lastOK.get(jid),
    })
  }
  const all = run.plan.places.map((x) => states.get(x.job.id))
  const next = all.find((x) => !x.hold.length && x.status !== 'confirmed')
  const review = all.filter((x) => x.status === 'review')
  return { states, all, completed, review, next, latest, lastOK, canComplete: completed === all.length }
}
export function inputsFor(run, p, progress = status(run)) {
  return p.inputs.map((i) => {
    const source = i.from && progress.lastOK.get(i.from.job.id)
    const value = i.from
      ? source?.outputs[i.ref.key]
      : i.ref.kind === 'user'
        ? (run.forms[p.job.id]?.inputs?.[i.key] ?? i.ref.value ?? i.field.example)
        : i.ref.value
    return { ...i, value, source }
  })
}
// A previous manual judgement stays in history. When its foundations
// change, start a new entry rather than silently copying the old decision.
function decisionBasis(run, jid, progress) {
  return run.plan.local
    .get(jid)
    .requirements.map(({ from }) => progress.lastOK.get(from.job.id)?.attempt)
    .join(',')
}
export function formFor(run, jid, progress = status(run)) {
  const form = run.forms[jid]
  if (!form) return {}
  if (!run.plan.local.get(jid).job.api && form.basis !== decisionBasis(run, jid, progress)) return {}
  return form
}
export function fill(run, jid, form) {
  if (run.done || run.archived) return run
  const progress = status(run)
  const next = { ...formFor(run, jid, progress), ...form }
  if (!run.plan.local.get(jid).job.api) next.basis = decisionBasis(run, jid, progress)
  return { ...run, forms: { ...run.forms, [jid]: next } }
}
export function rehearse(run, jid, fail = false) {
  if (run.done || run.archived) throw Error('완료된 회차입니다.')
  const summary = status(run)
  const { place: p, hold } = summary.states.get(jid)
  if (hold.length) throw Error('선행 작업부터 확정하세요.')
  const form = formFor(run, jid, summary)
  const attempt = (summary.latest.get(jid)?.attempt || 0) + 1
  const args = inputsFor(run, p, summary)
  const inputs = Object.fromEntries(args.map((i) => [i.key, i.value]))
  const sources = Object.fromEntries(
    args
      .filter((i) => i.source)
      .map((i) => [
        i.key,
        {
          job: i.source.jid,
          attempt: i.source.attempt,
          hash: i.source.hash,
          output: i.ref.key,
          selected: i.source.selected ?? null,
          correctedFrom: i.source.correctedFrom ?? null,
        },
      ]),
  )
  const predecessors = Object.fromEntries(
    p.requirements.map(({ from }) => [from.job.id, summary.lastOK.get(from.job.id).attempt]),
  )
  const api = run.apis[p.job.api]
  let outputs = {},
    error = null,
    options
  if (api) {
    for (const [key, item] of Object.entries(api.inputs)) {
      const { error } = toValue(item, inputs[key])
      if (error) throw Error(error)
    }
    const result = previewRequest(api, inputs)
    if (Object.keys(result.errors).length) throw Error(Object.values(result.errors)[0])
    Object.assign(inputs, result.request)
    if (fail) error = '응답 시간이 초과됐습니다. 입력을 확인하고 다시 조회하세요.'
    else {
      outputs = result.response
      // Reuse the same synthetic jig across registration, usage and replacement.
      const { sampleTargetId, sampleUsageCount } = run.plan.proc
      if (sampleTargetId && p.job.api === 'ems1_targets') outputs.targetId = sampleTargetId
      if (
        sampleUsageCount != null &&
        jid === 'signal' &&
        inputs.targetId === sampleTargetId &&
        Object.hasOwn(outputs, 'reading')
      )
        outputs.reading = Number(sampleUsageCount)
      if (p.job.api === 'equipment') {
        options = [
          outputs,
          { equipmentId: 'EQP-1050', model: 'P-140' },
          { equipmentId: 'EQP-1051', model: 'P-140' },
          { equipmentId: 'EQP-1043', model: 'P-120' },
        ]
        outputs = {}
      }
      if (p.job.api === 'history' && inputs.alarmId === 'AL-2056')
        outputs = { eventTime: '07:47', count: 1 }
      if (p.job.api === 'guide' && inputs.code === 'W310')
        outputs = { guide: '냉각수 유량 확인', group: '설비운영팀' }
      if (p.job.api === 'alarm' && attempt > 1) {
        outputs.alarmId = 'AL-' + (2048 + 8 * (attempt - 1))
        outputs.alarmCode = attempt % 2 === 0 ? 'W310' : 'W204'
      }
    }
  } else {
    if (!form.outcome) throw Error('판정 결과를 선택하세요.')
    if (!form.note?.trim()) throw Error('확인한 내용을 한 줄로 남겨 주세요.')
    outputs = { outcome: form.outcome, note: form.note.trim() }
    const gate = decisionFor(run, jid)
    if (gate && form.decision) {
      if (!['해당', '해당 없음'].includes(form.decision)) throw Error('인계 조건을 확인하세요.')
      if (needsReason(form)) {
        if (!form.reason?.trim()) throw Error('판정과 별도로 인계 조건이 충족된 이유를 적어 주세요.')
        outputs.reason = form.reason.trim()
      }
      outputs.handoff = gate.condition + ' · ' + form.decision
    }
  }
  const row = {
    jid,
    attempt,
    inputs,
    sources,
    predecessors,
    outputs,
    options,
    listAttempt: options ? attempt : undefined,
    hash: error || options ? null : stamp(outputs),
    confirmed: false,
    error,
    kind: api ? 'lookup' : 'manual',
    decision: outputs.handoff ? form.decision : undefined,
    gate: outputs.handoff ? { ...decisionFor(run, jid) } : undefined,
  }
  return { ...run, current: jid, rows: [...run.rows, row] }
}
// A correction copies a receipt into a new attempt. It emits no new lookup.
export function amend(run, jid) {
  const { status: state, row } = status(run).states.get(jid)
  if (run.archived || run.done || state !== 'confirmed' || !row.options)
    throw Error('확정한 목록에서만 선택을 변경할 수 있습니다.')
  const next = {
    ...row,
    attempt: row.attempt + 1,
    correctedFrom: row.attempt,
    confirmed: false,
    selected: undefined,
    hash: null,
    outputs: {},
  }
  return { ...run, current: jid, rows: [...run.rows, next] }
}
export function selectResult(run, jid, n) {
  const { status: state, row } = status(run).states.get(jid)
  if (run.archived || run.done || state !== 'pending' || !Number.isInteger(n) || !row.options?.[n])
    throw Error('선택할 수 있는 결과가 없습니다.')
  const outputs = row.options[n]
  const next = { ...row, selected: n, outputs, hash: stamp(outputs) }
  return { ...run, rows: run.rows.map((t) => (t === row ? next : t)) }
}
export function confirm(run, jid) {
  const summary = status(run)
  const { row, status: state } = summary.states.get(jid)
  if (run.done || run.archived || state !== 'pending') throw Error('먼저 이 작업의 결과를 확인하세요.')
  if (row.options && row.selected == null) throw Error('다음 작업에 전달할 설비를 한 대 선택하세요.')
  const updated = { ...run, rows: run.rows.map((t) => (t === row ? { ...row, confirmed: true } : t)) }
  const after = status(updated)
  return { ...updated, current: after.next?.place.job.id || jid }
}
export function compareSelection(run, jid, n) {
  const before = status(run)
  const pending = selectResult(amend(run, jid), jid, n)
  const after = confirm(pending, jid)
  const proposed = status(after)
  return { after, ...impactOf(run.plan, before, proposed, jid) }
}
export function complete(run) {
  if (run.archived || !status(run).canComplete) throw Error('확정하지 않은 작업이 있습니다.')
  return { ...run, done: true }
}
export function practice() {
  let run = begin(k.history.published.shift, k.apis, 'practice', 0)
  run = fill(run, 'prep', { outcome: '이상 없음', note: '야간조 특이 사항과 인계 담당자 확인' })
  for (const id of ['prep', 'eq', 'base', 'run', 'alert', 'events', 'alert']) {
    const next = rehearse(run, id)
    run = confirm(id === 'eq' ? selectResult(next, id, 0) : next, id)
  }
  return run
}
export const statusName = {
  ready: '수행 가능',
  pending: '확정 대기',
  blocked: '선행 대기',
  failure: '조회 실패',
  review: '재검토',
  confirmed: '완료',
}

// A receipt is a separate, explicit act. It never dispatches an API or starts the target workflow.
export function handoffsFor(run, summary = status(run)) {
  return (run.handoffs || []).map((item) => {
    const source = summary.states.get(item.job)
    const valid =
      source?.status === 'confirmed' &&
      source.row.attempt === item.attempt &&
      source.row.hash === item.hash &&
      source.row.decision === '해당'
    return { ...item, status: valid ? (item.receipt ? 'received' : 'requested') : 'stale' }
  })
}

export function availableHandoffs(run, summary = status(run)) {
  if (run.archived || run.type === 'preview') return []
  return summary.all.flatMap(({ status: state, row }) => {
    if (state !== 'confirmed' || row.decision !== '해당') return []
    const gate = row.gate
    if (!gate || run.handoffs.some((x) => x.job === row.jid && x.attempt === row.attempt)) return []
    const { from, to, job, id, condition, meaning } = gate
    const { outcome, note, reason } = row.outputs
    return [
      {
        caseId: run.caseId,
        runId: run.id,
        from,
        to,
        job,
        attempt: row.attempt,
        hash: row.hash,
        fromVersion: run.plan.proc.version,
        toVersion: gate.toVersion ?? k.procs[to].version,
        ruleId: id,
        ruleVersion: gate.version ?? 1,
        condition,
        meaning,
        purpose: run.purpose,
        outcome,
        note,
        reason,
        proof: proofFor(run, row),
        receipt: null,
        status: 'eligible',
      },
    ]
  })
}

export function requestHandoff(run, jid) {
  const draft = availableHandoffs(run).find((item) => item.job === jid)
  if (!draft) throw Error('확정한 인계 조건과 요청 이력을 확인하세요.')
  const { status: _, ...item } = draft
  const id = run.id + '-H' + String(run.handoffs.length + 1).padStart(2, '0')
  return { ...run, handoffs: [...run.handoffs, { ...item, id }] }
}

export function receiveHandoff(run, id) {
  const request = handoffsFor(run).find((item) => item.id === id)
  if (run.archived || request?.status !== 'requested')
    throw Error('유효한 접수 대기 건만 접수할 수 있습니다.')
  const { caseId, to, toVersion } = request
  const receipt = { id: id + '-R', caseId, requestId: id, to, toVersion }
  return { ...run, handoffs: run.handoffs.map((item) => (item.id === id ? { ...item, receipt } : item)) }
}
