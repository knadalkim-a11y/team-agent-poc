import { useState, useEffect } from 'react'
import { Braces, Check, ChevronDown, List, Plus, X, Timer, LockKeyhole } from 'lucide-react'
import { authNames109, headerIssue109, needsSecure109 } from './headers109.js'
import { Select109 } from './Token109.jsx'
import { parsePayload109, pretty109, leaves109, write109, isRecord109 } from './payload109.js'
import { blocked108, blockText106 } from './request109.js'
function readBody(text) {
  try {
    return { data: parsePayload109(text) }
  } catch (e) {
    return { error: e.message }
  }
}
function originalType(item, draft) {
  return item.value === '' && draft.inputTypes?.[item.path]
    ? { ...item, type: draft.inputTypes[item.path] }
    : item
}
function editorValue(type, text) {
  if (type === 'string') return text
  if (type === 'boolean') return text === 'true'
  if (type === 'array') {
    const v = parsePayload109(text)
    if (!Array.isArray(v)) throw Error('목록은 ["A", "B"]처럼 대괄호로 감싸 주세요.')
    return v
  }
  if (
    !text.trim() ||
    !Number.isFinite(Number(text)) ||
    (type === 'integer' && !Number.isSafeInteger(Number(text)))
  )
    throw Error('숫자 형식을 확인해 주세요.')
  return Number(text)
}
function FieldValue({ item, label, onSet, report, disabled }) {
  const { type, value, path } = item
  const source = type === 'array' ? JSON.stringify(value) : String(value)
  const [draft, change] = useState(source)
  const [problem, mark] = useState('')
  useEffect(() => {
    change(source)
    mark('')
  }, [source])
  function edit(v) {
    if (blocked108(v)) {
      mark(blockText106)
      report(blockText106, 'fieldBody-' + path)
      return
    }
    change(v)
    try {
      const next = editorValue(type, v)
      mark('')
      onSet(next)
    } catch (e) {
      mark(e.message)
      report(e.message, 'fieldBody-' + path)
    }
  }
  if (type === 'boolean')
    return (
      <Select109 label={label} value={source} onChange={edit}>
        {source === '' && (
          <option disabled value="">
            선택하세요
          </option>
        )}
        <option value="true">true</option>
        <option value="false">false</option>
      </Select109>
    )
  const props = {
    'aria-label': label,
    'data-focus': 'fieldBody-' + path,
    spellCheck: false,
    disabled,
    autoComplete: 'off',
    value: draft,
    'aria-invalid': !!problem,
    onChange: (e) => edit(e.target.value),
  }
  return (
    <div className="bodyValue109">
      {type === 'array' ? (
        <textarea {...props} className="codeField109" rows={2} />
      ) : (
        <input {...props} inputMode={type === 'number' || type === 'integer' ? 'decimal' : 'text'} />
      )}
      {!!problem && <small className="bad109">{problem}</small>}
    </div>
  )
}
export function QuickInputs109({ draft, info, update, report }) {
  const { data } = readBody(draft.body)
  const items = leaves109(data).filter((x) => draft.bodyKeys.includes(x.path) && x.variable)
  const params = info?.entries.filter((e) => e.variable) || []
  if (!items.length && !params.length) return null
  return (
    <div className="fast109" aria-label="이번 요청에 넣을 값">
      {params.map((f) => (
        <label key={'path' + f.key}>
          <span>
            {f.label}
            <small>{f.type === 'path' ? '주소' : '조회 조건'}</small>
          </span>
          <input
            aria-label={f.label + ' 값'}
            data-focus={'field-' + f.key}
            value={f.value}
            onChange={(e) => update({ fills: { ...draft.fills, [f.key]: e.target.value } })}
          />
        </label>
      ))}
      {items.map((item) => {
        const label = draft.fieldLabels[item.path] || item.path
        return (
          <div className="valueLine109" key={item.path}>
            <span>
              {label}
              {label !== item.path && <small>{item.path}</small>}
            </span>
            <FieldValue
              {...{ item: originalType(item, draft), report }}
              label={label + ' 값'}
              onSet={(value) => update({ body: pretty109(write109(data, item.path, value)) })}
            />
          </div>
        )
      })}
    </div>
  )
}
const kinds = { string: '문자', number: '숫자', boolean: '참/거짓', array: '목록' }
function NewItem109({ add, cancel }) {
  const [path, key] = useState(''),
    [val, set] = useState(''),
    [kind, choose] = useState('string')
  const [error, problem] = useState('')
  function confirm() {
    try {
      if (!path.trim()) throw Error('문서에 표시된 항목 이름을 입력하세요.')
      if (blocked108(path) || blocked108(val)) throw Error(blockText106)
      add(path.trim(), editorValue(kind, val))
    } catch (e) {
      problem(e.message)
    }
  }
  return (
    <div className="addingBody109">
      <div className="newLine109">
        <input
          aria-label="본문 항목 이름"
          placeholder="이름 또는 params.id"
          value={path}
          onChange={(e) => key(e.target.value)}
        />
        <Select109
          label="본문 자료형"
          value={kind}
          onChange={(v) => {
            choose(v)
            set(v === 'boolean' ? 'true' : v === 'array' ? '[]' : '')
          }}
        >
          {Object.entries(kinds).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </Select109>
        {kind === 'boolean' ? (
          <Select109 label="새 항목 값" value={val} onChange={set}>
            <option>true</option>
            <option>false</option>
          </Select109>
        ) : (
          <input
            aria-label="새 항목 값"
            placeholder="전송할 값"
            value={val}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                confirm()
              }
            }}
          />
        )}
        <button className="neutral108" type="button" onClick={confirm}>
          추가
        </button>
        <button className="light108 mini109" type="button" aria-label="본문 추가 취소" onClick={cancel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p role="alert" className="problem108">
          {error}
        </p>
      )}
    </div>
  )
}
export function Body109({ draft, info, issue, update, report }) {
  const { data, error } = readBody(draft.body)
  const leaves = leaves109(data)
  const tableMode =
    (data === undefined || isRecord109(data)) && leaves.every((x) => x.editable && x.type !== 'null')
  const [code, edit] = useState(!tableMode || !draft.body || !!error)
  const [adding, append] = useState(false)
  const keepInvalid = (e) => {
    const invalid = e.currentTarget
      .closest('.body109')
      .querySelector('.bodyValue109 [aria-invalid="true"]')
    invalid?.focus()
    return !!invalid
  }
  const raw = code || !tableMode || !!error
  const setBody = (text, patch = {}) => {
    const next = readBody(text)
    const keys = leaves109(next.data)
      .filter((l) => l.variable)
      .map((l) => l.path)
    update({
      body: text,
      ...(!next.error ? { bodyKeys: draft.bodyKeys.filter((k) => keys.includes(k)) } : {}),
      ...patch,
    })
  }
  function setValue(path, v, remove = false) {
    const next = write109(data, path, v, remove)
    setBody(Object.keys(next).length ? pretty109(next) : '')
  }
  function add(path, val) {
    if (
      leaves.some(
        (k) => k.path === path || k.path.startsWith(path + '.') || path.startsWith(k.path + '.'),
      )
    )
      throw Error('같은 이름이나 겹치는 항목이 있어요.')
    setValue(path, val)
    append(false)
    edit(false)
  }
  function toggle(path, on) {
    update({ bodyKeys: on ? [...draft.bodyKeys, path] : draft.bodyKeys.filter((k) => k !== path) })
  }
  return (
    <div className="body108 body109">
      <div className="line109">
        <strong>
          요청 본문 <small>{draft.body.trim() ? 'JSON · ' + leaves.length + '개 항목' : '선택'}</small>
        </strong>
        <div className="lineTools109">
          {!adding && tableMode && !error && (
            <button
              className="light108"
              type="button"
              onClick={(e) => {
                if (keepInvalid(e)) return
                append(true)
                edit(false)
              }}
            >
              <Plus size={16} aria-hidden="true" />
              항목 추가
            </button>
          )}
          {tableMode && !error && (
            <button
              className="light108"
              type="button"
              onClick={(e) => {
                if (keepInvalid(e)) return
                edit(!raw)
                append(false)
              }}
            >
              {raw ? <List size={16} aria-hidden="true" /> : <Braces size={16} aria-hidden="true" />}
              {raw ? '항목으로 보기' : 'JSON 편집'}
            </button>
          )}
        </div>
      </div>
      {raw ? (
        <>
          <textarea
            className="codeField109"
            rows={draft.body ? Math.min(Math.max(5, draft.body.split('\n').length), 13) : 3}
            aria-label="요청 본문 JSON"
            data-focus="body"
            aria-invalid={!!error || issue?.field === 'body'}
            spellCheck="false"
            value={draft.body}
            placeholder={'본문 없이 호출해도 됩니다. 예) {"params":{"id":"A01"}}'}
            onChange={(e) => {
              if (blocked108(e.target.value)) return report(blockText106, 'body')
              setBody(e.target.value, { inputTypes: {} })
            }}
          />
          {error ? (
            <p className="bad109">{error}</p>
          ) : (
            draft.body && (
              <div className="format109">
                <button type="button" className="light108" onClick={() => setBody(pretty109(data))}>
                  JSON 정리
                </button>
                {!tableMode && <small>이 구조는 JSON 그대로 전송합니다.</small>}
              </div>
            )
          )}
        </>
      ) : (
        <div className="fieldList109" tabIndex={-1} data-focus="body">
          {leaves.map((item) => {
            const { path } = item,
              dynamic = draft.bodyKeys.includes(path)
            return (
              <div className="field109" key={path}>
                <div className="fieldName109">
                  <code>{path}</code>
                  {dynamic ? (
                    <input
                      aria-label={path + ' 표시 이름'}
                      placeholder="업무에 보일 이름"
                      value={draft.fieldLabels[path] ?? ''}
                      onChange={(e) =>
                        update({ fieldLabels: { ...draft.fieldLabels, [path]: e.target.value } })
                      }
                    />
                  ) : (
                    <small>{info?.tpl?.hints?.[path] || kinds[item.type] || '정수'}</small>
                  )}
                </div>
                <FieldValue
                  item={originalType(item, draft)}
                  label={path + ' 본문 값'}
                  report={report}
                  onSet={(v) => setValue(path, v)}
                />
                {item.variable ? (
                  <Select109
                    label={path + ' 사용 방식'}
                    value={dynamic ? 'variable' : 'fixed'}
                    onChange={(v) => toggle(path, v === 'variable')}
                  >
                    <option value="fixed">항상 이 값 사용</option>
                    <option value="variable">작업에서 지정</option>
                  </Select109>
                ) : (
                  <small>항상 이 목록 사용</small>
                )}
                <button
                  type="button"
                  className="light108 mini109"
                  aria-label={path + ' 항목 삭제'}
                  onClick={() => setValue(path, null, true)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            )
          })}
          {!leaves.length && !adding && <p>본문이 필요할 때만 항목을 추가하세요.</p>}
        </div>
      )}
      {adding && <NewItem109 add={add} cancel={() => append(false)} />}
      {!raw && leaves.length > 0 && (
        <p className="hint109">
          ‘작업에서 지정’을 선택하면 실행할 때 직접 입력하거나 앞선 API 결과를 연결할 수 있어요.
        </p>
      )}
    </div>
  )
}
export function More109({ draft, route, secureHeader, update, report, issue }) {
  const names = authNames109(route)
  const [extra, setExtra] = useState(!!draft.headers.length || !!route?.extra_headers?.length)
  const open = extra || ['headers', 'timeout'].includes(issue?.field)
  const patch = (index, changes) =>
    update({ headers: draft.headers.map((h, i) => (i === index ? { ...h, ...changes } : h)) })
  return (
    <div className="advanced109">
      <button
        type="button"
        className="light108 extra109"
        aria-expanded={open}
        onClick={() => {
          setExtra(!open)
          if (open) report('')
        }}
      >
        <ChevronDown size={16} aria-hidden="true" />
        헤더 · 대기 시간
      </button>
      {open && (
        <div className="advancedGroup109">
          <div className="line109" tabIndex={-1} data-focus="headers">
            <strong>요청 헤더</strong>
            <button
              type="button"
              className="light108"
              onClick={() => update({ headers: [...draft.headers, { key: '', value: '' }] })}
            >
              <Plus size={16} aria-hidden="true" />
              헤더 추가
            </button>
          </div>
          {names.length > 0 && (
            <div className="connectedHeaders109">
              <LockKeyhole size={16} aria-hidden="true" />
              <span>연결에서 전송</span>
              {names.map((name) => (
                <code key={name}>{name}</code>
              ))}
            </div>
          )}
          {draft.headers.map((h, i) => {
            const problem = headerIssue109(draft.headers, i, route)
            const secure = needsSecure109(h, route)
            const explain = problem && (!problem.value || issue?.field === 'headers' || h.value)
            const hint = explain ? 'headerHint109-' + i : undefined
            return (
              <div key={i} className="headerItem109">
                <div className="headerRow109">
                  <label className="stack109">
                    헤더 이름
                    <input
                      aria-label={'헤더 이름 ' + (i + 1)}
                      aria-invalid={!!explain && !problem.value && !secure}
                      aria-describedby={hint}
                      value={h.key}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="X-Request-Id"
                      onChange={(e) => {
                        const key = e.target.value
                        const row = { ...h, key }
                        const protect = needsSecure109(row, route)
                        patch(i, { key, input: undefined, ...(protect ? { value: '' } : {}) })
                      }}
                    />
                  </label>
                  <label className="stack109">
                    값의 출처
                    <Select109
                      label={'헤더 사용 방식 ' + (i + 1)}
                      value={secure ? 'secure' : h.variable ? 'variable' : 'fixed'}
                      onChange={(source) =>
                        patch(i, {
                          variable: source === 'variable',
                          secure: source === 'secure',
                          value: '',
                        })
                      }
                    >
                      <option value="fixed" disabled={secure && !h.secure}>
                        고정값
                      </option>
                      <option value="variable" disabled={secure && !h.secure}>
                        작업에서 지정
                      </option>
                      <option value="secure">보안값</option>
                    </Select109>
                  </label>
                  {secure ? (
                    <button
                      type="button"
                      className="light108 registerHeader109"
                      disabled={!problem?.auth}
                      onClick={() => secureHeader(h.key.trim())}
                    >
                      <LockKeyhole size={16} aria-hidden="true" />
                      보안 등록
                    </button>
                  ) : (
                    <label className="stack109">
                      {h.variable ? '시험값' : '헤더 값'}
                      <input
                        aria-label={'헤더 값 ' + (i + 1)}
                        aria-invalid={!!explain && !!problem.value}
                        aria-describedby={hint}
                        value={h.value}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={h.variable ? '시험에만 사용' : '도구에 저장'}
                        onChange={(e) => {
                          const value = e.target.value
                          patch(i, blocked108(value) ? { value: '', secure: true } : { value })
                        }}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    aria-label={'헤더 삭제 ' + (i + 1)}
                    className="light108 mini109"
                    onClick={() => update({ headers: draft.headers.filter((h, k) => k !== i) })}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                {explain && (
                  <p id={hint} className={'hint109' + (problem.auth ? '' : ' bad109')}>
                    {problem.message}
                  </p>
                )}
              </div>
            )
          })}
          <p className="hint109">
            비밀 키와 토큰은 보안값으로 등록하세요. Content-Type은 본문 형식에 맞춰 설정됩니다.
          </p>
          <label className="timeout109">
            <Timer size={16} aria-hidden="true" />
            응답 대기 시간
            <input
              data-focus="timeout"
              type="number"
              aria-label="응답 대기 시간 초"
              min="1"
              max="90"
              value={draft.timeout}
              onChange={(e) => update({ timeout: e.target.value })}
            />
            초
          </label>
        </div>
      )}
    </div>
  )
}
