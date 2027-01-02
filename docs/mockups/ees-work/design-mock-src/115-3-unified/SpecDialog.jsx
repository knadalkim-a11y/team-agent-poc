import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, ArrowRight, Check, ChevronDown, FileUp, X } from 'lucide-react'
import { operationKey, parseSpec, samples as standardSamples } from '../115-2-unified/spec'
import { longSample, longLabels } from './longSample'
import '../115-2-unified/spec.css'

const samples = { ...standardSamples, long: longSample }

const exampleNames = {
  multi: '파일 첨부',
  json: 'JSON · Base64',
  binary: '파일 원본만',
  plain: '일반 문자열',
  long: '요청 6 · 응답 17',
}
const titles = { string: '문자', number: '숫자', integer: '정수', boolean: '참 / 거짓' }

function parse(text) {
  if (!text.trim()) return { groups: [] }
  try {
    const groups = new Map()
    for (const op of parseSpec(text)) {
      if (text.trim() === longSample) {
        // The schema reader separates file outputs from scalar fields.
        op.outputs.sort((a, b) => Number(b.type === 'file') - Number(a.type === 'file'))
        for (const row of [...op.rows, ...op.outputs]) row.label = longLabels[row.key] || row.label
        op.warnings = op.warnings.filter((w) => w !== '시험용 파일과 예시값은 가져오지 않습니다.')
      }
      const key = operationKey(op)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(op)
    }
    return { groups: [...groups.values()] }
  } catch (cause) {
    const error =
      cause instanceof RangeError || cause instanceof TypeError
        ? 'OpenAPI 3.x 명세의 요청 경로와 본문 형식을 확인하세요.'
        : cause.message
    return { groups: [], error }
  }
}

function Select({ label, index, change, children }) {
  return (
    <label className="os115-pick">
      <span>{label}</span>
      <span>
        <select value={index} aria-label={label} onChange={(e) => change(Number(e.target.value))}>
          {children}
        </select>
        <ChevronDown size={15} aria-hidden />
      </span>
    </label>
  )
}

function sendMode(op) {
  if (!op.rows.some((row) => row.type === 'file'))
    return op.mode === 'json' ? 'JSON · 파일 미지정' : '폼 · 파일 미지정'
  if (op.mode === 'json' && op.rows.some((r) => r.fileObject)) return 'JSON · Base64와 파일 정보'
  return exampleNames[op.mode]
}

function Fields({ rows }) {
  return (
    <div className="os115-chips">
      {rows.map((row, i) => (
        <span key={i} title={row.label}>
          <b>{row.key}</b>
          {row.type === 'file' ? row.ext || '파일' : titles[row.type]}
          {row.array && ' 배열'}
          {row.required && ' · 필수'}
        </span>
      ))}
    </div>
  )
}

function Summary({ op }) {
  const responseFiles = op.outputs.filter((r) => r.type === 'file')
  const receive = [...new Set(responseFiles.map((r) => (r.raw ? '원본 파일' : 'Base64 → 파일 복원')))]
  return (
    <>
      <div className="os115-url">
        <b>{op.method}</b>
        <code>{op.url}</code>
      </div>
      <dl>
        <dt>보내기</dt>
        <dd>
          <div>
            <strong>{sendMode(op)}</strong> <code>{op.mime}</code>
          </div>
          {!!op.rows.length && <Fields rows={op.rows} />}
        </dd>
        <dt>받기</dt>
        <dd>
          <strong>
            {receive.join(' · ') || (op.outputs.length ? '일반 데이터' : '응답 항목 미지정')}
          </strong>
          {!!op.outputs.length && <Fields rows={op.outputs} />}
        </dd>
      </dl>
      {!!op.warnings.length && (
        <div className="os115-notes">
          <AlertCircle size={15} aria-hidden />
          <div>
            {op.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

export default function SpecDialog({ initialText, close, apply }) {
  const dialog = useRef(null)
  const editor = useRef(null)
  const file = useRef(null)
  const version = useRef(0)
  const [text, write] = useState(initialText || samples.multi)
  const [group, selectGroup] = useState(0)
  const [body, selectBody] = useState(0)
  const [loadError, warn] = useState('')
  const [pending, wait] = useState(false)
  const { groups, error } = useMemo(() => parse(text), [text])
  const alternatives = groups[group] || []
  const problem = loadError || error
  const op = !problem && !pending && alternatives[body]
  const selected = Object.keys(samples).find((key) => text.trim() === samples[key])

  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    editor.current.focus()
    return () => {
      version.current++
      modal.close()
    }
  }, [])

  function choose(index) {
    selectGroup(index)
    selectBody(0)
  }
  function change(value) {
    version.current++
    wait(false)
    warn('')
    write(value)
    choose(0)
  }
  function preset(key) {
    change(samples[key])
    editor.current.scrollTop = 0
  }
  async function openFile(f) {
    if (!f) return
    const ticket = ++version.current
    wait(false)
    if (f.size > 1835008) return warn('1.75 MB 이하의 JSON 또는 YAML 파일을 선택하세요.')
    if (f.size === 0) return warn('파일이 비어 있습니다. 명세 내용을 확인하세요.')
    wait(true)
    warn('')
    try {
      const value = await f.text()
      if (ticket === version.current) change(value)
    } catch {
      if (ticket === version.current) {
        warn('파일을 읽지 못했습니다. JSON 또는 YAML 원문을 붙여 넣으세요.')
        wait(false)
      }
    }
  }

  return createPortal(
    <dialog
      className="os115"
      ref={dialog}
      aria-labelledby="os115-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <header>
        <h2 id="os115-title">OpenAPI 명세 붙여넣기</h2>
        <button type="button" aria-label="닫기" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <section>
        <div className="os115-line">
          <label htmlFor="oas-input">OpenAPI 3.x · JSON / YAML</label>
          <button type="button" onClick={() => file.current.click()}>
            <FileUp size={16} />
            파일 열기
          </button>
          <input
            type="file"
            hidden
            ref={file}
            aria-label="명세 파일"
            accept=".json,.yml,.yaml"
            onChange={(e) => {
              openFile(e.target.files[0])
              e.target.value = ''
            }}
          />
        </div>
        <textarea
          ref={editor}
          value={text}
          id="oas-input"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby="os115-info"
          placeholder="openapi와 paths가 포함된 명세서 전체를 여기에 붙여 넣으세요."
          onChange={(e) => change(e.target.value)}
        />
        <small id="os115-info">
          실제 토큰과 개인정보는 제외하세요. 명세는 브라우저에서만 읽으며 적용하면 현재 요청을 교체합니다.
        </small>
        <div className="os115-presets" role="group" aria-label="예시 명세">
          <span>예시 명세</span>
          {Object.entries(exampleNames).map(([key, title]) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === selected}
              data-example={key}
              onClick={() => preset(key)}
            >
              {title}
            </button>
          ))}
        </div>
        {pending ? (
          <p role="status">명세 파일을 읽는 중입니다.</p>
        ) : problem ? (
          <p role="alert">{problem}</p>
        ) : (
          op && (
            <div className="os115-found" aria-live="polite">
              <div className="os115-line">
                <b>
                  <Check size={17} />
                  {op.name}
                </b>
                <small>
                  {selected === 'long'
                    ? `요청 ${op.rows.length}개 · 응답 ${op.outputs.length}개`
                    : `요청 ${groups.length}개`}
                </small>
              </div>
              {groups.length > 1 && (
                <Select label="가져올 요청" index={group} change={choose}>
                  {groups.map(([o], idx) => (
                    <option key={idx} value={idx}>
                      {o.method} {o.url} · {o.name}
                    </option>
                  ))}
                </Select>
              )}
              {alternatives.length > 1 && (
                <Select label="가져올 바디 형식" index={body} change={selectBody}>
                  {alternatives.map((o, idx) => (
                    <option key={idx} value={idx}>
                      {sendMode(o)} · {o.mime}
                    </option>
                  ))}
                </Select>
              )}
              <Summary op={op} />
            </div>
          )
        )}
      </section>
      <footer>
        <button
          type="button"
          onClick={() => {
            change('')
            editor.current.focus()
          }}
          disabled={!text && !problem}
        >
          내용 지우기
        </button>
        <button type="button" onClick={close}>
          취소
        </button>
        <button data-apply type="button" disabled={!op} onClick={() => op && apply(op, text)}>
          도구에 적용 <ArrowRight size={16} />
        </button>
      </footer>
    </dialog>,
    document.body,
  )
}
