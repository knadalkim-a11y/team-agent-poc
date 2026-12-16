import { useState, useMemo, useRef, useEffect } from 'react'
import {
  BellRing,
  ScanLine,
  ListChecks,
  FlaskConical,
  CircuitBoard,
  Package,
  Factory,
  BatteryCharging,
  Gauge,
  ChevronRight,
  ArrowRight,
  History,
  Waypoints,
  ClipboardCheck,
  FileCheck,
  Thermometer,
  Waves,
  FileClock,
  Send,
  Inbox,
  Timer,
  ChevronLeft,
} from 'lucide-react'
import { knowledge as k } from '../knowledge.js'
import { categories } from './plant'
import { shiftRun } from './execution'
import { evidence, resource, caseAt, topics, rolesOf, browse } from './business'
import { useK, TitleBar, Purpose, Pick } from './Kits'
import { SearchBox } from './common'
import { useSearch, NoResult, stats } from './Journey'

export const topicIcons = {
  equipment: CircuitBoard,
  alarm: BellRing,
  recipe: Factory,
  sensor: Gauge,
  lot: ScanLine,
  inspection: FlaskConical,
  supply: Package,
  order: ListChecks,
  energy: BatteryCharging,
}
const eventIcons = [BellRing, Send, Inbox, ClipboardCheck, FileCheck]
const purposeList = Object.values(categories)
const topicList = Object.values(topics).map((t) => ({ ...t, count: browse(k, { subject: t.id }).length }))
function Asset({ compact = false,pid }) {
  const nav = useK()
  return (
    <button
      className={'jAsset ' + (compact ? 'inline' : '')}
      onClick={() => (compact ? nav.subject('equipment',pid) : nav.record('verified'))}
    >
      <span>
        <CircuitBoard size={22} />
      </span>
      <span>
        <small>
          {resource.factory} · {resource.system} · {resource.model}
        </small>
        <b>
          {resource.id} · {resource.name}
        </b>
      </span>
      {!compact && (
        <span className="jAssetContext">
          교대 전 설비 점검 <ArrowRight size={14} /> 이상 알람 대응
        </span>
      )}
      <span>
        {compact ? '대상별 보기' : '실행 예시'}
        <ChevronRight size={15} />
      </span>
    </button>
  )
}
export function Subjects({ menu, topic, select, back }) {
  const nav = useK()
  const t = topics[topic]
  const Mark = topicIcons[topic]
  const [purpose, set] = useState('')
  const [query, search] = useState('')
  const input = useSearch()
  const rows = useMemo(() => browse(k, { subject: topic, query, purpose }), [topic, query, purpose])
  const scroll = useRef(null)
  function reset() {
    search('')
    set('')
  }
  function choose(id) {
    reset()
    select(id)
  }
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [query, purpose, topic])
  return (
    <div className="view jView jSubject">
      <TitleBar menu={menu} title="업무 대상" count={topicList.length + '종'} back={back}>
        <button className="btn outline" onClick={() => nav.home()}>
          <Waypoints size={16} />
          업무 지도
        </button>
      </TitleBar>
      <div className="jSubjectBody">
        <aside className="jTopics">
          <h3>대상별 절차</h3>
          {topicList.map((s) => {
            const Tag = topicIcons[s.id]
            return (
              <button
                key={s.id}
                aria-current={topic === s.id ? 'page' : undefined}
                data-topic={s.id}
                onClick={() => choose(s.id)}
              >
                <Tag size={18} />
                {s.name}
                <span>{s.count}</span>
              </button>
            )
          })}
        </aside>
        <div className="jTopicPage">
          <div className="jTopicInfo">
            <div>
              <Mark size={22} />
              <h2>{t.name}</h2>
              <Pick label="업무 대상 선택" chosen={topic} items={topicList} onChange={choose} />
            </div>
            <p>{t.note}</p>
          </div>
          {(topic === 'equipment' || topic === 'alarm') && <Asset />}
          <div className="jTopicTools">
            <h3>
              관련 절차 <small>{rows.length}개</small>
            </h3>
            <div className="push" />
            <SearchBox
              placeholder="절차 또는 작업 검색"
              value={query}
              set={search}
              inputRef={input}
              shortcut="/"
            />
            <Pick label="업무 목적" empty="모든 목적" items={purposeList} chosen={purpose} onChange={set} />
          </div>
          <div className="jTopicHeading">
            <span>업무 목적</span>
            <span>업무 절차</span>
            <span>{t.name}의 역할</span>
            <span>절차 구성</span>
          </div>
          <div className="jSubjectRows" ref={scroll}>
            {rows.map(({ proc, hit }) => (
              <button key={proc.id} className="jSubjectRow" onClick={() => nav.work(proc.id, hit?.id)}>
                <Purpose compact id={proc.category} />
                <span>
                  <b>{proc.name}</b>
                  <small>{hit ? hit.no + ' ' + hit.name : proc.system + ' · v' + proc.version}</small>
                </span>
                <span>{rolesOf(proc).find((s) => s.id === topic).role}</span>
                <span>{stats(proc)}</span>
                <ChevronRight size={15} />
              </button>
            ))}
            {!rows.length && <NoResult reset={reset} />}
          </div>
        </div>
      </div>
    </div>
  )
}
function Observation({ attempt }) {
  const nav = useK()
  const call = shiftRun.byKey.get('alert/' + attempt)
  const Mark = attempt === 1 ? Thermometer : Waves
  const recipient = shiftRun.byKey.get(call.consumers[0].target)
  return (
    <button className="jObservation" onClick={() => nav.run('alert', String(attempt))}>
      <span className="jObGlyph">
        <Mark size={19} />
      </span>
      <span>
        <small>
          {call.time} · {attempt}차 조회
        </small>
        <b>
          {attempt === 1 ? '온도' : '유량'} 경보 · {call.outputs.alarmId}
        </b>
      </span>
      <span className="jConsumer">
        <ArrowRight size={15} />
        {recipient.job.name}
        <code>{call.consumers[0].source}</code>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
function Values({ state }) {
  const nav = useK()
  const { received, reported, verified, requested } = state
  return (
    <div className="jProof">
      <div className="jObRows">
        <Observation attempt={1} />
        <Observation attempt={2} />
      </div>
      {requested && (
        <>
          <div className="jInward">
            <span />
            <span />
          </div>
          <div className="jDecision">
            <span>
              <Send size={18} />
              <span>
                <small>긴급 판정 · 인계 요청</small>
                <strong>{state.request}</strong>
              </span>
            </span>
            <ArrowRight size={18} />
            {received ? (
              <span>
                <Inbox size={18} />
                <span>
                  <small>장애 접수</small>
                  <strong>{state.ticket}</strong>
                </span>
              </span>
            ) : (
              <span>
                <Timer size={18} />
                접수 대기
              </span>
            )}
            {received && (
              <>
                <ArrowRight size={18} />
                <button onClick={() => nav.work('incident', 'receive')}>
                  <Purpose id="incident" compact />
                  <span>
                    이상 알람 대응 · {state.toRun}
                    <ChevronRight size={15} />
                  </span>
                </button>
              </>
            )}
          </div>
        </>
      )}
      {reported && (
        <div className="jMeasured">
          <div>
            <ClipboardCheck size={17} />
            <span>08:18 조치 보고</span>
            <b>냉각수 유량 조정</b>
          </div>
          <div>
            <FileCheck size={17} />
            <span>{verified ? '08:27 재측정' : '재측정'}</span>
            <b>{verified ? '온도와 유량 모두 기준 충족 · V-9' : '결과 대기'}</b>
          </div>
        </div>
      )}
    </div>
  )
}
export function Records({ menu, point, select, back }) {
  const nav = useK()
  const state = caseAt(point)
  const { event } = state
  const proc = k.procs[event.pid]
  const item = k.byProc[event.pid].find((p) => p.job.id === event.job)
  const scroll = useRef(null)
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [point])
  return (
    <div className="view jView jRecords">
      <TitleBar title="실행 기록" menu={menu} back={back}><button className="btn outline" onClick={nav.ledger}>기록 목록</button>
        <button className="btn outline" onClick={() => nav.handoff('all', 'shift', 'shift-incident')}>
          <Waypoints size={16} />
          <span>인계 경로</span>
        </button>
      </TitleBar>
      <div className="jRecordPage">
        <div className="jLogTitle">
          <div>
            <div className="jRecordKicker">
              <History size={15} />
              실행 예시 <i /> 교대 전 설비 점검 · R041
            </div>
            <h2>냉각 장치 알람 대응</h2>
          </div>
          <Asset compact pid={proc.id}/>
        </div>
        <div className="jLogBody">
          <div className="jMoments">
            <h3>기록 시점</h3>
            <div className="jClock">
              {evidence.map((e, i) => {
                const Mark = eventIcons[i]
                return (
                  <button
                    key={e.id}
                    data-event={e.id}
                    onClick={() => select(e.id)}
                    aria-current={i === state.index ? 'step' : undefined}
                    className={i > state.index ? 'later' : ''}
                  >
                    <span>
                      <Mark size={17} />
                    </span>
                    <span>
                      <small>{e.time}</small>
                      <b>{e.label}</b>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                )
              })}
            </div>
            <div className="jTimeSwitch">
              <button disabled={!state.index} onClick={() => select(evidence[state.index - 1].id)}>
                <ChevronLeft size={15} />
                이전
              </button>
              <span>
                {state.index + 1} / {evidence.length}
              </span>
              <button
                disabled={state.index === evidence.length - 1}
                onClick={() => select(evidence[state.index + 1].id)}
              >
                다음
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
          <div className="jTrace" ref={scroll}>
            <div className="jEventLine">
              <span>{event.time} 기준</span>
              <span>{event.source}</span>
            </div>
            <h2>{event.title}</h2>
            <p className="jEventDesc">{event.detail}</p>
            <div className="jLogState" aria-live="polite">
              <span>
                조치 <b>{state.action}</b>
              </span>
              <span>
                설비 <b className={state.verified ? 'ok' : ''}>{state.state}</b>
              </span>
            </div>
            <div className="jProofHeader">
              <h3>이 시점까지의 근거</h3>
              <button className="jLink" onClick={() => nav.run('alert', '1')}>
                API 실행 내역
              </button>
            </div>
            <Values state={state} />
            <p className="jPending">
              <FileClock size={16} />
              {event.pending}
            </p>
            <div className="jSourceLine">
              <button onClick={() => nav.work(proc.id, event.job)}>
                <Purpose compact id={proc.category} />
                <b>{proc.name}</b>
                <ChevronRight size={13} />
                {item.job.stageName}
                <ChevronRight size={13} />
                {item.job.no} {item.job.name}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
