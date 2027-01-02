import { responseRule, workflowFiles } from './workflowOperation.js'

// The planner sees references only. The execution boundary must also verify
// the selected file is still available, for this run and this user.
export const isAsset99 = (v) =>
  v?.file99 === true && typeof v.name === 'string' && typeof v.id === 'string'
export const assets99 = (v) => (Array.isArray(v) ? v.filter(isAsset99) : isAsset99(v) ? [v] : [])
export const fileParam99 = (f) => f?.in === 'file' || f?.type === 'files'
export const isFileCall99 = (op) => !!op?.fileMode99 && !!op?.inputs?.some((f) => f.in === 'file')
export const outputFile99 = (op) => op?.fields?.find((f) => f.file99)
export function validateFile99(f, values) {
  if (!values?.length) return f.required === false ? '' : (f.label || f.name || '파일') + '을 첨부하세요.'
  if (!Array.isArray(values) || values.length !== 1 || !isAsset99(values[0]))
    return '파일을 다시 첨부해 주세요. 원본은 현재 탭에서만 사용할 수 있어요.'
  return ''
}

// HTTP tools keep upload bytes outside the definition. A single attachment input
// owns the ordered slots, even when different members have the same wire name.
export const workbookMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const fileFormats = {
  'application/octet-stream': '파일',
  [workbookMime]: 'XLSX',
  'application/pdf': 'PDF',
  'text/csv': 'CSV',
}
export function httpFileInputs(op) {
  const input = op?.inputs?.find((p) => p.in === 'file')
  if (!input || op.fileMode99) return []
  const settings = op.request_settings || {}
  return (settings.file_parts || [{ name: input.wire_name }]).map((part, index) => {
    const slot = settings.json_files?.[index]
    const name = slot?.name_path ? slot.path.slice(0, -1) : slot?.path
    const label = name?.reduce(
      (s, key) => s + (typeof key === 'number' ? '[' + key + ']' : (s ? '.' : '') + key),
      '',
    )
    return {
      name: input.name,
      index,
      label:
        (input.label && input.label !== '첨부 파일' ? input.label : label) || part.name || input.label,
      type: 'file',
      required: input.required !== false,
      array: !!slot?.path.some(Number.isInteger) || (!slot && (settings.file_parts?.length || 0) > 1),
      base64: !!slot,
      media_type: part.content_type || 'application/octet-stream',
      ...(slot && { path: slot.path }),
    }
  })
}

export function httpFileOutputs(op) {
  return workflowFiles(op).map((field, i) => ({
    ...field,
    base64: responseRule(op, field, i)?.kind === 'base64',
  }))
}
