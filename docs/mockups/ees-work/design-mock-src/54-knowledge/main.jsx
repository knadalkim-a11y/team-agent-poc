import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, X, PanelLeft, Network, ChevronRight, Star, Undo2 } from 'lucide-react'
import { ALL_PROCEDURES as PROCEDURES, AREAS, SYSTEMS } from './model'
import { directory as graph, goesWide, featured } from './directory'
import Atlas from './Atlas'
import { knowledge, lenses, taskForProc } from './knowledge'
import { categories, objects } from './plant'
import { KY, useK, Pick } from './Kits'
import { RegisterButton } from './Registration'
import Explore from './Explore'
import { TaskLibrary, Compare } from './Tasks'
import Schema from './Schema'
import Shared from './Shared'
import Impact from './Impact'
import RunEvidence from './RunEvidence'
import { Side, Shape, Icon, StarButton, SearchBox, Help } from './common'
import MapView, { findNodes } from './MapView'
import Editor from './Editor'

function routeFromHash() {
  const [, v, id, j, k] =
    location.hash.match(/^#\/?([a-z]+)(?:\/([\w.-]+))?(?:\/([\w.-]+))?(?:\/([\w.-]+))?$/) || []
  if (!location.hash || v === 'graph') {
    const lens = Object.hasOwn(lenses, id) ? id : 'purpose'
    const tid = knowledge.tasks[j] ? j : 'alarm'
    return ['graph', lens, tid, k].filter(Boolean)
  }
  if (v === 'tasks') return ['tasks']
  if (v === 'task' && knowledge.tasks[id]) return ['task', id]
  if (v === 'model')
    return [
      'model',
      Object.hasOwn(PROCEDURES, id) ? id : 'shift',
      j || 'alert',
      ['bindings', 'types', 'run'].includes(k) ? k : undefined,
    ].filter(Boolean)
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
function Catalog({
  onMap,
  openEditor,
  view,
  menu,
  pins,
  togglePin,
  drafts,
  system,
  scope,
  draft,
  setDraft,
}) {
  const navigation = useK()
  const isApi = view === 'tools'
  const [purpose, setPurpose] = useState(''),
    [subject, setSubject] = useState('')
  const matches = (p) =>
    (!purpose || p.category === purpose) &&
    (!subject || p.object === subject) &&
    (system === 'all' || p.system === system)
  const [q, search] = useState('')
  const [saved, onlySaved] = useState(false)
  const [sort, order] = useState(false)
  const [limit, more] = useState(30)
  const scroll = useRef(null)
  useEffect(() => {
    more(30)
    scroll.current?.scrollTo(0, 0)
  }, [q, sort, saved, system, purpose, subject])
  const nodes = graph.nodes.filter(
    (n) =>
      n.kind === (isApi ? 'api' : 'proc') &&
      (!saved || pins.includes(n.id)) &&
      (isApi ? n.uses.some((e) => matches(graph.index[e.source])) : matches(n)),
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
        <button
          className="btn outline kCatalogMap"
          aria-label="업무 지도"
          onClick={() => navigation.returnGraph()}
        >
          <Network size={16} />
          <span>업무 지도</span>
        </button>
        <RegisterButton {...{ draft, setDraft, fromTool: isApi }} />
      </header>
      <div className="catalogScroll" ref={scroll}>
        <div className="catalog">
          {draft && (
            <div className="kPending">
              <span>
                <b>등록 초안</b>
                {isApi ? draft.form.apiName : draft.form.name}
              </span>
              <button
                className="text"
                onClick={() => {
                  setDraft(null)
                  navigation.notify('등록 초안을 지웠습니다.', () => setDraft(draft))
                }}
              >
                지우기
              </button>
            </div>
          )}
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
          <div className="kCatalogFilter">
            <Pick
              label="업무 목적"
              empty="모든 업무 목적"
              items={Object.values(categories)}
              chosen={purpose}
              onChange={setPurpose}
            />
            <Pick
              label="업무 대상"
              empty="모든 업무 대상"
              items={Object.values(objects)}
              chosen={subject}
              onChange={setSubject}
            />
            <Pick
              label="시스템"
              empty="모든 시스템"
              items={lenses.system.groups}
              chosen={system === 'all' ? '' : system}
              onChange={(id) => scope(id || 'all')}
            />
            {(purpose || subject || system !== 'all') && (
              <button
                className="text"
                onClick={() => {
                  setSubject('')
                  setPurpose('')
                  scope('all')
                }}
              >
                초기화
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
                  <small>
                    {isApi
                      ? n.service + ' · 작업 정의 ' + knowledge.byApi[n.id].length + '개'
                      : categories[n.category].name + ' · ' + objects[n.object].name + ' · ' + n.system}
                  </small>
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
                <Icon
                  label={n.name + ' 지도에서 보기'}
                  onClick={() =>
                    navigation.graph(
                      isApi ? 'task' : 'purpose',
                      isApi ? knowledge.byApi[n.id][0].id : taskForProc(n.id).tid,
                      isApi ? undefined : 'p-' + n.id,
                    )
                  }
                >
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
  const [registrations, setRegs] = useState({})
  const [toast, message] = useState(null)
  const [mapKey, resetMap] = useState(0)
  const [w, width] = useState(innerWidth)
  const [h, height] = useState(innerHeight)
  const lastMap = useRef(['map', 'shift'])
  const trail = useRef([])
  const timer = useRef(null)
  const [view, id, job, input] = route
  const lastGraph = useRef(['graph', 'purpose', 'alarm'])
  if (view === 'graph') lastGraph.current = route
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
      trail.current = []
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
          : view === 'graph'
            ? '업무 지식그래프'
            : view === 'tasks'
              ? '공통 작업'
              : view === 'task'
                ? knowledge.tasks[id].name + ' · 배치 비교'
                : view === 'model'
                  ? '그래프 구조'
                  : isMap
                    ? 'API 관계'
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
    if (!['edit', 'impact', 'run', 'task', 'model'].includes(next[0])) trail.current = []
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
  function openRun(job = 'alert', attempt) {
    follow(['run', 'shift', job, attempt && String(attempt)])
  }
  function openImpact(key, job) {
    follow(['impact', key, job])
  }
  function changeScope(key) {
    setSys(key)
    setDrawer(false)
    if (view === 'graph' || view === 'tasks' || view === 'model' || view === 'task') {
      openAtlas(key)
      return
    }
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
    if (key === 'graph') {
      setSys('all')
      go(view === 'graph' ? ['graph', 'purpose', 'alarm'] : lastGraph.current)
    } else if (key === 'model') follow(['model', 'shift', 'alert'])
    else if (key === 'atlas') openAtlas()
    else if (key === 'map') onMap('shift')
    else go([key])
  }
  const toolbox = {
    compare: (task) => follow(['task', task]),
    graph: (lens = 'purpose', tid = 'alarm', focus) => {
      setSys('all')
      go(['graph', lens, tid, focus?.replace('~', '.')])
    },
    model: (pid = 'shift', jid) => follow(['model', pid, jid || PROCEDURES[pid]?.entry]),
    edit: openEditor,
    api: onMap,
    run: openRun,
    impact: openImpact,
    atlas: openAtlas,
    list: () => nav('tasks'),
    notify,
    returnGraph: () => go(lastGraph.current),
  }
  return (
    <KY.Provider value={toolbox}>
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
            view === 'atlas'
              ? 'atlas'
              : isMap || view === 'impact'
                ? 'map'
                : view === 'run'
                  ? 'edit'
                  : view === 'task'
                    ? 'tasks'
                    : view
          }
          purposeMode={['graph', 'tasks', 'task', 'model'].includes(view)}
          activePurpose={view === 'graph' && id === 'purpose' ? input : ''}
          purposeScope={(key) =>
            toolbox.graph(
              'purpose',
              view === 'graph' ? job : view === 'task' ? id : 'alarm',
              input === 'g-' + key ? undefined : 'g-' + key,
            )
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
          {view === 'graph' && (
            <Explore
              lens={id}
              task={knowledge.tasks[job] || knowledge.tasks.alarm}
              at={input}
              {...{ menu, full, setFull, w, h, pins, togglePin }}
              change={(l, t, f) => go(['graph', l, t, f])}
            />
          )}
          {view === 'tasks' && <TaskLibrary menu={menu} />}
          {view === 'task' && (
            <Compare
              key={id}
              task={knowledge.tasks[id]}
              menu={menu}
              back={() => back(['graph', 'task', id])}
            />
          )}
          {view === 'model' && (
            <Schema
              key={id + job + (input || 'definition')}
              pid={id}
              jid={job}
              mode={input || 'definition'}
              change={(mode) => go(['model', id, job, mode === 'definition' ? null : mode], true)}
              menu={menu}
              back={() => back(lastGraph.current)}
            />
          )}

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
              draft={registrations[view]}
              setDraft={(entry) => setRegs((items) => ({ ...items, [view]: entry }))}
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
        <span className="previewFlag">시안 54 · 합성 자료 · 저장·실행 안 됨</span>
      </div>
    </KY.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
