import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { LoaderCircle } from 'lucide-react'
import { Login } from './Auth'
import { request, workspaceClient, message, APIError } from './api'
import type { Session } from './api'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/noto-sans-kr/wght.css'
import './theme.css'
import './atlas.css'
import './guide.css'
import './taskFlow.css'
import './catalog.css'
import './actions.css'
import './shell.css'
import './signup.css'
import './connections/connections.css'
import './connections/author.css'
import './builder/work.css'
import './builder/graph.css'
import './builder/small.css'
import './builder/canvas.css'
import './builder/editor.css'
import './builder/adaptive.css'
import './builder/builder.css'
import './workbench/theme.css'
import './workbench/live.css'
import './workbench/paths.css'
import './clarity.css'
import './flow83.css'
import './unit84.css'
import './inspector85.css'
import './workflow86.css'
import './api87/design.css'
import './tools88/design.css'
import './graph89/design.css'
import './io91/design.css'
import './workspace92/Theme.jsx'
import './workspace92/theme.css'
import './workspace92/design.css'
import './workspace92/overrides.css'
import './flow93/design.css'
import './workspace94/layout.css'
import './sim95/style.css'
import './verify96/style.css'

const Workspace = lazy(() => import('./index.jsx'))
type State = { user: null } | Session
const signedOut: State = { user: null }
const sessionEvent = 'ees:session-changed'

function Loading() {
  return (
    <div className="pending start" role="status">
      <LoaderCircle size={18} className="turn" />
      업무 공간을 여는 중입니다.
    </div>
  )
}

function Root() {
  const [state, set] = useState<State>()
  const [issue, warn] = useState('')
  const [retry, reset] = useState(0)
  const [out, setOut] = useState(false)

  function announce() {
    try {
      localStorage.setItem(sessionEvent, String(Date.now()))
    } catch {
      /* API also checks on every call. */
    }
  }
  const expire = useCallback(() => {
    set(signedOut)
    warn('로그인 정보가 변경되었습니다. 다시 로그인해 주세요.')
  }, [])
  const session = state?.user ? state : undefined
  const client = useMemo(() => session && workspaceClient(session, expire), [session, expire])
  useEffect(
    () => () => {
      client?.dispose()
    },
    [client],
  )
  useEffect(() => {
    const controller = new AbortController()
    request<State>('session', { signal: controller.signal })
      .then(set)
      .catch((error) => {
        if (!controller.signal.aborted) warn(message(error))
      })
    return () => controller.abort()
  }, [retry])
  useEffect(() => {
    const pending = new AbortController()
    const changed = (e: StorageEvent) => {
      if (session && e.key === sessionEvent) expire()
    }
    const verify = async () => {
      if (!session || document.hidden) return
      try {
        const next = await request<State>('session', { signal: pending.signal })
        if (!pending.signal.aborted && (!next.user || next.csrf !== session.csrf)) expire()
      } catch {
        /* Retain in-progress changes on a transient outage. */
      }
    }
    window.addEventListener('storage', changed)
    document.addEventListener('visibilitychange', verify)
    const timer = window.setInterval(verify, 60_000)
    return () => {
      pending.abort()
      window.removeEventListener('storage', changed)
      document.removeEventListener('visibilitychange', verify)
      window.clearInterval(timer)
    }
  }, [session, expire])

  function ready(next: Session) {
    warn('')
    set(next)
    announce()
  }
  async function logout() {
    if (out || !session) return
    setOut(true)
    try {
      await request('logout', { session, body: {} })
      window.history.replaceState(null, '', '/')
      warn('')
      set(signedOut)
      announce()
    } catch (error) {
      if (error instanceof APIError && error.status === 401) expire()
      else warn('로그아웃하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      setOut(false)
    }
  }

  if (!state)
    return issue ? (
      <div className="pending start" role="alert">
        {issue}
        <button
          className="btn primary"
          onClick={() => {
            warn('')
            reset((v) => v + 1)
          }}
        >
          다시 시도
        </button>
      </div>
    ) : (
      <Loading />
    )
  if (!session || session.user.must_change || !client)
    return (
      <Login
        key={session?.user.id || 'guest'}
        ready={ready}
        logout={logout}
        session={session}
        notice={issue}
      />
    )
  return (
    <Suspense fallback={<Loading />}>
      <Workspace
        key={session.user.id + '-' + session.user.revision}
        bridge={client}
        session={session}
        ready={ready}
        logout={logout}
        issue={issue}
      />
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
