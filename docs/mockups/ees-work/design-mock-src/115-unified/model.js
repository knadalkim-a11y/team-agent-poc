import { parseSpec, samples } from './spec'
export const book = BOOKS.source
export const report = BOOKS.report
export const xl = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const modes = {
  multi: {
    title: '파일 첨부',
    sub: 'Multipart',
    mime: 'multipart/form-data',
    hint: '파일명과 원본을 다른 입력값과 함께 보냅니다.',
  },
  json: {
    title: 'Base64',
    sub: 'JSON',
    mime: 'application/json',
    hint: '파일을 Base64 문자열로 변환해 JSON 항목에 넣습니다.',
  },
  binary: {
    title: '파일 원본만',
    sub: 'Binary',
    mime: 'application/octet-stream',
    hint: '본문에 파일 하나의 원본만 담습니다. 파일명과 다른 항목은 보내지 않습니다.',
  },
}
export const types = {
  file: '파일',
  string: '문자',
  number: '숫자',
  integer: '정수',
  boolean: '참 / 거짓',
}
export const label = { multi: '파일 첨부', json: 'Base64', binary: '원본만', plain: '일반 문자열' }
export const newFile = () => ({
  key: 'file',
  label: '점검표',
  type: 'file',
  required: true,
  array: false,
  ext: 'XLSX',
  files: [],
  value: '',
})
export const empty = () => ({
  name: '',
  url: '',
  mode: 'multi',
  rows: [{ ...newFile(), label: '첨부 파일' }],
  outputs: [],
  warnings: [],
})
export const fixture = (which) => load(parseSpec(samples[which])[0], samples[which])
export function load(op, text) {
  const sample = Object.values(samples).includes(text.trim())
  return {
    ...op,
    source: text,
    original: op.mode,
    originalShape: shape(op),
    rows: op.rows.map((r) => ({ ...r, files: r.type === 'file' && sample ? [book] : [] })),
    outputs: [...op.outputs].sort((a, b) => Number(b.type === 'file') - Number(a.type === 'file')),
  }
}
export const visible = (d) =>
  d.mode === 'binary' ? [d.rows.find((r) => r.type === 'file') || newFile()] : d.rows
export const mime = (d) =>
  d.mode === 'binary'
    ? d.binaryMime || (d.original === 'binary' && d.mime) || modes.binary.mime
    : modes[d.mode].mime
export const shape = (d) =>
  JSON.stringify([d.mode, ...visible(d).map((r) => [r.key, r.type, r.array, r.required, !!r.fileObject])])
export const changed = (d) => d.originalShape && d.originalShape !== shape(d)
export const size = (f) => (f.size >= 1024 ? (f.size / 1024).toFixed(1) + ' KB' : f.size + ' B')
export const fileRows = (d) => visible(d).filter((r) => r.type === 'file')
export const filesOf = (d) =>
  fileRows(d)
    .flatMap((r) => r.files || [])
    .slice(0, d.mode === 'binary' ? 1 : 3)
export const fileType = (f) => f.mime || (/\.xlsx$/i.test(f.name) ? xl : 'application/octet-stream')
export function valueOfRow(r, full) {
  if (r.type === 'file') {
    const data = (r.files || []).map((f) => {
      const raw = full ? f.data : f.data.slice(0, 24) + '…'
      return r.fileObject ? { name: f.name, contentType: fileType(f), contentBase64: raw } : raw
    })
    return r.array ? data : (data[0] ?? null)
  }
  const convert = (v) =>
    v === '' ? null : r.type === 'string' ? v : r.type === 'boolean' ? v === 'true' : Number(v)
  return r.array ? r.value.split(',').map((v) => convert(v.trim())) : convert(r.value)
}
export function wire(d, full = false) {
  const head = 'POST ' + (d.url || '/') + '\nContent-Type: ' + mime(d)
  if (d.mode === 'binary')
    return head + '\n\n' + (filesOf(d).length ? '[' + filesOf(d)[0].size + ' bytes]' : '[파일 미선택]')
  if (d.mode === 'json') {
    const fields = visible(d).map((r) => [r.key, valueOfRow(r, full)])
    const body = fields.length === 1 && fields[0][0] === '$' ? fields[0][1] : Object.fromEntries(fields)
    return head + '\n\n' + JSON.stringify(body, null, 2)
  }
  const parts = visible(d).flatMap((r) => {
    const row = '--EES\nContent-Disposition: form-data; name="' + r.key + '"'
    if (r.type === 'file')
      return (r.files || []).map(
        (f) =>
          row +
          '; filename="' +
          f.name +
          '"\nContent-Type: ' +
          fileType(f) +
          '\n\n[' +
          f.size +
          ' bytes]',
      )
    return (r.array ? r.value.split(',') : [r.value]).map((v) => row + '\n\n' + v)
  })
  return head + '; boundary=EES\n\n' + parts.join('\n') + '\n--EES--'
}
export function check(d) {
  if (!d.name.trim()) return '도구 이름을 입력하세요.'
  try {
    const u = new URL(d.url)
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || /[{}]/.test(d.url))
      throw Error()
  } catch {
    return '예시 API의 고정 HTTP 또는 HTTPS 주소를 입력하세요.'
  }
  if (!filesOf(d).length)
    return fileRows(d).length ? '시험 파일을 선택하세요.' : '파일로 보낼 요청 항목을 지정하세요.'
  if (fileRows(d).reduce((n, r) => n + (r.files || []).length, 0) > 3)
    return '시험 파일은 합계 3개까지 선택하세요.'
  for (const r of visible(d)) {
    const missing = r.type === 'file' ? !r.files?.length : !r.value.trim()
    if (r.required && missing) return r.label + ' 항목에 시험값이 필요합니다.'
    if (
      !missing &&
      ['integer', 'number'].includes(r.type) &&
      (r.array ? r.value.split(',') : [r.value]).some(
        (v) => !v.trim() || !(r.type === 'integer' ? Number.isInteger : Number.isFinite)(Number(v)),
      )
    )
      return r.label + ' 항목의 숫자를 확인하세요.'
  }
}
