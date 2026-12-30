import { fileFormats } from '../connections/fileInputs.js'

// Treat the plan as a description. Actual values come only from the same
// permission-checked call projections used by the execution inspector.
function ports(step, call) {
  const definition = step.calls.find((c) => c.l.id === call.api)
  if (!call.open || !definition?.op) return []
  const { op, l } = definition
  return [
    ...(op.file_outputs || [])
      .filter((f) => l.file_outputs?.includes(f.path))
      .map((f) => ({
        key: f.path,
        label: call.actual?.file_labels?.[f.path] || l.output_labels?.[f.path] || f.label,
        file: true,
        type: fileFormats[f.media_type] || '파일',
        array: f.array,
        received: call.actual?.files?.[f.path] || [],
      })),
    ...call.outputs.map((field) => ({ ...field, file: !!field.file99 })),
  ]
}

function sourceLabel(index, ref) {
  const source = index.get(ref.job_id)
  const from = source?.calls.find((c) => c.api === ref.connection_id)
  const field = from?.ports.find((f) => f.key === ref.field)
  if (!field) return '조회 권한 필요'
  const choice = ref.selection
  const suffix =
    choice?.by === 'position'
      ? ' · ' + (choice.index + 1) + '번째'
      : choice?.by === 'name'
        ? ' · ' + choice.name
        : field.array
          ? ' · 전체'
          : ''
  return source.no + ' ' + field.label + suffix
}

export function publishedData114(unit) {
  const index = new Map(unit.p.steps.map((step) => [step.key, { ...step, calls: [] }]))
  for (const call of unit.ioCalls) {
    const step = unit.p.byId.get(call.jobKey)
    if (!step) continue
    const op = call.open && step.calls.find((c) => c.l.id === call.api)?.op
    index.get(step.key).calls.push({ ...call, op, ports: ports(step, call) })
  }
  for (const step of index.values()) {
    for (const call of step.calls) {
      const inputs = new Map(call.inputs.map((arg) => [arg.key, arg]))
      call.params = (call.op?.inputs || []).map((f) => {
        const input = inputs.get(f.name)
        const parts = input?.raw99?.join
        const refs =
          parts?.filter((r) => r.job_id) || input?.raw99?.files || (input?.ref ? [input.ref] : [])
        const label = input?.label || f.label || f.name
        const source = parts
          ? '조합 · ' + parts.map((r) => (r.job_id ? sourceLabel(index, r) : '직접 입력')).join(' + ')
          : refs.length
            ? refs.map((r) => sourceLabel(index, r)).join(' + ')
            : input?.attachment99
              ? '직접 첨부'
              : input?.value || input?.hint || '선택 안 함'
        return { label, key: f.name, required: f.required, file: f.in === 'file', source, refs }
      })
    }
  }
  return index
}
