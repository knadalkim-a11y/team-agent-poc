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
import { procInfo, byId, sourceOf, nameOf, other, purposes } from './atlasModel'
import { status, handoffsFor, handoffLabel } from './simulation.js'
import { apiRoute } from './navigation'
import { knowledge as k } from './knowledge.js'
export function Goal({ p, active }) {
  const all = purposes(p),
    key = all.includes(active) ? active : p.category
  return (
    <span data-goal={key} className="a-goal" title={all.map((id) => categories[id].name).join(' · ')}>
      <i />
      {categories[key].name}
      {all.length > 1 ? ' 외 ' + (all.length - 1) : ''}
    </span>
  )
}
function Context({ info, select, roleView, subject }) {
  const { p, roles } = info
  const siblings = p.standardId
    ? k.procedures.filter((other) => other.id !== p.id && other.standardId === p.standardId)
    : []
  const items = subject ? roles.filter((t) => t.id === subject) : roles
  const [unfold, show] = useState(false)
  return (
    <div className="purpose63">
      {p.standardName && (
        <div className="standard63">
          <span>공통 표준</span>
          <div>
            <b>{p.standardName}</b>
            {siblings.map((other) => (
              <button key={other.id} onClick={() => select(other)}>
                {other.name}에서도 사용 <ChevronRight size={13} />
              </button>
            ))}
          </div>
        </div>
      )}
      {purposes(p).length > 1 && (
        <div>
          <span>수행 목적</span>
          <div className="allgoals63">
            {purposes(p).map((key) => (
              <span key={key} data-goal={key} className="a-goal">
                <i />
                {categories[key].name}
              </span>
            ))}
          </div>
        </div>
      )}
      {items.slice(0, unfold ? undefined : 2).map((t, i) => (
        <div key={t.id}>
          <span>{i ? '' : '대상과 역할'}</span>
          {t.status === 'candidate' ? (
            <div>
              {t.name} · {t.role} <em title={t.basis}>검토 후보</em>
            </div>
          ) : (
            <button title={t.name + '에 역할이 지정된 절차 보기'} onClick={() => roleView(t.id)}>
              {t.name} · {t.role}
              <ChevronRight size={13} />
            </button>
          )}
        </div>
      ))}
      {items.length > 2 && (
        <div>
          <span />
          <button onClick={() => show(!unfold)}>
            {unfold ? '접기' : '역할 ' + (items.length - 2) + '개 더 보기'}
          </button>
        </div>
      )}
      {p.sampleTargetId && (
        <div>
          <span>관리번호 예시</span>
          <div>{p.sampleTargetId}</div>
        </div>
      )}
    </div>
  )
}
export function GateProof({ edge, select, onClose }) {
  const nav = useK()
  const source = sourceOf(edge)
  const receipts = Object.values(nav.trialState)
    .filter((run) => run.handoffs?.length && run.plan.proc.id === edge.from)
    .flatMap((run) =>
      handoffsFor(run).filter(
        (h) =>
          h.ruleId === edge.id &&
          h.ruleVersion === edge.version &&
          h.fromVersion === edge.fromVersion &&
          h.toVersion === edge.toVersion,
      ),
    )
  return (
    <section className="a-proof">
      <div className="a-sub">
        <span>게시된 인계 조건 · v{edge.version}</span>
        <Icon label="조건 닫기" onClick={onClose}>
          <X size={16} />
        </Icon>
      </div>
      <strong>{edge.condition}</strong>
      <p>{edge.meaning}</p>
      <div className="a-gateSteps">
        <button onClick={() => nav.toGuide(edge.from, edge.job)}>
          <small>
            {nameOf(edge.from)} v{edge.fromVersion} · 판단 작업
          </small>
          <b>
            {source.job.no} {source.job.name}
          </b>
          <ChevronRight size={15} />
        </button>
        <button onClick={() => select(byId[edge.to])}>
          <small>조건이 맞으면 인계</small>
          <b>
            {nameOf(edge.to)} v{edge.toVersion}
          </b>
          <ChevronRight size={15} />
        </button>
      </div>
      {source.deps.length > 0 && (
        <details className="evidence63">
          <summary>판단에 필요한 작업 {source.deps.length}개</summary>
          {source.deps.map((d) => (
            <button key={d.id} onClick={() => nav.toGuide(edge.from, d.job.id)}>
              {d.job.no} {d.job.name} <ChevronRight size={13} />
            </button>
          ))}
          <p>{source.criterion}</p>
        </details>
      )}
      {receipts.map((h) => (
        <button key={h.id} className="a-link receipt63" onClick={nav.ledger}>
          <FlaskConical size={14} />
          {h.id} · {handoffLabel[h.status]} <ChevronRight size={13} />
        </button>
      ))}
      {edge.id === 'shift-incident' ? (
        <button className="a-link" onClick={() => nav.record('received')}>
          <History size={15} />
          접수 예시 · H-12 / INC-07
        </button>
      ) : (
        !receipts.length && <small>이 탭에 모의 인계 기록이 없습니다.</small>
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
  roleView,
  activeGoal,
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
          <Goal p={p} active={activeGoal} />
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
        {!chosenEdge && <Context {...{ info, select, subject, roleView }} />}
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
