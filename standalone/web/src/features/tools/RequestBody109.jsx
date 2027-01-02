import { useRef, useState, useLayoutEffect } from 'react'
import {
  ArrowUp,
  Braces,
  ChevronDown,
  ChevronRight,
  FileText,
  Layers3,
  Pencil,
  Plus,
  Settings2,
  TextCursorInput,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import { Select109 } from './Token109.jsx'
import {
  attachFiles109,
  format109,
  formatFor109,
  bodyPatch109,
  addBodyItem109,
  removeBodyItem109,
  switchBody109,
  isJson109,
  grouped109,
  jsonFiles109,
  octets109,
} from './requestBody109.js'
import { blocked108, blockText106 } from './safe109.js'
import { sizeLabel, openOriginals } from '../../shared/files.js'
import JsonPanel109, { Source109 } from './JsonPanel109.jsx'
import './requestBody109.css'

const types = {
  multi: ['파일이나 여러 항목을 함께 보내기', 'multipart/form-data'],
  json: ['JSON 하나 보내기', 'application/json'],
  url: ['이름과 값으로 된 폼 보내기', 'application/x-www-form-urlencoded'],
  text: ['텍스트 그대로 보내기', 'text/plain'],
  binary: ['파일 원본만 보내기', octets109],
  none: ['바디 없이 보내기', '바디 없음'],
}
const additions = [
  ['file', '파일 추가', Upload],
  ['json', 'JSON 추가', Braces],
  ['text', '일반값 추가', Type],
]
const suffix = (n) => (n > 1 ? ' ' + n : '')

export function BodyDialog({ draft, lockedFile, dialog, close, apply, add }) {
  const format = format109(draft.bodyType)
  const [next, pick] = useState(format)
  const choosing = dialog === 'format'
  return (
    <Modal title={choosing ? '전송 형식 변경' : '전송 형식 확인'} close={close} className="bodyModal109">
      {choosing ? (
        <div className="bodyFormatPanel109">
          <p>명세서에 지정된 Content-Type이 있다면 같은 형식을 선택하세요.</p>
          {Object.entries(types).map(([key, [title, mime]]) => {
            if (
              (lockedFile && !['multi', 'binary', 'json'].includes(key)) ||
              (key === 'binary' && draft.method !== 'POST')
            )
              return null
            return (
              <label key={key}>
                <input
                  type="radio"
                  name="bodyFormat"
                  value={key}
                  checked={next === key}
                  onChange={() => pick(key)}
                />
                <span>
                  {title}
                  <small>
                    {mime}
                    {draft.specType === key ? ' · OpenAPI 명세' : ''}
                  </small>
                </span>
              </label>
            )
          })}
          <p>선택한 형식의 내용만 보냅니다. 형식을 바꾸면 시험 파일은 다시 선택해야 합니다.</p>
        </div>
      ) : (
        <div>
          <p>
            현재 {draft.bodyMode === 'spec' ? 'OpenAPI 명세에서 가져온' : '직접 지정한'} 형식은{' '}
            <strong>{types[format][1]}</strong>입니다.
          </p>
          <p>
            이 항목을 추가하면 <strong>{types[formatFor109(draft, dialog)][1]}</strong> 형식으로 바뀝니다.
            API가 이 형식을 받는지 확인하세요.
          </p>
        </div>
      )}
      <div className="bodyActions109">
        <button type="button" onClick={close}>
          취소
        </button>
        <button
          type="button"
          className="primary109"
          onClick={() => (choosing ? apply(switchBody109(draft, next)) : add(dialog))}
        >
          {choosing ? '적용' : '형식 변경 후 추가'}
        </button>
      </div>
    </Modal>
  )
}

function FilePick({ n, selected, pick, binary }) {
  const input = useRef()
  return (
    <>
      <input
        hidden
        type="file"
        multiple={!binary}
        ref={input}
        aria-label={'시험 파일 선택 ' + n}
        onChange={(e) => {
          if (e.target.files.length) pick(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="pickFile109"
        title={selected?.name}
        aria-describedby="fileNotice109"
        onClick={() => input.current.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (!e.currentTarget.matches(':disabled')) pick(e.dataTransfer.files)
        }}
      >
        {selected ? <FileText size={16} /> : <Upload size={16} />}
        <span>{selected?.name || '시험 파일 선택'}</span>
        {selected && <b>바꾸기</b>}
      </button>
    </>
  )
}

function PlainInput({ f, n, change, big, report }) {
  const [open, toggle] = useState(false)
  const Tag = big ? 'textarea' : 'input'
  const label = big ? '본문' : '폼'
  const spec = f.optional != null
  const source = f.variable ? f.source || 'user' : 'fixed'
  return (
    <div className={spec ? 'literal109 specLiteral109' : 'literal109'}>
      <div>
        <Tag
          aria-label={big ? '요청 본문 텍스트' : '폼 값 ' + n}
          placeholder={f.variable ? '실행 전 시험값' : f.optional ? '선택 입력' : '값 입력'}
          value={f.value}
          autoComplete="off"
          spellCheck={false}
          rows={big ? 4 : undefined}
          onChange={(e) =>
            blocked108(e.target.value) ? report(blockText106, 'parts') : change({ value: e.target.value })
          }
        />
        {!spec && (
          <button
            type="button"
            aria-label={label + ' 값의 출처 ' + n}
            title={source === 'prior' ? '이전 작업 결과' : f.variable ? '실행 시 입력' : '항상 같은 값'}
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {f.variable ? <TextCursorInput size={16} /> : <Settings2 size={16} />}
          </button>
        )}
      </div>
      {spec ? (
        <Source109
          label={f.key || label}
          value={source}
          onChange={(source) => change({ source, variable: source !== 'fixed' })}
        />
      ) : (
        open && (
          <Select109
            label={label + ' 사용 방식 ' + n}
            value={source === 'user' ? 'variable' : source}
            onChange={(mode) => {
              change({
                variable: mode !== 'fixed',
                source: mode === 'variable' ? 'user' : mode,
                value: '',
              })
              toggle(false)
            }}
          >
            <option value="fixed">항상 같은 값</option>
            <option value="variable">실행 시 입력</option>
            <option value="prior">이전 작업 결과</option>
          </Select109>
        )
      )}
    </div>
  )
}

function BodyItem({
  f,
  n,
  format,
  selected,
  pick,
  clear,
  move,
  change,
  remove,
  report,
  jsonError,
  required,
  pickFile,
}) {
  const file = f.type === 'file',
    json = isJson109(f),
    grouped = grouped109(format)
  const [open, toggle] = useState(
    json && (!f.value || !!f.specRows?.length || (f.specRows && !!f.links?.length)),
  )
  const [showMedia, setShowMedia] = useState(
    !!f.content_type && f.content_type !== (file ? octets109 : 'text/plain'),
  )
  const label = file ? '파일 전송 이름' + suffix(n) : json ? 'JSON 전송 이름' + suffix(n) : '폼 이름 ' + n
  const total = f.links?.length
  const badge = f.optional != null && (
    <span className="partRequired109" data-required={!f.optional}>
      {f.optional ? '선택' : '필수'}
    </span>
  )
  const preview =
    !json || !f.value.trim() || f.value.trim() === '{}'
      ? 'JSON 입력'
      : total
        ? total + '개 연결됨'
        : f.value.trim().replace(/\s+/g, ' ').slice(0, 100)
  const del = (
    <button
      type="button"
      className="removeItem109"
      aria-label={label + ' 삭제'}
      disabled={required}
      onClick={remove}
      title={required ? '기존 파일 도구에는 파일 한 개가 필요합니다.' : '삭제'}
    >
      <Trash2 size={16} />
    </button>
  )
  const value = file ? (
    <FilePick n={n} selected={selected} pick={pick} binary={format === 'binary'} />
  ) : json ? (
    <button
      type="button"
      className="jsonTrigger109"
      aria-expanded={open}
      aria-label={(f.key || '항목 ' + n) + ' JSON 편집 · ' + preview}
      onClick={() => toggle(!open)}
    >
      <Braces size={16} />
      <span>{preview}</span>
      {open ? <ChevronDown size={16} /> : <Pencil size={16} />}
    </button>
  ) : (
    <PlainInput {...{ f, n, change, report }} big={!grouped} />
  )
  return (
    <div className="bodyItem109" id={'bodyField109-' + f.id}>
      {grouped ? (
        <div className="bodyRow109" data-format={format}>
          <div className="partName109">
            <input
              aria-label={label}
              autoComplete="off"
              spellCheck={false}
              value={f.key}
              placeholder={
                file
                  ? '예) file'
                  : json
                    ? '예) params'
                    : format === 'url'
                      ? '필드명'
                      : '예) timeoutSeconds'
              }
              onChange={(e) => change({ key: e.target.value })}
            />
            {badge}
          </div>
          {format === 'multi' &&
            (json ? (
              <Select109
                label={'JSON 전송 형식 ' + n}
                value={f.type}
                onChange={(type) => change({ type })}
              >
                <option value="json">JSON 문자열</option>
                <option value="part">JSON 파트</option>
              </Select109>
            ) : (
              <span className="dataKind109">
                {file ? <FileText size={16} /> : <Type size={16} />}
                {file ? '파일' : '일반값'}
              </span>
            ))}
          <div className="itemValue109">{value}</div>
          {del}
        </div>
      ) : (
        <>
          <div className="soloTop109">
            <strong>
              {file
                ? '파일 원본'
                : json
                  ? f.specRows
                    ? 'JSON'
                    : '명세서의 JSON 예시를 붙여 넣으세요.'
                  : '텍스트'}
              {badge}
            </strong>
            {del}
          </div>
          {!json && value}
        </>
      )}
      {json && grouped && !f.key.trim() && !!f.value && (
        <small>명세서에서 JSON을 받는 항목의 이름을 입력하세요.</small>
      )}
      {json && (!grouped || open) && (
        <>
          {grouped && !f.specRows?.length && (
            <small>
              {f.type === 'json'
                ? 'JSON을 그대로 붙여 넣으세요. 보낼 때 문자열로 변환합니다.'
                : '이 항목을 application/json 형식으로 보냅니다.'}
            </small>
          )}
          <JsonPanel109
            field={f}
            label={'요청 본문 JSON' + suffix(n)}
            {...{ grouped, report, change, pickFile, jsonError }}
          />
        </>
      )}
      {(file || format === 'text') && (
        <div className="mediaLine109">
          <details
            className="partMedia109"
            open={showMedia}
            onToggle={(e) => setShowMedia(e.currentTarget.open)}
          >
            <summary>
              {file ? '파일 형식' : '본문 형식'} · {f.content_type ?? 'text/plain'}
            </summary>
            <label>
              Content-Type
              <input
                aria-label={file ? '파일 Content-Type' + suffix(n) : '본문 Content-Type'}
                value={f.content_type ?? 'text/plain'}
                autoComplete="off"
                spellCheck={false}
                maxLength={128}
                onChange={(e) => change({ content_type: e.target.value })}
              />
            </label>
          </details>
          {file && selected && (
            <div className="fileActions109">
              <span>{sizeLabel(selected.size)}</span>
              {n > 1 && (
                <button type="button" aria-label={selected.name + ' 위로 이동'} onClick={move}>
                  <ArrowUp size={14} /> 위로 이동
                </button>
              )}
              <button type="button" aria-label={selected.name + ' 선택 해제'} onClick={clear}>
                선택 해제
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FileNotice({ binary, selected, needsRead, addingFile, copy, route, legacy, result, jsonCount }) {
  return (
    <div id="fileNotice109" className="fileHint109" role="status">
      {!selected && (
        <p>
          {jsonCount
            ? '각 항목에 파일을 하나씩 선택하세요. 파일당 30 MB, 합계 60 MB까지 가능합니다.'
            : binary
              ? '시험 파일 한 개를 선택하거나 끌어다 놓으세요. 최대 30 MB입니다.'
              : '파일을 선택하거나 끌어다 놓으세요. 최대 3개, 파일당 30 MB, 합계 60 MB까지 가능합니다.'}
        </p>
      )}
      {needsRead ? (
        <p className="bodyWarning109">
          변경 요청에는 파일을 보낼 수 없습니다. 조회 전용 POST 주소를 선택하세요.
        </p>
      ) : (
        selected &&
        !result?.file && (
          <p>
            {jsonCount
              ? '시험 시 파일을 Base64로 변환해 위 주소로 전송합니다.'
              : '시험 시 위 주소로 원본 파일을 전송합니다.'}
            {!legacy &&
              !route?.file_read &&
              ' 성공하면 이 연결에 권한이 있는 사용자도 같은 주소로 파일을 보낼 수 있습니다.'}
          </p>
        )
      )}
      <p>시험 파일은 저장되지 않습니다. 실행할 때 다시 선택하세요.</p>
      {addingFile && selected && (
        <p>
          {copy
            ? '기존 도구는 유지하고 파일을 받는 새 도구로 저장합니다.'
            : '저장하면 파일을 받는 새 판이 생깁니다. 기존 절차는 연결된 판을 유지합니다.'}
        </p>
      )}
    </div>
  )
}

export default function RequestBody109({
  draft,
  file,
  lockedFile,
  update,
  report,
  issue,
  jsonError,
  attach,
  needsRead,
  addingFile,
  copy,
  route,
  legacy,
  result,
}) {
  const [dialog, open] = useState('')
  const [collapsed, collapse] = useState(false)
  const format = format109(draft.bodyType)
  const rows = draft.bodyItems
  const slots = format === 'json' ? jsonFiles109(rows[0]) : []
  const files = slots.length ? slots : rows.filter((f) => f.type === 'file')
  const origin =
    draft.bodyMode === 'spec' ? 'OpenAPI 명세' : draft.bodyMode === 'manual' ? '직접 지정' : '자동'
  useLayoutEffect(() => {
    if (['body', 'file', 'parts'].includes(issue?.field)) collapse(false)
  }, [issue])
  const close = () => open('')
  function apply(patch) {
    update(patch)
    if (patch.bodyType && format109(patch.bodyType) !== format) attach(undefined)
    close()
  }
  function add(type) {
    try {
      const patch = addBodyItem109(draft, type)
      apply(patch)
      const id = patch.bodyItems.at(-1).id
      requestAnimationFrame(() => {
        const input = document
          .getElementById('bodyField109-' + id)
          ?.querySelector('input:not([hidden]),textarea')
        input?.focus()
        input?.select()
      })
    } catch (e) {
      close()
      report(e.message, e.field)
    }
  }
  function prepare(type) {
    if (draft.bodyMode !== 'auto' && formatFor109(draft, type) !== format) open(type)
    else add(type)
  }
  function change(f, v) {
    const items = rows.map((row) => (row === f ? { ...f, ...v } : row))
    if (format === 'json' && file) {
      // The same path keeps its trial file when a different optional slot is added or removed.
      const selected = new Map(slots.map(({ path }, i) => [JSON.stringify(path), file[i]]))
      const next = jsonFiles109(items[0]).map(({ path }) => selected.get(JSON.stringify(path)))
      attach(next.some(Boolean) ? next : undefined)
    }
    update(bodyPatch109(items, format, draft.bodyMode))
  }
  function remove(f) {
    const patch = removeBodyItem109(draft, f.id)
    apply(patch)
    if (file && f.type === 'file') {
      const next = file.filter((_, i) => i !== files.indexOf(f))
      attach(next.some(Boolean) ? [...next] : undefined)
    }
  }
  function clear(n, count = 1) {
    // Clear only the affected slots before validating replacements. Never leave an
    // old trial file ready to send when the replacement is invalid.
    const next = files.map((_, i) => (i >= n && i < n + count ? undefined : file?.[i]))
    update({})
    attach(next.some(Boolean) ? next : undefined)
    return next
  }
  function move(n) {
    const next = [...file]
    next.splice(n - 1, 2, file[n], file[n - 1])
    update({})
    attach(next)
  }
  async function choose(n, list) {
    if (!list.length) return
    const limit = format === 'binary' ? 1 : 3
    const next = [...clear(n, list.length)]
    try {
      if (slots.length && list.length !== 1) throw Error('항목 하나에 시험 파일 하나를 선택하세요.')
      if (n + list.length > limit)
        throw Error('이 항목부터 최대 ' + (limit - n) + '개의 파일을 선택할 수 있습니다.')
      next.splice(n, list.length, ...list)
      await openOriginals(next.filter(Boolean), ['*'], limit, { forward: true })
      if (next.length > files.length) update(attachFiles109(draft, next.length))
      attach(next)
    } catch (e) {
      report(e.message, 'file')
    }
  }
  function pickFile(row, patch) {
    const i = slots.findIndex(({ path }) => JSON.stringify(path) === row.id)
    if (row.absent || row.value !== null || i < 0)
      return (
        <button type="button" className="pickFile109" onClick={() => patch({ source: 'file' })}>
          파일 위치 복원
        </button>
      )
    if (i >= 3) return <small className="bodyWarning109">파일은 최대 3개입니다.</small>
    const selected = file?.[i]
    const member = row.fileObject ? row.path.slice(0, -1) : row.path
    const parent = JSON.stringify(member.slice(0, -1))
    const count =
      row.fileCount && member.at(-1) === 0
        ? slots.filter(
            ({ path, name_path }) => JSON.stringify(path.slice(0, name_path ? -2 : -1)) === parent,
          ).length
        : 0
    return (
      <div className="jsonFile109">
        <FilePick n={i + 1} selected={selected} pick={(list) => choose(i, list)} binary />
        {count > 0 && row.fileCount.max > row.fileCount.min && (
          <Select109
            label={row.label + ' 파일 개수'}
            value={String(count)}
            onChange={(n) => patch({ fileCount: Number(n) })}
          >
            {[1, 2, 3]
              .filter((n) => n >= row.fileCount.min && n <= row.fileCount.max)
              .map((n) => (
                <option key={n} value={String(n)} disabled={slots.length - count + n > 3}>
                  파일 {n}개
                </option>
              ))}
          </Select109>
        )}
        {row.fileObject && (
          <small>
            {row.savedSlot
              ? '등록한 파일 정보 항목을 함께 보냅니다.'
              : '파일 이름과 형식을 함께 보냅니다.'}
          </small>
        )}
        {selected && (
          <div className="fileActions109">
            <span>{sizeLabel(selected.size)}</span>
            <button type="button" aria-label={selected.name + ' 선택 해제'} onClick={() => clear(i)}>
              선택 해제
            </button>
          </div>
        )}
      </div>
    )
  }
  let fileCount = 0,
    jsonCount = 0,
    textCount = 0
  return (
    <section aria-label="바디" className="composerBody109" data-focus="parts" tabIndex={-1}>
      <h2>
        <button type="button" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
          <Layers3 size={19} />
          바디{!!rows.length && !(format === 'json' && rows[0].specRows) && <b>{rows.length}</b>}
          {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>
      </h2>
      <div className="bodyContent109" hidden={collapsed}>
        {!rows.length && <p>보낼 항목을 추가하세요. 파일과 JSON, 일반값을 한 번에 보낼 수 있습니다.</p>}
        {grouped109(format) && rows.length > 0 && (
          <div className="bodyRow109 rowLabels109" data-format={format}>
            <span>항목 이름</span>
            {format === 'multi' && <span>데이터 형식</span>}
            <span>값</span>
          </div>
        )}
        {rows.map((f) => {
          const n = f.type === 'file' ? ++fileCount : isJson109(f) ? ++jsonCount : ++textCount
          return (
            <BodyItem
              key={f.id}
              {...{ f, n, format, report, jsonError }}
              pickFile={format === 'json' && draft.method === 'POST' ? pickFile : undefined}
              selected={file?.[n - 1]}
              pick={(list) => choose(n - 1, list)}
              clear={() => clear(n - 1)}
              move={() => move(n - 1)}
              change={(v) => change(f, v)}
              remove={() => remove(f)}
              required={lockedFile && ((f.type === 'file' && files.length === 1) || !!slots.length)}
            />
          )
        })}
        {!!files.length && (
          <FileNotice
            binary={format === 'binary'}
            jsonCount={slots.length}
            selected={!!file?.some(Boolean)}
            {...{ needsRead, addingFile, copy, route, legacy, result }}
          />
        )}
        {!slots.length && (
          <div className="addItems109">
            {additions.map(
              ([type, label, Icon]) =>
                (type !== 'file' || draft.method === 'POST') && (
                  <button
                    key={type}
                    type="button"
                    disabled={type === 'file' && files.length >= 3}
                    onClick={() => prepare(type)}
                  >
                    <Icon size={17} />
                    {label}
                    <Plus size={14} />
                  </button>
                ),
            )}
          </div>
        )}
        <div className="formatLine109">
          전송 형식
          <span aria-live="polite">
            {format === 'text' ? draft.textType : format === 'binary' ? draft.fileType : types[format][1]}
            {(format !== 'none' || draft.bodyMode !== 'auto') && <b>{origin}</b>}
          </span>
          <button type="button" aria-label="전송 형식 변경" onClick={() => open('format')}>
            변경
          </button>
        </div>
        {!!dialog && <BodyDialog {...{ draft, lockedFile, dialog, close, add, apply }} />}
      </div>
    </section>
  )
}
