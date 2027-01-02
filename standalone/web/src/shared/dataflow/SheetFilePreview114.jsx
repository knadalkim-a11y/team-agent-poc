import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Download, FileCheck2, FileSpreadsheet, FileText } from 'lucide-react'
import { decodeFile, download, ext, openTable, sizeLabel } from '../files.js'
import { sheetLayout114, numeric114, verdict114 } from './previewSheet114.js'
import './theme114.css'
import './filePreview114.css'

const Pdf116 = lazy(() => import('./Pdf116.jsx'))
export const isPdf116 = (file) => ext(file.name) === 'pdf'
export const isSheet114 = (file) => ['xlsx', 'csv'].includes(ext(file.name))

// Only alignment uses this check. Never convert the actual measurement or unit.
function measurement(value) {
  return numeric114(value) || /^[+-]?\d+(?:\.\d+)?\s+[\p{L}°/%²³]+$/u.test(value)
}

function PreviewBook114({ sheets }) {
  const [selected, select] = useState(0)
  const sheet = sheets[selected]
  const layouts = useMemo(() => sheets.map((s) => sheetLayout114(s.rows)), [sheets])
  const { title, meta, headings, rows, numbered, summary } = layouts[selected]
  const shortMeta = meta.length === 4 && /^설비\s*ID$/.test(meta[0]) && /^점검일(자)?$/.test(meta[2])
  const verdictColumns = headings.map((heading, i) => rows.some((row) => verdict114(heading, row[i])))
  function navigate(e) {
    const count = sheets.length
    const index = {
      ArrowLeft: (selected + count - 1) % count,
      ArrowRight: (selected + 1) % count,
      Home: 0,
      End: count - 1,
    }[e.key]
    if (index == null || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    select(index)
    e.currentTarget.children[index].focus()
  }
  const numeric = headings.map(
    (_, i) =>
      rows.some((row) => measurement(row[i])) && rows.every((row) => !row[i] || measurement(row[i])),
  )
  return (
    <div className="book114">
      <div className="sheetHeading114" data-fallback={!title && !meta.length}>
        <b>
          <FileSpreadsheet />
          {title || sheet.name}
        </b>
        {!!meta.length && (
          <small>
            {meta.map((v, i) =>
              i % 2 ? (
                v
              ) : (
                <span key={i}>
                  {i > 0 && ' · '}
                  <span className={shortMeta ? 'sheetLabel116' : undefined}>{v} </span>
                </span>
              ),
            )}
          </small>
        )}
      </div>
      {headings.length ? (
        <div
          className="table114"
          key={selected}
          tabIndex={0}
          role="region"
          aria-label={sheet.name + ' 미리보기'}
        >
          <table aria-label={sheet.name} data-auto-index={!numbered && rows.length < sheet.rows.length}>
            <thead>
              <tr>
                {!numbered && (
                  <th scope="col" aria-label="행 번호">
                    #
                  </th>
                )}
                {headings.map((heading, i) => (
                  <th
                    scope="col"
                    key={i}
                    data-number={numeric[i]}
                    data-verdict-column={verdictColumns[i]}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, j) => (
                <tr key={j}>
                  {!numbered && <td>{j + 1}</td>}
                  {headings.map((heading, i) => {
                    const value = row[i] ?? ''
                    const verdict = verdict114(heading, value)
                    return (
                      <td key={i} data-number={numeric[i]} data-verdict-column={verdictColumns[i]}>
                        {verdict ? <span data-verdict={verdict}>{value}</span> : value}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <small>빈 시트입니다.</small>
      )}
      <div className="sheetBar114">
        <div className="sheetTabs114" role="group" aria-label="시트 선택" onKeyDown={navigate}>
          {sheets.map((s, i) => (
            <button type="button" key={i} aria-pressed={selected === i} onClick={() => select(i)}>
              {s.name}
              <span aria-hidden="true" className="sheetCount116">
                {layouts[i].rows.length}
              </span>
            </button>
          ))}
        </div>
        <small data-summary={!!summary} aria-live="polite">
          {summary || '표시 ' + rows.length + '행 · ' + headings.length + '열'}
        </small>
      </div>
      {!!sheet.formulas.length && <small>수식과 오류가 있는 셀은 비워 두었습니다.</small>}
      {(sheets.length === 8 || sheet.rows.length >= 100 || headings.length >= 50) && (
        <small>
          최대 8개 시트의 첫 100행과 50열까지 표시합니다. 전체 내용은 원본 파일에서 확인하세요.
        </small>
      )}
    </div>
  )
}

// A local draft already holds a File. For a verified response, materialize
// the exact bytes only while the preview is open. Never cache them in the plan.
export function SheetFilePreview114({ file: asset, localFile, sourceLabel, base64 }) {
  const [table, set] = useState(null)
  const [msg, fail] = useState('')
  const file = useMemo(() => {
    if (localFile !== undefined) return localFile
    try {
      return new File([decodeFile(asset.base64)], asset.name, { type: 'application/octet-stream' })
    } catch {
      return null
    }
  }, [localFile, asset.name, asset.base64])
  const tabular = file && isSheet114(file)
  useEffect(() => {
    if (!tabular) return
    let live = true
    openTable(file, { preview: true })
      .catch(async (error) => {
        // A later sheet can exceed the preview limit. Keep the existing first-sheet preview.
        if (!live || ext(file.name) !== 'xlsx') throw error
        const first = await openTable(file, { preview: true, firstOnly: true })
        if (live) fail('일부 시트를 읽을 수 없어 첫 번째 시트만 표시합니다.')
        return first
      })
      .then(
        (t) => live && set(t),
        (e) => live && fail(e.message),
      )
    return () => {
      live = false
    }
  }, [file, tabular])
  const Icon = tabular ? FileSpreadsheet : FileText
  return (
    <div className="filePreview114">
      <div className="fileStrip114">
        {file ? <FileCheck2 /> : <FileText />}
        <div>
          <b>{asset.name}</b>
          {file && base64 && <small>Base64 복원 완료</small>}
        </div>
        {file && (
          <button
            type="button"
            title={localFile ? '내려받기' : '다운로드'}
            aria-label={localFile ? '내려받기' : '다운로드'}
            onClick={() => download(asset.name, file)}
          >
            <Download /> {localFile ? '내려받기' : '다운로드'}
          </button>
        )}
      </div>
      <div className="fileInfo114">
        <b>
          <Icon />
          {[ext(asset.name).toUpperCase(), sizeLabel(asset.size)].filter(Boolean).join(' · ')}
        </b>
        {sourceLabel && <small>{sourceLabel}</small>}
      </div>
      {!file && (
        <p role="alert">
          {localFile === undefined
            ? '받은 파일을 읽을 수 없습니다.'
            : '파일을 보려면 API를 다시 실행하세요.'}
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
      {tabular && !msg && !table && <small role="status">시트를 불러오는 중입니다.</small>}
      {file && isPdf116(file) && (
        <Suspense fallback={<small>PDF를 여는 중입니다.</small>}>
          <Pdf116 key={asset.id} file={file} />
        </Suspense>
      )}
      {table && <PreviewBook114 sheets={table.sheets} />}
    </div>
  )
}
