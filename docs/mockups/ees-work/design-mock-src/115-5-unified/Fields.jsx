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
import { canFix, useOf, selected } from '../115-4-unified/workflow.js'
import { isFile, titleOf, receiveLabel, sendLabel } from '../115-2-unified/model'

export function Use({ r, out, update, name }) {
  if (out)
    return (
      <button
        className="u5-switch"
        role="switch"
        aria-label={name + ' 산출물로 표시'}
        aria-checked={!!selected(r)}
        title={selected(r) ? '산출물에서 숨기기' : '산출물에 표시'}
        onClick={() => update({ include: !selected(r) })}
      >
        <i>
          <span />
        </i>
        <small>{selected(r) ? '표시' : '숨김'}</small>
      </button>
    )
  const locked = isFile(r) && r.required
  return (
    <div
      className="u5-use"
      data-usage={useOf(r)}
      title={locked ? '필수 파일은 업무 절차의 입력으로 사용합니다.' : undefined}
    >
      <select
        aria-label={name + ' 사용 방식'}
        value={useOf(r)}
        onChange={(e) => update({ usage: e.target.value })}
        disabled={locked}
      >
        <option value="input">작업 입력</option>
        {canFix(r) && <option value="fixed">고정값</option>}
        {!r.required && <option value="omit">전송 안 함</option>}
      </select>
      {locked ? <LockKeyhole size={13} /> : <ChevronDown size={14} />}
    </div>
  )
}

export function Fixed({ r, update, issue }) {
  const props = {
    'aria-label': r.key + ' 고정값',
    value: r.constant || '',
    onChange: (e) => update({ constant: e.target.value }),
    'aria-invalid': !!issue,
  }
  return (
    <div className="u5-fixed" title="도구에 저장되어 매번 전송됩니다.">
      <LockKeyhole size={14} />
      {r.type === 'boolean' ? (
        <select {...props}>
          <option value="">값 선택</option>
          <option value="true">참</option>
          <option value="false">거짓</option>
        </select>
      ) : (
        <input {...props} placeholder="저장할 고정값" />
      )}
    </div>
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
  const file = isFile(r)
  const Icon = file
    ? r.ext === 'XLSX'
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
  const active = out ? selected(r) : useOf(r) === 'input'
  const fixed = !out && useOf(r) === 'fixed'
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
                aria-label={name + ' 표시 이름'}
                data-rename
                value={r.label || ''}
                placeholder="표시 이름 입력"
                title={r.label || '표시 이름 입력'}
                onChange={(e) => update({ label: e.target.value })}
                maxLength={120}
                aria-invalid={!!issue && !fixed}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
                }}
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
          {file && (
            <button
              className="u3-send"
              onClick={out ? toggle : () => open({ format: true })}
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
            <Fixed {...{ r, update, issue }} />
          ) : !out && !active ? (
            <span className="u3-null" title="이 항목은 전송에서 제외됩니다.">
              —
            </span>
          ) : (
            <Value {...{ r, out, tested, update, open }} />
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
