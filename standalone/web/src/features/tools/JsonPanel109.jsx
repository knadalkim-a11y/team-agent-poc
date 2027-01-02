import { useId, useState } from 'react'
import { fileFormats } from '../../domain/connections/fileInputs.js'
import { highlight } from './PreviewControls109.jsx'
import { Braces, Copy, Link2, Maximize2, Pencil, Trash2 } from 'lucide-react'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import { Select109 } from './Token109.jsx'
import { blocked108, blockText106 } from './safe109.js'
import {
  readJson109,
  links109,
  editJson109,
  indentParams,
  fieldRows109,
  changeField109,
} from './jsonBody109.js'

export function Source109({ label, value, onChange, optional, onlyFixed, allowFile, dynamic }) {
  return (
    <Select109 label={label + ' 값의 출처'} value={value} onChange={onChange}>
      {value === 'review' && (
        <option value="review" disabled>
          출처 다시 선택
        </option>
      )}
      {(!dynamic || value === 'fixed') && <option value="fixed">고정값</option>}
      {!onlyFixed && <option value="user">사용자 입력</option>}
      {!onlyFixed && <option value="prior">이전 작업 결과</option>}
      {allowFile && <option value="file">파일 · Base64</option>}
      {optional && <option value="omit">보내지 않음</option>}
    </Select109>
  )
}

function ArrayValue({ row, patch }) {
  const [text, setText] = useState(row.missing ? '' : row.raw)
  let invalid = false
  if (text) {
    try {
      invalid = !Array.isArray(JSON.parse(text)) || blocked108(text)
    } catch {
      invalid = true
    }
  }
  return (
    <input
      aria-label={row.label + ' 값'}
      aria-invalid={invalid}
      data-focus="body"
      placeholder='["값 1", "값 2"]'
      autoComplete="off"
      value={text}
      onChange={(e) => {
        const value = e.target.value
        setText(value)
        if (!value) return patch({ raw: 'null' })
        try {
          if (Array.isArray(JSON.parse(value)) && !blocked108(value)) patch({ raw: value })
        } catch {
          /* Keep an incomplete array local while editing. */
        }
      }}
    />
  )
}

function SpecValue({ row, patch }) {
  if (row.type === 'array') return <ArrayValue {...{ row, patch }} />
  const label = row.label + ' 값'
  const hint = row.source === 'fixed' ? '고정값 입력' : '시험값 입력'
  if (row.type === 'null') return <code>null</code>
  if (row.type === 'boolean')
    return (
      <Select109
        label={label}
        value={row.value == null ? '' : String(row.value)}
        onChange={(raw) => patch({ raw: raw || 'null' })}
      >
        <option value="">{hint}</option>
        <option value="true">true</option>
        <option value="false">false</option>
      </Select109>
    )
  const numeric = row.type === 'integer' || row.type === 'number'
  return (
    <input
      aria-label={label}
      autoComplete="off"
      spellCheck={false}
      type={numeric ? 'number' : 'text'}
      step={numeric ? (row.type === 'integer' ? 1 : 'any') : undefined}
      value={row.missing ? '' : numeric ? row.raw : (row.value ?? '')}
      placeholder={hint}
      onChange={(e) => {
        const value = e.target.value
        patch({ raw: numeric ? value || 'null' : JSON.stringify(value) })
      }}
    />
  )
}

function SpecRow({ row, patch, pickFile }) {
  const [naming, rename] = useState(false)
  const member = row.fileObject ? row.path.slice(0, -1) : row.path
  const skipped = row.absent && !row.required
  const variable = !skipped && ['user', 'prior'].includes(row.source)
  return (
    <div className="binding109 specRow109">
      <div className="specName109">
        <code title={row.label}>{row.label}</code>
        {row.required != null && (
          <span data-required={row.required}>
            {row.conditional ? '상위 선택 시 필수' : row.required ? '필수' : '선택'}
          </span>
        )}
        {row.customFile && (
          <button
            type="button"
            aria-label={row.path[0] + ' 요청 파일 삭제'}
            title="요청 파일 삭제"
            onClick={() => patch({ removeFile: true })}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {row.fileObject ? (
        <div>
          <span>
            {row.mediaTypes ? (
              <Select109
                label={row.label + ' 파일 형식'}
                value={row.mediaType}
                onChange={(mediaType) => patch({ mediaType })}
              >
                {row.mediaTypes.map((m) => (
                  <option key={m} value={m}>
                    {fileFormats[m] || m}
                  </option>
                ))}
              </Select109>
            ) : (
              fileFormats[row.mediaType] || '파일'
            )}{' '}
            · Base64{row.fileCount && ' 배열'}
          </span>
          {!skipped &&
            !row.savedSlot &&
            ((row.required === false && !row.fileCount) ||
              (row.fileCount &&
                member.at(-1) === 0 &&
                row.optionalParents.some((p) => p.length === member.length - 1))) && (
              <button type="button" className="pickFile109" onClick={() => patch({ source: 'omit' })}>
                보내지 않음
              </button>
            )}
        </div>
      ) : !row.path.length && row.source === 'file' ? (
        <span>파일 · Base64</span>
      ) : (
        <Source109
          label={row.label}
          value={skipped ? 'omit' : row.source}
          optional={
            skipped ||
            (row.required === false && typeof row.path.at(-1) === 'string') ||
            (row.fileCount &&
              row.path.at(-1) === 0 &&
              row.optionalParents.some((p) => p.length === row.path.length - 1))
          }
          onlyFixed={row.type === 'null'}
          dynamic={row.base64 || row.type === 'array'}
          allowFile={pickFile && (row.type === 'string' || row.source === 'file')}
          onChange={(source) => patch({ source, contract114: true })}
        />
      )}
      {skipped && row.file && pickFile && (
        <button className="pickFile109" type="button" onClick={() => patch({ source: 'file' })}>
          파일 첨부
        </button>
      )}
      {!skipped && (
        <div className="specValue109">
          {row.source === 'file' && pickFile ? pickFile(row, patch) : <SpecValue {...{ row, patch }} />}
          {variable && (
            <button
              type="button"
              aria-label={row.label + ' 표시 이름 변경'}
              title="표시 이름 변경"
              aria-expanded={naming}
              onClick={() => rename(!naming)}
            >
              <Pencil size={14} />
            </button>
          )}
        </div>
      )}
      {variable && naming && (
        <input
          className="specAlias109"
          aria-label={row.label + ' 표시 이름'}
          placeholder={'표시 이름 · ' + row.label}
          value={row.alias || ''}
          autoComplete="off"
          maxLength={180}
          onChange={(e) => patch({ alias: e.target.value })}
        />
      )}
    </div>
  )
}

function SpecFields({ rows, field, change, warn, limit, pickFile }) {
  if (!rows.length) return <small>JSON 원문에 항목을 추가하면 여기에 표시됩니다.</small>
  function patch(row, value) {
    try {
      const next = changeField109(field, row, value)
      if (next.value.length > limit)
        return warn('JSON을 ' + limit.toLocaleString('ko-KR') + '자 이내로 입력하세요.')
      if (blocked108(next.value) || blocked108(value.alias)) return warn(blockText106)
      warn('')
      change(next)
    } catch (error) {
      warn(error.message)
    }
  }
  return (
    <div className="bodyLinks109 specFields109">
      <div className="binding109 specLabels109">
        <span>항목</span>
        <span>값의 출처</span>
        <span>고정값 / 시험값</span>
      </div>
      {rows.map((row) => (
        <SpecRow key={row.id} row={row} patch={(v) => patch(row, v)} pickFile={pickFile} />
      ))}
      {rows.some((r) => !r.absent && r.source === 'review') && (
        <small className="bodyWarning109">배열이 바뀌었습니다. 바뀐 항목의 출처를 다시 선택하세요.</small>
      )}
      {rows.some((r) => !r.absent && ['user', 'prior'].includes(r.source)) && (
        <small>사용자 입력과 이전 작업 결과에는 시험값을 넣으세요. 시험값은 저장되지 않습니다.</small>
      )}
    </div>
  )
}

function Connections({ rows, change, toFile }) {
  if (!rows.length) return <small>JSON 원문에 항목을 입력하면 여기에 표시됩니다.</small>
  return (
    <div className="bodyLinks109">
      {rows.map((row) => {
        const patch = (values) => change(links109(rows.map((r) => (r === row ? { ...r, ...values } : r))))
        return (
          <div key={row.id} className="binding109">
            <code title={row.label}>{row.label}</code>
            {row.type === 'null' ? (
              <span>항상 같은 값</span>
            ) : (
              <Select109
                label={row.label + ' 값의 출처'}
                value={row.source}
                onChange={(source) => (source === 'file' ? toFile(row) : patch({ source }))}
              >
                <option value="fixed">항상 같은 값</option>
                <option value="user">실행 시 입력</option>
                <option value="prior">이전 작업 결과</option>
                {toFile && row.type === 'string' && <option value="file">파일 · Base64</option>}
              </Select109>
            )}
            {row.source === 'fixed' ? (
              <code title={row.raw}>{row.raw}</code>
            ) : (
              <input
                aria-label={row.label + ' 표시 이름'}
                maxLength={180}
                placeholder={row.source === 'prior' ? '연결할 항목 이름' : row.label}
                value={row.alias || ''}
                autoComplete="off"
                onChange={(e) => patch({ alias: e.target.value })}
              />
            )}
          </div>
        )
      })}
      {rows.some((r) => r.source === 'user') && (
        <small>실행 시 입력할 항목에는 사용자에게 보여 줄 이름을 적을 수 있습니다.</small>
      )}
      {rows.some((r) => r.source === 'prior') && (
        <small>
          시험 호출에는 원문의 값을 씁니다. 도구를 절차에 연결할 때 이전 작업의 실제 결과를 선택하세요.
        </small>
      )}
    </div>
  )
}

export default function JsonPanel109({ field, change, report, grouped, label, pickFile, jsonError }) {
  const errorId = useId()
  const [wide, enlarge] = useState(false)
  const spec = !!field.specRows
  const [mapping, map] = useState(spec && (field.specRows.length > 0 || !!field.links?.length))
  const [warning, warn] = useState('')
  const [copied, copy] = useState(false)
  const limit = grouped && !field.legacy ? 4096 : 64000
  const text = field.value
  let rows = [],
    issue = ''
  try {
    rows = spec ? fieldRows109(field) : readJson109(text, field.links)
  } catch (e) {
    issue = e.message
  }
  function edit(value) {
    if (blocked108(value)) return report(blockText106, 'body')
    copy(false)
    warn('')
    change(editJson109(field, value))
  }
  function pretty() {
    if (issue) return warn(issue)
    const next = indentParams(text)
    if (next.length > limit)
      return warn('들여쓰기 후 ' + limit.toLocaleString('ko-KR') + '자를 넘어 원문을 유지했습니다.')
    edit(next)
  }
  const editor = (expanded) => (
    <div className="jsonEditWrap109">
      {text.length < 16000 && (
        <pre aria-hidden="true">
          {text.split('\n').map((line, i) => (
            <span key={i}>
              {highlight(line)}
              {'\n'}
            </span>
          ))}
        </pre>
      )}
      <textarea
        className="jsonRaw109"
        wrap="off"
        onFocus={(e) => {
          if (text.trim() === '{}') e.currentTarget.select()
        }}
        onScroll={(e) => {
          const area = e.currentTarget
          const pre = area.previousElementSibling
          if (pre) {
            pre.scrollTop = area.scrollTop
            pre.scrollLeft = area.scrollLeft
          }
        }}
        data-focus="body"
        aria-invalid={jsonError ? true : undefined}
        aria-describedby={jsonError ? errorId : undefined}
        rows={expanded ? 20 : grouped ? 6 : 9}
        aria-label={expanded ? '확대한 JSON 원문' : label}
        spellCheck={false}
        placeholder="JSON 예시를 붙여 넣으세요"
        value={text}
        onChange={(e) => edit(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
      />
    </div>
  )
  const total = rows.filter((r) => r.source !== 'fixed').length
  const prettyButton = (
    <button type="button" onClick={pretty}>
      <Braces size={15} />
      들여쓰기
    </button>
  )
  return (
    <div className="jsonEditor109">
      <div className="jsonTools109">
        <button
          type="button"
          aria-pressed={!mapping || !!issue}
          onClick={() => {
            map(false)
            warn('')
          }}
        >
          JSON 원문
        </button>
        <button
          type="button"
          aria-pressed={mapping && !issue}
          onClick={() => {
            if (issue) return warn(issue)
            map(true)
            warn('')
          }}
        >
          <Link2 size={15} />
          {spec ? '항목별 입력' : '값 연결' + (total ? ' ' + total : '')}
        </button>
        {!mapping && (
          <div>
            {prettyButton}
            <button type="button" aria-label="JSON 확대" title="JSON 확대" onClick={() => enlarge(true)}>
              <Maximize2 size={16} />
            </button>
          </div>
        )}
      </div>
      {jsonError && (
        <p id={errorId} role="alert" className="problem108">
          {jsonError}
        </p>
      )}
      {mapping && !issue ? (
        spec ? (
          <SpecFields {...{ rows, field, change, warn, limit, pickFile }} />
        ) : (
          <Connections
            rows={rows}
            change={(links) => change({ ...field, links })}
            toFile={
              pickFile && !field.legacy
                ? (row) => {
                    const specRows = rows.map(({ path, type }) => ({ path, type, inferred: true }))
                    change(
                      changeField109({ ...field, specRows, links: field.links || [] }, row, {
                        source: 'file',
                      }),
                    )
                  }
                : undefined
            }
          />
        )
      ) : (
        editor(false)
      )}
      {(!mapping || issue) && field.links?.some((l) => l.source === 'file') && (
        <small>파일 자리는 null로 표시합니다. 항목별 입력에서 시험 파일을 선택하세요.</small>
      )}
      {!spec && rows.some((r) => r.missing) && (
        <small>연결 항목의 시험값은 저장되지 않습니다. JSON 원문에서 값을 다시 입력하세요.</small>
      )}
      {!!warning && warning !== jsonError && (
        <small className="bodyWarning109" role="alert">
          {warning}
        </small>
      )}
      {wide && (
        <Modal
          title={(field.key ? field.key + ' · ' : '') + 'JSON 원문'}
          close={() => enlarge(false)}
          large
          className="bodyModal109"
        >
          {editor(true)}
          {(warning || issue) && <small className="bodyWarning109">{warning || issue}</small>}
          <div className="bodyActions109">
            {prettyButton}
            {!issue && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text)
                    copy(true)
                  } catch {
                    warn('본문을 선택해 직접 복사하세요.')
                  }
                }}
              >
                <Copy size={15} />
                {copied ? '복사됨' : 'JSON 복사'}
              </button>
            )}
            <button type="button" className="primary109" onClick={() => enlarge(false)}>
              완료
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
