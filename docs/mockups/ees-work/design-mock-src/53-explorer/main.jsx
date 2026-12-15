import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, X, PanelLeft, Network, ChevronRight, Star, Undo2 } from 'lucide-react'
import { ALL_PROCEDURES as PROCEDURES, AREAS, SYSTEMS } from './model'
import { directory as graph, goesWide, featured } from './directory'
import Atlas from './Atlas'
import Shared from './Shared'
import Impact from './Impact'
import RunEvidence from './RunEvidence'
import { Side, Shape, Icon, StarButton, SearchBox, Help } from './common'
import MapView, { findNodes } from './MapView'
import Editor from './Editor'

function routeFromHash() {
  const [, v, id, j, k] =
    location.hash.match(/^#\/?([a-z]+)(?:\/([\w.-]+))?(?:\/([\w.-]+))?(?:\/([\w.-]+))?$/) || []
  if (v === 'run' && id === 'shift') return ['run', id, j || 'alert', k].filter(Boolean)
  if (v === 'atlas' && id === 'shared') return ['atlas', 'shared', j || 'alarm']
  if (v === 'atlas') return ['atlas', Object.hasOwn(AREAS, id) || Object.hasOwn(SYSTEMS, id) ? id : 'all']
  if (v === 'impact' && graph.index[id]?.kind === 'field') return ['impact', id, j].filter(Boolean)
  if (v === 'edit' && Object.hasOwn(PROCEDURES, id))
    return ['edit', id, j || PROCEDURES[id].entry, k].filter(Boolean)
  if (['procedures', 'tools'].includes(v)) return [v]
  if (v === 'path')
    return [
      'path',
      Object.hasOwn(graph.index, id) ? id : 'none',
      id !== j && Object.hasOwn(graph.index, j) ? j : 'none',
    ]
  const picked = id === 'none' || Object.hasOwn(graph.index, id) ? id : 'shift'
  return ['map', picked, ...(j === 'focus' && picked !== 'none' ? ['focus'] : [])]
}
function Catalog({ onMap, openEditor, view, menu, pins, togglePin, drafts, system, scope }) {
  const isApi = view === 'tools'
  const [q, search] = useState('')
  const [saved, onlySaved] = useState(false)
  const [sort, order] = useState(false)
  const [limit, more] = useState(30)
  const scroll = useRef(null)
  useEffect(() => {
    more(30)
    scroll.current?.scrollTo(0, 0)
  }, [q, sort, saved, system])
  const nodes = graph.nodes.filter(
    (n) =>
      n.kind === (isApi ? 'api' : 'proc') &&
      (!saved || pins.includes(n.id)) &&
      (system === 'all' ||
        (isApi ? n.uses.some((e) => graph.index[e.source].system === system) : n.system === system)),
  )
  const result = findNodes(graph, nodes, q)
  if (sort) result.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  return (
    <div className="view library">
      <header className="bar">
        <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <h1>{isApi ? '도구' : '업무 절차'}</h1>
        <span className="counts">{result.length}개</span>
        <div className="push" />
        <button className="btn outline" onClick={() => onMap('shift')}>
          <Network size={16} />
          업무 지도
        </button>
      </header>
      <div className="catalogScroll" ref={scroll}>
        <div className="catalog">
          <div className="catalogTop">
            <SearchBox
              placeholder={isApi ? 'API 이름 또는 경로 검색' : '절차 이름 검색'}
              value={q}
              set={search}
            />
            <button
              className={'btn outline ' + (saved ? 'active' : '')}
              onClick={() => onlySaved(!saved)}
              aria-pressed={saved}
            >
              <Star size={15} />
              즐겨찾기
            </button>
            {system !== 'all' && (
              <button className="chip" onClick={() => scope('all')}>
                {system}
                <X size={15} />
              </button>
            )}
          </div>
          <div className="catalogGrid listTitle">
            <button onClick={() => order(!sort)}>
              {isApi ? 'API 이름' : '절차 이름'}
              {sort ? ' ↑' : ''}
            </button>
            <span>{isApi ? '요청 경로' : '관리 시스템'}</span>
            <span>{isApi ? '사용 절차' : '단계 및 작업'}</span>
            <span>버전</span>
          </div>
          {result.slice(0, limit).map((n) => (
            <div className="catalogGrid" key={n.id}>
              <button className="catalogName" onClick={() => (isApi ? onMap(n.id) : openEditor(n.id))}>
                <Shape node={n} />
                <span>
                  {n.name}
                  {drafts[n.id] && <span className="draft">수정 중</span>}
                  <small>{isApi ? n.service : n.description}</small>
                </span>
              </button>
              {isApi ? (
                <code className="request">
                  <b>GET</b>
                  {n.path}
                </code>
              ) : (
                <span>{n.system}</span>
              )}
              <span>
                {isApi ? n.uses.length + '개' : n.stages.length + '단계 · 작업 ' + n.jobs.length + '개'}
              </span>
              <span>v{n.version}</span>
              <div className="actions">
                <StarButton node={n} pins={pins} togglePin={togglePin} />
                <Icon label={n.name + ' 지도에서 보기'} onClick={() => onMap(n.id)}>
                  <Network size={17} />
                </Icon>
                {!isApi && (
                  <Icon label={n.name + ' 열기'} onClick={() => openEditor(n.id)}>
                    <ChevronRight size={16} />
                  </Icon>
                )}
              </div>
            </div>
          ))}
          {result.length > limit && (
            <button className="btn secondary full paginate" onClick={() => more((n) => n + 30)}>
              더 보기 · {limit} / {result.length}
            </button>
          )}
          {!result.length && <div className="emptyline">조건에 맞는 항목이 없습니다.</div>}
        </div>
      </div>
    </div>
  )
}
function App() {
  const [route, setRoute] = useState(routeFromHash)
  const [pins, setPins] = useState(['shift', 'incident', 'alarm'])
  const [drawer, setDrawer] = useState(false)
  const [rail, showRail] = useState(null)
  const [full, setFull] = useState(false)
  const [help, setHelp] = useState(false)
  const [sys, setSys] = useState('all')
  const [drafts, setDrafts] = useState({})
  const [toast, message] = useState(null)
  const [mapKey, resetMap] = useState(0)
  const [w, width] = useState(innerWidth)
  const [h, height] = useState(innerHeight)
  const lastMap = useRef(['map', 'shift'])
  const trail = useRef([])
  const timer = useRef(null)
  const [view, id, job, input] = route
  const editing = view === 'edit',
    isMap = ['map', 'path'].includes(view)
  if (isMap) lastMap.current = route
  useEffect(() => {
    const update = () => {
      width(innerWidth)
      height(innerHeight)
    }
    const hash = () => {
      setRoute(routeFromHash())
      setDrawer(false)
      setFull(false)
    }
    const esc = (e) => {
      if (e.key === 'Escape' && drawer) {
        e.stopImmediatePropagation()
        setDrawer(false)
      }
    }
    window.addEventListener('resize', update)
    window.addEventListener('hashchange', hash)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('hashchange', hash)
      window.removeEventListener('keydown', esc, true)
    }
  }, [drawer])
  useEffect(() => {
    document.title =
      (editing
        ? PROCEDURES[id].name
        : view === 'run'
          ? '실행 기록 예시'
          : isMap
            ? '업무 지도'
            : view === 'atlas'
              ? '전체 업무'
              : view === 'impact'
                ? '영향 범위'
                : view === 'procedures'
                  ? '업무 절차'
                  : '도구') + ' · EES Workflow'
  }, [route])
  function notify(label, action) {
    clearTimeout(timer.current)
    message({ label, action })
    timer.current = setTimeout(() => message(null), action ? 5300 : 2600)
  }
  function go(next, replace = false) {
    let clean = next.filter(Boolean)
    if (!['edit', 'impact', 'run'].includes(next[0])) trail.current = []
    if (next[0] !== view) message(null)
    setDrawer(false)
    if (next[0] !== view && !(['map', 'path'].includes(next[0]) && isMap)) setFull(false)
    setRoute(clean)
    try {
      const hash = '#' + clean.join('/')
      if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState'](null, '', hash)
    } catch {}
  }
  function openAtlas(key = 'all', selected) {
    setSys('all')
    go(['atlas', key || 'all', selected])
  }
  function follow(next) {
    const index = trail.current.findIndex((step) => step[0] === next[0] && step[1] === next[1])
    if (index >= 0) trail.current.length = index
    else trail.current.push(route)
    go(next)
  }
  function back(fallback) {
    go(trail.current.pop() || fallback)
  }
  function openRun(job = 'alert') {
    follow(['run', 'shift', job])
  }
  function openImpact(key, job) {
    follow(['impact', key, job])
  }
  function changeScope(key) {
    setSys(key)
    setDrawer(false)
    if (view === 'atlas' || view === 'impact' || view === 'run' || (isMap && goesWide(route))) {
      openAtlas(key)
      return
    }
    if (isMap || editing) {
      resetMap((k) => k + 1)
      go(['map', key === 'all' ? 'shift' : key], isMap)
    }
  }
  function onMap(key) {
    resetMap((k) => k + 1)
    setSys('all')
    go(['map', key], isMap)
  }
  function openEditor(key, job, input) {
    follow(['edit', key, job || PROCEDURES[key].entry, input])
  }
  function togglePin(key) {
    const saved = pins.includes(key)
    setPins(saved ? pins.filter((i) => i !== key) : [...pins, key])
    notify(saved ? '즐겨찾기에서 해제했습니다.' : '즐겨찾기에 추가했습니다.')
  }
  const hide = w < 980
  const fallback = editing || view === 'run' || w < 1260
  const compact = rail == null ? fallback : !rail
  const menu = () => {
    if (full) {
      setFull(false)
      return
    }
    if (hide) setDrawer((v) => !v)
    else showRail(compact)
  }
  const nav = (key) => {
    if (key === 'atlas') openAtlas()
    else if (key === 'map') onMap('shift')
    else go([key])
  }
  return (
    <div
      className={[
        'app',
        compact ? 'compact' : '',
        hide ? 'hiddenNav' : '',
        full ? 'widePage' : '',
        drawer ? 'railOpen' : '',
        editing ? 'author' : '',
      ].join(' ')}
    >
      {drawer && (
        <button className="navShade" aria-label="메뉴 바깥 닫기" onClick={() => setDrawer(false)} />
      )}
      <Side
        graph={graph}
        largeScope={isMap ? goesWide(route) : view === 'impact' && goesWide(route)}
        view={
          view === 'atlas' ? 'atlas' : isMap || view === 'impact' ? 'map' : view === 'run' ? 'edit' : view
        }
        open={nav}
        pins={pins}
        sys={view === 'atlas' ? AREAS[id]?.system || id : sys}
        scope={changeScope}
        close={() => setDrawer(false)}
        select={onMap}
        help={() => {
          setDrawer(false)
          setHelp(true)
        }}
      />
      <main>
        <div className={'mapMount ' + (!isMap ? 'away' : '')} {...(!isMap ? { inert: true } : {})}>
          <MapView
            key={mapKey}
            graph={goesWide(lastMap.current) ? graph : featured}
            openAtlas={openAtlas}
            openImpact={openImpact}
            openRun={openRun}
            route={lastMap.current}
            go={go}
            menu={menu}
            full={full}
            setFull={setFull}
            pins={pins}
            togglePin={togglePin}
            w={w}
            h={h}
            system={sys}
            setSystem={setSys}
            openEditor={openEditor}
            notify={notify}
            active={isMap}
            scope={changeScope}
          />
        </div>
        {view === 'atlas' && id === 'shared' && (
          <Shared
            id={job}
            {...{ menu, openAtlas, openEditor, onMap, full, setFull, w, h }}
            change={(key) => go(['atlas', 'shared', key], true)}
          />
        )}
        {view === 'atlas' && id !== 'shared' && (
          <Atlas key={id} id={id} {...{ menu, onMap, openAtlas, openEditor, full, setFull, w }} />
        )}
        {view === 'impact' && (
          <Impact
            key={id}
            visit={(pid) => go(['impact', id, pid], true)}
            openRun={openRun}
            field={graph.index[id]}
            procedure={job}
            {...{ menu, openEditor, onMap, w }}
            close={() => back(['map', id, 'focus'])}
          />
        )}
        {view === 'run' && (
          <RunEvidence
            job={job}
            attempt={input}
            select={(j, k) => go(['run', 'shift', j, k], true)}
            {...{ menu, openImpact, openEditor, w }}
            close={() => back(['edit', 'shift', 'alert'])}
          />
        )}
        {['procedures', 'tools'].includes(view) && (
          <Catalog
            key={view}
            view={view}
            menu={menu}
            onMap={onMap}
            openEditor={openEditor}
            pins={pins}
            togglePin={togglePin}
            drafts={drafts}
            system={sys}
            scope={changeScope}
          />
        )}
        {editing && (
          <Editor
            key={id}
            jobId={job}
            startInput={input}
            original={PROCEDURES[id]}
            draft={drafts[id]}
            onDraft={(p) => setDrafts((old) => ({ ...old, [id]: p }))}
            routeJob={(j) => go(['edit', id, j], true)}
            menu={menu}
            back={() => back(['map', id])}
            openRun={openRun}
            onMap={onMap}
            openImpact={openImpact}
            notify={notify}
            pins={pins}
            togglePin={togglePin}
            w={w}
            openCatalog={() => nav('procedures')}
          />
        )}
      </main>
      {help && <Help close={() => setHelp(false)} />}
      {toast && (
        <div role="status" className="toast">
          <Check size={16} />
          {toast.label}
          {toast.action && (
            <button
              onClick={() => {
                toast.action()
                message(null)
              }}
            >
              <Undo2 size={14} />
              되돌리기
            </button>
          )}
          <Icon label="알림 닫기" onClick={() => message(null)}>
            <X size={15} />
          </Icon>
        </div>
      )}
      <span className="previewFlag">시안 53 · 저장·실행 안 됨</span>
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
