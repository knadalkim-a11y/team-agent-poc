import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Boxes,
  Maximize2,
  Minimize2,
  PanelLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  SlidersHorizontal,
  List,
  Network,
  SquareStack,
  History,
  Split,
  BookOpen,
  Waypoints,
  Columns2,
  FileOutput,
  Check,
  PanelRightClose,
  PanelRightOpen,
  GitBranch,
} from 'lucide-react'
import {
  knowledge as k,
  groupLens,
  lenses,
  byPurpose,
  workflowsFor,
  scopeUses,
  inScope,
  taskForProc,
  selectionFor,
  labelFor,
  stepLabel,
} from './knowledge'
import { objects } from './plant'
import { bindings, flatten } from './model'
import { shiftRun } from './execution'
import { directory } from './directory'
import { SearchBox, StarButton, Icon, Shape, Modal } from './common'
import { useK, lensIcons, Purpose, TaskMark, Endpoint, TaskRelated, placeFor, asFocus } from './Kits'
import { WireCanvas } from './Wire'
import Orbit from './Orbit'

const groupLink = (id) => 'g-' + id
const procLink = (id) => 'p-' + id
const has = (s, q) => String(s).toLowerCase().includes(q)
const allLenses = Object.entries(lenses)
const axes = allLenses.slice(0, 3).map(([, l]) => l)
const taskList = k.list.slice().sort((a, b) => b.pids.length - a.pids.length)
function Finder({ choose, task, scope, resetScope }) {
  const [q, set] = useState(''),
    [expanded, show] = useState(false),
    [category, switchType] = useState('all'),
    [limit, more] = useState(12)
  const root = useRef(null),
    input = useRef(null)
  const query = q.trim().toLowerCase()
  const procedures = k.procedures.filter((p) => inScope(p, scope) && has([p.name, labelFor(p)], query))
  const tasks = (
    query
      ? k.list
      : [...new Set([task, k.tasks.alarm, k.tasks.equipment, k.tasks.pm, k.tasks.watchAlarm, ...taskList])]
  ).filter((t) => (!query || has(t.search, query)) && t.uses.some((x) => inScope(x.proc, scope)))
  const items =
    category === 'proc'
      ? procedures
      : category === 'task'
        ? tasks
        : [...tasks.slice(0, 5), ...procedures, ...tasks.slice(5)]
  const close = () => {
    show(false)
    set('')
    more(12)
    switchType('all')
    input.current?.blur()
  }
  const pick = (x) => {
    close()
    choose(x.uses ? 'task' : 'proc', x)
  }
  useEffect(() => {
    const key = (e) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === '/' && !e.target.matches('textarea,input,select')) {
        e.preventDefault()
        input.current?.focus()
      }
      if (e.key === 'Escape' && expanded) {
        close()
        e.stopImmediatePropagation()
      }
    }
    const outside = (e) => {
      if (expanded && !root.current?.contains(e.target)) close()
    }
    document.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('pointerdown', outside)
    }
  }, [expanded])
  return (
    <div
      className="kFinder"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) close()
      }}
    >
      <SearchBox
        placeholder="절차, 작업, API 검색"
        shortcut="/"
        inputRef={input}
        value={q}
        onFocus={() => show(true)}
        set={(v) => {
          set(v)
          show(true)
          more(12)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' && items.length) pick(items[0])
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            root.current.querySelector('.kFindItem')?.focus()
          }
        }}
      />
      {expanded && (
        <div className="kFound">
          <div className="kFindTabs">
            {[
              ['all', '전체'],
              ['task', '작업 ' + tasks.length],
              ['proc', '절차 ' + procedures.length],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={category === key}
                onClick={() => {
                  switchType(key)
                  more(12)
                }}
              >
                {label}
              </button>
            ))}
            <Icon label="검색 닫기" onClick={close}>
              <X size={16} />
            </Icon>
          </div>
          <div className="kSearchResults">
            {items.slice(0, limit).map((x) => (
              <button
                className="kFindItem"
                key={(x.uses ? 't' : 'p') + x.id}
                onClick={() => pick(x)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault()
                    const el =
                      e.key === 'ArrowDown'
                        ? e.currentTarget.nextElementSibling
                        : e.currentTarget.previousElementSibling
                    if (el) el.focus()
                    else input.current.focus()
                  }
                }}
              >
                {x.uses ? <TaskMark task={x} size={16} /> : <Shape node={directory.index[x.id]} />}
                <span>
                  <b>{x.name}</b>
                  <small>{x.uses ? x.operation.path + ' · ' + x.uses.length + '곳' : labelFor(x)}</small>
                </span>
                <small>{x.uses ? '작업' : '절차'}</small>
              </button>
            ))}
            {items.length > limit && (
              <button className="kMore" onClick={() => more((n) => n + 32)}>
                더 보기 · {items.length}개 중 {limit}개
              </button>
            )}
            {!items.length && (
              <p className="emptyline">
                일치하는 항목이 없습니다.
                {Object.keys(scope).length > 0 && (
                  <button className="text" onClick={resetScope}>
                    필터 해제
                  </button>
                )}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
const scopeName = (scope) =>
  axes
    .map((l) => l.groups.find((x) => x.id === scope[l.key])?.name)
    .filter(Boolean)
    .join(' · ')
function NoUse({ task, scope, choose, clear, showList }) {
  const alternatives = k.byApi[task.api].filter((t) => t !== task && scopeUses(t, scope).length)
  return (
    <div className="kBlank kNoUse">
      <div>
        <h3>
          {scopeName(scope)}에서 ‘{task.name}’ 작업을 쓰는 절차가 없습니다.
        </h3>
        {alternatives.length > 0 && <p>같은 API를 호출하는 별도 작업이 있습니다.</p>}
        {alternatives.map((t) => (
          <button key={t.id} className="kAlternate" onClick={() => choose('task', t)}>
            <SquareStack size={18} />
            <span>
              <b>{t.name}</b>
              <small>{t.rule}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        <div>
          <button className="btn outline" onClick={clear}>
            필터 초기화
          </button>
          {showList && (
            <button className="text" onClick={showList}>
              분류 내 절차 보기
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
export function ScopeForm({ scope, apply, close, task }) {
  const [draft, set] = useState(scope)
  const count = k.procedures.filter((p) => inScope(p, draft)).length
  return (
    <Modal title="업무 필터" close={close} className="kFilterModal">
      {axes.map((l) => (
        <section key={l.key}>
          <h3>{l.name}</h3>
          <div className="kChips">
            {[{ id: '', name: '전체' }, ...l.groups].map((g) => (
              <button
                key={g.id}
                aria-pressed={(draft[l.key] || '') === g.id}
                onClick={() => set({ ...draft, [l.key]: g.id })}
              >
                {g.name}
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="kFilterMatch">
        {task.name} 사용 절차 {workflowsFor(scopeUses(task, draft)).length}개 · 조건에 맞는 전체 절차{' '}
        {count}개
      </p>
      <div className="dialogActions">
        <button className="text" onClick={() => set({})}>
          초기화
        </button>
        <div className="push" />
        <button
          className="btn primary"
          disabled={!count}
          onClick={() => apply(Object.fromEntries(Object.entries(draft).filter(([, v]) => v)))}
        >
          {count}개 절차 보기
        </button>
      </div>
    </Modal>
  )
}
function LensBar({ lens, change, menu, model, full, setFull }) {
  return (
    <header className="bar kLensBar">
      <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
        <PanelLeft size={19} />
      </Icon>
      <span className="sep" />
      <h1>업무 지도</h1>
      <nav className="kLens" aria-label="지도를 보는 기준">
        {allLenses.map(([id, l]) => {
          const Mark = lensIcons[id]
          return (
            <button key={id} aria-pressed={id === lens} onClick={() => change(id)}>
              <Mark size={16} />
              {l.name}
            </button>
          )
        })}
      </nav>
      <div className="push" />
      <button className="btn outline kSchema" onClick={model} aria-label="그래프 구조">
        <Boxes size={16} />
        <span>그래프 구조</span>
      </button>
      <Icon label={full ? '기본 화면' : '넓게 보기'} onClick={() => setFull(!full)}>
        {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
      </Icon>
    </header>
  )
}
function UseRows({ uses, select, current }) {
  const [max, more] = useState(6)
  const [q, set] = useState('')
  const query = q.trim().toLowerCase()
  const items = uses.filter((x) =>
    has([x.proc.name, x.job.name, x.job.stageName, x.job.no, labelFor(x.proc)], query),
  )
  const show = byPurpose(items)
    .flatMap((p) => p.uses)
    .slice(0, max)
  return (
    <div className="kUses">
      {uses.length > 6 && (
        <SearchBox
          value={q}
          set={(v) => {
            set(v)
            more(6)
          }}
          placeholder="절차, 단계, 작업 찾기"
        />
      )}
      {show.map((x) => (
        <button
          key={x.id}
          className="kUseRow"
          aria-current={x === current ? 'step' : undefined}
          onClick={() => select(x)}
        >
          <Purpose id={x.proc.category} compact />
          <span>
            <b>{x.proc.name}</b>
            <small>
              {x.proc.stages.length > 10 ? x.job.stageName + ' · ' : ''}
              {stepLabel(x)}
            </small>
          </span>
          <ChevronRight size={15} />
        </button>
      ))}
      {items.length > max && (
        <button onClick={() => more((n) => n + 12)} className="kMore">
          더 보기 · {max} / {items.length}
        </button>
      )}
      {!items.length && <p className="emptyline">해당하는 배치가 없습니다.</p>}
    </div>
  )
}
function TaskPanel({ task: t, uses, choose, goFlow, select, scope, clear, current }) {
  const nav = useK()
  const [tab, pick] = useState('uses')
  const count = workflowsFor(uses).length
  return (
    <>
      <div className="kPanelTop">
        <div className="kKind">
          <SquareStack size={16} />
          {t.base ? '공통 작업' : '별도 판정 작업'}
          <i />v{t.version}
        </div>
        <h2>{t.name}</h2>
        <p>{t.description}</p>
        <Endpoint task={t} />
        {!t.base && <p className="kRule">{t.rule}</p>}
        <div className="kPanelButtons">
          <button className="btn primary" onClick={() => nav.compare(t.id)}>
            <Columns2 size={16} />
            배치 비교
          </button>
          {current ? (
            <button className="btn outline" onClick={() => nav.model(current.proc.id, current.job.id)}>
              <Boxes size={16} />
              작업 구조
            </button>
          ) : (
            <button className="btn outline" disabled={!uses.length} onClick={() => goFlow(uses[0])}>
              <Waypoints size={16} />값 흐름
            </button>
          )}
        </div>
      </div>
      <div className="kUseInfo">
        <div className="kSteps">
          <button aria-pressed={tab === 'uses'} onClick={() => pick('uses')}>
            {uses.length > count ? '작업 배치' : '사용 절차'} <b>{uses.length}</b>
          </button>
          <button aria-pressed={tab === 'fields'} onClick={() => pick('fields')}>
            입력과 결과
          </button>
        </div>
        {Object.keys(scope).length > 0 && (
          <button className="kLimitNote" onClick={clear}>
            {scopeName(scope)} · 전체 {t.pids.length}개 보기 <X size={14} />
          </button>
        )}
        {tab === 'uses' ? (
          <>
            <UseRows uses={uses} current={current} select={(x) => select('x-' + asFocus(x))} />
            {uses.length > count && (
              <small className="kCountText">
                절차 {count}개에 총 {uses.length}곳 배치
              </small>
            )}
            <TaskRelated task={t} onOpen={(x) => choose('task', x)} />
          </>
        ) : (
          <TaskFields task={t} uses={uses} goFlow={goFlow} />
        )}
      </div>
    </>
  )
}
function TaskFields({ task, uses, goFlow }) {
  const nav = useK()
  return (
    <div className="kFields">
      <h4>입력 항목</h4>
      {Object.entries(task.operation.inputs).map(([key, f]) => (
        <button key={key} disabled={!uses.length} onClick={() => goFlow(uses[0])}>
          <span>
            {f.name}
            <code>{key}</code>
          </span>
          <small>{f.type}</small>
        </button>
      ))}
      <h4>결과 필드</h4>
      {Object.entries(task.operation.outputs).map(([key, f]) => {
        const id = task.api + '.' + key
        const n = uses.flatMap((x) => x.consumers.filter((c) => c.key === key)).length
        return (
          <button key={key} onClick={() => (directory.index[id] ? nav.impact(id) : nav.api(task.api))}>
            <span>
              {f.name}
              <code>{key}</code>
            </span>
            <small>{n ? '직접 사용 ' + n + '곳' : '이 범위에 연결 없음'}</small>
          </button>
        )
      })}
    </div>
  )
}
function GroupPanel({ group, lens, task, select }) {
  const nav = useK()
  const [q, set] = useState(''),
    [max, more] = useState(10)
  const shown = group.procs
    .filter((p) => has([p.name, labelFor(p)], q.trim().toLowerCase()))
    .sort((a, b) => Number(group.linked.includes(b.id)) - Number(group.linked.includes(a.id)))
  return (
    <>
      <div className="kPanelTop">
        <div className="kKind">{lenses[lens].name}</div>
        <h2>
          {group.name} <small>절차 {group.procs.length}개</small>
        </h2>
        <p>{group.description}</p>
        {lens === 'system' && (
          <button className="btn outline full" onClick={() => nav.atlas(group.id)}>
            <Boxes size={16} />
            업무 영역 펼치기
          </button>
        )}
        <button className="kSelectedTask" onClick={() => select('task')}>
          <TaskMark task={task} size={16} />
          <span>
            {task.name}
            <small>이 분류에서 {group.linked.length}개 절차가 사용</small>
          </span>
          <ChevronRight size={15} />
        </button>
      </div>
      <section className="kPanelList">
        <h3>
          업무 절차 <small>{shown.length}</small>
        </h3>
        <SearchBox
          placeholder="분류 내 절차 검색"
          value={q}
          set={(s) => {
            set(s)
            more(10)
          }}
        />
        {shown.slice(0, max).map((p) => (
          <button className="kMiniRow" key={p.id} onClick={() => select(procLink(p.id))}>
            <Shape node={directory.index[p.id]} size={16} />
            <span>
              <b>{p.name}</b>
              <small>{labelFor(p)}</small>
            </span>
            {group.linked.includes(p.id) ? (
              <small className="kChosen">사용</small>
            ) : (
              <ChevronRight size={15} />
            )}
          </button>
        ))}
        {!shown.length && <p className="emptyline">해당하는 절차가 없습니다.</p>}
        {shown.length > max && (
          <button className="kMore" onClick={() => more(max + 15)}>
            더 보기 · {max} / {shown.length}
          </button>
        )}
      </section>
    </>
  )
}
function ProcPanel({ proc: p, task: t, place, choose, goFlow }) {
  const nav = useK()
  const rows = k.byProc[p.id]
  const target = place || taskForProc(p.id, t.id)
  const all = [...new Set(rows.filter((x) => x.tid).map((x) => x.tid))]
  return (
    <>
      <div className="kPanelTop">
        <div className="kFacts">
          <Purpose id={p.category} />
          {p.system}
          <i />
          {objects[p.object].name}
        </div>
        <h2>
          {p.name} <small>v{p.version}</small>
        </h2>
        <p>{p.description}</p>
        <div className="kFacts">
          {p.stages.length}단계
          <i />
          작업 {rows.length}개<i />
          API {all.length}개
        </div>
        <div className="kPanelButtons">
          <button className="btn primary" onClick={() => nav.edit(p.id, target?.job.id)}>
            <BookOpen size={16} />
            절차 열기
          </button>
          {p.id === 'shift' && shiftRun.byJob.has(target?.job.id) ? (
            <button className="btn outline" onClick={() => nav.run(target?.job.id)}>
              <History size={16} />
              실행 예시
            </button>
          ) : (
            <button className="btn outline" onClick={() => nav.api(p.id)}>
              <Network size={16} />
              API 관계
            </button>
          )}
        </div>
      </div>
      <div className="kPanelList">
        {target?.tid === t.id && (
          <div className="kHighlighted">
            <small>선택한 작업의 배치</small>
            <b>{stepLabel(target)}</b>
            {target.inputs.map((i) => (
              <div className="kBind" key={i.key}>
                <span>{i.field.name}</span>
                <b>
                  {i.from
                    ? i.from.job.no + ' ' + i.output.name
                    : bindings[i.ref.kind] + ' · ' + i.ref.value}
                </b>
              </div>
            ))}
            <button className="text" onClick={() => goFlow(target)}>
              <Waypoints size={15} />이 배치의 값 흐름
            </button>
          </div>
        )}
        <h3>
          연결한 작업 정의 <small>{all.length}</small>
        </h3>
        {all.map((id) => (
          <button className="kMiniRow" key={id} onClick={() => choose('task', k.tasks[id])}>
            <TaskMark task={k.tasks[id]} size={16} />
            <span>
              <b>{k.tasks[id].name}</b>
              <small>
                {rows.filter((x) => x.tid === id).length}곳 · {k.tasks[id].pids.length}개 절차에서 사용
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </>
  )
}
function ProcedureList({ groups, task, scope, select, uses }) {
  const [max, more] = useState(30),
    [q, set] = useState('')
  const active = new Set(workflowsFor(uses))
  const rows = (
    groups.length
      ? groups.flatMap((g) => g.procs)
      : task.pids.map((id) => k.procs[id]).filter((p) => inScope(p, scope))
  )
    .filter((p) => has([p.name, labelFor(p)], q.trim().toLowerCase()))
    .sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)))
  return (
    <div className="kProcList">
      <div className="kListHead">
        <SearchBox
          placeholder="목록 내 절차 검색"
          value={q}
          set={(v) => {
            set(v)
            more(30)
          }}
        />
        <span>{rows.length}개 절차</span>
      </div>
      {rows.slice(0, max).map((p) => (
        <button key={p.id} className="kProcItem" onClick={() => select(procLink(p.id))}>
          <Purpose id={p.category} />
          <span>
            <b>{p.name}</b>
            <small>
              {p.system} · {objects[p.object].name} · v{p.version}
            </small>
          </span>
          {active.has(p.id) && <span className="kUsageTag">{task.name} 사용</span>}
          <ChevronRight size={15} />
        </button>
      ))}
      {rows.length > max && (
        <button className="kMore" onClick={() => more((m) => m + 30)}>
          더 보기 · {max} / {rows.length}
        </button>
      )}
      {!rows.length && <p className="emptyline">일치하는 절차가 없습니다.</p>}
    </div>
  )
}

function PlaceFlow({ place, task, goFlow, previous }) {
  const nav = useK()
  const { job, proc } = place
  const [hot, highlight] = useState('')
  const [choice, choose] = useState(null)
  const jobs = useMemo(() => flatten(proc), [proc])
  const [entry, find] = useState(false)
  const [q, set] = useState(''),
    [limit, more] = useState(30)
  const options = task.uses.filter((x) =>
    has([x.proc.name, x.job.name, x.job.stageName, x.job.no], q.trim().toLowerCase()),
  )
  const open = (id, input = null) => {
    const next = selectionFor(proc.id, id)
    if (next?.tid && id !== job.id) goFlow(next, true)
    else nav.edit(proc.id, id, input)
  }
  const field = choice ? task.api + '.' + choice : null
  const uses = place.consumers.filter((u) => u.key === choice)
  return (
    <section className="kFlow">
      {previous && (
        <button className="kTrail" onClick={() => goFlow(previous, true)}>
          <ChevronRight size={14} />
          이전 작업 · {stepLabel(previous)}
        </button>
      )}
      <div className="kFlowPick">
        <button className="kOpt" onClick={() => find(true)} aria-label="작업 배치 선택">
          <Purpose id={proc.category} />
          <span>{proc.name}</span>
          <small>v{proc.version}</small>
          <ChevronDown size={16} />
        </button>
        {proc.id === 'shift' && shiftRun.byJob.has(job.id) && (
          <button className="btn outline" onClick={() => nav.run(job.id)} aria-label="실행 기록 예시">
            <History size={16} />
            <span>실행 기록 예시</span>
          </button>
        )}
      </div>
      <div className="kFlowTitle">
        <div>
          <small>
            {job.stageName} · {job.no}
          </small>
          <h2>{job.name}</h2>
        </div>
        <button className="btn outline" onClick={() => open(job.id)}>
          <BookOpen size={16} />
          작업 열기
        </button>
      </div>
      <WireCanvas
        key={place.key}
        {...{
          jobs,
          op: job,
          hot: hot || (choice ? 'o' + choice : ''),
          setHot: highlight,
          open,
          wire: false,
          bind: (key) => open(job.id, key),
          onMap: nav.api,
          chooseOutput: choose,
          notify: nav.notify,
        }}
      />
      {choice ? (
        <div className="kFlowResult">
          <h3>
            {task.operation.outputs[choice].name} <code>{choice}</code>
            <Icon label="결과 선택 해제" onClick={() => choose(null)}>
              <X size={16} />
            </Icon>
          </h3>
          {uses.length ? (
            uses.map((r) => (
              <button key={r.to.id + r.input} onClick={() => open(r.to.id, r.input)}>
                <GitBranch size={15} />
                {r.to.no} {r.to.name}
                <code>{r.input}</code>
                <ChevronRight size={15} />
              </button>
            ))
          ) : (
            <p>이 절차에서 선택한 결과 필드를 입력에 연결한 작업이 없습니다.</p>
          )}
          {directory.index[field] && (
            <button className="text" onClick={() => nav.impact(field, proc.id)}>
              <Split size={15} />이 API 필드의 전체 영향 범위
            </button>
          )}
        </div>
      ) : (
        <div className="kFlowResult">
          <h3>
            연결한 결과 <small>{place.consumers.length}곳</small>
          </h3>
          {place.consumers.map((r) => (
            <button key={r.to.id + r.input} onClick={() => choose(r.key)}>
              <FileOutput size={15} />
              <span>{task.operation.outputs[r.key].name}</span>
              <code>{r.key}</code>
              <span className="push" />
              <span>
                {r.to.no} {r.to.name}
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!place.consumers.length && <p>이 배치의 결과를 직접 받는 후속 입력이 없습니다.</p>}
        </div>
      )}
      {place.deps.length > 0 && (
        <div className="kFlowResult dependencies">
          <h3>선행 조건</h3>
          {place.deps.map((x) => (
            <button key={x.id} onClick={() => open(x.job.id)}>
              <Check size={15} />
              {stepLabel(x)} 완료
              <ChevronRight size={15} />
            </button>
          ))}
        </div>
      )}
      {entry && (
        <Modal title="작업 배치 선택" close={() => find(false)} className="kPositionPick">
          <SearchBox
            placeholder="절차, 단계, 번호 검색"
            value={q}
            set={(v) => {
              set(v)
              more(30)
            }}
          />
          {options.slice(0, limit).map((x) => (
            <button
              key={x.id}
              className="kMiniRow"
              aria-pressed={x === place}
              onClick={() => {
                find(false)
                goFlow(x)
              }}
            >
              <Purpose id={x.proc.category} />
              <span>
                <b>{x.proc.name}</b>
                <small>
                  {x.job.stageName} · {stepLabel(x)}
                </small>
              </span>
              {x === place ? <Check size={15} /> : <ChevronRight size={14} />}
            </button>
          ))}
          {!options.length && <p className="emptyline">일치하는 배치가 없습니다.</p>}
          {options.length > limit && (
            <button className="kMore" onClick={() => more(limit + 30)}>
              더 보기
            </button>
          )}
        </Modal>
      )}
    </section>
  )
}
export default function Explore({ lens, task, at, change, menu, full, setFull, w, h, pins, togglePin }) {
  const nav = useK()
  const [list, showList] = useState(false),
    [only, focusOnly] = useState(false),
    [page, setPage] = useState(0)
  const [scope, setScope] = useState({}),
    [filters, filter] = useState(false)
  const [chain, setChain] = useState([])
  const [expanded, expand] = useState(false),
    [hide, hidePanel] = useState(false)
  const compact = w < 994 || h < 464
  const isFlow = lens === 'flow',
    isTask = lens === 'task'
  const places = scopeUses(task, scope)
  const groups =
    isTask || isFlow
      ? []
      : groupLens(k, lens, task, scope).map((g) =>
          only ? { ...g, procs: g.procs.filter((p) => g.linked.includes(p.id)) } : g,
        )
  const selected = at || 'task'
  const fromUrl = placeFor(task, selected.replace(/^x-/, '')),
    place = places.includes(fromUrl) ? fromUrl : places[0] || fromUrl
  const pinned = selected.startsWith('x-') || isFlow
  const group = groups.find((g) => groupLink(g.id) === at)
  const proc =
    selected.startsWith('p-') && Object.hasOwn(k.procs, selected.slice(2))
      ? k.procs[selected.slice(2)]
      : selected.startsWith('x-')
        ? place?.proc
        : null
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.scrollTo(0, 0)
  }, [at, lens, task.id])
  useEffect(() => {
    if (!isFlow) setChain([])
  }, [isFlow])
  useEffect(() => {
    if (!at) setPage(0)
    focusOnly(false)
    showList(false)
  }, [lens, task.id])
  useEffect(() => {
    const key = (e) => {
      if (
        e.key === 'Escape' &&
        !document.querySelector('dialog[open]') &&
        !document.querySelector('.railOpen')
      ) {
        if (expanded) expand(false)
        else if (filters) filter(false)
        else if (list) showList(false)
        else if (hide) hidePanel(false)
        else if (full) setFull(false)
        else if (!isFlow && at) change(lens, task.id)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function choose(kind, item) {
    const t = kind === 'task' ? item : k.tasks[taskForProc(item.id, task.id)?.tid] || task
    if (kind === 'proc' && isFlow) return goFlow(taskForProc(item.id, t.id))
    if (!scopeUses(t, scope).length) setScope({})
    showList(false)
    hidePanel(false)
    expand(false)
    change(lens, t.id, kind === 'task' ? undefined : procLink(item.id))
  }
  function changeLens(next) {
    if (next === lens) return
    if (next === 'flow') {
      if (!proc && !places.length) {
        filter(true)
        return
      }
      const target = pinned ? place : proc ? taskForProc(proc.id, task.id) : place
      goFlow(target)
      return
    }
    if (next === 'task' && proc && !task.pids.includes(proc.id))
      return change(next, taskForProc(proc.id)?.tid || task.id, procLink(proc.id))
    expand(false)
    change(next, task.id, pinned ? 'x-' + asFocus(place) : proc ? procLink(proc.id) : undefined)
  }
  function select(key) {
    if (key === 'api') return nav.api(task.api)
    if (key.startsWith('t-')) return choose('task', k.tasks[key.slice(2)])
    if (isFlow && key.startsWith('x-')) return goFlow(placeFor(task, key.slice(2)))
    if (isFlow && key.startsWith('p-')) return goFlow(taskForProc(key.slice(2), task.id))
    if (key.startsWith('p-') && !task.pids.includes(key.slice(2))) focusOnly(false)
    change(lens, task.id, key === 'task' ? undefined : key)
    hidePanel(false)
    if (compact) expand(true)
  }
  function goFlow(x, linked = false) {
    if (!x) return
    if (!linked || !isFlow) setChain([])
    else setChain((old) => (old.includes(x) ? old.slice(0, old.indexOf(x)) : [...old.slice(-39), place]))
    expand(false)
    setScope({})
    change('flow', x.tid, asFocus(x))
  }
  function apply(next) {
    setScope(next)
    filter(false)
    setPage(0)
    focusOnly(false)
    showList(false)
    change(lens, task.id)
  }
  const model = () => {
    const current = pinned ? place : proc ? taskForProc(proc.id, task.id) : group?.uses[0] || place
    nav.model(current.proc.id, current.job.id)
  }
  const nFilters = Object.keys(scope).length
  const title = group?.name || proc?.name || task.name
  const total = groups.reduce((count, g) => count + g.procs.length, 0)
  const caption = group
    ? group.procs.length + '개 절차'
    : proc
      ? labelFor(proc)
      : '작업 정의 · ' + workflowsFor(places).length + '개 절차 · ' + places.length + '곳'
  return (
    <div className={'view kExplore ' + (compact ? 'kMobile ' : '') + (expanded ? 'expanded ' : '')}>
      <LensBar {...{ lens, menu, full, setFull, change: changeLens, model }} />
      <div className="kStage">
        <div className={'kPaper ' + (isFlow ? 'isFlow' : '')}>
          <div className="kToolbar">
            <Finder key={lens} choose={choose} task={task} scope={scope} resetScope={() => apply({})} />
            {!isFlow && (
              <button
                className={'btn outline kFilter ' + (nFilters ? 'kFiltered' : '')}
                aria-label="업무 필터"
                onClick={() => filter(true)}
              >
                <SlidersHorizontal size={16} />
                <span>필터</span>
                {!!nFilters && <b>{nFilters}</b>}
              </button>
            )}
            {!isFlow && !!nFilters && (
              <button className="kReset" title={scopeName(scope)} onClick={() => apply({})}>
                <span>{scopeName(scope)}</span>초기화
                <X size={13} />
              </button>
            )}
            <div className="push" />
            {!isFlow && (
              <div className="segment kModes" aria-label="업무 지도 표시">
                <button
                  className={!list ? 'active' : ''}
                  aria-pressed={!list}
                  aria-label="그래프 표시"
                  onClick={() => showList(false)}
                >
                  <Network size={16} />
                </button>
                <button
                  className={list ? 'active' : ''}
                  aria-pressed={list}
                  aria-label="절차 목록 표시"
                  onClick={() => showList(true)}
                >
                  <List size={17} />
                </button>
              </div>
            )}
            {hide && !compact && (
              <Icon className="outline" label="상세 정보 열기" onClick={() => hidePanel(false)}>
                <PanelRightOpen size={17} />
              </Icon>
            )}
            {lens === 'system' && !nFilters && (
              <button
                className="btn outline kBrowse"
                title="전체 시스템과 15개 업무 영역"
                onClick={() => nav.atlas('all')}
              >
                <Boxes size={16} />
                <span>업무 영역</span>
              </button>
            )}
          </div>
          {isFlow ? (
            <PlaceFlow key={place.key} {...{ task, place, goFlow, previous: chain.at(-1) }} />
          ) : list ? (
            <ProcedureList {...{ groups, task, scope, select, uses: places }} />
          ) : !places.length ? (
            <NoUse
              {...{
                task,
                scope,
                choose,
                clear: () => apply({}),
                showList: isTask ? null : () => showList(true),
              }}
            />
          ) : (
            <Orbit
              {...{
                task,
                lens,
                groups,
                uses: places,
                selected: !isTask && proc ? procLink(proc.id) : selected,
                select,
                only,
                focusOnly: (next) => {
                  focusOnly(next)
                  if (next && proc && !task.pids.includes(proc.id)) change(lens, task.id)
                },
                page,
                setPage,
                reset: JSON.stringify(scope),
                onInspect: (n) =>
                  n.place
                    ? nav.edit(n.place.proc.id, n.place.job.id)
                    : n.proc && nav.edit(n.proc.id, taskForProc(n.proc.id, task.id)?.job.id),
              }}
            />
          )}
          {!list && !isFlow && !isTask && places.length > 0 && (
            <div className="kHint" title="대표 절차를 표시합니다. 전체 절차는 목록에서 확인할 수 있습니다.">
              <span className="kHintMain" />
              작업 사용
              <span className="kHintAux" />
              {lenses[lens].name}별 소속<button onClick={() => showList(true)}>목록 {total}개</button>
            </div>
          )}
        </div>
        {compact && expanded && (
          <button className="kBackdrop" onClick={() => expand(false)} aria-label="상세 정보 바깥 닫기" />
        )}
        {compact && !expanded && (
          <button className="kPeek" onClick={() => expand(true)}>
            <TaskMark task={task} />
            <span>
              <small>{caption}</small>
              <strong>{title}</strong>
            </span>
            <b>상세 보기</b>
            <ChevronUp size={16} />
          </button>
        )}
        {((!compact && !hide) || (compact && expanded)) && (
          <aside className="kPanel" aria-label="선택한 항목">
            <div className="kDock">
              {!isFlow && (group || proc) ? (
                <button className="kBack" onClick={() => select('task')}>
                  <SquareStack size={16} />
                  {task.name}
                </button>
              ) : (
                <span>상세 정보</span>
              )}
              <div className="push" />
              {proc && <StarButton node={proc} pins={pins} togglePin={togglePin} />}
              <Icon label="상세 정보 닫기" onClick={() => (compact ? expand(false) : hidePanel(true))}>
                {compact ? <X size={18} /> : <PanelRightClose size={17} />}
              </Icon>
            </div>
            <div className="kPanelScroll" ref={ref} key={[lens, task.id, at].join('/')}>
              {group ? (
                <GroupPanel {...{ group, lens, task, select }} />
              ) : proc ? (
                <ProcPanel
                  {...{ proc, task, place: selected.startsWith('x-') ? place : null, choose, goFlow }}
                />
              ) : (
                <TaskPanel
                  {...{
                    task,
                    current: isFlow ? place : null,
                    uses: places,
                    choose,
                    goFlow,
                    select,
                    scope,
                    clear: () => apply({}),
                  }}
                />
              )}
            </div>
          </aside>
        )}
      </div>
      {filters && <ScopeForm scope={scope} task={task} apply={apply} close={() => filter(false)} />}
    </div>
  )
}
