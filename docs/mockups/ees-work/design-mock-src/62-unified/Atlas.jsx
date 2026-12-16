import { useEffect, useState, useMemo, useRef } from 'react'
import {
  Search,
  SlidersHorizontal,
  X,
  ChevronDown,
  ChevronRight,
  Network,
  Rows3,
  PanelRightOpen,
  ScanSearch,
  ArrowLeft,
} from 'lucide-react'
import AtlasStage from './AtlasStage'
import AtlasDetail, { Goal } from './AtlasDetail'
import { MapHeader } from './Workspace'
import { useBox, Modal, Icon } from './model/common'
import { useK } from './model/Kits'
import { knowledge as k } from './knowledge.js'
import { AREAS } from './model/plant'
import { topics } from './model/business'
import { useExploreKeys } from './context/Elements'
import {
  byId,
  goals,
  entities,
  areas,
  adj,
  procInfo,
  systems,
  scopeRows,
  projection,
  findWork,
  routeForFocus,
  nameOf,
  interpret,
  connections,
  itemNames,
} from './atlasModel.js'
function Select({ value = '', label, items, change }) {
  return (
    <label className={'a-select' + (value ? ' filled' : '')}>
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{label}</option>
        {items.map((it) => (
          <option key={it.id} value={it.id}>
            {it.name}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}
function Lookup({ close, go, pid, scope }) {
  const [q, query] = useState('')
  const [idx, choose] = useState(0)
  const list = useRef(null)
  const results = useMemo(
    () =>
      q.trim()
        ? findWork(q, scope, pid)
        : ['shift', 'work009', 'incident', 'production', 'regular'].map((id) => ({
            key: id,
            label: nameOf(id),
            sub: byId[id].system + ' · ' + nameOf(byId[id].area),
            route: ['atlas', byId[id].area, id],
          })),
    [q, scope, pid],
  )
  function handle(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && results[idx]) go(results[idx].route)
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const n = Math.max(0, Math.min(results.length - 1, idx + (e.key === 'ArrowUp' ? -1 : 1)))
      choose(n)
      list.current?.children[n]?.scrollIntoView({ block: 'nearest' })
    }
  }
  return (
    <Modal title="업무 지도 검색" close={close} className="a-finder">
      <div className="a-query">
        <Search size={17} />
        <input
          data-first
          value={q}
          placeholder="절차, 작업, API, 인계 조건 또는 실행값"
          aria-label="업무 검색어"
          onKeyDown={handle}
          onChange={(e) => {
            query(e.target.value)
            choose(0)
            list.current?.scrollTo(0, 0)
          }}
        />
        {q && (
          <Icon
            label="검색어 지우기"
            onClick={() => {
              query('')
              choose(0)
            }}
          >
            <X size={15} />
          </Icon>
        )}
      </div>
      <div className="a-searchLabel">{q.trim() ? '검색 결과 ' + results.length + '개' : '주요 절차'}</div>
      <div ref={list} className="a-results">
        {results.map((r, i) => (
          <button
            key={r.key}
            onMouseMove={() => choose(i)}
            aria-pressed={idx === i}
            onClick={() => go(r.route)}
          >
            <span>
              <b>{r.label}</b>
              <small>{r.sub}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      {!results.length && <p>검색 결과가 없습니다. 다른 이름이나 번호를 입력하세요.</p>}
    </Modal>
  )
}
const choices = [
  { id: 'linked', name: '인계 있음' },
  { id: 'isolated', name: '인계 없음' },
  { id: 'cross', name: '시스템 간 인계' },
]
function Filters({ filters, scope, mode, apply, close }) {
  const [data, set] = useState(filters)
  const [area, from] = useState(scope)
  const patch = (item) => set({ ...data, ...item })
  const rows = scopeRows(area, data, mode)
  const assigned =
    data.subject &&
    rows.filter((p) => procInfo[p.id].roles.some((t) => t.id === data.subject && t.status === 'reviewed'))
      .length
  return (
    <Modal title="지도 필터" close={close} className="a-filterDialog">
      <div className="a-fields">
        <label>시스템과 영역</label>
        <Select
          label="전체 시스템"
          value={area === 'all' ? '' : area}
          items={systems.flatMap((id) => [
            { id, name: id + ' 전체' },
            ...areas.filter((a) => a.system === id).map((a) => ({ id: a.id, name: id + ' · ' + a.name })),
          ])}
          change={(v) => {
            from(v || 'all')
            patch({ item: '' })
          }}
        />
        <label>업무 목적</label>
        <div className="a-segments">
          {[{ id: '', name: '전체' }, ...goals].map((g) => (
            <button
              key={g.id}
              aria-pressed={(data.goal || '') === g.id}
              onClick={() => patch({ goal: g.id })}
            >
              {g.name}
            </button>
          ))}
        </div>
        <label>업무 대상 및 정보</label>
        <Select
          label="모든 대상"
          items={entities}
          value={data.subject}
          change={(subject) => patch({ subject, reviewed: false })}
        />
        {data.subject && (
          <div className="a-subjectNote">
            <label>
              <input
                type="checkbox"
                checked={!!data.reviewed}
                onChange={(e) => patch({ reviewed: e.target.checked })}
              />
              절차에 지정된 역할만
            </label>
            <p>
              {topics[data.subject].note} · 지정 {assigned}개
              {!data.reviewed && ' · 검토 후보 ' + (rows.length - assigned) + '개'}
            </p>
          </div>
        )}
        <label>인계 관계</label>
        <Select
          label={mode === 'home' ? '인계 있음' : '모든 절차'}
          items={mode === 'home' ? choices.slice(-1) : choices}
          value={data.relation}
          change={(relation) => patch({ relation })}
        />
        {data.api && (
          <button className="a-chip" onClick={() => patch({ api: '' })}>
            {k.apis[data.api].name} <X size={14} />
          </button>
        )}
      </div>
      <footer>
        <button
          className="btn outline"
          onClick={() => {
            from('all')
            set({})
          }}
        >
          초기화
        </button>
        <button className="btn primary" onClick={() => apply(area, data)}>
          절차 {rows.length}개 보기
        </button>
      </footer>
    </Modal>
  )
}
function ListView({ rows, select, chosen, filters, focus }) {
  const nav = useK()
  const ordered = [...rows].sort(
    (a, b) =>
      Number(b.id === chosen) - Number(a.id === chosen) ||
      Number(b.id === focus) - Number(a.id === focus) ||
      adj.get(b.id).length - adj.get(a.id).length,
  )
  return (
    <div className="a-table">
      <div className="a-row head">
        <span>업무 절차</span>
        <span>시스템 · 영역</span>
        <span>목적</span>
        <span>인계 조건</span>
        <span>작업</span>
        <span />
      </div>
      {ordered.map((p) => {
        const i = procInfo[p.id],
          role = i.roles.find((t) => t.id === filters.subject)
        return (
          <div className="a-row" key={p.id} data-selected={p.id === chosen}>
            <button onClick={() => select(p)}>
              <b>{p.name}</b>
              <small>
                {role
                  ? role.role + ' · ' + (role.status === 'candidate' ? '검토 후보' : '지정됨')
                  : i.scope.name}
              </small>
            </button>
            <span>
              {p.system} · {i.area.name}
            </span>
            <Goal p={p} />
            <button onClick={() => nav.home(p.id)} disabled={!i.links.length}>
              {i.links.length ? i.links.length + '건' : '없음'}
            </button>
            <span>{i.places.length}개</span>
            <button onClick={() => nav.toGuide(p.id)}>절차 열기</button>
          </div>
        )
      })}
    </div>
  )
}
function Overview({ data, select, inspect, scope }) {
  const [tab, setTab] = useState('routes')
  const { inside, outside, rows } = data
  const all = [...inside, ...outside]
  return (
    <aside className="a-index">
      <div className="a-summary">
        <h2>{scope === 'all' ? '전체 인계' : nameOf(scope)}</h2>
        <p>
          인계 조건 {all.length}건
          {outside.length > 0 ? ' · 범위 밖 연결 ' + outside.length + '건 포함' : ''}
        </p>
      </div>
      <div className="a-tabs">
        <button aria-pressed={tab === 'routes'} onClick={() => setTab('routes')}>
          인계 조건
        </button>
        <button aria-pressed={tab === 'procs'} onClick={() => setTab('procs')}>
          업무 절차 {rows.length}
        </button>
      </div>
      {tab === 'routes'
        ? all.map((r) => (
            <button className="a-bridge" key={r.id} onClick={() => inspect(r)}>
              <b>{r.condition}</b>
              <small>
                {nameOf(r.from)} → {nameOf(r.to)}
              </small>
            </button>
          ))
        : rows.map((p) => (
            <button className="a-bridge" key={p.id} onClick={() => select(p)}>
              <b>{p.name}</b>
              <small>
                {p.system} · {nameOf(p.area)}
              </small>
            </button>
          ))}
    </aside>
  )
}
export default function Atlas({ route, go, menu, full, setFull, pins, togglePin, cache }) {
  const nav = useK()
  const [ref, { w }] = useBox()
  const parsed = interpret(route)
  const { mode, scope, pid, subject } = parsed
  const focus = mode === 'home' && pid

  const [panel, open] = useState(!!pid)
  const [index, browse] = useState(false)
  const [dialog, popup] = useState('')
  const [table, list] = useState(false)
  const [state, filter] = useState(() => (subject ? { subject } : cache.get('filter-' + mode) || {}))
  const [hops, expand] = useState(1)
  const [showRoutes, toggle] = useState(true)
  const desktop = w >= 940
  const filtered = useMemo(() => scopeRows(scope, state, mode), [scope, state, mode])
  const filters = focus || (pid && !filtered.some((p) => p.id === pid)) ? {} : state
  const rows = useMemo(
    () =>
      focus ? [...connections(pid, hops).keys()].map((id) => byId[id]) : scopeRows(scope, filters, mode),
    [scope, filters, mode, focus, hops, pid],
  )
  const data = useMemo(
    () => projection(rows, focus ? '' : filters.relation),
    [rows, focus, filters.relation],
  )
  const selected = pid && byId[pid]
  const rule = parsed.edge
  const viewKey = [mode, scope, focus || '', hops, rows.map((p) => p.id).join('.')].join(':')
  const profile = () => {
    if (parsed.subject) return { subject: parsed.subject }
    const old = { ...cache.get('filter-' + mode) }
    if (old.item && !old.item.startsWith(scope + '_')) delete old.item
    return pid && !scopeRows(scope, old, mode).some((p) => p.id === pid) ? {} : old
  }
  useEffect(() => {
    open(!!pid && (!focus || !!parsed.edge || ref.current.clientWidth >= 940))
    browse(false)
    popup('')
    filter(profile())
  }, [route])
  useEffect(() => {
    expand(1)
  }, [pid, mode])
  function apply(area, values, view = mode) {
    if (area !== scope) values = { ...values, item: '' }
    cache.set('filter-' + view, values)
    filter(values)
    popup('')
    browse(false)
    open(false)
    go([view, area])
  }
  const reset = () => {
    list(false)
    toggle(true)
    apply('all', {})
  }
  const select = (p) => {
    if (p.id === pid) {
      open(true)
      if (parsed.edge) go(['home', p.id])
      return
    }
    go(routeForFocus(mode, scope, p))
  }
  const close = () => {
    open(false)
    if (!focus && pid) go([mode, scope])
  }
  const inspect = (r) => {
    if (!r) {
      if (parsed.edge) go(['home', pid])
      return
    }
    if (!focus || !adj.get(pid).includes(r)) {
      go(['home', r.from, r.id])
      return
    }
    go(['home', pid, r.id])
  }
  const activate = (n) => {
    if (n.kind === 'area') return apply(n.id, filters)
    if (n.kind === 'scope') return apply(scope, { ...filters, item: filters.item === n.id ? '' : n.id })
    select(n.p)
  }
  function navigate(next) {
    popup('')
    list(false)
    const [v, id, j, z] = next
    if (v === 'history') return nav.history(id, j, z)
    if (v === 'tool') return nav.tool(id)
    if (v === 'filter') return apply('all', { subject: id }, 'atlas')
    if (v === 'atlas') {
      cache.delete('filter-' + mode)
      cache.delete('filter-atlas')
      filter({})
      if (mode === 'home' && j) return nav.home(j)
    }
    go(next)
  }
  const backLink = () => go(['home', cache.get('last-scope') || 'all'])
  useEffect(() => {
    if (!focus) cache.set('last-scope', scope)
  }, [focus, scope])
  useExploreKeys(
    () => popup('search'),
    () => {
      if (panel) close()
      else if (index) browse(false)
      else if (focus) backLink()
      else reset()
    },
  )
  const activity = Object.entries(filters).filter(([name, v]) => v && name !== 'reviewed').length
  const classes = ['view', 'a-atlas', table ? 'tabular' : '', desktop ? 'a-docked' : 'a-sheet'].join(' ')
  const count = data.inside.length
  const rowsCount = rows.length
  const area = AREAS[scope]
  const selectedRule = rule && pid && adj.get(pid).includes(rule) ? rule : null
  const chips = focus
    ? []
    : [
        ['item', itemNames[filters.item]],
        [
          'subject',
          filters.subject && topics[filters.subject].name + (filters.reviewed ? ' · 지정됨' : ''),
        ],
        ['api', filters.api && k.apis[filters.api].name],
        ['relation', choices.find((c) => c.id === filters.relation)?.name],
      ].filter((x) => x[1])
  const isDetail = selected && panel
  const dockIndex = !isDetail && (index || (desktop && mode === 'home' && !pid && !table))
  return (
    <div className={classes} ref={ref}>
      <MapHeader {...{ menu, full, setFull }}>
        <button className="btn outline sAction" onClick={() => list(!table)}>
          {table ? <Network size={16} /> : <Rows3 size={16} />}
          {table ? '지도 보기' : '목록 보기'}
        </button>
      </MapHeader>
      <div className="a-bar">
        <button type="button" className="a-search" onClick={() => popup('search')} aria-label="업무 검색">
          <Search size={16} />
          <span>절차, 작업, API 검색</span>
          <kbd>/</kbd>
        </button>
        {focus ? (
          <>
            <button className="a-back" onClick={backLink}>
              <ArrowLeft size={15} />
              {(cache.get('last-scope') || 'all') === 'all' ? '전체 인계' : '이전 범위'}
            </button>
            <b className="a-pinName">{selected.name}</b>
            <span className="a-fill" />
            <div className="a-segments">
              <button aria-pressed={hops === 1} onClick={() => expand(1)}>
                직접 연결
              </button>
              <button aria-pressed={hops === 2} onClick={() => expand(2)}>
                한 단계 더
              </button>
            </div>
          </>
        ) : (
          <>
            <Select
              label="전체 시스템"
              value={area?.system || (scope !== 'all' ? scope : '')}
              items={systems.map((id) => ({ id, name: id }))}
              change={(v) => apply(v || 'all', filters)}
            />
            <Select
              label="전체 영역"
              value={area?.id}
              items={areas.filter((a) => scope === 'all' || a.system === (area?.system || scope))}
              change={(v) => apply(v || area?.system || 'all', filters)}
            />
            {area && <span className="a-areaName">{area.name}</span>}
            <button className={'a-controls' + (activity ? ' filled' : '')} onClick={() => popup('filters')}>
              <SlidersHorizontal size={15} />
              필터{activity > 0 && <b>{activity}</b>}
            </button>
            {(area || scope !== 'all' || activity > 0) && (
              <Icon label="전체 지도 초기화" className="a-clear" onClick={reset}>
                <X size={16} />
              </Icon>
            )}
            <span className="a-fill" />
            <div className="a-counts">
              <span>
                절차 <b>{rowsCount}</b>개
              </span>
              <i />
              <button
                onClick={() => {
                  open(false)
                  browse(!index)
                }}
              >
                인계 조건 <b>{count + data.outside.length}</b>건
                {data.outside.length > 0 && <small> · 범위 밖 {data.outside.length}</small>}
                <ChevronRight size={14} />
              </button>
            </div>
          </>
        )}
      </div>
      {chips.length > 0 && (
        <div className="a-chips">
          {chips.map(([key, label]) => (
            <button
              key={key}
              onClick={() =>
                apply(scope, { ...filters, [key]: '', ...(key === 'subject' ? { reviewed: false } : {}) })
              }
            >
              {label} <X size={14} />
            </button>
          ))}
          {filters.subject && !filters.reviewed && (
            <span>
              검토 후보{' '}
              {
                rows.filter((p) =>
                  procInfo[p.id].roles.some((r) => r.id === filters.subject && r.status === 'candidate'),
                ).length
              }
              개 포함
            </span>
          )}
        </div>
      )}
      <div className="a-frame">
        <div className="a-canvas">
          {focus && adj.get(pid).length === 0 && (
            <div className="a-nolinks">
              <b>등록된 인계 조건이 없습니다.</b>
              <button onClick={() => go(['atlas', selected.area, selected.id])}>같은 영역 보기</button>
            </div>
          )}
          {!rowsCount ? (
            <div className="a-blank">
              <ScanSearch size={32} />
              <b>일치하는 절차가 없습니다</b>
              <button className="btn outline" onClick={reset}>
                필터 초기화
              </button>
            </div>
          ) : table ? (
            <ListView {...{ rows, mode, select, chosen: pid, filters, focus }} />
          ) : (
            <AtlasStage
              key={viewKey}
              {...{
                rows,
                mode,
                focus,
                hops,
                relation: filters.relation,
                selection: pid,
                chosenEdge: selectedRule,
                activate,
                inspect,
                cache,
                viewKey,
                showRoutes: showRoutes || mode === 'home',
              }}
            />
          )}
          {selected && !panel && !focus && (
            <button className="a-preview" onClick={() => open(true)}>
              <PanelRightOpen size={16} />
              {selected.name}
            </button>
          )}
          {!focus && (
            <footer className="a-legend">
              {goals.map((g) => (
                <button
                  key={g.id}
                  data-goal={g.id}
                  aria-pressed={filters.goal === g.id}
                  onClick={() => apply(scope, { ...filters, goal: filters.goal === g.id ? '' : g.id })}
                >
                  <i />
                  {g.name}
                  <b>{scopeRows(scope, { ...filters, goal: g.id }, mode).length}</b>
                </button>
              ))}
              <span className="a-fill" />
              {mode === 'atlas' && !table && (
                <>
                  <span className="a-member">
                    <i />
                    소속
                  </span>
                  <button
                    className="a-routes"
                    aria-pressed={showRoutes}
                    onClick={() => toggle(!showRoutes)}
                  >
                    <i />
                    인계
                  </button>
                </>
              )}
              <button
                className="a-openIndex"
                onClick={() => {
                  open(false)
                  browse(!index)
                }}
              >
                {rowsCount}개 · 인계 {count + data.outside.length}건
              </button>
            </footer>
          )}
          {focus && (
            <footer className="a-legend a-key">
              {!panel ? (
                <button className="a-openSelected" onClick={() => open(true)}>
                  <PanelRightOpen size={15} />
                  {selected.name}
                </button>
              ) : (
                <span>인계 조건을 선택하면 판단 작업을 볼 수 있습니다.</span>
              )}
              <span className="a-fill" />
              <button onClick={() => go(['atlas', selected.area, selected.id])}>전체 업무에서 보기</button>
            </footer>
          )}
        </div>
        {!desktop && (isDetail || index) && (
          <button
            className="a-veil"
            onClick={() => {
              close()
              browse(false)
            }}
            aria-label="정보창 바깥 닫기"
          />
        )}
        {isDetail ? (
          <AtlasDetail
            key={pid + '-' + (selectedRule?.id || '')}
            {...{
              p: selected,
              mode,
              pins,
              togglePin,
              subject: filters.subject,
              close,
              select,
              chosenEdge: selectedRule,
              onEdge: inspect,
              filter: (id) => apply('all', { api: id }, 'atlas'),
            }}
          />
        ) : (
          dockIndex && (
            <div className="a-dock">
              {(mode === 'atlas' || !desktop || table) && (
                <Icon label="목록 닫기" onClick={() => browse(false)}>
                  <X size={17} />
                </Icon>
              )}
              <Overview {...{ data, select, inspect, scope }} />
            </div>
          )
        )}
      </div>
      {dialog === 'search' && <Lookup close={() => popup('')} go={navigate} {...{ pid, scope }} />}
      {dialog === 'filters' && <Filters {...{ scope, filters, mode, apply }} close={() => popup('')} />}
    </div>
  )
}
