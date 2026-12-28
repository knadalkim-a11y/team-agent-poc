// The same rehearsal engine drives both panels. Save a fixed, synthetic example
// and the promises chosen by the operator. Never learn an expectation on replay.
import { formsFor, rehearse } from './rehearsal.js'
import { boundary, entryFields, inputIdentity } from '../graph/requestPlan.js'
import { stepName, scenarioOrigin } from './scenario.js'
import { formatFieldValue } from '../dataflow/describe.js'
import { verdictName } from '../graph/impact.js'
import { compare, policy, stepsOut } from '../graph/routing.js'
import { makeKey } from '../connections/plan.js'
import { graphChecks, newId } from '../graph/actions.js'

export const criterionSections = { path: '실행 경로', data: '데이터 전달', human: '담당자 확인' }
const copy = (value) => structuredClone(value)
// Stored object keys may be ordered differently after a round trip.
const canonical = (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      )
    : v
const same = (a, b) => JSON.stringify(a, canonical) === JSON.stringify(b, canonical)
const error = (msg) => {
  throw Error(msg)
}
const redacted = (key) =>
  /password|passwd|secret|api[-_ ]?key|token|authorization|credential|cookie|비밀번호|인증키|인증번호|접근키|암호|토큰/i.test(
    key,
  )
const secret = (value) => {
  if (typeof value === 'string')
    return /^(?:bearer|basic)\s+\S+|-----BEGIN .*PRIVATE KEY-----|(?:authorization|passw(?:or)?d|api[_-]?key|token|secret)\s*[:=]\s*\S+/i.test(
      value,
    )
  if (!value || typeof value !== 'object') return false
  return Object.entries(value).some(([key, v]) => redacted(key) || secret(v))
}
const unit = (p, scope, id) => (scope.kind === 'api' ? scope.list[0] : p.byId.get(id))
const issue = (tone, at, reason, expected = '', actual = '', api = '') => ({
  verdict: tone,
  at,
  reason,
  expected,
  actual,
  api,
})
const partial = (at, reason, api) => issue('unknown', at, reason, '', '', api)
function choice(value) {
  return value === true ? 'completed' : value || ''
}
export function decisionLabel(s, v) {
  if (v === 'unchecked') return '확인 불가'
  if (!v) return '확인 대기'
  return s?.node?.route?.judge ? verdictName(s.node, choice(v)) : '확인 완료'
}
export function criterionScope(p, spec) {
  const pick = { ...(spec?.pick || { kind: 'all' }) }
  if (pick.kind === 'all') pick.key = p.steps[0]?.key
  if (pick.kind === 'stage') {
    const stage = p.stages.find((s) => s.key === spec.stageKey)
    if (!stage?.steps.length) error('시험했던 단계를 찾을 수 없습니다.')
    pick.key = stage.steps[0].key
  }
  return pick
}

function wire(p, s, call, a, scope) {
  const src = a.src
  const input = a.link.id
  const { kind: type, signature } = inputIdentity(a.link, src)
  const r = src.result
  const fromJob = r?.job_id || src.shared?.job_id
  const substitute = !!fromJob && (scope.kind === 'api' || !scope.keys.has(fromJob))
  const origin = substitute
    ? '대신 넣은 값'
    : r
      ? scenarioOrigin(p, r)
      : type === 'shared'
        ? '앞서 입력한 값'
        : type === 'input'
          ? '직접 입력'
          : type === 'constant'
            ? '고정값'
            : '표'
  const requests = call.evidence.requests
  return {
    job: s.key,
    id: input,
    field: a.name,
    label: a.label,
    title: call.title,
    origin,
    type,
    substitute,
    signature,
    values: requests.map((q) => q.values[a.name]),
    sourceRows: requests.map((q) => q.source_rows?.[a.name] || []),
    each: r?.mode === 'each',
  }
}
function proof(s, t, approved) {
  return {
    job: s.key,
    name: s.title,
    wait: !!t.wait,
    required: !!t.proofRequired,
    decision: t.checked ? choice(approved[s.key]) : '',
    judge: !!s.node.route?.judge,
    checks: graphChecks(s.node).map((v) => [v.id, v.name || v.title || v.label || '']),
    review: s.node.review_source || null,
    reviewOptions: {
      guide: s.node.confirmation_notes || '',
      draft: !!s.node.review_draft,
      hidden: !!s.node.review_hidden,
      caption: s.node.review_caption || '',
      input: s.node.context_input || null,
      basis: (s.node.confirmation_items || [])
        .filter((c) => c.basis?.length || c.basis?.field)
        .map((c) => ({ id: c.id, sources: Array.isArray(c.basis) ? c.basis : [c.basis] })),
    },
  }
}
function response(s, c) {
  const src = s.calls.find((x) => x.l.id === c.evidence.id)
  if (c.source === 'pinned' || c.wasPinned96)
    error('실제 조회 결과는 저장하지 않습니다. 가정값으로 바꿔 다시 시험하세요.')
  const batches96 = c.batches96 || []
  if (!src || c.evidence.requests.length !== batches96.length)
    error('호출별 응답을 확인할 수 없습니다. 편집에서 다시 시험하세요.')
  if (c.fields.some((f) => redacted(f.label + ' ' + f.key)) || secret(batches96))
    error('인증 정보가 포함된 결과는 기준에 저장할 수 없습니다.')
  return {
    job: s.key,
    id: c.evidence.id,
    api: src.l.operation_id,
    version: src.l.version,
    title: c.title,
    state: c.failed ? 'fail' : c.rows.length ? 'ok' : 'empty',
    batches96: copy(batches96),

    labels: c.fields.map((f) => [f.key, f.label]),
  }
}
export function criterionDetails(p, pick, trace, approved) {
  const scope = boundary(p, pick)
  const path = [],
    data = [],
    human = [],
    answers = []
  for (const t of trace.steps) {
    const s = unit(p, scope, t.key)
    path.push({
      job: s.key,
      name: s.title,
      no: s.no,
      to: t.wait && !t.checked ? '' : t.edge?.to || '',
      state: t.state,
      wait: !!t.wait && !t.checked,
      calls: t.calls.map((c) => c.evidence.id),
      title: t.calls.map((c) => c.title).join(' · '),
    })
    if (t.wait) human.push(proof(s, t, approved))
    for (const c of t.calls) {
      answers.push(response(s, c))
      for (const a of s.inputs.filter((a) => a.link.id === c.evidence.id)) {
        if (a.f?.in === 'file' || a.src.table)
          error('파일이나 붙여넣은 표가 필요한 시험은 저장하지 않습니다. 가상 입력을 사용하세요.')
        if (redacted(a.name + ' ' + a.label) || secret(c.inputs))
          error('인증 정보가 포함된 입력은 기준에 저장할 수 없습니다.')
        data.push(wire(p, s, c, a, scope))
      }
    }
  }
  return { path, data, human, answers }
}

function inputCaption(f, value) {
  const selected = f.enum?.find?.((x) => x?.id === value) || f.options?.find?.((x) => x?.id === value)
  // A picker can prefix an ID with the expected outcome ("이상 · EQ-0007").
  // Keep that outcome out of the input. The response supplies it separately.
  const caption = selected?.label || selected?.name
  return caption && !caption.endsWith(' · ' + value) ? caption : formatFieldValue(f.name, value)
}

function saveInput(job, f, value, values, hints) {
  if (f.trial_source && f.columns) {
    // In a scoped test, save only the substitute input cells that were
    // explicitly used. This is independent of file/table uploads.
    if (f.columns.some((c) => redacted(c.key + ' ' + c.label))) error('인증 항목은 저장할 수 없습니다.')
    values[f.id] = (value || []).map((row) => ({
      line: row.line,
      values: Object.fromEntries(f.columns.map((c) => [c.key, copy(row.values[c.key])])),
    }))
    hints.push({ job, label: '대신 넣은 값', value: values[f.id].length + '건' })
    return
  }
  if (f.type === 'files' || f.columns) {
    if (value?.length || f.required)
      error('이 시험에는 파일이나 표가 필요해요. 원본 자료는 저장할 수 없습니다.')
    return
  }
  if (value === undefined || value === '') return
  if (redacted(f.name + ' ' + f.id) || secret(value))
    error('인증 정보가 포함된 시험은 저장할 수 없습니다.')
  if (typeof value === 'object' && !Array.isArray(value))
    error('개별 가정값을 사용하세요. 원본 문서는 저장하지 않습니다.')
  values[f.id] = copy(value)

  hints.push({ job, label: f.name, value: inputCaption(f, value) })
}

export function proposeCriterion(p, pick, forms, approved, trace) {
  if (!trace?.steps.length || trace.issue) error('시험 입력과 결과를 확인한 뒤 다시 시도하세요.')
  const scope = boundary(p, pick)
  const { path, data, human, answers } = criterionDetails(p, pick, trace, approved)
  const inputs = Object.create(null),
    hints = [],
    decisions = Object.create(null)
  // Whitelist fields. Do not retain confirmations, typed notes, files, or unused form state.
  for (const k of path) {
    const s = unit(p, scope, k.job)
    if (forms[s.key]?.privateInputs)
      error('최근 조회값을 기준으로 저장하지 않습니다. 연습값으로 바꿔 다시 시험하세요.')
    const fields = entryFields(p, s, scope)
    const values = (inputs[k.job] = Object.create(null))
    for (const f of fields) {
      const value = forms[s.key]?.values[f.id]
      saveInput(s.key, f, value, values, hints)
    }
  }
  for (const h of human) if (h.decision) decisions[h.job] = h.decision
  const focus = answers.find((a) => a.state !== 'ok') || answers[0]
  const end = path.at(-1)
  const name = situationName(p, scope, path, answers, hints, trace, human)
  const groups = { path: true, data: data.length > 0, human: human.length > 0 }
  const spec = {
    schema: 96,
    name,
    promise: end.name,
    scope: scope.title,
    pick: { kind: pick.kind, key: scope.entry, connectionId: scope.connectionId },
    stageKey: scope.kind === 'stage' ? scope.id : undefined,
    start: scope.entry,
    next: end.job,
    test: focus?.id,
    inputs,
    hints,
    answers,
    decisions,
    groups,
    path,
    human,
    data,
    forbid: [],
    require: [],
    waiting: trace.waiting || '',
    incomplete: !!trace.incomplete,
    outside: trace.outside || '',
  }
  if (new TextEncoder().encode(JSON.stringify(spec)).length > 245760)
    error('시험값이 커서 저장할 수 없습니다. 시험할 대상 수를 줄여 주세요.')
  return spec
}

export function validateCriterion(spec) {
  if (!spec.name.trim()) return '다음에 알아볼 수 있는 상황 이름을 입력하세요.'
  if ((spec.groups.data && !spec.data.length) || (spec.groups.human && !spec.human.length))
    return '시험에서 확인한 항목을 선택하세요.'
  if (!Object.values(spec.groups).some(Boolean) && !spec.require.length && !spec.forbid.length)
    return '다음에도 지킬 항목을 하나 이상 선택하세요.'
  if (spec.forbid.some((k) => spec.require.includes(k))) return '반드시 거칠 작업을 건너뛸 수 없습니다.'
  return ''
}
export function criterionPromise(spec) {
  const what = []
  if (spec.groups.path || spec.forbid.length || spec.require.length) what.push('경로')
  if (spec.groups.data)
    what.push(spec.data.some((a) => a.type === 'result' && !a.substitute) ? '전달값' : '입력값')
  if (spec.groups.human) what.push('확인')
  return what.join(' · ')
}
export function prepareCriterion(s, source, p, pendingId) {
  const v = copy(s)
  v.name = v.name.trim()
  const err = validateCriterion(v)
  if (err) error(err)
  v.promise = criterionPromise(v)
  if (!v.id) {
    v.id = pendingId || newId('case')
    v.created = Date.now()
    v.from = source || '초안'
    v.atSave = evaluateCriteria(p, v).verdict
  }
  return v
}

const checkInput = (got, expected) =>
  !!got.substitute !== !!expected.substitute ||
  !same(got.signature, expected.signature) ||
  !same(got.values, expected.values) ||
  !same(got.sourceRows, expected.sourceRows)
const displayWire = (a) =>
  a
    ? a.origin +
      ' → ' +
      (a.values.length
        ? a.values
            .slice(0, 3)
            .map((v) => formatFieldValue(a.label, v))
            .join(', ') + (a.values.length > 3 ? ' 외 ' + (a.values.length - 3) + '건' : '')
        : '전달 없음')
    : '입력 연결 없음'
function evidenceOK(evidence, a) {
  if (a.substitute || a.type !== 'result' || !a.values.length) return true
  const [key, id, field, mode] = a.signature
  const src = evidence.get(makeKey(key, id))
  if (!src) return false
  return a.values.every((value, i) => {
    const ids = a.sourceRows[i]
    const items = ids.map((k) => src.get(k))
    if (!ids.length || items.some((x) => !x || !Object.hasOwn(x.row, field))) return false
    const arr = items.map((x) => x.row[field])
    const isEqual = (x, y) =>
      same(x, y) || (['string', 'boolean', 'number'].includes(typeof x) && String(x) === String(y))
    return mode === 'each'
      ? arr.every((x) => isEqual(x, value))
      : Array.isArray(value) && mode !== 'one'
        ? value.length === arr.length && value.every((v, n) => isEqual(v, arr[n]))
        : arr.length === 1 && isEqual(arr[0], value)
  })
}

function replayGap(c, a) {
  if (!a) return '새로 거치는 API에 시험 응답이 없습니다.'
  if (!c.op || c.op.can_use === false) return 'API 명세를 확인할 수 없습니다.'
  if (a.api !== c.l.operation_id || a.version !== c.l.version)
    return 'API 판이 달라졌습니다. 같은 조건으로 다시 시험하세요.'
  if (a.batches96?.some((b) => b.rows.some((r) => c.fields.some((f) => !Object.hasOwn(r, f.key)))))
    return '새 결과 항목에 해당하는 가정값이 없습니다.'
  return ''
}

export function formsForCriteria(p, spec, forTrial = false) {
  const pick = criterionScope(p, spec)
  const scope = boundary(p, pick)
  // A verification starts empty. Only an interactive, new trial may suggest examples.
  const forms = forTrial ? formsFor(p, pick) : Object.create(null)
  const approved = { ...spec.decisions }
  const answers = new Map(spec.answers.map((a) => [makeKey(a.job, a.id), a]))
  const inputs = new Map()
  for (const wire of spec.data) {
    const k = makeKey(wire.job, wire.id)
    if (!inputs.has(k)) inputs.set(k, [])
    inputs.get(k).push(wire)
  }
  for (const s of scope.list) {
    const form = (forms[s.key] ??= { values: Object.create(null), calls: Object.create(null) })
    const values = spec.inputs[s.key] || {}
    for (const { id } of entryFields(p, s, scope)) {
      if (Object.hasOwn(values, id)) form.values[id] = copy(values[id])
      else if (!forTrial) form.values[id] = ''
    }
    for (const c of s.calls) {
      const key = makeKey(s.key, c.l.id)
      const a = answers.get(key)
      const gap = replayGap(c, a)
      if (gap) {
        if (!forTrial) form.calls[c.l.id] = { gap96: gap }
        continue
      }
      form.calls[c.l.id] = {
        source: 'saved96',
        state: 'ok',
        batches96: forTrial ? copy(a.batches96) : a.batches96,
        bindings96: inputs.get(key) || [],
        rows: forTrial ? copy(a.batches96[0]?.rows || []) : [],
      }
    }
  }
  return { forms, approved, pick }
}
export function seedTrial(p, spec, assume) {
  const v = formsForCriteria(p, spec, true)
  if (spec.builtin && assume && spec.waiting) v.approved[spec.waiting] = assume
  return { ...v, title: spec.name }
}

// Compare the three claims separately. Never claim that a downstream hand-off
// was checked if the run stopped, or if the operator only chose path coverage.
const noneTrace = () => ({ steps: [], calls: 0, issue: '', waiting: '', pendingGap: false })
const ok = () => issue('match', null, '')
const no = (reason = '선택 안 함') => ({ verdict: 'off', reason })
const missing = (at, why) => partial(at, why || '아직 비교할 근거가 없습니다.')
const indexed = (trace, f) => trace.steps.findIndex((t) => t.key === f.at) + 1 || Number.MAX_SAFE_INTEGER
function compareClaims(p, spec) {
  const first = p?.steps[0]?.key
  const use = { ...spec.groups, path: spec.groups.path || !!spec.require.length || !!spec.forbid.length }
  const initial = { spec, trace: noneTrace() }
  const absent = (reason, key = first) => {
    const x = partial(key, reason)
    return {
      ...initial,
      ...x,
      details: Object.fromEntries(Object.keys(criterionSections).map((k) => [k, use[k] ? x : no()])),
    }
  }
  if (!first) return absent('이 판에 비교할 작업이 없습니다.')
  if (!p.byId.has(spec.start) && spec.pick.kind !== 'all')
    return absent('시험한 작업이 이 판에 없습니다.')
  try {
    const { pick, forms, approved } = formsForCriteria(p, spec)
    const scope = boundary(p, pick)
    const trace = rehearse(p, pick, forms, approved)
    const last = trace.steps.at(-1)
    const atEnd = last?.key || first
    if (!last) return absent('이 판에서 이전 시험을 재현할 수 없습니다.')
    const rows = trace.steps
    const reached = new Map(rows.map((t) => [t.key, t]))
    const evidence = new Map()
    for (const t of rows)
      for (const c of t.calls)
        evidence.set(makeKey(t.key, c.evidence.id), new Map(c.evidence.items.map((it) => [it.id, it])))
    const path = spec.path
    const gap = trace.issue
    const finished = !gap && !trace.waiting
    const coverage = coverageFor(p, spec, trace, scope)
    const remaining = new Set(coverage.remaining)
    const conflict = (key, why, exp, got, api) => issue('miss', key, why, exp, got, api)
    const pending = (key) =>
      partial(key || atEnd, gap || '담당자 확인이 필요해 이후 경로는 아직 확인하지 못했습니다.')
    const firstEdge = () => {
      const i = rows.findIndex((t, n) => t.key !== path[n]?.job)
      return i < 0 ? atEnd : rows[Math.max(0, i - 1)].key
    }
    const checkDestination = (t, old, i) => {
      if (t.wait && !t.checked && !old.wait) return pending(t.key)
      if (old.wait && (!t.wait || t.checked))
        return conflict(t.key, '담당자 확인에서 멈추지 않습니다.', '확인 대기', stepName(p, t.edge?.to))
      if (!old.wait && (t.edge?.to || '') !== old.to) {
        return conflict(
          t.key,
          '이 작업 다음에 선택한 경로가 달라졌습니다.',
          path[i + 1]?.name || stepName(p, old.to),
          stepName(p, t.edge?.to),
        )
      }
    }
    const checkStep = (old, i) => {
      const t = rows[i]
      if (!t || old.job !== t.key) {
        if (!t && !finished) return pending()
        const prev = rows[Math.max(0, i - 1)]
        return conflict(
          prev?.key || first,
          '다음에 거칠 작업이 달라졌습니다.',
          old.no + ' ' + old.name,
          t ? stepName(p, t.key) : '여기서 종료',
        )
      }
      if (gap && t === last) return pending()
      if (
        !same(
          t.calls.map((c) => c.evidence.id),
          old.calls,
        )
      )
        return conflict(
          t.key,
          '실행하는 API나 순서가 달라졌습니다.',
          old.title || '직접 수행',
          t.calls.map((c) => c.title).join(' · ') || '직접 수행',
        )
      if (t.state !== old.state) {
        const show = (s) =>
          ({ fail: '조회 실패', empty: '결과 없음', ok: '결과 있음', manual: '직접 수행' })[s] || '미확인'
        return conflict(t.key, '분기에 사용한 결과가 달라졌습니다.', show(old.state), show(t.state))
      }
      return checkDestination(t, old, i)
    }
    const checkRequiredJobs = () => {
      for (const key of spec.require)
        if (!reached.has(key)) {
          if (!p.byId.has(key)) return missing(atEnd, '지정한 작업이 이 판에 없습니다.')
          if (!finished && remaining.has(key)) return pending()
          return conflict(
            firstEdge(),
            '필수 작업을 거치지 않았습니다.',
            spec.names?.[key] || stepName(p, key),
            '경로에 없음',
          )
        }
      for (const key of spec.forbid) {
        if (reached.has(key))
          return conflict(
            key,
            '건너뛸 작업을 거쳤습니다.',
            (spec.names?.[key] || stepName(p, key)) + ' 생략',
            stepName(p, key) + ' 진입',
          )
        if (!p.byId.has(key)) return missing(atEnd, '지정한 작업이 이 판에 없습니다.')
        if (!finished && remaining.has(key)) return pending()
      }
    }
    const checkRoute = () => {
      if (!use.path) return no()
      if (spec.groups.path)
        for (const [i, old] of path.entries()) {
          const difference = checkStep(old, i)
          if (difference) return difference
        }
      const constraint = checkRequiredJobs()
      if (constraint) return constraint
      if (spec.groups.path && rows.length > path.length)
        return conflict(
          firstEdge(),
          '기준에 없던 작업을 거쳤습니다.',
          '여기서 종료',
          stepName(p, rows[path.length].key),
        )
      return gap ? pending() : ok()
    }
    const checkData = () => {
      if (!use.data) return no(spec.data.length ? '선택 안 함' : '해당 없음')
      for (const expected of spec.data) {
        const row = reached.get(expected.job)
        if (!row)
          return partial(firstEdge(), expected.title + '까지 도달하지 않아 입력을 비교하지 못했습니다.')
        const s = unit(p, scope, row.key)
        const actual = s.inputs.find((a) => a.link.id === expected.id && a.name === expected.field)
        const c =
          row.calls.find((a) => a.evidence.id === expected.id) ||
          (row.pending96?.evidence.id === expected.id ? row.pending96 : null)
        if (!actual)
          return conflict(
            row.key,
            expected.title + '의 입력 연결이 사라졌습니다.',
            displayWire(expected),
            '연결 없음',
          )
        if (!c) return partial(row.key, gap || expected.title + '의 전달 근거가 없습니다.', expected.id)
        const got = wire(p, s, c, actual, scope)
        if (checkInput(got, expected)) {
          const count = got.values.length !== expected.values.length
          const first = expected.values.findIndex(
            (v, i) => !same(v, got.values[i]) || !same(expected.sourceRows[i], got.sourceRows[i]),
          )
          const describe = (x) => {
            if (count) return x.origin + ' → ' + x.values.length + '회'
            if (first >= 0 && x.values.length > 1)
              return first + 1 + '번째 · ' + x.origin + ' → ' + formatFieldValue(x.label, x.values[first])
            return displayWire(x)
          }
          const indistinct = describe(expected) === describe(got)
          const reason = count
            ? '의 전달 횟수가 달라졌습니다.'
            : indistinct
              ? !same(got.sourceRows, expected.sourceRows)
                ? '의 값은 같지만 원본 행이 다릅니다.'
                : '의 값은 같지만 연결 방식이 다릅니다.'
              : '의 값이나 출처가 달라졌습니다.'
          return conflict(
            row.key,
            expected.title + '에 보낼 ' + expected.label + reason,
            describe(expected),
            describe(got),
            expected.id,
          )
        }
        if (c === row.pending96) return pending(row.key)
        if (!evidenceOK(evidence, got))
          return partial(row.key, '같은 값이지만 원본 결과에서 전달된 근거가 없습니다.', expected.id)
      }
      return ok()
    }
    const checkConfirmation = (old, row) => {
      const s = unit(p, scope, row.key)
      const now = proof(s, row, approved)
      if (!now.wait)
        return conflict(row.key, '담당자 확인을 건너뜁니다.', '담당자 확인', '확인 없이 진행')
      if (now.required !== old.required)
        return conflict(
          row.key,
          '확인 메모의 필수 여부가 바뀌었습니다.',
          old.required ? '메모 필수' : '메모 선택',
          now.required ? '메모 필수' : '메모 선택',
        )
      if (!same(now.checks, old.checks))
        return conflict(
          row.key,
          '담당자가 확인할 항목이 달라졌습니다.',
          old.checks.map((x) => x[1]).join(' · ') || '항목 없음',
          now.checks.map((x) => x[1]).join(' · ') || '항목 없음',
        )
      if (old.reviewOptions && !same(now.reviewOptions, old.reviewOptions))
        return conflict(
          row.key,
          '담당자 안내나 확인 항목에 연결한 값이 바뀌었습니다.',
          old.name + ' · 저장한 확인 설정',
          s.title + ' · 변경된 확인 설정',
        )
      if (now.judge !== old.judge || !same(now.review, old.review) || old.decision !== now.decision)
        return conflict(
          row.key,
          '담당자가 확인할 자료나 판정 방식이 바뀌었습니다.',
          old.name + ' · 저장한 확인 조건',
          s.title + ' · 수정된 확인 조건',
        )
      if (old.decision === 'unchecked' && (!trace.incomplete || last.key !== old.job))
        return conflict(
          row.key,
          '확인 불가 후 다음 작업으로 넘어갑니다.',
          '미점검으로 종료',
          stepName(p, row.edge?.to),
        )
    }
    const checkHuman = () => {
      if (!use.human) return no(spec.human.length ? '선택 안 함' : '해당 없음')
      for (const old of spec.human) {
        const row = reached.get(old.job)
        if (!row)
          return partial(firstEdge(), old.name + '에 도달하지 않아 확인 절차를 검증하지 못했습니다.')
        if (gap && row === last) return pending()
        const change = checkConfirmation(old, row)
        if (change) return change
      }
      return ok()
    }
    const details = { path: checkRoute(), data: checkData(), human: checkHuman() }
    const checked = Object.values(details).filter((v) => v.verdict !== 'off')
    const sort = (a, b) => indexed(trace, a) - indexed(trace, b)
    const bad = checked.filter((v) => v.verdict === 'miss').sort(sort)
    const unsure = checked.filter((v) => v.verdict === 'unknown').sort(sort)
    const verdict = bad[0] || unsure[0] || (checked.length ? ok() : missing(first))
    return { spec, trace, coverage, details, ...verdict, unchecked: approved[last.key] === 'unchecked' }
  } catch (e) {
    return absent(/[가-힣]/.test(e.message) ? e.message : '입력과 연결을 확인하세요.')
  }
}

// Follow only reachable successors of the stop. A sibling route that was
// deliberately skipped is different from a task beyond a pending decision.
function coverageFor(p, spec, trace, scope) {
  const kind = spec.pick.kind
  const none = { scope: kind, inScope: [], remaining: [], skipped: [], outside: [], checked: [] }
  if (!p?.steps.length) return none
  try {
    scope ??= boundary(p, criterionScope(p, spec))
  } catch {
    return none
  }
  const seen = new Set(trace.steps.map((s) => s.key))
  const stop = trace.waiting || (trace.issue && trace.steps.at(-1)?.key)
  const rest = new Set()
  if (!trace.steps.length) for (const id of scope.keys) rest.add(id)
  else if (stop && kind !== 'api') {
    const pending = [stop]
    while (pending.length) {
      const key = pending.pop()
      for (const { to } of stepsOut(p, key)) {
        if (to && scope.keys.has(to) && !seen.has(to) && !rest.has(to)) {
          rest.add(to)
          pending.push(to)
        }
      }
    }
  }
  const inScope = [...scope.keys]
  return {
    scope: kind,
    inScope,
    remaining: inScope.filter((k) => rest.has(k)),
    skipped: inScope.filter((k) => !seen.has(k) && !rest.has(k)),
    checked: [...seen],
    outside: p.steps.filter((s) => !scope.keys.has(s.key)).map((s) => s.key),
  }
}

export function coverageText(p, result) {
  const { trace, coverage, spec, verdict } = result
  const words = []
  if (coverage.scope !== 'all') words.push(spec.scope + '만')
  if (trace.waiting) words.push((p.byId.get(trace.waiting)?.no || '') + ' 확인 대기까지')
  if (coverage.remaining.length) words.push('이후 ' + coverage.remaining.length + '개 미검증')
  if (coverage.skipped.length) words.push('다른 경로 ' + coverage.skipped.length + '개 제외')
  if (!words.length && verdict === 'match' && spec.groups.path)
    words.push('선택한 경로 ' + coverage.checked.length + '개 작업')
  return words.join(' · ')
}

function decidingValue(p, trace, hints) {
  const first = trace.steps.find((t) => t.edge?.rule?.field)
  const condition = first?.edge?.rule
  const call = first?.calls.find((c) => c.evidence.id === policy(p, first.key).connection_id)
  const selected = call?.rows.find((r) => compare(r[condition.field], condition))
  const label = call?.fields.find((f) => f.key === condition.field)?.label
  return selected
    ? (label || '상태') + ' ' + formatFieldValue(label, selected[condition.field]) + ' 시 '
    : hints[0]
      ? hints[0].label + ' ' + hints[0].value + ' · '
      : ''
}

function situationName(p, scope, path, answers, hints, trace, human) {
  const end = path.at(-1)
  const outcome = trace.waiting
    ? end.name + ' 대기까지'
    : trace.incomplete
      ? end.name + ' 미점검'
      : end.name + ' 완료'
  // Preserve the outcome even when job/API names are long. For a branch
  // identify the actual deciding call and a matching row, not the first row.
  const ellipsis = (text, n) =>
    Array.from(text).length > n
      ? Array.from(text)
          .slice(0, n - 1)
          .join('') + '…'
      : text
  const join = (source) => {
    if (Array.from(source + outcome).length <= 65) return source + outcome
    const suffix = ellipsis(end.name, 30) + outcome.slice(end.name.length)
    return ellipsis(source.trim(), 64 - Array.from(suffix).length) + ' ' + suffix
  }
  if (scope.kind === 'api') {
    const answer = answers[0]
    const outcome =
      answer.state === 'fail'
        ? '호출 실패'
        : answer.state === 'empty'
          ? '결과 없음'
          : trace.steps[0].calls[0].rows.length + '건'
    const title = ellipsis(answer.title, 32) + ' ' + outcome
    return hints.length ? ellipsis(hints[0].label + ' ' + hints[0].value, 22) + ' · ' + title : title
  }
  const failure = answers.find((a) => ['fail', 'empty'].includes(a.state))
  if (failure) {
    const reason = failure.title + (failure.state === 'fail' ? ' 실패' : ' 결과 없음')
    const judged = human.find((h) => h.judge && h.decision && h.job !== end.job)
    const route = judged
      ? judged.name + ' ' + decisionLabel(p.byId.get(judged.job), judged.decision) + ' → '
      : ''
    return join(reason + ' · ' + route)
  }
  const source = decidingValue(p, trace, hints)
  const prev = path.at(-2)
  const via = prev && prev.name !== end.name ? (prev.title?.split(' · ')[0] || prev.name) + ' 후 ' : ''
  return join(source + via)
}

// All examples and operator-authored checks pass through these same claims.
export function evaluateCriteria(p, spec, assumption) {
  const fixed = (spec.builtin && assumption && spec.variants?.[assumption]) || spec
  const result = compareClaims(p, fixed)
  return result.coverage ? result : { ...result, coverage: coverageFor(p, fixed, result.trace) }
}

// Key by immutable projection and criterion identity, never by a workflow
// name or id alone. Replaying, pausing or selecting a row costs no evaluation.
export function comparisonCache(evaluate = evaluateCriteria) {
  const models = new WeakMap()
  return (p, spec, assumption = '') => {
    if (!p) return null
    if (!models.has(p)) models.set(p, new WeakMap())
    const rows = models.get(p)
    if (!rows.has(spec)) rows.set(spec, new Map())
    const variants = rows.get(spec)
    if (!variants.has(assumption)) variants.set(assumption, evaluate(p, spec, assumption))
    return variants.get(assumption)
  }
}
