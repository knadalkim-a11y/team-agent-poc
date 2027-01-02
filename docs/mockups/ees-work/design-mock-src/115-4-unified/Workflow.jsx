import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Eye,
  FileSpreadsheet,
  FileText,
  Type,
  Hash,
  ToggleRight,
  LockKeyhole,
  X,
  Info,
  AlertCircle,
} from 'lucide-react'
import { isFile, visible, titleOf } from '../115-2-unified/model'
import { canFix, useOf, selected, selection, checkWorkflow } from './workflow.js'
import TaskPreview from './TaskPreview'
import './workflow.css'

function OptionRow({ r, out, issue, patch, index }) {
  const use = out ? (selected(r) ? 'selected' : 'hidden') : useOf(r)
  const file = isFile(r),
    fixed = use === 'fixed',
    hidden = use === 'hidden' || use === 'omit'
  const Icon = file
    ? r.ext === 'XLSX'
      ? FileSpreadsheet
      : FileText
    : r.type === 'string'
      ? Type
      : r.type === 'boolean'
        ? ToggleRight
        : Hash
  const key = r.key || '항목 ' + (index + 1)
  const props = {
    'aria-label': key + ' 고정값',
    value: r.constant || '',
    onChange: (e) => patch({ constant: e.target.value }),
    'aria-invalid': !!issue,
  }
  return (
    <div className="w4-grid w4-field" data-usage={use} data-key={r.key} data-issue={!!issue}>
      <div className="w4-id">
        <i data-kind={r.type}>
          <Icon size={16} />
        </i>
        <div>
          <code title={key}>{key}</code>
          <small>
            {titleOf(r)}
            {r.array ? ' 배열' : ''}
            {!out && r.required && <b>필수</b>}
          </small>
        </div>
      </div>
      <div className="w4-editor">
        {fixed ? (
          <div className="w4-constant">
            <LockKeyhole size={14} />
            {r.type === 'boolean' ? (
              <select {...props}>
                <option value="">선택</option>
                <option value="true">참</option>
                <option value="false">거짓</option>
              </select>
            ) : (
              <input {...props} placeholder="고정값 입력" />
            )}
          </div>
        ) : (
          <input
            value={r.label || ''}
            aria-label={key + ' 표시 이름'}
            aria-invalid={!!issue}
            onChange={(e) => patch({ label: e.target.value })}
            placeholder={hidden ? '표시 안 함' : '표시 이름 입력'}
            maxLength={120}
          />
        )}
        {issue && <small role="alert">{issue}</small>}
      </div>
      {out ? (
        <button
          role="switch"
          aria-checked={!!selected(r)}
          aria-label={key + ' 산출물로 표시'}
          onClick={() => patch({ include: !selected(r) })}
          className="w4-switch"
        >
          <span />
          {selected(r) ? '표시' : '숨김'}
        </button>
      ) : (
        <div className="w4-choice">
          <select
            aria-label={key + ' 사용 방식'}
            value={use}
            disabled={file && r.required}
            title={file && r.required ? '필수 파일은 작업에서 연결해야 합니다.' : undefined}
            onChange={(e) => patch({ usage: e.target.value })}
          >
            <option value="input">작업 입력</option>
            {canFix(r) && <option value="fixed">고정값</option>}
            {!r.required && <option value="omit">전송 안 함</option>}
          </select>
          {file && r.required && <LockKeyhole size={14} />}
        </div>
      )}
    </div>
  )
}

export default function Workflow({ d, modify, jump }) {
  const [out, choose] = useState(false),
    [filter, filterBy] = useState(''),
    [editing, pin] = useState(-1),
    [only, toggle] = useState(false),
    [mobile, show] = useState(false)
  function search(query) {
    pin(-1)
    filterBy(query)
  }
  const scroller = useRef(null)
  const inputs = visible(d),
    rows = out ? d.outputs : inputs
  const preview = selection(d),
    issues = checkWorkflow(d)
  const list = rows
    .map((r, index) => ({ r, index }))
    .filter(
      ({ r, index }) =>
        (!only || (out ? selected(r) : useOf(r) === 'input')) &&
        (editing === index ||
          [r.key, r.label, titleOf(r)].join(' ').toLowerCase().includes(filter.trim().toLowerCase())),
    )
  const isComplete = list.length > 0 && list.every(({ r }) => selected(r))
  const changeSide = (flag) => {
    choose(flag)
    search('')
    toggle(false)
    show(false)
    if (scroller.current) scroller.current.scrollTop = 0
  }
  useEffect(() => {
    if (!jump) return
    changeSide(jump.out)
    requestAnimationFrame(() => {
      const element =
        [...(scroller.current?.querySelectorAll('[data-key]') || [])].find(
          (el) => el.dataset.key === jump.key,
        ) || scroller.current?.querySelector('[data-issue="true"]')
      element?.scrollIntoView({ block: 'nearest' })
      element?.querySelector('.w4-editor input,.w4-editor select')?.focus({ preventScroll: true })
    })
  }, [jump])
  function patchRows(group, patch) {
    const targets = new Set(group)
    const field = out ? 'outputs' : 'rows'
    modify(
      { ...d, [field]: d[field].map((r) => (targets.has(r) ? { ...r, ...patch } : r)) },
      !out && ('constant' in patch || 'usage' in patch),
    )
  }
  return (
    <div className="w4-layout" data-mobile-preview={mobile}>
      <button className="w4-mobile" onClick={() => show(!mobile)}>
        <Eye size={15} />
        {mobile ? '설정으로 돌아가기' : '업무 절차 미리보기'} · 입력 {preview.inputs.length} · 산출물{' '}
        {preview.outputs.length}
      </button>
      <section className="w4-rules">
        <div className="w4-header">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              data-config={v ? 'outputs' : 'inputs'}
              aria-pressed={out === v}
              onClick={() => changeSide(v)}
            >
              {v ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
              {v ? '산출물' : '작업 입력'}
              <span>
                {v ? preview.outputs.length : preview.inputs.length}{' '}
                <small>/ {v ? d.outputs.length : inputs.length}</small>
              </span>
              {(v ? d.outputs : inputs).some((r) => issues.has(r)) && (
                <AlertCircle size={15} className="w4-alert" />
              )}
            </button>
          ))}
          <label className="w4-find">
            <Search size={15} />
            <input
              aria-label="항목 검색"
              value={filter}
              placeholder="키 또는 이름 검색"
              onChange={(e) => search(e.target.value)}
            />
            {filter && (
              <button onClick={() => search('')} aria-label="검색 초기화">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <div className="w4-help">
          <Info size={15} />
          <span>
            {out
              ? '선택한 항목만 산출물로 표시합니다. 전체 응답은 API 시험에서 확인할 수 있습니다.'
              : '작업 입력만 사용자에게 보입니다. 고정값은 자동으로 보내고, 필수가 아닌 항목은 생략할 수 있습니다.'}
          </span>
        </div>
        <div className="w4-grid w4-labels">
          <div>{out ? '응답 키' : '요청 키'}</div>
          <div>{out ? '표시 이름' : '표시 이름 또는 고정값'}</div>
          {out ? (
            <button
              className="w4-all"
              disabled={!list.length}
              onClick={() =>
                patchRows(
                  list.map(({ r }) => r),
                  { include: !isComplete },
                )
              }
            >
              {filter ? '검색 결과 ' : only ? '표시 항목 ' : '전체 '}
              {isComplete ? '숨기기' : '표시'}
            </button>
          ) : (
            <div>사용 방식</div>
          )}
        </div>
        <div className="w4-list" ref={scroller}>
          {list.map(({ r, index }) => (
            <OptionRow
              key={index}
              {...{
                r,
                index,
                out,
                issue: issues.get(r),
                patch: (patch) => {
                  if (filter && Object.hasOwn(patch, 'label')) pin(index)
                  patchRows([r], patch)
                },
              }}
            />
          ))}
          {!list.length && (
            <p>
              {rows.length
                ? '조건에 맞는 항목이 없습니다.'
                : 'API 설정에서 항목을 추가하거나 OpenAPI 명세를 불러오세요.'}
            </p>
          )}
        </div>
        <footer>
          <label>
            <input type="checkbox" checked={only} onChange={(e) => toggle(e.target.checked)} />
            표시 항목만
          </label>
          <span>
            {out
              ? '표시 ' + preview.outputs.length + ' · 숨김 ' + (rows.length - preview.outputs.length)
              : '작업 입력 ' +
                preview.inputs.length +
                ' · 고정값 ' +
                rows.filter((r) => useOf(r) === 'fixed').length +
                ' · 전송 안 함 ' +
                rows.filter((r) => useOf(r) === 'omit').length}
          </span>
        </footer>
      </section>
      <TaskPreview {...preview} name={d.name} />
    </div>
  )
}
