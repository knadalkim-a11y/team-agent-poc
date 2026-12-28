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
