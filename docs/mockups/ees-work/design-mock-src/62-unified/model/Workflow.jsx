import { useRef, useState, useEffect, useMemo, useLayoutEffect } from 'react'
import {
  PanelLeft,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Map,
  Route,
  FilePenLine,
  ListCollapse,
  ChevronsUpDown,
  Braces,
  UserRound,
  ArrowRight,
  History,
  X,
  Network,
  Layers3,
  CornerDownRight,
  Info,
  SquareStack,
  ArrowLeft,
  GitFork,
  Workflow as WorkflowIcon,
} from 'lucide-react'
import { knowledge as k } from '../knowledge.js'
import { shiftRun } from './execution'
import { normalizeSearch, rolesOf, related, trackFor, evidence, limits } from './business'
import { useK, Pick, Purpose } from './Kits'
import { useSearch, stats, Boundary, GateButton, NoResult } from './Journey'
import { Icon, SearchBox, StarButton, Modal } from './common'
import Delivery from './Delivery'
import { WireCanvas } from './Wire'

const procJobs = (p) => k.byProc[p.id]
function Synopsis({ proc, pins, togglePin }) {
  const nav = useK()
  const [show, set] = useState(false)
  const gates = related(proc.id)
  const { start, finish } = limits(proc)
  return (
    <div className="jIntro">
      <div className="jIntroLine">
        <Purpose id={proc.category} />
        <span>{proc.system}</span>
        <span>v{proc.version}</span>
        <i />
        <span>{stats(proc)}</span>
        <div className="push" />
        {gates.length > 0 && (
          <button className="jTextButton" onClick={() => nav.handoff(trackFor(proc.id).id, proc.id)}>
            <Route size={16} />
            인계 경로
          </button>
        )}
        <button className="jTextButton" onClick={() => set(true)}>
          <Info size={16} />
          절차 정보
        </button>
      </div>
      <div className="jProcTitle">
        <h2>{proc.name}</h2>
        <StarButton node={proc} {...{ pins, togglePin }} />
      </div>
      <div className="jCriteria">
        <span>
          <b>시작</b>
          {start}
        </span>
        <ArrowRight size={15} />
        <span>
          <b>완료</b>
          {finish}
        </span>
      </div>
      {show && (
        <Modal title="절차 정보" className="jInfoModal" close={() => set(false)}>
          <div className="jPreview">
            <div className="jPreviewTitle">
              <div className="jEyebrow">
                <Purpose id={proc.category} />
                <span>{proc.system}</span>
                <span>v{proc.version}</span>
              </div>
              <h2>{proc.name}</h2>
              <p>{proc.description}</p>
            </div>
            <div className="jMiniMore">
              <Boundary proc={proc} />
            </div>
            <div className="jMiniMore">
              <h3>업무 대상</h3>
              {rolesOf(proc).map((t) => (
                <button key={t.id} className="jRole" onClick={() => nav.subject(t.id)}>
                  {t.name}
                  <span>{t.role}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
            {gates.length > 0 && (
              <div className="jMiniMore">
                <h3>인계 조건</h3>
                {gates.map((g) => (
                  <GateButton gate={g} key={g.id} from={proc.id} />
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
function RunList({ calls }) {
  const nav = useK()
  return (
    <div className="jCalls">
      <div className="jCallHead">
        <span>교대 전 설비 점검 · R041</span>
        <span>실행 예시</span>
      </div>
      {calls.map((call) => (
        <div className="jCall" key={call.key}>
          <button onClick={() => nav.run(call.id, call.attempt)}>
            <History size={16} />
            <b>{call.attempt}차 실행</b>
            <small>{call.time}</small>
            <ChevronRight size={15} />
          </button>
          <div>
            {Object.entries(call.outputs).map(([key, value]) => {
              const uses = call.consumers.filter((c) => c.source === key)
              return (
                <div className="jUseValue" key={key}>
                  <div>
                    <span>{call.api.outputs[key].name}</span>
                    <code>{key}</code>
                  </div>
                  <b>{value}</b>
                  {uses.length ? (
                    <div className="jRecipients">
                      {uses.map((c) => {
                        const rec = shiftRun.byKey.get(c.target)
                        return (
                          <button key={c.target + c.name} onClick={() => nav.run(rec.id, rec.attempt)}>
                            <ArrowRight size={14} />
                            {rec.job.no} {rec.job.name}
                            <code>{c.name}</code>
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <small>다른 작업에 전달되지 않음</small>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {calls.length > 1 && (
        <button className="jLink" onClick={() => nav.record('observed')}>
          <History size={15} />
          알람 관측부터 인계 과정 보기
        </button>
      )}
    </div>
  )
}
function FlowDetail({ place, jump }) {
  const nav = useK()
  const { proc, job, tid } = place
  const task = k.tasks[tid]
  const [hot, mark] = useState('')
  const [choice, show] = useState('')
  const [live, showLive] = useState(false)
  const jobs = useMemo(() => procJobs(proc).map((p) => p.job), [proc])
  const calls = proc.id === 'shift' ? shiftRun.byJob.get(job.id) : null
  const uses = place.consumers.filter((u) => u.key === choice)
  const field = choice && task.operation.outputs[choice]
  const detail = useRef(null)
  useEffect(() => {
    if (choice) detail.current?.scrollIntoView({ block: 'nearest' })
  }, [choice])
  return (
    <>
      <div className="jFlowModes">
        <button aria-pressed={!live} onClick={() => showLive(false)}>
          <WorkflowIcon size={16} />
          데이터 흐름
        </button>
        {calls && (
          <button aria-pressed={live} onClick={() => showLive(true)}>
            <History size={16} />
            실행 결과 <span>{calls.length}</span>
          </button>
        )}
        <div className="push" />
        <button className="jTiny" onClick={() => nav.toTask(tid,proc.id,job.id)}>
          <SquareStack size={15} />
          {nav.stats(tid).pids.length}개 절차에서 사용
        </button>
      </div>
      {live ? (
        <RunList calls={calls} />
      ) : (
        <>
          <WireCanvas
            jobs={jobs}
            op={job}
            hot={hot || (choice ? 'o' + choice : '')}
            setHot={mark}
            chooseOutput={(key) => show(key === choice ? '' : key)}
            open={(id, key) => (id === job.id ? nav.edit(proc.id, id, key) : jump(id))}
            bind={(key) => nav.edit(proc.id, job.id, key)}
            onMap={nav.api}
            wire={false}
            notify={nav.notify}
          />
          {choice && (
            <div className="jOutput" ref={detail}>
              <div>
                <b>{field.name}</b>
                <code>{choice}</code>
                <span>연결된 입력 {uses.length}개</span>
                <div className="push" />
                <Icon label="결과 선택 해제" onClick={() => show('')}>
                  <X size={16} />
                </Icon>
              </div>
              {uses.map((u) => (
                <button className="jLink" key={u.to.id + u.input} onClick={() => jump(u.to.id)}>
                  <CornerDownRight size={14} />
                  {u.to.no} {u.to.name}
                  <code>{u.input}</code>
                  <ChevronRight size={15} />
                </button>
              ))}
              <button className="jLink" onClick={() => nav.impact(task.api + '.' + choice, proc.id)}>
                전체 영향 범위 보기
              </button>
            </div>
          )}
          <div className="jFlowNote">
            <span>
              <b>완료 기준</b> {place.criterion}
            </span>
            {place.deps.length > 0 && (
              <span>
                <b>선행 작업</b>
                {place.deps.map((p) => (
                  <button key={p.key} className="jLink" onClick={() => jump(p.job.id)}>
                    {p.job.no} {p.job.name}
                    <ChevronRight size={13} />
                  </button>
                ))}
              </span>
            )}
          </div>
        </>
      )}
    </>
  )
}
function JobDetail({ place, jump, close, previous }) {
  const { job, proc, tid } = place
  const nav = useK()
  const outgoing = related(proc.id).filter((g) => g.from === proc.id && g.job === job.id)
  const moments = evidence.filter((e) => e.pid === proc.id && e.job === job.id)
  return (
    <section className="jInspect" aria-label={job.name + ' 상세'} id="job-detail">
      <div className="jTaskHead">
        <div>
          <div className="jTaskName">
            <span>{job.no}</span>
            <h3>{job.name}</h3>
            <span className="jJobKind">{tid ? 'API 작업' : '담당자 작업'}</span>
          </div>
          <p>{job.description}</p>
        </div>
        <Icon label="작업 상세 닫기" onClick={close}>
          <X size={18} />
        </Icon>
      </div>
      {tid && <FlowDetail {...{ place, jump }} />}
      {!tid && place.deps.length > 0 && (
        <div className="jFlowNote">
          <b>선행 작업</b>
          {place.deps.map((p) => (
            <button className="jLink" key={p.key} onClick={() => jump(p.job.id)}>
              {p.job.no} {p.job.name}
              <ChevronRight size={14} />
            </button>
          ))}
          <span>완료 여부를 확인합니다.</span>
        </div>
      )}
      {outgoing.length > 0 && (
        <div className="jCondition">
          <h4>
            <GitFork size={16} />
            인계 판단
          </h4>
          {outgoing.map((g) => (
            <div key={g.id}>
              <p>{g.meaning}</p>
              <GateButton gate={g} from={proc.id} />
            </div>
          ))}
        </div>
      )}
      {!tid && moments.length > 0 && (
        <div className="jManualLog">
          <History size={16} />
          실행 기록 예시{' '}
          {moments.map((m) => (
            <button className="jLink" key={m.id} onClick={() => nav.record(m.id)}>
              {m.time} {m.title}
            </button>
          ))}
        </div>
      )}
      <div className="jDetailActions">
        {previous && (
          <button className="jLink" onClick={() => jump(previous.id, true)}>
            <ArrowLeft size={15} />
            {previous.no} {previous.name}
          </button>
        )}
        <div className="push" />
        <button className="jTextButton" onClick={() => nav.model(proc.id, job.id)}>
          <Network size={15} />
          그래프 구조
        </button>
        <button className="jTextButton" onClick={() => nav.edit(proc.id, job.id)}>
          <FilePenLine size={15} />
          작업 편집
        </button>
      </div>
    </section>
  )
}
function Stage({
  stage,
  number,
  items,
  at,
  expanded,
  flip,
  active,
  select,
  marked,
  previous,
  jump,
  query,
  bind,
}) {
  const chosen = stage.id === active?.job.stage
  const decision = related(items[0].proc.id)
  return (
    <section
      className={'jStage ' + (chosen ? 'picked ' : '') + (expanded ? '' : 'fold')}
      data-stage={number}
      data-current={at || undefined}
      ref={bind}
    >
      <div className="jRow">
        <button className="jStageTitle" aria-expanded={expanded} onClick={flip}>
          <span className="jNum">{number}</span>
          <span>
            <b>{stage.name}</b>
            <small>작업 {items.length}개</small>
          </span>
          <ChevronDown size={15} />
        </button>
        {expanded && (
          <div className="jJobRow">
            {items.map(({ job, tid }) => {
              const auto = !!tid
              const subject = decision.find((g) => g.from === job.procedure && g.job === job.id)
              const Mark = auto ? Braces : UserRound
              const on = active?.job.id === job.id
              return (
                <button
                  className={'jJob ' + (on ? 'active ' : '') + (query && marked.has(job.id) ? 'match' : '')}
                  key={job.id}
                  aria-expanded={on}
                  aria-controls={on ? 'job-detail' : undefined}
                  data-task={job.id}
                  onClick={() => select(on ? undefined : job.id)}
                >
                  <span className="jJobCode">{job.no}</span>
                  <b>{job.name}</b>
                  <ChevronRight size={14} />
                  <small>
                    <Mark size={14} />
                    {auto ? <span className="jApiName">{k.tasks[tid].operation.name}</span> : '담당자'}
                    {auto && <span className="jApiShort">API</span>}
                    {subject && (
                      <span className="jHasGate">
                        <GitFork size={13} />
                        인계 판단
                      </span>
                    )}
                  </small>
                </button>
              )
            })}
          </div>
        )}
        {!expanded && (
          <button className="jFoldRow" onClick={flip}>
            {items.map((it) => it.job.name).join('   ·   ')}
          </button>
        )}
      </div>
      {expanded && chosen && (
        <JobDetail
          key={active.key}
          place={active}
          previous={previous}
          jump={jump}
          close={() => select(undefined)}
        />
      )}
    </section>
  )
}

export default function Workflow({
  pid,
  jid,
  flow,
  showFlow,
  live,
  only,
  change,
  pins,
  togglePin,
  draft,
  select,
  back,
  menu,
}) {
  const nav = useK()
  const proc = k.procs[pid]
  const items = procJobs(proc)
  const active = items.find((p) => p.job.id === jid)
  const stages = useMemo(
    () =>
      proc.stages.map((s, i) => ({
        stage: s,
        number: i + 1,
        items: items.filter((p) => p.job.stage === s.id),
      })),
    [proc],
  )
  const [folded, fold] = useState([])
  const [query, search] = useState('')
  const [history, update] = useState([])
  const previous = items.find((p) => p.job.id === history.at(-1))?.job
  const input = useSearch()
  const scroll = useRef(null)
  const holders = useRef({})
  const key = normalizeSearch(query)
  const [current, locate] = useState(1)
  const matches = items.filter(({ job, tid }) => {
    const api = tid ? k.tasks[tid].operation : null
    if (/^\d+(단계)?$/.test(key)) return job.stageNo === Number.parseInt(key, 10)
    if (/^\d+\.\d+$/.test(key)) return job.no === key
    return (
      !key || [job.name, job.stageName, api?.name, api?.path].some((v) => normalizeSearch(v).includes(key))
    )
  })
  const marked = new Set(matches.map((m) => m.job.id))
  const visible = stages.filter((s) => s.items.some((p) => marked.has(p.job.id)))
  const foldedAll = visible.length && visible.every((s) => folded.includes(s.stage.id))
  function choose(id) {
    update([])
    select(id)
  }
  function move(id, isBack = false) {
    if (key) search('')
    if (jid && id !== jid) update(isBack ? history.slice(0, -1) : [...history, jid])
    const stage = items.find((x) => x.job.id === id)?.job.stage
    fold((f) => f.filter((i) => i !== stage))
    select(id)
  }
  function reveal(number) {
    const el = holders.current[number],
      area = scroll.current
    if (!el || !area) return
    area.scrollTop += el.getBoundingClientRect().top - area.getBoundingClientRect().top - 5
    locate(number)
  }
  function flip(s) {
    const id = s.stage.id
    if (active?.job.stage === id) choose(undefined)
    fold(folded.includes(id) ? folded.filter((t) => t !== id) : [...folded, id])
  }
  function goTo(v) {
    const number = Number(v)
    if (number) {
      if (jid && active?.job.stageNo !== number) choose(undefined)
      fold((f) => f.filter((id) => id !== stages[number - 1].stage.id))
      requestAnimationFrame(() => reveal(number))
    }
  }
  function find(text) {
    search(text)
    fold([])
    if (jid) choose(undefined)
    if (scroll.current) scroll.current.scrollTop = 0
  }
  useLayoutEffect(() => {
    if (active) {
      if (folded.includes(active.job.stage)) fold((f) => f.filter((i) => i !== active.job.stage))
      reveal(active.job.stageNo)
    } else if (!key && stages.length <= 7 && scroll.current) scroll.current.scrollTop = 0
  }, [jid])
  useEffect(() => {
    let valid = true
    function align() {
      if (valid && active && scroll.current) reveal(active.job.stageNo)
    }
    if (jid) {
      document.fonts.ready.then(align)
      window.addEventListener('resize', align)
    }
    return () => {
      valid = false
      window.removeEventListener('resize', align)
    }
  }, [jid])
  useEffect(() => {
    function close(e) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !e.defaultPrevented) {
        if (jid) choose(undefined)
        else if (key) find('')
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  })
  function sync() {
    const top = scroll.current?.getBoundingClientRect().top
    const area = scroll.current
    const bottom = area.scrollTop > 1 && area.scrollHeight - area.clientHeight - area.scrollTop < 2
    const first = bottom
      ? visible.at(-1)
      : visible.find((s) => holders.current[s.number]?.getBoundingClientRect().bottom > top + 12)
    if (first && first.number !== current) locate(first.number)
  }
  const long = stages.length > 8
  return (
    <div className={'view jView jWork ' + (long ? 'jLong ' : '') + (active ? 'jFocused' : '')}>
      <header className="bar jTop">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <Icon label="돌아가기" className="backButton" onClick={back}>
          <ChevronLeft size={19} />
        </Icon>
        <h1>업무 절차</h1>
        <div className="push" />
        <button
          className="jTextButton jToMap"
          aria-label="업무 지도에서 보기"
          onClick={() => nav.home(pid)}
        >
          <Map size={17} />
          <span>지도에서 보기</span>
        </button>
        {pid === 'shift' && (
          <button
            className="jTextButton jToRecord"
            aria-label="실행 기록 예시"
            onClick={() => nav.record('observed')}
          >
            <History size={17} />
            <span>실행 기록</span>
          </button>
        )}
        <button
          className="btn primary jEdit"
          onClick={() => nav.edit(pid, jid)}
          aria-label={draft ? '수정 이어서 하기' : '절차 편집'}
        >
          <FilePenLine size={16} />
          <span>{draft ? '수정 이어서 하기' : '절차 편집'}</span>
        </button>
      </header>
      <div className="jDocument">
        <Synopsis {...{ proc, pins, togglePin }} />
        <div className="jWorkTools">
          <nav className="jStructure" aria-label="업무 절차 보기">
            <button
              aria-pressed={!flow}
              onClick={() => {
                find('')
                choose(undefined)
              }}
            >
              <Layers3 size={17} />
              단계와 작업
            </button>
            <button
              aria-pressed={flow}
              onClick={() => {
                find('')
                update([])
                showFlow()
              }}
            >
              <WorkflowIcon size={17} />
              데이터 연결
            </button>
          </nav>
          {!flow && (
            <>
              <div className="push" />
              {key && (
                <small role="status">
                  {visible.length}단계 · 작업 {matches.length}개 일치
                </small>
              )}
              <SearchBox
                inputRef={input}
                value={query}
                set={find}
                placeholder="단계 번호, 작업, API 검색"
                shortcut="/"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches[0])
                    choose(matches[0].job.id)
                }}
              />
              {long && (
                <Pick
                  label="단계로 이동"
                  className="jStageJump"
                  chosen=""
                  empty="단계 이동"
                  items={visible.map((s) => ({
                    id: String(s.number),
                    name: s.number + '단계 · ' + s.stage.name,
                  }))}
                  onChange={goTo}
                />
              )}
              <button
                className="btn outline jCollapse"
                aria-label={foldedAll ? '모두 펼치기' : '모두 접기'}
                disabled={!visible.length}
                onClick={() => {
                  choose(undefined)
                  fold(foldedAll ? [] : visible.map((s) => s.stage.id))
                }}
              >
                {foldedAll ? <ChevronsUpDown size={16} /> : <ListCollapse size={16} />}
                <span>{foldedAll ? '모두 펼치기' : '모두 접기'}</span>
              </button>
            </>
          )}
        </div>
        {flow ? (
          <Delivery proc={proc} select={choose} {...{ live, only, change }} />
        ) : (
          <>
            <div className="jLane" ref={scroll} onScroll={long ? sync : undefined}>
              <div className="jStages">
                {visible.map((s) => (
                  <Stage
                    key={s.stage.id}
                    {...s}
                    at={long && current === s.number}
                    active={active}
                    flip={() => flip(s)}
                    expanded={!folded.includes(s.stage.id)}
                    bind={(el) => {
                      holders.current[s.number] = el
                    }}
                    select={choose}
                    {...{ marked, previous, query: key }}
                    jump={move}
                  />
                ))}
              </div>
              {!visible.length && (
                <NoResult reset={() => find('')}>일치하는 단계나 작업이 없습니다.</NoResult>
              )}
            </div>
            {long && visible.length > 0 && (
              <div className="jNavigator">
                <div>
                  <b>{current}</b> / {stages.length}단계
                </div>
                <div className="jTicks">
                  {stages.map((s) => (
                    <button
                      key={s.number}
                      aria-label={s.number + '단계로 이동'}
                      title={s.stage.name}
                      aria-current={current === s.number ? 'step' : undefined}
                      disabled={!visible.includes(s)}
                      onClick={() => goTo(s.number)}
                    >
                      <span />
                    </button>
                  ))}
                </div>
                <button className="jLink" onClick={() => goTo(visible[0].number)}>
                  처음으로
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
