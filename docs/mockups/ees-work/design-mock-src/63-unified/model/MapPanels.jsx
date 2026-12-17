import {
  GitFork,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  History,
  Braces,
  UserRound,
  Network,
  Workflow,
  ListTree,
  ArrowDown,
  CheckCircle2,
  Layers3,
  ScanLine,
} from 'lucide-react'
import { knowledge as k } from '../knowledge.js'
import { topics, rolesOf, evidence } from './business'
import { context, stageChoice } from './perspective'
import { useK, Endpoint } from './Kits'
import { Preview, ProcIcon, stats } from './Journey'
import { topicIcons } from './Trace'

function PathProc({ pid, label, onPick }) {
  const p = k.procs[pid]
  return (
    <button className="rPathProc" onClick={() => onPick(pid)}>
      <ProcIcon proc={p} />
      <span>
        <small>
          {label} · v{p.version}
        </small>
        <b>{p.name}</b>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
function GatePanel({ gate, select }) {
  const nav = useK()
  const { position, stage } = gate
  return (
    <div className="jPreview rGatePanel">
      <div className="jPreviewTitle">
        <div className="rKind">
          <GitFork size={16} />
          인계 조건
        </div>
        <h2>{gate.condition}</h2>
        <p>{gate.meaning}</p>
      </div>
      <section className="jMiniMore">
        <h3>절차 간 연결</h3>
        <PathProc pid={gate.from} label="판단하는 절차" onPick={select} />
        <div className="rDecisionPath">
          <button onClick={() => nav.outline(gate.from, position.jobId)}>
            <small>
              {stage.order}단계 · {stage.name}
            </small>
            <b>
              {position.order} {position.name}
            </b>
            <span>
              {position.manual ? <UserRound size={14} /> : <Braces size={14} />}
              {position.manual ? '담당자가 판단' : 'API 작업'}
              <ChevronRight size={14} />
            </span>
          </button>
          <span>
            <ArrowDown size={15} />
            {gate.condition}
          </span>
        </div>
        <PathProc pid={gate.to} label="이어지는 절차" onPick={select} />
        <button className="btn outline rWide" onClick={() => nav.handoff('all', gate.from, gate.id)}>
          <Network size={16} />
          전체 인계 경로
        </button>
      </section>
      <section className="jMiniMore">
        <h3>{gate.requested ? '실행 기록 예시' : '실행 여부'}</h3>
        {gate.requested ? (
          <>
            <p>
              {evidence.find((e) => e.id === 'requested').time} 담당자가 알람 두 건을 한 요청에 담았습니다.{' '}
              {gate.received
                ? evidence.find((e) => e.id === 'received').time + ' 장애 한 건으로 접수됐습니다.'
                : '접수는 확인되지 않았습니다.'}
            </p>
            <button className="jLink" onClick={() => nav.record('requested')}>
              <History size={16} />
              요청과 접수 기록 보기
            </button>
          </>
        ) : (
          <p>인계할 수 있는 조건입니다. 이 경로에 연결된 인계 요청이나 접수 기록은 없습니다.</p>
        )}
      </section>
    </div>
  )
}
function JobButton({ proc, job, select }) {
  const Icon = job.manual ? UserRound : Braces
  const place = k.byProc[proc.id].find((i) => i.job.id === job.jobId)
  return (
    <button className="rJobJump" onClick={() => select(job.jobId)}>
      <span>{job.order}</span>
      <span>
        <b>{job.name}</b>
        <small>
          <Icon size={14} />
          {job.manual ? '담당자' : k.tasks[place.tid].operation.name}
        </small>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
const labels = { constant: '고정값', context: '업무 환경', user: '담당자 입력' }
function JobFields({ place, select, point }) {
  const track = (id) => ({
    onMouseEnter: () => point(id),
    onMouseLeave: () => point(''),
    onFocus: () => point(id),
    onBlur: () => point(''),
  })
  const nav = useK()
  const { job, tid, consumers, inputs, proc } = place
  const gates = context().events.filter((e) => e.from === proc.id && e.job === job.id)
  const task = k.tasks[tid]
  const events = evidence.filter((o) => o.pid === proc.id && o.job === job.id)
  return (
    <>
      {task && (
        <section className="jMiniMore">
          <h3>호출 API</h3>
          <b className="rAPIName">
            <Braces size={16} />
            {task.operation.name}
          </b>
          <Endpoint task={task} />
          <div className="rRelated">
            <button className="jLink" onClick={() => nav.api(task.api)}>
              <Network size={15} />
              API 관계
            </button>
            <button className="jLink" onClick={() => nav.toTask(tid,proc.id,job.id)}>
              <ListTree size={15} />
              사용처 {nav.stats(tid).uses.length}곳
            </button>
          </div>
        </section>
      )}
      {inputs.length > 0 && (
        <section className="jMiniMore">
          <h3>입력 출처</h3>
          {inputs.map((i) =>
            i.from ? (
              <button
                key={i.key}
                {...track(i.from.job.id)}
                data-other={i.from.job.id}
                className="rPort in"
                onClick={() => select(i.from.job.id)}
              >
                <span>
                  <b>{i.field.name}</b>
                  <code>{i.key}</code>
                </span>
                <span>
                  {i.from.job.no} {i.from.job.name}
                  <code>{i.ref.key}</code>
                </span>
                <ChevronRight size={14} />
              </button>
            ) : (
              <div key={i.key} className="rPort in">
                <span>
                  <b>{i.field.name}</b>
                  <code>{i.key}</code>
                </span>
                <span>
                  {labels[i.ref.kind]}
                  <code>{i.ref.value}</code>
                </span>
              </div>
            ),
          )}
        </section>
      )}
      {task && (
        <section className="jMiniMore">
          <h3>결과 사용처</h3>
          {Object.entries(task.operation.outputs).map(([key, f]) => {
            const used = consumers.filter((c) => c.key === key)
            return used.length ? (
              used.map((c) => (
                <button
                  key={key + c.to.id + c.input}
                  {...track(c.to.id)}
                  data-other={c.to.id}
                  className="rPort out"
                  onClick={() => select(c.to.id)}
                >
                  <span>
                    <b>{f.name}</b>
                    <code>{key}</code>
                  </span>
                  <span>
                    {c.to.no} {c.to.name}
                    <code>{c.input}</code>
                  </span>
                  <ChevronRight size={14} />
                </button>
              ))
            ) : (
              <div key={key} className="rPort out">
                <span>
                  <b>{f.name}</b>
                  <code>{key}</code>
                </span>
                <small>후속 입력 없음</small>
              </div>
            )
          })}
        </section>
      )}
      {place.deps.length > 0 && (
        <section className="jMiniMore">
          <h3>완료를 기다리는 작업</h3>
          {place.deps.map((d) => (
            <button key={d.key} className="jRole" onClick={() => select(d.job.id)}>
              <CheckCircle2 size={16} />
              {d.job.no} {d.job.name}
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
      {gates.length > 0 && (
        <section className="jMiniMore">
          <h3>이 작업의 인계 판단</h3>
          {gates.map((g) => (
            <button className="rJobJump" key={g.id} onClick={() => nav.showEdge(g)}>
              <GitFork size={18} />
              <span>
                <b>{g.condition}</b>
                <small>{g.target.name}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
      {events.length > 0 && (
        <section className="jMiniMore">
          <h3>이 작업의 기록 예시</h3>
          {events.map((e) => (
            <button key={e.id} className="jRole" onClick={() => nav.record(e.id)}>
              <History size={16} />
              {e.time} {e.title}
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
    </>
  )
}
function OutlinePanel({ proc, option, select, point }) {
  const nav = useK(),
    { stage, place } = stageChoice(proc, option)
  return (
    <div className="jPreview rOutlinePanel">
      <div className="jPreviewTitle">
        <button className="rBack" onClick={() => nav.home(proc.id)}>
          <ChevronLeft size={15} />
          {proc.name}
        </button>
        {place ? (
          <button className="rStepLink" onClick={() => select('step.' + stage.order)}>
            <Layers3 size={15} />
            {stage.order}단계 · {stage.name}
            <ChevronRight size={15} />
          </button>
        ) : (
          <div className="rStepLink">
            <Layers3 size={15} />
            {stage.order} / {proc.stages.length}단계
          </div>
        )}
        <h2>
          {place ? (
            <>
              <span>{place.job.no}</span> {place.job.name}
            </>
          ) : (
            stage.name
          )}
        </h2>
        {place ? (
          <p>{place.job.description}</p>
        ) : (
          <p>
            작업 {stage.contents.length}개 · API {stage.contents.filter((p) => !p.manual).length}개 · 담당자{' '}
            {stage.contents.filter((p) => p.manual).length}개
          </p>
        )}
        <div className="jGo">
          <button
            className="btn primary jOpen"
            onClick={() => nav.work(proc.id, place?.job.id || stage.contents[0].jobId)}
          >
            <BookOpen size={16} />
            {place ? '작업 상세 열기' : '첫 작업 열기'}
          </button>
          <button className="btn outline" onClick={() => nav.flow(proc.id, place?.job.id)}>
            <Workflow size={16} />
            데이터 연결
          </button>
        </div>
      </div>
      {place ? (
        <JobFields {...{ place, select, point }} />
      ) : (
        <section className="jMiniMore">
          <h3>단계에 속한 작업</h3>
          {stage.contents.map((job) => (
            <JobButton key={job.id} {...{ proc, job, select }} />
          ))}
        </section>
      )}
      <section className="jMiniMore">
        <h3>절차 구성 · {stats(proc)}</h3>
        {context()
          .outlines.get(proc.id)
          .map((s) => (
            <button
              key={s.id}
              className="jRole"
              aria-current={stage.id === s.id ? 'step' : undefined}
              onClick={() => select('step.' + s.order)}
            >
              {s.order}. {s.name}
              <span>작업 {s.contents.length}</span>
              <ChevronRight size={15} />
            </button>
          ))}
      </section>
    </div>
  )
}
function RoleNote({ proc, subject }) {
  const nav = useK(),
    t = topics[subject],
    record = rolesOf(proc).find((r) => r.id === subject)
  const Mark = topicIcons[subject] || ScanLine
  return (
    <button className="rRoleNote" onClick={() => nav.subject(subject)}>
      <Mark size={18} />
      <span>
        {t.name}
        <b>{record?.role}</b>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export default function MapPanels({
  proc,
  mode,
  subject,
  option,
  gate,
  pins,
  togglePin,
  openItem,
  select,
  point,
}) {
  const nav = useK()
  if (gate) return <GatePanel {...{ gate, select }} />
  if (mode === 'outline') return <OutlinePanel {...{ proc, option, point }} select={openItem} />
  return (
    <Preview
      {...{ proc, pins, togglePin }}
      graphView={true}
      track=""
      hit={null}
      extra={subject ? <RoleNote {...{ proc, subject }} /> : null}
      openItem={(job) => nav.outline(proc.id, job)}
    />
  )
}
