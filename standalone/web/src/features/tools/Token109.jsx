import { useEffect, useState, useRef } from 'react'
import {
  Check,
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

const grantLabel = '호출 허용 및 토큰 등록'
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
      <span className={needsGrant || (route && !route.ready) ? 'required109' : ''}>
        {needsGrant
          ? '호출 허용 필요'
          : linked
            ? route.name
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
              {needsGrant ? (canGrant ? grantLabel : '호출 허용 안내') : '토큰 등록'}
            </>
          )}
        </button>
      )}
      {linked && (
        <small className="scheme109">
          {route.kind === 'service' ? '서비스 공용' : '내 계정'} ·{' '}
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
  const [proof, choose] = useState(proofOnly || !!route.proof)
  const [error, warn] = useState('')
  const [confirmRemove, ask] = useState(false)
  const [sending, wait] = useState(false)
  const root = useRef(),
    secret = useRef(),
    privateProof = useRef(),
    login = useRef(),
    keyName = useRef(),
    consent = useRef(),
    readPost = useRef(),
    emails = useRef(),
    inFlight = useRef(false)
  const url = route.origin + route.path
  const auth = kind !== 'none'
  const http = auth && route.origin.startsWith('http:')
  const withProof = kind === 'service' && scheme === 'bearer'
  const fixedPath = !/[{}]/.test(route.path)
  function resetSecret() {
    choose(false)
    reveal(false)
    warn('')
  }
  useEffect(() => {
    const t = proofOnly ? privateProof.current : secret.current
    t?.focus({ preventScroll: true })
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  async function send(remove = false) {
    if (inFlight.current) return
    if (granting && !emails.current.validity.valid)
      return warn('추가 사용자의 이메일을 쉼표로 구분해 입력하세요.')
    if (!remove && auth) {
      if (!proofOnly && (!name.trim() || blocked108(name)))
        return warn('인증 정보 없이 연결 이름을 지정하세요.')
      if (!proofOnly && !secret.current?.value.trim()) return warn('연결할 토큰을 입력하세요.')
      if (withProof && proof && !privateProof.current?.value.trim())
        return warn('사용자 증명을 넣거나 선택을 해제하세요.')
      if (http && !consent.current?.checked) return warn('HTTP 평문 전송 대상과 경로를 확인하세요.')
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
              read: ['GET', 'HEAD', 'OPTIONS'].includes(route.method) || !!readPost.current?.checked,
              emails: emails.current.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            },
          }
        : { id: route.id, revision: route.revision, proof_only: proofOnly, remove }
      if (!remove) {
        payload.approve_http = !!consent.current?.checked
        if (auth && !proofOnly) {
          Object.assign(payload, {
            name,
            scheme,
            header: keyName.current?.value,
            account: login.current?.value,
            token: secret.current.value,
          })
        }
        if (withProof && proof) payload.userProof = privateProof.current.value.trim()
      }
      const { route: updated } = await bridge.call('connections', payload)
      if (secret.current) secret.current.value = ''
      if (privateProof.current) privateProof.current.value = ''
      store.save(updated)
      finish(updated)
    } catch (e) {
      warn(e.message)
    } finally {
      reveal(false)
      inFlight.current = false
      wait(false)
      onPending?.(false)
    }
  }
  const [lead, action] = granting
    ? [grantLabel, '허용하고 연결']
    : proofOnly
      ? ['내 사용자 증명', '증명 저장']
      : edit
        ? ['인증 연결 관리', '토큰 교체']
        : ['토큰 등록', '등록하고 연결']
  if (granting && !store.can_grant) return <PermitHelp store={store} cancel={cancel} />
  if (granting && blocked108(url))
    return (
      <p className="problem108" id="tokenArea109" role="alert">
        주소에서 인증 정보를 제거한 뒤 다시 시도하세요.
      </p>
    )
  if (!store.local || (!granting && !proofOnly && !route.can_edit))
    return (
      <p className="problem108" id="tokenArea109" role="alert">
        토큰 등록은 허용된 계정으로 서버를 실행하는 PC에서 진행하거나 HTTPS로 접속하세요.
      </p>
    )
  return (
    <section
      ref={root}
      className="enroll109"
      id="tokenArea109"
      aria-label={lead}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          if (!granting) send()
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          if (!sending) cancel()
        }
      }}
    >
      <div className="line109">
        <h2>{lead}</h2>
        <button
          type="button"
          className="light108 mini109"
          aria-label={granting ? '호출 허용 닫기' : '토큰 등록 닫기'}
          onClick={cancel}
          disabled={sending}
        >
          <X size={16} />
        </button>
      </div>
      {!proofOnly && (
        <>
          <div className="enrollFields109">
            {auth && (
              <label>
                연결 이름
                <input
                  aria-label="연결 이름"
                  maxLength={60}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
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
          {auth && scheme === 'basic' && (
            <label key={kind} className="stack109">
              계정 또는 이메일
              <input ref={login} autoComplete="off" placeholder="API 발급 계정" />
            </label>
          )}
          {auth && scheme === 'apikey' && (
            <label key={kind} className="stack109">
              API 키 헤더 이름
              <input
                ref={keyName}
                defaultValue={route.scheme === 'apikey' ? route.header : 'X-API-Key'}
              />
            </label>
          )}
          {auth && (
            <div key={kind + scheme} className="secret109">
              <label htmlFor="credential109">
                {edit ? '교체할 토큰' : kind === 'personal' ? '개인 토큰' : '서비스 토큰'}
                {scheme === 'bearer' && <small>Bearer는 자동으로 한 번만 붙어요.</small>}
              </label>
              <div className="secretEntry109">
                <div>
                  <input
                    id="credential109"
                    ref={secret}
                    type={visible ? 'text' : 'password'}
                    aria-label={kind === 'personal' ? '개인 토큰' : '서비스 토큰'}
                    placeholder="발급받은 토큰을 붙여넣으세요"
                    autoComplete="new-password"
                    autoCapitalize="off"
                    spellCheck={false}
                    maxLength={8007}
                  />
                  <button
                    type="button"
                    className="light108 mini109"
                    aria-label={visible ? '토큰 가리기' : '입력값 보기'}
                    onClick={() => reveal(!visible)}
                  >
                    {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {withProof && (
        <>
          {!proofOnly && (
            <label className="proofToggle109">
              <input type="checkbox" checked={proof} onChange={(e) => choose(e.target.checked)} />내
              사용자 증명 추가 <small>X-User-Proof · 선택</small>
            </label>
          )}
          {proof && (
            <label className="stack109">
              내 사용자 증명 <small>내 계정으로 실행할 때만 함께 보내요.</small>
              <input
                ref={privateProof}
                type="password"
                aria-label="사용자 증명"
                autoComplete="new-password"
                spellCheck={false}
                maxLength={8000}
              />
            </label>
          )}
        </>
      )}
      {granting && (
        <>
          {route.method === 'POST' && (
            <label className="proofToggle109">
              <input
                type="checkbox"
                ref={readPost}
                disabled={!fixedPath}
                aria-label="조회용 POST로 허용"
              />
              조회용 POST로 허용
              <small>
                {fixedPath
                  ? '데이터를 변경하지 않는 요청만 선택하세요. 선택하지 않으면 등록할 때 미리보기만 가능해요.'
                  : '경로에 변수가 있으면 미리보기만 가능해요.'}
              </small>
            </label>
          )}
          <details className="users109">
            <summary>
              사용자 추가 (선택) <small>추가하지 않으면 내 계정만 호출할 수 있어요.</small>
            </summary>
            <label className="stack109">
              추가 사용자 이메일
              <small>
                내 계정은 자동으로 포함됩니다. 승인된 계정의 이메일을 쉼표로 구분하세요.
                {kind === 'service'
                  ? ' 추가한 사용자도 이 서비스 토큰으로 호출합니다.'
                  : kind === 'personal'
                    ? ' 각자 개인 토큰을 등록해야 합니다.'
                    : ''}
              </small>
              <input
                ref={emails}
                aria-label="추가 사용자 이메일"
                type="email"
                multiple
                autoComplete="off"
              />
            </label>
          </details>
        </>
      )}
      {http ? (
        <label key={kind} className="protect108 route109">
          <input type="checkbox" ref={consent} />
          <span>
            <b>이 요청에만 HTTP 평문 전송 허용</b>
            <small>HTTP에서는 전송 중 토큰이 노출될 수 있어요. 승인된 사내망에서만 사용하세요.</small>
            <code>{route.method + ' ' + url}</code>
          </span>
        </label>
      ) : (
        <p className="hint109">{route.method + ' ' + url}</p>
      )}
      {auth && (
        <p className="hint109">
          {store.persistent
            ? '이 PC의 Windows 계정으로 암호화해 저장해요.'
            : '이 서버에서는 실행 중에만 보관합니다. 서버를 재시작하면 다시 등록하세요.'}{' '}
          {edit &&
            !proofOnly &&
            '교체하면 이 연결을 쓰는 작업에 바로 적용됩니다. 기존 사용자 증명은 다시 등록하세요.'}
        </p>
      )}
      {error && (
        <p role="alert" className="problem108">
          <TriangleAlert size={16} />
          {error}
        </p>
      )}
      <div className="line109">
        <div>
          {(proofOnly ? route.proof : edit) && (
            <button
              type="button"
              className="light108"
              disabled={sending}
              onClick={() => (confirmRemove ? send(true) : ask(true))}
            >
              {confirmRemove ? '등록 해제 확인' : proofOnly ? '증명 해제' : '토큰 해제'}
            </button>
          )}
        </div>
        <div className="saveConnection109">
          <button type="button" disabled={sending} className="light108" onClick={cancel}>
            취소
          </button>
          <button type="button" disabled={sending} className="primary108" onClick={() => send()}>
            <Check size={16} />
            {sending ? '등록 중' : action}
          </button>
        </div>
      </div>
    </section>
  )
}
