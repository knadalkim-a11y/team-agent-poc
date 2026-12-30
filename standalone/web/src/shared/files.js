// Small, deliberately bounded data-only reader. Never evaluates a formula,
// follows a relationship outside the book, loads an object or renders markup.
const utf = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const MiB = 1024 * 1024
const UPLOAD_LIMIT = 30 * MiB
export const RUN_LIMIT = 60 * MiB,
  LIMIT = 500,
  MAXCOL = 50
const sizeHint = '파일당 ' + UPLOAD_LIMIT / MiB + ' MB 이하'
export function fileLimits(types) {
  const formats = types.includes('*') ? '모든 형식' : types.join('·').toUpperCase()
  return formats + ' · ' + sizeHint
}
function checkSize(file) {
  need(file && file.size > 0, '빈 파일은 사용할 수 없습니다. 내용이 있는 파일을 선택하세요.')
  need(file.size <= UPLOAD_LIMIT, sizeHint + '인 파일을 선택해 주세요.')
}
function need(v, reason = '파일을 읽을 수 없습니다. 일반 XLSX 또는 CSV로 다시 저장해 주세요.') {
  if (!v) throw new Error(reason)
}
export function letter(i) {
  let s = ''
  do {
    s = String.fromCharCode((i % 26) + 65) + s
    i = Math.floor(i / 26) - 1
  } while (i >= 0)
  return s
}
export const ext = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '')
export function sizeLabel(n) {
  return n < 1024 ? n + ' B' : n < MiB ? (n / 1024).toFixed(1) + ' KB' : (n / MiB).toFixed(1) + ' MB'
}
const decoderError = '텍스트 인코딩을 확인해 주세요. UTF-8 또는 한글 CSV를 읽을 수 있습니다.'
function textBytes(u8) {
  let content = ''
  try {
    content = decoder.decode(u8)
  } catch {
    try {
      content = new TextDecoder('euc-kr', { fatal: true }).decode(u8)
    } catch {
      throw Error(decoderError)
    }
  }
  need(!content.includes('\u0000'), decoderError)
  return content.replace(/^\uFEFF/, '')
}
const tooLarge = '시트마다 500행, 50열까지 미리 볼 수 있습니다. 범위를 줄여 다시 골라 주세요.'
function checkCell(s) {
  need(s.length <= 2000, '2,000자가 넘는 셀이 있습니다. 값을 줄여 다시 시도해 주세요.')
  return s
}
// Keep delimiter detection in sync with workbooks.py, including quoted
// headers that contain line breaks. Ties use comma, then tab, then semicolon.
function csvSeparator(data) {
  const counts = new Map([
    [',', 0],
    ['\t', 0],
    [';', 0],
  ])
  let quoted = false
  for (const c of data) {
    if (!quoted && c === '\n') break
    if (c === '"') quoted = !quoted
    else if (!quoted && counts.has(c)) counts.set(c, counts.get(c) + 1)
  }
  return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a))[0]
}
export function parseCSV(input, { preview = false } = {}) {
  const data = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const sep = csvSeparator(data)
  const rows = []
  let row = [],
    buf = '',
    quoted = false,
    after = false
  for (let i = 0; i <= data.length; i++) {
    const c = data[i]
    if (quoted) {
      if (c === '"' && data[i + 1] === '"') {
        buf += '"'
        i++
      } else if (c === '"') {
        quoted = false
        after = true
      } else if (c === undefined) throw Error('따옴표가 닫히지 않은 CSV 값이 있습니다.')
      else buf += c
    } else if (c === sep || c === '\n' || c === undefined) {
      row.push(checkCell(buf.trim()))
      buf = ''
      after = false
      need(row.length <= MAXCOL, tooLarge)
      if (c !== sep) {
        if (c !== undefined || data[i - 1] !== '\n') rows.push(row)
        if (preview && rows.length === 100) break
        need(rows.length <= LIMIT + 1, tooLarge)
        row = []
      }
    } else if (c === '"' && buf === '' && !after) quoted = true
    else {
      need(
        c !== '"' && (!after || c === ' '),
        'CSV에서 쉼표나 큰따옴표가 있는 셀의 따옴표를 확인해 주세요.',
      )
      buf += c
    }
  }
  return rows
}
const lookup = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let v = i
  for (let j = 0; j < 8; j++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  lookup[i] = v
}
function crc32(bytes) {
  let c = -1
  for (const x of bytes) c = (c >>> 8) ^ lookup[(c ^ x) & 255]
  return (c ^ -1) >>> 0
}
const dataView = (a) => new DataView(a.buffer, a.byteOffset, a.byteLength)
async function unzipBook(bytes) {
  const dv = dataView(bytes)
  const short = (p) => dv.getUint16(p, true),
    wide = (p) => dv.getUint32(p, true)
  const error = '암호나 매크로가 없는 .xlsx 파일을 선택해 주세요.'
  const compact = '압축 해제 후 파일이 큽니다. 필요한 데이터만 새 통합 문서에 복사해 주세요.'
  let end = bytes.length - 22
  while (end >= Math.max(0, bytes.length - 65557) && wide(end) !== 0x06054b50) end--
  need(end >= 0 && wide(end) === 0x06054b50 && !short(end + 4) && !short(end + 6), error)
  const count = short(end + 10),
    files = new Map()
  let p = wide(end + 16),
    total = 0
  need(count <= 200 && p + wide(end + 12) <= end, compact)
  for (let i = 0; i < count; i++) {
    need(wide(p) === 0x02014b50 && !(short(p + 8) & 1), error)
    const method = short(p + 10),
      c = wide(p + 20),
      size = wide(p + 24),
      crc = wide(p + 16),
      off = wide(p + 42)
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + short(p + 28)))
    need(
      !files.has(name) &&
        !/vbaproject|macrosheets|activex|externalLinks|embeddings|\.\.(\/|\\)/i.test(name),
      error,
    )
    total += size
    need(total <= 256 * MiB, compact)
    need([0, 8].includes(method), error)
    files.set(name, { method, c, size, crc, off })
    p += 46 + short(p + 28) + short(p + 30) + short(p + 32)
  }
  const used = new Set()
  let parsed = 0
  return async (name, preview = false) => {
    if (!files.has(name)) return ''
    need(!used.has(name))
    used.add(name)
    const { method, c, size, crc, off } = files.get(name)
    need(wide(off) === 0x04034b50, error)
    const offset = off + 30 + short(off + 26) + short(off + 28)
    need(offset + c <= end)
    // Original uploads are checked in full by the server. Skip a large sample
    // before inflation. Imports only parse the XML they actually use.
    if (preview && size > 6 * MiB) return null
    parsed += size
    need(size <= 32 * MiB && parsed <= 64 * MiB, compact)
    const raw = bytes.subarray(offset, offset + c)
    let content = raw
    if (method === 8) {
      need(
        typeof DecompressionStream !== 'undefined',
        '이 브라우저에서는 압축된 XLSX를 읽을 수 없습니다. CSV를 사용해 주세요.',
      )
      const reader = new Blob([raw])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader()
      content = new Uint8Array(size)
      let at = 0
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          if (at + value.length > size) {
            await reader.cancel()
            throw Error(compact)
          }
          content.set(value, at)
          at += value.length
        }
      } finally {
        reader.releaseLock()
      }
      need(at === size)
    }
    need(content.length === size && crc32(content) === crc)
    const s = decoder.decode(content)
    need(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(s), error)
    // Bound DOM allocation independently of the byte limit before parsing.
    let tags = 0
    for (let i = s.indexOf('<'); i !== -1; i = s.indexOf('<', i + 1)) {
      if (++tags > 240000) {
        if (preview) return null
        throw Error(compact)
      }
    }
    return s
  }
}
const nodes = (d, tag) => Array.from(d.getElementsByTagNameNS('*', tag))
const tag = (d, n) => d.getElementsByTagNameNS('*', n)[0]
function xml(s) {
  const doc = new DOMParser().parseFromString(s, 'application/xml')
  need(!tag(doc, 'parsererror'))
  return doc
}
function cellFormat(fmt, formats) {
  const id = Number(fmt.getAttribute('numFmtId'))
  const custom = formats.get(id) || ''
  // Colour, locale and condition directives, literal text, padding and
  // escaped characters are not date tokens (for example [Red]0.00\d).
  const tokens = custom.replace(/[\\_*].|"[^"]*"|\[[^[\]]*\]/g, '')
  return { id, custom, date: /[yd]/i.test(tokens) }
}
function formatExcel(n, fmt, epoch1904) {
  if (/^0{2,32}$/.test(fmt?.custom || '') && /^\d+$/.test(n)) return n.padStart(fmt.custom.length, '0')
  if (
    /^[-+]?\d+([.]\d+)?$/.test(n) &&
    ([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58].includes(
      fmt?.id,
    ) ||
      fmt?.date)
  ) {
    const t = Number(n)
    if (t > 0 && t < 2957000) {
      const dt = new Date((Math.floor(t) - (epoch1904 ? 24107 : 25569)) * 86400000).toISOString()
      return dt.slice(0, 10)
    }
  }
  return n
}
export async function unbook(bytes, { preview = false, firstOnly = false, tablePreview = false } = {}) {
  const read = await unzipBook(bytes)
  const wb = xml(await read('xl/workbook.xml')),
    rel = xml(await read('xl/_rels/workbook.xml.rels'))
  const is1904 = ['1', 'true'].includes(tag(wb, 'workbookPr')?.getAttribute('date1904'))
  const rels = new Map(
    nodes(rel, 'Relationship')
      .filter((r) => r.getAttribute('TargetMode') !== 'External')
      .map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]),
  )
  const sst = await read('xl/sharedStrings.xml', preview)
  if (sst === null) return null
  const text = (n) =>
    nodes(n, 't')
      .map((x) => x.textContent)
      .join('')
  const shared = sst ? nodes(xml(sst), 'si').map(text) : []
  const styles = await read('xl/styles.xml', preview)
  if (styles === null) return null
  let fmts = []
  if (styles) {
    const doc = xml(styles),
      formats = new Map(
        nodes(doc, 'numFmt').map((x) => [
          Number(x.getAttribute('numFmtId')),
          x.getAttribute('formatCode'),
        ]),
      )
    const xfs = tag(doc, 'cellXfs')
    if (xfs) fmts = nodes(xfs, 'xf').map((x) => cellFormat(x, formats))
  }
  const sheets = []
  const visible = nodes(wb, 'sheet').filter(
    (s) => !['hidden', 'veryHidden'].includes(s.getAttribute('state')),
  )
  need(visible.length > 0, '표시할 수 있는 시트가 없습니다.')
  if (!preview && !firstOnly) need(visible.length <= 8, '표시된 시트가 1~8개인 파일을 선택해 주세요.')
  // An attachment retains its original bytes. Bound only the visible sample,
  // keeping ZIP, XML and macro checks common to both operations.
  const sheetLimit = firstOnly ? 1 : preview ? (tablePreview ? 8 : 1) : 8
  for (const sheet of visible.slice(0, sheetLimit)) {
    const target = rels.get(
      sheet.getAttribute('r:id') ||
        sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'),
    )
    need(/^(?:\/?xl\/)?worksheets\/[A-Za-z0-9_-]+\.xml$/.test(target))
    const source = await read('xl/' + target.replace(/^\/?xl\//, ''), preview)
    if (source === null) return null
    const doc = xml(source)
    const rows = [],
      formulas = []
    for (const r of nodes(doc, 'row')) {
      const i = Number(r.getAttribute('r') || rows.length + 1) - 1
      if (preview && i >= (tablePreview ? 100 : 20)) break
      const cells = nodes(r, 'c')
      if (!cells.length) continue
      need(Number.isInteger(i) && i >= 0 && i <= LIMIT, tooLarge)
      const row = []
      for (const c of cells) {
        const ref = c.getAttribute('r') || letter(row.length) + (i + 1)
        const chars = ref.match(/^[A-Z]+/)?.[0] || ''
        let j = 0
        for (const ch of chars) j = j * 26 + ch.charCodeAt(0) - 64
        if (preview && j > MAXCOL) continue
        need(j > 0 && j <= MAXCOL, tooLarge)
        const type = c.getAttribute('t'),
          str = tag(c, 'v')?.textContent || ''
        let val = ''
        if (tag(c, 'f') || type === 'e') {
          formulas.push(ref)
        } else if (type === 's') {
          val = shared[Number(str)] ?? ''
        } else if (type === 'inlineStr') val = text(c)
        else if (type === 'b') val = str === '1' ? 'TRUE' : 'FALSE'
        else if (!type || type === 'n') val = formatExcel(str, fmts[Number(c.getAttribute('s'))], is1904)
        else val = str
        row[j - 1] = preview ? val.trim().slice(0, 2000) : checkCell(val.trim())
      }
      rows[i] = Array.from(row, (v) => v ?? '')
    }
    sheets.push({ name: sheet.getAttribute('name'), rows: Array.from(rows, (v) => v ?? []), formulas })
  }
  return sheets
}
export async function openTable(file, { firstOnly = false, preview = false } = {}) {
  checkSize(file)
  const type = ext(file.name)
  need(['xlsx', 'csv'].includes(type), '표는 .xlsx 또는 .csv 파일로 받을 수 있습니다.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let sheets
  try {
    sheets =
      type === 'csv'
        ? [{ name: 'CSV', rows: parseCSV(textBytes(bytes), { preview }), formulas: [] }]
        : await unbook(bytes, { firstOnly, preview, tablePreview: preview })
  } catch (e) {
    if (!/[가-힣]/.test(e.message))
      throw Error('파일 구조를 읽지 못했습니다. 암호와 매크로가 없는 XLSX나 CSV로 다시 저장해 주세요.')
    throw e
  }
  need(
    sheets?.some((s) => s.rows.length >= (preview ? 1 : 2)),
    '열 이름과 데이터가 각각 한 줄 이상 있어야 합니다.',
  )
  return { name: file.name, size: file.size, sheets }
}
// The input binding, not a display label or optional source hint, identifies the recipient.
export function fileReceiver(field, calls) {
  if (field.type !== 'files' || field.purpose !== 'analysis') return
  return calls.find(({ op, link, l }) =>
    op?.inputs?.some((p) => p.in === 'file' && (link || l).inputs[p.name]?.input === field.id),
  )
}

export async function openOriginals(
  files,
  types = ['log', 'txt', 'csv', 'xlsx'],
  limit = 3,
  { forward = false } = {},
) {
  need(files.length > 0 && files.length <= limit, '파일을 1~' + limit + '개 선택해 주세요.')
  need(
    new Set(files.map((f) => f.name)).size === files.length,
    '같은 이름의 파일이 있습니다. 이름을 구분해 주세요.',
  )
  files.forEach(checkSize)
  need(
    files.reduce((sum, file) => sum + file.size, 0) <= RUN_LIMIT,
    '한 회차에 총 60 MB까지 첨부할 수 있습니다.',
  )
  const all = []
  for (const f of files) {
    const t = ext(f.name)
    need(
      (forward && types.length === 1 && types[0] === '*') || types.includes(t),
      '허용 형식을 확인해 주세요. ' + types.join(', '),
    )
    const info = { name: f.name, size: f.size }
    if (forward) {
      need(
        f.name.trim() &&
          [...f.name].length <= 160 &&
          !/^[.]|[. ]$|[/\\:\x00-\x1f\x7f<>*?"|]/.test(f.name),
        '파일 이름을 확인하세요. 경로나 특수문자 없이 160자까지 사용할 수 있습니다.',
      )
      all.push(info)
      continue
    }
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (t === 'xlsx') info.preview = await unbook(bytes, { preview: true })
    else {
      const str = textBytes(bytes)
      // Do not materialize every match in a large log for a 20-code preview.
      const codes = new Set()
      for (const [code] of str.matchAll(/\b(?:E|ALM)[-_]?\d{2,6}\b/gi)) {
        codes.add(code.toUpperCase())
        if (codes.size === 20) break
      }
      info.codes = [...codes]
      info.excerpt = str.slice(0, 1600)
      info.truncated = str.length > 1600
    }
    all.push(info)
  }
  return all
}
function zip(files) {
  let offset = 0,
    length = 0
  const parts = [],
    index = []
  for (const [path, source] of Object.entries(files)) {
    const bytes = utf.encode(source),
      key = utf.encode(path),
      crc = crc32(bytes)
    const local = new Uint8Array(30 + key.length),
      central = new Uint8Array(46 + key.length)
    const l = dataView(local),
      c = dataView(central)
    l.setUint32(0, 0x04034b50, true)
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint32(42, offset, true)
    for (const [dv, a] of [
      [l, 0],
      [c, 2],
    ]) {
      dv.setUint16(4 + a, 20, true)
      dv.setUint16(12 + a, 33, true)
      dv.setUint32(14 + a, crc, true)
      dv.setUint32(18 + a, bytes.length, true)
      dv.setUint32(22 + a, bytes.length, true)
      dv.setUint16(26 + a, key.length, true)
    }
    local.set(key, 30)
    central.set(key, 46)
    parts.push(local, bytes)
    index.push(central)
    offset += local.length + bytes.length
    length += central.length
  }
  const end = new Uint8Array(22),
    e = dataView(end)
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, index.length, true)
  e.setUint16(10, index.length, true)
  e.setUint32(12, length, true)
  e.setUint32(16, offset, true)
  return new Blob([...parts, ...index, end], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
const esc = (s) =>
  String(s ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function workbook(sheets) {
  const m = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    rel = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const files = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
        )
        .join('') +
      '</Types>',
    '_rels/.rels':
      '<Relationships xmlns="' +
      rel +
      '"><Relationship Id="rId1" Type="' +
      r +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<workbook xmlns="' +
      m +
      '" xmlns:r="' +
      r +
      '"><sheets>' +
      sheets
        .map(
          (s, i) =>
            '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>',
        )
        .join('') +
      '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships xmlns="' +
      rel +
      '">' +
      sheets
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="' +
            r +
            '/worksheet" Target="worksheets/sheet' +
            (i + 1) +
            '.xml"/>',
        )
        .join('') +
      '</Relationships>',
  }
  sheets.forEach(({ rows }, i) => {
    const width = Math.max(...rows.map((row) => row.length), 1)
    files['xl/worksheets/sheet' + (i + 1) + '.xml'] =
      '<worksheet xmlns="' +
      m +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      Array.from(
        { length: width },
        (_, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="22" customWidth="1"/>',
      ).join('') +
      '</cols><sheetData>' +
      rows
        .map(
          (row, k) =>
            '<row r="' +
            (k + 1) +
            '">' +
            row
              .map(
                (v, j) =>
                  '<c r="' +
                  letter(j) +
                  (k + 1) +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  esc(v) +
                  '</t></is></c>',
              )
              .join('') +
            '</row>',
        )
        .join('') +
      '</sheetData></worksheet>'
  })
  return zip(files)
}
export function download(name, content) {
  const url = URL.createObjectURL(
    content instanceof Blob ? content : new Blob([content], { type: 'text/plain;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.download = name
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4500)
}

export async function encodeFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.toBase64) return bytes.toBase64()
  // A multiple of three keeps padding confined to the final chunk.
  const chunks = []
  for (let i = 0; i < bytes.length; i += 8190)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 8190))))
  return chunks.join('')
}
export function decodeFile(content) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(content)
  const binary = atob(content)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
