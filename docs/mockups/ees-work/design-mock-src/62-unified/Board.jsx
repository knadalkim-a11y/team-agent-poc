import { extraResults } from './search'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Server,
  Cpu,
  Settings2,
  Network,
  Siren,
  Waves,
  SlidersHorizontal,
  ChevronRight,
  Braces,
  Gauge,
  ClipboardCheck,
  ClipboardList,
  MonitorCog,
  Maximize,
  Undo2,
  Minus,
  Plus,
  Move,
  TableProperties,
  PanelRightOpen,
  Activity,
  Search,
  ListFilter,
  Boxes,
  Zap,
  ListChecks,
} from 'lucide-react'
import { useK, Pick } from './model/Kits'
import { directory, regions, groups } from './model/directory'
import { knowledge as k } from './knowledge.js'
import { pictures, iconSet, useBox, Icon, Modal } from './model/common'
import { Finder } from './model/MapView'
import { Finder as FindProcedures, useExploreKeys } from './context/Elements'
import { families, sections, areaRoute, topicRoute, purposes } from './context/context.js'
import { MapHeader } from './Workspace'
import { apiIndex } from './catalog/api59.js'
import { apiRoute } from './navigation.js'
import { makeMap, handoffGroups } from './maps.js'
import { connectStage } from './canvas/stage.js'
import { Details, describe, primary } from './Details'

const topics = {
  equipment: Cpu,
  alarm: Siren,
  recipe: SlidersHorizontal,
  sensor: Activity,
  lot: Boxes,
  inspection: ClipboardCheck,
  supply: Boxes,
  order: ClipboardList,
  energy: Zap,
}
const purposeMarks = { setup: Settings2, ops: Activity, incident: Siren }
const scopes = [ListChecks, Gauge, Settings2, Cpu, Waves, Gauge]
function symbol(n, m) {
  if (n.kind === 'system') return Server
  if (n.kind === 'area') return pictures[n.id] || Network
  if (n.kind === 'topic') return topics[n.family.id] || MonitorCog
  if (n.kind === 'scope')
    return m.section.area.id === 'ems1'
      ? scopes[n.index] || Gauge
      : n.index
        ? pictures[m.section.area.id]
        : ListChecks
  if (n.kind === 'purpose') return purposeMarks[n.group.id]
  if (n.kind === 'api') return Braces
  if (n.kind === 'proc')
    return (
      iconSet[n.id] ||
      (n.proc.name.includes('이력')
        ? ClipboardList
        : n.proc.category === 'ops'
          ? ClipboardCheck
          : purposeMarks[n.proc.category])
    )
  return Network
}
const allSearch = {
  ...directory,
  nodes: [
    ...regions,
    ...groups.map((a) => ({ ...a, kind: 'proc', grouped: true })),
    ...directory.nodes.filter((n) => n.kind === 'proc' || n.kind === 'api'),
  ],
}
const allProcedures = k.procedures.map((proc) => ({ proc }))
const handoffPicks = handoffGroups.flat().map((id) => k.procs[id])
const controls = [
  ['minus', '축소', Minus],
  ['percent', '기본 배율로 보기'],
  ['plus', '확대', Plus],
  ['fit', '화면 맞춤', Maximize],
]
function Stage({ m, cache, choose }) {
  const scene = useRef(null)
  useLayoutEffect(() => connectStage(scene.current, m, cache), [m, cache])
  const active = new Set(
    m.links.filter((l) => l.a === m.pick || l.b === m.pick).flatMap((l) => [l.a, l.b]),
  )
  return (
    <div className="wm-play" ref={scene} data-map={m.kind}>
      <div className="wm-stage" role="group" aria-label="업무 관계 그래프" aria-describedby="u60-move">
        <div className="wm-world">
          <svg className="wm-links" aria-hidden="true" />
          <div className="wm-labels" aria-hidden="true" />
          <div className="wm-nodes">
            {m.nodes.map((n) => {
              const Mark = symbol(n, m)
              const picked = n.id === m.pick
              const label = n.proc?.name || n.name
              return (
                <button
                  type="button"
                  key={n.id}
                  className={'wm-node ' + (active.has(n.id) ? 'wm-related' : '')}
                  data-id={n.id}
                  data-kind={n.kind}
                  data-tone={n.tone}
                  aria-pressed={picked}
                  aria-label={label}
                  aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                  onClick={() => choose(n)}
                >
                  <span className="wm-glyph">
                    <Mark strokeWidth={1.75} />
                  </span>
                  <span className="wm-name">
                    <span className="wm-long">{n.name}</span>
                    {n.short && <span className="wm-short">{n.short}</span>}
                    {n.tag && <small>{n.tag}</small>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="wm-controls">
        <span className="wm-drag-hint">
          <Move size={16} />
          <span>드래그로 배치</span>
        </span>
        <div className="wm-position" hidden>
          <button
            type="button"
            className="wm-undo"
            title="마지막 이동 취소"
            aria-label="마지막 이동 취소"
          >
            <Undo2 size={16} />
          </button>
          <button type="button" className="wm-reset">
            배치 복원
          </button>
        </div>
        <div className="wm-zoom" role="group" aria-label="지도 배율">
          {controls.map(([id, label, Mark]) => (
            <button type="button" key={id} className={'wm-' + id} title={label} aria-label={label}>
              {Mark ? <Mark size={16} /> : '100%'}
            </button>
          ))}
        </div>
      </div>
      <span className="wm-off" id="u60-move">
        노드는 끌거나 방향키로 옮길 수 있습니다. 빈 곳을 끌면 화면이 이동합니다. 휠이나 두 손가락으로
        확대하세요. Esc로 이동을 취소합니다.
      </span>
      <span className="wm-off wm-notice" role="status" />
    </div>
  )
}
function Legend({ m }) {
  if (!m.legend.length) return null
  return (
    <div className="wm-legend">
      {m.legend.map(([id, name]) => (
        <span key={id} data-tone={id}>
          <i className={'wm-legend-' + id} />
          {name}
        </span>
      ))}
    </div>
  )
}
function Toolbar({ m, go, find, show, dock, panel }) {
  const nav = useK()
  const pid =
    m.anchor?.id ||
    sections[m.pick]?.area.core ||
    sections[m.pick]?.entry?.id ||
    m.areas?.[0]?.area.core ||
    m.areas?.[0]?.entry?.id ||
    'shift'
  const graph = useMemo(() => ({ ...allSearch, extra: (q) => extraResults(q, pid) }), [pid])
  const visit = (id) => {
    if (Array.isArray(id)) return id[0] === 'history' ? nav.history(...id.slice(1)) : go(id)
    if (sections[id] || regions.some((r) => r.id === id)) return nav.atlas(id)
    if (k.procs[id]) return nav.atlas(k.procs[id].area, id)
    if (apiIndex[id]) return nav.tool(id)
  }
  const isList = m.kind === 'all'
  const a = m.section?.area
  return (
    <div className="wm-toolbar">
      {isList && (
        <Finder graph={graph} select={visit} searchId="atlasSearch" prompt="업무, API, 실행값 검색" />
      )}
      {m.kind === 'area' && (
        <>
          <nav className="wm-crumb" aria-label="업무 위치">
            <button onClick={() => go(['atlas', 'all', a.id])}>전체 업무</button>
            <ChevronRight size={14} />
            <button onClick={() => nav.atlas(a.system)}>{a.system}</button>
            <ChevronRight size={14} />
            <strong>{a.name}</strong>
            <span>절차 {m.section.rows.length}개</span>
          </nav>
        </>
      )}
      {m.kind === 'subjects' && (
        <>
          <Pick
            label="업무 대상 선택"
            items={families}
            chosen={m.family.id}
            onChange={(id) => go(topicRoute(id))}
          />
          <span className="wm-counter">관련 절차 {m.family.rows.length}개</span>
        </>
      )}
      {m.kind === 'home' && (
        <>
          <Pick
            label="인계 절차 선택"
            items={
              m.group.length > 1
                ? handoffPicks
                : [m.proc, ...m.others, ...handoffPicks.filter((p) => !m.others.includes(p))]
            }
            chosen={m.proc.id}
            onChange={(id) => go(['home', id])}
          />
        </>
      )}
      {m.kind === 'apis' && (
        <button type="button" className="wm-procPicker" onClick={find}>
          <Search size={16} />
          <span>{m.proc.name}</span>
          <kbd>/</kbd>
        </button>
      )}
      {!isList && m.kind !== 'apis' && (
        <Icon label="절차 검색" className="wm-searchIcon" onClick={find}>
          <Search size={16} />
        </Icon>
      )}
      {m.kind === 'apis' && m.proc.id === 'shift' && (
        <div role="group" className="v-switch v-mapMode" aria-label="연결 기준">
          <button aria-pressed={!m.used} onClick={() => go(apiRoute(m.proc.id, m.selected?.job.id))}>
            게시 설정
          </button>
          <button
            aria-pressed={!!m.used}
            onClick={() => go(['apis', 'shift', m.selected?.job.id || 'alert', 'used'])}
          >
            실행 R041
          </button>
        </div>
      )}
      <span className="wm-fill" />
      {isList && m.id === 'all' && (
        <span className="wm-tally">
          시스템 {regions.length}개<i />
          업무 영역 {groups.length}개<i />
          절차 {k.procedures.length}개
        </span>
      )}
      {isList && m.id !== 'all' && (
        <button className="wm-return" onClick={() => go(['atlas', 'all', m.id])}>
          <Network size={16} />
          전체 업무
        </button>
      )}
      <Legend m={m} />
      {dock && !panel && (
        <Icon label="상세 열기" onClick={show}>
          <PanelRightOpen size={18} />
        </Icon>
      )}
    </div>
  )
}
export default function Board({ route, go, menu, full, setFull, pins, togglePin, cache }) {
  const nav = useK()
  const m = useMemo(() => makeMap(route), [route])
  const [ref, { w }] = useBox()
  const [panel, setPanel] = useState(true)
  const [sheet, open] = useState(false)
  const [finding, search] = useState(null)
  const dock = w >= 904
  const current = m.focus
  const summary = describe(m)
  const filterByGoal = (id, rows, scope) => {
    if (!id) return
    open(false)
    const goal = purposes.find((p) => p.id === id)
    search({
      title: scope + ' · ' + goal.name + ' 절차',
      rows: rows.filter((p) => p.category === id).map((proc) => ({ proc })),
    })
  }
  const ctx = { m, go, nav, pins, togglePin, filterByGoal }
  const action = primary(ctx)
  const show = () => (dock ? setPanel(true) : open(true))
  const find = () => search({})
  const choose = (n) => {
    if (n.id === current.id) {
      if (n.kind === 'system' && m.id === n.id) return go(['atlas', 'all', n.id])
      if (
        (n.kind === 'area' && m.kind === 'all') ||
        n.kind === 'system' ||
        (n.kind === 'proc' && ['area', 'home', 'subjects'].includes(m.kind))
      )
        return action.run()
      return show()
    }
    if (dock && !panel) setPanel(true)
    go(m.choose(n))
  }
  useEffect(() => {
    if (dock) open(false)
  }, [dock])
  useEffect(() => {
    open(false)
    search(null)
  }, [route])
  useExploreKeys(
    () => (m.kind === 'all' ? ref.current?.querySelector('#atlasSearch')?.focus() : find()),
    () => {
      if (full) return setFull(false)
      if (m.kind === 'area') go(['atlas', 'all', m.section.area.id])
      else if (m.kind === 'all' && m.id !== 'all') go(['atlas', 'all', m.id])
    },
  )
  function visit({ proc: p }) {
    search(null)
    if (m.kind === 'subjects') return go(topicRoute(m.family.id, p.id))
    if (m.kind === 'apis') return go(apiRoute(p.id))
    if (m.kind === 'home') return go(['home', p.id])
    go(areaRoute(p.area, p.id))
  }
  const searchRows =
    m.kind === 'subjects'
      ? m.family.rows
      : m.kind === 'area'
        ? m.section.rows.map((proc) => ({ proc }))
        : allProcedures
  const overviewRows = m.areas?.flatMap((a) => a.rows)
  const options = {
    all: m.kind === 'all' && (
      <Pick
        className="wm-goals"
        label="목적별 절차"
        chosen=""
        empty="목적별 절차"
        items={purposes.map((p) => ({
          id: p.id,
          name: p.name + ' ' + overviewRows.filter((x) => x.category === p.id).length + '개',
        }))}
        onChange={(id) => filterByGoal(id, overviewRows, m.id === 'all' ? '전체 업무' : m.id)}
      />
    ),
    home: m.kind === 'home' && m.group.length === 1 && (
      <button className="btn outline sAction" onClick={() => go(['home', 'shift'])}>
        인계 예시 보기
      </button>
    ),
    area: m.kind === 'area' && (
      <button
        className="btn outline sAction"
        onClick={() => go(areaRoute(m.section.area.id, m.proc.id, 'grid'))}
      >
        <TableProperties size={16} />
        전체 {m.section.rows.length}개
      </button>
    ),
    subjects: m.kind === 'subjects' && (
      <button
        className="btn outline sAction"
        onClick={() => go(['subjects', m.family.id, m.proc.id, 'roles'])}
      >
        <ListFilter size={16} />
        역할별 절차
      </button>
    ),
    apis: m.kind === 'apis' && (
      <button className="btn outline sAction" onClick={() => nav.api(m.selected?.job.api || m.proc.id)}>
        <Network size={16} />
        도구 관계도
      </button>
    ),
  }
  const details = (
    <Details
      key={m.key + ':' + m.pick + ':' + (m.selected?.key || '')}
      {...ctx}
      summary={summary}
      action={action}
      close={dock ? () => setPanel(false) : null}
    />
  )
  return (
    <div className="view wm-board" ref={ref}>
      <MapHeader {...{ menu, full, setFull }}>{options[m.kind]}</MapHeader>
      <div className="wm-frame">
        <div className="wm-surface" data-view={m.kind}>
          <Toolbar {...{ m, go, find, show, dock, panel }} />
          <Stage {...{ m, cache, choose }} />
        </div>
        {dock && panel && (
          <aside className="wm-inspect" aria-label="선택한 항목">
            {details}
          </aside>
        )}
        {!dock && (
          <div className="wm-peek" aria-live="polite">
            <button className="wm-summary" aria-label={summary.title + ' 상세 보기'} onClick={show}>
              <strong>
                {summary.title}
                <ChevronRight size={15} />
              </strong>
              <span>{summary.sub}</span>
            </button>
            <button className="btn primary" onClick={current.kind === 'scope' ? show : action.run}>
              {current.kind === 'scope' ? '절차 ' + m.item.rows.length + '개 보기' : action.label}
            </button>
            {summary.note && (
              <button className="wm-brief" onClick={show}>
                {summary.note}
              </button>
            )}
          </div>
        )}
        {!dock && sheet && (
          <Modal className="wm-modal" title="상세 보기" close={() => open(false)}>
            {details}
          </Modal>
        )}
        {finding && (
          <FindProcedures
            title={finding.title || (m.kind === 'subjects' ? m.family.name + ' 관련 절차' : '절차 찾기')}
            rows={finding.rows || searchRows}
            placeholder="시스템, 업무 영역, 범위, 절차명 검색"
            close={() => search(null)}
            selected={(r) => m.proc?.id === r.proc.id}
            select={visit}
            render={(r) => r.proc.system + ' / ' + sections[r.proc.area].area.name}
          />
        )}
      </div>
    </div>
  )
}
