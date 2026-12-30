import { CircleAlert, CircleCheck, Maximize2, Minimize2, ChevronLeft, ChevronRight } from 'lucide-react'
import { CopyButton, JsonInspector } from './JsonInspector.jsx'
import { meanings } from '../../domain/connections/methods.js'
import './exchange.css'

export function CallHeading({ caption, method, action, children }) {
  return (
    <div className="callHead111">
      <div>
        <small>{caption}</small>
        <div className="callTitle111">
          {children}
          {method && (
            <span data-method={method} title={meanings[method]?.[1]}>
              {method}
              <span className="sr111"> {meanings[method]?.[0]}</span>
            </span>
          )}
        </div>
      </div>
      {action}
    </div>
  )
}

export const responseViews = [
  ['table', '표로 보기'],
  ['json', '원본 JSON'],
]
export const inputViews = [
  ['fields', '항목별'],
  ['json', '입력값 JSON'],
]

// This component only presents the selected exchange. Changing the view cannot send a request.
// json and copy are always supplied by the owner of the already-redacted data.
export function ApiExchange({
  requestLabel = '전송한 요청',
  side,
  onSide,
  status,
  formats = [],
  format,
  onFormat,
  json,
  copy,
  zoom,
  notice,
  children,
  before,
  footer,
}) {
  const reply = side === 'response'
  const StatusIcon = status?.failed ? CircleAlert : CircleCheck
  const tools = zoom && (
    <button
      className="zoom111"
      type="button"
      title={zoom.label}
      aria-label={zoom.label}
      aria-pressed={zoom.wide}
      onClick={zoom.toggle}
    >
      {zoom.wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
    </button>
  )
  const choices = (
    <div className="formats111" role="group" aria-label={(reply ? '응답' : '요청') + ' 보기 형식'}>
      {formats.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={format === key} onClick={() => onFormat(key)}>
          {label}
        </button>
      ))}
    </div>
  )
  return (
    <div className="exchange111" data-side={side}>
      <div className="exchangeHead111 inspectorTabs109">
        <div role="group" aria-label="요청과 응답" className="sides111">
          <button type="button" aria-pressed={!reply} onClick={() => onSide('request')}>
            {requestLabel}
          </button>
          <button type="button" aria-pressed={reply} onClick={() => onSide('response')}>
            응답
          </button>
        </div>
        {status && (
          <div className="status111 http110" role="status" data-state={status.failed ? 'error' : 'ok'}>
            {reply && status.count != null && <span className="sum108">{status.count}건</span>}
            {status.text && (
              <strong>
                <StatusIcon size={14} aria-hidden />
                {status.text}
              </strong>
            )}
            {status.ms != null && <span>{status.ms} ms</span>}
          </div>
        )}
      </div>
      {before}
      {json ? (
        <JsonInspector key={side} {...json} tools={tools} formats={choices} notice={notice} />
      ) : (
        <>
          {(formats.length > 0 || copy || tools) && (
            <div className="exchangeBar111">
              {choices}
              {copy && <CopyButton key={side + format} {...copy} caption />}
              {tools}
            </div>
          )}
          {notice}
        </>
      )}
      {children}
      {footer}
    </div>
  )
}

export function RequestPicker({ index, total, move, done = true, labels }) {
  if (total < 2) return null
  return (
    <div className="requestPicker111">
      <button type="button" aria-label="이전 요청" disabled={!index} onClick={() => move(index - 1)}>
        <ChevronLeft size={15} />
      </button>
      <select aria-label="요청과 응답 선택" value={index} onChange={(e) => move(Number(e.target.value))}>
        {Array.from({ length: total }, (_, i) => (
          <option key={i} value={i}>
            {labels?.[i] || (done ? '호출' : '요청') + ' ' + (i + 1) + ' / ' + total}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="다음 요청"
        disabled={index >= total - 1}
        onClick={() => move(index + 1)}
      >
        <ChevronRight size={15} />
      </button>
    </div>
  )
}
