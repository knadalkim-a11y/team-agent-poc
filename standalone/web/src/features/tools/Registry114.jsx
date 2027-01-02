import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  X,
  Braces,
  Workflow,
  Type,
  File,
  Hash,
  Info,
} from 'lucide-react'
import { fileFormats } from '../../domain/connections/fileInputs.js'
import {
  requestRows114,
  responseRows114,
  changeRequest114,
  changeResponse114,
  source114,
  sourceOptions114,
  types114,
  workflowRows114,
} from './registry114.js'
import './registry114.css'

const formatName = (row) => types114[row.type] || fileFormats[row.type] || row.type
function example(row) {
  let value = { integer: 1, number: 1.5, boolean: true }[row.type] ?? '예시'
  if (row.base64) value = row.file ? '[Base64]' : '7JiI7Iuc'
  if (row.file && !row.base64) value = '[파일 원본]'
  if (row.fileObject) value = { name: row.label, contentType: row.type, contentBase64: value }
  return row.array ? [value] : value
}
function Preview({ title, method, request, response }) {
  const [json, setJson] = useState(false)
  return (
    <aside className="workPreview114" aria-label="작업 미리보기">
      <header>
        <Workflow size={17} />
        작업 미리보기
        <button type="button" aria-pressed={json} onClick={() => setJson(!json)}>
          <Braces size={14} />
          {json ? '카드 보기' : 'JSON 보기'}
        </button>
      </header>
      <div className="workCard114">
        <div>
          <b>{method}</b> {title || 'API 이름'}
        </div>
        {[request, response].map((rows, i) => (
          <section key={i}>
            <strong>
              {i ? '산출물' : 'API 요청 항목'} <span>{rows.length}</span>
            </strong>
            {json ? (
              <pre>
                {JSON.stringify(Object.fromEntries(rows.map((r) => [r.key, example(r)])), null, 2)}
              </pre>
            ) : rows.length ? (
              rows.map((r, n) => {
                const Icon = r.file ? File : r.type === 'string' ? Type : Hash
                return (
                  <div className="workRow114" data-file={!!r.file} key={n}>
                    <Icon size={17} />
                    <div>
                      <b>
                        {r.label || r.key}
                        {!i && r.required && <em> *</em>}
                      </b>
                      <small>
                        {formatName(r)} ·{' '}
                        {r.base64
                          ? i
                            ? r.file
                              ? 'Base64 → 파일'
                              : 'Base64 → 문자'
                            : 'Base64 인코딩'
                          : r.file
                            ? '파일 원본'
                            : '일반 값'}
                      </small>
                      {!i &&
                        r.field?.workflowDefault !== undefined &&
                        source114(r) === 'user' &&
                        !r.base64 && <small>작업 기본값 · {String(r.field.workflowDefault)}</small>}
                    </div>
                    <span data-array={!!r.array}>{r.array ? '배열' : '단일'}</span>
                  </div>
                )
              })
            ) : (
              <p>{i ? '등록된 산출물이 없습니다.' : '작업에서 연결할 입력이 없습니다.'}</p>
            )}
          </section>
        ))}
      </div>
      {json && <p>항목별 예시 값입니다. 실제 전송 내용은 아래 요청 미리보기에서 확인하세요.</p>}
    </aside>
  )
}

function TextCell({ label, value, change, disabled, mono }) {
  const [pending, setPending] = useState()
  return (
    <input
      type="text"
      aria-label={label}
      title={disabled ? value : undefined}
      disabled={disabled}
      className={mono ? 'mono114' : undefined}
      spellCheck={false}
      maxLength={mono ? 120 : 180}
      value={pending ?? value ?? ''}
      onChange={(e) => setPending(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          setPending(undefined)
        }
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      onBlur={() => {
        if (pending != null && pending !== value) change(pending.trim())
        setPending(undefined)
      }}
    />
  )
}

const sourceNames = {
  user: '사용자 입력',
  prior: '이전 작업 결과',
  fixed: '고정값',
  omit: '보내지 않음',
  file: '파일',
  review: '출처 다시 선택',
}

function SourceCell({ row, change }) {
  const options = sourceOptions114(row)
  const source = source114(row)
  if (!options.length) return <span className="source114">{sourceNames[source]}</span>
  return (
    <select
      className="source114"
      aria-label={row.key + ' 연결 방식'}
      value={source}
      onChange={(e) => change({ source: e.target.value })}
    >
      {!options.includes(source) && (
        <option value={source} disabled>
          {sourceNames[source]}
        </option>
      )}
      {options.map((key) => (
        <option key={key} value={key}>
          {sourceNames[key]}
        </option>
      ))}
    </select>
  )
}

function Row({ r, response, change, files, showSource }) {
  const side = response ? '응답' : '요청'
  const id = side + ' ' + r.key
  const path = r.entry?.type === 'path'
  const encoded = !r.locked && !path && !r.file && r.type === 'string'
  const types = { ...types114, ...((files && !r.entry) || r.file ? fileFormats : {}) }
  return (
    <div className="contractLine114">
      <div className="contractRow114">
        <TextCell
          label={id + ' 항목 키'}
          value={r.key}
          mono
          disabled={r.fixedKey || r.locked}
          change={(key) => change({ key })}
        />
        {showSource && <SourceCell row={r} change={change} />}
        <TextCell
          label={id + (response ? ' 산출물 이름' : ' 표시 이름')}
          value={r.label}
          disabled={
            r.groupedFile || (r.field && !r.file ? !['user', 'prior'].includes(source114(r)) : r.locked)
          }
          change={(label) => change({ label })}
        />
        <select
          aria-label={id + ' 데이터 타입'}
          disabled={r.locked}
          value={r.type}
          onChange={(e) => {
            const type = e.target.value
            const file = !!fileFormats[type]
            change({ type, file, fileObject: file && (r.file ? r.fileObject : true), base64: file })
          }}
        >
          {!Object.hasOwn(types, r.type) && <option value={r.type}>{r.type}</option>}
          {Object.entries(types).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
        <input
          aria-label={id + ' 필수'}
          type="checkbox"
          checked={!!r.required}
          disabled={r.locked || path}
          onChange={(e) => change({ required: e.target.checked })}
        />
        <input
          aria-label={id + ' 배열'}
          type="checkbox"
          checked={!!r.array}
          disabled={r.locked || path}
          onChange={(e) => change({ array: e.target.checked })}
        />
        <button
          type="button"
          className="switch114"
          role="switch"
          aria-label={id + ' Base64'}
          aria-checked={!!r.base64}
          title={
            r.file
              ? 'JSON 파일은 Base64로 송수신합니다. 원본 파일은 아래 파일 송수신에서 설정하세요.'
              : 'UTF-8 문자 인코딩'
          }
          disabled={!encoded}
          onClick={() => change({ base64: !r.base64 })}
        />
        <button
          type="button"
          aria-label={id + ' 항목 삭제'}
          disabled={r.locked || r.fixedKey}
          onClick={() => change({ remove: true })}
        >
          <X size={15} />
        </button>
      </div>
      {r.file && !r.locked && (
        <div className="fileShape114">
          <label>
            JSON 형식
            <select
              aria-label={id + ' JSON 형식'}
              value={r.fileObject ? 'object' : 'bytes'}
              onChange={(e) => change({ fileObject: e.target.value === 'object', nameKey: '' })}
            >
              <option value="object">파일 객체</option>
              <option value="bytes">Base64 문자열</option>
            </select>
          </label>
          {r.fileObject ? (
            <code>name · contentType · contentBase64</code>
          ) : (
            response &&
            !r.array &&
            r.key !== '$' && (
              <label>
                파일명 키
                <TextCell
                  label={id + ' 파일명 키'}
                  value={r.nameKey}
                  mono
                  change={(nameKey) => change({ nameKey })}
                />
              </label>
            )
          )}
        </div>
      )}
    </div>
  )
}

function ContractTable({ rows, response, change, files, disabled, hint, inputCount }) {
  const Icon = response ? ArrowDownLeft : ArrowUpRight
  const heading = (response ? '응답' : '요청') + ' 항목'
  const showSource = !response && rows.some((r) => sourceOptions114(r).length)
  return (
    <section aria-label={heading}>
      <header>
        <Icon size={17} />
        {heading}
        <span>
          {rows.length}
          {!response && rows.length !== inputCount && ' · 작업 입력 ' + inputCount}
        </span>
        <button
          type="button"
          disabled={disabled}
          aria-label={heading + ' 추가'}
          onClick={() => change(null, {})}
        >
          <Plus size={15} />
          항목 추가
        </button>
      </header>
      <div className="contractScroll114" data-sources={showSource} tabIndex={0}>
        <div className="contractRow114 contractHead114" aria-hidden="true">
          <span>항목 키</span>
          {showSource && <span>연결 방식</span>}
          <span>{response ? '산출물 이름' : '표시 이름'}</span>
          <span>데이터 타입</span>
          <span>필수</span>
          <span>배열</span>
          <span>Base64</span>
        </div>
        {rows.length ? (
          rows.map((r, i) => (
            <Row key={i} {...{ r, response, files, showSource }} change={(patch) => change(r, patch)} />
          ))
        ) : (
          <p className="emptyContract114">
            {response
              ? '응답 항목을 추가하거나 API 시험 결과에서 가져오세요.'
              : '항목을 추가하거나 OpenAPI 명세서를 불러오세요.'}
          </p>
        )}
      </div>
      <p>{hint}</p>
    </section>
  )
}

export default function Registry114({
  draft,
  info,
  result,
  update,
  attach,
  renameResponse,
  title,
  busy,
  bodyMode,
  jsonError,
}) {
  const [error, warn] = useState('')
  let request = []
  let invalid = ''
  try {
    request = requestRows114(draft, info)
  } catch (e) {
    invalid = e.message
  }
  const inputs = workflowRows114(request)
  const response = responseRows114(draft, result)
  function change(row, patch, out = false) {
    try {
      const data = out
        ? changeResponse114(response, row, patch)
        : changeRequest114(draft, request, row, patch)
      if (
        !out &&
        (row?.file || patch.file) &&
        (patch.remove || 'array' in patch || 'fileObject' in patch || 'type' in patch)
      )
        attach(undefined)
      if (out && row && Object.keys(patch).length === 1 && 'label' in patch) renameResponse(data)
      else update(data)
      warn('')
    } catch (e) {
      warn(e.message)
    }
  }
  return (
    <fieldset className="registry114" disabled={busy}>
      <div className="contractTables114">
        <ContractTable
          rows={request}
          inputCount={inputs.length}
          change={change}
          disabled={!!invalid}
          files={draft.method === 'POST'}
          hint={
            request.some((r) => ['fixed', 'omit'].includes(source114(r)))
              ? '고정값과 ‘보내지 않음’은 작업 입력에서 제외됩니다. 아래에서 고정값과 시험값을 입력하세요.'
              : bodyMode
                ? '추가한 항목은 JSON 바디에 들어갑니다. 시험값과 파일은 아래에서 입력하세요.'
                : '추가한 항목은 주소의 쿼리로 보냅니다. 파일은 POST 바디에서 설정하세요.'
          }
        />
        <ContractTable
          rows={response}
          change={(r, p) => change(r, p, true)}
          response
          files
          disabled={draft.method === 'HEAD'}
          hint="응답의 Base64 값은 파일 또는 문자로 복원해 산출물로 표시합니다."
        />
        {(error || (invalid && invalid !== jsonError)) && (
          <p role="alert" className="registryError114">
            {error || invalid}
          </p>
        )}
        {request.some((r) => r.file && !r.required) && (
          <p>
            선택 파일을 제외하려면 아래 항목별 입력에서 ‘보내지 않음’을 선택하세요. 전송할 파일에는 시험과
            실행 때 각각 첨부가 필요합니다.
          </p>
        )}
        {request.some((r) => r.groupedFile) && (
          <p>파일을 여러 항목으로 보낼 때는 항목 키로 구분합니다.</p>
        )}
        <p className="registryHint114">
          <Info size={15} />
          배열에는 여러 값을 연결할 수 있습니다. JSON 파일은 전송 직전에 Base64로 인코딩합니다.
        </p>
      </div>
      <Preview
        title={title}
        method={draft.method}
        request={inputs}
        response={[...response].sort((a, b) => Number(!!b.file) - Number(!!a.file))}
      />
    </fieldset>
  )
}
