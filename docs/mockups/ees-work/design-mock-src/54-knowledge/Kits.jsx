import { createContext, useContext } from 'react'
import {
  Activity,
  SlidersHorizontal,
  LifeBuoy,
  Boxes,
  Factory,
  ScanLine,
  PanelLeft,
  ChevronLeft,
  ChevronDown,
  CircuitBoard,
  ChartSpline,
  FlaskConical,
  Braces,
  Workflow,
  BellRing,
  Database,
  Waypoints,
  PackageOpen,
  SquareStack,
} from 'lucide-react'
import { knowledge as k, taskOf, selectPlace } from './knowledge'
import { categories, objects } from './plant'
import { Icon } from './common'
export const KY = createContext(null)
export const useK = () => useContext(KY)
export const purposeIcons = { setup: SlidersHorizontal, ops: Activity, incident: LifeBuoy }
export const objectIcons = { machine: CircuitBoard, process: Factory, quality: FlaskConical }
export const lensIcons = {
  purpose: Boxes,
  system: Database,
  object: PackageOpen,
  task: SquareStack,
  flow: Waypoints,
}
export const taskIcons = { alarm: BellRing, equipment: ScanLine, sensor: ChartSpline, watchAlarm: ScanLine }
export function Purpose({ id, compact = false }) {
  const Mark = purposeIcons[id]
  return (
    <span className={'kPurpose kp-' + id + (compact ? ' flat' : '')}>
      {Mark && <Mark size={14} />} {categories[id]?.name}
    </span>
  )
}
export function TaskMark({ task, size = 18 }) {
  const Picture = taskIcons[task?.id] || Workflow
  return (
    <span className="kTaskMark">
      <Picture size={size} />
    </span>
  )
}
export function Pick({ label, chosen, onChange, items, empty = '', className = '' }) {
  return (
    <label className={'kPick ' + className}>
      <select aria-label={label} value={chosen} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {items.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden size={15} />
    </label>
  )
}
export function Endpoint({ task, plain = false }) {
  const nav = useK()
  const op = task.operation
  const content = (
    <>
      <b>{op.method}</b>
      <code>{op.path}</code>
      <small>v{op.version}</small>
    </>
  )
  if (plain) return <div className="kEndpoint">{content}</div>
  return (
    <button title="API 상세와 사용처" className="kEndpoint" onClick={() => nav.api(task.api)}>
      {content}
    </button>
  )
}
export function TitleBar({ menu, title, back = null, count = '', children }) {
  return (
    <header className="bar kTitle">
      <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
        <PanelLeft size={19} />
      </Icon>
      <span className="sep" />
      {back && (
        <Icon label="돌아가기" className="backButton" onClick={back}>
          <ChevronLeft size={19} />
        </Icon>
      )}
      <h1>{title}</h1>
      {count && <span className="counts">{count}</span>}
      <div className="push" />
      {children}
    </header>
  )
}
export function RelateAPI({ api }) {
  const nav = useK()
  const tasks = k.byApi[api] || []
  if (!tasks.length) return null
  return (
    <section className="kApiUse">
      <h3>
        작업 정의 <small>{tasks.length}</small>
        <span>전체 절차 기준</span>
      </h3>
      {tasks.map((t) => (
        <button key={t.id} onClick={() => nav.compare(t.id)}>
          <TaskMark task={t} size={16} />
          <span>
            <strong>{t.name}</strong>
            <small>
              {t.base ? '기본 작업' : '별도 완료 기준'} · 절차 {t.pids.length}개 · {t.uses.length}곳
            </small>
          </span>
        </button>
      ))}
    </section>
  )
}
export function RelationCrumb({ proc, job, editable = false, onClick = null }) {
  const task = k.tasks[taskOf(job)],
    nav = useK()
  return (
    <div className="kCrumb">
      {editable ? (
        <button title="업무 분류와 기본 정보 수정" onClick={onClick}>
          <Purpose id={proc.category} />
          <span>
            {proc.system} · {objects[proc.object]?.name}
          </span>
          <ChevronDown size={14} />
        </button>
      ) : (
        <button
          onClick={() =>
            nav.graph(
              'purpose',
              task?.id || taskOf(k.byProc[proc.id].find((x) => x.tid)?.job) || 'alarm',
              'p-' + proc.id,
            )
          }
          title="업무 목적과 절차 보기"
        >
          <Purpose id={proc.category} />
          <span>
            {proc.system} · {objects[proc.object]?.name}
          </span>
        </button>
      )}
      {task && (
        <>
          <i />
          <button className="kOrigin" onClick={() => nav.compare(task.id)} title="공통 작업과 배치 비교">
            <SquareStack size={15} />
            <span>{task.name}</span>
            <small>{task.uses.length}곳</small>
          </button>
        </>
      )}
    </div>
  )
}
export function TaskRelated({ task, onOpen }) {
  const nav = useK()
  const siblings = k.byApi[task.api].filter((t) => t.id !== task.id)
  if (!siblings.length) return null
  return (
    <div className="kSibling">
      <h4>
        <Braces size={16} />
        같은 API의 다른 작업
      </h4>
      {siblings.map((t) => (
        <button key={t.id} onClick={() => (onOpen ? onOpen(t) : nav.compare(t.id))}>
          <span>
            <strong>{t.name}</strong>
            <span className="kType">{t.base ? '기본 작업' : '별도 판정'}</span>
          </span>
          <small>{t.rule}</small>
        </button>
      ))}
    </div>
  )
}
export const asFocus = (x) => x.proc.id + '.' + x.job.id
export const placeFor = (t, key) => selectPlace(t, key?.replace('.', '~'))
