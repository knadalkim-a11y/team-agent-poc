import { practice } from './simulation.js'
import { Explanation } from './Insight'
import { Ledger, Receipt } from './Records'
import Studio from './Studio'
import Trial from './Trial'
import { examples } from './evidence.js'
import { apiRoute } from './navigation.js'
import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import Area from './context/Area'
import { areaRoute, topicRoute } from './context/context.js'
import { Side, Help } from './Workspace'
import { taskLink, legacyUsage, where, lensOf, selectedWork, mapSwitch, jump } from './navigation.js'
import { apiIndex, toolRoute } from './catalog/api59.js'
import ToolSpace from './catalog/ToolSpace'
import Board from './Board'
import Atlas from './Atlas'
import { parseBoard, isBoard, isMapPage } from './navigation.js'
import Guide from './guide/Guide'
import { guideRoute } from './guide/guide.js'
import { BookOpenText, Check, X, PanelLeft, Network, Star, Undo2, FilePenLine } from 'lucide-react'
import { ALL_PROCEDURES as PROCEDURES, AREAS, SYSTEMS } from './model/model'
import { directory as graph, goesWide, featured } from './model/directory'
import { knowledge, lenses } from './knowledge.js'
import { categories, objects } from './model/plant'
import { KY, useK, Pick, Purpose } from './model/Kits'
import { RegisterButton } from './model/Registration'
import Journey, { ProcIcon } from './model/Journey'
import RelationsMap from './model/RelationsMap'
import { topicSelection, diagramRoute } from './model/perspective'
import Workflow from './model/Workflow'
import Offline from './Offline'
import Subjects from './context/Subjects'
import { Records } from './model/Trace'
import { topics, caseAt, rolesOf } from './model/business'
import Schema from './model/Schema'
import Impact from './model/Impact'
import RunEvidence from './model/RunEvidence'
import { Icon, StarButton, SearchBox } from './model/common'
import MapView, { findNodes } from './model/MapView'
import Editor from './model/Editor'

function routeFromHash() {
  const [, v, id, j, k, last] =
    location.hash.match(/^#\/?([a-z]+)(?:\/([\w.-]+))?(?:\/([\w.-]+))?(?:\/([\w.-]+))?(?:\/([\w.-]+))?$/) ||
    []
  const pid = Object.hasOwn(PROCEDURES, id) ? id : 'shift'
  if (v === 'history') {
    const run = Object.hasOwn(examples, id) ? examples[id] : examples.R041
    const call =
      run.byKey.get(j + '/' + k) || run.byJob.get(j)?.at(-1) || run.byJob.get('events')?.[0] || run.calls[0]
    return ['history', run.id, call.id, String(call.attempt)]
  }
  if (v === 'ledger') return ['ledger']
  if (v === 'compose') return ['compose', id === 'draft' ? 'draft' : pid, j].filter(Boolean)
  if (v === 'play')
    return [
      'play',
      id === 'draft' ? 'draft' : pid,
      /^T[0-9]+$/.test(j)
        ? j
        : j === 'preview' || id === 'draft'
          ? 'preview'
          : j === 'practice' && pid === 'shift'
            ? 'practice'
            : 'current',
    ]
  const board = parseBoard(v, id, j, k, last)
  if (board) return board
  if (!v || v === 'download') return ['atlas', 'featured']
  if (v === 'procedures') return id === 'table' ? ['procedures', 'table'] : guideRoute(id, j, k === 'read')
  if (v === 'tree') return ['tree', pid]
  if (v === 'bytopic') return topicSelection(id, j)
  if (v === 'outline') return diagramRoute(pid, j)
  if (v === 'flow') {
    const filter = knowledge.byProc[pid].find(
      (p) => p.job.id === k && (p.consumers.length || p.inputs.some((i) => i.from)),
    )
    return [
      'flow',
      pid,
      pid === 'shift' && j === 'values' ? 'values' : filter ? 'plan' : undefined,
      filter?.job.id,
    ].filter(Boolean)
  }
  if (v === 'work')
    return ['work', pid, knowledge.byProc[pid].some((x) => x.job.id === j) ? j : undefined].filter(Boolean)
  if (v === 'subjects') return topicRoute(id, j)
  if (v === 'records') return ['records', caseAt(id).event.id]
  if (v === 'tools') return toolRoute(id, j, k, last)
  if (v === 'tasks' || v === 'task') return taskLink(id, j, k)
  if (v === 'graph') return legacyUsage(j, k)
  if (v === 'model')
    return [
      'model',
      Object.hasOwn(PROCEDURES, id) ? id : 'shift',
      j || 'alert',
      ['bindings', 'types', 'run'].includes(k) ? k : undefined,
    ].filter(Boolean)
  if (v === 'run' && id === 'shift') return ['run', id, j || 'alert', k].filter(Boolean)
  if (v === 'atlas' && id === 'shared') return toolRoute(j)
  if (v === 'atlas' && Object.hasOwn(AREAS, id)) return areaRoute(id, j, k)
  if (v === 'atlas') return ['atlas', Object.hasOwn(SYSTEMS, id) ? id : 'all']
  if (v === 'impact' && Object.hasOwn(graph.index, id) && graph.index[id]?.kind === 'field')
    return ['impact', id, j].filter(Boolean)
  if (v === 'edit' && Object.hasOwn(PROCEDURES, id))
    return ['edit', id, j || PROCEDURES[id].entry, k].filter(Boolean)
  if (v === 'path')
    return [
      'path',
      Object.hasOwn(graph.index, id) ? id : 'none',
      id !== j && Object.hasOwn(graph.index, j) ? j : 'none',
    ]
  if (v !== 'map') return ['atlas', 'all']
  const picked = id === 'none' || Object.hasOwn(graph.index, id) ? id : 'shift'
  return ['map', picked, ...(j === 'focus' && picked !== 'none' ? ['focus'] : [])]
}
function Catalog({
  openEditor,
  menu,
  pins,
  togglePin,
  drafts,
  system,
  scope,
  draft,
  setDraft,
  returnGuide,
}) {
  const navigation = useK()
  const [purpose, setPurpose] = useState(''),
    [subject, setSubject] = useState('')
  const matches = (p) =>
    (!purpose || (p.purposes || [p.category]).includes(purpose)) &&
    (!subject || rolesOf(p).some((t) => t.id === subject)) &&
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
    (n) => n.kind === 'proc' && (!saved || pins.includes(n.id)) && matches(n),
  )
  const result = findNodes(graph, nodes, q)
  if (sort) result.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  return (
    <div className="view library jProcedures">
      <header className="bar">
        <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <h1>업무 절차</h1>
        <span className="counts">{result.length}개</span>
        <button className="btn outline bReturn" onClick={returnGuide}>
          <BookOpenText size={16} />
          절차 보기
        </button>
        <div className="push" />
        <button
          className="btn outline kCatalogMap"
          aria-label="업무 지도"
          onClick={() => navigation.returnGraph()}
        >
          <Network size={16} />
          <span>업무 지도</span>
        </button>
        <RegisterButton {...{ draft, setDraft, fromTool: false }} />
      </header>
      <div className="catalogScroll" ref={scroll}>
        <div className="catalog">
          {draft && (
            <div className="kPending">
              <span>
                <b>등록 초안</b>
                {draft.form.name}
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
            <SearchBox placeholder="절차 이름 검색" value={q} set={search} />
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
              items={Object.values(topics)}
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
              절차 이름
              {sort ? ' ↑' : ''}
            </button>
            <span>업무 대상</span>
            <span>단계 및 작업</span>
            <span>버전</span>
          </div>
          {result.slice(0, limit).map((n) => (
            <div className="catalogGrid" key={n.id}>
              <button className="catalogName" onClick={() => navigation.work(n.id)}>
                <ProcIcon proc={n} />
                <span>
                  {n.name}
                  {drafts[n.id] && <span className="draft">수정 중</span>}
                  <small>
                    <>
                      <Purpose compact id={n.category} />
                      <span>
                        {n.system} · {objects[n.object].name}
                      </span>
                      <span className="jThinStat"> · {n.stages.length}단계</span>
                    </>
                  </small>
                </span>
              </button>
              <span className="jCatalogRole">
                {rolesOf(n)
                  .map((t) => t.name)
                  .join(' · ')}
              </span>
              <span>{n.stages.length + '단계 · 작업 ' + n.jobs.length + '개'}</span>
              <span>v{n.version}</span>
              <div className="actions">
                <StarButton node={n} pins={pins} togglePin={togglePin} />
                <Icon label={n.name + ' 지도에서 보기'} onClick={() => navigation.home(n.id)}>
                  <Network size={17} />
                </Icon>
                <Icon label={n.name + ' 편집'} onClick={() => openEditor(n.id)}>
                  <FilePenLine size={16} />
                </Icon>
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
  const [explained, explain] = useState(null)
  const [trials, storeTrials] = useState(() => ({ 'shift-practice': practice() }))
  const [studioDrafts, storeDrafts] = useState({})
  const memory = useRef({ jobs: {}, last: {} }).current
  const [pins, setPins] = useState(['shift', 'incident', 'alarm'])
  const [drawer, setDrawer] = useState(false)
  const [rail, showRail] = useState(null)
  const [full, setFull] = useState(false)
  const [help, setHelp] = useState(false)
  const [download, setDownload] = useState(() => location.hash === '#download')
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
  const [view, id, job, input, occurrence] = route
  const boardState = useRef(new Map())
  const mapState = useRef({})
  const guideMemory = useRef({})
  const lastGuide = useRef(['procedures', 'shift'])
  const onGuide = view === 'procedures' && id !== 'table'
  if (onGuide) lastGuide.current = route
  const [homeKey, rerenderHome] = useState(0)
  const active = where(view)
  const chosen = selectedWork(route)
  if (chosen?.job && chosen.proc && ['tools', 'procedures', 'apis', 'work', 'history'].includes(view)) {
    memory.jobs[chosen.proc.id] = chosen.job.id
  }
  if (view === 'apis' && !job) delete memory.jobs[id]
  if (view === 'tools' || (onGuide && chosen?.proc))
    memory.last[view === 'tools' ? id : chosen.proc.id] = route
  const editorModel = studioDrafts[id] || null
  const remembered = useRef({
    map: ['atlas', 'featured'],
    guide: guideRoute(),
    tools: toolRoute(),
    records: ['records', 'verified'],
  })
  const here = remembered.current
  if (active.id === 'atlas') here.map = route
  if (onGuide) here.guide = route
  if (view === 'tools') here.tools = route
  if (view === 'records') here.records = route
  const [recents, setRecents] = useState([])
  const opened = view === 'tools' ? id : chosen?.proc?.id
  useEffect(() => {
    if (opened) setRecents((prev) => [opened, ...prev.filter((key) => key !== opened)].slice(0, 10))
  }, [opened])
  const editing = view === 'edit',
    isMap = ['map', 'path'].includes(view)
  if (isMap) lastMap.current = route
  useEffect(() => {
    const update = () => {
      width(innerWidth)
      height(innerHeight)
    }
    const hash = () => {
      explain(null)
      setRoute(routeFromHash())
      setDownload(location.hash === '#download')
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
    const title =
      view === 'play'
        ? '모의 수행'
        : view === 'compose'
          ? '절차 편집'
          : view === 'ledger'
            ? '실행 이력'
            : view === 'history'
              ? id + ' · 실행 예시'
              : view === 'apis'
                ? 'API 관계'
                : view === 'tools'
                  ? apiIndex[id].name
                  : isMap
                    ? '도구 관계도'
                    : view === 'atlas'
                      ? AREAS[id]?.name || SYSTEMS[id]?.name || '전체 업무'
                      : view === 'home'
                        ? '업무 연결'
                        : view === 'subjects'
                          ? '관련 절차'
                          : chosen?.proc?.name
    document.title = [title, active.name, 'EES Workflow'].filter(Boolean).join(' · ')
  }, [route])
  function notify(label, action) {
    clearTimeout(timer.current)
    message({ label, action })
    timer.current = setTimeout(() => message(null), action ? 5300 : 2600)
  }
  function go(next, replace = false) {
    explain(null)
    let clean = next.filter(Boolean)
    if (isBoard(clean) || ['tools', 'history', 'ledger', 'records', 'play'].includes(clean[0]))
      replace = false
    if (
      ![
        'edit',
        'compose',
        'play',
        'history',
        'impact',
        'run',
        'task',
        'model',
        'work',
        'flow',
        'subjects',
        'records',
      ].includes(next[0])
    )
      trail.current = []
    if (next[0] !== view) message(null)
    setDrawer(false)
    if (
      next[0] !== view &&
      !(isMapPage(next[0]) && isMapPage(view)) &&
      !(['map', 'path'].includes(next[0]) && isMap) &&
      !(['home', 'outline', 'bytopic'].includes(view) && ['home', 'outline', 'bytopic'].includes(next[0]))
    )
      setFull(false)
    setRoute(clean)
    try {
      const hash = '#' + clean.join('/')
      if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState'](null, '', hash)
    } catch {}
  }
  function openAtlas(key = 'all', selected) {
    if (key === 'shared') {
      go(toolRoute(selected))
      return
    }
    setSys('all')
    go(['atlas', key || 'all', selected])
  }
  function follow(next) {
    const dest = next.filter(Boolean).join('/')
    if (route.join('/') === dest) return
    const index = trail.current.findIndex((step) => step.join('/') === dest)
    if (index >= 0) trail.current.length = index
    else {
      trail.current.push(route)
      if (trail.current.length > 50) trail.current.shift()
    }
    go(next)
  }
  function back(fallback) {
    go(trail.current.pop() || fallback)
  }
  function openRun(job = 'alert', attempt) {
    const call = examples.R041.byKey.get(job + '/' + attempt) || examples.R041.byJob.get(job)?.at(-1)
    if (call) follow(['history', 'R041', call.id, String(call.attempt)])
    else follow(['run', 'shift', job, attempt && String(attempt)])
  }
  function openImpact(key, job) {
    follow(['impact', key, job])
  }
  function changeScope(key) {
    setDrawer(false)
    setSys(key)
    if (isMap) {
      resetMap((x) => x + 1)
      go(['map', key === 'all' ? 'shift' : key], true)
    }
  }
  function onMap(key) {
    const node = graph.index[key]
    if (view !== 'tools' && node?.kind === 'api' && apiIndex[key]) {
      here.tools = toolRoute(key, 'uses', chosen?.proc?.id, chosen?.job?.id)
    }
    resetMap((k) => k + 1)
    setSys('all')
    go(['map', key], isMap)
  }
  function openEditor(key, job, input) {
    follow(['compose', key, job || knowledge.byProc[key][0].job.id])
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
    trail.current = []
    if (key === 'map') return onMap(here.tools[1])
    if (key === 'home') key = 'atlas'
    if (
      key === 'procedures' &&
      isBoard(route) &&
      chosen?.proc &&
      !chosen.job &&
      memory.jobs[chosen.proc.id]
    ) {
      go(guideRoute(chosen.proc.id, memory.jobs[chosen.proc.id]))
      return
    }
    go(jump(key, route, here))
  }
  function perspective(key) {
    if (key === 'atlas' && view === 'atlas' && ['all', 'featured'].includes(id)) return
    if (key === view && key !== 'atlas' && isBoard(route)) return
    go(mapSwitch(key, route, memory.jobs))
  }
  function taskUsage(tid, pid = chosen?.proc?.id, jid = chosen?.job?.id) {
    if (isMap && here.tools[1] === knowledge.tasks[tid]?.api) {
      pid = here.tools[3]
      jid = here.tools[4]
    }
    go(taskLink(tid, pid, jid))
  }
  function saveStudio(key, entry) {
    storeDrafts((prev) => ({ ...prev, [key]: entry }))
    if (key === 'draft')
      setRegs((prev) => ({ ...prev, procedures: entry ? { form: entry.proc, studio: entry } : null }))
    else setDrafts((prev) => ({ ...prev, [key]: entry?.proc }))
  }
  function setRegistration(entry) {
    delete memory['tools-draft']
    delete memory['edit-draft']
    delete memory['pos-draft']
    setRegs((prev) => ({ ...prev, procedures: entry }))
    if (!entry) storeDrafts((prev) => ({ ...prev, draft: null }))
    else if (entry.form.stages)
      storeDrafts((prev) => ({ ...prev, draft: entry.studio || { proc: entry.form } }))
  }
  const toolbox = {
    memory,
    explain,
    compose: (pid = 'draft', jid) => follow(['compose', pid, jid].filter(Boolean)),
    openMap: (p) => go(p.tid ? apiRoute(p.proc.id, p.job.id) : areaRoute(p.proc.area, p.proc.id)),
    trial: (pid, example = false) => follow(['play', pid, example ? 'preview' : 'current']),
    isActive: (pid) => !!trials[pid + '-current'] && !trials[pid + '-current'].done,
    history: (run, id, n) => follow(['history', run, id, String(n)]),
    ledger: () => go(['ledger']),
    reopen: (pid, type, jid) => {
      if (jid)
        storeTrials((prev) => {
          const key = pid + '-' + type
          const run = prev[key]
          return run?.plan.local.has(jid) ? { ...prev, [key]: { ...run, current: jid } } : prev
        })
      follow(['play', pid, type])
    },
    savedPlans: studioDrafts,
    trialState: trials,
    toolDraft: registrations.tools,
    go,

    mapContext: {
      mode: view,
      lens: lensOf(view),
      pid: chosen?.proc?.id || 'shift',
      subject: view === 'bytopic' ? id : null,
    },
    perspective,
    backTool: () => go(here.tools),
    tool: (id, tab = 'uses', pid = chosen?.proc?.id, jid = chosen?.job?.id) =>
      go(toolRoute(id, tab, pid, jid)),
    stats: (tid) => apiIndex[knowledge.tasks[tid]?.api],

    home: (pid = 'shift') => {
      mapState.current = {}
      rerenderHome((n) => n + 1)
      setSys('all')
      go(['home', pid])
    },
    tree: (pid = 'shift', subject = '', list = false) => {
      mapState.current = { subject, list }
      rerenderHome((n) => n + 1)
      go(['tree', pid])
    },
    byTopic: (topic, pid, replace = false) => go(topicSelection(topic, pid), replace),
    outline: (pid, jid, replace = false) => go(diagramRoute(pid, jid), replace),
    showEdge: (g) => go(['home', g.from, g.id]),
    flow: (pid, jid) => {
      const use = knowledge.byProc[pid].find(
        (p) => p.job.id === jid && (p.consumers.length || p.inputs.some((i) => i.from)),
      )
      follow(use ? ['flow', pid, 'plan', jid] : ['flow', pid])
    },
    work: (pid, jid) => {
      // The map opens the same guide as the sidebar. A job inspector can
      // still request the field-by-field work page without a route loop.
      if (
        (view === 'procedures' && id === 'table') ||
        active.id === 'atlas' ||
        active.id === 'records' ||
        isMap
      )
        go(guideRoute(pid, jid))
      else follow(['work', pid, jid])
    },
    handoff: (track = 'all', pid = 'shift', gate = '') => go(parseBoard('home', pid, gate)),
    subject: (id, pid = chosen?.proc?.id) => go(topicRoute(id, pid)),
    record: (id = 'verified') => follow(['records', id]),
    compare: taskUsage,
    graph: (_lens = 'purpose', tid = 'alarm', focus) => go(legacyUsage(tid, focus)),
    model: (pid = 'shift', jid) => follow(['model', pid, jid || PROCEDURES[pid]?.entry]),
    edit: openEditor,
    api: onMap,
    run: openRun,
    impact: openImpact,
    atlas: openAtlas,
    toGuide: (pid, jid = '', read = false) =>
      go(guideRoute(pid, jid || (!read && memory.jobs[pid]) || '', read)),
    toTopic: (id, pid) => go(topicRoute(id, pid)),
    toTask: taskUsage,
    list: () => go(here.tools),
    notify,
    returnGraph: () => nav('home'),
  }
  return (
    <KY.Provider value={toolbox}>
      <div
        className={[
          'app edition59 edition60 edition61 edition62',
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
          {...{ graph, pins, recents }}
          section={active.id}
          open={nav}
          close={() => setDrawer(false)}
          select={(key) =>
            memory.last[key]
              ? go(memory.last[key])
              : Object.hasOwn(PROCEDURES, key)
                ? go(guideRoute(key))
                : apiIndex[key]
                  ? go(toolRoute(key))
                  : onMap(key)
          }
          help={() => {
            setDrawer(false)
            setHelp(true)
          }}
        />
        <main>
          {view === 'ledger' && <Ledger {...{ menu, trials }} />}
          {view === 'history' && (
            <Receipt
              key={id + job + input}
              {...{ menu }}
              run={examples[id]}
              call={examples[id].byKey.get(job + '/' + input)}
              back={() => back(['ledger'])}
            />
          )}
          {view === 'compose' && (
            <Studio
              key={id}
              {...{ menu, id, job }}
              saved={editorModel}
              save={(entry) => saveStudio(id, entry)}
              back={() => back(guideRoute(id))}
            />
          )}
          {view === 'play' && (
            <Trial
              key={id + job}
              {...{ menu, id }}
              type={job}
              saved={editorModel}
              state={trials[id + '-' + job]}
              update={(state, archive) =>
                storeTrials((prev) => {
                  const before = prev[id + '-' + job]
                  const older =
                    archive && before ? { [id + '-' + before.id]: { ...before, archived: true } } : {}
                  return { ...prev, ...older, [id + '-' + job]: state }
                })
              }
              back={() => back(job === 'preview' ? ['compose', id] : guideRoute(id))}
            />
          )}
          {isBoard(route) && view !== 'apis' && (
            <Atlas {...{ menu, full, setFull, go, route, pins, togglePin }} cache={boardState.current} />
          )}
          {view === 'apis' && (
            <Board {...{ menu, full, setFull, go, route, pins, togglePin }} cache={boardState.current} />
          )}
          {!isBoard(route) && ['home', 'bytopic', 'outline'].includes(view) && (
            <RelationsMap
              key={homeKey}
              {...{ menu, pins, togglePin, full, setFull }}
              mode={view}
              route={go}
              pid={view === 'bytopic' ? job : id}
              option={view === 'bytopic' ? '' : job}
              subject={view === 'bytopic' ? id : ''}
              draft={registrations.procedures}
              setDraft={setRegistration}
            />
          )}
          {(view === 'tree' || view === 'handoff') && (
            <Journey
              key={homeKey}
              {...{ menu, pins, togglePin, full, setFull, mapState }}
              track={view === 'handoff' ? id : ''}
              pid={view === 'tree' ? id : job}
              edge={input}
              pick={(pid, edge) =>
                go(view === 'tree' ? ['tree', pid] : routeSelection(id, pid, edge), true)
              }
              draft={registrations.procedures}
              setDraft={setRegistration}
            />
          )}
          {(view === 'work' || view === 'flow') && (
            <Workflow
              key={id}
              flow={view === 'flow'}
              showFlow={() => go(['flow', id], true)}
              live={job === 'values'}
              only={input}
              change={(live, only) =>
                go(['flow', id, live ? 'values' : only ? 'plan' : undefined, only], true)
              }
              {...{ menu, pins, togglePin }}
              pid={id}
              jid={view === 'work' ? job : undefined}
              draft={drafts[id]}
              select={(jid) => go(['work', id, jid], true)}
              back={() => back(['home', id])}
            />
          )}
          {view === 'subjects' && input === 'roles' && (
            <Subjects
              topic={id}
              pid={job}
              {...{ menu, full, setFull, pins, togglePin }}
              go={([v, t, p], replace) => go([v, t, p || 'all', 'roles'], replace)}
            />
          )}
          {view === 'records' && (
            <Records
              {...{ menu }}
              point={id}
              select={(id) => go(['records', id], true)}
              back={() => back(['ledger'])}
            />
          )}
          {view === 'tools' && (
            <ToolSpace
              api={id}
              tab={job}
              pid={input}
              jid={occurrence}
              {...{ menu, full, setFull, pins, togglePin }}
              select={(api, tab, pid, jid) => go(toolRoute(api, tab, pid, jid), true)}
              draft={registrations.tools}
              setDraft={(entry) => setRegs((v) => ({ ...v, tools: entry }))}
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
              back={() => back(guideRoute(id, job))}
            />
          )}

          <div className={'mapMount ' + (!isMap ? 'away' : '')} {...(!isMap ? { inert: true } : {})}>
            <MapView
              key={mapKey}
              graph={goesWide(lastMap.current) ? graph : featured}
              openAtlas={openAtlas}
              {...{ backToTool: toolbox.backTool }}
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
          {view === 'atlas' && input === 'grid' && (
            <Area key={id} {...{ id, go, menu, full, setFull, pins, togglePin }} pid={job} mode={input} />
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
              close={() => back(here.records)}
            />
          )}
          {onGuide && (
            <Guide
              pid={id || 'shift'}
              jid={job}
              reading={input === 'read'}
              memory={guideMemory}
              {...{ menu, pins, togglePin, drafts }}
              draft={registrations.procedures}
              setDraft={setRegistration}
              openTable={() => {
                setSys('all')
                go(['procedures', 'table'])
              }}
              change={(pid, jid, reading, replace = false) => go(guideRoute(pid, jid, reading), replace)}
            />
          )}
          {view === 'procedures' && id === 'table' && (
            <Catalog
              returnGuide={() => go(lastGuide.current)}
              key={view}
              menu={menu}
              openEditor={openEditor}
              pins={pins}
              togglePin={togglePin}
              drafts={drafts}
              draft={registrations[view]}
              setDraft={setRegistration}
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
              back={() => back(['work', id])}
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
        {explained && <Explanation place={explained} close={() => explain(null)} />}
        {help && <Help close={() => setHelp(false)} />}
        {download && (
          <Offline
            close={() => {
              setDownload(false)
              go(['atlas', 'all'], true)
            }}
          />
        )}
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
        <span className="previewFlag">시안 63 · 합성 자료 · 저장·실행 안 됨</span>
      </div>
    </KY.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
