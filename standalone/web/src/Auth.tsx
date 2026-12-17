import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LoaderCircle, LogOut, KeyRound, Settings2 } from 'lucide-react'
import { message, request } from './api'
import type { Session } from './api'
import logo from './logo.svg'

export function Brand() {
  return (
    <span className="identity">
      <img alt="" src={logo} width="30" height="30" />
      EES Workflow
    </span>
  )
}

function Password({
  label,
  name,
  autoFocus = false,
}: {
  label: string
  name: string
  autoFocus?: boolean
}) {
  const [visible, show] = useState(false)
  return (
    <div className="identityField">
      <label htmlFor={'secret-' + name}>{label}</label>
      <div className="secret">
        <input
          id={'secret-' + name}
          type={visible ? 'text' : 'password'}
          name={name}
          required
          minLength={name === 'current' ? 1 : 12}
          maxLength={256}
          autoFocus={autoFocus}
          autoComplete={name === 'current' ? 'current-password' : 'new-password'}
        />
        <button
          className="icon"
          type="button"
          aria-label={label + (visible ? ' 숨기기' : ' 보기')}
          aria-pressed={visible}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  )
}

export function Credentials({
  session,
  ready,
  notice = '',
}: {
  session?: Session
  ready: (value: Session) => void
  notice?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setError('')
    if (session && form.get('password') !== form.get('repeat')) {
      setError('새 비밀번호가 일치하지 않습니다.')
      return
    }
    setBusy(true)
    try {
      const body = session
        ? { current: form.get('current'), password: form.get('password') }
        : { email: form.get('email'), password: form.get('current') }
      ready(await request<Session>(session ? 'password' : 'login', { body, session }))
    } catch (failure) {
      setError(message(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="identityForm" onSubmit={submit} aria-busy={busy}>
      {session ? (
        <p className="formHint">
          {session.user.email}
          <br />새 비밀번호는 12자 이상으로 설정해 주세요.
        </p>
      ) : (
        <label className="identityField">
          이메일
          <input
            type="email"
            name="email"
            placeholder="name@company.com"
            spellCheck="false"
            autoCapitalize="none"
            maxLength={254}
            autoComplete="username"
            autoFocus
            required
          />
        </label>
      )}
      <Password
        name="current"
        autoFocus={!!session}
        label={session ? (session.user.must_change ? '임시 비밀번호' : '현재 비밀번호') : '비밀번호'}
      />
      {session && (
        <>
          <Password name="password" label="새 비밀번호" />
          <Password name="repeat" label="새 비밀번호 확인" />
        </>
      )}
      {(error || notice) && (
        <div role="alert" className="formIssue">
          {error || notice}
        </div>
      )}
      <button className="btn primary identitySubmit" type="submit" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle className="turn" size={18} />
            확인 중
          </>
        ) : (
          <>
            {session ? '비밀번호 변경' : '로그인'}
            <ArrowRight size={17} />
          </>
        )}
      </button>
    </form>
  )
}

export function Login({
  session,
  ready,
  logout,
  notice,
}: {
  session?: Session
  ready: (value: Session) => void
  logout: () => void
  notice: string
}) {
  return (
    <main className="login">
      <div className="loginSheet">
        <Brand />
        <h1>{session ? '처음 사용할 비밀번호 설정' : '로그인'}</h1>
        <Credentials session={session} ready={ready} notice={notice} />
        {session ? (
          <button className="link" onClick={logout}>
            다른 계정으로 로그인
          </button>
        ) : (
          <p className="loginHelp">
            계정 발급이나 비밀번호 재설정은
            <br />
            업무 공간 관리자에게 요청해 주세요.
          </p>
        )}
      </div>
    </main>
  )
}

export function Profile({
  session,
  ready,
  logout,
  settings,
}: {
  session: Session
  ready: (value: Session) => void
  logout: () => void
  settings: () => void
}) {
  const [editing, setEditing] = useState(false)
  if (editing) return <Credentials session={session} ready={ready} />
  return (
    <div className="profileMenu">
      <strong>{session.user.name}</strong>
      <p className="muted">{session.user.email}</p>
      <div className="profileActions">
        {session.user.role === 'admin' && (
          <button className="jump" onClick={settings}>
            <Settings2 size={17} />
            관리 설정
          </button>
        )}
        <button className="jump" onClick={() => setEditing(true)}>
          <KeyRound size={17} />
          비밀번호 변경
        </button>
        <button className="jump" onClick={logout}>
          <LogOut size={17} />
          로그아웃
        </button>
      </div>
    </div>
  )
}
