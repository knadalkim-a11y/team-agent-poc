// Selection is a request, never the authority on the path. The server pins the
// version and recomputes the path after every attempt or human decision.
import { stepPlan, pendingFields } from './procedureRun.js'
import { canStartAt, newId, outline, entries } from '../procedures/actions.js'
import { catalogForEditor } from '../builder/editConnections.js'
import { outcomeOf, unverified } from './outcomes.js'
import { verdictName, buildTransfer } from './impact.js'
import {
  scopedInput,
  canJoin,
  pendingDecisions,
  insideScope,
  nextApi,
  planScope,
  liveValue,
  validateScope,
  openPlan,
} from './scope.js'
import { canRoute, stepsOut, outcomeTitle } from '../builder/paths.js'

const stateMessage = '진행 상태가 바뀌었습니다. 현재 작업을 다시 선택하세요.'

// Keep this index local to a single authorized response. A refresh may
// revoke access to an attempt that was visible in an older response.
function visibleAttempts(run) {
  const index = new Map()
  for (const a of run.attempts) if (!a.evidence_access && !index.has(a.id)) index.set(a.id, a)
  return index
}

function presentDecisions(run, attempts) {
  for (const [key, job] of Object.entries(run.jobs)) {
    if (!job.timeline?.length) continue
    const node = run.definition.nodes[key]
    const grouped = new Map()
    for (const d of job.timeline) {
      d.label = d.verdict === 'unchecked' ? unverified(run.definition.name) : verdictName(node, d.verdict)
      const attempt = attempts.get(d.attempt)
      if (!attempt) continue
      if (!grouped.has(attempt)) grouped.set(attempt, [])
      grouped.get(attempt).push(d)
    }
    for (const [attempt, verdicts] of grouped) attempt.verdicts = verdicts
  }
}

function receiptCaption(receipt, node, decision, name) {
  if (receipt.incomplete) return unverified(name)
  if (receipt.via === 'api') return 'API 조회 완료'
  if (receipt.via === 'fail') return '호출 실패'
  if (receipt.via === 'empty') return '결과 없음'
  if (node.route?.judge) return decision?.label
  if (receipt.via === 'match') return '조건 ' + receipt.rule + ' 일치'
  if (receipt.via === 'otherwise') return '그 외 결과'
  if (receipt.via === 'end') return '여기서 종료'
  return node.api_connections?.length ? '성공' : '확인 완료'
}

export function presentRun(r) {
  if (!r?.jobs) return r
  const byId = visibleAttempts(r)
  presentDecisions(r, byId)
  if (!r.path) return r
  for (const receipt of r.path.receipts) {
    const n = r.definition.nodes[receipt.job_id]
    const d = byId.get(receipt.attempt_id)?.verdicts?.at(-1)
    const recovery = byId.get(receipt.resolved_by)
    const proof = recovery?.verdicts?.at(-1)
    if (receipt.via === 'private') {
      receipt.caption = '근거 조회 권한 필요'
      // Older responses included a reason even for restricted lookups.
      if (receipt.problem && !receipt.resolved_by) receipt.unresolved = true
      delete receipt.problem
    } else {
      receipt.caption = receiptCaption(receipt, n, d, r.definition.name)
      if (receipt.incomplete) receipt.reason = d?.note || ''
    }
    if (receipt.resolved_by)
      receipt.resolved = proof
        ? r.definition.nodes[recovery.job_id].name + ' · ' + (proof.note || proof.checks.join(' · '))
        : '담당자 확인'
    if (r.unit84 && receipt.to && !insideScope(r.unit84, receipt.to)) receipt.outside84 = receipt.to
  }
  r.outcome = outcomeOf(r)
  return r
}

function sourceLabel(src, field) {
  if (field?.trial_source) return '단독 입력'
  if (src?.shared) return '처음 입력'
  if (src?.result) return '조회 결과'
  if (src?.input) return '수행 시 입력'
  return src?.table ? '표에서 가져옴' : '고정값'
}

function recordedInputs(nodes, jobId, call) {
  const job = nodes[jobId]
  const link = job?.api_connections?.find((l) => l.id === call.id)
  return call.requests.slice(0, 4).flatMap((q) =>
    Object.entries(q.values || {}).map(([name, value]) => {
      const src = link?.inputs[name]
      const origin = src?.shared || src?.result
      const field = job?.inputs?.find((f) => f.id === src?.input)
      return {
        name: call.input_labels?.[name] || name,
        value: Array.isArray(value) ? value.join(', ') : String(value ?? ''),
        label: sourceLabel(src, field),
        from: nodes[origin?.job_id]?.name,
        api: call.name,
      }
    }),
  )
}

// Do not put inputs and decisions in the map. A selected record may display
// only the attempts returned by the current user's permission-checked read.
export function presentRecord(record, run) {
  if (!record || !run || record.id !== run.id) return
  record.receipts = run.path?.receipts || []
  record.unit84 = run.unit84
  const attempts = visibleAttempts(run)
  const first = new Map()
  for (const row of record.receipts) if (!first.has(row.job_id)) first.set(row.job_id, row)
  for (const stage of record.stages)
    for (const job of stage.jobs) {
      job.verdicts = run.jobs[job.id]?.timeline || []
      job.chosen = first.get(job.id)
    }
  for (const a of record.attempts) {
    const item = !a.restricted && attempts.get(a.id)
    if (!item) continue
    a.verdicts = item.verdicts
    const calls = item.result?.connections || []
    a.call_count = item.result?.call_count
    if (run.unit84) a.outputs84 = calls.map((c) => ({ ...c, fields: c.field_labels }))
    a.inputs83 = calls.flatMap((c) => recordedInputs(run.definition.nodes, a.job_id, c))
  }
}

export async function loadPublication(bridge, proc, contracts, active, signal) {
  const [ws, cat] = await Promise.all([
    bridge.inspect(
      'state',
      { system_id: proc.system_id, workflow_id: proc.id, ...(active ? { run_id: active.id } : {}) },
      signal,
    ),
    bridge.inspect('catalog', {}, signal).catch((e) => {
      if (e.status === 401) throw e
      return {}
    }),
  ])
  if (ws.workflow?.published_version !== proc.version || !ws.workflow.published)
    throw Error('게시된 판을 다시 확인하세요.')
  const definition = ws.workflow.published
  const ops = catalogForEditor(cat.api_catalog, contracts)
  const p = openPlan(definition, ops)
  const supported =
    canRoute(definition, outline(definition).jobs) && (definition.mode || 'on_demand') === 'on_demand'
  const canStart = canStartAt(ws.capabilities.start_access, proc.system_id)
  // Attach visible labels only to this authorized detail, never to graph data cached for another user.
  const detail = { ...proc }
  if (supported) {
    const jobs = proc.jobs.map((job) => {
      const step = p.byId.get(job.id)
      // Preserve the public navigation contract: no comparison operand or
      // practice value enters the published graph for an internal operation.
      const edges = stepsOut(p, job.id)
      const outcomes = edges.map((edge) => ({
        via: { ok: 'next', other: 'otherwise' }[edge.kind] || edge.kind,
        caption: edge.text,
        to: edge.to || '',
        judge: !!edge.judge,
        ...(edge.rule
          ? {
              rule: Number(edge.id.slice(5)) + 1,
              field: edge.judge ? null : edge.rule.field,
              connection_id: step.node.route?.connection_id,
              onlyMatches: !!edge.rule.onlyMatches,
              transfers: buildTransfer(p, step, edge),
            }
          : {}),
      }))
      if (job.outcomes) {
        for (const edge of outcomes) {
          const source = job.outcomes.find((o) => o.via === edge.via && o.rule === edge.rule)
          if (!source) {
            if (edge.via === 'match' && !edge.judge) edge.caption = '조건 ' + edge.rule
            continue
          }
          if (!edge.judge && edge.via === 'match') {
            const original =
              proc.alias === 'shift' && proc.version === 1 && job.id === 'lookup' && job.op?.local
            if (!original) edge.caption = outcomeTitle(source, proc, job)
          }
          if (edge.via === 'otherwise' && !edge.judge) edge.caption = outcomeTitle(source, proc, job)
        }
      }
      return {
        ...job,
        outcomes,
        review_source: step.node.review_source,
        confirmation_note_required: !!step.node.confirmation_note_required,
      }
    })
    detail.jobs = jobs
    detail.byId = new Map(jobs.map((j) => [j.id, j]))
    detail.stages = proc.stages.map((s) => ({ ...s, jobs: s.jobs.map((j) => detail.byId.get(j.id)) }))
  }
  return {
    definition,
    ops,
    p,
    proc: detail,
    people: ws.people || [],
    live: ws.run,
    canStart,
    supported,
    revision: ws.workflow.revision,
    factories: (ws.factories || []).filter((f) =>
      canStartAt(ws.capabilities.start_access, proc.system_id, f.id),
    ),
  }
}

function selector(unit) {
  return {
    key: unit.key,
    kind: unit.kind,
    ...(unit.kind === 'api'
      ? { connectionId: unit.connectionId }
      : unit.kind === 'stage'
        ? { entry: unit.entry }
        : {}),
  }
}
function trialValues(plan, source, inputs) {
  // Deliberately copied into the private trial form. No historical row is
  // supplied as evidence, and no value is written back to the live run.
  const values = {}
  for (const field of plan.fields) {
    const prior = liveValue(field, source)
    values[field.id] = inputs[field.id] ?? prior?.value ?? source.inputs[field.id]
  }
  return values
}

export function resumePacket(run) {
  const files = pendingFields(run)
  const waiting = !files.length && !!pendingDecisions(run)
  return {
    run,
    unit: run.unit84,
    trial: false,
    waiting,
    files,
    paused: !waiting && !files.length,
    issue: '',
  }
}
export async function runSelection(bridge, base, cmd, progress) {
  const test = cmd.trial === true
  const fromLive = test && cmd.from_live
  const windowKey = test ? { try_window: (bridge.memory.tryWindow ??= newId('try')) } : {}
  const load = async (id, trial = test) => {
    const state = trial
      ? await bridge.inspect('trial', { ...windowKey, published: true, run_id: id })
      : await bridge.inspect('state', { run_id: id })
    const r = trial ? state.try : state.run
    if (!r || r.workflow_id !== cmd.workflow_id || r.id !== id) throw Error(stateMessage)
    return r
  }
  const original = cmd.run_id ? await load(cmd.run_id, test && !fromLive) : null
  if (
    original &&
    (original.revision !== cmd.revision || !original.can_write || original.status !== 'open')
  )
    throw Error(stateMessage)
  let r = original
  const mutate = async (action, data = {}) => {
    const result = await bridge.submit({
      action,
      ...data,
      ...windowKey,
      run_id: r.id,
      expected_revision: r.revision,
    })
    r = result.run || (await load(r.id))
  }
  if (cmd.action === 'finish84') {
    if (!r || test || r.unit84 || r.path?.current) throw Error(stateMessage)
    await mutate('close_run')
    return { run: r, trial: false }
  }
  const whole = cmd.pick?.kind === 'all'
  // Stopping an open run requires its current write grant and revision, not
  // the ability to call an API that may have been withdrawn since it began.
  if (cmd.cancel) {
    if (
      !original ||
      test ||
      (whole ? original.unit84 || !original.path || original.version !== cmd.version : !original.unit84)
    )
      throw Error(stateMessage)
    await mutate('cancel_run', {
      reason: whole ? '전체 수행 중 담당자 취소' : '단독 수행 중 담당자 취소',
    })
    return {
      run: r,
      trial: false,
      whole,
      full: whole,
      unit: original.unit84 || { ...cmd.pick, keys: Object.keys(original.jobs) },
      files: [],
      start: original.path?.current,
    }
  }
  if (
    whole &&
    (fromLive ||
      !base.supported ||
      !base.proc.graph_execution ||
      original?.unit84 ||
      (original && !original.path))
  )
    throw Error(stateMessage)
  const full = !!original && !original.unit84 && !fromLive
  const pick = original?.unit84 || cmd.pick
  if (
    original &&
    !original.unit84 &&
    ((!whole && !canJoin(base.p, pick, original)) || cmd.version !== original.version)
  )
    throw Error(stateMessage)
  const selection = original?.unit84 ? null : planScope(base.p, pick, whole ? null : original)
  const plan = whole
    ? stepPlan(selection, original ? original.path.current : selection.unit.entry)
    : selection
  const unit = original?.unit84 || plan.unit
  if (!original || fromLive) {
    const current = fromLive ? planScope(base.p, { ...pick, entry: original.path.current }) : plan
    if (fromLive && current.unit.entry !== original.path.current)
      throw Error('현재 작업이나 API를 선택해 단독 시험하세요.')
    const values = fromLive ? trialValues(current, original, cmd.inputs) : cmd.inputs
    const error = validateScope(current, values)
    if (error) throw Error(error)
    const inputs = Object.fromEntries(
      current.fields
        .filter((f) => values[f.id] !== undefined && values[f.id] !== '' && !scopedInput(f))
        .map((f) => [f.id, values[f.id]]),
    )
    const started = await bridge.submit({
      ...(whole && !test
        ? { action: 'start_run', graph_run: true }
        : { action: 'start_scope', pick: selector(current.unit), trial: test }),
      workflow_id: cmd.workflow_id,
      version: cmd.version,
      expected_revision: base.revision,
      inputs,
      factory_id: cmd.factory_id || original?.factory_id || '',
      ...windowKey,
    })
    r = started.run
    if (!r.path) throw Error(stateMessage)
  } else if (full && !cmd.decision && !cmd.attach && !cmd.resume) {
    if (original.version !== cmd.version) throw Error(stateMessage)
    const invalid = validateScope(plan, cmd.inputs)
    if (invalid) throw Error(invalid)
    const inputs = Object.fromEntries(
      plan.fields
        .filter(
          (f) =>
            !scopedInput(f) &&
            cmd.inputs[f.id] !== undefined &&
            JSON.stringify(cmd.inputs[f.id]) !== JSON.stringify(r.inputs[f.id]),
        )
        .map((f) => [f.id, cmd.inputs[f.id]]),
    )
    if (Object.keys(inputs).length) await mutate('save_inputs', { inputs: { ...r.inputs, ...inputs } })
  }
  const before = r.attempts.length
  const start = r.path?.current
  let waiting = false,
    issue = '',
    files = [],
    inputKey = ''
  if (cmd.decision) {
    const { key, ...data } = cmd.decision
    if (!original || key !== start || unit.kind === 'api') throw Error(stateMessage)
    const j = r.jobs[key]
    await mutate('review_job', {
      job_id: key,
      ...data,
      attempt_id: j.current_attempt,
      result_revision: j.result_revision,
    })
    waiting = r.path.current === key
  }
  const seen = new Set()
  while (!waiting && insideScope(unit, r.path?.current)) {
    const key = r.path.current
    if (seen.has(key)) throw Error(stateMessage)
    seen.add(key)
    const node = r.definition.nodes[key]
    const job = r.jobs[key]
    if (!job.can_execute) {
      issue = '배정된 담당자와 수행 권한을 확인하세요.'
      break
    }
    // Prompt only after the server selects this branch. Never send another
    // branch's input, or submit an example to a later API silently.
    if (
      whole &&
      key !== plan.job?.key &&
      stepPlan(selection, key).fields.some((f) => !scopedInput(f) && !Object.hasOwn(r.inputs, f.id))
    ) {
      inputKey = key
      break
    }
    const needed = pendingFields(r)
    let confirmed = false
    if (needed.length) {
      // The file picker is bound to a real run, user, revision and current job.
      // Never copy a file ID across a trial or forward a file to a skipped node.
      if (cmd.attach?.key !== key) {
        files = needed
        break
      }
      const inputs = { ...r.inputs }
      const other = entries(
        cmd.attach.files,
        needed.filter((f) => f.type !== 'files'),
        'id',
      )
      for (const f of needed) {
        if (f.type === 'files') {
          const refs = cmd.attach.files[f.id] || []
          if (!refs.length && f.required) throw Error('필수 파일을 첨부하세요.')
          if (refs.length) inputs[f.id] = refs
          else delete inputs[f.id]
          if (f.purpose === 'analysis') confirmed = true
        } else if (Object.hasOwn(other, f.id)) inputs[f.id] = other[f.id]
        else delete inputs[f.id]
      }
      if (JSON.stringify(inputs) !== JSON.stringify(r.inputs)) await mutate('save_inputs', { inputs })
      if (r.path.current !== key) throw Error(stateMessage)
    }
    if (!node.api_connections?.length || job.status === 'waiting_confirmation') {
      waiting = true
      break
    }
    if (unit.kind === 'api' && full && nextApi(r, key) !== unit.connectionId) throw Error(stateMessage)
    const revision = r.revision
    const next = unit.kind === 'api' ? unit.connectionId : nextApi(r, key)
    const call = base.p.byId.get(key)?.calls.find((c) => c.l.id === next)
    progress?.({ run: r, unit, trial: test, call: { key, id: next, name: call?.title || node.name } })
    let failed = ''
    try {
      await bridge.submit({
        action: 'execute_job',
        job_id: key,
        ...windowKey,
        run_id: r.id,
        expected_revision: revision,
        ...(full && unit.kind === 'api' ? { connection_id: unit.connectionId } : {}),
        ...(confirmed ? { confirm_file_send: true } : {}),
      })
    } catch (e) {
      failed = e.message || '호출 결과를 다시 확인하세요.'
    }
    r = await load(r.id)
    if (
      r.revision === revision ||
      (failed && !r.path.receipts.some((e) => e.job_id === key && e.via === 'fail'))
    ) {
      issue = failed || stateMessage
      break
    }
    if (unit.kind === 'api') {
      if (!full && r.path.current) issue = failed || '조회가 끝나지 않았습니다. 현재 결과를 확인하세요.'
      break
    }
    if (r.jobs[key].status === 'waiting_confirmation') {
      waiting = true
      break
    }
    if (r.path.current === key) {
      issue = failed || '호출 결과를 확인한 뒤 다시 시도하세요.'
      break
    }
    if (unit.kind === 'job') break
  }
  if (!issue && (r.unit84 || whole) && !r.path.current && !test) {
    try {
      await mutate('close_run')
    } catch (e) {
      issue = e.message || stateMessage
    }
  }
  if (whole && test && !r.path.current && !issue) {
    // A trial has no close_run. Only its presentation finishes here.
    r = { ...r, status: 'completed' }
    r.outcome = outcomeOf(r)
  }
  return {
    run: r,
    whole,
    inputKey: inputKey || (whole && issue && !files.length && !waiting ? r.path.current : ''),
    trial: test,
    unit: r.unit84 || unit,
    full,
    waiting,
    files,
    paused: !!issue,
    issue,
    start,
    added: r.attempts.length - before,
  }
}
