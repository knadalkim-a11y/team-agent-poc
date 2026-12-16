import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenText,
  ChevronDown,
  ChevronRight,
  FileText,
  ListTree,
  Maximize,
  Minimize,
  PanelLeft,
  Search,
  SearchX,
  Waypoints,
  Workflow,
  Braces,
  UserRound,
  ListChecks,
  Network,
  CopyCheck,
} from 'lucide-react'
import { guideFor, focusOf } from '../guide/guide.js'
import { AREAS } from '../model/model'
import { knowledge as k } from '../knowledge.js'
import { useK, Purpose } from '../model/Kits'
import { Icon, Modal, StarButton, SearchBox, useBox } from '../model/common'
import { findProcedures } from './context'

export function ContextBar({ menu, full, setFull, title, area = null, back = null, children = null }) {
  const nav = useK()
  return (
    <header className="bar xBar">
      <Icon label="사이드바 열기 및 접기" onClick={menu} className="menuSwitch">
        <PanelLeft size={19} />
      </Icon>
      <span className="sep" />
      {back && (
        <Icon label="시스템으로" onClick={back}>
          <ArrowLeft size={17} />
        </Icon>
      )}
      {area ? (
        <div className="xPath">
          <button onClick={() => nav.atlas('all')}>전체 업무</button>
          <ChevronRight size={13} />
          <button onClick={() => nav.atlas(area.system)}>{area.system}</button>
          <ChevronRight size={13} />
          <h1>{area.name}</h1>
        </div>
      ) : (
        <h1>{title}</h1>
      )}
      <div className="push" />
      {children}
      <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
        <span>{full ? <Minimize size={17} /> : <Maximize size={17} />}</span>
      </Icon>
    </header>
  )
}

// Real node boundaries, not fractions of a screenshot. The same curved links
// follow wrapped captions, compact labels, font changes and rail resizes.
export function Wires({ edges }) {
  const lines = useRef(null)
  useLayoutEffect(() => {
    const svg = lines.current,
      host = svg.parentElement
    const sockets = new Map(Array.from(host.querySelectorAll('[data-port]'), (n) => [n.dataset.port, n]))
    const redraw = () => {
      const root = svg.getBoundingClientRect()
      const port = (key, right) => {
        const el = sockets.get(key)
        if (!el || !el.offsetWidth) return null
        const box = el.getBoundingClientRect()
        return { x: (right ? box.right : box.left) - root.left, y: box.top + box.height / 2 - root.top }
      }
      for (const path of svg.querySelectorAll('path')) {
        const a = port(path.dataset.from, true),
          b = port(path.dataset.to, false)
        if (!a || !b) {
          path.removeAttribute('d')
          continue
        }
        const gap = (b.x - a.x) * 0.49
        path.setAttribute('d', `M ${a.x} ${a.y} C ${a.x + gap} ${a.y}, ${b.x - gap} ${b.y}, ${b.x} ${b.y}`)
      }
    }
    const ro = new ResizeObserver(redraw)
    ro.observe(host)
    for (const el of sockets.values()) ro.observe(el)
    redraw()
    return () => ro.disconnect()
  })
  return (
    <svg className="xWires" ref={lines} aria-hidden="true">
      {edges.map(([a, b, cls]) => (
        <path key={a + '/' + b} data-from={a} data-to={b} className={cls || ''} />
      ))}
    </svg>
  )
}

export function useExploreKeys(find, back) {
  useEffect(() => {
    const keydown = (e) => {
      if (
        e.target.closest('input,textarea,select,dialog') ||
        document.querySelector('dialog[open], .navShade')
      )
        return
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        find()
      } else if (e.key === 'Escape') back?.()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
}
export function SearchAction({ open, label = '절차 찾기' }) {
  return (
    <button className="xFind btn outline" onClick={open} aria-label={label}>
      <Search size={16} />
      <span>{label}</span>
      <kbd>/</kbd>
    </button>
  )
}
export function Empty({ clear, label = '검색 결과가 없습니다.' }) {
  return (
    <div className="xEmpty" role="status">
      <SearchX size={23} />
      <span>{label}</span>
      <button className="btn outline" onClick={clear}>
        초기화
      </button>
    </div>
  )
}

export function Finder({
  title,
  placeholder,
  rows,
  close,
  select,
  selected,
  render,
  match = findProcedures,
}) {
  const [q, search] = useState('')
  const found = match(rows, q)
  const list = useRef(null),
    field = useRef(null)
  useEffect(() => {
    if (!q) list.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
    else list.current?.scrollTo(0, 0)
  }, [q])
  const jump = (e) => {
    if (e.key === 'Enter' && e.target === field.current && found[0] && !e.nativeEvent.isComposing)
      select(found[0])
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const choices = Array.from(list.current.querySelectorAll('button'))
    const idx = choices.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)
    if (idx < 0) field.current.focus()
    else choices[Math.min(idx, choices.length - 1)]?.focus()
  }
  return (
    <Modal title={title} close={close} className="xDialog xSearchDialog">
      <div className="xFinder" onKeyDown={jump}>
        <SearchBox data-first value={q} set={search} placeholder={placeholder} inputRef={field} />
        <div className="xHint">
          <span aria-live="polite">{found.length}개</span>
          <span>↑ ↓ 이동　 Enter 선택</span>
        </div>
        <div className="xHits" ref={list}>
          {found.map((row) => (
            <button key={row.key || row.proc.id} aria-current={selected(row)} onClick={() => select(row)}>
              <Purpose id={row.proc.category} compact />
              <span>
                <strong>{row.proc.name}</strong>
                <small>{render(row)}</small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!found.length && (
            <Empty
              clear={() => {
                search('')
                field.current?.focus()
              }}
            />
          )}
        </div>
      </div>
    </Modal>
  )
}

function Stage({ stage, active, toggle }) {
  const nav = useK()
  return (
    <div className={'xLevel ' + (active ? 'xExpanded' : '')}>
      <button className="xLevelTitle" aria-expanded={active} onClick={toggle}>
        <span>{stage.number}</span>
        <strong>{stage.name}</strong>
        <small>작업 {stage.places.length}</small>
        <ChevronDown size={15} />
      </button>
      {active && (
        <div className="xJobs">
          {stage.places.map((p) => {
            const task = nav.stats(p.tid)
            const title = p.job.no + ' ' + p.job.name
            return (
              <div className="xJob" key={p.key}>
                <button
                  className="xGoJob"
                  onClick={() => nav.toGuide(p.proc.id, p.job.id)}
                  title={title + ' · 수행 방법 보기'}
                  aria-label={title + ' 열기'}
                >
                  <small>{p.job.no}</small>
                  {p.job.name}
                </button>
                {task ? (
                  <button
                    className={'xReuse ' + (task.pids.length > 1 ? 'many' : '')}
                    onClick={() => nav.toTask(p.tid, p.proc.id, p.job.id)}
                    aria-label={task.name + ' 사용처 ' + task.uses.length + '곳'}
                    title={
                      task.name + ' · ' + task.pids.length + '개 절차의 ' + task.uses.length + '곳에서 사용'
                    }
                  >
                    <Braces size={14} />
                    {task.uses.length}곳
                  </button>
                ) : (
                  <span className="xByHand">
                    <UserRound size={13} />
                    직접
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ProcedurePreview({ proc, origin, pins, togglePin }) {
  const nav = useK()
  const guide = guideFor(proc.id)
  const [current, expand] = useState(focusOf(guide).job.stageNo)
  const area = AREAS[proc.area]
  const role = guide.roles[0]
  return (
    <div className="xPreview">
      <div className="xPreviewHead">
        <div className="xTagLine">
          <Purpose id={proc.category} />
          <span>{proc.system}</span>
          <i />v{proc.version}
          <StarButton node={proc} {...{ pins, togglePin }} />
        </div>
        <h2>{proc.name}</h2>
        <p>{proc.description}</p>
        <div className="xActions">
          <button className="btn primary" onClick={() => nav.toGuide(proc.id)}>
            <FileText size={16} />
            절차 열기
          </button>
          <button className="btn outline" onClick={() => nav.toGuide(proc.id, '', true)}>
            <BookOpenText size={16} />
            GSOP 읽기
          </button>
        </div>
      </div>
      <div className="xPeekBody">
        <div className="xPeekLabel">
          <h3>절차 구성</h3>
          <span>
            {guide.stages.length}단계 · 작업 {guide.places.length}개
          </span>
        </div>
        <div className="xLevels">
          {guide.stages.map((s) => (
            <Stage
              key={s.id}
              stage={s}
              active={s.number === current}
              toggle={() => expand(s.number === current ? 0 : s.number)}
            />
          ))}
        </div>
        <small className="xKey">
          <Braces size={14} />
          숫자를 누르면 이 API의 모든 사용처가 열립니다.
        </small>
      </div>
      <div className="xPeekFoot">
        {origin === 'area' ? (
          <button onClick={() => nav.toTopic(role.id, proc.id)}>
            <ListChecks size={16} />
            대상별 보기<span>{role.name}</span>
            <ChevronRight size={14} />
          </button>
        ) : (
          <button onClick={() => nav.atlas(proc.area, proc.id)}>
            <Network size={16} />
            전체 업무
            <span>
              {proc.system} / {area.name}
            </span>
            <ChevronRight size={14} />
          </button>
        )}
        <button onClick={() => nav.home(proc.id)}>
          <Waypoints size={16} />
          업무 연결<span>연결된 절차</span>
          <ArrowUpRight size={14} />
        </button>
      </div>
    </div>
  )
}

export function usePeek(limit) {
  const [ref, { w }] = useBox()
  const [visible, show] = useState(false)
  const compact = w > 0 && w < limit
  useEffect(() => {
    if (!compact) show(false)
  }, [compact])
  return { ref, w, compact, visible, show }
}

export function Peek({ layout, proc, origin, pins, togglePin }) {
  const content = <ProcedurePreview key={proc.id} {...{ proc, origin, pins, togglePin }} />
  if (!layout.compact)
    return (
      <aside key={proc.id} className="xDock" aria-label="절차 미리보기">
        {content}
      </aside>
    )
  return (
    <>
      <button className="xPreviewTab" onClick={() => layout.show(true)}>
        <span className="xTabFlow">
          <Workflow size={19} />
        </span>
        <span>
          <small>
            {proc.stages.length}단계 · 작업 {k.byProc[proc.id].length}개
          </small>
          <strong>{proc.name}</strong>
        </span>
        <span>
          미리보기
          <ChevronRight size={14} />
        </span>
      </button>
      {layout.visible && (
        <Modal className="xDialog xPeekDialog" title="절차 미리보기" close={() => layout.show(false)}>
          {content}
        </Modal>
      )}
    </>
  )
}
export function NameOf({ proc }) {
  return (
    <>
      <strong>{proc.name}</strong>
      <small>
        {proc.stages.length}단계 · 작업 {k.byProc[proc.id].length}개
      </small>
    </>
  )
}
export function LeafIcon({ proc }) {
  const Mark = proc.category === 'setup' ? ListTree : proc.category === 'ops' ? CopyCheck : Workflow
  return <Mark size={17} />
}
