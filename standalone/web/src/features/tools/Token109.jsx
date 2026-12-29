import { useEffect, useState, useRef } from 'react'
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
import { blocked108 } from './safe109.js'

const schemes = {
  bearer: 'Bearer Token',
  basic: 'Basic · 계정과 API 토큰',
  apikey: 'API Key · 헤더',
  raw: 'Authorization · 접두사 없음',
}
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

export function ConnectionStatus({ route, open, toggle, done, legacy, canGrant }) {
  const needsGrant = !route && !legacy && canGrant != null
  const linked = route?.ready && route.kind !== 'none'
  return (
    <div className="identity109">
      {linked ? <ShieldCheck aria-hidden="true" size={17} /> : <KeyRound aria-hidden="true" size={17} />}
      <span
        className={
          linked ? 'stReady' : (needsGrant && !canGrant) || (route && !route.ready) ? 'required109' : ''
        }
      >
        {needsGrant && !canGrant
          ? '관리자 확인 필요'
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
      {linked && (
        <small className="scheme109">
          {route.name} · {route.kind === 'service' ? '서비스 공용' : '내 계정'} ·{' '}
          {route.scheme === 'bearer' ? 'Bearer' : schemes[route.scheme]}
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

export function TokenEditor({ route, store, bridge, cancel, finish, proofOnly = false, onPending }) {
  const granting = !route.id
  const edit = route.ready
  const [kind, setKind] = useState(route.kind || 'service')
  const [scheme, select] = useState(route.scheme || 'bearer')
  const [name, rename] = useState(route.name || new URL(route.origin).hostname.slice(0, 60))
  const [visible, reveal] = useState(false)
  const [more, expand] = useState(!proofOnly && scheme === 'apikey')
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
  const classify = granting && route.method === 'POST' && !/[{}]/.test(route.path)
  function resetSecret() {
    ask(false)
    reveal(false)
    warn('')
  }
  useEffect(() => {
    const t = proofOnly ? privateProof.current : login.current || secret.current
    t?.focus({ preventScroll: true })
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  async function send(remove = false) {
    if (inFlight.current) return
    if (granting && !emails.current.validity.valid) {
      expand(true)
      return warn('추가 사용자의 이메일을 쉼표로 구분해 입력하세요.')
    }
    if (!remove && auth) {
      if (!proofOnly && blocked108(name)) {
        expand(true)
        return warn('인증 정보 없이 연결 이름을 지정하세요.')
      }
      if (proofOnly && !privateProof.current?.value.trim()) return warn('사용자 증명을 입력하세요.')
      if (!proofOnly) {
        const input = secret.current.value.trim()
        const value = scheme === 'bearer' ? input.replace(/^Bearer(?: +|$)/i, '') : input
        if (!value || /\s/.test(value) || value.length > 8000) {
          secret.current.focus()
          return warn('토큰 값 하나를 입력해 주세요.')
        }
        if (scheme === 'apikey' && !keyName.current.value.trim()) {
          expand(true)
          return warn('API 키 헤더 이름을 입력하세요.')
        }
        if (scheme === 'basic' && !login.current.value.trim()) {
          login.current.focus()
          return warn('계정 또는 이메일을 입력하세요.')
        }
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
            header: keyName.current?.value,
            account: login.current?.value,
            token: secret.current.value,
          })
        }
        if (withProof && privateProof.current?.value.trim())
          payload.userProof = privateProof.current.value.trim()
      }
      const { route: updated } = await bridge.call('connections', payload)
      if (secret.current) secret.current.value = ''
      if (privateProof.current) privateProof.current.value = ''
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
    ? ['내 사용자 증명', '증명 저장']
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
          <label htmlFor={auth ? 'credential109' : undefined}>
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
        {auth && scheme === 'basic' && (
          <label className="stack109" key={kind}>
            계정 또는 이메일
            <input ref={login} autoComplete="off" placeholder="API 발급 계정" />
          </label>
        )}
        <div className="stEntry">
          {auth && (
            <div className="stInput" key={kind + scheme}>
              <input
                id="credential109"
                ref={proofOnly ? privateProof : secret}
                type={visible ? 'text' : 'password'}
                aria-label={label}
                placeholder={
                  proofOnly ? '발급받은 사용자 증명을 붙여넣으세요' : '발급받은 토큰을 붙여넣으세요'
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
              auth && scheme === 'bearer' && <span>Bearer는 자동으로 붙어요.</span>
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
        {edit && !proofOnly && (
          <small>
            {kind === 'service'
              ? '교체하면 허용된 모든 사용자에게 적용돼요. 기존 사용자 증명은 다시 등록하세요.'
              : '교체하면 내 계정으로 실행하는 작업에 바로 적용돼요.'}
          </small>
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
              <label key={kind} className="stack109">
                API 키 헤더 이름
                <input
                  ref={keyName}
                  defaultValue={route.scheme === 'apikey' && route.header ? route.header : 'X-API-Key'}
                />
              </label>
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
        {(proofOnly ? route.proof : edit && more) && (
          <button
            type="button"
            className="light108 stRemove"
            disabled={sending}
            onClick={() => (confirmRemove ? send(true) : ask(true))}
          >
            {confirmRemove ? '연결 해제 확인' : proofOnly ? '증명 해제' : '연결 해제'}
          </button>
        )}
      </section>
    </>
  )
}
