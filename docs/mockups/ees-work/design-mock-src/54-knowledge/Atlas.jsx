import { useMemo, useState, useRef, useEffect } from 'react'
import {
  ArrowLeft,
  Layers3,
  PanelLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Layers,
  Network,
  Braces,
  ArrowUpRight,
  List,
  X,
  Workflow,
} from 'lucide-react'
import { regions, groupBy, regionBy, directory } from './directory'
import { Icon, useBox, SearchBox, pictures } from './common'
import { Finder } from './MapView'
import { ScopeTabs } from './Shared'

function Emblem({ id, size = 21 }) {
  const Logo = pictures[id] || Layers
  return <Logo size={size} strokeWidth={1.78} />
}
const tree0 = [
  [-1, -0.42],
  [0, -1.08],
  [0.96, -0.5],
  [0.69, 0.72],
  [-0.79, 0.72],
]
const hubLayout = (R) => {
  // Place each system's real areas as a family, keeping their ordering stable.
  if (R === 2)
    return {
      cx: 0.5,
      cy: 0.77,
      rx: 0.218,
      ry: 0.202,
      axes: [
        [-1, -0.26],
        [0, -1.04],
        [1, -0.26],
        [0.71, 0.94],
        [-0.71, 0.94],
      ],
    }
  return {
    cx: R === 0 ? 0.208 : 0.792,
    cy: 0.225,
    rx: 0.196,
    ry: 0.204,
    axes: tree0.map(([x, y]) => [R === 1 ? -x : x, y]),
  }
}
function clouds(systems, narrow) {
  const nodes = [],
    edges = []
  const single = systems.length === 1
  const map = (group, i) => {
    const { cx, cy, rx, ry, axes } = narrow
      ? { cx: 0.5, cy: 0.5, rx: 0.468, ry: 0.433, axes: tree0 }
      : single
        ? { cx: 0.5, cy: 0.5, rx: 0.405, ry: 0.416, axes: tree0 }
        : hubLayout(i)
    const point = (x, y) => ({ x, y: narrow ? (y + i) / systems.length : y })
    const hub = { ...group, ...point(cx, cy) }
    nodes.push(hub)
    group.areas.forEach((a, j) => {
      const [x, y] = axes[j]
      const item = { ...a, ...point(cx + rx * x, cy + ry * y) }
      nodes.push(item)
      edges.push([hub, item])
    })
  }
  systems.forEach(map)
  return { nodes, edges }
}

function Band({ items, r = 2.6 }) {
  return (
    <svg className="leafMarks" viewBox="-50 -50 100 100" aria-hidden="true">
      {items.map((proc, i) => {
        const a = (i * 2 * Math.PI) / items.length - Math.PI / 2
        return <circle key={proc.id} cx={Math.cos(a) * 44} cy={Math.sin(a) * 44} r={r || 2.6} />
      })}
    </svg>
  )
}
function useDive(ref, back, forward) {
  const cooldown = useRef(performance.now())
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let accum = 0,
      last = 0
    const onWheel = (e) => {
      if (el.scrollHeight > el.clientHeight + 8 || e.ctrlKey || e.metaKey || !e.deltaY) return
      const target = e.target.closest('[data-atlas]')
      if (e.deltaY < 0 && !target) return
      if (!target && e.deltaY > 0 && !back) return
      e.preventDefault()
      const now = performance.now()
      if (now - cooldown.current < 480) return
      if (now - last > 300) accum = 0
      accum += e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      last = now
      if (Math.abs(accum) < 88) return
      if (accum < 0 && target) {
        forward(target.dataset.atlas)
        cooldown.current = now
      } else if (accum > 0 && back) {
        back()
        cooldown.current = now
      }
      accum = 0
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, back, forward])
}

function Constellation({ region, hot, point, visit, back }) {
  const [ref, { w, h }] = useBox()
  const narrow = w < 640
  const single = !!region
  const systems = region ? [region] : regions
  const { nodes, edges } = useMemo(() => clouds(systems, narrow), [region, narrow])
  const insetX = narrow ? 57 : Math.min(95, w * 0.096),
    insetY = narrow ? 20 : 60
  const width = Math.max(174, w - 2 * insetX)
  const height = narrow
    ? Math.max(single ? h - 74 : 0, systems.length * 327)
    : Math.max(355, h - 2 * insetY - 20)
  const x = (n) => Math.round(insetX + n.x * width)
  const y = (n) => Math.round(insetY + n.y * height)
  const scale = narrow ? 0.79 : Math.min(1.27, Math.max(0.75, Math.min(w / 884, (h - 10) / 625)))
  const size = (n) => (n.kind === 'system' ? (single ? 99 : 76) : single ? 72 : 49) * scale
  useDive(ref, back, visit)
  const selected = groupBy(hot)?.system || regionBy(hot)?.id
  return (
    <div
      className={'cloudStage ' + (single ? 'expandedSystem ' : '') + (narrow ? 'stripTree' : '')}
      ref={ref}
    >
      <div
        className="cloudFrame"
        style={{ height: height + insetY * 2 + 20 }}
        role="group"
        aria-label={region ? region.full : '시스템 3개와 업무 영역 15개'}
      >
        <svg className="forestWires" width="100%" height="100%" aria-hidden="true">
          {edges.map(([a, b]) => {
            const x0 = x(a),
              x1 = x(b),
              y0 = y(a),
              y1 = y(b)
            const d =
              'M' +
              [x0, y0] +
              ' Q' +
              [(x0 + x1) * 0.5 - (y1 - y0) * 0.12, (y0 + y1) * 0.5 + (x1 - x0) * 0.12, x1, y1]
            return (
              <path
                key={b.id}
                className={
                  a.id +
                  (hot === b.id || hot === a.id ? ' active' : '') +
                  (selected && selected !== a.id ? ' mute' : '')
                }
                d={d}
              />
            )
          })}
        </svg>
        {nodes.map((n) => {
          const root = n.kind === 'system',
            family = root ? n.id : n.system,
            r = size(n)
          const inactive = selected && family !== selected
          return (
            <button
              key={n.id}
              data-atlas={n.id}
              aria-label={n.name + ' · 업무 ' + n.items.length + '개'}
              title={n.name + ' · 업무 ' + n.items.length + '개'}
              className={[
                'clusterNode',
                n.kind,
                family,
                hot === n.id ? 'lit' : '',
                inactive ? 'mute' : '',
              ].join(' ')}
              style={{ left: x(n), top: y(n), width: r, height: r, '--rad': r + 'px' }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') point(n.id)
              }}
              onPointerLeave={() => point('')}
              onFocus={() => point(n.id)}
              onBlur={() => point('')}
              onClick={() => visit(n.id)}
            >
              {root ? (
                <span className="systemHub">
                  <b>{n.name}</b>
                  <small>{n.items.length}개</small>
                </span>
              ) : (
                <>
                  <Band items={n.items} />
                  <span className="clusterCore">
                    <Emblem id={n.id} size={Math.floor(r * 0.389)} />
                  </span>
                </>
              )}
              <span className="cloudLabel">
                {root ? n.full.replace(' 시스템', '') : n.name}
                {!root && single && <small>절차 {n.items.length}개</small>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function AreaTree({ area, point, hot, visit, back }) {
  const ref = useRef(null)
  useDive(ref, back, visit)
  return (
    <div className="treeView" ref={ref}>
      <div className={'treeInner ' + area.system}>
        {area.subjects.map((topic, i) => {
          const batch = area.items.slice(i * 4, i * 4 + 4)
          return (
            <section key={topic} className="topicGroup">
              <svg
                className="branchWires"
                width="100%"
                height="100%"
                viewBox="0 0 600 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {batch.map((p, k) => {
                  let rev = k > 1,
                    px = rev ? 418 : 182,
                    py = k % 2 ? 74 : 26
                  return (
                    <path
                      d={'M300 50 C' + [rev ? 375 : 225, 50, rev ? 346 : 254, py, px, py]}
                      key={p.id}
                      className={hot === p.id ? 'active' : ''}
                    />
                  )
                })}
              </svg>
              <h3>
                <span>
                  <Emblem id={area.id} size={16} />
                </span>
                {area.core && i === 0 ? topic + ' 외' : topic}
              </h3>
              {batch.map((p, k) => (
                <button
                  key={p.id}
                  data-atlas={p.id}
                  title={p.name + ' · 관계 열기'}
                  className={'treeJob leaf' + k + (p.id === hot ? ' active' : '')}
                  onPointerEnter={() => point(p.id)}
                  onPointerLeave={() => point('')}
                  onFocus={() => point(p.id)}
                  onBlur={() => point('')}
                  onClick={() => visit(p.id)}
                >
                  <span className="sprout" />
                  <span>{p.name}</span>
                  <ChevronRight size={13} />
                </button>
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function AreaInspector({ area, region, hot, point, visit, edit, fold, close }) {
  const [search, filter] = useState('')
  const visible = area?.items.filter((p) => p.name.toLowerCase().includes(search.toLowerCase().trim()))
  const items =
    area?.items || region?.items || Object.values(directory.index).filter((n) => n.kind === 'proc')
  const used = new Set(items.flatMap((p) => p.jobs.map((j) => j.api)).filter(Boolean))
  const families = region ? [region] : regions
  return (
    <aside className={'info navigator ' + (fold ? 'sheet expanded' : '')} aria-label="영역 탐색">
      <div className="dockHeader">
        <b>{area ? '영역 정보' : '업무 탐색'}</b>
        <span className="push" />
        <Icon label="탐색 패널 닫기" onClick={close}>
          <X size={18} />
        </Icon>
      </div>
      <div className="dockScroll">
        <div className="summary">
          <div className="entityType">
            <Layers3 size={15} />{' '}
            {area ? area.system + ' · 업무 영역' : region ? '관리 시스템' : '전체 시스템'}
          </div>
          <h2>{area?.name || region?.full || '전체 업무'}</h2>
          <div className="facts">
            <span>
              <Workflow />
              {items.length}개 절차
            </span>
            <i />
            <span>
              <Braces />
              API {used.size}개
            </span>
          </div>
        </div>
        {area ? (
          <section className="directoryGroup">
            <SearchBox value={search} set={filter} placeholder="이 영역에서 절차 검색" />
            {visible.map((p) => (
              <button
                className={'directoryEntry ' + (p.id === hot ? 'hot' : '')}
                key={p.id}
                onPointerEnter={() => point(p.id)}
                onPointerLeave={() => point('')}
                onClick={() => edit(p.id)}
              >
                <span>{p.name}</span>
                <ArrowUpRight size={14} />
              </button>
            ))}
            {!visible.length && <div className="emptyline">일치하는 절차가 없습니다.</div>}
          </section>
        ) : (
          families.map((group) => (
            <section className="directoryGroup" key={group.id}>
              <button className={'familyHead ' + group.id} onClick={() => visit(group.id)}>
                <Emblem id={group.id} size={18} />
                <b>{group.name}</b> {group.full.replace(' 시스템', '')}
                <ChevronRight size={14} />
              </button>
              {group.areas.map((a) => (
                <button
                  className={'directoryEntry ' + (a.id === hot ? 'hot' : '')}
                  key={a.id}
                  onPointerEnter={() => point(a.id)}
                  onPointerLeave={() => point('')}
                  onFocus={() => point(a.id)}
                  onBlur={() => point('')}
                  onClick={() => visit(a.id)}
                >
                  <span>{a.name}</span>
                  <small>{a.items.length}</small>
                  <ChevronRight size={13} />
                </button>
              ))}
            </section>
          ))
        )}
      </div>
    </aside>
  )
}

export default function Atlas({ id, menu, onMap, openAtlas, openEditor, full, setFull, w }) {
  const area = groupBy(id),
    region = regionBy(id)
  const [hot, point] = useState('')
  const fold = w < 1060
  const [show, panel] = useState(!fold)
  const host = useRef(null)
  const back = () => (area ? openAtlas(area.system) : region ? openAtlas('all') : onMap('shift'))
  const visit = (key) => {
    if (key === id && region) {
      openAtlas('all')
      return
    }
    if (groupBy(key) || regionBy(key)) {
      openAtlas(key)
      return
    }
    onMap(key)
  }
  useEffect(() => panel(!fold), [fold])
  useEffect(() => {
    const handle = (e) => {
      if (e.target.closest('input,dialog,textarea') || document.querySelector('dialog[open]')) return
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        host.current?.querySelector('input')?.focus()
      }
      if (e.key === 'Escape') {
        if (fold && show) panel(false)
        else if (full) setFull(false)
        else back()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  return (
    <div className="view mapView atlasView" ref={host}>
      <header className="bar">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <Icon label={area ? '시스템으로' : region ? '전체 업무로' : '주요 업무로'} onClick={back}>
          <ArrowLeft size={17} />
        </Icon>
        <div className="crumbTrail">
          {id === 'all' ? (
            <h1>전체 업무</h1>
          ) : (
            <>
              <button onClick={() => openAtlas('all')}>전체 업무</button>
              <ChevronRight size={13} />
            </>
          )}
          {area && (
            <>
              <button onClick={() => openAtlas(area.system)}>{area.system}</button>
              <ChevronRight size={13} />
            </>
          )}
          {(area || region) && <h1>{area?.name || region.name}</h1>}
        </div>
        <div className="push" />
        {id === 'all' && <ScopeTabs current="all" {...{ openAtlas }} />}
        {!show && (
          <button aria-label="탐색 패널 열기" className="btn outline showAreas" onClick={() => panel(true)}>
            <List size={17} />
            <span>탐색</span>
          </button>
        )}
        <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
          {full ? <Minimize size={17} /> : <Maximize size={17} />}
        </Icon>
      </header>
      <div className="mapBody">
        <section className="orgSurface">
          <div className="stageBar">
            <Finder searchId="atlasSearch" graph={directory} select={visit} prompt="전체 업무와 API 검색" />
            <div className="push" />
            <button className="floatingToolbar homeCrumb" onClick={() => onMap('shift')}>
              <Network size={16} />
              <span>주요 업무</span>
            </button>
          </div>
          {area ? (
            <AreaTree {...{ area, hot, point, visit, back }} />
          ) : (
            <Constellation {...{ region, hot, point, visit, back: region ? back : null }} />
          )}
          <div className="scaleNote">
            <div>
              <b>
                {area
                  ? '절차 20개'
                  : region
                    ? '영역 5개 · 절차 100개'
                    : '시스템 3개 · 영역 15개 · 절차 300개'}
              </b>
            </div>
            <span>
              {area
                ? '절차를 선택하면 연결된 API가 열립니다.'
                : '테두리의 점 1개가 절차 1개입니다. 영역을 눌러 펼치세요.'}
            </span>
          </div>
        </section>
        {fold && show && (
          <button className="sheetShade" aria-label="탐색 바깥 닫기" onClick={() => panel(false)} />
        )}
        {show && (
          <AreaInspector
            {...{ area, region, hot, point, visit, fold }}
            edit={openEditor}
            close={() => panel(false)}
          />
        )}
      </div>
    </div>
  )
}
