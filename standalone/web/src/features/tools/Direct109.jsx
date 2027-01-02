import { withRegistration } from '../builder/exchange110.js'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Play,
  Check,
  LoaderCircle,
  FileInput,
  Plus,
  X,
  Braces,
  AlertCircle,
  Link2,
  RotateCcw,
  Bookmark,
  CheckCheck,
} from 'lucide-react'
import { Surface } from '../../shared/Controls.jsx'
import { meanings, hasFileInput } from '../../domain/connections/methods.js'
import {
  splitPrefix108,
  blocked108,
  blockText106,
  fieldURL108,
  read108,
  initial109,
  execute109,
  matchRoute,
} from './request109.js'
import { AuthDialog109, ServiceAuth109 } from './Auth109.jsx'
import { ImportDialog } from './Import109.jsx'
import Inspector109 from './Inspector109.jsx'
import { editFileChoices, fileOnlyMapping, receiveFiles113, setResponseRule } from './responseFiles113.js'
import RunPreview109 from './RunPreview109.jsx'
import { Select109, useRoutes109 } from './Token109.jsx'
import RequestBody109 from './RequestBody109.jsx'
import { FileFields114 } from './FileFields114.jsx'
import { withFile109, removeFiles109, format109, isJson109 } from './requestBody109.js'
import { authNames109 } from './headers109.js'
import { headerId109 } from './safe109.js'
import { More109 } from './Fields109.jsx'
import { saveOperation } from './registration.js'
import ApiPlacement from './Placement.jsx'
import Http101, { GroupScope } from './Http101.jsx'
import './direct108.css'
import './universal109.css'
import './composer109.css'
import Editor115 from './Editor115.jsx'
import {
  applyPresentation115,
  changeRequest114,
  changeResponse114,
  requestRows114,
  responseRows114,
  source114,
  sourceOptions114,
} from './registry114.js'
import Registry114 from './Registry114.jsx'
import { jsonMode114, registeredFields114 } from './registry114.js'

const Icon = ({ as: Symbol, size = 17, ...props }) => (
  <Symbol aria-hidden="true" size={size} strokeWidth={1.85} {...props} />
)
const Dropdown = ({ label, value, onChange, children }) => (
  <span className="drop108">
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
    <Icon as={ChevronDown} size={15} />
  </span>
)
function Method({ value, onChange, disabled }) {
  return (
    <div className={'method108 verb' + value}>
      <strong aria-hidden="true">{value}</strong>
      <Icon as={ChevronDown} size={16} />
      <select
        disabled={disabled}
        value={value}
        aria-label="HTTP 요청 방식"
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(meanings).map(([method, [label]]) => (
          <option key={method} value={method}>
            {method} · {label}
          </option>
        ))}
      </select>
    </div>
  )
}
function Address108({ value, ...props }) {
  const field = useRef(null)
  useLayoutEffect(() => {
    const input = field.current
    const resize = () => {
      input.style.height = '0px'
      input.style.height = Math.max(46, Math.min(input.scrollHeight, 136)) + 'px'
      input.style.overflowY = input.scrollHeight > 136 ? 'auto' : 'hidden'
    }
    resize()
    let width = input.clientWidth
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return
      width = input.clientWidth
      resize()
    })
    observer.observe(input)
    return () => observer.disconnect()
  }, [value])
  return (
    <textarea
      rows={1}
      ref={field}
      value={value}
      {...props}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          e.currentTarget.form?.requestSubmit()
        }
      }}
    />
  )
}
function AddressParams({ draft, parsed, update, report, changeURL }) {
  const [append, adding] = useState(false)
  const [key, label] = useState('')
  const [value, type] = useState('')
  function add() {
    try {
      if (!key.trim() || !value.trim()) throw Error('조건 이름과 값을 모두 입력하세요.')
      changeURL(fieldURL108(draft.raw, key.trim(), value.trim(), false, true), key.trim())
      adding(false)
      label('')
      type('')
    } catch (e) {
      report(e.message, 'query')
    }
  }
  return (
    <section className="more108" aria-label="주소 매개변수">
      <div className="paramarea108">
        <div className="inline108">
          <strong>{parsed.entries.some((e) => e.type === 'path') ? '주소 변수' : '조회 조건'}</strong>
          {!append && (
            <button
              className="light108"
              type="button"
              onClick={() => {
                adding(true)
                requestAnimationFrame(() => document.getElementById('key108')?.focus())
              }}
            >
              <Icon as={Plus} size={16} />
              조건 추가
            </button>
          )}
        </div>
        {parsed.entries.map((f) => (
          <div className="param108" key={f.key}>
            <label htmlFor={'p108' + f.key}>
              {f.label}
              {f.key !== f.label && <small>{f.key}</small>}
            </label>
            <input
              id={'p108' + f.key}
              autoComplete="off"
              aria-label={f.label + ' 값'}
              data-focus={'field-' + f.key}
              value={f.value}
              disabled={!!f.omitted115}
              placeholder={
                f.input?.type === 'array'
                  ? 'JSON 배열 [ ]'
                  : f.input?.required === false
                    ? '선택 · 비우면 생략'
                    : '조회할 값'
              }
              onChange={(e) => {
                const value = e.target.value
                if (f.type === 'query' && !f.variable && !f.added) {
                  try {
                    changeURL(fieldURL108(draft.raw, f.key, value), f.key)
                  } catch (err) {
                    report(err.message, 'field-' + f.key)
                  }
                } else update({ fills: { ...draft.fills, [f.key]: value } })
              }}
            />
            {f.added ? (
              <span className="muted108">
                {f.omitted115 ? '전송 안 함' : f.fixed115 ? '고정값' : '작업에서 지정'}
              </span>
            ) : f.type === 'query' ? (
              <>
                <Dropdown
                  label={f.label + ' 사용 방식'}
                  value={f.variable ? 'variable' : 'fixed'}
                  onChange={(val) => {
                    if (val === 'fixed') {
                      const source = fieldURL108(draft.raw, f.key, f.value)
                      changeURL(source, f.key, true)
                    } else update({ variables: [...new Set([...draft.variables, f.key])] })
                  }}
                >
                  <option value="fixed">항상 이 값 사용</option>
                  <option value="variable">작업에서 지정</option>
                </Dropdown>
                <button
                  type="button"
                  className="light108 remove108"
                  aria-label={f.label + ' 조건 삭제'}
                  onClick={() => changeURL(fieldURL108(draft.raw, f.key, '', true), f.key, true)}
                >
                  <Icon as={X} />
                </button>
              </>
            ) : (
              <span className="muted108">경로 변수</span>
            )}
          </div>
        ))}
        {append && (
          <div className="param108 adding108">
            <input
              aria-label="조건 이름"
              data-focus="query"
              id="key108"
              value={key}
              placeholder="예) line"
              onChange={(e) => label(e.target.value)}
            />
            <input
              aria-label="조건 값"
              placeholder="예) A"
              value={value}
              onChange={(e) =>
                blocked108(e.target.value) ? report(blockText106, 'query') : type(e.target.value)
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  add()
                }
              }}
            />
            <button type="button" className="neutral108" onClick={add}>
              주소에 적용
            </button>
            <button
              type="button"
              className="light108 remove108"
              aria-label="조건 추가 취소"
              onClick={() => {
                adding(false)
                report('')
              }}
            >
              <Icon as={X} />
            </button>
          </div>
        )}
        {parsed.entries.some((f) => f.variable) && (
          <p className="detailNote108">
            ‘작업에서 지정’한 값은 이번에만 사용해요. 절차에서 고정값, 직접 입력, 앞선 API 결과를 선택할
            수 있어요.
          </p>
        )}
      </div>
    </section>
  )
}

function InlineSave({ result, current, title, setTitle, onSave, cancel, busy, issue }) {
  const focus = useRef(null)
  useLayoutEffect(() => {
    const field = focus.current
    field?.focus({ preventScroll: true })
    field?.select()
    field?.closest('.save108')?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <form
      className="save108"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
    >
      <label htmlFor="name108">도구 이름</label>
      <input
        id="name108"
        data-focus="name"
        ref={focus}
        maxLength={80}
        placeholder="목록에서 찾을 이름"
        autoComplete="off"
        aria-invalid={issue?.field === 'name'}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <div className="actions108">
        <button className="light108" type="button" onClick={cancel} disabled={busy}>
          취소
        </button>
        <button className="primary108" disabled={busy} type="submit">
          <Icon as={Check} />
          {current ? '변경 저장' : '저장'}
        </button>
      </div>
      {result.file ? (
        <p>첨부한 파일은 저장하지 않아요. 업무를 실행할 때 파일을 선택하세요.</p>
      ) : (
        !!result.op.inputs.length && <p>작업에서 지정할 값은 시험값으로 고정하지 않아요.</p>
      )}
    </form>
  )
}

function RequestSurface({ inline, children, saveAction, ...props }) {
  if (!inline)
    return (
      <Surface api {...props}>
        {children}
        {saveAction}
      </Surface>
    )
  return (
    <div className="toolWorkspaceEditor wb76">
      <div className="app76">
        {children}
        {saveAction}
      </div>
    </div>
  )
}

export default function Direct109(props) {
  const {
    current,
    action,
    request,
    locks,
    catalog,
    bridge,
    onRegistered,
    replaceAction,
    close,
    context,
    confirm,
    saved,
    done,
  } = props
  const store = useRoutes109(bridge)
  const [detailed, detail] = useState(false)
  const [wireChanged, markWire] = useState(false)
  const unified = !detailed
  const [draft, set] = useState(() => props.imported115 || initial109(current, action.method88))
  // Keep Files only in this editor, never in a reusable definition or trial handoff.
  const [file, attach] = useState()
  const [source, openImport] = useState(null)
  const [previous, remember] = useState(null)
  const [pane, setPane] = useState('request')
  const [specEditor, showSpecEditor] = useState(false)
  const [tokenMode, manage] = useState(false)
  const [issue, setIssue] = useState(null)
  const [result, show] = useState(null)
  // Keep received bytes local to this editor, out of saved tools and trial handoffs.
  const [receivedFiles, setReceivedFiles] = useState([])
  const [access, selectAccess] = useState(current?.group_ids || [])
  const [naming, editName] = useState(false)
  const [title, name] = useState(current?.name || props.imported115?.importedName114 || '')
  useLayoutEffect(() => {
    if (props.imported115) locks.dirty = true
  }, [props.imported115, locks])
  const [copyTitle, renameCopy] = useState('')
  const [placement, link] = useState(false)
  const [sending, wait] = useState(false)
  const [generation, reset] = useState(0)
  const root = useRef()
  const busy = request.pending || sending
  const heading = current ? 'HTTP 도구 수정' : 'HTTP 도구 등록'
  let info
  try {
    info = read108(draft)
  } catch {
    info = null
  }
  const route = matchRoute(
    store.routes.filter((r) => !draft.service || r.id === draft.service),
    info,
  )
  const unmanaged = catalog.services.filter(
    (s) => !s.local && !s.managed_route && s.configured && !store.routes.some((r) => r.id === s.id),
  )
  const legacy = !route && unmanaged.find((s) => s.id === draft.service)
  const hasDraft = !!(
    draft.raw ||
    draft.headers.length ||
    draft.bodyItems.length ||
    legacy ||
    draft.query114.length ||
    draft.output114.length ||
    draft.responseFiles?.length ||
    title
  )
  const showAddresses = !route && (unmanaged.length > 0 || (!draft.raw && store.routes.length > 0))
  const post = draft.method === 'POST'
  const fileMode = post && withFile109(draft.bodyType)
  const supportsBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(draft.method)
  const missingFile =
    fileMode &&
    (!file?.length ||
      file.some((f) => !f) ||
      file.length <
        (draft.bodyType === 'jsonfile'
          ? 1 + (draft.moreFiles?.length || 0)
          : draft.bodyItems.filter((f) => f.type === 'file').length))
  const addingFile = fileMode && !!current && !hasFileInput(current)
  const copy =
    addingFile &&
    (current.method !== 'POST' ||
      current.service_id !== (route || legacy)?.id ||
      current.url.split('?')[0] !== info?.origin + info?.path)
  const editing = copy ? null : current
  const toolTitle = copy ? copyTitle : title
  const needsRead = fileMode && !!route && !route.read
  const preview =
    !fileMode &&
    (['DELETE', 'PUT', 'PATCH'].includes(draft.method) || (post && !(route ? route.read : draft.read)))
  const metadataOnly = unified && !!editing && !wireChanged && !result
  const canSave =
    !props.stale115 &&
    (metadataOnly ||
      (result &&
        (result.preview || !result.groups.length || result.fields.length > 0) &&
        (receivedFiles.length && !result.fields.length
          ? fileOnlyMapping(receivedFiles, draft.responseFiles, current?.fields)
          : !result.unmapped)))
  const err = issue?.message || request.error
  const jsonError =
    issue?.field === 'body' &&
    supportsBody &&
    !tokenMode &&
    !done &&
    !naming &&
    format109(draft.bodyType) === 'json' &&
    draft.bodyItems.length === 1 &&
    isJson109(draft.bodyItems[0])
      ? issue.message
      : ''
  const problem = useRef(null)
  useLayoutEffect(() => {
    if (jsonError) {
      const frame = requestAnimationFrame(() => {
        root.current?.querySelector('.jsonRaw109')?.focus({ preventScroll: true })
        root.current?.querySelector('.jsonEditor109 [role="alert"]')?.scrollIntoView({ block: 'center' })
      })
      return () => cancelAnimationFrame(frame)
    }
    if (issue?.field === 'body')
      requestAnimationFrame(() => root.current?.querySelector('.jsonRaw109')?.focus())
    if (issue?.field === 'timeout') {
      requestAnimationFrame(() => root.current?.querySelector('[data-focus="timeout"]')?.focus())
    }
    if (['response', 'parts', 'auth', 'file', 'body', 'query'].includes(issue?.field))
      problem.current?.scrollIntoView({ block: 'nearest' })
    if (issue?.field === 'headers') {
      const target = root.current?.querySelector('.headerRow109 [aria-invalid="true"]') || problem.current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center' })
    }
  }, [issue, jsonError])
  function report(message, field = 'address') {
    setIssue(message ? { message, field } : null)
    request.setError('')
    if (message && field !== 'name') {
      setPane('request')
      show(null)
      editName(false)
    }
  }
  // Renaming an output changes only presentation, never the tested request.
  // Keep the inspector, response files and authorization tied to that trial.
  function renameResponse(change) {
    if (busy || done || naming) return
    set((d) => ({ ...d, ...change }))
    locks.dirty = true
    report('')
  }
  function update(change, trialOnly = false, replace = false) {
    if (busy || done) return
    if (!trialOnly) markWire(true)
    setReceivedFiles([])
    if (
      ('method' in change && change.method !== draft.method) ||
      ('raw' in change && change.raw.split('?')[0] !== draft.raw.split('?')[0])
    ) {
      change = { skippedFiles: [], ...change }
      if (!draft.contract114 || change.method === 'HEAD')
        change = { responseFiles: [], offeredFiles: [], ...change }
      if (change.method === 'HEAD') change = { output114: [], contract114: false, ...change }
    }
    setPane('request')
    if (change.method && change.method !== 'POST' && fileMode && !change.bodyType)
      change = { ...removeFiles109(draft), ...change }
    if (
      ['raw', 'method', 'service'].some((key) => key in change && change[key] !== draft[key]) ||
      (change.bodyType &&
        (!withFile109(change.bodyType) || (change.bodyType === 'binary' && file?.length > 1)))
    ) {
      attach(undefined)
    }
    set((d) => (replace ? change : editFileChoices(d, change)))
    locks.dirty = true
    show(null)
    editName(false)
    report('')
  }
  function selectResponseFile(rule, checked) {
    if (busy || naming || done) return
    markWire(true)
    const responseFiles = setResponseRule(draft.responseFiles, rule, checked)
    if (responseFiles.length > 12) return
    locks.dirty = true
    set((d) =>
      editFileChoices(d, {
        offeredFiles: d.offeredFiles?.length ? d.offeredFiles : d.responseFiles,
        responseFiles,
      }),
    )
  }
  function changeURL(text, key, clear = false) {
    const { raw, method } = splitPrefix108(text)
    if (blocked108(text)) {
      if (file) attach(null)
      return report(blockText106)
    }
    if (hasFileInput(current) && method && method !== 'POST') {
      attach(null)
      return report('파일 도구에는 POST 주소를 입력하세요.')
    }
    const patch = { raw, ...(method ? { method } : {}) }
    if (!key) {
      // The schema's separate query rows survive edits to the address. Discard trial
      // values when changing the destination, keeping only intentional constants.
      const urlKeys = new URLSearchParams(raw.split('?')[1] || '')
      const variables = draft.variables.filter((k) => urlKeys.has(k))
      const fills = Object.fromEntries(
        Object.entries(draft.fills).filter(([k]) => draft.queryMode115?.[k] === 'fixed'),
      )
      Object.assign(patch, { variables, fills, read: false, service: legacy?.id || '' })
    } else if (clear) {
      const fills = { ...draft.fills }
      delete fills[key]
      patch.fills = fills
      patch.variables = draft.variables.filter((k) => k !== key)
    }
    update(patch)
  }
  async function choose(id) {
    if (busy) return
    const chosen = store.routes.find((r) => r.id === id)
    if (!chosen) {
      update({ service: id, read: false })
      return
    }
    if (
      locks.dirty &&
      hasDraft &&
      !(await confirm(
        '다른 요청으로 바꿀까요?',
        '작성 중인 요청만 초기화합니다. 등록한 토큰은 유지됩니다.',
        '바꾸기',
      ))
    )
      return
    const next = initial109()
    if (chosen)
      Object.assign(next, {
        raw: chosen.origin + chosen.path,
        method: chosen.method,
        service: id,
        read: chosen.read,
      })

    manage(false)
    reset((i) => i + 1)
    update({ responseFiles: [], offeredFiles: [], skippedFiles: [], ...next })
    locks.dirty = false
  }
  function secureHeader(key) {
    if (route?.kind === 'none' || legacy) {
      report(
        legacy
          ? '이 서비스의 인증은 서버 연결 설정에서 관리하세요.'
          : '이 주소는 인증 없이 허용되어 있습니다. 운영자가 인증을 쓰는 연결로 변경해야 합니다.',
        'headers',
      )
      return
    }
    toggleToken(
      route?.ready && route.kind === 'service'
        ? { header: key, personal: true }
        : { header: key, legacyEditor: true },
    )
  }
  function toggleToken(options = {}) {
    const invalidField = root.current?.querySelector(
      ':is(.bodyValue109,.specValue109) [aria-invalid="true"]',
    )
    if (invalidField) {
      invalidField.focus()
      return
    }
    if (!info) {
      report('토큰을 연결할 API 주소를 먼저 입력하거나 허용된 요청을 선택하세요.')
      root.current?.querySelector('.address108')?.focus()
      return
    }
    // A handoff carries the name only. Never copy a value from a public field.
    manage(options)
    report('')
    show(null)
    editName(false)
  }
  function run() {
    if (busy || done || tokenMode || locks.pending || (fileMode && (missingFile || needsRead))) return
    if (info && !route && !legacy) {
      if (unmanaged.length && !store.can_grant) {
        report('사용할 연결 서비스를 선택하세요.', 'auth')
      } else toggleToken({})
      return
    }
    if (route && !route.ready) {
      toggleToken({})
      return
    }
    if (route?.kind === 'service' && route.personal_ready === false) {
      toggleToken({ personal: true })
      return
    }
    const invalidField = root.current?.querySelector(
      ':is(.bodyValue109,.specValue109) [aria-invalid="true"]',
    )
    if (invalidField) {
      invalidField.focus()
      report('표시된 입력값을 확인하세요.', invalidField.dataset.focus)
      return
    }
    request.run(async () => {
      setPane('request')
      show(null)
      setReceivedFiles([])
      editName(false)
      report('')
      try {
        const got = await execute109(draft, editing, route, legacy, bridge, catalog, file)
        const files = got.inspection?.files || []
        if (files.length && !got.preview) {
          const { received, responseFiles } = receiveFiles113(draft, files)
          setReceivedFiles(received)
          set((d) => ({ ...d, responseFiles }))
          got.inspection = { ...got.inspection }
          delete got.inspection.files
          if (!got.fields.length && fileOnlyMapping(received, responseFiles, current?.fields)) {
            got.emptyMessage = ''
            got.unmapped = false
          }
        }
        show(got)
        setPane(got.preview ? 'request' : 'json')
        if (file && route && !route.file_read) store.reload()
        if (copy && !copyTitle) renameCopy(current.name.slice(0, 74) + ' · 파일')
        if (!current && !title) name(got.op.name)
        requestAnimationFrame(() =>
          root.current?.querySelector('.inspector109')?.scrollIntoView({ block: 'nearest' }),
        )
      } catch (e) {
        report(e.message, e.field || 'response')
        if (file && e.field === 'file') attach(null)
        if (e.code === 'api_auth_required' || e.code === 'api_service_unconfigured') store.reload()
      }
    })
  }
  async function storeTool() {
    if (!toolTitle.trim()) return report('도구 이름을 입력하세요.', 'name')
    if (blocked108(toolTitle)) return report(blockText106, 'name')
    if (!canSave || busy || done) return
    request.run(async () => {
      const api = metadataOnly
        ? { ...editing, name: toolTitle.trim(), group_ids: access }
        : {
            ...result.op,
            fields: registeredFields114(draft, result),
            ...(draft.contract114 &&
              !editing &&
              !draft.output114.some((f) => f.path.includes('[]')) && { result_path: '' }),
            ...(draft.responseFiles?.length ||
            editing?.response_files?.length ||
            result.op.response_files?.length
              ? { response_files: draft.responseFiles || [] }
              : {}),
            ...(editing?.id ? { id: editing.id } : {}),
            group_ids: access,
            name: toolTitle.trim(),
            purpose: editing?.purpose || toolTitle.trim(),
          }
      const registered = await saveOperation({
        api: applyPresentation115(api, draft, info, result),
        current: editing,
        bridge,
        confirm,
        reviewed: unified,
      })
      if (!registered) return
      attach(undefined)
      setReceivedFiles([])
      locks.dirty = false
      saved(registered)
      editName(false)
      report('')
      requestAnimationFrame(() => root.current?.querySelector('.savedTitle108')?.focus())
    })
  }
  function callLink() {
    if (onRegistered && (!result || result.file)) return onRegistered(done, false)
    if (onRegistered)
      return onRegistered(
        done,
        false,
        withRegistration(
          {
            id: done.id,
            version: done.version,
            args: result.values,
            rows: result.rows,
          },
          result,
        ),
      )
    link((v) => !v)
    requestAnimationFrame(() =>
      root.current?.querySelector('.place87')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  function tokenPending(v) {
    locks.pending = v
    wait(v)
  }
  const returnToDirect = () => {
    showSpecEditor(false)
    request.setError('')
  }
  if (specEditor)
    return (
      <Http101
        {...props}
        returnToDirect={returnToDirect}
        connections={store}
        onTokenPending={tokenPending}
        tokenBusy={sending}
        action={{ ...action, import109: true }}
      />
    )
  async function importDraft115(next) {
    try {
      const old = initial109(current)
      if (current && (old.method !== next.method || old.raw.split('?')[0] !== next.raw.split('?')[0])) {
        openImport(null)
        if (!props.newFromSpec)
          report('다른 API는 새 도구에서 불러오세요. 저장된 도구와 작성 중인 설정은 유지됩니다.', 'name')
        else if (
          await confirm(
            '새 도구로 열까요?',
            '주소나 요청 방식이 다릅니다. 지금 도구는 저장한 판을 유지하고 작성 중인 수정과 시험값은 지웁니다.',
            '새 도구로 열기',
          )
        )
          props.newFromSpec(next)
        return
      }
      if (
        (current || locks.dirty) &&
        !(await confirm(
          '명세를 다시 불러올까요?',
          current
            ? '키와 형식이 같은 항목은 표시 이름과 사용 방식을 유지합니다. 나머지는 불러온 명세로 변경하고 시험값과 파일을 지웁니다.'
            : '작성 중인 요청과 시험 파일을 불러온 명세로 교체합니다.',
          '불러오기',
        ))
      )
        return
      if (current) {
        if (draft.method === next.method && draft.raw.split('?')[0] === next.raw.split('?')[0]) {
          next = { ...mergeSpec115(next, draft, info), service: draft.service, timeout: draft.timeout }
        } else next = mergeSpec115(next, old, read108(old))
        next.importedName114 = toolTitle
      }
      remember(hasDraft ? { draft, title } : null)
      replaceDraft(next)
    } catch (e) {
      openImport(null)
      report(e.message, 'name')
    }
  }
  function replaceDraft(next) {
    reset((i) => i + 1)
    attach(undefined)
    update(
      {
        ...initial109(),
        responseFiles: [],
        offeredFiles: next.responseFiles || [],
        skippedFiles: [],
        queryMode115: {},
        ...next,
      },
      false,
      true,
    )
    openImport(null)
    name(next.importedName114 || '')
  }
  const auth = {
    route,
    legacy,
    info,
    store,
    bridge,
    done,
    toggleToken,
    onPending: tokenPending,
    serviceHint: draft.serviceHint,
    personalHints: draft.personalHints,
    personalBearer: draft.personalBearer,
    ordinaryNames: draft.headers
      .map((h) => h.key.trim())
      .filter((k) => k && headerId109(k) !== headerId109(tokenMode?.header || '')),
  }
  const exit = () => {
    if (!busy) close()
  }
  // Both entry points reserve the same footer outside the scrollable editor.
  // Keep the action visible without sending a request on a save click.
  const saveHint = busy
    ? '확인 중입니다.'
    : canSave
      ? ''
      : tokenMode
        ? '인증 설정을 완료하세요.'
        : !info
          ? 'API 경로를 입력하세요.'
          : result
            ? '저장할 응답 항목이나 파일을 선택하세요.'
            : needsRead
              ? '파일 시험 전송을 위한 조회 권한을 확인하세요.'
              : fileMode
                ? missingFile
                  ? '시험 파일을 첨부한 뒤 파일 시험 전송을 해주세요.'
                  : '파일 시험 전송 후 저장할 수 있어요.'
                : preview
                  ? '미리보기에서 요청을 확인한 뒤 저장하세요.'
                  : '시험 호출에 성공하면 저장할 수 있어요.'
  const saveAction = !done && !naming && (
    <div className="finish108 saveBar114">
      <span id="saveHint114" role="status">
        {saveHint}
      </span>
      <button
        type="button"
        className="btn primary"
        aria-describedby={saveHint ? 'saveHint114' : undefined}
        disabled={!canSave || busy || !!tokenMode}
        onClick={() => {
          report('')
          editName(true)
        }}
      >
        <Icon as={Bookmark} />
        {copy ? '새 도구로 저장' : current ? '수정 내용 저장' : '도구로 저장'}
      </button>
    </div>
  )

  const credentials = (
    <>
      {' '}
      {tokenMode && info ? (
        <AuthDialog109
          key={route?.id || info.method + ' ' + info.origin + info.path}
          {...auth}
          mode={tokenMode}
          cancel={() => manage(false)}
          finish={(next) => {
            if (
              tokenMode.header &&
              authNames109(next).some((h) => headerId109(h) === headerId109(tokenMode.header))
            ) {
              set((d) => ({
                ...d,
                headers: d.headers.filter(
                  (h) => headerId109(h.key.trim()) !== headerId109(tokenMode.header),
                ),
              }))
            }
            manage(false)
            report('')
          }}
        />
      ) : (
        <div id="tokenArea109" hidden />
      )}
    </>
  )
  const importDialog = (
    <>
      {' '}
      {source !== null && (
        <ImportDialog
          initial={source}
          unified={unified}
          close={() => openImport(null)}
          advanced={() => {
            openImport(null)
            if (fileMode) {
              attach(undefined)
              update({})
            }
            showSpecEditor(true)
          }}
          apply={
            unified
              ? importDraft115
              : (next) => {
                  remember(hasDraft ? { draft, title } : null)
                  replaceDraft(next)
                }
          }
        />
      )}
    </>
  )
  const inspector = (
    <Inspector109
      {...{
        draft,
        info,
        file,
        route,
        result,
        pane,
        setPane,
        update,
        issue,
        selectResponseFile,
      }}
      receivedFiles={result ? receivedFiles : []}
      locked={naming || busy}
      onChange={show}
    />
  )
  const service = (
    <>
      {' '}
      <ServiceAuth109 {...auth} />
      {post && legacy && !fileMode && (
        <label className="protect108">
          <input
            type="checkbox"
            checked={draft.read}
            onChange={(e) => update({ read: e.target.checked })}
          />
          운영자가 허용한 조회용 POST로 시험
        </label>
      )}
    </>
  )
  const addresses = (
    <Select109
      label="허용된 API 주소 선택"
      value={legacy?.id || ''}
      disabled={busy || tokenMode}
      onChange={choose}
    >
      <option value="">허용 주소 선택</option>
      {store.routes.map((r) => (
        <option key={r.id} value={r.id}>
          {r.method} {r.path} · {r.name || new URL(r.origin).host}
        </option>
      ))}
      {unmanaged.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </Select109>
  )
  if (unified && !done) {
    const setTitle = (value) => {
      if (blocked108(value)) return report(blockText106, 'name')
      locks.dirty = true
      if (copy) renameCopy(value)
      else name(value)
      report('')
    }
    function resetCurrent() {
      const old = initial109(current)
      set(old)
      name(current.name)
      manage(false)
      selectAccess(current.group_ids || [])
      show(null)
      attach(undefined)
      setReceivedFiles([])
      remember(null)
      markWire(false)
      reset((i) => i + 1)
      report('')
      locks.dirty = false
    }
    return (
      <RequestSurface
        inline={props.inline}
        register={onRegistered ? exit : undefined}
        title={heading}
        back={exit}
      >
        <section ref={root} aria-label="주소로 호출" className="unified115">
          <Editor115
            key={generation}
            {...{
              current,
              copy,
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
              busy: busy || !!tokenMode || store.pending,
              toolTitle,
              setTitle,
              report,
              err: err || store.error,
              setPane,
              changeURL,
              openImport,
              storeTool,
              run,
              inspector,
              resetCurrent,
              wireChanged,
              locks,
              confirm,
              stale: props.stale115,
              advanced: () => detail(true),
              changeMethod: (method) => {
                update({ method, read: false, service: legacy?.id || '' })
                reset((i) => i + 1)
              },
              serviceRequired:
                !!info &&
                ((!route && !legacy) || (route && (!route.ready || route.personal_ready === false))),
              explain: result && !canSave ? saveHint : null,
              restoreImport: previous
                ? () => {
                    replaceDraft(previous.draft)
                    name(previous.title)
                    remember(null)
                  }
                : null,
              accessChanged:
                !!current &&
                ((current.group_ids?.length || 0) !== access.length ||
                  access.some((id) => !current.group_ids?.includes(id))),
              groups: <GroupScope {...{ groups: props.groups, access, selectAccess, locks }} />,
              settings: (
                <>
                  {showAddresses && addresses}
                  {service}
                  <More109 {...{ auth, draft, route, secureHeader, update, issue }} />
                </>
              ),
              dialogs: (
                <>
                  {credentials}
                  {importDialog}
                </>
              ),
            }}
          />
        </section>
      </RequestSurface>
    )
  }
  return (
    <RequestSurface
      inline={props.inline}
      saveAction={saveAction}
      register={onRegistered ? exit : undefined}
      title={heading}
      back={exit}
    >
      <section
        aria-label="주소로 호출"
        ref={root}
        className={'direct108 direct109' + (result ? ' got108' : '') + (tokenMode ? ' expanded108' : '')}
      >
        <div className="wrap108">
          {importDialog}
          {detailed && !done && (
            <button
              className="btn"
              type="button"
              disabled={busy || !!tokenMode}
              onClick={() => {
                detail(false)
                editName(false)
              }}
            >
              항목 편집으로 돌아가기
            </button>
          )}
          <div className="titleLine108">
            <h1 tabIndex={-1} className={props.inline && current ? 'sr108' : 'title106'}>
              {heading}
            </h1>
            {!current && !done && (
              <button
                type="button"
                disabled={busy || !!tokenMode}
                className="neutral108 openSpec109"
                title="OpenAPI 파일 열기 또는 붙여넣기"
                onClick={() => openImport('')}
              >
                <Icon as={FileInput} />
                OpenAPI 불러오기
              </button>
            )}
            {!tokenMode && !done && !naming && (
              <RunPreview109
                {...{ draft, route, legacy, info, busy, report }}
                previewHost={props.previewHost}
              />
            )}
            {!current && !done && (
              <>
                {previous && (
                  <button
                    type="button"
                    className="light108"
                    disabled={busy || !!tokenMode}
                    onClick={() => {
                      replaceDraft(previous.draft)
                      name(previous.title)
                      remember(null)
                    }}
                  >
                    가져오기 취소
                  </button>
                )}
                <div className="pick109">
                  {showAddresses && addresses}
                  {hasDraft && !props.inline && (
                    <button
                      type="button"
                      className="light108"
                      disabled={busy || !!tokenMode}
                      onClick={async () => {
                        if (
                          !locks.dirty ||
                          (await confirm(
                            '새 요청을 작성할까요?',
                            '현재 입력과 시험 파일을 지웁니다. 등록한 연결은 유지합니다.',
                            '새로 작성',
                          ))
                        ) {
                          remember(null)
                          replaceDraft(initial109())
                          locks.dirty = false
                        }
                      }}
                    >
                      새로 작성
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <form
            className="request108 composer109"
            noValidate
            autoComplete="off"
            aria-label="API 요청"
            onSubmit={(e) => {
              e.preventDefault()
              // Enter in a text input must never submit a file.
              if (!fileMode && !e.target.querySelector('dialog[open]')) run()
            }}
          >
            <fieldset disabled={busy || !!done}>
              <div className="bar108">
                <label className="registryName114">
                  API 이름
                  <input
                    type="text"
                    autoComplete="off"
                    maxLength={80}
                    aria-label="API 이름"
                    value={toolTitle}
                    placeholder="API 이름 입력"
                    disabled={!!tokenMode || naming}
                    onChange={(e) => {
                      if (blocked108(e.target.value)) return report(blockText106, 'name')
                      locks.dirty = true
                      if (copy) renameCopy(e.target.value)
                      else name(e.target.value)
                    }}
                  />
                </label>
                <div className="entry108">
                  <span className="addressHead114" aria-hidden="true">
                    요청 방식
                  </span>
                  <span className="addressHead114" aria-hidden="true">
                    API 경로
                  </span>
                  <Method
                    value={draft.method}
                    disabled={tokenMode || hasFileInput(current)}
                    onChange={(method) => {
                      update({ method, read: false, service: legacy?.id || '' })
                      reset((i) => i + 1)
                    }}
                  />
                  <Address108
                    inputMode="url"
                    className="address108"
                    data-focus="address"
                    aria-label="HTTP 전체 주소"
                    aria-invalid={issue?.field === 'address'}
                    placeholder="API 주소를 붙여넣으세요"
                    autoCapitalize="off"
                    spellCheck="false"
                    disabled={tokenMode}
                    value={draft.raw}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData('text')
                      if (!current && /(?:^|[{\s,])["']?openapi["']?\s*:/im.test(text)) {
                        e.preventDefault()
                        openImport(text)
                      }
                    }}
                    onChange={(e) => changeURL(e.target.value)}
                  />
                </div>
                {!done && (
                  <button
                    type={fileMode ? 'button' : 'submit'}
                    onClick={fileMode ? run : undefined}
                    aria-describedby={fileMode && !tokenMode ? 'fileNotice109' : undefined}
                    className={'call108 ' + (result ? 'neutral108' : 'primary108')}
                    disabled={
                      busy || tokenMode || store.pending || (fileMode && (missingFile || needsRead))
                    }
                  >
                    <Icon
                      as={busy ? LoaderCircle : preview ? Braces : result ? RotateCcw : Play}
                      className={busy ? 'spin108' : ''}
                    />
                    {busy
                      ? '확인 중'
                      : fileMode
                        ? '파일 시험 전송'
                        : preview
                          ? '미리보기'
                          : result
                            ? '다시 호출'
                            : '시험 호출'}
                  </button>
                )}
              </div>
              {credentials}
              {!tokenMode && store.error && (
                <p className="problem108" role="alert">
                  {store.error}
                </p>
              )}
              {err && !naming && !jsonError && (
                <p ref={problem} role="alert" className="problem108">
                  <Icon as={AlertCircle} />
                  {err}
                </p>
              )}
            </fieldset>
            {!tokenMode && !done && (
              <div className="composeGrid109">
                <Registry114
                  key={'contract' + generation}
                  {...{ draft, info, result, update, attach, renameResponse }}
                  title={toolTitle}
                  busy={busy || naming}
                  bodyMode={jsonMode114(draft)}
                  jsonError={jsonError}
                />
                <h2 className="trialHead114">시험값 및 호출 설정</h2>
                <fieldset className="composeInputs109" disabled={busy} key={generation}>
                  {service}
                  {info &&
                    (info.entries.length > 0 || draft.raw.includes('?') || draft.method === 'GET') && (
                      <AddressParams {...{ draft, parsed: info, update, report, changeURL }} />
                    )}
                  <More109 {...{ auth, draft, route, secureHeader, update, issue }} />
                  {supportsBody && (
                    <RequestBody109
                      {...{
                        draft,
                        info,
                        issue,
                        jsonError,
                        report,
                        update,
                        file,
                        attach,
                        needsRead,
                        addingFile,
                        copy,
                        route,
                        legacy,
                        result,
                        lockedFile: hasFileInput(current),
                      }}
                    />
                  )}
                  <FileFields114 key={draft.method} {...{ draft, update, attach }} />
                </fieldset>
                {inspector}
              </div>
            )}
          </form>
          <div role="status" className="sr108">
            {busy
              ? '확인 중'
              : result?.preview
                ? '요청 미리보기'
                : result
                  ? '응답 ' + result.rows.length + '건'
                  : ''}
          </div>
          {(done || (result && naming)) && (
            <div className="toolSave109">
              {naming && (
                <>
                  <GroupScope {...{ groups: props.groups, access, selectAccess, locks }} />
                  <InlineSave
                    {...{ result, current: editing, title: toolTitle, busy, issue }}
                    setTitle={(value) => {
                      if (blocked108(value)) return report(blockText106, 'name')
                      locks.dirty = true
                      if (copy) renameCopy(value)
                      else name(value)
                      report('')
                    }}
                    onSave={storeTool}
                    cancel={() => {
                      editName(false)
                      report('')
                    }}
                  />
                  {err && (
                    <p role="alert" className="problem108">
                      <Icon as={AlertCircle} />
                      {err}
                    </p>
                  )}
                </>
              )}
              {done && (
                <div className="saved108">
                  <div className="savedTitle108" tabIndex={-1} data-focus="saved" role="status">
                    <Icon as={CheckCheck} size={20} />
                    <span>
                      <b>{done.name}</b> 저장됨
                    </span>
                  </div>
                  <div className="actions108">
                    <button type="button" className="light108" onClick={close}>
                      {onRegistered ? '작업으로 돌아가기' : '도구 보기'}
                    </button>
                    <button
                      type="button"
                      className="primary108"
                      onClick={callLink}
                      aria-expanded={onRegistered ? undefined : placement}
                    >
                      <Icon as={Link2} />
                      {onRegistered ? '이 작업에 연결' : '업무 절차에 연결'}
                    </button>
                  </div>
                </div>
              )}
              {done && placement && (
                <div className="box108 place108 read87">
                  <ApiPlacement
                    {...{
                      item: done,
                      bridge,
                      context,
                      onRegistered,
                      replaceAction,
                      close,
                      testing: true,
                      args: !result || result.file ? undefined : result.values,
                      rows: !result || result.file ? undefined : result.rows,
                      registration: !result || result.file ? undefined : result,
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </RequestSurface>
  )
}

// Schema refresh keeps the original wire identity. Never match by a display name.
function mergeSpec115(next, draft, info) {
  for (const out of [false, true]) {
    const old = out ? responseRows114(draft) : requestRows114(draft, info)
    for (const r of old) {
      const sync = (patch) => {
        const list = out ? responseRows114(next) : requestRows114(next, read108(next))
        const item = list.find(
          (t) =>
            t.key === r.key &&
            t.location === r.location &&
            t.type === r.type &&
            !!t.array === !!r.array &&
            !!t.file === !!r.file,
        )
        if (!item) return
        if (patch.source && !sourceOptions114(item).includes(patch.source)) return
        if ('value' in patch && source114(item) !== 'fixed') return
        next = {
          ...next,
          ...(out ? changeResponse114(list, item, patch) : changeRequest114(next, list, item, patch)),
        }
      }
      if (out) {
        sync({ include: r.include !== false, label: r.label })
        continue
      }
      if (!r.file) sync({ source: source114(r) })
      if (source114(r) === 'fixed' && r.value !== undefined) sync({ value: r.value })
      if (r.label && !r.groupedFile) sync({ label: r.label })
    }
  }
  return next
}
