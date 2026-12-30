import { withRegistration } from '../builder/exchange110.js'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Play,
  Check,
  LoaderCircle,
  SlidersHorizontal,
  FileInput,
  Plus,
  X,
  Braces,
  AlertCircle,
  FileUp,
  Link2,
  RotateCcw,
  Bookmark,
  CheckCheck,
} from 'lucide-react'
import { Surface } from '../../shared/Controls.jsx'
import { meanings, hasFileInput } from '../../domain/connections/methods.js'
import { openOriginals } from '../../shared/files.js'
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
import RunPreview109 from './RunPreview109.jsx'
import { Select109, ConnectionStatus, useRoutes109 } from './Token109.jsx'
import RequestBody109, { FileNotice109 } from './RequestBody109.jsx'
import { withFile109, attachFiles109, removeFiles109 } from './requestBody109.js'
import { authNames109 } from './headers109.js'
import { headerId109 } from './safe109.js'
import { More109, QuickInputs109, Timeout109 } from './Fields109.jsx'
import { Report109 } from './Report109.jsx'
import { saveOperation } from './registration.js'
import ApiPlacement from './Placement.jsx'
import Http101, { GroupScope } from './Http101.jsx'
import './direct108.css'
import './universal109.css'
import './composer109.css'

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
function Details({ draft, parsed, update, report, changeURL }) {
  const [append, adding] = useState(false)
  const [key, label] = useState('')
  const [value, type] = useState('')
  function add() {
    try {
      if (!key.trim() || !value.trim()) throw Error('조건 이름과 값을 모두 입력하세요.')
      changeURL(fieldURL108(draft.raw, key.trim(), value.trim(), false, true))
      adding(false)
      label('')
      type('')
    } catch (e) {
      report(e.message, 'query')
    }
  }
  return (
    <div className="more108" id="more108">
      <div className="paramarea108">
        <div className="inline108">
          <strong>조회 조건</strong>
          {parsed && !append && (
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
        {parsed?.entries.map((f) => (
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
              placeholder="조회할 값"
              onChange={(e) => {
                const value = e.target.value
                if (f.type === 'query' && !f.variable) {
                  try {
                    changeURL(fieldURL108(draft.raw, f.key, value), f.key)
                  } catch (err) {
                    report(err.message, 'field-' + f.key)
                  }
                } else update({ fills: { ...draft.fills, [f.key]: value } })
              }}
            />
            {f.type === 'query' ? (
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
              <span className="muted108">작업에서 지정</span>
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
        {parsed?.entries.some((f) => f.variable) && (
          <p className="detailNote108">
            ‘작업에서 지정’한 값은 이번에만 사용해요. 절차에서 고정값, 직접 입력, 앞선 API 결과를 선택할
            수 있어요.
          </p>
        )}
      </div>
      <Timeout109 {...{ draft, update }} />
    </div>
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
  const [draft, set] = useState(() => initial109(current, action.method88))
  // Keep Files only in this editor, never in a reusable definition or trial handoff.
  const [file, attach] = useState()
  const [source, openImport] = useState(null)
  const [previous, remember] = useState(null)
  const [reply, setReply] = useState(false)
  const picker = useRef(null)
  const [mode, legacyMode] = useState('')
  const [details, expand] = useState(false)
  const [tokenMode, manage] = useState(false)
  const [issue, setIssue] = useState(null)
  const [result, show] = useState(null)
  const [access, selectAccess] = useState(current?.group_ids || [])
  const [naming, editName] = useState(false)
  const [title, name] = useState(current?.name || '')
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
  const route = matchRoute(store.routes, info)
  const unmanaged = catalog.services.filter(
    (s) => !s.local && !s.managed_route && s.configured && !store.routes.some((r) => r.id === s.id),
  )
  const legacy = !route && unmanaged.find((s) => s.id === draft.service)
  const post = draft.method === 'POST'
  const fileMode = post && withFile109(draft.bodyType)
  const supportsBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(draft.method)
  const missingFile =
    fileMode &&
    (!file?.length ||
      file.some((f) => !f) ||
      file.length < draft.bodyItems.filter((f) => f.type === 'file').length)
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
  const canSave =
    result && !result.unmapped && (result.preview || !result.groups.length || result.fields.length > 0)
  const err = issue?.message || request.error
  const problem = useRef(null)
  useLayoutEffect(() => {
    if (issue?.field === 'body')
      requestAnimationFrame(() => root.current?.querySelector('.jsonRaw109')?.focus())
    if (['response', 'parts', 'auth', 'file', 'body'].includes(issue?.field))
      problem.current?.scrollIntoView({ block: 'nearest' })
    if (issue?.field === 'headers') {
      const target = root.current?.querySelector('.headerRow109 [aria-invalid="true"]') || problem.current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center' })
    }
  }, [issue])
  function report(message, field = 'address') {
    setIssue(message ? { message, field } : null)
    request.setError('')
    if (message && field !== 'name') {
      show(null)
      editName(false)
    }
  }
  function update(change) {
    if (busy || done) return
    setReply(false)
    if (change.method && change.method !== 'POST' && fileMode && !change.bodyType)
      change = { ...removeFiles109(draft), ...change }
    if (
      ['raw', 'method', 'service'].some((key) => key in change && change[key] !== draft[key]) ||
      (change.bodyType &&
        (!withFile109(change.bodyType) || (change.bodyType === 'binary' && file?.length > 1)))
    ) {
      attach(undefined)
    }
    set((d) => ({ ...d, ...change }))
    locks.dirty = true
    show(null)
    editName(false)
    report('')
  }
  async function pickFile(event) {
    const chosen = Array.from(event.target.files || [])
    event.target.value = ''
    if (!chosen.length || busy || done) return
    const binary = draft.bodyType === 'binary'
    update(attachFiles109(draft, chosen.length))
    // A failed replacement cannot silently reuse the old file or switch to a normal POST.
    attach(null)
    try {
      await openOriginals(chosen, ['*'], binary ? 1 : 3, { forward: true })
      attach(chosen)
    } catch (e) {
      report(e.message, 'file')
    }
  }
  function reorder(i) {
    const next = [...file]
    next.splice(i - 1, 2, file[i], file[i - 1])
    attach(next)
    update({})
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
    if (!key) Object.assign(patch, { variables: [], fills: {}, read: false, service: legacy?.id || '' })
    else if (clear) {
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
    if (hasFileInput(current) && chosen && (chosen.method !== 'POST' || !chosen.read)) {
      report('파일을 받을 조회 전용 POST 주소를 선택하세요.', 'auth')
      return
    }
    if (!chosen && !route) {
      update({ service: id, read: false })
      return
    }
    if (
      locks.dirty &&
      draft.raw &&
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
    else if (id) next.service = id
    manage(false)
    reset((i) => i + 1)
    expand(false)
    update(next)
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
    const invalidField = root.current?.querySelector('.bodyValue109 [aria-invalid="true"]')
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
        expand(true)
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
    const invalidField = root.current?.querySelector('.bodyValue109 [aria-invalid="true"]')
    if (invalidField) {
      invalidField.focus()
      report('표시된 입력값을 확인하세요.', invalidField.dataset.focus)
      return
    }
    request.run(async () => {
      show(null)
      editName(false)
      report('')
      try {
        const got = await execute109(draft, editing, route, legacy, bridge, catalog, file)
        show(got)
        setReply(!got.preview)
        if (file && route && !route.file_read) store.reload()
        expand(false)
        if (copy && !copyTitle) renameCopy(current.name.slice(0, 74) + ' · 파일')
        if (!current && !title) name(got.op.name)
        requestAnimationFrame(() =>
          root.current?.querySelector('.inspector109')?.scrollIntoView({ block: 'nearest' }),
        )
      } catch (e) {
        report(e.message, e.field || 'response')
        if (file && e.field === 'file') attach(null)
        if (['query', 'timeout'].includes(e.field) || e.field?.startsWith('field-')) expand(true)
        if (e.code === 'api_auth_required' || e.code === 'api_service_unconfigured') store.reload()
      }
    })
  }
  async function storeTool() {
    if (!toolTitle.trim()) return report('도구 이름을 입력하세요.', 'name')
    if (blocked108(toolTitle)) return report(blockText106, 'name')
    if (!canSave || busy || done) return
    request.run(async () => {
      const api = {
        ...result.op,
        ...(editing?.id ? { id: editing.id } : {}),
        group_ids: access,
        name: toolTitle.trim(),
        purpose: editing?.purpose || toolTitle.trim(),
      }
      const registered = await saveOperation({ api, current: editing, bridge, confirm })
      if (!registered) return
      attach(undefined)
      locks.dirty = false
      saved(registered)
      editName(false)
      report('')
      requestAnimationFrame(() => root.current?.querySelector('.savedTitle108')?.focus())
    })
  }
  function callLink() {
    if (onRegistered && result.file) return onRegistered(done, false)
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
  const changeMode = (next) => {
    if (fileMode) {
      attach(undefined)
      update({})
    }
    legacyMode(next)
  }
  const returnToDirect = () => {
    legacyMode('')
    request.setError('')
  }
  if (mode)
    return (
      <Http101
        {...props}
        returnToDirect={returnToDirect}
        connections={store}
        onTokenPending={tokenPending}
        tokenBusy={sending}
        action={{ ...action, import109: mode === 'spec' }}
      />
    )
  function replaceDraft(next) {
    reset((i) => i + 1)
    attach(undefined)
    expand(!!next.raw.includes('?') || next.raw.includes('{'))
    update(next)
    openImport(null)
    name('')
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
  return (
    <Surface api register={onRegistered ? exit : undefined} title={heading} back={exit}>
      <section
        aria-label="주소로 호출"
        ref={root}
        className={
          'direct108 direct109' + (result ? ' got108' : '') + (details || tokenMode ? ' expanded108' : '')
        }
      >
        <div className="wrap108">
          {source !== null && (
            <ImportDialog
              initial={source}
              close={() => openImport(null)}
              advanced={() => {
                openImport(null)
                changeMode('spec')
              }}
              apply={(next) => {
                remember({ draft, title })
                replaceDraft(next)
              }}
            />
          )}
          <div className="titleLine108">
            <h1 tabIndex={-1} className="title106">
              {heading}
            </h1>
            {!current && !done && (
              <>
                <button
                  type="button"
                  disabled={busy || !!tokenMode}
                  className="neutral108 openSpec109"
                  onClick={() => openImport('')}
                >
                  <Icon as={FileInput} />
                  OpenAPI 붙여넣기
                </button>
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
                  {(store.routes.length > 0 || unmanaged.length > 0) && (
                    <Select109
                      label="허용된 API 주소 선택"
                      value={route?.id || legacy?.id || ''}
                      disabled={busy || tokenMode}
                      onChange={choose}
                    >
                      <option value="">허용 주소 선택</option>
                      {store.routes
                        .filter((r) => !hasFileInput(current) || (r.method === 'POST' && r.read))
                        .map((r) => (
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
                  )}
                  {draft.raw && (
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
                  <button
                    className="light108"
                    type="button"
                    disabled={busy || tokenMode}
                    onClick={() => changeMode('advanced')}
                  >
                    상세 등록
                  </button>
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
                <div className="entry108">
                  <Method
                    value={draft.method}
                    disabled={tokenMode || hasFileInput(current)}
                    onChange={(method) => {
                      update({ method, read: false, service: legacy?.id || '' })
                      expand(false)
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
              {!tokenMode && (
                <div className="under108">
                  <ConnectionStatus
                    {...{
                      route,
                      legacy,
                      done,
                      open: tokenMode,
                      toggle: () => toggleToken({ legacyEditor: true }),
                    }}
                    editPersonal={() => toggleToken({ personal: true, legacyEditor: true })}
                    canGrant={info && !store.pending ? !!store.can_grant : undefined}
                  />
                  <div className="right109">
                    {post && route && !fileMode && (
                      <span className="summary109">
                        {route.read ? '조회용 POST' : '변경 요청 · 미리보기만'}
                      </span>
                    )}

                    {post && draft.bodyType !== 'text' && !done && (
                      <>
                        <input
                          ref={picker}
                          type="file"
                          hidden
                          multiple={draft.bodyType !== 'binary'}
                          aria-label="첨부할 파일"
                          onChange={pickFile}
                        />
                        <button
                          type="button"
                          className="light108 attach109"
                          onClick={() => picker.current.click()}
                          title={
                            draft.bodyType === 'binary'
                              ? '파일 한 개 · 최대 30 MB'
                              : '파일 최대 3개 · 파일당 30 MB, 합계 60 MB'
                          }
                        >
                          <Icon as={FileUp} />
                          {file ? '파일 바꾸기' : '파일 첨부'}
                        </button>
                      </>
                    )}
                    {!done && (
                      <button
                        type="button"
                        className="light108 settings108"
                        aria-expanded={details && !tokenMode}
                        aria-controls="more108"
                        disabled={tokenMode}
                        onClick={() => {
                          const invalidField = root.current?.querySelector(
                            '.bodyValue109 [aria-invalid="true"]',
                          )
                          if (invalidField) invalidField.focus()
                          else expand(!details)
                        }}
                      >
                        <Icon as={SlidersHorizontal} />
                        요청 설정
                        <Icon as={ChevronDown} />
                      </button>
                    )}
                  </div>
                </div>
              )}
              {fileMode && !tokenMode && !done && (
                <div className="fileTrial109" id="fileNotice109">
                  <div className="line109">
                    <div role="status">
                      <FileNotice109 {...{ draft, file, reorder }} />
                    </div>
                    {(file || !hasFileInput(current)) && (
                      <button
                        type="button"
                        className="light108"
                        onClick={() => {
                          attach(undefined)
                          update(hasFileInput(current) ? {} : removeFiles109(draft))
                        }}
                      >
                        <Icon as={X} size={16} />
                        첨부 해제
                      </button>
                    )}
                  </div>
                  {file && (
                    <p className="hint109">
                      {result?.file
                        ? '시험에 사용한 원본은 도구에 저장되지 않아요.'
                        : needsRead
                          ? '변경 요청에는 파일을 보낼 수 없어요. 조회 전용 POST 주소를 선택하세요.'
                          : legacy || route?.file_read
                            ? '시험 시 위 주소로 원본 파일을 전송합니다.'
                            : '시험 시 위 주소로 원본을 전송합니다. 성공하면 이 연결에 권한이 있는 사용자도 같은 주소로 파일을 보낼 수 있어요.'}
                    </p>
                  )}
                  {addingFile && file && (
                    <p className="hint109">
                      {copy
                        ? '기존 도구는 유지하고 파일을 받는 새 도구로 저장합니다.'
                        : '저장하면 파일을 받는 새 판이 생깁니다. 기존 절차는 연결된 판을 유지합니다.'}
                    </p>
                  )}
                </div>
              )}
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
              {!tokenMode && !details && !done && <QuickInputs109 {...{ draft, info, update }} />}
              {!tokenMode && details && !done ? (
                <div>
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
                  <Details
                    key={generation}
                    {...{ route, secureHeader }}
                    {...{
                      draft,
                      parsed: info,
                      update,
                      issue,
                      report,
                      changeURL,
                      file,
                      lockedFile: hasFileInput(current),
                    }}
                  />
                </div>
              ) : (
                <div id="more108" hidden />
              )}
              {!tokenMode && store.error && (
                <p className="problem108" role="alert">
                  {store.error}
                </p>
              )}
              {err && !naming && (
                <p ref={problem} role="alert" className="problem108">
                  <Icon as={AlertCircle} />
                  {err}
                </p>
              )}
            </fieldset>
            {!tokenMode && !done && (
              <div className="composeGrid109">
                <fieldset className="composeInputs109" disabled={busy} key={generation}>
                  <ServiceAuth109 {...auth} />
                  <More109 {...{ auth, draft, route, secureHeader, update, issue }} />
                  {supportsBody ? (
                    <RequestBody109
                      {...{
                        draft,
                        info,
                        issue,
                        report,
                        update,
                        file,
                        attach,
                        lockedFile: hasFileInput(current),
                      }}
                    />
                  ) : (
                    <div className="getBody109">
                      <h2>바디</h2>
                      <p>
                        {draft.method} 요청은 주소와 헤더로 보냅니다. 파일이나 바디가 필요하면 명세에서
                        POST 등 요청 방식을 확인하세요.
                      </p>
                    </div>
                  )}
                </fieldset>
                <Inspector109 {...{ draft, info, file, route, result, reply, setReply }} />
              </div>
            )}
          </form>
          {!tokenMode && !done && !result && (
            <RunPreview109 {...{ draft, route, legacy, info, busy, report }} />
          )}
          <div role="status" className="sr108">
            {busy
              ? '확인 중'
              : result?.preview
                ? '요청 미리보기'
                : result
                  ? '응답 ' + result.rows.length + '건'
                  : ''}
          </div>
          {result && (
            <section className="report108" aria-label="호출 결과">
              <div className="box108 response108">
                <Report109
                  result={result}
                  locked={!!done || naming}
                  report={report}
                  onChange={(next) => {
                    show(next)
                    report('')
                  }}
                />
                {result.preview && (
                  <p className="hint109">
                    외부에 전송하지 않았습니다. 변경 요청은 업무 절차에서 승인을 거쳐 실행하세요.
                  </p>
                )}
              </div>
              {canSave && !done && !naming && (
                <div className="finish108">
                  <span className="muted108">
                    {result.file
                      ? '업무를 수행할 때 파일을 새로 선택합니다.'
                      : result.op.inputs.length
                        ? '실행할 때 지정할 값 ' + result.op.inputs.length + '개'
                        : info?.entries?.length
                          ? '주소의 조회 조건을 그대로 사용해요.'
                          : ''}
                  </span>
                  <button
                    type="button"
                    className="primary108"
                    onClick={() => {
                      report('')
                      editName(true)
                    }}
                  >
                    <Icon as={Bookmark} />
                    {copy ? '새 도구로 저장' : current ? '수정 내용 저장' : '도구로 저장'}
                  </button>
                </div>
              )}
              {naming && (
                <>
                  <GroupScope {...{ groups: props.groups, access, selectAccess, locks }} />
                  <InlineSave
                    {...{ result, current: editing, title: toolTitle, busy, issue }}
                    setTitle={(value) => {
                      if (blocked108(value)) return report(blockText106, 'name')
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
                      args: result.file ? undefined : result.values,
                      rows: result.file ? undefined : result.rows,
                      registration: result.file ? undefined : result,
                    }}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </section>
    </Surface>
  )
}
