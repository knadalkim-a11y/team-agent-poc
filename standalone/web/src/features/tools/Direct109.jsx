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
import { meanings } from '../../domain/connections/methods.js'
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
import { TokenEditor, Select109, ConnectionStatus, useRoutes109 } from './Token109.jsx'
import { Body109, More109, QuickInputs109 } from './Fields109.jsx'
import { Report109 } from './Report109.jsx'
import { saveOperation } from './registration.js'
import ApiPlacement from './Placement.jsx'
import Http101, { GroupScope } from './Http101.jsx'
import './direct108.css'
import './universal109.css'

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
function Details({ draft, parsed, update, issue, report, changeURL, file }) {
  const [append, adding] = useState(false)
  const [key, label] = useState('')
  const [value, type] = useState('')
  const method = draft.method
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
      {['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && (
        <Body109 {...{ draft, info: parsed, issue, report, update }} />
      )}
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
      <More109 {...{ draft, info: parsed, issue, report, update }} />
      {file && (
        <div className="fileRow108">
          <button className="light108" type="button" onClick={file}>
            <Icon as={FileUp} />
            파일 API 등록
          </button>
        </div>
      )}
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
      {!!result.op.inputs.length && <p>작업에서 지정할 값은 시험값으로 고정하지 않아요.</p>}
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
  const [mode, legacyMode] = useState('')
  const [details, expand] = useState(false)
  const [tokenMode, manage] = useState(false)
  const [issue, setIssue] = useState(null)
  const [result, show] = useState(null)
  const [access, selectAccess] = useState(current?.group_ids || [])
  const [naming, editName] = useState(false)
  const [title, name] = useState(current?.name || '')
  const [placement, link] = useState(false)
  const [sending, wait] = useState(false)
  const [generation, reset] = useState(0)
  const root = useRef()
  const busy = request.pending || sending
  const heading = current ? '도구 수정' : '도구 등록'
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
  const preview =
    ['DELETE', 'PUT', 'PATCH'].includes(draft.method) || (post && !(route ? route.read : draft.read))
  const canSave =
    result && !result.unmapped && (result.preview || !result.groups.length || result.fields.length > 0)
  const err = issue?.message || request.error
  const problem = useRef(null)
  useLayoutEffect(() => {
    if (issue?.field === 'response') problem.current?.scrollIntoView({ block: 'nearest' })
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
    set((d) => ({ ...d, ...change }))
    locks.dirty = true
    show(null)
    editName(false)
    report('')
  }
  function changeURL(text, key, clear = false) {
    const { raw, method } = splitPrefix108(text)
    if (blocked108(text)) return report(blockText106)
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
  function toggleToken() {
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
    manage((v) => !v)
    report('')
    show(null)
    editName(false)
  }
  function run() {
    if (busy || done || tokenMode || locks.pending) return
    if (info && !route && !legacy) {
      if (unmanaged.length && !store.can_grant) {
        report('사용할 연결 서비스를 선택하세요.', 'auth')
        expand(true)
      } else manage(true)
      return
    }
    if (route && !route.ready) {
      manage(true)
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
        const got = await execute109(draft, current, route, legacy, bridge, catalog)
        show(got)
        expand(false)
        if (!current && !title) name(got.op.name)
        requestAnimationFrame(() =>
          root.current?.querySelector('.response108')?.scrollIntoView({ block: 'nearest' }),
        )
      } catch (e) {
        report(e.message, e.field || 'response')
        if (e.field && e.field !== 'address') expand(true)
        if (e.code === 'api_auth_required' || e.code === 'api_service_unconfigured') store.reload()
      }
    })
  }
  async function storeTool() {
    if (!title.trim()) return report('도구 이름을 입력하세요.', 'name')
    if (blocked108(title)) return report(blockText106, 'name')
    if (!canSave || busy || done) return
    request.run(async () => {
      const api = {
        ...result.op,
        ...(current?.id ? { id: current.id } : {}),
        group_ids: access,
        name: title.trim(),
        purpose: current?.purpose || title.trim(),
      }
      const registered = await saveOperation({ api, current, bridge, confirm })
      if (!registered) return
      locks.dirty = false
      saved(registered)
      editName(false)
      report('')
      requestAnimationFrame(() => root.current?.querySelector('.savedTitle108')?.focus())
    })
  }
  function callLink() {
    if (onRegistered)
      return onRegistered(done, false, {
        id: done.id,
        version: done.version,
        args: result.values,
        rows: result.rows,
      })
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
          <div className="titleLine108">
            <h1 tabIndex={-1} className="title106">
              {heading}
            </h1>
            {!current && !done && (
              <div className="pick109">
                {(store.routes.length > 0 || unmanaged.length > 0) && (
                  <Select109
                    label="허용된 API 주소 선택"
                    value={route?.id || legacy?.id || ''}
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
                )}
                <button
                  className="light108 import108"
                  title="명세 붙여넣기 또는 OpenAPI 파일 열기"
                  type="button"
                  disabled={busy || tokenMode}
                  onClick={() => legacyMode('spec')}
                >
                  <Icon as={FileInput} />
                  명세 붙여넣기
                </button>
                <button
                  className="light108"
                  type="button"
                  disabled={busy || tokenMode}
                  onClick={() => legacyMode('advanced')}
                >
                  상세 등록
                </button>
              </div>
            )}
          </div>
          <form
            className="box108 request108"
            noValidate
            autoComplete="off"
            aria-label="API 요청"
            onSubmit={(e) => {
              e.preventDefault()
              run()
            }}
          >
            <fieldset disabled={busy || !!done}>
              <div className="bar108">
                <div className="entry108">
                  <Method
                    value={draft.method}
                    disabled={tokenMode}
                    onChange={(method) => {
                      update({ method, read: false, service: legacy?.id || '' })
                      expand(['POST', 'PATCH', 'PUT'].includes(method))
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
                    onChange={(e) => changeURL(e.target.value)}
                  />
                </div>
                {!done && (
                  <button
                    type="submit"
                    className={'call108 ' + (result ? 'neutral108' : 'primary108')}
                    disabled={busy || tokenMode || store.pending}
                  >
                    <Icon
                      as={busy ? LoaderCircle : preview ? Braces : result ? RotateCcw : Play}
                      className={busy ? 'spin108' : ''}
                    />
                    {busy ? '확인 중' : preview ? '미리보기' : result ? '다시 호출' : '시험 호출'}
                  </button>
                )}
              </div>
              {!tokenMode && (
                <div className="under108">
                  <ConnectionStatus
                    {...{ route, legacy, done, open: tokenMode, toggle: toggleToken }}
                    canGrant={info && !store.pending ? !!store.can_grant : undefined}
                  />
                  <div className="right109">
                    {post && route && (
                      <span className="summary109">
                        {route.read ? '조회용 POST' : '변경 요청 · 미리보기만'}
                      </span>
                    )}
                    {draft.body.trim() && !tokenMode && <span className="summary109">JSON 본문</span>}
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
              {tokenMode && info ? (
                <TokenEditor
                  key={route?.id || info.method + ' ' + info.origin + info.path}
                  route={route || info}
                  {...{ store, bridge, onPending: tokenPending }}
                  cancel={() => manage(false)}
                  finish={(next) => {
                    manage(false)
                    report('')
                    if (next.ready && post && !draft.body.trim()) expand(true)
                  }}
                />
              ) : (
                <div id="tokenArea109" hidden />
              )}
              {!tokenMode && !details && !done && <QuickInputs109 {...{ draft, info, update, report }} />}
              {!tokenMode && details && !done ? (
                <div>
                  {post && legacy && (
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
                    {...{ draft, parsed: info, update, issue, report, changeURL }}
                    file={
                      !current
                        ? () =>
                            props.file({
                              name: title,
                              service_id: legacy?.id,
                              group_ids: access,
                              url: info?.path || '',
                            })
                        : null
                    }
                  />
                </div>
              ) : (
                <div id="more108" hidden />
              )}
              {!tokenMode && !details && post && route?.read && !draft.body.trim() && (
                <button type="button" className="light108" onClick={() => expand(true)}>
                  <Icon as={Braces} />
                  요청 예시 JSON 붙여넣기
                </button>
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
                    {result.op.inputs.length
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
                    {current ? '수정 내용 저장' : '도구로 저장'}
                  </button>
                </div>
              )}
              {naming && (
                <>
                  <GroupScope {...{ groups: props.groups, access, selectAccess, locks }} />
                  <InlineSave
                    {...{ result, current, title, busy, issue }}
                    setTitle={(value) => {
                      if (blocked108(value)) return report(blockText106, 'name')
                      name(value)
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
                      args: result.values,
                      rows: result.rows,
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
