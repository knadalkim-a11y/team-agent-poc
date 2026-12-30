import { useState } from 'react'
import { ChevronDown, Plus, Timer, LockKeyhole, ClipboardList, Trash2 } from 'lucide-react'
import { PersonalAdd109, PersonalHeaders109, personalRows109 } from './Auth109.jsx'
import { headerIssue109, needsSecure109 } from './headers109.js'
import { Select109 } from './Token109.jsx'
import { blocked108 } from './request109.js'
export function QuickInputs109({ draft, info, update }) {
  const params = info?.entries.filter((e) => e.variable) || []
  if (!params.length) return null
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
    </div>
  )
}
export function More109({ draft, route, secureHeader, update, issue, auth }) {
  const [folded, fold] = useState(false)
  const rows = personalRows109(route, draft.personalHints)
  const shared =
    route?.kind === 'service' ? (route.extra_headers || []).filter((h) => !rows.includes(h)) : []
  const count = draft.headers.length + rows.length + shared.length
  const open = !folded || issue?.field === 'headers'
  const patch = (index, changes) =>
    update({ headers: draft.headers.map((h, i) => (i === index ? { ...h, ...changes } : h)) })
  return (
    <section className="headersBlock109" aria-label="헤더">
      <div className="headerTitle109" data-focus="headers" tabIndex={-1}>
        <button type="button" className="foldHeaders109" aria-expanded={open} onClick={() => fold(open)}>
          <ClipboardList size={19} />
          헤더{!!count && <small>{count}</small>}
          <ChevronDown size={15} />
        </button>
        <PersonalAdd109 {...auth} />
        <button
          type="button"
          className="light108"
          onClick={() => {
            fold(false)
            update({ headers: [...draft.headers, { key: '', value: '' }] })
            requestAnimationFrame(() =>
              document.querySelector('.headerItem109:last-of-type input')?.focus(),
            )
          }}
        >
          <Plus size={16} />
          헤더 추가
        </button>
      </div>
      {open && count > 0 && (
        <div className="headersList109">
          <div aria-hidden="true" className="headerLabels109">
            <span>헤더 이름</span>
            <span>입력 방식</span>
            <span>값</span>
          </div>
          {shared.map((n) => (
            <div key={n} className="headerLabels109">
              <code>{n}</code>
              <span>서비스 공용</span>
              <span>••••••••</span>
            </div>
          ))}
          {rows.length > 0 && (
            <div className="connectedHeaders109">
              <PersonalHeaders109 {...auth} />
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
                        patch(i, {
                          key,
                          input: undefined,
                          secure: false,
                          ...(protect ? { value: '' } : {}),
                        })
                      }}
                    />
                  </label>
                  <label className="stack109">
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
                      {secure ? (
                        <option value="secure">보안값</option>
                      ) : (
                        <>
                          <option value="fixed">항상 같은 값</option>
                          <option value="variable">실행 시 입력</option>
                        </>
                      )}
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
                      <input
                        aria-label={'헤더 값 ' + (i + 1)}
                        aria-invalid={!!explain && !!problem.value}
                        aria-describedby={hint}
                        value={h.value}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={h.variable ? '시험에만 사용' : '모든 실행에 사용'}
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
                    <Trash2 size={16} aria-hidden="true" />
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
        </div>
      )}
    </section>
  )
}

export function Timeout109({ draft, update }) {
  return (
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
  )
}
