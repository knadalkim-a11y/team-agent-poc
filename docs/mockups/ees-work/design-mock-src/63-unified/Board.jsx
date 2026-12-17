import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Settings2,
  Network,
  Siren,
  ChevronRight,
  Braces,
  ClipboardCheck,
  ClipboardList,
  Maximize,
  Undo2,
  Minus,
  Plus,
  Move,
  PanelRightOpen,
  Search,
} from 'lucide-react'
import { useK } from './model/Kits'
import { knowledge as k } from './knowledge.js'
import { iconSet, useBox, Icon, Modal } from './model/common'
import { Finder as FindProcedures, useExploreKeys } from './context/Elements'
import { sections } from './context/context.js'
import { MapHeader } from './Workspace'
import { apiRoute } from './navigation.js'
import { makeMap } from './maps.js'
import { connectStage } from './canvas/stage.js'
import { Details, describe, nodeNote, primary } from './Details'

const purposeMarks = { setup: Settings2, ops: ClipboardCheck, incident: Siren }
function symbol(n) {
  if (n.kind === 'api') return Braces
  return iconSet[n.id] || (n.proc.name.includes('이력') ? ClipboardList : purposeMarks[n.proc.category])
}
const allProcedures = k.procedures.map((proc) => ({ proc }))
const controls = [
  ['minus', '축소', Minus],
  ['percent', '기본 배율로 보기'],
  ['plus', '확대', Plus],
  ['fit', '화면 맞춤', Maximize],
]
function Stage({ m, cache, choose }) {
  const scene = useRef(null)
  useLayoutEffect(() => connectStage(scene.current, m, cache), [m, cache])
  const active = new Set(m.links.filter((l) => l.a === m.pick || l.b === m.pick).flatMap((l) => [l.a, l.b]))
  return (
    <div className="wm-play" ref={scene} data-map={m.kind}>
      <div className="wm-stage" role="group" aria-label="업무 관계 그래프" aria-describedby="u60-move">
        <div className="wm-world">
          <svg className="wm-links" aria-hidden="true" />
          <div className="wm-labels" aria-hidden="true" />
          <div className="wm-nodes">
            {m.nodes.map((n) => {
              const Mark = symbol(n)
              const picked = n.id === m.pick
              const note = nodeNote(n, m.selected)
              return (
                <button
                  type="button"
                  key={n.id}
                  className={'wm-node ' + (active.has(n.id) ? 'wm-related' : '')}
                  data-id={n.id}
                  data-kind={n.kind}
                  data-tone={n.tone}
                  aria-pressed={picked}
                  aria-label={n.name}
                  aria-description={note || undefined}
                  aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                  onClick={() => choose(n)}
                >
                  <span className="wm-glyph">
                    <Mark strokeWidth={1.75} />
                  </span>
                  <span className="wm-name">
                    <span className="wm-long">{n.name}</span>
                    {note && <small>{note}</small>}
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
          <button type="button" className="wm-undo" title="마지막 이동 취소" aria-label="마지막 이동 취소">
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
  return (
    <div className="wm-toolbar">
      <button type="button" className="wm-procPicker" onClick={find}>
        <Search size={16} />
        <span>{m.proc.name}</span>
        <kbd>/</kbd>
      </button>
      {m.proc.id === 'shift' && (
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
  const [finding, search] = useState(false)
  const dock = w >= 904
  const current = m.focus
  const summary = describe(m)
  const ctx = { m, go, nav, pins, togglePin }
  const action = primary(ctx)
  const show = () => (dock ? setPanel(true) : open(true))
  const find = () => search(true)
  const choose = (n) => {
    if (n.id === current.id) return show()
    if (dock && !panel) setPanel(true)
    go(m.choose(n))
  }
  useEffect(() => {
    if (dock) open(false)
  }, [dock])
  useEffect(() => {
    open(false)
    search(false)
  }, [route])
  useExploreKeys(find, () => {
    if (full) setFull(false)
  })
  function visit({ proc }) {
    search(false)
    go(apiRoute(proc.id))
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
      <MapHeader {...{ menu, full, setFull }}>
        <button className="btn outline sAction" onClick={() => nav.api(m.selected?.job.api || m.proc.id)}>
          <Network size={16} />
          도구 관계도
        </button>
      </MapHeader>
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
            <button className="btn primary" onClick={action.run}>
              {action.label}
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
            title="절차 찾기"
            rows={allProcedures}
            placeholder="시스템, 업무 영역, 범위, 절차명 검색"
            close={() => search(false)}
            selected={(r) => m.proc.id === r.proc.id}
            select={visit}
            render={(r) => r.proc.system + ' / ' + sections[r.proc.area].area.name}
          />
        )}
      </div>
    </div>
  )
}
