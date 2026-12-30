// Selection is a request, never the authority on the path. The server pins the
// version and recomputes the path after every attempt or human decision.
import { attachPrepared, available99 } from '../../shared/fileExchange99.js'
import { stepPlan, pendingFields } from '../../domain/execution/procedureRun.js'
import { approveFiles, cancelledSend, forwardedFiles } from '../../domain/execution/fileSend.js'
import { canStartAt, newId, outline, entries } from '../../domain/graph/actions.js'
import { catalogForEditor } from '../../domain/graph/editConnections.js'
import { outcomeOf } from '../../domain/outcomes.js'
import { buildTransfer } from '../../domain/graph/impact.js'
import {
  scopedInput,
  canJoin,
  pendingDecisions,
  insideScope,
  nextApi,
  planScope,
  validateScope,
  openPlan,
} from '../../domain/execution/scope.js'
import { canRoute, stepsOut, outcomeTitle } from '../../domain/graph/routing.js'

const stateMessage = '진행 상태가 바뀌었습니다. 현재 작업을 다시 선택하세요.'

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
        review_hidden: step.node.review_hidden,
        review_draft: step.node.review_draft,
        review_caption: step.node.review_caption,
        confirmation_items: step.node.confirmation_items,
        context_input: step.node.context_input,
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
export async function runSelection(bridge, base, cmd, progress, ask) {
  // The surface owns the execution mode. A stale practice button must never
  // become a team command. A draft is always pinned to its saved revision.
  if (cmd.trial || cmd.from_live) throw Error(stateMessage)
  const editor = base.editor
  const prepared = { ...(cmd.prepared99 || {}), ...(cmd.inputs || {}) }
  const windowKey = editor ? { try_window: editor.window } : {}
  const load = async (id) => {
    const state = editor
      ? await bridge.inspect('trial', {
          ...windowKey,
          workflow_id: cmd.workflow_id,
          factory_id: cmd.factory_id,
        })
      : await bridge.inspect('state', { run_id: id })
    const r = editor ? state.try : state.run
    if (
      !r ||
      r.workflow_id !== cmd.workflow_id ||
      r.id !== id ||
      (editor && (!r.trial || r.try?.draft_hash !== editor.hash))
    )
      throw Error(stateMessage)
    return r
  }
  const original = cmd.run_id ? await load(cmd.run_id) : null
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
    if (!r || editor || r.unit84 || r.path?.current) throw Error(stateMessage)
    await mutate('close_run')
    return { run: r, trial: false }
  }
  const whole = cmd.pick?.kind === 'all'
  // Stopping an open run requires its current write grant and revision, not
  // the ability to call an API that may have been withdrawn since it began.
  if (cmd.cancel) {
    if (
      !original ||
      editor ||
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
    (!base.supported || !base.proc.graph_execution || original?.unit84 || (original && !original.path))
  )
    throw Error(stateMessage)
  const full = !!original && !original.unit84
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
  if (!original) {
    const current = plan
    const values = cmd.inputs
    const error = validateScope(current, values)
    for (const f of current.fields) {
      if (f.prepareFile && values[f.id]?.length && !available99(values[f.id][0]))
        throw Error('선택한 파일을 다시 첨부하세요.')
    }
    if (error) throw Error(error)
    const inputs = Object.fromEntries(
      current.fields
        .filter(
          (f) =>
            values[f.id] !== undefined && values[f.id] !== '' && !scopedInput(f) && f.type !== 'files',
        )
        .map((f) => [f.id, values[f.id]]),
    )
    const started = await bridge.submit({
      ...(editor
        ? { action: 'try_open', editor_pick: selector(current.unit), draft_hash: editor.hash }
        : whole
          ? { action: 'start_run', graph_run: true, version: cmd.version }
          : { action: 'start_scope', pick: selector(current.unit), trial: false, version: cmd.version }),
      workflow_id: cmd.workflow_id,
      expected_revision: base.revision,
      inputs,
      factory_id: cmd.factory_id || '',
      ...windowKey,
    })
    r = started.run
    if (
      editor &&
      (!r?.trial ||
        r.try?.draft_hash !== editor.hash ||
        r.workflow_id !== cmd.workflow_id ||
        r.version !== 0 ||
        (whole ? !!r.unit84 : r.unit84?.kind !== current.unit.kind))
    )
      throw Error(stateMessage)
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
            f.type !== 'files' &&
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
    const currentPlan = whole ? stepPlan(selection, key) : plan
    if (whole && key !== plan.job?.key) {
      // Only the user's explicit preparations can fill a later step. Restrict
      // them to the selected path, and revalidate against the pinned fields.
      const missing = currentPlan.fields.filter((f) => !scopedInput(f) && !Object.hasOwn(r.inputs, f.id))
      if (missing.length) {
        if (
          missing.some((f) => !Object.hasOwn(cmd.prepared99 || {}, f.id)) ||
          validateScope(currentPlan, { ...cmd.prepared99, ...r.inputs })
        ) {
          inputKey = key
          break
        }
        const values = Object.fromEntries(
          missing.filter((f) => f.type !== 'files').map((f) => [f.id, cmd.prepared99[f.id]]),
        )
        if (Object.keys(values).length)
          await mutate('save_inputs', { inputs: { ...r.inputs, ...values } })
        if (r.path.current !== key) throw Error(stateMessage)
      }
    }
    const needed = pendingFields(r)
    let confirmed = false
    if (needed.length) {
      // The file picker is bound to a real run, user, revision and current job.
      // Never copy a file ID across a trial or forward a file to a skipped node.
      let selected = cmd.attach?.key === key ? cmd.attach.files : null
      if (!selected) {
        // The server can issue a new field ID for an isolated API whose usual
        // source is outside the unit. Match its stable connection, never a label.
        const staged = needed.map((f) => {
          if (f.type !== 'files' || f.purpose !== 'analysis') return null
          const field = currentPlan?.fields.find(
            (t) =>
              t.prepareFile &&
              t.jobKey === key &&
              (t.id === f.id ||
                (f.trial_source &&
                  f.source?.api_connection_id === t.call99 &&
                  t.sourceLink === f.trial_source.connection_id)),
          )
          return field && prepared[field.id]?.[0]
        })
        if (!staged.every(available99)) {
          files = needed
          break
        }
        selected = {}
        try {
          for (const [i, f] of needed.entries()) {
            selected[f.id] = [await attachPrepared(bridge, r, f, staged[i], windowKey)]
          }
        } catch (e) {
          issue = e.message || '파일을 다시 첨부하세요.'
          files = needed
          break
        }
      }
      const inputs = { ...r.inputs }
      const other = entries(
        selected,
        needed.filter((f) => f.type !== 'files'),
        'id',
      )
      for (const f of needed) {
        if (f.type === 'files') {
          const refs = selected[f.id] || []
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
    const calls = base.p.byId.get(key)?.calls || []
    const call = calls.find((c) => c.l.id === next)
    try {
      const transfers = forwardedFiles(
        r,
        node,
        calls.map((c) => c.op).filter(Boolean),
        full && unit.kind === 'api' ? unit.connectionId : undefined,
      )
      if (transfers.length) {
        if (!(await approveFiles(ask, transfers, editor))) {
          issue = cancelledSend
          break
        }
        confirmed = true
      }
    } catch (e) {
      issue = e.message || '보낼 파일과 받는 API를 확인하세요.'
      break
    }
    progress?.({ run: r, unit, trial: !!editor, call: { key, id: next, name: call?.title || node.name } })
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
  if (!issue && (r.unit84 || whole) && !r.path.current && !editor) {
    try {
      await mutate('close_run')
    } catch (e) {
      issue = e.message || stateMessage
    }
  }
  if (editor && !r.path.current && !issue) {
    // A trial has no close_run. Only its presentation finishes here.
    r = { ...r, status: 'completed' }
    r.outcome = outcomeOf(r)
  }
  return {
    run: r,
    whole,
    inputKey: inputKey || (whole && issue && !files.length && !waiting ? r.path.current : ''),
    trial: !!editor,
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
