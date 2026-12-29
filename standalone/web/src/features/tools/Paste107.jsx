import { useEffect, useRef, useState } from 'react'
import {
  Braces,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardPaste,
  Download,
  Eraser,
  FileJson2,
  KeyRound,
  ListChecks,
  ScanText,
  ShieldCheck,
} from 'lucide-react'
import sample from './inspection.openapi.json'
import { places101, types101 } from './http101.js'
import {
  authName,
  checkDocument,
  displayExample,
  documentAddress,
  exampleRows,
  importIssue,
  needsAuth,
  previewDocument,
  registrationSample,
  responseChoices,
} from './openapi.js'

const example = JSON.stringify(sample, null, 2)
const download = 'data:application/json;charset=utf-8,' + encodeURIComponent(example)

export function draft107(raw = '', file = false) {
  try {
    checkDocument(raw)
    return { raw, file, selected: '', request: 0, response: 0, origin: '' }
  } catch (error) {
    return { raw: '', issue: error.message }
  }
}

function ExampleCount({ op, sample }) {
  const info = exampleRows(op, sample)
  return info?.count == null ? null : info.count + '건 · '
}

function Examples({ samples, index, change, label, op }) {
  if (samples.length < 2) return null
  return (
    <select
      className="choose107"
      aria-label={label}
      value={index}
      onChange={(e) => change(Number(e.target.value))}
    >
      {samples.map((sample, i) => (
        <option key={i} value={i}>
          {sample.code && 'HTTP ' + sample.code + ' · '}
          {sample.success && sample.value !== undefined && <ExampleCount op={op} sample={sample} />}
          {sample.title || sample.description || '예시 ' + (i + 1)}
        </option>
      ))}
    </select>
  )
}

function Inputs({ op, index, change }) {
  const [expanded, expand] = useState(false)
  const samples = op.preview.request_examples
  const values = samples[index]?.values || {}
  const n = op.inputs.length
  return (
    <div className="detected107">
      <div className="sectionHeading107">
        <h3>보낼 값</h3>
        <span>{n}개</span>
        <Examples samples={samples} index={index} change={change} label="요청 예시 선택" />
      </div>
      {!n ? (
        <p>직접 입력할 항목이 없습니다.</p>
      ) : (
        <div className="params107">
          {op.inputs.slice(0, expanded ? n : 3).map((p) => (
            <div className="found107" key={p.name}>
              <span>
                <b>{p.label}</b>
                <code>
                  {p.wire_name} · {places101[p.in]}
                </code>
              </span>
              <span className={p.required ? 'must107' : ''}>
                {p.required ? '필수' : p.required_with_body ? '본문 사용 시 필수' : '선택'}
              </span>
              <span className="detectedValue107">
                <b>{displayExample(Object.hasOwn(values, p.name) ? values[p.name] : undefined)}</b>
                <small>
                  {p.hint || p.enum?.join(' · ') || types101[p.format === 'date' ? 'date' : p.type]}
                </small>
              </span>
            </div>
          ))}
          {n > 3 && (
            <button
              type="button"
              className="text106"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? '접기' : '나머지 ' + (n - 3) + '개 보기'}
              <ChevronDown size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function ExampleTable107({ op, index = 0, change }) {
  const samples = responseChoices(op)
  const selected = samples[index]
  const table = exampleRows(op, selected)
  return (
    <div className="tableWrap107">
      <div className="sectionHeading107">
        <h3>{table ? '응답 예시' : '받을 항목'}</h3>
        {table?.count != null && selected.success && <span>{table.count}건</span>}
        {samples.length === 1 && <small>HTTP {selected.code}</small>}
        {change && (
          <Examples samples={samples} op={op} index={index} change={change} label="응답 예시 선택" />
        )}
      </div>
      {selected && !selected.success && (
        <p className="attention107">
          {selected.description || '별도 응답'} · 성공 결과에 포함하지 않아요.
        </p>
      )}
      {!table ? (
        <p>
          {selected?.success && op.fields.length
            ? op.fields.map((f) => f.label).join(' · ')
            : '응답 예시가 없습니다.'}
        </p>
      ) : table.lists ? (
        <p>
          {table.lists.map((list) => list.path + ' ' + list.count + '건').join(' · ')}
          <br />
          시험 조회한 뒤 업무에 사용할 목록을 고르세요.
        </p>
      ) : !table.count ? (
        <p>
          {selected.success ? '조회에 성공했지만 결과가 0건인 예시입니다.' : '오류 응답에 값이 없습니다.'}
        </p>
      ) : (
        <div className="table107">
          <table aria-label="응답 예시 미리보기">
            <thead>
              <tr>
                {table.fields.slice(0, 4).map((f) => (
                  <th key={f.path} scope="col">
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{displayExample(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {(table.count > 2 || table.fields.length > 4) && (
            <small>
              전체 {table.count}건 · {table.fields.length}개 항목 중 일부를 표시했어요.
            </small>
          )}
        </div>
      )}
    </div>
  )
}

function Empty({ show }) {
  return (
    <div className="await107">
      <h3>어떤 내용을 복사하면 되나요?</h3>
      <dl>
        <div>
          <dt>요청 주소</dt>
          <dd>요청 방식과 서버 주소, 경로가 있는 OpenAPI 문서 한 건을 복사하세요.</dd>
        </div>
        <div>
          <dt>인증</dt>
          <dd>인증 방식만 포함하세요. 실제 토큰은 서비스 연결에서 관리합니다.</dd>
        </div>
        <div>
          <dt>보낼 값</dt>
          <dd>항목별 설명과 필수 여부, 요청 예시가 있으면 시험값을 미리 볼 수 있어요.</dd>
        </div>
        <div>
          <dt>받을 값</dt>
          <dd>응답 예시가 여러 개면 정상·빈 목록·오류를 골라 볼 수 있어요.</dd>
        </div>
      </dl>
      <button type="button" className="small106" onClick={show}>
        가상 예시로 연습
      </button>
    </div>
  )
}

export default function Paste107({ draft, write, apply, submit, scroller }) {
  const { raw, file, selected, request, response, origin } = draft
  const source = useRef(null)
  const [state, set] = useState({})
  const [error, warn] = useState('')
  const demo = draft.demo
  const current = state.raw === raw
  const doc = current ? state.doc : null
  const options = doc?.operations || []
  const op = options.length === 1 ? options[0] : options.find((o) => o.key === selected)
  const issue = draft.issue || (current && state.error) || importIssue(op)
  const ok = op && !issue
  const patch = (values) => {
    warn('')
    write({ ...draft, ...values })
  }
  function replace(next) {
    warn('')
    if (!next.raw) set({})
    write(next)
  }
  function reset(value) {
    replace({ ...draft107(value), demo: value === example })
    scroller.current?.scrollTo({ top: 0 })
    source.current?.focus({ preventScroll: true })
    source.current?.select()
    if (source.current) source.current.scrollTop = 0
  }
  useEffect(() => {
    if (!raw.trim()) return
    let cancelled = false
    const timer = setTimeout(
      async () => {
        try {
          const result = await previewDocument(raw, submit)
          if (!cancelled) set({ raw, doc: result })
        } catch (e) {
          if (!cancelled) set({ raw, error: e.message })
        }
      },
      file ? 0 : 350,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [raw, file, submit])
  function useDocument() {
    try {
      const sample = registrationSample(op, response)
      apply({
        ...op,
        example: sample.value,
        sampleIndex: sample.index,
        url: documentAddress(op, origin.trim()),
        values: op.preview.request_examples[request]?.values || {},
        openapi: doc.openapi,
      })
    } catch (e) {
      warn(e.message)
    }
  }
  return (
    <div className="desk101 paste107">
      <div className="split107">
        <section className="fpanel101 capture107" aria-label="명세 입력">
          <div className="heading107">
            <ClipboardPaste size={20} />
            <h2>명세 붙여넣기</h2>
          </div>
          <p className="lead107">OpenAPI 명세 전체를 붙여넣거나 파일을 여세요.</p>
          <div className="source107">
            <div className="editorBar107">
              <span>
                <Braces size={15} />
                {demo ? '가상 예시' : doc ? 'OpenAPI ' + doc.openapi : 'JSON 또는 YAML'}
              </span>
              {raw || issue ? (
                <button type="button" className="text106" onClick={() => reset('')}>
                  <Eraser size={14} />
                  비우기
                </button>
              ) : (
                <button type="button" className="text106" onClick={() => reset(example)}>
                  가상 예시 보기
                </button>
              )}
            </div>
            <textarea
              ref={source}
              aria-label="API 명세 전체"
              aria-describedby="safe107"
              value={raw}
              onChange={(e) => replace(draft107(e.target.value))}
              autoFocus
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              onFocus={(e) => {
                if (demo) e.target.select()
              }}
              onPaste={(e) => {
                if (
                  !demo &&
                  raw &&
                  (e.currentTarget.selectionStart !== 0 || e.currentTarget.selectionEnd !== raw.length)
                )
                  return
                e.preventDefault()
                const text = e.clipboardData.getData('text/plain')
                if (!text) return
                replace(draft107(text))
                requestAnimationFrame(() => {
                  if (!source.current) return
                  source.current.setSelectionRange(0, 0)
                  source.current.scrollTop = 0
                })
              }}
              placeholder={
                '여기에 OpenAPI 명세 전체를 붙여넣으세요.\n\n{\n  "openapi": "3.0.3",\n  "info": { … },\n  "servers": [ … ],\n  "paths": { … }\n}'
              }
            />
            {demo && (
              <div className="replace107">
                <button type="button" className="text106" onClick={() => reset('')}>
                  내 명세로 시작
                </button>
                <small>이 칸에 붙여넣으면 예시가 교체돼요.</small>
              </div>
            )}
          </div>
          <div id="safe107" className="secure107">
            <ShieldCheck size={16} />
            토큰과 개인정보는 빼 주세요. EES 서버에서 명세만 읽어요.
          </div>
        </section>
        <section className="fpanel101 details107" aria-label="명세에서 읽은 내용">
          <div className="heading107">
            <ScanText size={20} />
            <h2>읽어온 내용</h2>
            <span className="grow106" />
            <span
              className="situation107"
              data-status={ok ? 'ok' : issue ? 'warn' : 'empty'}
              role="status"
            >
              {ok ? (
                <>
                  <Check size={15} />
                  OpenAPI {doc.openapi}
                </>
              ) : issue ? (
                '확인 필요'
              ) : !raw.trim() ? (
                '입력 대기'
              ) : !current ? (
                '읽는 중'
              ) : (
                '요청 선택'
              )}
            </span>
          </div>
          {options.length > 1 && (
            <label className="pickOp107">
              등록할 요청
              <select
                aria-label="등록할 요청"
                value={selected}
                onChange={(e) => patch({ selected: e.target.value, response: 0, request: 0, origin: '' })}
              >
                <option value="">API를 선택하세요</option>
                {options.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.key} · {o.error ? '확인 필요' : o.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {ok ? (
            <>
              <div className="summary107">
                <div className="name107">
                  <span className={'verb107 ' + op.method}>{op.method}</span>
                  <h3>{op.name}</h3>
                </div>
                <code>{op.url}</code>
                {op.url.startsWith('/') && (
                  <label className="pickOp107">
                    서버 주소
                    <input
                      aria-label="명세의 서버 주소"
                      autoComplete="off"
                      value={origin}
                      placeholder="https://서버:포트"
                      onChange={(e) => patch({ origin: e.target.value })}
                    />
                  </label>
                )}
                <div className="auth107">
                  <KeyRound size={14} />
                  인증<span>{authName(op.auth_requirements)}</span>
                </div>
                {needsAuth(op.auth_requirements) &&
                  /^http:\/\//i.test(op.url.startsWith('/') ? origin : op.url) && (
                    <p className="attention107">
                      HTTP에서는 토큰이 평문으로 전송돼요. HTTPS를 권장해요. HTTP를 쓰려면 운영자가 이
                      요청의 사용자와 경로를 허용해야 해요.
                    </p>
                  )}
              </div>
              <Inputs key={op.key} op={op} index={request} change={(request) => patch({ request })} />
              <ExampleTable107 op={op} index={response} change={(response) => patch({ response })} />
              {error && (
                <p role="alert" className="attention107">
                  {error}
                </p>
              )}
              <div className="apply107">
                <p>
                  {demo
                    ? '가상 주소로 연습합니다. 외부 전송은 없어요.'
                    : '시험값과 연결 서비스를 확인한 뒤 시험하세요.'}
                </p>
                <button type="button" className="solid101 accept107" onClick={useDocument}>
                  <ListChecks size={17} />
                  {file ? '입력과 결과 설정' : '도구 설정에 적용'}
                </button>
              </div>
            </>
          ) : issue ? (
            <div className="issue107" role="alert">
              <CircleAlert size={20} />
              <div>
                <h3>명세 확인</h3>
                <p>{issue}</p>
              </div>
            </div>
          ) : !raw.trim() ? (
            <Empty show={() => reset(example)} />
          ) : null}
        </section>
      </div>
      <div className="support107">
        <span>OpenAPI 3.0 · 3.1 · 3.2 공통 형식</span>
        <span className="grow106" />
        {!raw && (
          <button type="button" className="text106" onClick={() => reset(example)}>
            <FileJson2 size={15} />
            OpenAPI 예시 보기
          </button>
        )}
        <a className="text106" href={download} download="inspection.openapi.json">
          <Download size={15} />
          명세 예시 받기
        </a>
      </div>
    </div>
  )
}
