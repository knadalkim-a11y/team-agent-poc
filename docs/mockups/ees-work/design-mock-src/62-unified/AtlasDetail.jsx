import { useState } from 'react'
import {
  X,
  ChevronRight,
  BookOpenText,
  ArrowUpRight,
  ArrowDownLeft,
  Network,
  History,
  Braces,
  Waypoints,
  ChevronDown,
  FlaskConical,
  UserRound,
} from 'lucide-react'
import { useK } from './model/Kits'
import { StarButton, Icon } from './model/common'
import { categories } from './model/plant'
import { procInfo, byId, sourceOf, nameOf, other } from './atlasModel'
import { status } from './simulation.js'
import { apiRoute } from './navigation'
import { knowledge as k } from './knowledge.js'
export function Goal({ p }) {
  return (
    <span data-goal={p.category} className="a-goal">
      <i />
      {categories[p.category].name}
    </span>
  )
}
export function GateProof({ edge, select, onClose }) {
  const nav = useK()
  const source = sourceOf(edge)
  return (
    <section className="a-proof">
      <div className="a-sub">
        <span>인계 조건</span>
        <Icon label="조건 닫기" onClick={onClose}>
          <X size={16} />
        </Icon>
      </div>
      <strong>{edge.condition}</strong>
      <p>{edge.meaning}</p>
      <div className="a-gateSteps">
        <button onClick={() => nav.toGuide(edge.from, edge.job)}>
          <small>{nameOf(edge.from)} · 판단 작업</small>
          <b>
            {source.job.no} {source.job.name}
          </b>
          <ChevronRight size={15} />
        </button>
        <button onClick={() => select(byId[edge.to])}>
          <small>조건이 맞으면 인계</small>
          <b>{nameOf(edge.to)}</b>
          <ChevronRight size={15} />
        </button>
      </div>
      {edge.id === 'shift-incident' ? (
        <button className="a-link" onClick={() => nav.record('received')}>
          <History size={15} />
          접수 예시 · H-12 / INC-07
        </button>
      ) : (
        <small>게시한 조건입니다. 실행 기록은 없습니다.</small>
      )}
    </section>
  )
}
function Steps({ info }) {
  const nav = useK()
  return (
    <div className="a-steps">
      {info.p.stages.map((s, i) => (
        <details key={s.id} open={i === 0}>
          <summary>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <strong>{s.name}</strong>
            <small>{s.jobs.length}</small>
            <ChevronDown size={15} />
          </summary>
          {s.jobs.map((job, j) => {
            const match = info.links.find((l) => l.from === info.p.id && l.job === job.id)
            return (
              <button key={job.id} onClick={() => nav.toGuide(info.p.id, job.id)}>
                <span>
                  {i + 1}.{j + 1}
                </span>
                {job.name}
                <i />
                {match && <small>인계</small>}
                {job.api ? <Braces size={14} /> : <UserRound size={14} />}
              </button>
            )
          })}
        </details>
      ))}
    </div>
  )
}
export default function AtlasDetail({
  p,
  mode,
  chosenEdge,
  onEdge,
  select,
  pins,
  togglePin,
  close,
  filter,
  subject,
}) {
  const nav = useK(),
    info = procInfo[p.id]
  const [tab, set] = useState('links')
  const entry = info.places.find((t) => t.job.id === nav.memory.jobs[p.id]) || info.places[0]
  const waiting = ['current', 'practice']
    .map((type) => nav.trialState[p.id + '-' + type])
    .filter((t) => t && !t.done && !t.archived && t.plan === k.history.published[p.id])
  const pending = waiting.find((t) => t.type === nav.memory['guide-trial-' + p.id]) || waiting[0]
  const summary = pending && status(pending)
  const target = summary?.review[0] || summary?.next
  const direct = info.links
  const jump = () => nav.toGuide(p.id, entry.job.id)
  return (
    <aside className="a-inspect" aria-label="선택한 업무 절차">
      <div className="a-panelTop">
        <div className="a-sub">
          <span>
            {p.system} <ChevronRight size={13} /> {info.area.name}
          </span>
          <StarButton node={p} {...{ pins, togglePin }} />
          <Icon label="상세 닫기" onClick={close}>
            <X size={18} />
          </Icon>
        </div>
        <h2>{p.name}</h2>
        <div className="a-facts">
          <Goal p={p} />
          <span>{p.stages.length}단계</span>
          <span>작업 {info.places.length}개</span>
          <span>API {info.calls.size}개</span>
        </div>
        <div className="a-btns">
          <button className="btn primary" onClick={jump}>
            절차 열기
          </button>
          <button className="btn outline" onClick={() => nav.toGuide(p.id, entry.job.id, true)}>
            <BookOpenText size={15} />
            GSOP 읽기
          </button>
        </div>
      </div>
      <div className="a-paneBody">
        {chosenEdge && <GateProof edge={chosenEdge} select={select} onClose={() => onEdge(null)} />}
        {target && !chosenEdge && (
          <button
            className="a-resume"
            onClick={() => {
              nav.memory['guide-trial-' + p.id] = pending.type
              nav.toGuide(p.id, target.place.job.id)
            }}
          >
            <span>
              <small>
                <FlaskConical size={14} />
                {pending.id} · 모의 수행
              </small>
              <strong>
                {target.place.job.no} {target.place.job.name}
              </strong>
            </span>
            <em>{summary.review.length ? '재검토 ' + summary.review.length + '건' : '진행 중'}</em>
            <ChevronRight size={15} />
          </button>
        )}
        {subject &&
          info.roles
            .filter((t) => t.id === subject)
            .map((t) => (
              <div className="a-evidence" key={t.id}>
                <b>
                  {t.name} · {t.role}
                </b>
                <small>
                  {t.status === 'candidate'
                    ? '검토 후보 · 업무 영역과 목적에서 제안'
                    : '절차에 지정한 역할'}
                </small>
              </div>
            ))}
        <div className="a-tabs">
          <button aria-pressed={tab === 'links'} onClick={() => set('links')}>
            인계 조건 <b>{direct.length}</b>
          </button>
          <button aria-pressed={tab === 'steps'} onClick={() => set('steps')}>
            단계와 작업
          </button>
          <button aria-pressed={tab === 'tools'} onClick={() => set('tools')}>
            API
          </button>
        </div>
        {tab === 'links' ? (
          <>
            {!direct.length && (
              <div className="a-none">
                <b>등록된 인계 조건이 없습니다.</b>
                <p>이 절차에서 쓰는 API를 선택하면 같은 API를 쓰는 다른 절차를 찾을 수 있습니다.</p>
                <button className="a-link" onClick={() => set('tools')}>
                  사용 API 보기
                </button>
              </div>
            )}
            {[false, true].map((out) => {
              const rows = direct.filter((r) => (r.from === p.id) === out)
              const Mark = out ? ArrowUpRight : ArrowDownLeft
              return (
                rows.length > 0 && (
                  <div className="a-ruleList" key={Number(out)}>
                    <h4>
                      <Mark size={16} />
                      {out ? '다음 절차로 인계' : '이 절차로 인계'} <span>{rows.length}</span>
                    </h4>
                    {rows.map((r) => (
                      <button key={r.id} aria-pressed={chosenEdge?.id === r.id} onClick={() => onEdge(r)}>
                        <span>
                          <b>{nameOf(other(r, p.id))}</b>
                          <small>{r.condition}</small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                )
              )
            })}
            {mode === 'atlas' && direct.length > 0 && (
              <button className="a-more" onClick={() => nav.home(p.id)}>
                <Waypoints size={16} />이 절차의 연결 보기
                <ChevronRight size={16} />
              </button>
            )}
          </>
        ) : tab === 'steps' ? (
          <Steps info={info} />
        ) : (
          <div className="a-apiList">
            <button className="a-more" onClick={() => nav.go(apiRoute(p.id, entry.job.id))}>
              <Braces size={16} />
              API 관계도 열기
              <ChevronRight size={16} />
            </button>
            {[...info.calls].map((id) => {
              const count = new Set(k.byApi[id].flatMap((t) => t.uses.map((x) => x.proc.id))).size
              return (
                <div key={id}>
                  <button
                    onClick={() => nav.go(apiRoute(p.id, info.places.find((t) => t.job.api === id).job.id))}
                  >
                    {k.apis[id].name}
                    <ChevronRight size={14} />
                  </button>
                  <button onClick={() => filter(id)}>
                    <Network size={13} />
                    사용 절차 {count}개
                  </button>
                </div>
              )
            })}
            {!info.calls.size && <p>모두 담당자가 진행하는 작업입니다.</p>}
          </div>
        )}
      </div>
    </aside>
  )
}
