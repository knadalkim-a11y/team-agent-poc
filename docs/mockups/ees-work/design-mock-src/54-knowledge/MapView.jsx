import { useState, useRef, useEffect, useMemo } from 'react'
import {
  SlidersHorizontal,
  Route,
  Maximize,
  Minimize,
  LocateFixed,
  ChevronRight,
  ChevronLeft,
  ArrowUpLeft,
  PanelLeft,
  List,
  Network as GraphIcon,
  MousePointer2,
  X,
} from 'lucide-react'
import { Shape, Icon, Modal, SearchBox, nodeDetail } from './common'
import { kinds, pathBetween, collect, PROCEDURES } from './model'
import { directory, pageView, terms, goesWide, lookupScope } from './directory'
import { filterGraph } from './layout'
import Network from './Network'
import { InfoPanel, PathPanel } from './Info'

const allKinds = Object.keys(kinds)
export function findNodes(_graph, nodes, query) {
  const q = query.trim().toLowerCase().split(/\s+/)
  return nodes
    .filter((n) => q.every((w) => terms(n).includes(w)))
    .sort(
      (a, b) =>
        (q[0] ? (b.name.startsWith(q[0]) ? 1 : 0) - (a.name.startsWith(q[0]) ? 1 : 0) : 0) ||
        allKinds.indexOf(a.kind) - allKinds.indexOf(b.kind),
    )
}
export function Finder({
  graph,
  nodes = undefined,
  select,
  prompt = '업무, API, 필드 검색',
  searchId = 'graphSearch',
  labels = undefined,
  close = undefined,
  auto = false,
}) {
  const [q, set] = useState(''),
    [cursor, point] = useState(0),
    [shown, toggle] = useState(auto)
  const result = useMemo(
    () => (shown ? findNodes(graph, nodes || graph.nodes, q) : []),
    [graph, nodes, q, shown],
  )
  const [windowSize, extend] = useState(24)
  const ref = useRef(null),
    root = useRef(null)
  useEffect(() => {
    if (auto) ref.current?.focus()
    const away = (e) => {
      if (!root.current?.contains(e.target) && !auto) toggle(false)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [])
  useEffect(() => {
    root.current?.querySelector('.hovered')?.scrollIntoView({ block: 'nearest' })
  }, [cursor, q])
  function pick(id) {
    set('')
    toggle(false)
    point(0)
    extend(24)
    ref.current?.blur()
    select(id)
  }
  const key = (e) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      e.preventDefault()
      ref.current.blur()
      set('')
      point(0)
      toggle(false)
      close?.()
    }
    if (e.key === 'Enter' && result[cursor]) {
      e.preventDefault()
      pick(result[cursor].id)
    }
    if (['ArrowUp', 'ArrowDown'].includes(e.key) && result.length) {
      e.preventDefault()
      point((i) => Math.max(0, Math.min(i + (e.key === 'ArrowDown' ? 1 : -1), result.length - 1)))
    }
  }
  return (
    <div ref={root} className={'finder ' + (shown ? 'shown' : '')}>
      <SearchBox
        inputRef={ref}
        id={auto ? 'pathSearch' : searchId}
        value={q}
        set={(v) => {
          set(v)
          extend(24)
          point(0)
          toggle(true)
        }}
        placeholder={prompt}
        shortcut={!auto ? '/' : null}
        onFocus={() => toggle(true)}
        onKeyDown={key}
      />
      {shown && (
        <div className="matches" aria-label="검색 결과">
          <h5>{q ? '검색 결과 ' + result.length : '전체 항목 ' + result.length}</h5>
          {!result.length && <div className="emptyline">일치하는 항목이 없습니다.</div>}
          {result.slice(0, Math.max(cursor + 1, windowSize)).map((n, i) => (
            <button key={n.id} className={i === cursor ? 'hovered' : ''} onClick={() => pick(n.id)}>
              <Shape node={n} />
              <span className="foundName">
                {n.name}
                {n.kind === 'field' ? (
                  <small>{graph.index[n.api]?.name}</small>
                ) : n.grouped ? (
                  <small>{n.system}</small>
                ) : n.area ? (
                  <small>{lookupScope(n)?.name || n.service}</small>
                ) : null}
              </span>
              <small>{n.kind === 'field' ? n.key : (labels || kinds)[n.kind]}</small>
            </button>
          ))}
          {result.length > windowSize && (
            <button className="moreSearch" onClick={() => extend((s) => s + 36)}>
              결과 더 보기
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function MapTable({ graph, visible, select, picked, path }) {
  const [sort, change] = useState('type')
  const list = [...visible.nodes].sort((a, b) =>
    sort === 'count'
      ? graph.neighbors[b.id].length - graph.neighbors[a.id].length
      : sort === 'name'
        ? a.name.localeCompare(b.name, 'ko')
        : allKinds.indexOf(a.kind) - allKinds.indexOf(b.kind),
  )
  return (
    <section className="asList">
      <div className="thead">
        <button onClick={() => change('name')}>이름</button>
        <button onClick={() => change('type')}>유형</button>
        <span>세부 정보</span>
        <button onClick={() => change('count')}>전체 연결</button>
      </div>
      {list.map((n) => (
        <button
          key={n.id}
          data-entry={n.id}
          className={'listEntry ' + (picked === n.id || path?.includes(n.id) ? 'current' : '')}
          onClick={() => select(n.id)}
        >
          <span>
            <Shape node={n} />
            <b>{n.name}</b>
          </span>
          <span>{kinds[n.kind]}</span>
          <span>{nodeDetail(n, graph)}</span>
          <strong>
            {graph.neighbors[n.id].length}
            <ChevronRight size={13} />
          </strong>
        </button>
      ))}
      {!list.length && <p className="emptyline">선택한 범위에 표시할 항목이 없습니다.</p>}
    </section>
  )
}
export default function MapView({
  graph: g,
  route,
  openAtlas,
  openRun,
  h,
  openImpact,
  go,
  menu,
  full,
  setFull,
  pins,
  togglePin,
  w,
  system,
  setSystem,
  openEditor,
  notify,
  active,
  scope,
}) {
  const wide = goesWide(route)
  const [offset, setPage] = useState(0)
  const capacity = w < 356 || h < 460 ? 8 : 12
  useEffect(() => setPage(0), [route.join('/'), capacity])
  const [types, setTypes] = useState(allKinds)
  const [detail, setDetail] = useState(false)
  const [zoomDetail, seeZoom] = useState(false)
  const [traceHover, trace] = useState('')
  const focus = !wide && route[0] === 'map' && route[2] === 'focus' ? route[1] : ''
  const [edge, setEdge] = useState(null)
  const [table, showTable] = useState(false)
  const [history, hist] = useState([])
  const [filters, filter] = useState(false)
  const [expand, expandPanel] = useState(false)
  const [chooseSlot, lookup] = useState(-1)
  const [via, setVia] = useState('')
  const controls = useRef(null)
  const mini = w < 995
  const pathMode = route[0] === 'path'
  const [start, end] = (pathMode ? route.slice(1, 3) : []).map((x) => (Object.hasOwn(g.index, x) ? x : ''))
  const selected = pathMode ? start : g.index[route[1]] ? route[1] : ''
  const routeIds = useMemo(() => {
    if (!pathMode || !start || !end) return null
    const common = g.neighbors[start].filter((n) => n.kind === 'api' && g.neighbors[end].includes(n))
    if (start === end) return [start]
    if (common.length) return [start, common.find((n) => n.id === via)?.id || common[0].id, end]
    return pathBetween(start, end, g)
  }, [g, pathMode, start, end, via])
  const field = !pathMode && g.index[selected]?.kind === 'field' ? selected : ''
  const visible = useMemo(
    () =>
      wide
        ? pageView(g, selected || end, routeIds, offset, capacity)
        : filterGraph(
            g,
            pathMode ? 'all' : system,
            pathMode ? allKinds : types,
            pathMode ? '' : focus,
            field,
          ),
    [g, system, types, focus, pathMode, field, wide, selected, end, routeIds, offset, capacity],
  )
  const scopeGraph = useMemo(
    () =>
      system === 'all' || pathMode || wide
        ? g
        : collect(Object.fromEntries(Object.entries(PROCEDURES).filter(([, p]) => p.system === system))),
    [system, g, pathMode, wide],
  )
  const alertActive = !wide && (system !== 'all' || focus || types.length !== allKinds.length)
  const shownFields = table || zoomDetail || detail || focus || field || types.length === 1
  const area = wide ? lookupScope(g.index[selected]) : null
  const showPager = wide && !pathMode && visible.total > visible.pageSize
  const up = () => openAtlas(area?.id)
  const dock = pathMode || selected || edge
  const filtersRef = useRef(null)
  function clean() {
    setDetail(false)
    filter(false)
    setEdge(null)
    setSystem('all')
    setTypes(allKinds)
    setVia('')
    if (route[2] === 'focus') go(['map', selected], true)
  }
  function close() {
    if (wide && !edge && !pathMode) {
      up()
      return
    }
    filter(false)
    setEdge(null)
    expandPanel(false)
    if (pathMode) go(['map', start || 'none'], true)
    else if (!edge) go(['map', 'none'], true)
  }
  function choose(id, { back = false, fromOutside = false } = {}) {
    if (pathMode && !fromOutside) {
      const to = chooseSlot >= 0 ? chooseSlot : start && !end ? 1 : 0
      if (id === (to === 1 ? start : end) && (!start || !end || chooseSlot !== -1)) {
        notify('서로 다른 항목을 선택하세요.')
        return
      }
      const next = to === 0 ? [id, chooseSlot === 0 || !start ? end : ''] : [start, id]
      setVia('')
      lookup(-1)
      go(['path', next[0] || 'none', next[1] || 'none'], true)
      expandPanel(!!(next[0] && next[1]))
      return
    }
    if (wide && g.index[id]?.kind === 'system' && !fromOutside) {
      openAtlas(id)
      return
    }
    if (!visible.included.has(id) || fromOutside) clean()
    setPage(0)
    trace('')
    if (selected && selected !== id && !back) hist((v) => [...v.slice(-35), selected])
    setEdge(null)
    filter(false)
    if (mini) expandPanel(!!(selected === id || expand || table))
    go(['map', id, focus && visible.included.has(id) && !fromOutside ? 'focus' : ''], true)
    if (table)
      requestAnimationFrame(() =>
        document.querySelector('[data-entry="' + id + '"]')?.scrollIntoView({ block: 'nearest' }),
      )
    else if (!focus) requestAnimationFrame(() => controls.current?.reveal(id))
  }
  function changeTypes(v) {
    if (v.includes('field') && !types.includes('field')) setDetail(true)
    setTypes(v)
    setEdge(null)
    if (selected && !v.includes(g.index[selected].kind)) go(['map', 'none'], true)
    else if (focus) go(['map', selected], true)
  }
  function toggleFocus(id) {
    const next = focus ? '' : id
    setEdge(null)
    showTable(false)
    filter(false)
    expandPanel(false)
    if (!next && (!types.includes(g.index[id].kind) || !filterGraph(g, system, types, '').included.has(id)))
      clean()
    go(['map', id, next ? 'focus' : ''], true)
  }
  function openPath(a = selected, b = '') {
    clean()
    showTable(false)
    lookup(-1)
    go(['path', a || 'none', b || 'none'], true)
    expandPanel(!!b)
    controls.current?.fit()
  }
  useEffect(() => {
    function away(e) {
      if (!filtersRef.current?.contains(e.target)) filter(false)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [])
  useEffect(() => {
    if (!active) return
    if (route[0] !== 'path') lookup(-1)
    if (route[0] === 'map' && selected) {
      if (!visible.included.has(selected)) {
        clean()
      }
    }
  }, [route.join('/'), active])
  function filterScope(id) {
    setSystem(id)
    setEdge(null)
    expandPanel(false)
    const choices = filterGraph(g, id, types, '')
    const next =
      id !== 'all' && choices.included.has(id) ? id : choices.included.has(selected) ? selected : 'none'
    go(['map', next], true)
  }
  useEffect(() => {
    function key(e) {
      if (
        !active ||
        document.querySelector('dialog[open]') ||
        e.target.matches('input,textarea,select,[contenteditable]')
      )
        return
      if (e.key === 'Escape') {
        if (filters) filter(false)
        else if (full) setFull(false)
        else if (focus) toggleFocus(focus)
        else if (expand && mini) expandPanel(false)
        else if (pathMode || edge || selected) close()
        else if (alertActive) clean()
      }
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        document.getElementById('graphSearch')?.focus()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || table) return
      if (e.key === '+' || e.key === '=') controls.current?.zoom(1.22)
      if (e.key === '-') controls.current?.zoom(0.82)
      if (e.key.toLowerCase() === 'f') controls.current?.fit()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const clear = () => {
    if (filters) {
      filter(false)
      return
    }
    if (mini && expand) {
      expandPanel(false)
      return
    }
    if (pathMode || focus || (wide && !edge)) return
    close()
  }
  return (
    <div className="view mapView">
      <header className="bar">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <h1>API 관계</h1>
        {wide ? (
          <button className="scopeUp" onClick={up} aria-label="상위 업무 지도">
            <ArrowUpLeft size={15} />
            <span>전체 업무{area ? ' / ' + area.name : ''}</span>
          </button>
        ) : (
          <span className="counts scopeCurrent">
            주요 업무
            <i />
            {system === 'all' ? '8개 절차' : system}
          </span>
        )}
        <div className="push" />
        <div className="segment" aria-label="지도 표시">
          <button
            aria-label="그래프 보기"
            title="그래프"
            aria-pressed={!table}
            className={!table ? 'active' : ''}
            onClick={() => showTable(false)}
          >
            <GraphIcon size={16} />
            <span>그래프</span>
          </button>
          <button
            aria-label="목록 보기"
            title="목록"
            aria-pressed={table}
            className={table ? 'active' : ''}
            onClick={() => showTable(true)}
          >
            <List size={17} />
            <span>목록</span>
          </button>
        </div>
        <button
          className={'btn routeButton ' + (pathMode ? 'active' : 'outline')}
          onClick={() => (pathMode ? close() : openPath())}
          aria-label="경로 찾기"
          aria-pressed={pathMode}
        >
          <Route size={16} />
          <span>경로 찾기</span>
        </button>
        <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
          {full ? <Minimize size={18} /> : <Maximize size={18} />}
        </Icon>
      </header>
      <div className="mapBody">
        <div className={'stageArea ' + (dock ? 'hasPanel ' : '') + (table ? 'tabular' : '')}>
          <div className={'stageBar ' + (showPager ? 'paging' : '')}>
            <Finder
              prompt={showPager && w < 530 ? '검색' : '업무, API, 필드 검색'}
              graph={directory}
              select={(id) => {
                if (!pathMode && !visible.included.has(id)) clean()
                choose(id)
              }}
            />
            {showPager && (
              <div className="sheetPager floatingToolbar">
                <button
                  aria-label="이전 연결"
                  title="이전 연결"
                  onClick={() => setPage((n) => Math.max(n - visible.pageSize, 0))}
                  disabled={!offset}
                >
                  <ChevronLeft size={16} />
                </button>
                <span aria-live="polite">
                  {offset + 1}–{Math.min(offset + visible.pageSize, visible.total)} / {visible.total}
                </span>
                <button
                  aria-label="다음 연결"
                  title="다음 연결"
                  onClick={() => setPage((n) => n + visible.pageSize)}
                  disabled={offset + visible.pageSize >= visible.total}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
            {!pathMode && !wide && (
              <div className="filterSlot" ref={filtersRef}>
                <button
                  aria-label="필터"
                  title="필터"
                  className={'floatingToolbar filterBtn ' + (alertActive || filters ? 'active' : '')}
                  aria-expanded={filters}
                  onClick={() => filter(!filters)}
                >
                  <SlidersHorizontal size={16} />
                  <span>필터</span>
                  {alertActive && <i />}
                </button>
                {filters && (
                  <div className="popMenu filterBox">
                    <div className="sectionHeader">
                      <strong>표시할 항목</strong>
                      <button className="text" onClick={() => clean()}>
                        초기화
                      </button>
                    </div>
                    <h5>관리 시스템</h5>
                    <div className="tagrow">
                      {['all', 'EMS', 'MES', 'FDC'].map((id) => (
                        <button
                          key={id}
                          className={system === id ? 'active' : ''}
                          onClick={() => filterScope(id)}
                        >
                          {id === 'all' ? '전체' : id}
                        </button>
                      ))}
                    </div>
                    <h5>노드 유형</h5>
                    {Object.entries(kinds).map(([id, label]) => (
                      <label key={id}>
                        <input
                          type="checkbox"
                          checked={types.includes(id) && (id !== 'field' || !!shownFields)}
                          disabled={types.includes(id) && types.length === 1}
                          onChange={(e) => {
                            if (id === 'field' && e.target.checked && types.includes(id)) {
                              setDetail(true)
                              return
                            }
                            changeTypes(e.target.checked ? [...types, id] : types.filter((v) => v !== id))
                          }}
                        />
                        <span className={'kindDot ' + id} />
                        {label}
                      </label>
                    ))}
                    <button className="btn primary full" onClick={() => filter(false)}>
                      완료
                    </button>
                  </div>
                )}
              </div>
            )}
            {!pathMode && !!alertActive && (
              <button className="chip custom" title="범위 초기화" onClick={() => clean()}>
                {focus
                  ? field
                    ? '값 흐름'
                    : '직접 연결'
                  : system !== 'all'
                    ? system
                    : types.length + '개 유형'}
                <X size={14} />
              </button>
            )}
            {!table && !pathMode && selected && !wide && (
              <button
                title={focus ? '전체 보기' : field ? '값 흐름만 보기' : '직접 연결만 보기'}
                aria-label={focus ? '전체 보기' : field ? '값 흐름만 보기' : '선택 중심'}
                aria-pressed={!!focus}
                className={'floatingToolbar focusBtn ' + (focus ? 'active' : '')}
                onClick={() => toggleFocus(selected)}
              >
                <LocateFixed size={17} />
                <span>{focus ? '전체 보기' : field ? '값 흐름' : '선택 중심'}</span>
              </button>
            )}
            {pathMode && (
              <button onClick={close} className="chip custom">
                경로 찾기
                <X size={14} />
              </button>
            )}
          </div>
          {table ? (
            <MapTable
              graph={scopeGraph}
              visible={visible}
              select={choose}
              picked={selected}
              path={routeIds}
            />
          ) : (
            <Network
              active={active}
              traceHover={traceHover}
              detail={detail}
              onDetail={setDetail}
              seeZoom={seeZoom}
              graph={g}
              visible={visible}
              picked={selected}
              focus={wide && !routeIds?.length ? selected || end : focus}
              scopeKey={wide ? selected + offset : ''}
              onZoomOut={wide ? () => openAtlas(lookupScope(g.index[selected])?.id) : null}
              types={types}
              onTypes={changeTypes}
              controls={controls}
              system={system}
              choose={choose}
              clear={clear}
              inspectEdge={(e) => {
                if (!pathMode && e) {
                  setEdge(e)
                  expandPanel(true)
                }
              }}
              route={routeIds}
              pathMode={pathMode}
            />
          )}
          {!visible.nodes.length && !table && (
            <div className="noMatches">
              <p>표시할 항목이 없습니다.</p>
              <button className="btn outline" onClick={clean}>
                필터 초기화
              </button>
            </div>
          )}
          {!table && pathMode && !routeIds?.length && (
            <div className="graphTip">
              <MousePointer2 size={16} />
              {start ? '도착 항목을 선택하세요' : '출발 항목을 선택하세요'}
            </div>
          )}
        </div>
        {mini && dock && expand && (
          <button className="sheetShade" aria-label="상세 정보 접기" onClick={() => expandPanel(false)} />
        )}
        {pathMode ? (
          <PathPanel
            graph={g}
            start={start}
            end={end}
            route={routeIds}
            choose={(id) => choose(id, { fromOutside: true })}
            unset={(i) =>
              go(['path', i === 0 ? 'none' : start || 'none', i === 1 ? 'none' : end || 'none'], true)
            }
            swap={() => go(['path', end || 'none', start || 'none'], true)}
            close={close}
            edit={openEditor}
            lookup={lookup}
            switchTo={setVia}
            mini={mini}
            expanded={expand}
            setExpanded={expandPanel}
          />
        ) : (
          <InfoPanel
            trace={trace}
            impact={openImpact}
            openRun={openRun}
            graph={scopeGraph}
            wide={wide}
            count={
              wide
                ? visible.total
                : visible.edges.filter((e) => [e.source, e.target].includes(selected)).length
            }
            system={system}
            selected={selected}
            close={close}
            select={choose}
            pins={pins}
            togglePin={togglePin}
            openPath={openPath}
            edit={openEditor}
            focus={focus}
            toggleFocus={toggleFocus}
            edge={edge}
            history={history}
            previous={() => {
              choose(history.at(-1), { back: true })
              hist((h) => h.slice(0, -1))
            }}
            mini={mini}
            expanded={expand}
            setExpanded={expandPanel}
            scope={scope}
          />
        )}
      </div>
      {chooseSlot >= 0 && (
        <Modal title={(chooseSlot === 0 ? '출발' : '도착') + ' 항목 선택'} close={() => lookup(-1)}>
          <Finder auto graph={directory} select={(id) => choose(id)} close={() => lookup(-1)} />
        </Modal>
      )}
    </div>
  )
}
