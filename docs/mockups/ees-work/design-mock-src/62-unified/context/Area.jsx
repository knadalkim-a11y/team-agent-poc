import {MapHeader,Breadcrumb} from '../Workspace.jsx'
import { useState } from 'react'
import {
  ChevronRight,
  Gauge,
  TableProperties,
  Fan,
  ListChecks,
  AirVent,
  SlidersHorizontal,
  Waves,
  Split,
  Layers,
  Network,
} from 'lucide-react'
import { pictures } from '../model/common'
import { useK, Purpose, purposeIcons } from '../model/Kits'
import { purposes, sections, inItem, branchFor, areaRoute } from './context.js'
import {
  ContextBar,
  Wires,
  Finder,
  Peek,
  SearchAction,
  useExploreKeys,
  usePeek,
  NameOf,
  LeafIcon,
} from './Elements'

const emsParts = [ListChecks, Fan, SlidersHorizontal, AirVent, Waves, Gauge]
function PartIcon({ area, item }) {
  const Mark = !item.number ? Layers : area.id === 'ems1' ? emsParts[item.number] : pictures[area.id]
  return <Mark size={17} />
}

function Branches({ section, selection, choose, open, all }) {
  const { area, items, rows } = section
  const { item, group, proc } = selection
  const Root = pictures[area.id]
  const edges = [
    ...items.map((t) => ['area', t.id, t === item ? 'chosen' : '']),
    ...item.groups.map((g) => [item.id, g.id, 'kp-' + g.id + (group.id === g.id ? ' on' : '')]),
    ...item.groups.flatMap((g) =>
      g.rows.map((p) => [g.id, p.id, 'kp-' + g.id + (p === proc ? ' on' : '')]),
    ),
  ]
  return (
    <div className="xAtlasViewport">
      <div className="xAtlasMap">
        <div className="xAtlasLabels">
          <span>업무 영역</span>
          <span>{area.id === 'ems1' ? '점검 범위' : '업무 범위'}</span>
          <span>업무 목적</span>
          <span>
            업무 절차 <b>{item.rows.length}개</b>
          </span>
        </div>
        <div className="xAtlasBody">
          <Wires edges={edges} />
          <div className="xTrunk">
            <button
              onClick={all}
              title={area.name + ' 전체 절차를 한눈에 보기'}
              aria-label={area.name + ' 전체 ' + rows.length + '개 절차 보기'}
            >
              <span data-port="area">
                <Root size={25} />
              </span>
              <strong>{area.name}</strong>
              <small>절차 {rows.length}개</small>
            </button>
          </div>
          <div className="xItems" aria-label="범위 선택">
            {items.map((t) => (
              <button
                className="xItem"
                key={t.id}
                data-port={t.id}
                aria-pressed={t === item}
                onClick={() => choose(inItem(t, proc))}
              >
                <span>
                  <PartIcon area={area} item={t} />
                </span>
                <strong>{t.name}</strong>
                <small>{t.rows.length}</small>
              </button>
            ))}
          </div>
          <div className="xArms" key={item.id}>
            {item.groups.map((g) => {
              const Mark = purposeIcons[g.id]
              return (
                <div className={'xArm kp-' + g.id} key={g.id} style={{ flexGrow: g.rows.length }}>
                  <button
                    data-port={g.id}
                    className="xGoal"
                    aria-pressed={g.id === group.id}
                    onClick={() => choose(g.rows.includes(proc) ? proc : g.rows[0])}
                  >
                    <span>
                      <Mark size={17} />
                    </span>
                    {g.name}
                  </button>
                  <div className="xLeaves">
                    {g.rows.map((p) => (
                      <button
                        data-port={p.id}
                        key={p.id}
                        className="xLeaf"
                        aria-pressed={proc === p}
                        onClick={() => open(p)}
                      >
                        <span className="xLeafPic">
                          <LeafIcon proc={p} />
                        </span>
                        <span>
                          <NameOf proc={p} />
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function Matrix({ section, selection, open }) {
  return (
    <div className="xMatrixBox">
      <table className="xMatrix">
        <caption>
          {section.area.name} 전체 절차 <span>{section.rows.length}개</span>
        </caption>
        <thead>
          <tr>
            <th scope="col">{section.area.id === 'ems1' ? '점검 범위' : '업무 범위'}</th>
            {purposes.map((g) => (
              <th scope="col" key={g.id}>
                <Purpose id={g.id} compact />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.items.map((t) => (
            <tr key={t.id}>
              <th scope="row">
                <div>
                  <PartIcon area={section.area} item={t} />
                  <strong>{t.name}</strong>
                  <small>{t.rows.length}</small>
                </div>
              </th>
              {purposes.map((g) => {
                const group = t.groups.find((v) => v.id === g.id)
                return (
                  <td key={g.id} className={'kp-' + g.id + (group ? '' : ' xMissing')}>
                    <span className="xCellTag">
                      <Purpose id={g.id} compact />
                    </span>
                    {group ? (
                      group.rows.map((p) => (
                        <button key={p.id} aria-pressed={p === selection.proc} onClick={() => open(p)}>
                          {p.name}
                          <ChevronRight size={14} />
                        </button>
                      ))
                    ) : (
                      <span aria-label="등록된 절차 없음">—</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Area({ id, pid, mode, go, menu, full, setFull, pins, togglePin }) {
  const nav = useK()
  const section = sections[id]
  const { area, rows, forProc } = section
  const selection = branchFor(section, pid)
  const { item, proc, group } = selection
  const grid = mode === 'grid'
  const [finding, find] = useState(false)
  const back = () => nav.atlas(area.system)
  const layout = usePeek(985)
  const choose = (p, next = mode) => go(areaRoute(id, p.id, next), true)
  const open = (p) => {
    choose(p)
    if (layout.compact) layout.show(true)
  }
  useExploreKeys(
    () => find(true),
    () => (full ? setFull(false) : grid ? choose(proc, 'map') : back()),
  )
  return (
    <div ref={layout.ref} className={'view xContext xArea' + (layout.compact ? ' xFold' : '')}>
      <MapHeader {...{menu,full,setFull}}/>
      <div className="xBody">
        <section className="xAreaMain">
          <div className="xMapToolbar"><Breadcrumb area={area}/>
            <div className="xModes" aria-label="업무 영역 보기">
              <button aria-pressed={!grid} onClick={() => choose(proc, 'map')}>
                <Network size={16} />
                관계도
              </button>
              <button aria-pressed={grid} onClick={() => choose(proc, 'grid')}>
                <TableProperties size={16} />
                전체 {rows.length}개
              </button>
            </div>
            <SearchAction open={() => find(true)} />
          </div>
          {grid ? (
            <Matrix {...{ section, selection, open }} />
          ) : (
            <Branches {...{ section, selection, choose, open }} all={() => choose(proc, 'grid')} />
          )}
          <div className="xMapFoot">
            {grid ? (
              <>
                <span>—　등록된 절차 없음</span>
                <button onClick={() => choose(proc, 'map')}>
                  <Split size={14} />
                  {item.name} 관계도
                </button>
              </>
            ) : (
              <>
                <span>
                  <i />
                  선택한 분류
                </span>
                <strong>{area.name}</strong>
                <ChevronRight size={13} />
                <strong>{item.name}</strong>
                <ChevronRight size={13} />
                <strong className={'kp-' + group.id}>{group.name}</strong>
                <span className="xHelpText">범위를 선택하면 해당 절차가 펼쳐집니다.</span>
              </>
            )}
          </div>
        </section>
        <Peek {...{ layout, proc, pins, togglePin }} origin="area" />
      </div>
      {finding && (
        <Finder
          title={area.name + ' 절차 찾기'}
          placeholder="범위, 업무 목적, 절차명 검색"
          rows={rows.map((proc) => ({ proc }))}
          close={() => find(false)}
          selected={(r) => r.proc === proc}
          render={(r) => area.name + ' / ' + forProc[r.proc.id].name}
          select={(r) => {
            find(false)
            choose(r.proc, 'map')
          }}
        />
      )}
    </div>
  )
}
