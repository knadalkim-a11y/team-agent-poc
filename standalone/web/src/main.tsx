import '@xyflow/react/dist/base.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useScreen } from './app/useScreen'
import { createRoot } from 'react-dom/client'
import { LoaderCircle } from 'lucide-react'
import { Login } from './app/Auth'
import { request, workspaceClient, message, APIError } from './shared/api'
import type { Session } from './shared/api'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/noto-sans-kr/wght.css'
import './app/theme.css'
import './features/procedures/guide.css'
import './features/procedures/taskFlow.css'
import './features/tools/catalog.css'
import './shared/actions.css'
import './app/shell.css'
import './app/signup.css'
import './app/systems.css'
import './features/graph/work.css'
import './features/graph/graph.css'
import './features/graph/small.css'
import './features/graph/canvas.css'
import './features/graph/adaptive.css'
import './features/graph/builder.css'
import './shared/controls.css'
import './features/knowledge/clarity.css'
import './shared/dataflow/outcome.css'
import './features/execution/scope.css'
import './shared/panel.css'
import './features/execution/fields.css'
import './shared/dataflow/trace.css'
import './features/execution/procedureRun.css'
import './shared/dataflow/inspector.css'
import './shared/Theme.jsx'
import './app/colors.css'
import './features/graph/details.css'
import './app/overrides.css'
import './shared/dataflow/progress.css'
import './features/procedures/layout.css'
import './features/canvas100/visual.css'
import './features/canvas100/map98.css'
import './features/canvas100/graphPanel98.css'
import './features/canvas100/unified99.css'
import './features/canvas100/builder100.css'
import './features/canvas100/sheet101.css'
import './features/canvas100/http101.css'
import './features/canvas100/workflow102.css'
import './features/canvas100/review103.css'
import './features/canvas100/review104.css'
import './features/canvas100/compose105.css'

const loadWorkspace = () => import('./app/Workspace.jsx')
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
  const Workspace = useScreen(session && !session.user.must_change ? loadWorkspace : undefined)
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
  if (!Workspace) return <Loading />
  return (
    <Workspace
      key={session.user.id + '-' + session.user.revision}
      bridge={client}
      session={session}
      ready={ready}
      logout={logout}
      issue={issue}
    />
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
