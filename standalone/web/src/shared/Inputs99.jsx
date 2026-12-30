import { useState, useMemo, useRef, useEffect, useId } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  Paperclip,
  FolderOpen,
  UploadCloud,
  RefreshCw,
  X,
  CircleAlert,
  Link2,
} from 'lucide-react'
import { wholePlan } from '../domain/execution/procedureRun.js'
import { ParamValue } from './ParameterInput.jsx'
import { FileField } from './FileField.jsx'
import { validateValue } from '../domain/connections/inputs.js'
import { download, fileLimits } from './files.js'
import { useWork } from './WorkspaceUI.jsx'
import {
  register99,
  kind99,
  fileParam99,
  assets99,
  available99,
  size99,
  template99,
  receiveWorkbook,
} from './fileExchange99.js'

// A field is identified by the definition and its stable slot, never by its
// display name. Keep replacements for a single-API test out of full executions.
export function usePrepared99(proc, p, supported) {
  const owner = JSON.stringify([proc.id, proc.version])
  const [memory, write] = useState(() => ({ owner, values: {} }))
  const fields = useMemo(() => {
    if (!supported || !p?.steps?.length) return []
    try {
      return wholePlan(p).fields
    } catch {
      return []
    }
  }, [p, supported])
  const saved = memory.owner === owner ? memory.values : {}
  const prepared99 = Object.fromEntries(
    fields.map((f) => [
      f.id,
      Object.hasOwn(saved, f.id) ? saved[f.id] : f.options?.length || f.enum?.length ? '' : f.example,
    ]),
  )
  const draft99 = Object.fromEntries(
    fields.filter((f) => Object.hasOwn(saved, f.id)).map((f) => [f.id, saved[f.id]]),
  )
  function prepare99(key, v) {
    if (!fields.some((f) => f.id === key)) return
    write((m) => ({ owner, values: { ...(m.owner === owner ? m.values : {}), [key]: v } }))
  }
  return { fields99: fields, prepared99, draft99, prepare99 }
}
export function Upload99({ field: f, value, onChange, receiver, disabled = false, compact = false }) {
  const input = useRef(null),
    ticket = useRef(0)
  const [busy, setBusy] = useState(false),
    [issue, fail] = useState(''),
    [over, setOver] = useState(false)
  const label = f.label || f.name || '점검표'
  const accepts = f.extensions || ['xlsx', 'csv', 'txt', 'log']
  const accept = f.original110 ? undefined : accepts.map((t) => '.' + t).join(',')
  const current = assets99(value)[0],
    valid = available99(current)
  const example = accepts.includes('xlsx')
  const id = useId()
  useEffect(
    () => () => {
      ticket.current += 1
    },
    [],
  )
  async function load(files) {
    if (disabled) return
    const currentKey = ++ticket.current
    setOver(false)
    fail('')
    setBusy(true)
    // Never send the old file if a replacement could not be opened.
    onChange([])
    try {
      if (files.length !== 1) throw Error('한 번에 한 파일씩 선택해 주세요.')
      const desc = await register99(files[0], accepts, f.original110)
      if (ticket.current === currentKey) onChange([desc])
    } catch (e) {
      if (ticket.current === currentKey) fail(e.message || '파일을 다시 선택하세요.')
    } finally {
      if (ticket.current === currentKey) setBusy(false)
    }
  }
  function reset() {
    ticket.current += 1
    onChange([])
    fail('')
    setBusy(false)
    setOver(false)
  }
  return (
    <div
      className={
        'upload99' +
        (compact ? ' miniUpload99' : '') +
        (valid ? ' loaded99' : '') +
        (over ? ' over99' : '')
      }
      data-file-field99={f.id || f.name}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) {
          setOver(true)
          e.dataTransfer.dropEffect = 'copy'
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        if (!disabled) load([...e.dataTransfer.files])
      }}
    >
      <input
        className="fileSelector99"
        type="file"
        accept={accept}
        aria-label={label + ' 첨부 파일'}
        hidden
        ref={input}
        disabled={disabled || busy}
        onChange={(e) => {
          const files = Array.from(e.target.files || [])
          e.target.value = ''
          if (files.length) load(files)
        }}
      />
      {!valid ? (
        <button
          type="button"
          className="drop99"
          onClick={() => input.current?.click()}
          disabled={disabled || busy}
          title={label + ' 파일 첨부'}
          aria-describedby={id}
        >
          <span className="fileLabel99">{label} </span>
          <UploadCloud size={21} aria-hidden />
          <span>
            <b>
              {busy
                ? '파일을 확인하고 있어요'
                : over
                  ? '여기에 놓으세요'
                  : example
                    ? '엑셀 파일 첨부'
                    : '파일 첨부'}
            </b>
            <small id={id}>1개 · {fileLimits(accepts)}</small>
          </span>
          <FolderOpen size={17} aria-hidden />
        </button>
      ) : (
        <div className="pickedFile99" role="status">
          <FileSpreadsheet aria-hidden size={19} />
          <span>
            <b title={current.name}>{current.name}</b>
            <small>
              {size99(current.size)} · {f.original110 ? '원본' : current.rows + '행'} · 첨부됨
            </small>
          </span>
          <button
            type="button"
            onClick={() => input.current?.click()}
            title="파일 바꾸기"
            aria-label="파일 바꾸기"
            disabled={disabled || busy}
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={reset}
            title="첨부 취소"
            aria-label="첨부 취소"
            disabled={disabled || busy}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {issue && (
        <div className="inputIssue99" role="alert">
          <CircleAlert size={14} />
          {issue}
        </div>
      )}
      {valid && !f.original110 && !current.statusLabel && (
        <small className="fileNote99">첫 시트에 ‘판정’이나 ‘결과’ 열이 없어 건수만 집계해요.</small>
      )}
      {!valid && example && (
        <div className="sampleLinks99">
          <button type="button" disabled={disabled || busy} onClick={() => load([template99()])}>
            <Paperclip size={14} aria-hidden />
            예시 엑셀 첨부
          </button>
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => {
              const t = template99()
              download(t.name, t)
            }}
          >
            <Download size={14} aria-hidden />
            양식 받기
          </button>
        </div>
      )}
      {!compact && (
        <small className="safe99">
          {valid
            ? '시험·수행 시 EES 서버에 전송합니다. 수행 파일은 해당 회차에 저장됩니다.'
            : '첫 시트의 값을 읽습니다. 민감한 정보가 없는지 확인하세요.'}
        </small>
      )}
    </div>
  )
}
export function Field99({
  field: f,
  value,
  onChange,
  disabled,
  receiver = '',
  compact = false,
  samples = true,
  withTitle = true,
}) {
  const [touched, visit] = useState(false)
  const title = f.label || f.name,
    hint = kind99(f)
  const file = fileParam99(f)
  const entry = !file && !f.columns && !['array', 'object', 'files', 'single'].includes(f.type)
  const issue = touched && entry ? validateValue(f, value) : ''
  const equipment = !file && /^(설비|장비)\s*(ID|번호)$/i.test(title)
  const chosen = f.enum?.length ? f.enum : f.options?.map((o) => o.id)
  const cases = f.httpInput101
    ? f.sampleSet101 || []
    : [
        ['EQ-0001', '정상'],
        ['EQ-0007', '이상'],
        ['EQ-EMPTY', '결과 없음'],
        ['EQ-FAIL', '호출 실패'],
      ].filter(([key]) => !chosen?.length || chosen.includes(key))
  return (
    <div
      className="inputUnit99"
      data-field99={f.id || f.name}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) visit(true)
      }}
    >
      {withTitle && (
        <div className="inputTitle99">
          <strong>{title}</strong>
          <span>
            {hint}
            {f.required ? ' · 필수' : ''}
          </span>
        </div>
      )}
      {f.httpInput101 && (
        <div className="inputHint101">
          <span>{f.hint || f.wire_name}</span>
        </div>
      )}
      {receiver && (
        <div className="receiver99">
          <ArrowRight size={13} aria-hidden />
          {receiver}
        </div>
      )}
      {file && f.procedureInput99 && f.purpose === 'analysis' && !f.prepareFile ? (
        <small className="safe99">작업을 시작한 뒤 전송할 파일을 첨부하세요.</small>
      ) : file ? (
        <Upload99 field={f} {...{ value, onChange, disabled, receiver, compact }} />
      ) : f.columns ? (
        <FileField inlineGrid field={f} value={value} change={onChange} tablePreview={() => {}} />
      ) : (
        <div className="typeSlot99">
          <ParamValue
            p={f}
            value={value}
            label={title}
            onChange={(v) => {
              if (!disabled) onChange(v)
            }}
          />
          {!disabled && equipment && value && !chosen?.length && (
            <button
              type="button"
              title="설비 ID 지우기"
              aria-label="설비 ID 지우기"
              onClick={() => onChange('')}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
      {issue && (
        <div className="inputIssue99" role="alert">
          {issue}
        </div>
      )}
      {equipment && samples && !!cases.length && (
        <div className="presets99" role="group" aria-label="설비 조회 예시">
          <small>예시</small>
          {cases.map(([v, title]) => (
            <button
              type="button"
              key={v}
              title={v}
              aria-pressed={v === value}
              disabled={disabled}
              onClick={() => onChange(v)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function CallInput99({ unit, call, compact = false }) {
  if (!unit?.fields99 || !call?.open || call.actual || unit.busy || unit.display || unit.target)
    return null
  const fields = unit.fields99.filter((f) => f.jobKey === call.jobKey && f.call99 === call.api)
  if (!fields.length) return null
  return (
    <div className="callInputs99">
      {fields.map((f) => (
        <Field99
          key={f.id}
          field={f}
          value={unit.prepared99[f.id]}
          compact={compact}
          onChange={(v) => unit.prepare99(f.id, v)}
          samples={
            call.api === 'state' ||
            unit.p.byId
              .get(call.jobKey)
              ?.calls?.some((c) => c.l.id === call.api && c.op?.id === 'api-ees-v1-state')
          }
        />
      ))}
    </div>
  )
}
export function FileResult99({ asset }) {
  const bridge = useWork()?.bridge
  const [busy, setBusy] = useState(false),
    [issue, warn] = useState('')
  if (!isVisible(asset)) return null
  const ready = available99(asset) || !!(bridge && asset.run_id && asset.field_id)
  async function receive() {
    if (busy) return
    setBusy(true)
    warn('')
    try {
      await receiveWorkbook(bridge, asset)
    } catch (e) {
      warn(e.message || '파일을 받을 수 없습니다. 권한과 회차를 확인하세요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      type="button"
      className="download99"
      disabled={!ready || busy}
      title={asset.name + (ready ? ' 다운로드' : ' · 파일 만료')}
      onClick={receive}
    >
      <FileSpreadsheet size={19} aria-hidden />
      <span>
        <b>{asset.name}</b>
        {issue && <small role="alert">{issue}</small>}
        <small>
          {busy
            ? '받는 중…'
            : ready
              ? size99(asset.size) + ' · 엑셀 받기'
              : '파일 만료 · 다시 실행하세요'}
        </small>
      </span>
      {ready && <Download size={17} aria-hidden />}
    </button>
  )
}
const isVisible = (v) => v?.file99 && v?.name
export function Transfer99({ calls = [], single = false }) {
  const items = calls.flatMap((c) =>
    (c.requests || [])
      .filter((q) => q.transfer99)
      .map((q) => ({ ...q.transfer99, call: c.name || c.title, eqId: q.values?.eqId })),
  )
  if (!items.length) return null
  return (
    <section
      className={'fileTrace99' + (items.length > 1 ? ' chain99' : '')}
      aria-label="파일 송수신 내역"
    >
      {!single && (
        <div className="traceTitle99">
          <b>파일 전달</b>
          <small>EES 내장 처리</small>
        </div>
      )}
      {items.map(({ received, sent, call, rows, issueCount, unread, eqId, status }, i) => {
        const forward = sent?.some((v) => items.slice(0, i).some((u) => u.received?.id === v.id))
        return (
          <div key={i} className="exchange99">
            {forward && (
              <div className="forward99">
                <ArrowDown size={13} aria-hidden />
                받은 파일을 그대로 전달
              </div>
            )}
            <div className="routeTitle99">
              <b>{call}</b>
              <small>
                <Check size={13} /> {status} 응답
              </small>
            </div>
            {!forward &&
              sent?.map((asset) => (
                <div className="sentFile99" key={asset.id}>
                  <span>보냄</span>
                  <b>{asset.name}</b>
                </div>
              ))}
            {eqId && items.length === 1 && (
              <div className="sentFile99">
                <span>설비 ID</span>
                <b>{eqId}</b>
              </div>
            )}
            {received && (
              <>
                {items.length === 1 && <small className="backFile99">받은 파일</small>}
                <FileResult99 asset={received} />
              </>
            )}
            {(i === items.length - 1 ||
              rows !== items[i + 1]?.rows ||
              issueCount !== items[i + 1]?.issueCount ||
              !received) && (
              <div className="stats99">
                점검 {rows}건
                {unread === rows
                  ? ' · 판정 열 확인 필요'
                  : ' · 이상 ' + issueCount + '건' + (unread ? ' · 미분류 ' + unread + '건' : '')}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
export function CallBadge99({ call, c, unit }) {
  if (!call?.open || call.actual || unit.busy || unit.display) return null
  const arg = c.op?.inputs.find((f) => f.in === 'file')
  const field = unit.fields99?.find((f) => f.jobKey === call.jobKey && f.call99 === call.api)
  const v = field && unit.prepared99?.[field.id]
  if (arg && c.l.inputs[arg.name]?.result)
    return (
      <small className="graphFile99">
        <Link2 size={13} />
        결과 파일
      </small>
    )
  if (!field) return null
  if (fileParam99(field) || arg) {
    const item = unit.fields99?.find(
      (f) => f.jobKey === call.jobKey && f.call99 === call.api && fileParam99(f),
    )
    const selected = assets99(unit.prepared99[item?.id])[0]
    return (
      <small className={'graphFile99 ' + (selected ? 'good99' : 'need99')}>
        <Paperclip size={13} aria-hidden />
        {selected ? '첨부 완료' : item?.prepareFile ? '파일 첨부' : '시작 후 첨부'}
      </small>
    )
  }
  if (field.name === '설비 ID') return <small className="graphFile99">{v || 'ID 입력'}</small>
  return null
}
