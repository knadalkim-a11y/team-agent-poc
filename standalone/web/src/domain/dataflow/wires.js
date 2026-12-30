export const sensitive =
  /token|password|passwd|secret|api.?key|access.?key|user.?proof|credential|비밀번호|비밀키|인증키|접근키|암호|토큰|authorization|cookie/i
export const readableValue = (name, value) => {
  if (!sensitive.test(name) && value?.file99) return value.name
  if (!sensitive.test(name) && Array.isArray(value) && value.length === 1 && value[0]?.file99)
    return value[0].name
  if (sensitive.test(name) || !['number', 'string', 'boolean'].includes(typeof value)) return ''
  return typeof value === 'boolean' ? (value ? '예' : '아니요') : String(value)
}
export function issueLabel(status) {
  if (status === 'failed') return '호출 실패'
  if (status === 'unknown') return '결과 미확인'
  if (status === 'partial') return '일부 응답'
  return ''
}
export function rowCountHint(ref, label) {
  if (ref?.mode === 'batch') return '한 번에 전달'
  if (ref?.mode !== 'each') return ''
  const noun = /^(설비|지그|회의실|LOT)\s*(번호|ID)$/i.exec(label)?.[1]
  return noun ? noun + '별 1회' : '한 건씩'
}
function transferValue({ arg, ref, original, input, label, receiver }) {
  const sent = input.sent === true
  const dest = input.label
  const values = sent
    ? receiver.requests.flatMap((req) =>
        req.source_rows?.[arg.name]?.some((id) => input.validRows.has(id)) &&
        Object.hasOwn(req.values || {}, arg.name)
          ? [req.values[arg.name]].flat()
          : [],
      )
    : []
  const hint = rowCountHint(ref, label)
  const compact =
    values.length > 1
      ? values.length + '건 · ' + receiver.requests.length + '회 조회'
      : readableValue([arg.name, ref.field, dest, label].join(' '), values[0])
  const text =
    !sent && receiver && !input.missing && receiver.requests?.length
      ? input.hint
      : receiver?.status === 'skipped'
        ? '생략'
        : !receiver && issueLabel(original.actual?.status)
          ? '전달 안 됨'
          : compact || hint || ''
  return { text, count: values.length }
}
export function transferWires(unit, key, call, from = key) {
  const job = unit.p.byId.get(key)
  const to = unit.ioCalls.find((c) => c.jobKey === key && c.api === call.l.id)
  if (!to?.open) return []
  const receiver = to.actual
  return (job?.inputs || []).flatMap((arg) => {
    const ref = arg.src.result
    if (!ref || ref.job_id !== from || arg.link.id !== call.l.id) return []
    const source = unit.p.byId.get(from)?.calls.find((c) => c.l.id === ref.connection_id)
    const original = unit.ioCalls.find((c) => c.jobKey === from && c.api === ref.connection_id)
    const input = to.inputs.find((f) => f.key === arg.name)
    if (!source || !original?.open || !input) return []
    const label = original.outputs.find((f) => f.key === ref.field)?.label || arg.label
    const dest = input.label
    const sent = input.sent === true
    const each = ref.mode === 'each'
    const { text, count } = transferValue({ arg, ref, original, input, label, receiver })
    const position = job.calls.indexOf(source)
    const cross = key !== from
    return [
      {
        label,
        dest,
        text,
        count,
        each,
        sourceId: ref.connection_id,
        field: ref.field,
        input: arg.name,
        receiverId: call.l.id,
        sent,
        fromTitle: source.title,
        sourcePosition: position + 1,
        showSource: !cross && position !== job.calls.indexOf(call) - 1,
        toTitle: call.title,
      },
    ]
  })
}
export function crossingWires(unit, from, to) {
  const job = unit?.p.byId.get(to)
  return job?.calls.flatMap((c) => transferWires(unit, to, c, from)) || []
}
export function lineText(unit, from, to) {
  return wireLabel(crossingWires(unit, from, to))
}
export function wireLabel(wires) {
  if (wires.length !== 1) return ''
  const w = wires[0]
  return w.text ? w.label + (/^\d+건/.test(w.text) ? ' ' : ' · ') + w.text : ''
}
export function transferSourceLabel(a, p) {
  const ref = a.src.result
  const num = ref && p.byId.get(ref.job_id)?.no
  if (ref) return (num ? num + ' 결과' : '앞 결과') + ' · ' + a.label
  if (a.src.shared) return '처음 입력 · ' + a.label
  return a.label
}
export function outcomeLabels(rows, fallback) {
  if (!rows.length) return fallback
  const call = rows.at(-1)
  if (issueLabel(call.status)) return issueLabel(call.status)
  if (call.status === 'skipped') return '호출 생략'
  if (call.count === 0) return '0건'
  if (call.count > 1)
    return (
      call.count +
      '건 · ' +
      Object.values(call.field_labels || {})
        .slice(0, 2)
        .join(', ')
    )
  const parts = Object.entries(call.items?.[0]?.row || {})
    .map(([key, v]) => [
      call.field_labels?.[key] || key,
      readableValue(key + ' ' + (call.field_labels?.[key] || ''), v),
    ])
    .filter(([, v]) => v)
  if (!parts.length) return fallback
  return (
    parts
      .slice(0, 2)
      .map(([k, v]) => k + ' ' + v)
      .join(' · ') + (parts.length > 2 ? ' 외 ' + (parts.length - 2) + '개' : '')
  )
}
