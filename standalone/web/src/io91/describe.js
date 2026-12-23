import { hasId, resultIds, matchedRows } from '../api87/lineage.js'
import { countHint89, issueLabel91, sensitive } from '../graph89/wires.js'

// Keep the shape of the request distinct from the values recorded by a particular call.
// A name alone never implies that two APIs passed data to one another.
export function text90(name, value) {
  if (sensitive.test(name)) return '숨김'
  if (value === null || value === undefined || value === '') return '값 없음'
  if (Array.isArray(value))
    return value.length < 4 ? value.map((v) => text90(name, v)).join(', ') || '0건' : value.length + '개'
  if (typeof value === 'object') return '항목 ' + Object.keys(value).length + '개'
  if (typeof value === 'boolean') return value ? '예' : '아니요'
  return String(value)
}
const identity = (job, id) => JSON.stringify([job, id])
const isPresent = (o, k) => Object.hasOwn(o || {}, k)
function fieldValue(field, v) {
  return text90(field.key + ' ' + field.label, v)
}

export function describe90(plan, logs, display, motion) {
  const byKey = new Map(logs.map((x) => [identity(x.key, x.id), x]))
  const restricted = new Set(
    (display?.run?.attempts || [])
      .filter((a) => a.evidence_access && display.run.jobs?.[a.job_id]?.current_attempt === a.id)
      .map((a) => a.job_id),
  )
  const steps = plan.steps.flatMap((j) =>
    j.calls.map((c) => {
      const k = identity(j.key, c.l.id)
      const found = byKey.get(k)
      const open =
        !restricted.has(j.key) && !!c.op && !c.op.restricted && c.op.can_use !== false && !c.l.restricted
      const actual =
        open && found && found.version === c.l.version && found.operation_id === c.l.operation_id
          ? found
          : null
      // An open run can still reach this API. A skipped path or a finished
      // job with no evidence is different from a job awaiting its first call.
      const run = display?.run
      const job = run?.jobs?.[j.key]
      const pending = !!(
        open &&
        !found &&
        display?.whole &&
        run?.status === 'open' &&
        run.path?.current &&
        !run.path.skipped?.includes(j.key) &&
        (run.path.current === j.key || job?.status === 'pending') &&
        (!job?.current_attempt || job.status === 'api_pending')
      )
      const running = motion?.call?.key === j.key && motion.call.id === c.l.id
      const args = j.inputs.filter((a) => a.link.id === c.l.id)
      const inputs = !open
        ? []
        : args.map((a) => {
            const key = a.name
            const label = actual?.input_labels?.[key] || a.label || key
            const isConstant = isPresent(a.src, 'constant')
            const requests = actual?.requests || []
            const values = requests.filter((q) => isPresent(q.values, key)).map((q) => q.values[key])
            const many = [...new Set(values.map((v) => text90(key + ' ' + label, v)))]
            const value = actual
              ? many.length <= 3
                ? many.join(', ')
                : many.length + '개'
              : isConstant
                ? text90(key + ' ' + label, a.src.constant)
                : ''
            return {
              key,
              label,
              value,
              required: a.f?.required,
              ref: a.src.result,
              hint: isConstant
                ? '고정값'
                : a.src.shared
                  ? '처음 입력'
                  : a.src.table
                    ? '파일에서'
                    : '직접 입력',
              missing: actual && !values.length,
            }
          })
      const outputs = !open
        ? []
        : c.fields.map((field) => {
            const key = field.path,
              label = actual?.field_labels?.[key] || field.label || key
            const values = (actual?.items || []).map((it) => text90(key + ' ' + label, it.row?.[key]))
            const value =
              values.length === 1
                ? values[0]
                : values.length > 1 &&
                    field === c.fields[0] &&
                    values.length < 4 &&
                    values.join(', ').length < 26
                  ? values.join(', ')
                  : ''
            return { key, label, value, targets: [] }
          })
      const status = running
        ? '조회 중'
        : !open
          ? '권한 필요'
          : issueLabel91(actual?.status)
            ? issueLabel91(actual.status)
            : actual?.status === 'skipped'
              ? '호출 생략'
              : actual
                ? actual.count + '건'
                : pending
                  ? '호출 전'
                  : display
                    ? '미실행'
                    : ''
      return {
        id: k,
        jobKey: j.key,
        no: j.no,
        title: c.title,
        api: c.l.id,
        method: open ? c.op.method : '',
        inputs,
        outputs,
        open,
        actual,
        status,
        running,
        pending,
      }
    }),
  )
  const index = new Map(steps.map((step) => [step.id, step]))
  for (const dest of steps)
    for (const input of dest.inputs) {
      const ref = input.ref
      if (!ref) continue
      const source = index.get(identity(ref.job_id, ref.connection_id))
      const field = source?.outputs.find((f) => f.key === ref.field)
      const separate =
        display?.unit?.kind === 'api' || (display?.unit?.keys && !display.unit.keys.includes(ref.job_id))
      const unverified = separate ? '직접 입력' : '출처 미확인'
      if (!field) {
        input.hint = dest.actual ? unverified : '이전 결과'
        continue
      }
      const fromRows = resultIds(source.actual, ref.field)
      // The provenance printed in the panel is attached to this request, field and row.
      // Equal strings (or matching row numbers on two unrelated calls) are not evidence.
      const sentTo = new Map()
      for (const q of separate ? [] : dest.actual?.requests || []) {
        for (const id of matchedRows(q, input.key, fromRows)) {
          if (!sentTo.has(id)) sentTo.set(id, [])
          sentTo.get(id).push(q.id)
        }
      }
      const sent = !!sentTo.size
      if (dest.actual && !sent) {
        input.hint = dest.actual.requests?.length ? unverified : '전달 안 됨'
        continue
      }
      if (display && !dest.actual) {
        input.hint = dest.pending ? '호출 전' : '미실행'
        continue
      }
      input.origin = source.id
      input.from = field.label
      input.hint = source.title + ' · ' + field.label
      input.mode = countHint89(ref, field.label)
      input.sent = sent
      input.validRows = fromRows
      if (sent || !display)
        field.targets.push({ id: dest.id, name: dest.title, label: input.label, key: input.key, sentTo })
    }
  // A conditional branch can visit jobs in a different order than the definition.
  const rank = new Map(logs.map((x, i) => [identity(x.key, x.id), i]))
  return display
    ? steps.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity))
    : steps
}

export function preview90(call, output) {
  const actual = call.actual
  if (!call.open) return { label: '조회 권한 필요' }
  if (actual?.status === 'skipped') return { label: output ? '호출 생략' : '전달값 없음' }
  if (output && issueLabel91(actual?.status)) return { label: issueLabel91(actual.status) }
  if (output && actual?.count === 0) return { label: actual.received > 0 ? '선별 후 0건' : '결과 없음' }
  const list = (output ? call.outputs : call.inputs).filter((f) => !f.missing)
  if (!list.length) return { label: output ? '반환 항목 없음' : actual ? '보낸 값 없음' : '입력 없음' }
  const many = output && actual?.count > 1
  const front = list.slice(0, 3)
  return { fields: front, extra: list.length - front.length, amount: many ? actual.count : 0 }
}

export function rows90(call) {
  const reqs = call.actual?.requests || []
  const groups = reqs.map((req) => ({
    key: req.id,
    rows: [],
    status: req.status,
    received: req.received,
    inputs: call.inputs
      .filter((f) => isPresent(req.values, f.key))
      .map((f) => {
        const rows = matchedRows(req, f.key, f.validRows)
        return {
          ...f,
          origin: rows.length ? f.origin : undefined,
          hint: f.origin && !rows.length ? '출처 미확인' : f.hint,
          request: req.id,
          rows,
          value: fieldValue(f, req.values[f.key]),
        }
      }),
  }))
  const byRequest = new Map(groups.filter((g) => hasId(g.key)).map((g) => [g.key, g]))
  const separate = { key: 'unpaired', rows: [], inputs: [], unknown: true }
  for (const item of call.actual?.items || []) {
    const group = byRequest.get(item.request_id) || separate
    group.rows.push(
      call.outputs.map((f) => ({
        ...f,
        row: item.id,
        value: fieldValue(f, item.row?.[f.key]),
        targets: f.targets
          .filter((t) => t.sentTo.has(item.id))
          .map((t) => ({ ...t, requests: t.sentTo.get(item.id) })),
      })),
    )
  }
  if (separate.rows.length) groups.push(separate)
  return groups
}
