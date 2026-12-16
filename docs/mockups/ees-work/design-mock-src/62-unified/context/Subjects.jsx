import {MapHeader} from '../Workspace.jsx'
import { useState, useRef, useEffect } from 'react'
import { ChevronRight, History, ArrowUpRight, Waypoints } from 'lucide-react'
import { AREAS } from '../model/model'
import { useK, Pick, purposeIcons } from '../model/Kits'
import { topicIcons } from '../model/Trace'
import { resource } from '../model/business'
import { families, familyFor, roleFor, topicRoute } from './context.js'
import {
  ContextBar,
  Wires,
  Finder,
  LeafIcon,
  Peek,
  SearchAction,
  useExploreKeys,
  usePeek,
} from './Elements'

function Example({ topic }) {
  const nav = useK()
  if (topic !== 'equipment' && topic !== 'alarm') return null
  const label = topic === 'alarm' ? '알람 인계 기록' : '설비 점검 기록'
  return (
    <button
      className="xExample"
      onClick={() => nav.record('verified')}
      aria-label={label + ' 예시 ' + resource.id}
    >
      <History size={16} />
      <span>
        <strong>{label} 예시</strong>
        <small>
          {resource.name} · {resource.id}
        </small>
      </span>
      <ArrowUpRight size={15} />
    </button>
  )
}
function FamilyIndex({ family, select }) {
  return (
    <aside className="xFamilyList">
      <h3>
        대상 유형 <small>절차 수</small>
      </h3>
      {families.map((f) => {
        const Mark = topicIcons[f.id]
        return (
          <button key={f.id} className="xType" aria-pressed={f === family} onClick={() => select(f.id)}>
            <Mark size={17} />
            {f.name}
            <small>{f.rows.length}</small>
          </button>
        )
      })}
      <Example topic={family.id} />
    </aside>
  )
}

function Roles({ family, selected, choose, open }) {
  const familyId = family.id
  const Mark = topicIcons[familyId]
  const edges = family.groups.flatMap((g) => {
    const cls = 'kp-' + g.id + (g.id === selected.proc.category ? ' on' : '')
    return [
      ['root', g.id, cls],
      [g.id, 'p-' + g.id, cls],
    ]
  })
  return (
    <div className="xRoles">
      <div className="xRoleLabels">
        <span>업무 대상</span>
        <span>업무 목적</span>
        <span>{family.name}의 역할</span>
        <span>절차 예시</span>
      </div>
      <div className="xBranches">
        <Wires edges={edges} />
        <div className="xSubjectGlyph">
          <div data-port="root">
            <Mark size={25} />
          </div>
          <strong>{family.name}</strong>
          <small>절차 {family.rows.length}개</small>
        </div>
        <div className="xRolesBody">
          {family.groups.map((g) => {
            const active = selected.proc.category === g.id
            const { proc, role } = active ? selected : g.rows[0]
            const Purpose = purposeIcons[g.id]
            return (
              <div key={g.id} className={'xRole kp-' + g.id}>
                <button
                  className="xPurpose"
                  aria-pressed={active}
                  data-port={g.id}
                  onClick={() => choose(proc)}
                >
                  <Purpose size={16} />
                  {g.name}
                  <small>{g.rows.length}</small>
                </button>
                <span className="xMeaning">{role}</span>
                <button
                  className="xSample"
                  aria-pressed={active}
                  onClick={() => open(proc)}
                  data-port={'p-' + g.id}
                >
                  <span className="xSamplePic">
                    <LeafIcon proc={proc} />
                  </span>
                  <span>
                    <strong>{proc.name}</strong>
                    <small>
                      <span>
                        {proc.system} · {AREAS[proc.area].name}
                      </span>
                      <em>{role}</em>
                    </small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function Subjects({ menu, full, setFull, pins, togglePin, topic, pid, go }) {
  const nav = useK()
  const family = familyFor(topic)
  const selected = roleFor(family, pid)
  const { proc } = selected
  const active = family.groups.find((g) => g.id === proc.category)
  const list = useRef(null)
  const layout = usePeek(933)
  const [finding, find] = useState(false)
  const select = (id) => {
    if (id !== family.id) go(topicRoute(id), true)
  }
  const choose = (p) => go(topicRoute(family.id, p.id), true)
  const open = (p) => {
    choose(p)
    if (layout.compact) layout.show(true)
  }
  useExploreKeys(
    () => find(true),
    () => {
      if (full) setFull(false)
    },
  )
  useEffect(() => {
    const current = list.current?.querySelector('[aria-pressed=true]')
    if (current) current.scrollIntoView({ block: 'nearest' })
  }, [selected, layout.compact])
  return (
    <div className={'view xContext xFamilies' + (layout.compact ? ' xFold' : '')} ref={layout.ref}>
      <MapHeader {...{ menu, full, setFull }}>
        <button className="btn outline xTopicLink" onClick={() => nav.byTopic(family.id, proc.id)}>
          <Waypoints size={16} />
          관계 그래프
        </button>
      </MapHeader>
      <div className="xBody">
        <FamilyIndex {...{ family, select }} />
        <section className="xFamilyWork">
          <div className="xFamilyHead">
            <div>
              <h2>{family.name}</h2>
              <Pick label="업무 대상 선택" items={families} chosen={family.id} onChange={select} />
              <p>{family.note}</p>
            </div>
            <SearchAction open={() => find(true)} />
          </div>
          <Roles {...{ family, selected, choose, open }} />
          <div className={'xRoleHead kp-' + active.id}>
            <h3>
              {active.name} 절차 <small>{active.rows.length}개</small>
            </h3>
            <span>{family.name}의 역할</span>
          </div>
          <div className="xRoleList" ref={list} key={family.id + active.id}>
            {active.rows.map((r) => (
              <button
                key={r.proc.id}
                className={'xRoleRow kp-' + active.id}
                onClick={() => open(r.proc)}
                aria-pressed={proc === r.proc}
              >
                <span>
                  <strong>{r.proc.name}</strong>
                  <small>
                    {r.proc.system} · {AREAS[r.proc.area].name}
                  </small>
                </span>
                <span>{r.role}</span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
          <div className="xCompactExample">
            <Example topic={topic} />
          </div>
        </section>
        <Peek {...{ layout, proc, pins, togglePin }} origin="family" />
      </div>
      {finding && (
        <Finder
          title={family.name + ' 관련 절차 ' + family.rows.length + '개'}
          placeholder="역할, 절차명, 작업명 검색"
          rows={family.rows}
          selected={(r) => r.proc === proc}
          close={() => find(false)}
          render={({ proc: p, role, match }) =>
            p.system +
            ' / ' +
            AREAS[p.area].name +
            ' · ' +
            role +
            (match ? ' · 작업 열기 ' + match.no + ' ' + match.name : '')
          }
          select={(r) => {
            find(false)
            if (r.match) nav.toGuide(r.proc.id, r.match.id)
            else choose(r.proc)
          }}
        />
      )}
    </div>
  )
}
