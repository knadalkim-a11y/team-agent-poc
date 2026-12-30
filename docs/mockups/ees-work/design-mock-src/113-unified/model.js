// All payloads are embedded synthetic examples. No network, account or storage.
const { sheets, files } = SAMPLE_FILES
export { sheets }
const labels = {
  xlsx: '생산 실적표',
  csv: '불량 내역',
  pdf: '생산 보고서',
  png: '라인별 달성률',
  zip: '생산 자료 묶음',
  json: '실적 요약',
}
export const examples = Object.fromEntries(
  Object.entries(files).map(([id, file]) => {
    const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))
    return [id, { ...file, id, bytes, label: labels[id] }]
  }),
)
export const types = { form: 'multipart/form-data', json: 'JSON · Base64', binary: 'Binary · 파일 원본' }
export const apiNames = ['생산 자료 조회', '보고서 생성']
export const urls = [
  'https://mes.example.com/api/production/daily',
  'https://report.example.com/api/reports/generate',
]
export const scenarios = [
  [
    ['pair', 'Base64 · XLSX + CSV', 'base64', ['xlsx', 'csv']],
    ['book', 'Base64 · XLSX', 'base64', ['xlsx']],
    ['binary', 'Binary · XLSX', 'binary', ['xlsx']],
    ['parts', 'Multipart · XLSX + CSV', 'parts', ['xlsx', 'csv']],
    ['url', '다운로드 URL · ZIP', 'url', ['zip']],
    ['data', 'Base64 · JSON', 'base64', ['json']],
  ],
  [
    ['report', 'Base64 · PDF', 'base64', ['pdf']],
    ['binary', 'Binary · PDF', 'binary', ['pdf']],
    ['parts', 'Multipart · PDF + PNG', 'parts', ['pdf', 'png']],
    ['url', '다운로드 URL · PNG', 'url', ['png']],
    ['combined', 'Base64 · PDF + PNG', 'base64', ['pdf', 'png']],
  ],
]
export const initialSend = {
  mode: 'form',
  key: 'file',
  multiple: false,
  sample: 'xlsx',
  reportType: '일일 보고서',
}
export const initialReceive = (api, scenario = scenarios[api][0][0]) => ({
  scenario,
  enabled: true,
  badPath: false,
  custom: false,
  name: '',
})
export function checkSend(send) {
  if (send.mode !== 'binary' && (!send.key.trim() || /[\s"'\\]/.test(send.key)))
    return '파일을 보낼 항목 이름을 확인하세요.'
  if (send.mode !== 'binary' && send.key.trim() === 'reportType')
    return 'reportType과 다른 항목 이름을 지정하세요.'
  return ''
}
export function receive(api, options) {
  const [id, caption, kind, ids] = scenarios[api].find(([id]) => id === options.scenario)
  const raw = ids.map((k) => examples[k])
  const multi = ids.length > 1
  const direct = kind === 'binary' || kind === 'parts'
  const prefix = multi ? 'files[].' : 'data.'
  const path = prefix + (kind === 'url' ? 'downloadUrl' : 'fileData')
  const namePath = prefix + 'fileName'
  const item = (f) => ({
    ...(multi ? { kind: f.id.toUpperCase() } : {}),
    fileName: f.name,
    ...(kind === 'url'
      ? { downloadUrl: 'https://files.example.com/export/daily.' + f.id }
      : { fileData: f.base64 }),
  })
  const json = multi ? { files: raw.map(item) } : { data: item(raw[0]) }
  const detail = direct
    ? [
        'HTTP/1.1 200 OK',
        'Content-Type: ' + (multi ? 'multipart/mixed; boundary=ees-demo' : raw[0].mime),
        ...raw.flatMap((f) => [
          ...(multi ? ['', '--ees-demo', 'Content-Type: ' + f.mime] : []),
          'Content-Disposition: attachment; filename="' + f.name + '"',
          '',
          '[' + f.bytes.length + ' bytes]',
        ]),
        ...(multi ? ['--ees-demo--'] : []),
      ].join('\n')
    : json
  const invalidName =
    options.custom &&
    (!options.name
      .trim()
      .toLowerCase()
      .endsWith('.' + raw[0].id) ||
      /[\\/:*?"<>|\x00-\x1f]/.test(options.name) ||
      options.name.trim().length <= raw[0].id.length + 1)
  const issue = !options.enabled
    ? ''
    : options.badPath
      ? '이 항목에는 파일 데이터가 없습니다. ' + path + '를 선택하세요.'
      : invalidName
        ? '파일 이름에 .' + raw[0].id + ' 확장자를 사용하세요.'
        : ''
  const outputs =
    options.enabled && !issue
      ? raw.map((f) => ({ ...f, name: options.custom ? options.name.trim() : f.name }))
      : []
  return { id, kind, caption, detail, multi, direct, path, namePath, raw, outputs, issue }
}
export function request(api, send, payload) {
  if (!api) return { date: '2026-12-30', plant: '1공장' }
  const key = send.key.trim()
  if (send.mode === 'json')
    return {
      [key]: send.multiple ? payload.map((f) => f.base64) : payload[0]?.base64,
      reportType: send.reportType,
    }
  if (send.mode === 'binary')
    return (
      'Content-Type: ' +
      payload[0]?.mime +
      '\n\n[' +
      payload[0]?.name +
      ' · ' +
      payload[0]?.bytes.length +
      ' bytes]'
    )
  return [
    'Content-Type: multipart/form-data; boundary=ees-demo',
    '',
    ...payload.flatMap((f) => [
      '--ees-demo',
      'Content-Disposition: form-data; name="' + key + '"; filename="' + f.name + '"',
      'Content-Type: ' + f.mime,
      '',
      '[' + f.bytes.length + ' bytes]',
    ]),
    '--ees-demo',
    'Content-Disposition: form-data; name="reportType"',
    '',
    send.reportType,
    '--ees-demo--',
  ].join('\n')
}
export function transfer(send, incoming, source, selection, reportType) {
  const sent =
    source === 'previous'
      ? incoming.filter((f) => selection.includes(f.id))
      : selection.map((id) => examples[id])
  if (!sent.length || (!send.multiple && sent.length > 1)) return null
  return {
    sent,
    source,
    mode: send.mode,
    key: send.mode === 'binary' ? '요청 본문' : send.key.trim(),
    detail: request(1, { ...send, reportType }, sent),
  }
}
export function download(file) {
  const src = URL.createObjectURL(new Blob([file.bytes], { type: file.mime }))
  const link = document.createElement('a')
  link.href = src
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(src), 15000)
}
export const size = (n) => (n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB')
