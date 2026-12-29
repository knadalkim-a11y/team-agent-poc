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
import { CopyValue } from '../../shared/ConnectionHelp'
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
    save: (route) => set((s) => ({ ...s, routes: s.routes.map((r) => (r.id === route.id ? route : r)) })),
  }
}

export function ConnectionStatus({ route, open, toggle, done, legacy }) {
  const linked = route?.ready && route.kind !== 'none'
  return (
    <div className="identity109">
      {linked ? <ShieldCheck aria-hidden="true" size={17} /> : <KeyRound aria-hidden="true" size={17} />}
      <span className={route && !route.ready ? 'required109' : ''}>
        {linked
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
              토큰 등록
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

export function PermitHelp({ store, method }) {
  return (
    <section className="enroll109" id="tokenArea109">
      <strong>{store.error || '운영 PC에서 이 요청을 먼저 허용하세요'}</strong>
      <p className="hint109">
        아래 명령은 주소와 사용자만 등록합니다. 토큰은 명령에 넣지 마세요. 이미 허용했다면 요청 방식과
        주소의 철자를 확인하세요.
      </p>
      <CopyValue
        text={
          'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\\team-agent-poc\\scripts\\allow-ees-api.ps1" -Method ' +
          method
        }
        label="허용 명령"
      />
      <div className="line109">
        <small>개인별 토큰이면 명령 뒤에 -Scope personal, 인증이 없으면 -Scope none을 추가하세요.</small>
        <button className="neutral108" type="button" onClick={store.reload}>
          허용 목록 새로고침
        </button>
      </div>
    </section>
  )
}

export function TokenEditor({ route, store, bridge, cancel, finish, proofOnly = false, onPending }) {
  const edit = route.ready
  const [scheme, select] = useState(route.scheme)
  const [name, rename] = useState(route.name || new URL(route.origin).hostname.slice(0, 60))
  const [visible, reveal] = useState(false)
  const [proof, choose] = useState(proofOnly || route.proof)
  const [error, warn] = useState('')
  const [confirmRemove, ask] = useState(false)
  const [sending, wait] = useState(false)
  const root = useRef(),
    secret = useRef(),
    privateProof = useRef(),
    login = useRef(),
    keyName = useRef(),
    consent = useRef(),
    inFlight = useRef(false)
  const http = route.origin.startsWith('http:')
  const withProof = route.kind === 'service' && scheme === 'bearer'
  useEffect(() => {
    const t = proofOnly ? privateProof.current : secret.current
    t?.focus({ preventScroll: true })
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  async function send(remove = false) {
    if (inFlight.current) return
    if (!remove) {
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
      const { route: updated } = await bridge.call('connections', {
        id: route.id,
        revision: route.revision,
        proof_only: proofOnly,
        remove,
        ...(!remove
          ? {
              approve_http: !!consent.current?.checked,
              ...(!proofOnly
                ? {
                    name,
                    scheme,
                    header: keyName.current?.value,
                    account: login.current?.value,
                    token: secret.current.value,
                  }
                : {}),
              userProof: withProof && proof ? privateProof.current.value.trim() : '',
            }
          : {}),
      })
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
  const lead = proofOnly ? '내 사용자 증명' : edit ? '인증 연결 관리' : '토큰 등록'
  if (!store.local || (!proofOnly && !route.can_edit))
    return (
      <p className="problem108" role="alert">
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
          send()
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
          aria-label="토큰 등록 닫기"
          onClick={cancel}
          disabled={sending}
        >
          <X size={16} />
        </button>
      </div>
      {!proofOnly && (
        <>
          <div className="enrollFields109">
            <label>
              연결 이름
              <input
                aria-label="연결 이름"
                maxLength={60}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <label>
              사용 범위
              <input readOnly value={route.kind === 'service' ? '서비스 공용' : '내 계정'} />
            </label>
            <label>
              인증 방식
              <Select109
                label="인증 방식"
                value={scheme}
                onChange={(s) => {
                  select(s)
                  choose(false)
                  reveal(false)
                  secret.current.value = ''
                }}
              >
                {Object.entries(schemes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select109>
            </label>
          </div>
          {scheme === 'basic' && (
            <label className="stack109">
              계정 또는 이메일
              <input ref={login} autoComplete="off" placeholder="API 발급 계정" />
            </label>
          )}
          {scheme === 'apikey' && (
            <label className="stack109">
              API 키 헤더 이름
              <input
                ref={keyName}
                defaultValue={route.scheme === 'apikey' ? route.header : 'X-API-Key'}
              />
            </label>
          )}
          <div className="secret109">
            <label htmlFor="credential109">
              {edit ? '교체할 토큰' : route.kind === 'personal' ? '개인 토큰' : '서비스 토큰'}
              {scheme === 'bearer' && <small>Bearer는 자동으로 한 번만 붙어요.</small>}
            </label>
            <div className="secretEntry109">
              <div>
                <input
                  id="credential109"
                  ref={secret}
                  type={visible ? 'text' : 'password'}
                  aria-label={route.kind === 'personal' ? '개인 토큰' : '서비스 토큰'}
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
      {http ? (
        <label className="protect108 route109">
          <input type="checkbox" ref={consent} />
          <span>
            <b>이 요청에만 HTTP 평문 전송 허용</b>
            <small>HTTP에서는 전송 중 토큰이 노출될 수 있어요. 승인된 사내망에서만 사용하세요.</small>
            <code>{route.method + ' ' + route.origin + route.path}</code>
          </span>
        </label>
      ) : (
        <p className="hint109">{route.method + ' ' + route.origin + route.path}</p>
      )}
      <p className="hint109">
        {store.persistent
          ? '이 PC의 Windows 계정으로 암호화해 저장해요.'
          : '이 서버에서는 실행 중에만 보관합니다. 서버를 재시작하면 다시 등록하세요.'}{' '}
        {edit &&
          !proofOnly &&
          '교체하면 이 연결을 쓰는 작업에 바로 적용됩니다. 기존 사용자 증명은 다시 등록하세요.'}
      </p>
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
            {sending ? '등록 중' : proofOnly ? '증명 저장' : edit ? '토큰 교체' : '등록하고 연결'}
          </button>
        </div>
      </div>
    </section>
  )
}
