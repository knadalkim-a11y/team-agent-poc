import { useEffect, useState, useRef } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Eye,
  FileInput,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Workflow as Nodes,
  Settings2,
  Undo2,
  ChevronDown,
  Save,
  Info,
  GitBranch,
} from 'lucide-react'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import { meanings, hasFileInput } from '../../domain/connections/methods.js'
import { openOriginals, encodeFile } from '../../shared/files.js'
import { changeRequest114, changeResponse114, changeIncludes115, source114 } from './registry114.js'
import { format109, attachFiles109, jsonFiles109 } from './bodyDraft109.js'
import { BodyDialog } from './RequestBody109.jsx'
import { Preview, canView } from './ResponseFiles113.jsx'
import Panel115 from './Panel115.jsx'
import TaskPreview115 from './TaskPreview115.jsx'
import { review115, describe115 } from './editor115.js'
import { initial109, read108 } from './request109.js'
import { transfer115 } from './transport115.js'
import './editor115.css'
function Overview({ selected, show }) {
  const names = (list) => list.map((r) => r.label || '이름 미입력').join(' · ') || '없음'
  return (
    <button className="u5-overview" data-work-preview onClick={show} title="업무 절차 미리보기">
      <span className="u5-ov-title">
        <Nodes size={17} />
        업무 절차
      </span>
      <span className="u5-ov-list">
        <strong>입력 {selected.inputs.length}</strong>
        <span>{names(selected.inputs)}</span>
      </span>
      <ArrowRight size={16} />
      <span className="u5-ov-list">
        <strong>산출물 {selected.outputs.length}</strong>
        <span>{names(selected.outputs)}</span>
      </span>
      <span className="u5-ov-action">
        <Eye size={16} />
        미리보기
      </span>
    </button>
  )
}
function starting(current) {
  const draft = initial109(current)
  let info
  try {
    info = read108(draft)
  } catch {
    info = null
  }
  return { draft, rows: describe115(draft, info) }
}
function SaveReview({
  current,
  title,
  setTitle,
  close,
  onSave,
  diff,
  groups,
  able,
  error,
  busy,
  wireChanged,
  accessChanged,
}) {
  return (
    <Modal
      title={current ? current.version + 1 + '판으로 저장할까요?' : '도구로 저장'}
      close={close}
      className="review115"
    >
      <div className="reviewBody115">
        {current ? (
          <>
            <div className="revision115">
              <b>{current.name}</b>
              <span>
                {current.version}판 <ArrowRight size={14} />
                {current.version + 1}판
              </span>
            </div>
            <p>
              <Info size={17} />
              <span>
                새로 연결하는 작업은 {current.version + 1}판을 사용합니다. 기존 작업은 연결된 판을 계속
                사용합니다.{accessChanged && ' 그룹 권한 변경은 즉시 적용됩니다.'}
              </span>
            </p>
            <div className="changes115">
              <h3>
                <GitBranch size={16} />
                변경 사항 {diff.length > 0 && <span className="count115">{diff.length}건</span>}
              </h3>
              {diff.length ? (
                diff.map(([key, a, b], i) => (
                  <div className="difference115" key={i}>
                    <b>{key}</b>
                    <span>{a}</span>
                    <ArrowRight size={15} />
                    <strong>{b}</strong>
                  </div>
                ))
              ) : (
                <small>요청 세부 설정과 사용 범위를 확인하세요.</small>
              )}
            </div>
          </>
        ) : (
          <label>
            도구 이름
            <input
              autoComplete="off"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        {groups}
        <small>
          {current && !wireChanged && !accessChanged
            ? '표시 설정만 바뀌어 다시 시험할 필요가 없습니다.'
            : '시험값과 파일은 저장하지 않습니다. 고정값은 저장되어 호출할 때마다 전송됩니다.'}
        </small>
        {error && <p role="alert">{error}</p>}
        <div className="reviewActions115">
          <button className="btn" disabled={busy} onClick={close}>
            취소
          </button>
          <button
            data-confirm-save
            className="btn primary"
            disabled={!title.trim() || busy || !able}
            onClick={onSave}
          >
            <Save size={16} />
            {current ? '새 판 저장' : '저장'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default function Editor115({
  current,
  copy,
  stale,
  draft,
  info,
  result,
  file,
  receivedFiles,
  update,
  renameResponse,
  attach,
  canSave,
  saveHint,
  supportsBody,
  fileMode,
  missingFile,
  needsRead,
  preview,
  busy,
  toolTitle,
  setTitle,
  report,
  err,
  setPane,
  changeURL,
  changeMethod,
  openImport,
  storeTool,
  run,
  groups,
  accessChanged,
  advanced,
  settings,
  inspector,
  dialogs,
  resetCurrent,
  wireChanged,
  serviceRequired,
  locks,
  confirm,
  explain,
  restoreImport,
}) {
  const [dialog, open] = useState(null)
  const [warning, warn] = useState('')
  const [focus, go] = useState(null)
  const [checking, check] = useState(false)
  const [origin] = useState(() => starting(current))
  const [waiting, setWaiting] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const view = describe115(draft, info, result, receivedFiles)
  const { request, response, selected, problems, error } = view
  const changes = current
    ? review115(origin.rows, view, origin.draft, draft, current.name, toolTitle)
    : []
  if (accessChanged) changes.push(['사용 범위', '기존 그룹', '변경된 그룹'])
  const mode = format109(draft.bodyType)
  const close = () => open(null)
  const disabled = busy || waiting
  const message = warning || err || error
  const able =
    !stale && canSave && !disabled && !error && !!(!current || copy || changes.length || wireChanged)
  const raw = (out) => {
    setPane(out ? 'json' : 'request')
    open('raw')
  }
  const format = () => open('format')
  const isUpload = (r) => r.file && source114(r) !== 'omit'
  function slot(row) {
    const list = request.filter(isUpload)
    let index = 0
    for (const item of list) {
      const count = item.field?.fileCount
        ? jsonFiles109(draft.bodyItems[0]).filter(({ path }) => path[0] === item.field.path[0]).length
        : 1
      if (item === row) return { index, count, files: file?.slice(index, index + count) || [] }
      index += count
    }
    return { index, files: [] }
  }
  async function pick(row, index, items) {
    if (!items.length || disabled) return
    const limit = mode === 'binary' ? 1 : 3
    const next = Array.from(file || [])
    const count = slot(row).count || 1
    for (let i = 0; i < count; i++) next[index + i] = undefined
    attach(next.some(Boolean) ? [...next] : undefined)
    update({}, true)
    warn('')
    try {
      if (index + items.length > limit) throw Error('파일은 최대 ' + limit + '개까지 보낼 수 있습니다.')
      if ((mode === 'json' || request.filter(isUpload).length > 1) && items.length > count)
        throw Error('명세에 맞게 시험 파일을 선택하세요.')
      items.forEach((item, i) => {
        next[index + i] = item
      })
      setWaiting(true)
      await openOriginals(next.filter(Boolean), ['*'], limit, { forward: true })
      if (!alive.current) return
      if (mode === 'multi' && next.length > request.filter(isUpload).length)
        update(attachFiles109(draft, next.length))
      attach(Array.from(next))
    } catch (e) {
      warn(e.message)
    } finally {
      if (alive.current) setWaiting(false)
    }
  }
  async function viewUpload(f) {
    const meta = { name: f.name, size: f.size, media_type: f.type }
    if (!canView(meta)) {
      open({ meta })
      return
    }
    try {
      open({ preview: { ...meta, base64: await encodeFile(f) } })
    } catch {
      warn('파일을 읽을 수 없습니다.')
    }
  }
  const d = { ...draft, mode, supportsBody, advanced, slot, pick, viewUpload, raw }
  function patch(r, p, out = false) {
    if (disabled) return false
    try {
      const partial = out ? changeResponse114(response, r, p) : changeRequest114(draft, request, r, p)
      if (!out && (r?.file || p.file) && !('label' in p)) attach(undefined)
      const presentation = r && Object.keys(p).every((k) => k === 'label' || k === 'include')
      const trialOnly = !out && 'value' in p && source114(r) !== 'fixed'
      if (presentation) renameResponse(partial)
      else update(partial, trialOnly)
      warn('')
      return true
    } catch (e) {
      warn(e.message)
      return false
    }
  }
  function bulk(rows, include) {
    try {
      renameResponse(changeIncludes115(response, rows, include))
      warn('')
    } catch (e) {
      warn(e.message)
    }
  }
  function review() {
    if (!able) return
    check(true)
    if (problems.size) {
      const [r] = problems.keys()
      const out = response.includes(r)
      go({ out, index: (out ? response : request).indexOf(r), target: 'label' })
      warn('표시 이름을 확인하세요.')
      return
    }
    open('save')
  }
  function test() {
    warn('')
    if (missingFile) {
      warn('시험에 사용할 파일을 선택하세요.')
      return
    }
    if (needsRead) {
      open('settings')
      return
    }
    run()
  }
  useEffect(() => {
    if (result) go({ out: true })
  }, [!!result])
  const saveName = copy ? '새 도구로 저장' : current ? '수정 내용 저장' : '도구로 저장'
  return (
    <div className="editor115">
      <div className="u3 u5">
        <div className="u3-page" inert={disabled}>
          <div className="u3-controls">
            <div className="u3-top">
              <label className="u3-title" title="API 이름 수정">
                <span aria-hidden="true">{toolTitle || 'API 이름 입력'}</span>
                <input
                  size="1"
                  maxLength={80}
                  autoComplete="off"
                  aria-label="API 이름"
                  placeholder="API 이름 입력"
                  value={toolTitle}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Pencil size={16} />
              </label>
              <button
                className="u3-open"
                aria-label="OpenAPI 불러오기"
                title="OpenAPI 불러오기"
                onClick={() => openImport('')}
              >
                <FileInput size={16} />
                <span>OpenAPI 불러오기</span>
              </button>
              <i />
              {restoreImport && (
                <button className="link115" onClick={restoreImport}>
                  가져오기 취소
                </button>
              )}
              {current && locks.dirty && !stale && (
                <button
                  className="link115"
                  aria-label="수정 취소"
                  title="수정 취소"
                  onClick={async () => {
                    if (
                      await confirm(
                        '수정한 내용을 취소할까요?',
                        '저장한 설정으로 돌아가고 시험 내용은 지웁니다.',
                        '되돌리기',
                      )
                    )
                      resetCurrent()
                  }}
                >
                  <Undo2 size={15} />
                  <span>수정 취소</span>
                </button>
              )}
              <button
                className="link115"
                aria-label="상세 요청 설정"
                title="상세 요청 설정"
                onClick={advanced}
              >
                <Settings2 size={16} />
                <span>상세 요청 설정</span>
              </button>
              <div className="u3-actions">
                <button data-run className={able ? '' : 'primary'} onClick={test}>
                  {result ? <RefreshCw size={16} /> : <Play size={16} />}
                  {busy
                    ? '처리 중'
                    : fileMode
                      ? '파일 시험 전송'
                      : preview
                        ? '미리보기'
                        : result
                          ? '다시 호출'
                          : '시험 호출'}
                </button>
                <button
                  data-save
                  className={able ? 'primary' : ''}
                  onClick={review}
                  title={saveHint || saveName}
                  disabled={!able}
                >
                  <Bookmark size={16} />
                  {saveName}
                </button>
              </div>
            </div>
            <div className="u3-bar">
              <div className="u3-location">
                <select
                  aria-label="HTTP 요청 방식"
                  value={draft.method}
                  data-method={draft.method}
                  disabled={hasFileInput(current)}
                  onChange={(e) => changeMethod(e.target.value)}
                >
                  {Object.keys(meanings).map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input
                  data-url
                  autoComplete="off"
                  spellCheck="false"
                  inputMode="url"
                  aria-label="HTTP 전체 주소"
                  value={draft.raw}
                  placeholder="https://api.example.com"
                  onChange={(e) => changeURL(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text')
                    if (/(?:^|[{\s,])["']?openapi["']?\s*:/im.test(text)) {
                      e.preventDefault()
                      openImport(text)
                    }
                  }}
                />
              </div>
              <button className="u3-settings" title="인증 및 헤더" onClick={() => open('settings')}>
                <ShieldCheck size={17} />
                <span>인증 및 헤더</span>
              </button>
            </div>
          </div>
          {message ? (
            <div className="u3-error" role="alert">
              <AlertCircle size={16} />
              {message}
            </div>
          ) : (
            (serviceRequired ||
              copy ||
              (current && wireChanged && !result) ||
              result?.unmapped ||
              result?.preview ||
              explain) && (
              <div className="notice115" role="status">
                <AlertCircle size={16} />
                <span>
                  {serviceRequired
                    ? '인증 및 헤더에서 이 주소의 연결과 인증 방법을 확인하세요.'
                    : copy
                      ? '기존 도구는 유지하고 별도 도구로 저장합니다.'
                      : result?.preview
                        ? '변경 요청은 전송하지 않고 미리보기만 확인합니다.'
                        : result?.unmapped
                          ? '응답 원문 보기에서 결과 항목을 선택하세요.'
                          : explain || saveHint}
                </span>
              </div>
            )
          )}
          <div className="u3-columns">
            {[false, true].map((out) => (
              <Panel115
                key={String(out)}
                {...{
                  d,
                  out,
                  rows: out ? response : request,
                  tested: result,
                  open,
                  update: patch,
                  bulk,
                  focus,
                  format,
                  raw,
                  problems: checking ? problems : new Map(),
                  addRow: (o) => patch(null, {}, o),
                }}
              />
            ))}
          </div>
          <Overview selected={selected} show={() => open('task')} />
        </div>
      </div>
      <div className="direct108 direct109 dialogs115">
        <div className="wrap108">
          {dialog === 'task' && (
            <Modal title="업무 절차 미리보기" close={close} large className="taskModal115">
              <div className="u5-card">
                <TaskPreview115 name={toolTitle} {...selected} />
              </div>
              <p>작업에는 선택한 입력과 산출물의 표시 이름만 보입니다. 고정값은 자동으로 전송됩니다.</p>
            </Modal>
          )}
          {dialog === 'save' && (
            <SaveReview
              {...{
                current: copy ? null : current,
                title: toolTitle,
                setTitle,
                close: () => !busy && close(),
                busy,
                groups,
                able,
                error: err,
                diff: changes,
                wireChanged,
                accessChanged,
                onSave: storeTool,
              }}
            />
          )}
          {dialog === 'settings' && (
            <Modal title="인증 및 헤더" close={close} className="settings115">
              <div className="composeInputs109">
                {settings}
                {current && groups}
              </div>
            </Modal>
          )}
          {dialog === 'raw' && (
            <Modal title="요청 및 응답 원문" large close={close} className="raw115">
              {inspector}
            </Modal>
          )}
          {dialog === 'format' && (
            <BodyDialog
              draft={draft}
              lockedFile={hasFileInput(current)}
              dialog="format"
              close={close}
              apply={(p) => {
                try {
                  update(transfer115(draft, p, request))
                  attach(undefined)
                  warn('')
                } catch (e) {
                  warn(e.message)
                }
                close()
              }}
            />
          )}
          {dialog?.preview && <Preview file={dialog.preview} close={close} />}
          {dialog?.meta && (
            <Modal title="시험 파일 정보" close={close}>
              <b>{dialog.meta.name}</b>
              <p>
                {dialog.meta.media_type} · {dialog.meta.size} bytes
              </p>
            </Modal>
          )}
          {dialogs}
        </div>
      </div>
    </div>
  )
}
