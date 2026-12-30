// Pure projections. The playback cursor is never stored with execution data.
import { currentReceipt } from '../../shared/dataflow/progress.js'
import { formatFieldValue } from '../../domain/dataflow/describe.js'
const limited = (s) => {
  const v = String(s || '')
  return v.length > 48 ? v.slice(0, 46) + '…' : v
}
const itemValue = (label, value) => (value ? limited(label + ' ' + value) : '')
const join = (...parts) => parts.filter(Boolean).join(' → ')
function fromJob(p, key) {
  const s = p.byId.get(key)
  return s && s.no + ' ' + s.title
}
const summary = (input, output, fallback) => join(input, output) || fallback
const how = (s) =>
  s?.node?.confirmation_note_required ? '담당자가 근거를 남길 차례입니다.' : '담당자가 확인할 차례입니다.'
function line(key, id, title, detail, rest = {}) {
  return { key, id, title: limited(title), detail: limited(detail), ...rest }
}
function callLine(j, id, title, inputs, outputs, status) {
  const arg = inputs.find((i) => i.value && i.ref) || inputs.find((i) => i.value)
  const sent = itemValue(arg?.label, arg?.value)
  const field = outputs.find((f) => f.value)
  const out = itemValue(field?.label, field?.value)
  return line(
    j.key,
    j.key + '-' + id,
    j.no + ' ' + title,
    summary(sent, out || status, '응답 항목 확인'),
    {
      api: id,
    },
  )
}
function nextLine(p, j, dest, caption, via) {
  const name = fromJob(p, dest)
  if (!name) return null
  return line(j.key, j.key + '-edge', j.no + ' 다음 경로', join(caption, name), { to: dest, via })
}
function assumedCall(j, c, id) {
  const args = j.inputs
    .filter((a) => a.link.id === id)
    .map((a) => ({
      label: a.label,
      ref: a.src.result,
      value:
        c.inputs.length === 1
          ? formatFieldValue(a.name + ' ' + a.label, c.inputs[0][a.name])
          : c.inputs.length + '건',
    }))
  const fields =
    c.rows.length === 1
      ? c.fields.map((f) => ({
          label: f.label,
          value: formatFieldValue(f.key + ' ' + f.label, c.rows[0][f.key]),
        }))
      : []
  return callLine(j, id, c.title, args, fields, c.failed ? '조회 실패' : c.rows.length + '건')
}

function stoppingPoint(t, j, comparison) {
  const { at, verdict, reason, api } = comparison
  if (at === j.key)
    return line(
      j.key,
      j.key + '-issue',
      (verdict === 'miss' ? '첫 차이' : '미확인') + ' · ' + j.no,
      reason,
      { api, tone: verdict, stop: true },
    )
  if (t.checked && t.edge?.text === '확인 불가')
    return line(
      j.key,
      j.key + '-unverified',
      j.no + ' ' + j.title,
      '확인 불가를 가정해 미점검으로 남깁니다.',
      { tone: 'wait' },
    )
  if (t.wait && !t.checked)
    return line(j.key, j.key + '-wait', j.no + ' ' + j.title, how(j), { tone: 'wait' })
  return null
}

export function simulationNarrative(p, comparison) {
  const { trace, at, api } = comparison
  const beats = []
  const onPath = new Set(trace.steps.map((t) => t.key))
  for (const t of trace.steps) {
    const j = p.byId.get(t.key)
    if (!j) continue
    const wrong = at === j.key
    for (const c of t.calls) {
      const id = c.evidence.id
      beats.push(assumedCall(j, c, id))
      if (wrong && api === id && id !== 'state') break
    }
    const stop = stoppingPoint(t, j, comparison)
    if (stop) {
      beats.push(stop)
      break
    }
    const next = t.edge?.to
    const caption = t.checked ? '담당자 확인을 가정' : t.edge?.text
    if (next && onPath.has(next)) {
      const b = nextLine(p, j, next, caption, t.edge?.kind)
      if (b) beats.push(b)
    } else if (!t.calls.length)
      beats.push(line(j.key, j.key + '-last', j.no + ' ' + j.title, '여기서 종료'))
  }
  return beats
}
function completedByJob(known) {
  const calls = new Map()
  for (const c of known) {
    if (!c.open || !c.actual) continue
    if (!calls.has(c.jobKey)) calls.set(c.jobKey, [])
    calls.get(c.jobKey).push(c)
  }
  return calls
}

function describeReceipts(unit, keys, beats, describeJob) {
  const {
    p,
    display: { run: r },
  } = unit
  for (const row of r.path?.receipts || []) {
    const j = p.byId.get(row.job_id)
    if (!j || !currentReceipt(r, keys, row)) continue
    const before = beats.length
    describeJob(j)
    if (row.via === 'api') continue
    if (row.incomplete) {
      beats.push(
        line(j.key, j.key + '-issue', j.no + ' ' + j.title, row.reason || '확인되지 않은 결과입니다.', {
          tone: 'warning',
        }),
      )
      break
    }
    if (row.to && !row.outside84 && keys.has(row.to)) {
      const next = nextLine(p, j, row.to, row.caption || '다음 작업', row.via)
      if (next) beats.push(next)
    } else if (before === beats.length)
      beats.push(line(j.key, j.key + '-done', j.no + ' ' + j.title, row.caption || '확인 결과 기록'))
  }
}

function describeWaiting(unit, beats, describeJob) {
  const { p, display: d } = unit
  const r = d.run
  const active = p.byId.get(r.path?.current)
  if (active && (d.waiting || d.inputKey) && !unit.motion) {
    describeJob(active)
    beats.push(
      line(
        active.key,
        active.key + '-wait',
        active.no + ' ' + active.title,
        d.ready ? '입력값이 준비되었습니다.' : d.inputKey ? '입력이 필요한 작업입니다.' : how(active),
        { tone: 'wait' },
      ),
    )
  }
}

// Receipts can arrive in a burst. Build the full *confirmed* prefix instead
// of playing the newest frame and discarding everything else.
export function runNarrative(unit) {
  const p = unit?.p,
    d = unit?.display,
    r = d?.run
  if (!p || !r || d.example90 || r.status === 'cancelled' || !unit.target) return []
  const known = unit.completed || []
  const beats = [],
    seen = new Set()
  const keys = new Set(d.unit.keys)
  const calls = completedByJob(known)
  const describeJob = (j) => {
    for (const c of (calls.get(j.key) || []).filter((c) => !seen.has(c.id))) {
      seen.add(c.id)
      const fail = c.actual.status === 'failed'
      const b = callLine(
        j,
        c.api,
        c.title,
        c.inputs,
        fail ? [] : c.outputs,
        fail ? '조회 실패' : (c.actual.count ?? 0) + '건',
      )
      beats.push({ ...b, tone: fail ? 'warning' : undefined })
    }
  }

  describeReceipts(unit, keys, beats, describeJob)
  describeWaiting(unit, beats, describeJob)
  // Single-API trials may finish without a job transition.
  for (const c of known) {
    const j = p.byId.get(c.jobKey)
    if (j && !seen.has(c.id) && keys.has(c.jobKey)) describeJob(j)
  }
  return beats
}
export const playbackDelay = (beat, rate = 1) =>
  Math.round(Math.min(6200, Math.max(3200, 1950 + (beat.title.length + beat.detail.length) * 61)) / rate)

function archivedValue(labels, values) {
  if (!values) return ''
  const key = Object.keys(labels || {}).find((key) => Object.hasOwn(values, key))
  if (!key) return ''
  return itemValue(labels[key], formatFieldValue(key + ' ' + labels[key], values[key]))
}

function archivedCall(c) {
  const request = c.requests?.length === 1 && c.requests[0]
  const item = c.items?.length === 1 && c.items[0]
  const incoming = request
    ? archivedValue(c.input_labels, request.values)
    : c.requests?.length
      ? c.requests.length + '건 입력'
      : ''
  const out =
    c.status === 'failed'
      ? '조회 실패'
      : c.status === 'skipped'
        ? '호출 생략'
        : archivedValue(c.field_labels, item?.row) || (c.count != null ? c.count + '건' : '결과 미확인')
  return join(incoming, out)
}

function archivedTransition(receipt, next, attempt) {
  if (receipt.incomplete) return '미확인으로 종료'
  if (next) return join(receipt.caption, next.no + ' ' + next.name)
  return attempt.status === 'succeeded' ? '확인 기록을 남겼습니다.' : receipt.caption || '기록 확인'
}

// Closed records already contain their own procedure and attempt identities.
// Never ask the current catalog, a newer draft, or a transport to fill a gap.
export function archivedNarrative(record) {
  if (!record?.receipts?.length || record.status === 'open') return []
  const attempts = new Map(record.attempts.map((a) => [a.id, a]))
  const beats = []
  for (const [index, receipt] of record.receipts.entries()) {
    const j = record.byId.get(receipt.job_id)
    const attempt = attempts.get(receipt.attempt_id)
    if (!j || !attempt || attempt.job_id !== j.id || attempt.restricted) return []
    const uid = 'past-' + index + '-'
    const meta = { attempt: attempt.id, index }
    const calls = attempt.outputs84 || []
    for (const [i, c] of calls.entries()) {
      beats.push(line(j.id, uid + i, j.no + ' ' + c.name, archivedCall(c), meta))
    }
    const next = record.byId.get(receipt.to)
    const to =
      next &&
      !receipt.outside84 &&
      !receipt.incomplete &&
      record.receipts[index + 1]?.job_id === receipt.to
    if (!calls.length || to || receipt.incomplete) {
      const memo = archivedTransition(receipt, to && next, attempt)
      beats.push(
        line(j.id, uid + 'path', j.no + ' ' + j.name, memo, {
          ...meta,
          tone: receipt.incomplete ? 'warning' : '',
        }),
      )
    }
  }
  return beats
}
