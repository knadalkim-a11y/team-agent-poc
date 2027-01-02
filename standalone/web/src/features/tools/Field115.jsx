import {
  ChevronDown,
  ChevronUp,
  LockKeyhole,
  FileSpreadsheet,
  FileText,
  Type,
  Hash,
  CalendarDays,
  ToggleRight,
  Pencil,
} from 'lucide-react'
import { source114, sourceOptions114 } from './registry114.js'
import { titleOf, included, sendLabel, receiveLabel } from './editor115.js'
import { useState } from 'react'
const names = {
  file: '작업 입력',
  user: '작업 입력',
  fixed: '고정값',
  omit: '전송 안 함',
  prior: '이전 작업 결과',
  review: '선택 필요',
}
export function Use({ r, out, update, name }) {
  if (out)
    return (
      <button
        className="u5-switch"
        role="switch"
        aria-label={name + ' 산출물로 표시'}
        aria-checked={!!included(r)}
        title={included(r) ? '산출물에서 숨기기' : '산출물에 표시'}
        onClick={() => update({ include: !included(r) })}
      >
        <i>
          <span />
        </i>
        <small>{included(r) ? '표시' : '숨김'}</small>
      </button>
    )
  const options = sourceOptions114(r).filter((k) => k !== 'prior' || source114(r) === 'prior')
  const source = source114(r)
  return (
    <div className="u5-use" data-usage={source === 'user' ? 'input' : source}>
      <select
        aria-label={name + ' 연결 방식'}
        value={source}
        disabled={!options.length}
        onChange={(e) => update({ source: e.target.value })}
      >
        {!options.includes(source) && (
          <option disabled value={source}>
            {names[source]}
          </option>
        )}
        {options.map((k) => (
          <option key={k} value={k}>
            {names[k]}
          </option>
        ))}
      </select>
      {options.length ? <ChevronDown size={14} /> : <LockKeyhole size={13} />}
    </div>
  )
}

// IME input and incomplete typed values stay local until the commit on blur.
export function Text115({ value, commit, ...props }) {
  const [text, set] = useState(null)
  return (
    <input
      {...props}
      value={text ?? value ?? ''}
      autoComplete="off"
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        if (text != null && text !== value) commit(text)
        set(null)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          set(null)
        }
      }}
    />
  )
}
export function Field({
  d,
  r,
  out,
  expanded,
  toggle,
  update,
  remove,
  tested,
  open,
  index,
  issue,
  Value,
  Details,
}) {
  const file = r.file
  const Icon = file
    ? titleOf(r) === 'XLSX'
      ? FileSpreadsheet
      : FileText
    : r.type === 'boolean'
      ? ToggleRight
      : r.type !== 'string'
        ? Hash
        : /date/i.test(r.key)
          ? CalendarDays
          : Type
  const name = r.key || '항목 ' + (index + 1)
  const active = out ? included(r) : ['user', 'file', 'prior'].includes(source114(r))
  const fixed = !out && source114(r) === 'fixed'
  const transfer = out ? receiveLabel(r) : sendLabel(d, r)
  return (
    <div
      className="u3-item"
      data-key={r.key}
      data-row={index}
      data-expanded={expanded}
      data-use={active ? 'use' : fixed ? 'fixed' : 'off'}
      data-error={!!issue}
    >
      <div className="u3-grid u3-field">
        <div className="u5-name">
          <i data-kind={file ? 'file' : r.type}>
            <Icon size={16} />
          </i>
          <div>
            <label className="u5-rename">
              <input
                autoComplete="off"
                disabled={r.groupedFile}
                aria-label={(out ? '응답 ' : '요청 ') + name + (out ? ' 산출물 이름' : ' 표시 이름')}
                data-rename
                value={r.label || ''}
                placeholder="표시 이름 입력"
                title={r.label || '표시 이름 입력'}
                onChange={(e) => update({ label: e.target.value })}
                onBlur={(e) => {
                  const value = e.target.value
                  if (value.trim() !== value) update({ label: value.trim() })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
                }}
                maxLength={120}
                aria-invalid={!!issue && !fixed}
              />
              <Pencil size={12} />
            </label>
            <button className="u5-key" onClick={toggle} title={name + ' · 항목 설정'}>
              <code>{r.key || '키 입력'}</code>
              {r.required && <sup aria-label="필수">*</sup>}
              {r.array && <em>배열</em>}
            </button>
          </div>
        </div>
        <div className="u3-shape">
          <button onClick={toggle} title="데이터 타입과 옵션 변경">
            {titleOf(r)}
          </button>
          {(file || r.base64) && (
            <button
              className="u3-send"
              onClick={out || !file ? toggle : () => open('format')}
              data-json={!out && d.mode === 'json'}
            >
              {transfer}
              <ChevronDown size={12} />
            </button>
          )}
        </div>
        <Use {...{ r, out, update, name }} />
        <div className="u3-value">
          {fixed ? (
            <div className="u5-fixed">
              <LockKeyhole size={14} />
              <Value {...{ r, d, out, tested, update, open }} />
            </div>
          ) : !out && !active ? (
            <span className="u3-null" title="이 항목은 전송에서 제외됩니다.">
              —
            </span>
          ) : (
            <Value {...{ r, d, out, tested, update, open }} />
          )}
        </div>
        <button
          className="u3-edit"
          aria-expanded={expanded}
          aria-label={(r.label || name) + ' 설정'}
          title="키, 타입, 필수, 배열 설정"
          onClick={toggle}
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      {issue && (
        <p className="u5-issue" role="alert">
          {issue}
        </p>
      )}
      {expanded && <Details {...{ r, d, out, update, remove, done: toggle }} />}
    </div>
  )
}
