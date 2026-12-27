import { Theme92 } from './workspace92/Theme.jsx'
import { Confirmations } from './Confirmation'
import { clearContinuity92 } from './workspace92/continuity.js'
import { clear94 } from './workspace94/session.js'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScopeControl, ScopePicker } from './connections/Scope.jsx'
import { scopedGraph, selectedSystems } from './connections/scope.js'
import { useNavigation } from './navigation.jsx'
import { destination, home, hrefFor } from './routes.js'
import logo from './logo.svg'
import { Profile, Brand } from './Auth'
import Finder from './Finder.jsx'
const Admin = React.lazy(() => import('./Admin'))
import {
  Search,
  Settings2,
  ChevronsUpDown,
  UserRound,
  Braces,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  History,
  Map as MapIcon,
  PanelLeft,
  PanelsTopLeft,
  RefreshCw,
  Star,
  X,
} from 'lucide-react'
import { closed, indexGraph, procedureRuns } from './model.js'
import { Empty, Icon, Modal, Workspace, useMedia, useWork } from './shared.jsx'
const ToolForm = React.lazy(() => import('./ToolForm.jsx'))
import Studio from './StudioEntry.jsx'
const Perform = React.lazy(() => import('./Perform.jsx'))
const menus = [
  ['map', '업무 지도', MapIcon],
  ['guide', '업무 절차', PanelsTopLeft],
  ['records', '실행 기록', History],
  ['tools', '도구', Braces],
]
const loadSpace = {
  map: () => import('./Atlas.jsx'),
  guide: () => import('./Guide.jsx'),
  records: () => import('./Records.jsx'),
  tools: () => import('./Tools.jsx'),
}
const spaces = Object.fromEntries(Object.entries(loadSpace).map(([k, load]) => [k, React.lazy(load)]))
// Keep the same destinations when the rail gives way to the active procedure or editor.
function WorkspaceLinks({ editor, api, returnToDraft }) {
  const { active, go } = useWork()
  const current = api ? 'tools' : active[0]
  function link(space, content, className, key) {
    const next = destination(space)
    return (
      <a
        key={key}
        className={className}
        href={hrefFor(next)}
        aria-current={current === key ? 'page' : undefined}
        onClick={(event) => {
          if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
          event.preventDefault()
          if (returnToDraft && space === 'guide') returnToDraft()
          else go(next, true)
        }}
      >
        {content}
      </a>
    )
  }
  return (
    <>
      {!editor &&
        link(
          home.space,
          <>
            <img alt="" width="20" height="20" src={logo} />
            EES Workflow
          </>,
          'spaceHome',
        )}
      {menus.map(([key, label, Mark]) =>
        link(
          key,
          <>
            {!editor && <Mark size={15} />}
            {label}
          </>,
          'spaceLink',
          key,
        ),
      )}
    </>
  )
}

function Side({ isDrawer, hide, help }) {
  const { active, data, go, pins, recent, panel, guide, tools, user } = useWork()
  const roleName =
    user.role === 'admin' ? '관리자' : data?.managed_systems.length ? '절차 관리자' : '업무 사용자'
  const visited = recent.map((id) => data?.byId.get(id)).filter(Boolean)
  const count = data?.ongoing.size || 0
  const favorites = pins.flatMap((pin) => {
    const api = pin.startsWith('api:')
    const item = api ? data?.toolById.get(pin.slice(4)) : data?.byId.get(pin.slice(5))
    if (!item) return []
    return [
      <button
        key={pin}
        className="navItem sPin"
        title={item.name}
        onClick={() => (api ? tools(item) : guide(item))}
      >
        {api ? <Braces size={15} /> : <ClipboardList size={15} />}
        <span>{item.name}</span>
      </button>,
    ]
  })
  return (
    <aside className="rail sRail" aria-label="워크스페이스 탐색">
      <div className="brand">
        <button className="home" aria-label="EES Workflow 홈" onClick={() => go(home, true)}>
          <Brand />
        </button>
        {isDrawer && (
          <Icon label="메뉴 닫기" onClick={hide} autoFocus>
            <X size={18} />
          </Icon>
        )}
      </div>
      <div className="navScroll">
        <nav className="sMain" aria-label="주 메뉴">
          <ScopeControl />
          {menus.map(([key, label, Mark]) => (
            <div key={key} className="sEntry">
              {key === 'tools' && <h5>관리</h5>}
              <button
                className={'navItem ' + (key === active[0] ? 'selected' : '')}
                title={label}
                data-space={key}
                aria-current={active[0] === key ? 'page' : undefined}
                onClick={() => go(destination(key), true)}
              >
                <Mark size={18} />
                <span>{label}</span>
                {key === 'guide' && count > 0 && (
                  <b
                    className="count"
                    aria-label={'진행 중인 절차 ' + count + '개'}
                    title={'진행 중인 절차 ' + count + '개'}
                  >
                    {count}
                  </b>
                )}
              </button>
            </div>
          ))}
        </nav>
        <div className="pins">
          <h5>
            <Star size={13} />
            즐겨찾기
          </h5>
          {favorites.length ? (
            favorites
          ) : (
            <p>절차나 API에 별표를 표시하면 이곳에서 바로 열 수 있습니다.</p>
          )}
        </div>
        {visited.length > 0 && (
          <div className="pins recent">
            <h5>
              <History size={13} />
              최근 본 절차
            </h5>
            {visited.map((proc) => (
              <button
                key={proc.id}
                className="navItem sPin"
                title={proc.system_id + ' · ' + proc.name}
                onClick={() => guide(proc)}
              >
                <i className={proc.category} />
                <span>{proc.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {isDrawer && data && (
        <button className="navItem foot" onClick={() => panel('finder')}>
          <Search size={16} />
          전체 검색
        </button>
      )}
      <Theme92 />
      <button
        className="navItem foot"
        aria-label="사용법과 단축키"
        title="사용법과 단축키"
        onClick={help}
      >
        <CircleHelp size={16} />
        <span>사용법과 단축키</span>
      </button>
      {user.role === 'admin' && (
        <button className="navItem foot" onClick={() => panel('admin')}>
          <Settings2 size={16} />
          관리 설정
        </button>
      )}
      <button className="profile" title="내 계정" aria-haspopup="dialog" onClick={() => panel('account')}>
        <span aria-hidden="true">{user.name.slice(0, 1)}</span>
        <div>
          <strong>
            <span className="visuallyHidden">내 계정 </span>
            {user.name}
          </strong>
          <small>{roleName}</small>
        </div>
        <ChevronsUpDown size={15} />
      </button>
    </aside>
  )
}

function Help({ close }) {
  return (
    <Modal title="사용법과 단축키" close={close}>
      <h3>처음 사용한다면</h3>
      <p>
        업무 절차에서 담당 시스템의 절차를 열고 ‘전체 실행’을 누르세요. 오른쪽에 첫 작업의 입력이
        보입니다. 시험도 연결된 API를 호출합니다. 실제 수행만 실행 기록에 남습니다.
      </p>
      <h3>직접 절차를 만들 때</h3>
      <p>
        절차 등록에서 평소 일하는 순서대로 단계와 작업을 적으세요. 필요한 결과를 적고 API를 찾거나,
        담당자가 직접 확인할 항목을 지정합니다. 앞선 작업의 결과가 필요하면 다음 작업에 전달을 누르세요.
      </p>
      <p>
        관리자는 도구에서 API 문서를 열거나 요청 경로와 입력을 직접 설정할 수 있습니다. 시험 조회는 허용된
        서비스에 실제로 요청합니다. 시험값은 수행할 때 다시 입력합니다.
      </p>
      <h3>시험하고 검증 기준 남기기</h3>
      <p>
        편집에서 ‘시험 실행’으로 한 번 따라가세요. 결과에서 ‘검증 기준 만들기’를 누르고 다음에도 지킬
        항목을 선택합니다. 절차를 고친 뒤에는 ‘시뮬레이션’에서 같은 상황으로 다시 비교할 수 있습니다. 실제
        API 연결이나 현장 확인 결과는 검증하지 않습니다.
      </p>
      <h3>작업 흐름을 읽는 법</h3>
      <p>
        선은 작업 순서, 갈림길의 문구는 실행 조건입니다. API 이름을 누르면 오른쪽에서 입력과 출력을
        봅니다. 전달된 값을 누르면 값을 보낸 API와 받은 API를 함께 볼 수 있습니다.
      </p>
      <h3>진행 중인 업무와 실행 기록</h3>
      <p>
        업무 절차에서 진행 중인 절차를 골라 이어서 수행하세요. 다른 담당자가 시작한 업무도 권한이 있으면
        같은 회차에서 이어갑니다. 마치거나 취소한 회차는 실행 기록에 남습니다.
      </p>
      <h3>지도를 읽는 법</h3>
      <p>
        시스템에서 게시 절차를 고른 뒤 단계와 작업을 펼쳐 보세요. 같은 API를 쓰는 작업도 각각 따로
        보입니다.
      </p>
      <p>
        점선은 소속, 파란 화살표는 먼저 마칠 작업, 초록 화살표는 결과와 입력의 연결입니다. 설정과 실행
        기록은 각각 게시한 판과 수행 당시의 판을 따릅니다.
      </p>
      <p>
        업무 절차에서 초안을 작성하고 게시하거나, 게시한 판으로 업무를 시작하세요. 도구에서는 API를
        등록하고 시험할 수 있습니다. 즐겨찾기는 이 브라우저에서 계정별로 유지됩니다.
      </p>
      <h3>조작</h3>
      <p>
        전체 검색은 <kbd>Ctrl</kbd> + <kbd>K</kbd>, 현재 화면 검색은 <kbd>/</kbd>, 이동은 드래그 또는
        방향키, 확대와 축소는 휠 또는 <kbd>+</kbd> <kbd>−</kbd>입니다. <kbd>Esc</kbd>로 열린 창을
        닫습니다.
      </p>
    </Modal>
  )
}

const systemOf = (data, initial) =>
  data.managed_systems.includes(initial.system) ? initial.system : data.managed_systems[0]
function Header({ children, tabs, title, onRefresh, procedureTitle, surface }) {
  const {
    active,
    depth,
    showNav,
    narrow,
    drawer,
    setDrawer,
    setCompact,
    compact,
    loading,
    refresh,
    back,
    panel,
    action,
  } = useWork()
  return (
    <header
      className={
        'bar ' + (procedureTitle ? 'procedureBar' : tabs ? 'mapTop' : surface ? 'surfaceBar' : '')
      }
    >
      <Icon
        label={(narrow ? drawer : !compact) ? '메뉴 접기' : '메뉴 펼치기'}
        aria-expanded={narrow ? drawer : !compact}
        onClick={() => {
          if (narrow) setDrawer(!drawer)
          else setCompact(!compact)
        }}
      >
        <PanelLeft size={18} />
      </Icon>
      {!procedureTitle && <span className="rule" />}
      {(depth > 0 || action) && (
        <Icon label="이전 화면" onClick={back}>
          <ChevronLeft size={17} />
        </Icon>
      )}
      {procedureTitle || <h1>{title || active[1]}</h1>}
      {tabs}
      <span className="grow" />
      {children}
      {!action && !procedureTitle && (
        <Icon
          label="새로고침"
          className="refresh"
          disabled={loading}
          onClick={onRefresh || (() => refresh())}
        >
          <RefreshCw size={15} />
        </Icon>
      )}
      {!action && !procedureTitle && !narrow && (
        <Icon label="전체 검색" aria-keyshortcuts="Control+k Meta+k" onClick={() => panel('finder')}>
          <Search size={17} />
        </Icon>
      )}
      {!showNav && !action && !procedureTitle && (
        <Icon label="내 계정" className="topAccount" onClick={() => panel('account')}>
          <UserRound size={17} />
        </Icon>
      )}
    </header>
  )
}

function App({ bridge, session, ready: onSession, logout, issue }) {
  useEffect(
    () => () => {
      clearContinuity92()
      clear94()
    },
    [bridge],
  )
  const { initial, memory, read } = bridge
  const locks = useRef({ dirty: false, pending: false })
  const [overlay, setOverlay] = useState('')
  const nav = useNavigation(locks, () => {
    setOverlay('')
    setDrawer(false)
    setNote('')
    setHelp(false)
  })
  const { route, action, go, patch, back, depth, replaceAction } = nav
  const panel = (name) => {
    if (locks.current.pending) return
    if (action && name !== 'finder') {
      setDrawer(false)
      setNote('입력 화면을 닫은 뒤 계정과 설정을 열 수 있습니다.')
      return
    }
    setDrawer(false)
    setOverlay(name)
  }
  const [chosenSystems, setSystems] = useState(memory.systems || [])
  const [pins, setPins] = useState(memory.pins || [])
  const [recent, setRecent] = useState(memory.recent || [])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState(false)
  const [snapshot, setSnapshot] = useState(null)
  const [note, setNote] = useState('')
  const [help, setHelp] = useState(false)
  const [compact, setCompact] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const node = useRef(),
    request = useRef()
  const narrow = useMedia('(max-width: 1240px)')
  const showNav = !narrow || drawer
  const runId = route.run || ''
  // Editing and running use the full, permission-checked workspace endpoint.
  // Suspend periodic map reads while a form is active. A one-off count
  // refresh must never unmount an open form on a network error.
  const inAction = Boolean(action)
  // Fetch just the active screen while its workspace is loading. A route
  // change still uses Suspense and the usual server-side access checks.
  useEffect(() => {
    if (!snapshot && !inAction) loadSpace[route.space]().catch(() => {})
  }, [snapshot, inAction, route.space])
  const refresh = useCallback(
    async (quiet = false) => {
      request.current?.abort()
      const ctrl = (request.current = new AbortController())
      if (!quiet) setLoading(true)
      try {
        const data = await read(runId, ctrl.signal)
        if (data && !ctrl.signal.aborted) {
          setSnapshot(indexGraph(data))
          setFailure(false)
        }
      } catch {
        if (!ctrl.signal.aborted && !inAction) {
          setSnapshot(null)
          setFailure(true)
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    },
    [runId, read, inAction],
  )
  useEffect(() => {
    if (inAction) return () => request.current?.abort()
    refresh()
    const timer = setInterval(() => {
      if (!document.hidden) refresh(true)
    }, 30000)
    function visible() {
      if (!document.hidden) refresh(true)
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      request.current?.abort()
    }
  }, [refresh, inAction])
  useEffect(() => {
    setDrawer(false)
  }, [narrow])
  const unfiltered = (snapshot?.record?.id || '') === runId ? snapshot : null
  const data = useMemo(
    () => procedureRuns(scopedGraph(unfiltered, selectedSystems(unfiltered, chosenSystems, route))),
    [unfiltered, chosenSystems, route],
  )
  useEffect(() => {
    if (!route.alias || !unfiltered) return
    const proc = unfiltered.workflows.find((item) => item.alias === route.alias)
    patch({ alias: undefined, id: proc?.id, version: proc?.version, list: !proc })
  }, [route.alias, unfiltered])
  function chooseSystems(items) {
    if (locks.current.pending || action) return
    memory.systems = items
    bridge.persistSystems(items)
    setSystems(items)
    go(destination(route.space), true)
  }
  const opened = route.space === 'guide' && route.id ? data?.byId.get(route.id) : null
  useEffect(() => {
    if (
      !opened ||
      (route.version != null && opened.version !== route.version) ||
      memory.recent?.[0] === opened.id
    )
      return
    memory.recent = [opened.id, ...(memory.recent || []).filter((id) => id !== opened.id)].slice(0, 4)
    setRecent(memory.recent)
  }, [opened, route.version, memory])
  function togglePin(id) {
    memory.pins = pins.includes(id) ? pins.filter((pin) => pin !== id) : [id, ...pins]
    bridge.persistPins(memory.pins)
    setPins(memory.pins)
  }
  const guide = (proc, job, reader = false) =>
    go({ space: 'guide', id: proc.id, version: proc.version, job: job?.ownerId || job?.id, reader })
  const tools = (tool, job, proc) =>
    go({ space: 'tools', tool: tool.id, job: job?.id, id: proc?.id, version: proc?.version })
  const map = (view, proc, job) =>
    go({ space: 'map', view, id: proc?.id, version: proc?.version, job: job?.id })
  const records = (proc, job) =>
    go({ space: 'records', id: proc?.id, version: job ? proc?.version : undefined, job: job?.id })
  const record = (run, jobId = '', attempt = '') => go({ space: 'records', run, job: jobId, attempt })
  function launch(args) {
    if (locks.current.pending) return
    try {
      bridge.checkAction(args)
      nav.open(args)
    } catch (error) {
      setNote(error.message || '연결 상태를 확인해 주세요.')
    }
  }
  function resume(run, jobId) {
    if (run.unit84 && run.published)
      return go({
        space: 'guide',
        id: run.workflow_id,
        version: run.version,
        job: jobId || run.current_job,
        resume84: run.id,
      })
    launch({
      kind: 'work',
      workflowId: run.workflow_id,
      runId: run.id,
      systemId: run.system_id,
      factoryId: run.factory_id,
      jobId,
    })
  }
  function finish(next, message = '') {
    nav.finish(next)
    setNote(message)
  }
  const editor = { bridge, locks: locks.current, action, finish, replaceAction, back }
  const toolForm = ['api', 'register', 'test'].includes(action?.kind)
  const running = ['work', 'record', 'trial'].includes(action?.kind)
  function register() {
    launch({ kind: 'new', systemId: systemOf(data, initial) })
  }
  // Old record bookmarks can still name an open run. Show the procedure
  // and its resume control without dispatching a command on page load.
  const liveBookmark =
    route.space === 'records' && data?.record && !closed(data.record) ? data.record : null
  useEffect(() => {
    if (!liveBookmark || action) return
    const proc = data.byId.get(liveBookmark.workflow_id)
    go(
      {
        space: 'guide',
        id: liveBookmark.workflow_id,
        version: proc?.version,
        job: proc?.version === liveBookmark.version ? route.job : undefined,
      },
      true,
    )
  }, [liveBookmark, action])
  const space =
    action?.kind === 'record' ? 'records' : (action && !toolForm) || liveBookmark ? 'guide' : route.space
  const active = menus.find((row) => row[0] === space)
  const Screen = spaces[route.space]
  useEffect(() => {
    document.title = active[1] + ' · EES Workflow'
  }, [active])
  useEffect(() => {
    function shortcuts(e) {
      if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !action && data) {
        e.preventDefault()
        panel('finder')
      } else if (e.target === document.body) keyDown(e)
    }
    document.addEventListener('keydown', shortcuts)
    return () => document.removeEventListener('keydown', shortcuts)
  })
  function keyDown(e) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.target.closest('dialog')) return
    if (e.key === 'Escape' && drawer) {
      e.preventDefault()
      setDrawer(false)
      return
    }
    if (e.target.matches('input,select,textarea')) return
    if (e.key === 'Escape' && action) {
      e.preventDefault()
      back()
      return
    }
    if (e.key === '/') {
      e.preventDefault()
      const root = node.current
      const input = [...root.querySelectorAll('[data-search="primary"]')].find(
        (el) => el.getClientRects().length,
      )
      if (input) input.focus()
      else root.querySelector('[data-open-search]')?.click()
    }
    if (e.key === '?') setHelp(true)
  }
  const ready = data && !failure
  return (
    <Workspace.Provider
      value={{
        data,
        unfiltered,
        initial,
        route,
        patch,
        go,
        guide,
        tools,
        map,
        records,
        record,
        resume,
        back,
        register,
        pins,
        recent,
        user: session.user,
        togglePin,
        panel,
        Header,
        launch,
        bridge,
        locks: locks.current,
        action,
        depth,
        showNav,
        narrow,
        drawer,
        setDrawer,
        WorkspaceLinks,
        setCompact,
        compact,
        loading,
        refresh,
        active,
      }}
    >
      <div
        className={
          'workspace86 edition94 ' +
          (showNav && !narrow ? 'hasRail' + (compact ? ' slim94' : '') : 'noRail')
        }
      >
        <div className="app" ref={node} onKeyDown={keyDown}>
          {narrow && drawer && (
            <button className="shade" aria-label="메뉴 바깥 닫기" onClick={() => setDrawer(false)} />
          )}
          {showNav && (
            <Side
              isDrawer={narrow}
              hide={() => setDrawer(false)}
              help={() => {
                setHelp(true)
                setDrawer(false)
              }}
            />
          )}
          <main inert={narrow && drawer} aria-busy={loading}>
            {(!showNav || narrow) && (
              <nav className="spaceStrip" aria-label="화면 바로가기">
                <WorkspaceLinks editor={!!action} />
                <Theme92 mini />
              </nav>
            )}
            {note && (
              <div className="notice" role="status">
                {note}
                <Icon label="안내 닫기" onClick={() => setNote('')}>
                  <X size={15} />
                </Icon>
              </div>
            )}
            {ready && action && !toolForm ? (
              <React.Suspense
                fallback={
                  <div role="status" className="pending">
                    작업 흐름을 여는 중입니다.
                  </div>
                }
              >
                {running ? (
                  <Perform key={action.key} {...editor} />
                ) : (
                  <Studio key={action.key} {...editor} />
                )}
              </React.Suspense>
            ) : ready ? (
              <>
                <React.Suspense
                  fallback={
                    <div className="pending" role="status">
                      화면을 여는 중입니다.
                    </div>
                  }
                >
                  {!liveBookmark && <Screen key={route.space} />}
                  {toolForm && <ToolForm key={action.key} {...editor} />}
                </React.Suspense>
              </>
            ) : (
              <>
                <Header />
                {loading ? (
                  <div role="status" className="pending">
                    <RefreshCw size={16} />
                    업무 정보를 불러오는 중입니다.
                  </div>
                ) : (
                  <Empty
                    title={
                      runId ? '이 실행 기록을 열 수 없습니다' : active[1] + ' 화면을 불러올 수 없습니다'
                    }
                    action={
                      <div className="row">
                        {runId && (
                          <button className="btn" onClick={() => go({ space: 'records' }, true)}>
                            기록 목록
                          </button>
                        )}
                        <button className="btn primary" onClick={() => refresh()}>
                          다시 시도
                        </button>
                      </div>
                    }
                  >
                    접근 권한이나 연결 상태를 확인한 뒤 다시 시도해 주세요.
                  </Empty>
                )}
              </>
            )}
          </main>
          {overlay === 'account' && (
            <Modal title="내 계정" close={() => setOverlay('')} className="accountSheet">
              <Profile
                session={session}
                ready={onSession}
                logout={logout}
                settings={() => panel('admin')}
              />
              {issue && (
                <p role="alert" className="formIssue">
                  {issue}
                </p>
              )}
            </Modal>
          )}
          {overlay === 'admin' && (
            <React.Suspense
              fallback={
                <div className="notice" role="status">
                  관리 설정을 여는 중입니다.
                </div>
              }
            >
              <Admin
                locks={locks.current}
                client={bridge}
                close={() => {
                  setOverlay('')
                  refresh(true)
                }}
              />
            </React.Suspense>
          )}
          {overlay === 'systems' && data && (
            <ScopePicker close={() => setOverlay('')} apply={chooseSystems} />
          )}
          {overlay === 'finder' && data && <Finder close={() => setOverlay('')} />}
          {help && <Help close={() => setHelp(false)} />}
        </div>
      </div>
    </Workspace.Provider>
  )
}

class Boundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <Empty
        title="업무 화면을 표시할 수 없습니다"
        action={
          <button className="btn" onClick={() => window.location.replace(hrefFor(home))}>
            업무 절차로 돌아가기
          </button>
        }
      />
    ) : (
      this.props.children
    )
  }
}

export default function Application(props) {
  return (
    <Boundary>
      <Confirmations>
        <App {...props} />
      </Confirmations>
    </Boundary>
  )
}
