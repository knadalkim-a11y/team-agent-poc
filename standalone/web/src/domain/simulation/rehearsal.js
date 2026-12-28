import { reviewSources, hasResult, matchedIndices } from '../reviewRefs.js'
import { bundledSample, inspectionSample, lessonResponse } from './inspectionSamples.js'
import { displayRows, visibleInput } from '../fields.js'
import { emptyMode, unverified } from '../outcomes.js'
// Pure, tab-local rehearsal. Never pass these samples to bridge.submit.
import { rowSelection } from '../graph/impact.js'
import { graphChecks } from '../graph/actions.js'
import { storedExample105 } from '../graph/assumptions105.js'
import { rowsFromExample } from '../connections/preview.js'
import { makeKey, screened, labelOf, match } from '../connections/plan.js'
import { boundary, entryFields, fieldSample, inputIdentity, requests } from '../graph/requestPlan.js'
import { jobOf, policy, decide, transfer, validatePolicy, stepsOut, compare } from '../graph/routing.js'

function matchingValue({ op, value }) {
  if (['gte', 'lte', 'eq', 'contains'].includes(op)) return value
  if (op === 'lt') return value - 1
  if (op === 'gt' || typeof value === 'number') return value + 1
  return typeof value === 'boolean' ? !value : '다른 값'
}

function avoidMatchedRules(values, rules) {
  for (const rule of rules) {
    const key = rule.field
    if (!rule.rhs && key && compare(values[key], rule)) {
      const opts =
        typeof rule.value === 'number'
          ? [0, rule.value + 1, rule.value - 1]
          : typeof rule.value === 'boolean'
            ? [false, true]
            : ['다른 값', rule.value]
      values[key] =
        opts.find((v) => rules.filter((t) => t.field === key).every((t) => !compare(v, t))) ?? values[key]
    }
  }
}

function scenarioRows(p, job, values, scenario, cfg, r) {
  // Zero rows always uses the empty outcome. Pick a feasible positive
  // count within the editable rehearsal limit and respect rule order.
  let rows = [values]
  if (r?.field === '' || (scenario === 'other' && cfg.rules.some((rule) => !rule.field))) {
    const expected = scenario || 'match0'
    for (let count = 1; count <= 20; count++) {
      const attempt = Array(count).fill(values)
      if (decide(p, job.key, 'ok', attempt).id === expected) {
        rows = attempt.map((row) => ({ ...row }))
        break
      }
    }
  }

  return rows
}

function scenarioOutput(p, job, c, pick, row = {}) {
  const cfg = policy(p, job.key)
  const scenario = pick.key === job.key ? pick.scenario : ''
  const target = stepsOut(p, job.key).find((e) => e.id === scenario)?.rule
  const values = Object.fromEntries(c.fields.map((f) => [f.path, row[f.path] ?? fieldSample(f)]))
  if (pick.kind === 'api') return { state: 'ok', rows: [values] }
  if (cfg.judge || cfg.connection_id !== c.l.id) return { state: 'ok', rows: [values] }
  const rule = target || (scenario ? '' : cfg.rules[0])
  if (rule?.field && !rule.rhs) values[rule.field] = matchingValue(rule)
  if (scenario === 'other') avoidMatchedRules(values, cfg.rules)
  const rows = scenarioRows(p, job, values, scenario, cfg, rule)
  return { state: ['fail', 'empty'].includes(scenario) ? scenario : 'ok', rows }
}
export function sampleOutput(p, job, c, pick = { kind: 'job', key: job.key }) {
  // A path preview can supply an editable assumption. A real preview and
  // a pinned trial stay distinct and never dispatch automatic calls.
  const { rows: example, issue } = storedExample105(c)
  if (issue) return { state: 'empty', rows: [], source: 'fixture', gap96: issue }
  if (!example.length && c.op?.http101 && c.op?.example != null && !pick.scenario)
    return { state: 'empty', rows: [], source: 'fixture' }
  if (!example.length || (pick.key === job.key && pick.scenario)) {
    return { ...scenarioOutput(p, job, c, pick, example[0] || {}), source: 'custom' }
  }
  const rows = example.map((row) => Object.fromEntries(c.fields.map((f) => [f.path, row[f.path]])))
  return { state: 'ok', rows, source: 'fixture' }
}
export function formsFor(p, pick) {
  const scope = boundary(p, pick)
  return Object.fromEntries(
    scope.list.map((job) => [
      job.key,
      {
        values: Object.fromEntries(
          entryFields(p, job, scope).map((f) => [
            f.id,
            f.in === 'file' || f.type === 'files' ? [] : (f.example ?? f.sample ?? ''),
          ]),
        ),
        calls: Object.fromEntries(job.calls.map((c) => [c.l.id, sampleOutput(p, job, c, pick)])),
      },
    ]),
  )
}
// Edited assumptions invalidate saved responses in execution order. A
// registered example is read afresh, never relabelled from a previous trial.
export function updateTrialForms(p, scope, forms, job, patch) {
  const current = forms[job.key]
  const next = { ...forms, [job.key]: { ...current, ...patch } }
  if (!patch.values && !patch.calls) return next
  let downstream = !!patch.values
  for (const step of scope.list) {
    if (step.index < job.index) continue
    for (const call of step.calls) {
      const id = call.l.id
      const form = next[step.key]
      const response = form.calls[id]
      if (downstream && (response?.source === 'saved96' || response?.batches99)) {
        next[step.key] = { ...form, calls: { ...form.calls, [id]: sampleOutput(p, step, call) } }
      }
      if (step.key === job.key && patch.calls && current.calls[id] !== response) downstream = true
    }
  }
  return next
}

function sameRequests(link, answer, requests) {
  const fields = answer.bindings96
  if (!fields) return true
  const batches = answer.batches96
  // A failure terminates a sequence. Later requests never ran, even if planned.
  const used = batches.at(-1)?.failed ? requests.slice(0, batches.length) : requests
  if (fields.length !== Object.keys(link.inputs).length) return false
  return fields.every((field) => {
    const src = link.inputs[field.field]
    if (!src || used.length !== field.values.length) return false
    if (JSON.stringify(inputIdentity(link, src).signature) !== JSON.stringify(field.signature))
      return false
    return used.every(
      (q, i) =>
        JSON.stringify(q.values[field.field]) === JSON.stringify(field.values[i]) &&
        JSON.stringify(q.source_rows[field.field] || []) === JSON.stringify(field.sourceRows[i]),
    )
  })
}

function validateForm(p, job, scope, form) {
  for (const f of entryFields(p, job, scope)) {
    const v = form.values[f.id]
    if (f.required && (v == null || v === '' || (Array.isArray(v) && !v.length)))
      throw Error(f.name + ' 값을 넣어 주세요.')
    if (
      f.columns &&
      (!Array.isArray(v) ||
        v.length > 500 ||
        v.some((r) => f.columns.some((c) => !match(r.values[c.key], c.type))))
    )
      throw Error('표의 열과 행 수를 확인하세요.')
  }
}

function responseBatch(c, answer, req, index, item, args) {
  // A repeated request has its own answer. Keep original rows before
  // the user's filter. A new request cannot borrow another item's response.
  if (answer.batches99) return answer.batches99[index]
  if (answer.source === 'fixture' && c.op?.local && c.op.http101 && c.op.lesson101) {
    const example = lessonResponse(c.op, req.values)
    if (Array.isArray(example) && !example.length) return { rows: [] }
    return { rows: rowsFromExample({ ...c.op, example, fields: c.fields }) }
  }
  const fixedResponse =
    answer.source === 'saved96'
      ? answer.batches96?.[index]
      : answer.source === 'fixture' && bundledSample(c.op)
        ? inspectionSample(c.op.id, req.values)
        : null
  if (answer.source === 'saved96' && !fixedResponse) {
    // Retain the new request plan to explain a count or mapping change.
    // The missing response cannot be fabricated or treated as a result.
    item.pending96 = { title: c.title, evidence: { id: c.l.id, requests: args } }
    throw Error('추가된 호출에 맞는 응답이 없습니다. 이 조건으로 다시 시험하세요.')
  }
  return fixedResponse
}

function appendResults(k, c, answer, req, fixedResponse, rows, items) {
  for (const [ordinal, row] of rows.entries()) {
    if (answer.source === 'custom' || fixedResponse)
      for (const f of c.fields)
        if (!match(row[f.key], f.type)) throw Error(labelOf(f) + ' 가정값을 확인하세요.')
    if (answer.source === 'pinned' || (fixedResponse && answer.pinned96) || screened(c.l, row))
      items.push({
        id: JSON.stringify([k, c.l.id, req.id, ordinal]),
        request_id: req.id,
        row,
      })
    if (items.length > 1000) throw Error('결과가 1,000건을 넘습니다. 행을 선별하세요.')
  }
}

function callRecord(c, answer, used, items, batches96, failed) {
  const counts = new Map()
  for (const item of items) counts.set(item.request_id, (counts.get(item.request_id) || 0) + 1)
  const evidence = {
    id: c.l.id,
    name: c.title,
    items,
    received: batches96.reduce((n, b) => n + (b.rows?.length || 0), 0),
    requests: used.map((r, i) => ({
      ...r,
      count: counts.get(r.id) || 0,
      status: failed && i === used.length - 1 ? 'failed' : 'succeeded',
    })),
    field_labels: Object.fromEntries(c.fields.map((f) => [f.key, f.label])),
    input_labels: Object.fromEntries(c.op.inputs.map((f) => [f.name, labelOf(f)])),
  }
  return {
    title: c.title,
    source: answer.source,
    wasPinned96: answer.pinned96,
    batches96,
    inputs: used.map((r) => r.values),
    rows: items.map((i) => i.row),
    fields: c.fields,
    op: c.op,
    failed,
    evidence,
  }
}

// Resolve one connection against the immutable form and this rehearsal's
// upstream results. Every repeated request keeps its own evidence.
function rehearseCall(context, job, item, c, form, remaining) {
  const { scope, cache, trace } = context
  if (!c.op || c.op.can_use === false) throw Error('연결된 API를 확인하세요.')
  const answer = form.calls[c.l.id]
  if (answer.gap96) throw Error(answer.gap96)
  const args = requests(job, c, scope, form, cache, remaining)
  if (answer.source === 'saved96' && !sameRequests(c.l, answer, args)) {
    item.pending96 = { title: c.title, evidence: { id: c.l.id, requests: args } }
    throw Error('이전과 입력값이나 출처가 달라 저장한 응답을 사용할 수 없습니다.')
  }

  const used = [],
    batches96 = [],
    items = []
  let failed = args.length > 0 && answer.state === 'fail'
  if (answer.source === 'custom') trace.assumption = true
  if (answer.source === 'pinned') trace.pinned = true
  for (const req of args) {
    used.push(req)
    trace.calls++
    if (failed) {
      batches96.push({ failed: true, rows: [] })
      break
    }
    const fixed = responseBatch(c, answer, req, used.length - 1, item, args)
    if (fixed?.failed) {
      batches96.push(fixed)
      failed = true
      break
    }
    const rows = fixed ? fixed.rows : answer.state === 'ok' ? answer.rows : []
    const visible = rows.map((row) => Object.fromEntries(c.fields.map(({ key }) => [key, row[key]])))
    batches96.push({ rows: visible })
    if (answer.source === 'saved96') trace.assumption = true
    appendResults(job.key, c, answer, req, fixed, visible, items)
  }
  return callRecord(c, answer, used, items, batches96, failed)
}

function rehearseConnections(context, job, item, form) {
  if (!job.calls.length) return []
  const { p, scope, cache, allValues } = context
  const inputs = { ...form, values: { ...allValues, ...form.values } }
  const selected = scope.kind === 'api' ? null : policy(p, job.key).connection_id
  let rows = []
  let remaining = 100
  for (const c of job.calls) {
    const call = rehearseCall(context, job, item, c, inputs, remaining)
    item.calls.push(call)
    remaining -= call.evidence.requests.length
    if (call.failed) {
      item.state = 'fail'
      break
    }
    cache.set(makeKey(job.key, c.l.id), { items: call.evidence.items })
    if (scope.kind === 'api' || c.l.id === selected) rows = call.rows
  }
  return rows
}

function requireProof(job, item, zero, cache, trace) {
  const unavailable = reviewSources(job.node).filter((r) => {
    const rows = cache.get(makeKey(r.job_id, r.connection_id))?.items?.map((i) => i.row ?? i) || []
    const match = trace.steps.find((step) => step.key === r.job_id)?.edge?.matched_rows
    const indices = matchedIndices(r.connection_id, rows, match)
    return !hasResult(indices ? indices.map((i) => rows[i]) : rows, r)
  })
  item.missingHandover = unavailable.length > 0
  item.proofRequired =
    item.wait &&
    (unavailable.some((r) => r.whenMissing === 'note') ||
      job.node.confirmation_note_required ||
      (trace.pendingGap && (zero || !graphChecks(job.node).length)))
}

// Keep manual decisions separate from API failures and empty-result policies.
function decideNext({ p, trace, cache, allValues }, job, item, rows, approval) {
  const k = job.key
  const zero = item.state === 'empty'
  const empty = zero && emptyMode(job.node)
  const canConfirm = item.state !== 'fail' && !(empty === 'jump' && job.node.route)
  const judge = job.node.route?.judge && canConfirm
  const gap = item.state === 'fail' || (zero && empty !== 'valid')
  if (gap) trace.pendingGap = true
  item.wait = canConfirm && (job.type === 'manual' || job.node.human_confirmation !== false)
  requireProof(job, item, zero, cache, trace)
  item.checked = !!item.wait && !!approval
  item.edge = decide(p, k, judge ? approval || 'completed' : item.state, rows, {
    inputs: allValues,
    rows: (ref) => cache.get(makeKey(ref.job_id, ref.connection_id))?.items.map((i) => i.row),
  })
  if (item.edge.problem) throw Error(item.edge.problem)
  if (judge && !item.checked) item.edge = { kind: 'wait', id: 'wait', to: '', text: '담당자 판정 대기' }
  if (item.wait && approval === 'unchecked') {
    item.edge = { kind: 'end', id: 'end', to: '', text: '확인 불가' }
    item.fields = []
    trace.incomplete = true
    return false
  }
  if (item.checked && trace.pendingGap) {
    trace.recovered = true
    trace.pendingGap = false
  }
  return true
}

function prepareTransfer({ p, cache }, item) {
  const k = item.key
  if (item.edge.rule?.field && !item.edge.judge) {
    const source = cache.get(makeKey(k, policy(p, k).connection_id))
    if (source) {
      const transfer = rowSelection(source, item.edge.rule, item.edge.matched_rows)
      source.transfer = transfer
      source.forJob = item.edge.to
      item.scope = transfer.scope
    }
  }
  item.fields = ['empty', 'fail'].includes(item.state) ? [] : transfer(p, k, item.edge.to)
}

// A step returns its next job, or an empty key on confirmation, a scoped
// API test, or an explicit stop. Its record stays in the trace on error.
function rehearseStep(context, job, item, form, approval) {
  const { p, scope, trace } = context
  const k = job.key
  const issue = scope.kind !== 'api' && validatePolicy(p, k)
  if (issue) throw Error(issue)
  if (trace.steps.length > scope.list.length) throw Error('다음 작업의 순서를 확인하세요.')

  validateForm(p, job, scope, form)
  const rows = rehearseConnections(context, job, item, form)
  if (item.state === 'ok' && !rows.length) item.state = 'empty'
  if (scope.kind === 'api') {
    item.edge = { id: 'isolated', kind: 'end', to: '', text: 'API 시험 종료' }
    item.fields = []
    return ''
  }

  if (!decideNext(context, job, item, rows, approval)) return ''
  prepareTransfer(context, item)
  if (item.wait && !item.checked) {
    trace.waiting = k
    return ''
  }
  const next = item.edge.to
  if (next && !jobOf(p, next)) throw Error('다음 작업을 다시 선택하세요.')
  if (next && !scope.keys.has(next)) trace.outside = next
  return next
}

export function rehearse(p, pick, forms, approved = {}) {
  const scope = boundary(p, pick),
    cache = new Map(),
    trace = {
      steps: [],
      calls: 0,
      issue: '',
      outside: '',
      waiting: '',
      assumption: false,
      pendingGap: false,
      recovered: false,
    }
  const allValues = Object.assign(Object.create(null), ...Object.values(forms).map((x) => x.values))
  const context = { p, scope, cache, trace, allValues }
  let k = scope.entry
  while (k && scope.keys.has(k)) {
    const job = scope.kind === 'api' ? scope.list[0] : jobOf(p, k)
    const form = forms[k]
    const item = { key: k, calls: [], state: job.type === 'manual' ? 'manual' : 'ok' }
    // Only keep the scalar the author explicitly assigned. The preview
    // context is not part of saved criteria or serialized trial evidence.
    const wanted = scope.list.map((s) => s.node.context_input).filter((x) => x?.job_id === job.key)
    if (wanted.length) {
      const inputs = (job.node.inputs || []).filter(
        (f) => visibleInput(f) && wanted.some((x) => x.input === f.id),
      )
      Object.defineProperty(item, 'context104', {
        value: Object.fromEntries(inputs.map((f) => [f.id, form?.values?.[f.id]])),
      })
    }
    trace.steps.push(item)
    try {
      k = rehearseStep(context, job, item, form, approved[k])
    } catch (error) {
      trace.issue =
        job.no +
        ' ' +
        job.title +
        ' · ' +
        (error.message && /[가-힣]/.test(error.message)
          ? error.message
          : '입력과 연결된 결과를 확인하세요.')
      break
    }
  }
  if (trace.pendingGap && !trace.waiting && !trace.outside) trace.incomplete = true
  return trace
}

// Keep only non-payload facts. The trial never persists values, notes, filenames or API replies.
export function recap(p, scope, trace) {
  return {
    scope: scope.title,
    source: trace.assumption ? '가정값' : trace.pinned ? '고정한 시험 조회' : '등록한 예시 응답',
    incomplete: !!trace.incomplete,
    endLabel: trace.incomplete ? unverified(p.title) : '',
    recovered: trace.recovered,
    at: new Date().toLocaleTimeString('ko-KR'),
    calls: trace.calls,
    transferred: trace.steps.reduce(
      (n, item) => n + (scope.keys.has(item.edge.to) ? item.fields.length : 0),
      0,
    ),
    tasks: trace.steps.map((item) => ({
      no: jobOf(p, item.key).no,
      state: item.state,
      checked: item.checked,
      to: scope.keys.has(item.edge.to) ? jobOf(p, item.edge.to).no : '',
      outside: !!item.edge.to && !scope.keys.has(item.edge.to),
    })),
  }
}
