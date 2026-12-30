import { createRef, useEffect, useState, useRef } from 'react'
import {
  LockOpen,
  ChevronDown,
  KeyRound,
  ShieldCheck,
  TriangleAlert,
  X,
  Plus,
  Eye,
  EyeOff,
} from 'lucide-react'
import { blocked108, headerId109, reservedHeader109, validHeaderName109 } from './safe109.js'
import './credentialHeaders109.css'

export const schemes = {
  bearer: 'Bearer Token',
  basic: 'Basic · 계정과 API 토큰',
  apikey: 'API Key · 헤더',
  raw: 'Authorization · 직접 입력',
}
export const personalTypes = { portal: '포털 토큰', api: '개인 API 키', bearer: 'Bearer 토큰' }
export const profile109 = (route, name) =>
  Object.hasOwn(route?.personal_profiles || {}, name) ? route.personal_profiles[name] : 'api'
export function Select109({ label, value, onChange, children, ...rest }) {
  return (
    <span className="select109">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
        {children}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  )
}

export function useRoutes109(bridge) {
  const [store, set] = useState({ routes: [], pending: true })
  const [rev, reload] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    bridge
      .call('connections', undefined, ctrl.signal)
      .then((r) => {
        if (!ctrl.signal.aborted) set(r)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) set({ routes: [], error: e.message })
      })
    return () => ctrl.abort()
  }, [bridge, rev])
  return {
    ...store,
    reload: () => reload((n) => n + 1),
    save: (route) =>
      set((s) => ({
        ...s,
        routes: s.routes.some((r) => r.id === route.id)
          ? s.routes.map((r) => (r.id === route.id ? route : r))
          : [...s.routes, route],
      })),
  }
}

export function ConnectionStatus({ route, open, toggle, editPersonal, done, legacy, canGrant }) {
  const needsGrant = !route && !legacy && canGrant != null
  const linked = route?.ready && route.kind !== 'none'
  return (
    <div className="identity109">
      {linked ? <ShieldCheck aria-hidden="true" size={17} /> : <KeyRound aria-hidden="true" size={17} />}
      <span
        className={
          route?.personal_ready === false
            ? 'required109'
            : linked
              ? 'stReady'
              : (needsGrant && !canGrant) || (route && !route.ready)
                ? 'required109'
                : ''
        }
      >
        {needsGrant && !canGrant
          ? '관리자 확인 필요'
          : route?.personal_ready === false
            ? '개인 인증 헤더 필요'
            : linked
              ? '토큰 연결됨'
              : route && !route.ready
                ? '인증 필요'
                : legacy?.credential_scope
                  ? '서버 인증 사용'
                  : '인증 없음'}
      </span>
      {!done && route?.kind !== 'none' && !legacy && (
        <button
          type="button"
          className="light108 connect109"
          aria-expanded={open}
          aria-controls="tokenArea109"
          onClick={toggle}
        >
          {linked ? (
            '연결 관리'
          ) : (
            <>
              <Plus size={15} />
              {needsGrant && !canGrant ? '호출 허용 안내' : '토큰 등록'}
            </>
          )}
        </button>
      )}
      {!done &&
        editPersonal &&
        linked &&
        route.kind === 'service' &&
        !!route.personal_headers?.length && (
          <button
            type="button"
            className="light108 connect109"
            onClick={editPersonal}
            aria-controls="tokenArea109"
          >
            내 인증 헤더
          </button>
        )}
      {linked && (
        <small className="scheme109">
          {route.name} · {route.kind === 'service' ? '서비스 공용' : '내 계정'} ·{' '}
          {route.scheme === 'bearer' ? 'Bearer' : schemes[route.scheme]}
          {route.scheme === 'apikey' && ' · ' + route.header}
          {!!route.extra_headers?.length && ' + ' + route.extra_headers.join(', ')}
          {route.proof ? ' · 사용자 증명' : ''}
          {route.origin.startsWith('http:') ? ' · HTTP 평문' : ''}
        </small>
      )}
    </div>
  )
}

function PermitHelp({ store, cancel }) {
  return (
    <section className="enroll109" id="tokenArea109" aria-label="호출 허용 안내">
      <strong>{store.error || '관리자에게 이 주소와 요청 방식의 호출 허용을 요청하세요.'}</strong>
      <p className="hint109">
        관리자는 서버를 실행하는 PC에서 열거나 HTTPS로 접속해 호출을 허용할 수 있어요. 이미 허용했다면
        요청 방식과 주소를 확인한 뒤 목록을 새로고침하세요.
      </p>
      <div className="line109">
        <button className="light108" type="button" onClick={cancel}>
          닫기
        </button>
        <button
          className="neutral108"
          type="button"
          onClick={() => {
            cancel()
            store.reload()
          }}
        >
          허용 목록 새로고침
        </button>
      </div>
    </section>
  )
}

export const validKeyHeader = (s) =>
  validHeaderName109(s) && !reservedHeader109(s) && s.toLowerCase() !== 'authorization'

// Keep the values only in password controls, outside the editable tool and React state.
function secretRow(id, header = '', personal = true, profile = 'api') {
  return { id, header, personal, profile, input: createRef(), value: createRef() }
}

function SecretHeaders({ rows, setRows, service, proofOnly, sending, editing }) {
  const nextId = useRef(rows.length)
  if (proofOnly && !rows.length) return null
  return (
    <section className="secretHeaders109" aria-label="추가 인증 헤더">
      <div className="line109">
        <strong>{proofOnly ? '내 인증 헤더' : '추가 인증 헤더'}</strong>
        {!proofOnly && (
          <button
            type="button"
            className="light108"
            disabled={sending || rows.length >= 8}
            onClick={() => setRows([...rows, secretRow(nextId.current++)])}
          >
            <Plus size={16} aria-hidden="true" /> 인증 헤더 추가
          </button>
        )}
      </div>
      <small>
        {proofOnly
          ? '내 계정으로 호출할 때만 전송해요.'
          : '기본 인증과 함께 보내요. 접두사가 필요하면 값에 포함하세요.'}
        {editing && !!rows.length && ' 추가 헤더 값은 모두 다시 입력하세요.'}
      </small>
      {rows.map((row, index) => (
        <div key={row.id} className="secretRow109">
          <label className="stack109">
            헤더 이름
            <input
              aria-label={'추가 인증 헤더 이름 ' + (index + 1)}
              ref={row.input}
              defaultValue={row.header}
              placeholder="X-Access-Token"
              autoComplete="off"
              autoCapitalize="off"
              readOnly={proofOnly}
              disabled={sending}
              spellCheck={false}
            />
          </label>
          <label className="stack109">
            헤더 값
            <input
              key={String(row.personal) + row.profile}
              type="password"
              aria-label={'추가 인증 헤더 값 ' + (index + 1)}
              ref={row.value}
              autoComplete="new-password"
              autoCapitalize="off"
              placeholder={row.profile === 'bearer' ? 'Bearer 자동 추가' : '발급받은 값'}
              spellCheck={false}
              disabled={sending}
            />
          </label>
          {service && !proofOnly && (
            <label className="stack109">
              사용 범위
              <Select109
                label={'추가 인증 헤더 사용 범위 ' + (index + 1)}
                disabled={sending}
                value={row.personal ? 'personal' : 'service'}
                onChange={(value) =>
                  setRows(
                    rows.map((r) =>
                      r === row ? { ...r, personal: value === 'personal', profile: 'api' } : r,
                    ),
                  )
                }
              >
                <option value="personal">개인별</option>
                <option value="service">서비스 공용</option>
              </Select109>
            </label>
          )}
          {(!service || row.personal) && (
            <label className="stack109">
              토큰 종류
              <Select109
                label={'추가 인증 헤더 토큰 종류 ' + (index + 1)}
                disabled={sending}
                value={row.profile}
                onChange={(profile) => setRows(rows.map((r) => (r === row ? { ...r, profile } : r)))}
              >
                {Object.entries(personalTypes).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select109>
            </label>
          )}
          {!proofOnly && (
            <button
              className="light108 mini109"
              type="button"
              disabled={sending}
              aria-label={'추가 인증 헤더 삭제 ' + (index + 1)}
              onClick={() => setRows(rows.filter((r) => r !== row))}
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      {service && !proofOnly && !!rows.length && (
        <small>
          개인별 값은 각자 내 계정 → 내 API 인증에서 등록해요. 서비스 공용 값은 허용된 모든 계정의 호출에
          쓰여요.
        </small>
      )}
    </section>
  )
}

export function TokenEditor({
  route,
  store,
  bridge,
  cancel,
  finish,
  proofOnly = false,
  onPending,
  suggestedHeader = '',
  defaultKind,
  removeHeader,
}) {
  const granting = !route.id
  const edit = route.ready
  const suggest = validKeyHeader(suggestedHeader) ? suggestedHeader : ''
  const [kind, setKind] = useState(
    route.kind || defaultKind || (suggest && !edit ? 'personal' : 'service'),
  )
  const [scheme, select] = useState(suggest && !edit ? 'apikey' : route.scheme || 'bearer')
  const [rows, setRows] = useState(() => {
    const personal = route.personal_headers || []
    const names = proofOnly ? personal : (route.extra_headers || []).filter((h) => h !== removeHeader)
    const list = names.map((h, i) => secretRow(i, h, personal.includes(h), profile109(route, h)))
    if (
      edit &&
      suggest &&
      !proofOnly &&
      list.length < 8 &&
      ![route.header, ...names].some((h) => headerId109(h) === headerId109(suggest))
    ) {
      list.push(secretRow(list.length, suggest))
    }
    return list
  })
  const [name, rename] = useState(route.name || new URL(route.origin).hostname.slice(0, 60))
  const [visible, reveal] = useState(false)
  const [more, expand] = useState(!proofOnly && (scheme === 'apikey' || !!rows.length || !!removeHeader))
  const [purpose, setPurpose] = useState('')
  const [error, warn] = useState('')
  const [confirmRemove, ask] = useState(false)
  const [sending, wait] = useState(false)
  const root = useRef(),
    secret = useRef(),
    privateProof = useRef(),
    login = useRef(),
    keyName = useRef(),
    purposeInput = useRef(),
    emails = useRef(),
    inFlight = useRef(false)
  const url = route.origin + route.path
  const auth = kind !== 'none'
  const http = auth && route.origin.startsWith('http:')
  const withProof = kind === 'service' && scheme === 'bearer'
  const keepAllowed = edit && !proofOnly && scheme === route.scheme
  const replacingAuthorization = edit && route.header === 'Authorization' && scheme === 'apikey'
  const hasPrivate = route.proof || !!route.personal_registered?.length
  const classify = granting && route.method === 'POST' && !/[{}]/.test(route.path)
  function resetSecret() {
    ask(false)
    reveal(false)
    warn('')
  }
  useEffect(() => {
    const t = proofOnly ? rows[0]?.value.current || privateProof.current : login.current || secret.current
    t?.focus({ preventScroll: true })
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  async function send(remove = false) {
    if (inFlight.current) return
    const extraHeaders = []
    const primary = keyName.current?.value.trim() ?? 'Authorization'
    const keepPrimary = keepAllowed && !secret.current?.value.trim() && primary === route.header
    if (granting && !emails.current.validity.valid) {
      expand(true)
      return warn('추가 사용자의 이메일을 쉼표로 구분해 입력하세요.')
    }
    if (!remove && auth) {
      if (!proofOnly && blocked108(name)) {
        expand(true)
        return warn('인증 정보 없이 연결 이름을 지정하세요.')
      }
      if (proofOnly && !rows.length && !privateProof.current?.value.trim())
        return warn('사용자 증명을 입력하세요.')
      if (!proofOnly) {
        const input = secret.current.value.trim()
        const value = scheme === 'bearer' ? input.replace(/^Bearer(?: +|$)/i, '') : input
        if (
          !keepPrimary &&
          (!value || (!['apikey', 'raw'].includes(scheme) && /\s/.test(value)) || value.length > 8000)
        ) {
          secret.current.focus()
          return warn(
            '토큰 값을 입력해 주세요. 인증 방식을 바꾸거나 헤더 이름을 변경하면 새 값이 필요해요.',
          )
        }
        if (
          keepPrimary &&
          !rows.length &&
          !route.extra_headers?.length &&
          !privateProof.current?.value.trim()
        ) {
          return warn('교체할 토큰을 입력하거나 고급 설정에서 인증 헤더를 추가하세요.')
        }
        if (scheme === 'apikey' && !validKeyHeader(primary)) {
          expand(true)
          return warn('API 키 헤더 이름을 확인하세요. Authorization은 별도 인증 방식에서 선택하세요.')
        }
        if (scheme === 'basic' && keepPrimary && login.current.value.trim()) {
          secret.current.focus()
          return warn('계정을 바꾸려면 토큰도 다시 입력하세요.')
        }
        if (scheme === 'basic' && !keepPrimary && !login.current.value.trim()) {
          login.current.focus()
          return warn('계정 또는 이메일을 입력하세요.')
        }
      }
      const used = new Set([headerId109(primary)])
      for (const [i, row] of rows.entries()) {
        const header = row.input.current.value.trim()
        const token = row.value.current.value.trim()
        const bearer = row.profile === 'bearer' && (row.personal || kind === 'personal')
        const problem =
          !validKeyHeader(header) && !(bearer && header.toLowerCase() === 'authorization')
            ? '이름에 사용할 수 없는 형식 또는 예약된 이름입니다.'
            : used.has(headerId109(header))
              ? '같은 이름의 인증 헤더가 있어요.'
              : !/^[ -~]{1,8000}$/.test(token)
                ? '값을 영문, 숫자, 기호와 공백으로 입력하세요.'
                : ''
        if (problem) {
          expand(true)
          return warn('추가 인증 헤더 ' + (i + 1) + '번 · ' + problem)
        }
        used.add(headerId109(header))
        extraHeaders.push({
          header,
          token,
          personal: row.personal,
          ...((row.personal || kind === 'personal') && { profile: row.profile }),
        })
      }
    }
    if (classify && !purpose) {
      purposeInput.current.focus()
      return warn('POST가 조회 전용인지 등록·수정 요청인지 선택해 주세요.')
    }
    inFlight.current = true
    wait(true)
    onPending?.(true)
    warn('')
    try {
      // Credentials never enter the command queue, request IDs, tool definitions or browser storage.
      const payload = granting
        ? {
            grant: {
              method: route.method,
              url,
              scope: kind,
              read: ['GET', 'HEAD', 'OPTIONS'].includes(route.method) || purpose === 'read',
              emails: emails.current.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            },
          }
        : { id: route.id, revision: route.revision, proof_only: proofOnly, remove }
      if (!remove) {
        payload.approve_http = http
        if (auth && !proofOnly) {
          Object.assign(payload, {
            name: name.trim() || new URL(route.origin).hostname.slice(0, 60),
            scheme,
            header: keyName.current?.value.trim(),
            account: login.current?.value,
            token: secret.current.value,
            ...(keepPrimary ? { keepPrimary: true, token: '' } : {}),
          })
        }
        if (auth) payload.extraHeaders = extraHeaders
        if (withProof && privateProof.current?.value.trim())
          payload.userProof = privateProof.current.value.trim()
      }
      const { route: updated } = await bridge.call('connections', payload)
      if (secret.current) secret.current.value = ''
      if (privateProof.current) privateProof.current.value = ''
      for (const row of rows) if (row.value.current) row.value.current.value = ''
      store.save(updated)
      finish(updated)
    } catch (e) {
      if (e.code === 'api_grant_invalid' || e.code === 'api_credential_name') expand(true)
      warn(e.message)
    } finally {
      reveal(false)
      inFlight.current = false
      wait(false)
      onPending?.(false)
    }
  }
  const [lead, action] = proofOnly
    ? rows.length
      ? ['내 인증 헤더', '인증 저장']
      : ['내 사용자 증명', '증명 저장']
    : edit
      ? ['토큰 교체', '교체']
      : ['토큰 등록', '연결']
  if (granting && !store.can_grant) return <PermitHelp store={store} cancel={cancel} />
  const restriction =
    granting && blocked108(url)
      ? '주소에서 인증 정보를 제거한 뒤 다시 시도하세요.'
      : !store.local
        ? '토큰 등록은 서버를 실행하는 PC에서 진행하거나 HTTPS로 접속하세요.'
        : !granting && !proofOnly && !route.can_edit
          ? '이 서비스 토큰은 허용된 관리자만 변경할 수 있어요.'
          : ''
  if (restriction)
    return (
      <section className="enroll109" id="tokenArea109" aria-label="토큰 등록 안내">
        <p className="problem108" role="alert">
          {restriction}
        </p>
        <button type="button" className="light108" onClick={cancel}>
          닫기
        </button>
      </section>
    )
  const label = proofOnly ? '사용자 증명' : kind === 'personal' ? '개인 토큰' : '서비스 토큰'
  return (
    <>
      {classify && (
        <div role="radiogroup" aria-label="POST 용도" className="postPurpose109">
          <b>POST 용도</b>
          {['read', 'write'].map((value, i) => (
            <label key={value}>
              <input
                type="radio"
                name="postPurpose109"
                value={value}
                checked={purpose === value}
                ref={i === 0 ? purposeInput : null}
                disabled={sending}
                onChange={() => {
                  setPurpose(value)
                  warn('')
                }}
              />
              {i === 0 ? '조회 전용' : '등록·수정'}
            </label>
          ))}
          {purpose === 'write' && <small>시험할 때는 전송하지 않고 요청만 미리 봐요.</small>}
        </div>
      )}
      <section
        ref={root}
        className="enroll109 simpleToken"
        id="tokenArea109"
        aria-label={lead}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (!sending) cancel()
          }
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target.tagName === 'INPUT') {
            e.preventDefault()
            e.stopPropagation()
            send()
          }
        }}
      >
        <div className="stHeader">
          <label htmlFor={auth && (!proofOnly || withProof) ? 'credential109' : undefined}>
            <KeyRound size={17} aria-hidden="true" />
            {auth ? lead : '인증 없이 연결'}
          </label>
          <button
            type="button"
            className="light108 stClose"
            aria-label="토큰 등록 닫기"
            onClick={cancel}
            disabled={sending}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {removeHeader && (
          <p role="status" className="authWarning109">
            교체를 누르면 {kind === 'service' ? '모든 사용자의 요청' : '내 계정의 요청'}에서{' '}
            {removeHeader} 헤더가 빠집니다. 기본 토큰은 비우면 유지됩니다. 다른 추가 헤더 값은 다시
            입력하세요.
          </p>
        )}
        {auth && !proofOnly && scheme === 'basic' && (
          <label className="stack109" key={kind}>
            계정 또는 이메일
            <input ref={login} autoComplete="off" placeholder="API 발급 계정" />
          </label>
        )}
        <div className="stEntry">
          {auth && (!proofOnly || withProof) && (
            <div className="stInput" key={kind + scheme}>
              <input
                id="credential109"
                ref={proofOnly ? privateProof : secret}
                type={visible ? 'text' : 'password'}
                aria-label={label}
                placeholder={
                  proofOnly
                    ? rows.length
                      ? route.proof
                        ? '비우면 기존 사용자 증명 유지'
                        : 'X-User-Proof (선택)'
                      : '발급받은 사용자 증명을 붙여넣으세요'
                    : keepAllowed
                      ? '비우면 기존 기본 인증 유지'
                      : '발급받은 토큰을 붙여넣으세요'
                }
                aria-describedby="tokenHint"
                autoComplete="new-password"
                autoCapitalize="off"
                spellCheck={false}
                disabled={sending}
                onChange={() => {
                  warn('')
                  ask(false)
                }}
              />
              <button
                type="button"
                className="light108 stReveal"
                aria-label={visible ? '입력값 가리기' : '입력값 보기'}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          )}
          {!auth && (
            <span className="hint109">
              {route.method} {url}
            </span>
          )}
          <button
            type="button"
            className="primary108 stConnect"
            disabled={sending}
            onClick={() => send()}
          >
            {sending ? '연결 중' : action}
          </button>
        </div>
        {error && (
          <p role="alert" className="problem108">
            <TriangleAlert size={15} />
            {error}
          </p>
        )}
        <div className="stBottom">
          <div id="tokenHint" className="stExplain">
            {proofOnly ? (
              <span>내 계정으로 실행할 때만 함께 보내요.</span>
            ) : (
              auth &&
              (scheme === 'bearer' ? (
                <span>Bearer는 자동으로 붙어요.</span>
              ) : (
                scheme === 'raw' && (
                  <span>접두사를 자동으로 붙이지 않아요. 필요한 경우 Token 등 접두사도 입력하세요.</span>
                )
              ))
            )}
            {http && (
              <span className="stRisk">
                <LockOpen size={14} aria-hidden="true" />
                HTTP는 토큰을 암호화하지 않아요.
              </span>
            )}
          </div>
          {!proofOnly && (
            <button
              type="button"
              className="light108 stMore"
              aria-expanded={more}
              aria-controls="tokenOptions"
              onClick={() => {
                ask(false)
                expand(!more)
              }}
            >
              고급 설정 <ChevronDown size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {replacingAuthorization && (
          <div className="stExplain" role="status">
            <span className="stRisk">
              <TriangleAlert size={16} aria-hidden="true" />
              교체하면 기존 Authorization은 전송되지 않아요. 두 값이 모두 필요하면 기존 인증 방식을
              선택하고 인증 헤더 추가를 누르세요.
            </span>
          </div>
        )}
        {edit && route.scheme === 'apikey' && scheme !== 'apikey' && (
          <div className="stExplain" role="status">
            <span className="stRisk">
              <TriangleAlert size={16} aria-hidden="true" />
              기존 {route.header}도 필요하면 인증 헤더 추가를 누르고 이름과 값을 다시 입력하세요.
            </span>
          </div>
        )}
        {edit && !proofOnly && (
          <small>
            {kind === 'service'
              ? '교체하면 허용된 모든 사용자에게 적용돼요. 개인별 인증 헤더와 사용자 증명은 다시 등록하세요.'
              : '교체하면 내 계정으로 실행하는 작업에 바로 적용돼요.'}
          </small>
        )}
        {proofOnly && (
          <SecretHeaders {...{ rows, setRows, proofOnly, sending }} service editing={!!hasPrivate} />
        )}
        {!proofOnly && (
          <div className="stOptions" id="tokenOptions" hidden={!more}>
            <div className="enrollFields109">
              {auth && (
                <label>
                  연결 이름
                  <input
                    aria-label="연결 이름"
                    maxLength={60}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    placeholder="주소에서 자동 생성"
                  />
                </label>
              )}
              <label>
                사용 범위
                {granting ? (
                  <Select109
                    label="사용 범위"
                    value={kind}
                    onChange={(value) => {
                      setKind(value)
                      // Carry over names only. Recreate password controls on every scope change.
                      setRows(
                        value === 'none'
                          ? []
                          : rows.map((row, i) => secretRow(i, row.input.current.value)),
                      )
                      resetSecret()
                    }}
                  >
                    <option value="service">서비스 공용</option>
                    <option value="personal">개인별</option>
                    <option value="none">인증 없음</option>
                  </Select109>
                ) : (
                  <input readOnly value={kind === 'service' ? '서비스 공용' : '내 계정'} />
                )}
              </label>
              {auth && (
                <label>
                  인증 방식
                  <Select109
                    label="인증 방식"
                    value={scheme}
                    onChange={(s) => {
                      select(s)
                      resetSecret()
                    }}
                  >
                    {Object.entries(schemes).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select109>
                </label>
              )}
            </div>
            {auth && scheme === 'apikey' && (
              <label className="stack109">
                API 키 헤더 이름
                <input
                  aria-label="API 키 헤더 이름"
                  ref={keyName}
                  defaultValue={
                    (!edit && suggest) || (route.scheme === 'apikey' && route.header) || 'X-API-Key'
                  }
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
                <small>입력한 값 그대로 전송해요. 개인 토큰을 공용으로 등록하지 마세요.</small>
              </label>
            )}
            {auth && (
              <SecretHeaders
                key={kind}
                {...{ rows, setRows, proofOnly, sending }}
                service={kind === 'service'}
                editing={edit}
              />
            )}
            {withProof && (
              <label className="stack109">
                내 사용자 증명 (선택)
                <input
                  type="password"
                  aria-label="사용자 증명"
                  ref={privateProof}
                  placeholder="X-User-Proof"
                  autoComplete="new-password"
                  spellCheck={false}
                />
              </label>
            )}
            {granting && (
              <label className="stack109">
                사용자 추가 (선택)
                <input
                  key={kind}
                  ref={emails}
                  type="email"
                  aria-label="추가 사용자 이메일"
                  multiple
                  autoComplete="off"
                  placeholder="활성 계정 이메일을 쉼표로 구분"
                />
                <small>
                  기본은 나만 사용해요.{' '}
                  {kind === 'service'
                    ? '추가한 사용자도 이 서비스 토큰으로 호출해요.'
                    : kind === 'personal'
                      ? '추가한 사용자는 각자 토큰을 등록해요.'
                      : ''}
                </small>
              </label>
            )}
            <small className="hint109">
              {route.method} {url}
            </small>
            {auth && (
              <small>
                {store.persistent
                  ? '이 PC의 Windows 계정으로 암호화해 저장해요.'
                  : '이 서버에서는 재시작할 때 토큰을 다시 등록해야 해요.'}
              </small>
            )}
          </div>
        )}
        {(proofOnly ? hasPrivate : edit && more) && (
          <button
            type="button"
            className="light108 stRemove"
            disabled={sending}
            onClick={() => (confirmRemove ? send(true) : ask(true))}
          >
            {confirmRemove
              ? '연결 해제 확인'
              : proofOnly
                ? rows.length
                  ? '내 인증 해제'
                  : '증명 해제'
                : '연결 해제'}
          </button>
        )}
      </section>
    </>
  )
}
