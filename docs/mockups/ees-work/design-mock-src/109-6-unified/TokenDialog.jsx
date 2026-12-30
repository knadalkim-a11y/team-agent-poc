import { useRef, useState } from 'react'
import { LockKeyhole, KeyRound, ShieldCheck, UserRound, FlaskConical } from 'lucide-react'
import { Modal, Select } from '../109-3-unified/ui.jsx'
import { schemes, personalTypes, linkPersonal, linkService, unlinkService } from './dual6.mjs'

export function TokenDialog({ d, base = false, row, close, apply }) {
  const current = base ? d.service : row
  const connected = !!current?.value
  const [scheme, select] = useState(
    base ? current?.scheme || 'bearer' : row?.profile || row?.value || 'portal',
  )
  const [name, rename] = useState(current?.name ?? '')
  const [message, warn] = useState('')
  const secret = useRef()
  const title = base ? '서비스 토큰' : '개인 토큰'
  const label = title + (connected ? ' 변경' : ' 등록')
  const custom = base && scheme === 'api'
  const wire = base && !custom ? 'Authorization' : name
  const required = current?.declared && !current.optional
  const hasPrivate = base && connected && d.headers.some((h) => h.source === 'token' && h.value)

  function reset() {
    if (secret.current) secret.current.value = ''
    warn('')
  }
  function example() {
    if (!wire.trim())
      rename(
        base
          ? 'X-API-Key'
          : scheme === 'portal'
            ? 'X-Pygw-Secret-Dbgw'
            : scheme === 'bearer'
              ? 'Authorization'
              : 'X-User-Key',
      )
    secret.current.value = base ? 'service-example' : 'personal-example'
    warn('')
    secret.current.focus()
  }
  function submit(e) {
    e.preventDefault()
    if (!secret.current.value.trim()) return warn('예시 채우기를 누르거나 시험용 문자열을 입력하세요.')
    try {
      const patch = base ? linkService(d, scheme, wire) : linkPersonal(d, row?.id, wire, scheme)
      reset()
      apply(patch)
    } catch (e) {
      warn(e.message)
    }
  }
  function unlink() {
    reset()
    apply(
      base ? unlinkService(d) : { headers: d.headers.map((h) => (h === row ? { ...h, value: '' } : h)) },
    )
  }
  return (
    <Modal title={label} close={close}>
      <form className="credentialForm" onSubmit={submit} autoComplete="off">
        <div className="credentialFields">
          <div className={'scopeInfo ' + (base ? 'shared' : 'private')}>
            {base ? <ShieldCheck /> : <UserRound />}
            <div>
              <strong>{base ? '서비스 공용' : '개인별'}</strong>
              <p>
                {base
                  ? '이 API를 사용할 권한이 있는 계정이 같은 토큰을 사용합니다.'
                  : '실행하는 사람마다 본인의 토큰을 사용합니다. 서비스 토큰은 그대로 유지됩니다.'}
              </p>
            </div>
          </div>
          <label className="secretField">
            <span>{base ? '인증 방식' : '토큰 종류'}</span>
            <Select
              title={base ? '인증 방식' : '토큰 종류'}
              value={scheme}
              onChange={(s) => {
                select(s)
                if (base) rename(s === 'api' && current?.scheme === 'api' ? current.name : '')
                reset()
              }}
            >
              {Object.entries(base ? schemes : personalTypes)
                .filter(([k]) =>
                  base && current?.declared ? k === current.scheme : !row?.bearer || k === 'bearer',
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </Select>
          </label>
          {(custom || !base) && (
            <label className="secretField">
              <span>헤더 이름</span>
              <input
                aria-label={base ? '서비스 API 키 헤더 이름' : '개인 토큰 헤더 이름'}
                value={name}
                readOnly={!!current?.declared}
                autoComplete="off"
                spellCheck="false"
                placeholder={base ? '예) X-API-Key' : '예) X-Pygw-Secret-Dbgw'}
                onChange={(e) => {
                  rename(e.target.value)
                  reset()
                }}
              />
            </label>
          )}
          <div className="secretField">
            <div className="secretLabel">
              <label htmlFor="demo-secret">
                {base ? '서비스 토큰' : scheme === 'portal' ? '개인 포털 토큰' : '개인 토큰'}
              </label>
              <button type="button" className="link" onClick={example}>
                <FlaskConical />
                예시 채우기
              </button>
            </div>
            <div className="secretBox">
              <LockKeyhole />
              <input
                id="demo-secret"
                type="password"
                autoComplete="new-password"
                ref={secret}
                placeholder="시험용 문자열만 입력하세요"
                spellCheck="false"
                onInput={() => warn('')}
              />
            </div>
            <small>실제 토큰은 입력하지 마세요. 입력한 값은 저장하거나 전송하지 않습니다.</small>
          </div>
          <div className="wireLine">
            <KeyRound />
            <code>
              {wire.trim() || '헤더 이름'}: {scheme === 'bearer' ? 'Bearer ' : ''}••••••••
            </code>
          </div>
          {base && connected && wire.toLowerCase() !== current.name.toLowerCase() && (
            <p className="changeWarning">기본 인증을 변경하면 기존 {current.name} 헤더는 빠집니다.</p>
          )}
          {hasPrivate && (
            <p className="changeWarning">
              서비스 토큰을 바꾸거나 해제하면 개인 토큰을 다시 등록해야 합니다.
            </p>
          )}
          {required && connected && (
            <p className="rowNote">
              명세상 필수입니다. 연결을 해제하면 다시 등록해야 시험할 수 있습니다.
            </p>
          )}
          {message && <p role="alert">{message}</p>}
        </div>
        <footer>
          {connected && (
            <button type="button" className="link disconnect" onClick={unlink}>
              연결 해제
            </button>
          )}
          <button type="button" className="link" onClick={close}>
            취소
          </button>
          <button className="primary" type="submit">
            {connected ? '변경' : '연결'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
