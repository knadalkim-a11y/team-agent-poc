import { crossingWires } from '../../domain/dataflow/wires.js'

// An edge records control flow. Only the recipient's request proves delivery.
// Never expose values on the canvas or infer a transfer from a shared exit.
export function transferState100(unit, e, active = false) {
  const suffix = e.data.length > 1 ? ' 외 ' + (e.data.length - 1) : ''
  const name = (e.data[0] || '결과') + suffix
  const wires = unit?.p && unit?.ioCalls ? crossingWires(unit, e.from, e.to) : []
  const sent = wires.filter((w) => w.sent)
  const focus = sent[0] || wires[0]
  if (!active) return { text: name + ' 전달', focus }
  const receivers = wires.map((w) =>
    unit.ioCalls.find((c) => c.jobKey === e.to && c.api === w.receiverId),
  )
  const allSkipped = receivers.length > 0 && receivers.every((c) => c?.actual?.status === 'skipped')
  if (allSkipped) return { text: '전달 없음 · 호출 생략', focus, skipped: true }
  if (sent.length) {
    const common = sent.length === wires.length
    const label = common ? name : sent[0].label + (sent.length > 1 ? ' 외 ' + (sent.length - 1) : '')
    const count = sent.length === 1 && sent[0].count > 1 ? sent[0].count : 0
    return { text: label + (count ? ' ' + count + '건' : '') + ' 전달', focus, delivered: true }
  }
  if (receivers.length && receivers.every((c) => c?.actual))
    return { text: '전달 내역 없음', focus, skipped: true }
  return { text: name + ' 연결', focus }
}
