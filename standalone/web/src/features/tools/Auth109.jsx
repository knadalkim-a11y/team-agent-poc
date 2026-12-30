import { useEffect, useRef, useState } from 'react'
import { CircleCheck, KeyRound, LockKeyhole, Plus, ShieldCheck, UserRound, X } from 'lucide-react'
import { blocked108, headerId109 } from './safe109.js'
import { enroll109 } from './enroll109.js'
import {
  EnrollmentNotice109,
  Select109,
  TokenEditor,
  schemes,
  personalTypes,
  profile109,
  validKeyHeader,
} from './Token109.jsx'
import './credentialHeaders109.css'

const matches = (a, b) => headerId109(a.trim()) === headerId109(b.trim())
const includes = (names, name) => names?.some((n) => matches(n, name))
const privateNames = (route) =>
  (route?.kind === 'personal' ? route.extra_headers : route?.personal_headers) || []
const authHeader = (name) => matches(name, 'Authorization')
const mask = '••••••••'

export function personalRows109(route, personalHints = []) {
  const rows = [...privateNames(route)]
  const known = [route?.header, ...(route?.extra_headers || [])].filter(Boolean)
  for (const name of personalHints) {
    if (!includes(known, name) && !includes(rows, name)) rows.push(name)
  }
  return rows
}

function SecretAction({ ready, title, disabled, onClick }) {
  const action = ready ? ' 변경' : ' 등록'
  return (
    <button
      type="button"
      aria-label={title + action}
      disabled={disabled}
      className={'authManage109' + (ready ? '' : ' authNeeded109')}
      onClick={onClick}
    >
      {ready ? (
        <>
          <LockKeyhole size={16} aria-hidden="true" />
          <span className="authMask109" aria-hidden="true">
            {mask}
          </span>
          {!disabled && <b>변경</b>}
        </>
      ) : (
        <>
          <KeyRound size={16} aria-hidden="true" />
          토큰 등록
        </>
      )}
    </button>
  )
}

export function ServiceAuth109({ route, legacy, info, serviceHint, toggleToken, done, store }) {
  const personal = route?.kind === 'personal'
  const external = legacy || route?.kind === 'none'
  const ready = !external && !!route?.ready
  const needsPermission = info && !route && !legacy && !store.pending && !store.can_grant
  const needsAdmin = route && !external && !ready && !route.can_edit
  const service = ready ? route : serviceHint
  const title = personal ? '개인 토큰' : '서비스 토큰'
  const edit = () => toggleToken(personal ? { legacyEditor: true } : {})
  return (
    <section className="authBlock109" aria-label="인증">
      <div className="line109">
        <h2>
          <ShieldCheck size={18} aria-hidden="true" />
          인증
        </h2>
        {needsPermission ? (
          <button type="button" className="light108 authAdd109" onClick={edit}>
            호출 허용 안내
          </button>
        ) : needsAdmin ? (
          <small>관리자 확인 필요</small>
        ) : ready && route.personal_ready === false ? (
          <small>개인 인증 헤더 필요</small>
        ) : ready ? (
          <span className="authReady109">
            <CircleCheck size={15} aria-hidden="true" />
            연결됨
          </span>
        ) : external ? null : service ? (
          <small>연결 필요</small>
        ) : (
          !done && (
            <button type="button" className="light108 authAdd109" disabled={store.pending} onClick={edit}>
              <Plus size={16} aria-hidden="true" />
              {title} 등록
            </button>
          )
        )}
      </div>
      {needsPermission || needsAdmin ? (
        <p>
          {needsAdmin
            ? '관리자에게 서비스 토큰 등록을 요청하세요.'
            : '관리자에게 이 주소와 요청 방식의 호출 허용을 요청하세요.'}
        </p>
      ) : external ? (
        <p>{legacy ? '서버에서 관리하는 연결을 사용합니다.' : '인증 없이 허용된 요청입니다.'}</p>
      ) : service ? (
        <div className="authService109">
          <div>
            <span>사용 범위</span>
            <strong>
              {personal ? (
                <UserRound size={16} aria-hidden="true" />
              ) : (
                <ShieldCheck size={16} aria-hidden="true" />
              )}
              {personal ? '개인별' : '서비스 공용'}
            </strong>
          </div>
          <div>
            <span>인증 방식</span>
            <strong>{schemes[service.scheme]}</strong>
            {service.scheme === 'apikey' && <small>{service.header}</small>}
            {route?.proof && <small>사용자 증명 포함</small>}
          </div>
          <div>
            <span>{title}</span>
            <SecretAction
              ready={ready}
              title={title}
              disabled={done || store.pending || (ready && !route.can_edit)}
              onClick={edit}
            />
          </div>
        </div>
      ) : route ? (
        <p>인증 필요 · {personal ? '본인의 토큰' : '서비스 토큰'}을 등록하세요.</p>
      ) : null}
      {ready && route.origin.startsWith('http:') && (
        <p className="authWarning109">HTTP는 토큰을 암호화하지 않아요.</p>
      )}
      {ready &&
        serviceHint &&
        (!matches(serviceHint.header, route.header) || serviceHint.scheme !== route.scheme) && (
          <p className="authWarning109">
            명세의 {serviceHint.header} · {schemes[serviceHint.scheme]}와 현재 연결이 다릅니다.
          </p>
        )}
    </section>
  )
}

export function PersonalAdd109({ route, legacy, done, store, toggleToken }) {
  if (done || legacy || route?.kind === 'none' || (route?.ready && !route.can_edit)) return null
  return (
    <button
      type="button"
      className="light108 authAdd109"
      disabled={store.pending}
      onClick={() => toggleToken({ personal: true, add: true })}
    >
      <UserRound size={16} aria-hidden="true" />
      개인 토큰 추가
    </button>
  )
}

export function PersonalHeaders109({ route, personalHints, toggleToken, done, legacy, accountOnly }) {
  if (legacy || route?.kind === 'none') return null
  const rows = personalRows109(route, personalHints)
  if (!rows.length) return null
  return rows.map((name) => {
    const known = privateNames(route).includes(name)
    const ready = known && (route.personal_registered?.includes(name) ?? route.personal_ready)
    const profile = known ? profile109(route, name) : undefined
    return (
      <div className="authPersonal109" key={name}>
        <code>{name}</code>
        <div className="authPrivateType109">
          <span>
            <UserRound size={16} aria-hidden="true" />
            개인별
          </span>
          {profile && <small>{personalTypes[profile]}</small>}
        </div>
        <SecretAction
          ready={ready}
          title={name + ' 개인 토큰'}
          disabled={done}
          onClick={() => toggleToken({ personal: true, header: name })}
        />
        {includes(personalHints, name) ? (
          <small>필수</small>
        ) : (
          known &&
          route.can_edit &&
          !done &&
          !accountOnly && (
            <button
              className="light108 mini109"
              type="button"
              aria-label={name + ' 개인 헤더 삭제'}
              onClick={() => toggleToken({ legacyEditor: true, drop: name })}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )
        )}
      </div>
    )
  })
}

export function AuthDialog109(props) {
  const { mode, route, info } = props
  if (!mode || !(route || info)) return null
  if (
    (!route && !props.store.can_grant) ||
    mode.legacyEditor ||
    (mode.personal && !mode.header && !mode.add) ||
    (!mode.personal && route?.kind === 'personal')
  ) {
    return (
      <TokenEditor
        {...props}
        route={route || info}
        suggestedHeader={mode.header || ''}
        removeHeader={mode.drop}
        proofOnly={!!mode.personal && route?.kind === 'service'}
        defaultKind={mode.defaultKind}
        advanced={mode.advanced}
        defaultPurpose={mode.purpose}
      />
    )
  }
  return <CredentialDialog key={JSON.stringify([mode.personal, mode.header, route?.id])} {...props} />
}

function CredentialDialog({
  mode,
  route,
  info,
  legacy,
  store,
  bridge,
  cancel,
  finish,
  toggleToken,
  onPending,
  serviceHint,
  personalHints = [],
  personalBearer = [],
  ordinaryNames = [],
}) {
  const target = route || info
  const personal = !!mode.personal
  const granting = !route
  const known = privateNames(route)
  const editing = personal && known.includes(mode.header)
  const ready = personal ? editing && route.personal_registered?.includes(mode.header) : !!route?.ready
  const title = (personal ? '개인 토큰' : '서비스 토큰') + (ready ? ' 변경' : ' 등록')
  const preset = serviceHint || (route?.ready ? route : null)
  const initial = mode.header || (personal ? '' : preset?.header || '')
  const bearerRequired = personal && (authHeader(initial) || includes(personalBearer, initial))
  const [scheme, select] = useState(
    personal
      ? bearerRequired
        ? 'bearer'
        : editing
          ? profile109(route, initial)
          : 'portal'
      : preset?.scheme || 'bearer',
  )
  const [header, rename] = useState(initial)
  const [error, warn] = useState('')
  const [purpose, classify] = useState('')
  const [pending, wait] = useState(false)
  const [confirm, ask] = useState(false)
  const dialog = useRef(null),
    secret = useRef(null),
    login = useRef(null),
    emails = useRef(null),
    saving = useRef(false)
  const classifyPost = granting && target.method === 'POST' && !/[{}]/.test(target.path)
  const url = target.origin + target.path
  const http = url.startsWith('http:')
  const custom = personal || scheme === 'apikey'
  const wire = custom ? header.trim() : 'Authorization'
  const keyAllowed = validKeyHeader(wire) || (authHeader(wire) && (!custom || scheme === 'bearer'))
  const label = !personal ? '서비스 토큰' : scheme === 'portal' ? '개인 포털 토큰' : '개인 토큰'
  const restriction =
    legacy || route?.kind === 'none'
      ? '기존 호출 허용 범위에서는 인증을 추가할 수 없습니다. 관리자에게 문의하세요.'
      : store.error ||
        (!store.local && !store.sealed_required
          ? '토큰 등록은 서버를 실행하는 PC에서 진행하거나 HTTPS로 접속하세요.'
          : granting && !store.can_grant
            ? '관리자에게 이 주소와 요청 방식의 호출 허용을 요청하세요.'
            : route && !route.can_edit && !editing
              ? '이 요청의 서비스 토큰과 개인 헤더 이름은 허용된 관리자만 변경할 수 있어요.'
              : blocked108(url)
                ? '주소에서 인증 정보를 제거한 뒤 다시 시도하세요.'
                : '')
  const needBase = personal && !route?.ready
  const usedNames = [...(route?.extra_headers || []).filter((name) => !(editing && name === mode.header))]
  if (personal && route?.header) usedNames.push(route.header)
  if (!personal) usedNames.push(...personalHints)
  function reset() {
    if (secret.current) secret.current.value = ''
    warn('')
    ask(false)
  }
  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    const field = modal.querySelector('input:not([type="radio"]):not([readonly])')
    field?.focus({ preventScroll: true })
    return () => modal.close()
  }, [])
  async function save(remove = false) {
    if (saving.current || restriction || needBase) return
    if (!remove) {
      if (!keyAllowed || blocked108(wire))
        return warn('헤더 이름을 확인하세요. Authorization에는 Bearer 또는 직접 입력 방식을 사용하세요.')
      if (
        personal &&
        includes(personalHints, wire) &&
        !!includes(personalBearer, wire) !== (scheme === 'bearer')
      )
        return warn(
          includes(personalBearer, wire)
            ? '이 헤더에는 Bearer 토큰이 필요합니다.'
            : '이 헤더에는 접두사 없이 보낼 포털 토큰 또는 개인 API 키를 선택하세요.',
        )
      if (
        includes(usedNames, wire) ||
        (includes(ordinaryNames, wire) && !(mode.header && matches(mode.header, wire)))
      )
        return warn('이미 사용 중인 헤더 이름입니다. 같은 이름의 헤더를 확인하세요.')
      const input = secret.current.value.trim()
      const token = scheme === 'bearer' ? input.replace(/^Bearer(?: +|$)/i, '') : input
      if (!token || token.length > 8000 || (['bearer', 'basic'].includes(scheme) && /\s/.test(token))) {
        secret.current.focus()
        return warn('발급받은 토큰 값을 확인하세요.')
      }
      if (login.current && !login.current.value.trim()) return warn('계정 또는 이메일을 입력하세요.')
      if (classifyPost && !purpose) return warn('POST가 조회 전용인지 등록·수정 요청인지 선택해 주세요.')
      if (granting && !emails.current.validity.valid)
        return warn('추가 사용자의 이메일을 쉼표로 구분해 입력하세요.')
    }
    const payload = granting
      ? {
          grant: {
            url,
            method: target.method,
            scope: 'service',
            read: ['GET', 'HEAD', 'OPTIONS'].includes(target.method) || purpose === 'read',
            emails: emails.current.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          },
        }
      : { id: route.id, revision: route.revision }
    payload.approve_http = http
    if (personal)
      payload.personalHeader = remove
        ? { header: wire, remove: true }
        : { header: wire, profile: scheme, token: secret.current.value }
    else if (remove) payload.remove = true
    else
      Object.assign(payload, {
        name: route?.name || new URL(target.origin).hostname.slice(0, 60),
        scheme,
        header: wire,
        account: login.current?.value,
        token: secret.current.value,
        ...(ready && { keepExtras: true }),
      })
    saving.current = true
    wait(true)
    onPending?.(true)
    warn('')
    try {
      const { route: next } = await enroll109(bridge, store, payload)
      reset()
      store.save(next)
      finish(next)
    } catch (e) {
      warn(e.message)
    } finally {
      saving.current = false
      wait(false)
      onPending?.(false)
    }
  }
  const close = () => {
    if (!saving.current) {
      reset()
      cancel()
    }
  }
  return (
    <dialog
      className="authDialog109"
      ref={dialog}
      aria-label={title}
      id="tokenArea109"
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation()
        if (
          e.key === 'Enter' &&
          !e.nativeEvent.isComposing &&
          e.target.tagName === 'INPUT' &&
          e.target.type !== 'radio'
        ) {
          e.preventDefault()
          e.stopPropagation()
          save()
        }
      }}
    >
      <div className="line109">
        <h2>{title}</h2>
        <button
          type="button"
          className="light108"
          aria-label={title + ' 닫기'}
          disabled={pending}
          onClick={close}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {store.sealed_required && <EnrollmentNotice109 />}
      {restriction ? (
        <p role="alert">{restriction}</p>
      ) : needBase ? (
        <>
          <p>
            서비스와 개인 토큰을 함께 보내려면 인증에서 서비스 토큰을 먼저 등록하세요. 연결한 뒤 헤더에서
            개인 토큰을 추가할 수 있습니다.
          </p>
          <div className="authActions109">
            {granting && !serviceHint && (
              <button
                type="button"
                className="light108"
                onClick={() =>
                  toggleToken({ legacyEditor: true, defaultKind: 'personal', header: mode.header })
                }
              >
                개인 토큰만 사용
              </button>
            )}
            <button type="button" className="primary108" onClick={() => toggleToken({})}>
              서비스 토큰 등록
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={'authScope109' + (personal ? ' private109' : '')}>
            <strong>
              {personal ? (
                <>
                  <UserRound size={16} aria-hidden="true" />
                  개인별
                </>
              ) : (
                <>
                  <ShieldCheck size={16} aria-hidden="true" />
                  서비스 공용
                </>
              )}
            </strong>
            <p>
              {personal
                ? route.kind === 'service'
                  ? '실행하는 사람마다 본인의 토큰을 사용합니다. 서비스 토큰은 그대로 유지됩니다.'
                  : '내 계정으로 실행할 때만 전송합니다.'
                : '이 API를 사용할 권한이 있는 계정이 같은 토큰을 사용합니다.'}
            </p>
          </div>
          <small>
            {target.method} {url}
          </small>
          {!personal && (
            <div className="authOther109">
              <button
                type="button"
                className="light108"
                disabled={pending}
                onClick={() => {
                  reset()
                  toggleToken({ legacyEditor: true, advanced: true, purpose })
                }}
              >
                다른 인증 방식
              </button>
              <small>{granting ? '개인별 · 인증 없음 · 추가 헤더' : '추가 헤더 · 연결 이름'}</small>
            </div>
          )}
          {classifyPost && (
            <div className="postPurpose109" role="radiogroup" aria-label="POST 용도">
              <b>POST 용도</b>
              {['read', 'write'].map((v, i) => (
                <label key={v}>
                  <input
                    type="radio"
                    name="authPurpose109"
                    checked={purpose === v}
                    onChange={() => {
                      classify(v)
                      warn('')
                    }}
                    disabled={pending}
                  />
                  {i ? '등록·수정' : '조회 전용'}
                </label>
              ))}
              {purpose === 'write' && <small>시험할 때는 전송하지 않고 요청만 미리 봐요.</small>}
            </div>
          )}
          <label className="stack109">
            {personal ? '토큰 종류' : '인증 방식'}
            <Select109
              value={scheme}
              label={personal ? '토큰 종류' : '인증 방식'}
              disabled={pending || bearerRequired || (!personal && !!serviceHint)}
              onChange={(next) => {
                reset()
                select(next)
                if (!personal) rename(next === 'apikey' && route?.scheme === 'apikey' ? route.header : '')
              }}
            >
              {Object.entries(personal ? personalTypes : schemes).map(([key, text]) => (
                <option key={key} value={key}>
                  {text}
                </option>
              ))}
            </Select109>
          </label>
          {custom && (
            <label className="stack109">
              헤더 이름
              <input
                aria-label={personal ? '개인 토큰 헤더 이름' : '서비스 API 키 헤더 이름'}
                value={header}
                readOnly={personal ? !!mode.header : !!serviceHint}
                disabled={pending}
                onChange={(e) => {
                  reset()
                  rename(e.target.value)
                }}
                autoComplete="off"
                spellCheck="false"
                autoCapitalize="off"
                placeholder={personal ? '예) X-Pygw-Secret-Dbgw' : '예) X-API-Key'}
              />
            </label>
          )}
          {scheme === 'basic' && (
            <label className="stack109">
              계정 또는 이메일
              <input ref={login} autoComplete="off" disabled={pending} />
            </label>
          )}
          <label className="stack109">
            {label}
            <input
              type="password"
              autoComplete="new-password"
              ref={secret}
              disabled={pending}
              placeholder="발급받은 토큰을 붙여넣으세요"
              autoCapitalize="off"
              spellCheck="false"
              onInput={() => {
                warn('')
                ask(false)
              }}
            />
          </label>
          <div className="authWire109">
            <KeyRound size={15} aria-hidden="true" />
            <code>
              {wire && keyAllowed && !blocked108(wire) ? wire : '헤더 이름'}:{' '}
              {scheme === 'bearer' ? 'Bearer ' : scheme === 'basic' ? 'Basic ' : ''}
              {mask}
            </code>
          </div>
          {scheme === 'raw' && <small>접두사가 필요한 경우 함께 입력하세요.</small>}
          {granting && (
            <label className="stack109">
              사용자 추가 (선택)
              <input
                ref={emails}
                type="email"
                aria-label="추가 사용자 이메일"
                disabled={pending}
                multiple
                autoComplete="off"
                placeholder="활성 계정 이메일을 쉼표로 구분"
              />
              <small>기본은 나만 사용해요. 추가한 사용자도 같은 서비스 토큰으로 호출해요.</small>
            </label>
          )}
          <small>
            {store.persistent
              ? '이 PC의 Windows 계정으로 암호화해 저장해요.'
              : '이 서버에서는 재시작할 때 토큰을 다시 등록해야 해요.'}
          </small>
          {http && <p className="authWarning109">HTTP는 토큰을 암호화하지 않아요.</p>}
          {!personal && ready && !matches(wire, route.header) && (
            <p className="authWarning109">
              교체하면 기존 {route.header} 헤더는 전송되지 않아요. 둘 다 필요하면 헤더에서 개인 토큰을
              추가하세요.
            </p>
          )}
          {!personal && ready && (
            <p className="authWarning109">
              서비스 토큰을 변경하거나 해제하면 모든 사용자가 개인 토큰과 사용자 증명을 다시 등록해야
              합니다.
            </p>
          )}
          {personal && !editing && route.kind === 'service' && (
            <p>추가하면 이 API를 호출하는 모든 사용자가 해당 헤더에 본인의 토큰을 등록해야 합니다.</p>
          )}
          {confirm && (
            <p className="authWarning109" role="status">
              {personal
                ? route.kind === 'service'
                  ? '내 계정의 이 토큰만 해제합니다. 서비스의 헤더 이름은 유지되며 호출하려면 다시 등록해야 합니다.'
                  : '내 계정의 이 토큰만 해제합니다.'
                : '모든 사용자의 서비스 연결과 추가 인증 헤더를 해제합니다.'}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="authActions109">
            {ready && (
              <button
                type="button"
                className="light108"
                disabled={pending}
                onClick={() => (confirm ? save(true) : ask(true))}
              >
                {confirm ? '연결 해제 확인' : '연결 해제'}
              </button>
            )}
            <button type="button" className="light108" onClick={close} disabled={pending}>
              취소
            </button>
            <button type="button" className="primary108" disabled={pending} onClick={() => save()}>
              {pending ? '저장 중' : ready ? '변경' : '연결'}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
