import { letter } from '../../shared/files.js'

const label = (s) => String(s ?? '').replace(/\s/g, '')
const single = (row) => row?.[0] && !row.slice(1).some(Boolean)
const metadata = (row) =>
  row?.length >= 2 &&
  row.length % 2 === 0 &&
  row.every((v, i) =>
    i % 2 ? Boolean(v) : /^(설비ID|설비명|점검일|점검일자|작성일|작성자)$/.test(label(v)),
  )

export const numeric114 = (value) => /^[+-]?(?:\d+(?:,\d{3})*)(?:\.\d+)?%?$/.test(value)

export function verdict114(heading, value) {
  return /^(판정|상태|결과|점검결과|점검상태)$/.test(label(heading)) && ['정상', '이상'].includes(value)
    ? value
    : undefined
}

// Only promote a title/metadata block when a complete label row follows it.
// Keep sparse, numeric and ambiguous rows in their original grid coordinates.
export function sheetLayout114(rows) {
  const width = Math.max(0, ...rows.map((row) => row.length))
  const title = single(rows[0]) && !numeric114(rows[0][0]) ? rows[0][0] : ''
  const meta = rows[title ? 1 : 0]
  const hasMeta = Boolean(title) && metadata(meta)
  const index = Number(Boolean(title)) + Number(hasMeta)
  const header = rows[index]
  if (
    width < 2 ||
    !header ||
    !rows[index + 1] ||
    header.length !== width ||
    new Set(header).size !== width ||
    !header.every((v) => v && v.length <= 64 && /\p{L}/u.test(v))
  ) {
    return {
      title: '',
      meta: [],
      headings: Array.from({ length: width }, (_, i) => letter(i)),
      rows,
      numbered: false,
      summary: '',
    }
  }
  const last = rows.at(-1)
  const summary = single(last) && /^점검\s*\d+건\s*·/.test(last[0]) ? last[0] : ''
  return {
    title,
    meta: hasMeta ? meta : [],
    headings: header,
    rows: rows.slice(index + 1, summary ? -1 : undefined),
    numbered: /^(번호|순번|no\.?)$/i.test(label(header[0])),
    summary,
  }
}
