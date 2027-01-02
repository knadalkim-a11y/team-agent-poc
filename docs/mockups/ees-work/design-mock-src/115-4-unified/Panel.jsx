import { exampleValue } from '../115-3-unified/longSample'
import { useOf, selected } from './workflow.js'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowDownLeft,
  ChevronDown,
  ChevronUp,
  Search,
  Plus,
  Trash2,
  FileSpreadsheet,
  File,
  CalendarDays,
  Hash,
  Type,
  ToggleRight,
  Eye,
  Paperclip,
  FileUp,
  CheckCircle2,
  Code2,
  X,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react'
import {
  isFile,
  visible,
  files,
  titleOf,
  sendLabel,
  receiveLabel,
  formatLabel,
  fresh,
  changed,
  mime,
} from '../115-2-unified/model'
import { report, types } from '../115-unified/model'

function Details({ r, d, out, update, remove, done }) {
  const binary = !out && d.mode === 'binary'
  const file = isFile(r)
  function typeChanged(v) {
    const next = files.includes(v)
    update({
      usage: 'input',
      constant: '',
      type: next ? 'file' : v,
      ext: next ? v : undefined,
      files:
        file &&
        next &&
        (v === '파일' || r.files?.every((f) => f.name.toLowerCase().endsWith('.' + v.toLowerCase())))
          ? r.files
          : [],
      value: '',
      raw: false,
      encoded: false,
      fileObject: false,
    })
  }
  const shape = file && (out ? !r.raw : d.mode === 'json')
  return (
    <div
      className="u3-details"
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter') done()
      }}
    >
      <div className="u3-config">
        <label>
          항목 키
          <input
            data-itemkey
            value={r.key}
            placeholder="영문 키 입력"
            onChange={(e) => update({ key: e.target.value })}
          />
        </label>
        <label>
          {out ? '산출물 이름' : '표시 이름'}
          <input
            value={r.label}
            placeholder="이름 입력"
            onChange={(e) => update({ label: e.target.value })}
          />
        </label>
        <label>
          데이터 타입
          <select value={file ? r.ext || '파일' : r.type} onChange={(e) => typeChanged(e.target.value)}>
            {!binary &&
              Object.entries(types)
                .filter(([k]) => k !== 'file')
                .map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
            {(out || d.mode !== 'query') && (
              <optgroup label="파일">
                {files.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {out && file && (
          <label>
            수신 방식
            <select
              value={r.raw ? 'raw' : 'json'}
              onChange={(e) => update({ raw: e.target.value === 'raw' })}
            >
              <option value="json">Base64 복원</option>
              <option value="raw">원본 파일</option>
            </select>
          </label>
        )}
        {shape && (
          <label>
            JSON 형식
            <select
              value={r.fileObject ? 'object' : 'text'}
              onChange={(e) => update({ fileObject: e.target.value === 'object' })}
            >
              <option value="text">Base64 문자열</option>
              <option value="object">파일 객체</option>
            </select>
          </label>
        )}
        {shape && !r.fileObject && out && (
          <label>
            파일명 키
            <input
              value={r.fileNameField || ''}
              placeholder="선택"
              onChange={(e) => update({ fileNameField: e.target.value })}
            />
          </label>
        )}
      </div>
      <div className="u3-flags">
        {['required', 'array'].map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={!!r[k]}
              disabled={binary}
              onChange={(e) =>
                update({
                  [k]: e.target.checked,
                  ...(file && i && !e.target.checked ? { files: r.files?.slice(0, 1) } : {}),
                })
              }
            />
            {i ? '배열' : '필수'}
          </label>
        ))}
        <i />
        {!binary && (
          <button className="u3-delete" onClick={remove}>
            <Trash2 size={14} />
            삭제
          </button>
        )}
        <button className="u3-close" onClick={done}>
          완료
        </button>
      </div>
    </div>
  )
}

function Value({ r, out, tested, update, open }) {
  const name = r.label || r.key || '새 항목'
  const file = isFile(r)
  if (out) {
    if (!tested) return <span className="u3-null">—</span>
    if (file)
      return !r.ext || ['파일', 'XLSX'].includes(r.ext) ? (
        <button className="u3-report" data-response-preview onClick={() => open({ preview: report })}>
          <FileSpreadsheet size={16} />
          <span>{report.name}</span>
          <Eye size={16} />
        </button>
      ) : (
        <span>{r.ext} · 예시</span>
      )
    const val = exampleValue(r)
    return <b className="u3-result">{r.array ? '[' + val + ']' : val}</b>
  }
  if (useOf(r) !== 'input')
    return (
      <button
        className="w4-shortcut"
        title="업무 절차 설정에서 변경"
        onClick={() => open({ editRule: r })}
      >
        {useOf(r) === 'fixed' ? '고정값 · ' + (r.constant || '값 입력') : '전송 안 함'}
      </button>
    )
  const props = {
    value: r.value || '',
    'aria-label': name + ' 시험값',
    onChange: (e) => update({ value: e.target.value }),
  }
  if (!file)
    return r.type === 'boolean' && !r.array ? (
      <select {...props}>
        <option value="">선택</option>
        <option>true</option>
        <option>false</option>
      </select>
    ) : (
      <input {...props} placeholder={r.array ? '쉼표로 구분' : '시험값 입력'} />
    )
  const f = r.files?.[0]
  const PickIcon = f ? Paperclip : FileUp
  return (
    <div className="u3-files">
      <button
        data-file-picker
        className="u3-picker"
        title={f ? f.name + ' · 클릭하여 바꾸기' : '시험 파일 선택'}
        aria-label={name + ' 시험 파일 선택'}
        onClick={() => open({ select: r })}
      >
        <PickIcon size={15} />
        <span>{f ? f.name : '파일 선택'}</span>
        {r.files?.length > 1 && <small>+{r.files.length - 1}</small>}
      </button>
      {f?.rows && (
        <button
          className="u3-eye"
          title="시험 파일 미리보기"
          aria-label="시험 파일 미리보기"
          onClick={() => open({ preview: f })}
        >
          <Eye size={16} />
        </button>
      )}
    </div>
  )
}
function Field({ d, r, out, expanded, toggle, update, remove, tested, open, index }) {
  const file = isFile(r)
  const Icon = file
    ? r.ext === 'XLSX'
      ? FileSpreadsheet
      : File
    : r.type === 'boolean'
      ? ToggleRight
      : r.type !== 'string'
        ? Hash
        : /date/i.test(r.key)
          ? CalendarDays
          : Type
  const name = r.label || (r.key ? '이름 미지정' : '새 항목')
  const fileLabel = out ? receiveLabel(r) : sendLabel(d, r)
  return (
    <div className="u3-item" data-expanded={expanded} data-row={index}>
      <div className="u3-grid u3-field">
        <button
          className="u3-name"
          aria-expanded={expanded}
          onClick={toggle}
          title={name + ' · ' + r.key}
        >
          <i data-kind={file ? 'file' : r.type}>
            <Icon size={17} />
          </i>
          <span>
            <b>
              {name}
              {r.required && <sup aria-label="필수"> *</sup>}
              {r.array && <em>배열</em>}
            </b>
            <code>
              {r.key || '키 입력'}
              {out && selected(r) && <small className="w4-published">산출물</small>}
            </code>
          </span>
        </button>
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
              {fileLabel}
              <ChevronDown size={12} />
            </button>
          )}
        </div>
        <div className="u3-value">
          <Value {...{ r, out, tested, update, open }} />
        </div>
        <button
          className="u3-edit"
          title="항목 설정"
          aria-label={name + ' 설정'}
          aria-expanded={expanded}
          onClick={toggle}
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      {expanded && <Details {...{ d, r, out, update, remove, done: toggle }} />}
    </div>
  )
}
export default function Panel({ d, out = false, tested, change, update, open, restore, focus }) {
  const key = out ? 'outputs' : 'rows',
    rows = out ? d.outputs : visible(d)
  const [selected, expand] = useState(-1),
    [search, setSearch] = useState(null)
  const ref = useRef()
  const binary = !out && d.mode === 'binary'
  const label = out ? '응답' : '요청'
  const Arrow = out ? ArrowDownLeft : ArrowUpRight
  const diff = !out && changed(d)
  function locate(index, details = false) {
    requestAnimationFrame(() => {
      const el = ref.current?.querySelector('[data-row="' + index + '"]')
      if (el) {
        el.scrollIntoView({ block: 'nearest' })
        el.querySelector(
          details ? '[data-itemkey]' : '.u3-value input,.u3-value button,.u3-value select',
        )?.focus({ preventScroll: true })
      }
    })
  }
  useEffect(() => {
    setSearch(null)
    expand(-1)
    ref.current.scrollTop = 0
  }, [d.mode])
  useEffect(() => {
    if (focus?.out !== out) return
    setSearch(null)
    if (focus.index === undefined) {
      expand(-1)
      ref.current.scrollTop = 0
      return
    }
    expand(focus.details ? focus.index : -1)
    locate(focus.index, focus.details)
  }, [focus])
  const match = rows
    .map((r, i) => [r, i])
    .filter(
      ([r, i]) =>
        i === selected ||
        !search ||
        [r.key, r.label, titleOf(r)].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
    )
  function add() {
    setSearch(null)
    change({ ...d, [key]: [...d[key], fresh()] })
    expand(rows.length)
    locate(rows.length, true)
  }
  return (
    <section className="u3-panel" data-side={key} aria-label={label + ' 항목'}>
      <header className="u3-phead">
        <h2>
          <span>
            <Arrow size={18} />
          </span>
          {label}
          <small>{rows.length}</small>
        </h2>
        {!out && d.method === 'POST' && (
          <button
            className="u3-mode"
            aria-label={'전송 형식 ' + formatLabel(d)}
            title={'전송 형식 · ' + mime(d)}
            data-format
            onClick={() => open({ format: true })}
          >
            {formatLabel(d)}
            <ChevronDown size={14} />
          </button>
        )}
        {out && tested && (
          <span className="u3-ok">
            <CheckCircle2 size={14} />
            200 OK · 예시
          </span>
        )}
        <i />
        {(rows.length > 6 || search !== null) && (
          <button
            className="u3-sicon"
            aria-label={label + ' 항목 검색'}
            title="항목 검색"
            onClick={() => setSearch(search === null ? '' : null)}
          >
            <Search size={16} />
          </button>
        )}
        {(!out || tested) && (
          <button
            className="u3-raw"
            aria-label={label + ' 원문 보기'}
            title={label + ' 원문 보기'}
            onClick={() => open({ inspect: true, response: out })}
          >
            <Code2 size={17} />
            <span>원문 보기</span>
          </button>
        )}
        {!binary && rows.length > 0 && (
          <button className="u3-add" aria-label={label + ' 항목 추가'} onClick={add}>
            <Plus size={16} />
            <span>항목 추가</span>
          </button>
        )}
      </header>
      {diff && (
        <div className="u3-diff">
          <AlertTriangle size={15} />
          명세와 다름<span> · API 지원 여부를 확인하세요.</span>
          <i />
          <button
            onClick={() => {
              expand(-1)
              setSearch(null)
              restore()
            }}
          >
            <RotateCcw size={13} />
            요청 복원
          </button>
        </div>
      )}
      {out && rows.some((r) => r.raw && (r.array || rows.length > 1)) && (
        <div className="u3-diff">
          <AlertTriangle size={15} />
          원본 파일은 단일 항목으로만 받을 수 있습니다.
        </div>
      )}
      {search !== null && (
        <div className="u3-search">
          <Search size={15} />
          <input
            autoFocus
            aria-label={label + ' 항목 찾기'}
            placeholder="이름, 키, 타입으로 찾기"
            value={search}
            onChange={(e) => {
              expand(-1)
              setSearch(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearch(null)
            }}
          />
          <button aria-label="검색 닫기" onClick={() => setSearch(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="u3-grid u3-head">
          <span>{out ? '산출물' : '입력 항목'}</span>
          <span>{out ? '타입 · 수신' : '타입 · 전송'}</span>
          <span>
            {out ? (
              '시험 결과'
            ) : (
              <>
                시험값 <small>저장 제외</small>
              </>
            )}
          </span>
        </div>
      )}
      <div className="u3-items" ref={ref}>
        {match.map(([r, i]) => {
          const toggle = () => {
            expand(selected === i ? -1 : i)
            if (selected !== i)
              requestAnimationFrame(() =>
                ref.current
                  ?.querySelector('[data-row="' + i + '"]')
                  ?.scrollIntoView({ block: 'nearest' }),
              )
          }
          return (
            <Field
              key={i}
              {...{ r, d, out, index: i, expanded: selected === i, toggle, tested, open }}
              update={(patch) => update(r, patch, out)}
              remove={() => {
                expand(-1)
                change({ ...d, [key]: d[key].filter((item) => item !== r) })
              }}
            />
          )
        })}
        {!match.length && (
          <div className="u3-empty">
            {rows.length ? (
              '검색 결과가 없습니다.'
            ) : (
              <>
                <span>
                  {out ? '응답을 업무 절차의 산출물로 사용합니다.' : 'API에 보낼 항목을 추가하세요.'}
                </span>
                <button onClick={add}>
                  <Plus size={15} />
                  {label} 항목 추가
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
