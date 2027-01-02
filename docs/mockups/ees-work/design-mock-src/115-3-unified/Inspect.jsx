import { exampleValue } from './longSample'
import { useState, useRef } from 'react'
import { Check, Copy, File, CheckCircle2 } from 'lucide-react'
import { Modal } from '../115-unified/dialogs'
import { report, size, xl } from '../115-unified/model'
import {
  isFile,
  visible,
  jsonBody,
  jsonValue,
  mime,
  wire,
  sendLabel,
  queryUrl,
} from '../115-2-unified/model'
import './inspect.css'

const xlsx = (r) => !r.ext || ['파일', 'XLSX'].includes(r.ext)
function resultJSON(rows, full) {
  const entries = rows.map((r) => {
    if (!isFile(r)) {
      const value = exampleValue(r)
      return [r.key, jsonValue({ ...r, value }, full)]
    }
    if (!xlsx(r)) return [r.key, r.array ? [] : null]
    return [r.key, jsonValue({ ...r, files: [report] }, full)]
  })
  for (const r of rows) {
    if (isFile(r) && xlsx(r) && !r.fileObject && r.fileNameField) {
      const fileName = r.array ? [report.name] : report.name
      const field = entries.find(([key]) => key === r.fileNameField)
      if (field) field[1] = fileName
      else entries.push([r.fileNameField, fileName])
    }
  }
  return entries.length === 1 && entries[0][0] === '$' ? entries[0][1] : Object.fromEntries(entries)
}
function Summary({ d, rows }) {
  return (
    <div className="inspectSummary">
      <div>
        <b>{d.method}</b>
        <code>{(d.mode === 'query' ? queryUrl(d) : d.url) || '주소 미입력'}</code>
      </div>
      {d.mode !== 'query' && (
        <div>
          <b>Content-Type</b>
          <code>{mime(d)}</code>
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i}>
          <div>
            <strong>{d.mode === 'binary' ? '본문' : r.key || '키 미입력'}</strong>
            <small>
              {r.fileObject && isFile(r) && d.mode === 'json' ? 'Base64 파일 객체' : sendLabel(d, r)}
            </small>
          </div>
          {isFile(r) ? (
            <div>
              {!r.files?.length
                ? '시험 파일 미선택'
                : r.files.map((f, j) => (
                    <div className="inspectFile" key={j}>
                      <File size={16} />
                      <span>
                        {f.name}
                        <small>
                          {size(f)}
                          {d.mode === 'json'
                            ? ' → ' + f.data.length.toLocaleString('ko-KR') + '자'
                            : d.mode === 'binary'
                              ? ' · 파일명 제외'
                              : ' · 파일명 포함'}
                        </small>
                      </span>
                    </div>
                  ))}
            </div>
          ) : (
            <code>
              {!r.value ? '시험값 미입력' : d.mode === 'json' ? JSON.stringify(jsonValue(r)) : r.value}
            </code>
          )}
        </div>
      ))}
      {!rows.length && <p>등록한 요청 항목이 없습니다.</p>}
    </div>
  )
}
async function copyText(text, container) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Embedded previews may not expose the async clipboard. Keep focus within the active dialog.
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;'
    container.appendChild(area)
    const focus = document.activeElement
    try {
      area.focus()
      area.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
      focus?.focus()
    }
  }
}
export function Inspect({ d, close, response }) {
  const rows = response ? d.outputs : visible(d)
  const raw = response && rows.find((r) => r.raw && isFile(r))
  const [tab, select] = useState((response ? !raw : d.mode === 'json') ? 'json' : 'http')
  const [full, expand] = useState(false)
  const [copy, state] = useState('')
  const box = useRef(null)
  const fields = tab === 'fields'
  const binary =
    raw ||
    (!response && ['multi', 'binary'].includes(d.mode) && rows.some((r) => isFile(r) && r.files?.length))
  const has64 = response
    ? !raw && rows.some((r) => isFile(r) && xlsx(r))
    : d.mode === 'json' && rows.some((r) => isFile(r) && r.files?.length)
  const missing = response && rows.some((r) => isFile(r) && !xlsx(r))
  const renderText = (all) => {
    if (raw)
      return (
        'HTTP/1.1 200 OK\nContent-Type: ' +
        (xlsx(raw) ? xl : 'application/octet-stream') +
        (xlsx(raw)
          ? '\nContent-Length: ' +
            report.size +
            "\nContent-Disposition: attachment; filename*=UTF-8''" +
            encodeURIComponent(report.name) +
            '\n\n[' +
            report.size +
            ' bytes]'
          : '\n\n[예시 파일 없음]')
      )
    if (!response && tab === 'http') return wire(d, all)
    return JSON.stringify(response ? resultJSON(rows, all) : jsonBody(d, all), null, 2)
  }
  const tabs = [
    ['fields', '항목별'],
    ['http', 'HTTP 원문'],
    ...(d.mode === 'json' ? [['json', 'JSON']] : []),
  ]
  return (
    <Modal
      title={response ? '응답 원문' : '요청 원문'}
      close={close}
      wide
      foot={
        <>
          {copy === 'fail' && (
            <span className="inspectError" role="status">
              원문을 선택해 직접 복사해 주세요.
            </span>
          )}
          {!fields && (
            <button
              type="button"
              className="btn"
              data-inspect-copy
              onClick={async () => {
                const ok = await copyText(renderText(true), box.current)
                if (!ok) expand(true)
                state(ok ? 'ok' : 'fail')
              }}
            >
              {copy === 'ok' ? <Check /> : <Copy />}
              {copy === 'ok' ? '복사됨' : '원문 복사'}
            </button>
          )}
          <button type="button" className="btn primary" onClick={close}>
            닫기
          </button>
        </>
      }
    >
      <section className="inspect153" data-inspect={response ? 'response' : 'request'} ref={box}>
        <div className="inspectToolbar">
          {response ? (
            <strong>
              <CheckCircle2 size={16} />
              200 OK · {raw ? '파일 원본' : 'JSON'} 예시
            </strong>
          ) : (
            <div className="inspectTabs">
              {tabs.map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  data-inspect-tab={key}
                  aria-pressed={key === tab}
                  onClick={() => {
                    select(key)
                    state('')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {!fields && has64 && (
            <button
              type="button"
              className="inspectToggle"
              data-inspect-expand
              aria-expanded={full}
              onClick={() => expand(!full)}
            >
              Base64 {full ? '접기' : '전체 보기'}
            </button>
          )}
        </div>
        {fields ? (
          <Summary d={d} rows={rows} />
        ) : (
          <pre key={tab} tabIndex={0} data-inspect-code>
            {renderText(full)}
          </pre>
        )}
        {missing ? (
          <p>이 목업은 XLSX 응답 파일만 예시로 제공합니다.</p>
        ) : binary ? (
          <p>원본 파일은 크기만 표시합니다. 복사할 때도 파일 내용은 제외됩니다.</p>
        ) : has64 && !fields ? (
          <p>원문 복사에는 접힌 부분을 포함한 전체 Base64 문자열이 담깁니다.</p>
        ) : null}
      </section>
    </Modal>
  )
}
