import { useMemo, useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  LocateFixed,
  PanelLeft,
  Boxes,
  Maximize,
  Minimize,
  Network as GraphIcon,
  GitFork,
  X,
} from 'lucide-react'
import { shared as g, directory } from './directory'
import { Icon, Shape, SearchBox } from './common'
import { Finder } from './MapView'
import Network from './Network'
import { filterGraph } from './layout'

const labels = { proc: '업무 영역', api: '공유 API' }
const both = Object.keys(labels)
export function ScopeTabs({ current, openAtlas }) {
  return (
    <div className="segment scopeTabs" aria-label="업무 관계 유형">
      <button
        aria-label="소속"
        className={current === 'all' ? 'active' : ''}
        aria-pressed={current === 'all'}
        onClick={() => openAtlas('all')}
      >
        <Boxes size={16} />
        <span>소속</span>
      </button>
      <button
        aria-label="공유 API"
        className={current === 'shared' ? 'active' : ''}
        aria-pressed={current === 'shared'}
        onClick={() => openAtlas('shared', 'alarm')}
      >
        <GitFork size={16} />
        <span>공유 API</span>
      </button>
    </div>
  )
}
function UsageGroup({ edge, point, select, openEditor, filter }) {
  const area = g.index[edge.source]
  const [show, toggle] = useState(edge.uses.length < 3)
  const list = filter
    ? edge.uses.filter((u) =>
        [directory.index[u.source].name, area.name, area.system].join(' ').toLowerCase().includes(filter),
      )
    : edge.uses
  if (!list.length) return null
  return (
    <section className="areaUsage">
      <div className="areaUsageHead" onPointerEnter={() => point(area.id)} onPointerLeave={() => point('')}>
        <button title="영역에서 공유하는 API 보기" onClick={() => select(area.id)}>
          <i className={'sysdot ' + area.system} />
          {area.system} · {area.name}
          <ArrowUpRight size={13} />
        </button>
        <button
          aria-label={area.name + ' 절차 펼치기'}
          aria-expanded={!!filter || show}
          onClick={() => (filter ? select(area.id) : toggle(!show))}
        >
          {list.length}개{show || filter ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>
      {(show || filter) &&
        list.map((u) => (
          <button key={u.source} className="shareUse" onClick={() => openEditor(u.source, u.jobs[0].id)}>
            <CornerDownRight size={14} />
            <span>
              {directory.index[u.source].name}
              <small>
                {u.jobs[0].no} {u.jobs[0].name}
              </small>
            </span>
            <ChevronRight size={13} />
          </button>
        ))}
    </section>
  )
}
function SharePanel({ node, select, point, close, openEditor, onMap, openAtlas, mini, expand, panel }) {
  const [q, search] = useState('')
  const filter = q.trim().toLowerCase()
  const api = node.kind === 'api'
  const links = api
    ? g.edges.filter((e) => e.target === node.id)
    : g.edges.filter((e) => e.source === node.id)
  const amount = api ? node.uses.length : new Set(links.flatMap((e) => e.uses.map((u) => u.source))).size
  return (
    <aside
      className={'info sharePanel ' + (mini ? 'sheet ' : '') + (expand ? 'expanded' : '')}
      aria-label="API 공유 정보"
    >
      {mini && !expand ? (
        <div className="peek">
          <button className="previewNode" onClick={() => panel(true)}>
            <Shape node={node} size={18} />
            <span>
              <small>{api ? '업무 영역 ' + links.length + '개' : '공유 API ' + links.length + '개'}</small>
              <b>
                {node.name}
                <ChevronUp size={15} />
              </b>
            </span>
          </button>
          <button className="btn outline" onClick={() => panel(true)}>
            상세 보기
          </button>
          <Icon label="공유 정보 닫기" onClick={close}>
            <X size={17} />
          </Icon>
        </div>
      ) : (
        <>
          {mini && (
            <button className="grip" onClick={() => panel(false)} aria-label="공유 정보 축소">
              <i />
            </button>
          )}
          <div className="dockHeader">
            <b>공유 정보</b>
            <Icon label="공유 정보 닫기" onClick={close}>
              <X size={17} />
            </Icon>
          </div>
          <div className="dockScroll">
            <div className={'summary ' + node.kind}>
              <div className="entityType">
                <i className="kindDot" />
                {api ? '공유 API' : node.system + ' · 업무 영역'}
              </div>
              <h2>{node.name}</h2>
              {api && (
                <div className="request">
                  <b>GET</b>
                  <code>{node.path}</code>
                </div>
              )}
              <p>
                {api
                  ? links.length + '개 업무 영역의 절차 ' + amount + '개에서 이 API를 호출합니다.'
                  : node.items.length + '개 절차 중 ' + amount + '개가 다른 영역과 API를 함께 사용합니다.'}
              </p>
              <button
                className="btn outline full"
                onClick={() => (api ? onMap(node.id) : openAtlas(node.id))}
              >
                {api ? <GraphIcon size={16} /> : <Boxes size={16} />}
                {api ? '작업과 결과 보기' : '소속 절차 보기'}
              </button>
            </div>
            <div className="shareItems">
              <h3>
                {api ? '사용 영역' : '공유 API'} <span>{links.length}</span>
              </h3>
              {api ? (
                <>
                  {amount >= 10 && <SearchBox placeholder="영역 또는 절차 검색" value={q} set={search} />}
                  {links.map((e) => (
                    <UsageGroup key={e.id} {...{ edge: e, point, select, openEditor, filter }} />
                  ))}
                  <p className="emptyline noUsages">일치하는 사용처가 없습니다.</p>
                </>
              ) : (
                links.map((e) => {
                  const a = g.index[e.target]
                  return (
                    <button
                      key={a.id}
                      className="relationRow"
                      onPointerEnter={() => point(a.id)}
                      onPointerLeave={() => point('')}
                      onClick={() => select(a.id)}
                    >
                      <Shape node={a} size={16} />
                      <span className="relText">
                        <b>{a.name}</b>
                        <small>
                          이 영역 절차 {e.uses.length}개 · 전체 {a.areaCount}개 영역
                        </small>
                      </span>
                      <ChevronRight size={14} />
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  )
}
export default function Shared({ id, menu, openAtlas, openEditor, onMap, full, setFull, w, h, change }) {
  const picked = Object.hasOwn(g.index, id) ? id : 'alarm'
  const [detail, panel] = useState(false)
  const show = id !== 'none'
  const [override, focus] = useState(null)
  const tight = w < 356 || h < 452
  useEffect(() => focus(null), [tight])
  const zoom = override ?? tight
  const [hot, point] = useState('')
  const mini = w < 995
  const key = show ? picked : ''
  const controls = useRef(null)
  const focusKey = zoom ? key : ''
  const visible = useMemo(() => (focusKey ? filterGraph(g, 'all', both, focusKey) : g), [focusKey])
  function select(id) {
    point('')
    if (key === id && mini) panel(true)
    change(id)
  }
  function close() {
    panel(false)
    focus(false)
    point('')
    change('none')
  }
  useEffect(() => {
    const handle = (e) => {
      if (e.target.closest('input,dialog,textarea') || document.querySelector('dialog[open]')) return
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        document.getElementById('sharedSearch')?.focus()
      }
      if (e.key === 'Escape') {
        if (detail && mini) panel(false)
        else if (full) setFull(false)
        else if (zoom) focus(false)
        else if (show) close()
        else openAtlas('all')
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === '+' || e.key === '=') controls.current?.zoom(1.22)
      if (e.key === '-') controls.current?.zoom(0.82)
      if (e.key.toLowerCase() === 'f') controls.current?.fit()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  return (
    <div className="view mapView sharing">
      <header className="bar">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={18} />
        </Icon>
        <span className="sep" />
        <Icon label="전체 업무로" onClick={() => openAtlas('all')}>
          <ArrowLeft size={17} />
        </Icon>
        <h1>전체 업무</h1>
        <span className="counts">영역별 API 사용 관계</span>
        <div className="push" />
        <ScopeTabs current="shared" {...{ openAtlas }} />
        <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
          {full ? <Minimize size={17} /> : <Maximize size={17} />}
        </Icon>
      </header>
      <div className="mapBody">
        <div className={'stageArea ' + (show ? 'hasPanel' : '')}>
          <div className="stageBar">
            <Finder
              graph={g}
              searchId="sharedSearch"
              select={select}
              prompt="업무 영역, 공유 API 검색"
              labels={labels}
            />
            {show && (
              <button
                className={'floatingToolbar focusBtn ' + (zoom ? 'active' : '')}
                onClick={() => focus(!zoom)}
                aria-pressed={zoom}
                aria-label={zoom ? '전체 보기' : '선택 중심'}
              >
                <LocateFixed size={16} />
                <span>{zoom ? '전체 보기' : '선택 중심'}</span>
              </button>
            )}
          </div>
          <Network
            active
            graph={g}
            visible={visible}
            picked={key}
            choose={select}
            focus={focusKey}
            types={both}
            labels={labels}
            clear={() => {
              if (!zoom) close()
            }}
            inspectEdge={(e) => select(e.target)}
            controls={controls}
            system="all"
            traceHover={hot}
          />
        </div>
        {mini && detail && show && (
          <button className="sheetShade" aria-label="상세 정보 접기" onClick={() => panel(false)} />
        )}
        {show && (
          <SharePanel
            key={picked}
            {...{
              node: g.index[picked],
              select,
              point,
              close,
              openEditor,
              onMap,
              openAtlas,
              mini,
              expand: detail,
              panel,
            }}
          />
        )}
      </div>
    </div>
  )
}
