import { JoinEditor114 } from './JoinEditor114.jsx'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Braces,
  Check,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Hash,
  Type,
  CalendarDays,
  Plus,
  X,
} from 'lucide-react'
import {
  isFile,
  compatibleService,
  accepts,
  candidates,
  fieldFor,
  displayRef,
  sameRef,
} from '../../domain/graph/cards114.js'
import {
  duplicateFiles,
  fixedFileCount,
  labelOf,
  readMethod,
  valueText,
} from '../../domain/connections/plan.js'
import { validateValue } from '../../domain/connections/inputs.js'
import { httpFileInputs } from '../../domain/connections/fileInputs.js'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { download99, getAsset99, register99, size99 } from '../../shared/fileExchange99.js'
import { FileRow } from '../../shared/dataflow/ReceivedFiles114.jsx'
import { ext, openTable } from '../../shared/files.js'
import { sheetLayout114, numeric114, verdict114 } from './previewSheet114.js'
import './filePreview114.css'

export function Dialog114({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="pop114"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <strong>{title}</strong>
        <button aria-label="닫기" onClick={close}>
          <X />
        </button>
      </header>
      <div className="popbody114">{children}</div>
    </dialog>
  )
}
export function TypeIcon({ field }) {
  if (isFile(field)) {
    const Icon = field.media_type === 'application/pdf' ? FileText : FileSpreadsheet
    return <Icon className="file114" />
  }
  const Icon = { string: Type, date: CalendarDays, number: Hash, integer: Hash }[field?.type] || Braces
  return <Icon className="data114" />
}
export function inputName(op, param) {
  if (param.in !== 'file') return labelOf(param)
  const parts = httpFileInputs(op)
  if (param.label && parts.length <= 1) return param.label
  return parts.map((f) => f.label).join(' + ') || labelOf(param)
}

export function Catalog114({ step, p, onConnect, register }) {
  const [q, setQ] = useState('')
  const [op, pick] = useState(null)
  const [mapping, set] = useState([])
  const held = step.node.flow_inputs || []
  const compatible = (o, r) => o.inputs.filter((t) => accepts(p, o, t, r))
  const ops = p.ops.filter(
    (o) =>
      o.selectable &&
      compatibleService(p, step, o) &&
      readMethod(o) &&
      [o.name, o.service, o.path, o.method].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  function select(o) {
    if (!held.length) return onConnect(o)
    pick(o)
    const options = held.map((r) => compatible(o, r))
    set(
      options.map((list) =>
        list.length === 1 && options.filter((l) => l.includes(list[0])).length === 1 ? list[0].name : '',
      ),
    )
  }
  function apply() {
    const refs = Object.create(null)
    held.forEach((r, i) => {
      if (mapping[i]) (refs[mapping[i]] ||= []).push(r)
    })
    onConnect(op, refs)
  }
  if (op)
    return (
      <>
        <b>
          {op.method} · {op.name}
        </b>
        <p>작업 INPUT을 보낼 API 요청 항목을 선택하세요.</p>
        {held.map((r, i) => (
          <label key={i} className="pair114">
            {displayRef(p, r)} <ArrowRight />
            <select
              aria-label={displayRef(p, r) + ' 요청 항목'}
              value={mapping[i]}
              onChange={(e) => set(mapping.map((v, j) => (j === i ? e.target.value : v)))}
            >
              <option value="">연결 안 함</option>
              {compatible(op, r).map((t) => (
                <option
                  key={t.name}
                  value={t.name}
                  disabled={t.in !== 'file' && mapping.some((v, j) => v === t.name && j !== i)}
                >
                  {inputName(op, t)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <footer>
          <button onClick={() => pick(null)}>다시 선택</button>
          <button className="blue114" onClick={apply}>
            연결
          </button>
        </footer>
      </>
    )
  return (
    <>
      <input
        type="search"
        className="field-input"
        placeholder="API 이름, 서비스 검색"
        aria-label="API 검색"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {!ops.length && <p>연결 가능한 조회 API가 없습니다.</p>}
      {ops.map((o) => (
        <button className="choice114" key={o.id + ':' + o.version} onClick={() => select(o)}>
          <span className="method114">{o.method}</span>
          <span>
            <b>{o.name}</b>
            <small>
              {[
                o.service,
                '요청 ' +
                  o.inputs.length +
                  ' · 산출물 ' +
                  (o.fields.length + (o.file_outputs?.length || 0)),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </span>
          <Plus />
        </button>
      ))}
      {register && (
        <button className="outline114" onClick={register}>
          <Plus /> API 등록
        </button>
      )}
    </>
  )
}

function SelectMember({ r, field, files, set }) {
  const chosen = r.selection?.by
  const named = files.filter((f) => f.named)
  const name = r.selection?.name
  return (
    <div className="member114">
      <div className="switch114">
        <button aria-pressed={!chosen} onClick={() => set()}>
          배열 전체
        </button>
        {field.has_name && (
          <button
            aria-pressed={chosen === 'name'}
            onClick={() =>
              set({
                by: 'name',
                name: files[r.selection?.index]?.named
                  ? files[r.selection.index].name
                  : named[0]?.name || '',
              })
            }
          >
            파일명
          </button>
        )}
        <button
          aria-pressed={chosen === 'position'}
          onClick={() =>
            set({
              by: 'position',
              index: Math.max(
                0,
                files.findIndex((f) => f.name === name),
              ),
            })
          }
        >
          순서
        </button>
      </div>
      {chosen === 'name' && (
        <>
          <input
            className="field-input"
            aria-label="파일명"
            value={name}
            onChange={(e) => set({ by: 'name', name: e.target.value })}
          />
          <small>다음 실행에서도 이름이 같은 파일 한 개를 찾습니다. 없거나 여러 개이면 중단합니다.</small>
        </>
      )}
      {chosen === 'position' && (
        <label>
          매번{' '}
          <input
            type="number"
            min="1"
            max="12"
            aria-label="순서"
            value={r.selection.index + 1}
            onChange={(e) => set({ by: 'position', index: Number(e.target.value) - 1 })}
          />{' '}
          번째 파일을 사용합니다.
        </label>
      )}
      {files.map((f, i) => (
        <button
          key={i}
          className="choice114"
          aria-pressed={
            chosen === 'name' ? name === f.name : chosen === 'position' && i === r.selection.index
          }
          onClick={() =>
            set(
              chosen === 'name' && f.named ? { by: 'name', name: f.name } : { by: 'position', index: i },
            )
          }
        >
          {i + 1}. {f.name}
        </button>
      ))}
    </div>
  )
}
export function Mapping114({ p, step, param, op, src, initial, trial, lookup, apply, clear }) {
  const canJoin =
    param?.type === 'string' &&
    !param.prior &&
    !param.enum?.length &&
    !param.options?.length &&
    !param.format
  const [combine, setCombine] = useState(!!src?.join)
  const file = param?.in === 'file'
  const limit = file ? fixedFileCount(op) || (op.fileMode99 ? 1 : 3) : 1
  const [refs, set] = useState(initial ? [initial] : src?.files || (src?.result ? [src.result] : []))
  const [direct, mode] = useState(param ? !param.prior && !refs.length : !!initial?.label || !step.index)
  const [label, setLabel] = useState(initial?.label || '')
  const [val, change] = useState((!param && initial?.constant) || (src?.constant ?? trial ?? ''))
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const available = candidates(p, step).filter((r) => !param || accepts(p, op, param, r))
  const choices = [
    ...(step.node.flow_inputs || []).filter((r) => !param || accepts(p, op, param, r)),
    ...available,
  ]
  const unique = choices.filter((r, i) => choices.findIndex((t) => sameRef(t, r)) === i)
  const invalid = direct
    ? !param
      ? !label.trim() || !val.trim()
      : file
        ? !val.length
        : !!validateValue(param, val) || val === ''
    : !refs.length ||
      (file && duplicateFiles(refs)) ||
      refs.some(
        (r) =>
          r.selection &&
          (r.selection.by === 'name'
            ? !r.selection.name?.trim()
            : !Number.isInteger(r.selection.index) || r.selection.index < 0 || r.selection.index >= 12),
      )
  async function selectFiles(el) {
    wait(true)
    fail('')
    try {
      const list = [...el.files]
      if (!list.length || list.length > limit) throw Error('파일은 최대 ' + limit + '개까지 선택하세요.')
      change(await Promise.all(list.map((f) => register99(f, param.extensions, !op.fileMode99))))
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
      el.value = ''
    }
  }
  return (
    <>
      {param && (
        <p>
          <b>{inputName(op, param)}</b> · {param.type}
          {param.required ? ' · 필수' : ''}
          {file && httpFileInputs(op).some((f) => f.base64) ? ' · Base64' : ''}
        </p>
      )}
      {!param?.prior && (
        <div className="switch114">
          <button
            aria-pressed={!combine && direct}
            onClick={() => {
              setCombine(false)
              mode(true)
            }}
          >
            {file ? '파일 첨부' : '직접 입력'}
          </button>
          <button
            aria-pressed={!combine && !direct}
            onClick={() => {
              setCombine(false)
              mode(false)
            }}
          >
            이전 산출물
          </button>
          {canJoin && (
            <button aria-pressed={combine} onClick={() => setCombine(true)}>
              조합
            </button>
          )}
        </div>
      )}
      {combine ? (
        <JoinEditor114 {...{ p, step, param, lookup, src, refs, apply, clear }} value={val} />
      ) : (
        <>
          {direct ? (
            !param ? (
              <>
                <label>
                  입력 이름
                  <input maxLength={64} value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label>
                  입력값
                  <input
                    value={val}
                    maxLength={1000}
                    onChange={(e) => change(e.target.value)}
                    placeholder="예) EQ-0007"
                  />
                </label>
                <small>값은 절차에 저장됩니다. API 요청 항목과 연결한 뒤 전송합니다.</small>
              </>
            ) : file ? (
              <>
                <input
                  aria-label="파일 첨부"
                  type="file"
                  multiple={limit > 1}
                  onChange={(e) => selectFiles(e.target)}
                />
                {Array.isArray(val) && val.map((f) => <span key={f.id}>{f.name}</span>)}
                <small>
                  여기서 선택한 원본은 이 탭의 API 실행에만 사용합니다. 게시 후에는 다시 첨부하세요.
                </small>
              </>
            ) : (
              <>
                <ParamValue p={param} value={val} onChange={change} />
                <small>절차에 저장되므로 비밀번호나 인증 키는 입력하지 마세요.</small>
              </>
            )
          ) : (
            <>
              {!unique.length && <p>연결할 수 있는 앞 작업의 산출물이 없습니다.</p>}
              {refs.map((r, i) => {
                const f = fieldFor(p, r)
                return (
                  <div key={i} className="selection114">
                    <div>
                      <b>{displayRef(p, r)}</b>
                      <button aria-label="선택 취소" onClick={() => set(refs.filter((_, j) => j !== i))}>
                        <X />
                      </button>
                    </div>
                    {f?.array && isFile(f) && (
                      <SelectMember
                        field={f}
                        r={r}
                        files={lookup(r)?.files?.[r.field] || []}
                        set={(selection) =>
                          set(
                            refs.map((t, j) =>
                              i !== j
                                ? t
                                : {
                                    job_id: t.job_id,
                                    connection_id: t.connection_id,
                                    field: t.field,
                                    ...(selection ? { selection } : {}),
                                  },
                            ),
                          )
                        }
                      />
                    )}
                  </div>
                )
              })}
              {file && duplicateFiles(refs) && <p role="alert">같은 파일을 두 번 연결할 수 없습니다.</p>}
              {limit > 1 && <small>최대 {limit}개까지 선택한 순서대로 보냅니다.</small>}
              {unique.map((r, i) => (
                <button
                  key={i}
                  className="choice114"
                  aria-pressed={refs.some((t) => sameRef(t, r))}
                  disabled={limit > 1 && refs.length >= limit && !refs.some((t) => sameRef(t, r))}
                  onClick={() =>
                    set(
                      limit === 1
                        ? [r]
                        : refs.some((t) => sameRef(t, r))
                          ? refs.filter((t) => !sameRef(t, r))
                          : [...refs, r],
                    )
                  }
                >
                  <TypeIcon field={fieldFor(p, r)} />
                  {displayRef(p, r)}
                  {refs.some((t) => sameRef(t, r)) && <Check />}
                </button>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <footer>
            {clear && <button onClick={clear}>연결 해제</button>}
            <button
              className="blue114"
              disabled={busy || !!error || invalid}
              onClick={() =>
                apply(
                  direct
                    ? param
                      ? { value: val }
                      : { refs: [{ label: label.trim(), constant: val }] }
                    : { refs },
                )
              }
            >
              적용
            </button>
          </footer>
        </>
      )}
    </>
  )
}

function PreviewBook114({ sheets }) {
  const [selected, select] = useState(0)
  const sheet = sheets[selected]
  const { title, meta, headings, rows, numbered, summary } = sheetLayout114(sheet.rows)
  const numeric = headings.map(
    (_, i) =>
      rows.some((row) => numeric114(row[i])) && rows.every((row) => !row[i] || numeric114(row[i])),
  )
  return (
    <div className="book114">
      {(title || meta.length > 0) && (
        <div className="sheetHeading114">
          <b>
            <FileSpreadsheet />
            {title || sheet.name}
          </b>
          <small>{meta.map((v, i) => (i % 2 ? v : (i ? ' · ' : '') + v + ' '))}</small>
        </div>
      )}
      {headings.length ? (
        <div
          className="table114"
          key={selected}
          tabIndex={0}
          role="region"
          aria-label={sheet.name + ' 미리보기'}
        >
          <table aria-label={sheet.name}>
            <thead>
              <tr>
                {!numbered && (
                  <th scope="col" aria-label="행 번호">
                    #
                  </th>
                )}
                {headings.map((heading, i) => (
                  <th scope="col" key={i} data-number={numeric[i]}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, j) => (
                <tr key={j}>
                  {!numbered && <td>{j + 1}</td>}
                  {headings.map((heading, i) => {
                    const value = row[i] ?? ''
                    const verdict = verdict114(heading, value)
                    return (
                      <td key={i} data-number={numeric[i]}>
                        {verdict ? <span data-verdict={verdict}>{value}</span> : value}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <small>빈 시트입니다.</small>
      )}
      <div className="sheetBar114">
        <div className="sheetTabs114" role="group" aria-label="시트 선택">
          {sheets.map((s, i) => (
            <button type="button" key={i} aria-pressed={selected === i} onClick={() => select(i)}>
              {s.name}
            </button>
          ))}
        </div>
        <small>{summary || '표시 ' + rows.length + '행 · ' + headings.length + '열'}</small>
      </div>
      {!!sheet.formulas.length && <small>수식과 오류가 있는 셀은 비워 두었습니다.</small>}
      {(sheets.length === 8 || sheet.rows.length >= 100 || headings.length >= 50) && (
        <small>
          최대 8개 시트의 첫 100행과 50열까지 표시합니다. 전체 내용은 원본 파일에서 확인하세요.
        </small>
      )}
    </div>
  )
}

function LocalFilePreview114({ asset, sourceLabel, base64 }) {
  const [table, set] = useState(null)
  const [msg, fail] = useState('')
  const file = getAsset99(asset)
  const tabular = file && /\.(xlsx|csv)$/i.test(file.name)
  useEffect(() => {
    if (!tabular) return
    let live = true
    openTable(file, { preview: true })
      .catch(async (error) => {
        // A later sheet can exceed the preview limit. Keep the existing first-sheet preview.
        if (!live || ext(file.name) !== 'xlsx') throw error
        const first = await openTable(file, { preview: true, firstOnly: true })
        if (live) fail('일부 시트를 읽을 수 없어 첫 번째 시트만 표시합니다.')
        return first
      })
      .then(
        (t) => live && set(t),
        (e) => live && fail(e.message),
      )
    return () => {
      live = false
    }
  }, [file, tabular])
  const Icon = tabular ? FileSpreadsheet : FileText
  return (
    <div className="filePreview114">
      <div className="fileStrip114">
        {file ? <FileCheck2 /> : <FileText />}
        <div>
          <b>{asset.name}</b>
          {file && base64 && <small>Base64 복원 완료</small>}
        </div>
        {file && (
          <button type="button" onClick={() => download99(asset)}>
            <Download /> 내려받기
          </button>
        )}
      </div>
      <div className="fileInfo114">
        <b>
          <Icon />
          {[ext(asset.name).toUpperCase(), size99(asset.size)].filter(Boolean).join(' · ')}
        </b>
        {sourceLabel && <small>{sourceLabel}</small>}
      </div>
      {!file && <p>파일을 보려면 API를 다시 실행하세요.</p>}
      {msg && <p role="status">{msg}</p>}
      {tabular && !msg && !table && <small role="status">시트를 불러오는 중입니다.</small>}
      {table && <PreviewBook114 sheets={table.sheets} />}
    </div>
  )
}

export function FilePreview({ asset, sourceLabel, base64 }) {
  if (asset.received && asset.run_id)
    return (
      <div className="receivedFiles114">
        <FileRow file={asset} run={{ id: asset.run_id, mode: 'try' }} />
      </div>
    )
  return <LocalFilePreview114 key={asset.id} asset={asset} sourceLabel={sourceLabel} base64={base64} />
}

export function JSON114({ value }) {
  const text = typeof value === 'string' ? value : valueText(value)
  const [json, set] = useState(true)
  let data = value
  if (typeof value === 'string') {
    try {
      data = JSON.parse(value)
    } catch {
      /* A plain text response is a JSON string. */
    }
  }
  return (
    <>
      <div className="switch114">
        <button aria-pressed={json} onClick={() => set(true)}>
          JSON
        </button>
        <button aria-pressed={!json} onClick={() => set(false)}>
          텍스트
        </button>
      </div>
      <pre>{json ? JSON.stringify(data, null, 2) : text}</pre>
    </>
  )
}
