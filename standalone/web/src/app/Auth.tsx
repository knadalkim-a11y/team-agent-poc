import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft,
  Check,
  Clock3,
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LogOut,
  KeyRound,
  Settings2,
} from 'lucide-react'
import { APIError, message, request } from '../shared/api'
import type { Session } from '../shared/api'
import logo from '../logo.svg'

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
  pending,
}: {
  pending?: () => void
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
      if (pending && failure instanceof APIError && failure.code === 'signup_pending') pending()
      else setError(message(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="identityForm" onSubmit={submit} aria-busy={busy}>
      {session ? (
        <p className="formHint">
          {session.user.email}
          <br />이 앱에서만 쓸 새 비밀번호를 입력해 주세요.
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

function Signup({ sent, back }: { sent: () => void; back: () => void }) {
  const [systems, setSystems] = useState<string[]>([])
  const [issue, warn] = useState('')
  const [loading, load] = useState(true)
  const [busy, submit] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    load(true)
    warn('')
    request<{ systems: string[] }>('signup', { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setSystems(data.systems)
      })
      .catch((error) => {
        if (!controller.signal.aborted) warn(message(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) load(false)
      })
    return () => controller.abort()
  }, [attempt])

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || loading) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const selected = form.getAll('systems')
    if (!password.trim()) return warn('비밀번호를 입력해 주세요. 공백만 사용할 수는 없습니다.')
    if (password !== form.get('repeat')) return warn('두 비밀번호가 일치하지 않습니다.')
    if (!selected.length) return warn('담당 시스템을 하나 이상 선택해 주세요.')
    warn('')
    submit(true)
    try {
      await request('signup', {
        body: {
          name: String(form.get('name')).trim(),
          email: String(form.get('email')).trim(),
          password,
          systems: selected,
        },
      })
      sent()
    } catch (error) {
      warn(message(error))
    } finally {
      submit(false)
    }
  }
  return (
    <>
      <h1>회원가입</h1>
      <p className="formHint">담당 시스템을 신청하면 관리자가 확인 후 권한을 부여합니다.</p>
      <form
        className="identityForm"
        onSubmit={apply}
        onChange={() => systems.length && warn('')}
        aria-busy={busy}
      >
        <label className="identityField">
          이름
          <input
            name="name"
            autoComplete="name"
            placeholder="이름을 입력하세요"
            maxLength={120}
            required
            autoFocus
          />
        </label>
        <label className="identityField">
          사내 이메일
          <input
            type="email"
            name="email"
            placeholder="name@company.com"
            autoComplete="username"
            maxLength={254}
            required
            autoCapitalize="none"
            spellCheck="false"
          />
        </label>
        <div className="signupPair">
          <Password label="비밀번호" name="password" />
          <Password label="비밀번호 확인" name="repeat" />
        </div>
        <p className="formHint signupPasswordHint">사내 계정과 다른 비밀번호를 사용하세요.</p>
        <fieldset className="signupSystems">
          <legend>
            담당 시스템 <span>복수 선택</span>
          </legend>
          {loading ? (
            <span className="muted" role="status">
              목록을 불러오는 중입니다.
            </span>
          ) : systems.length ? (
            <div>
              {systems.map((id) => (
                <label key={id}>
                  <input type="checkbox" name="systems" value={id} />
                  <Check size={13} strokeWidth={3} aria-hidden="true" />
                  {id === 'COMMON' ? '공통' : id}
                </label>
              ))}
            </div>
          ) : (
            <button className="link" type="button" onClick={() => retry((v) => v + 1)}>
              시스템 다시 불러오기
            </button>
          )}
        </fieldset>
        {issue && (
          <p role="alert" className="formIssue">
            {issue}
          </p>
        )}
        <button className="btn primary identitySubmit" disabled={busy || !systems.length} type="submit">
          {busy && <LoaderCircle size={16} className="turn" />}가입 신청
        </button>
      </form>
      <button className="link loginBack" disabled={busy} onClick={back}>
        <ArrowLeft size={15} />
        로그인으로 돌아가기
      </button>
    </>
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
  const [screen, change] = useState<'login' | 'signup' | 'sent' | 'pending'>('login')
  const back = () => change('login')
  return (
    <main className="login">
      <div className={'loginSheet' + (screen === 'signup' ? ' signupSheet' : '')}>
        <Brand />
        {session ? (
          <>
            <h1>처음 사용할 비밀번호 설정</h1>
            <Credentials session={session} ready={ready} notice={notice} />
            <button className="link" onClick={logout}>
              다른 계정으로 로그인
            </button>
          </>
        ) : screen === 'signup' ? (
          <Signup sent={() => change('sent')} back={back} />
        ) : screen === 'login' ? (
          <>
            <h1>로그인</h1>
            <Credentials ready={ready} notice={notice} pending={() => change('pending')} />
            <div className="signupLink">
              처음 사용하시나요?
              <button className="link" onClick={() => change('signup')}>
                회원가입
              </button>
            </div>
            <p className="loginHelp">비밀번호 재설정은 관리자에게 요청해 주세요.</p>
          </>
        ) : (
          <div className="signupNotice" role="status">
            <Clock3 className="blue" size={30} />
            <h1>{screen === 'sent' ? '가입 신청을 보냈습니다' : '가입 승인 대기 중입니다'}</h1>
            <p>관리자가 승인한 후 신청할 때 정한 비밀번호로 로그인하세요.</p>
            {screen === 'sent' && (
              <p className="formHint">
                이미 가입했거나 신청한 이메일은 기존 정보가 유지됩니다. 로그인하면 승인 대기 여부를 확인할
                수 있습니다.
              </p>
            )}
            <button className="btn primary identitySubmit" autoFocus onClick={back}>
              로그인으로 돌아가기
            </button>
          </div>
        )}
      </div>
    </main>
  )
}

export function Profile({
  session,
  deployment,
  ready,
  logout,
  settings,
}: {
  session: Session
  deployment: string[][]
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
      <dl className="deployment" aria-label="배포 정보">
        {deployment.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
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
