import { useMemo, useState } from 'react'
import {
  Braces,
  Network,
  ChevronRight,
  ScanSearch,
  Play,
  Eye,
  ArrowRight,
  Database,
  Unlink2,
  Layers3,
  ClipboardCheck,
  UserRound,
} from 'lucide-react'
import { Modal } from './model/common'
import { useK } from './model/Kits'
import { knowledge as k, address } from './knowledge.js'
import { fieldImpact, otherVersions, traceCalls, planVersion, jobTitle, origins } from './evidence.js'
import { actionFor, actionNames, topicAt, meaning, portAddress } from './semantics.js'
import { bindings } from './model/model.js'
import { categories } from './model/plant.js'

export function StartTrial({ proc }) {
  const nav = useK()
  return (
    <button className="btn primary v-try" onClick={() => nav.trial(proc.id)}>
      <Play size={14} />
      <span>{nav.isActive(proc.id) ? '이어 하기' : '모의 수행'}</span>
    </button>
  )
}
export function Connections({ place }) {
  const nav = useK()
  return (
    <button className="bText v-evidence" onClick={() => nav.explain(place)}>
      <ScanSearch size={16} />
      연결 근거
    </button>
  )
}
export function ManualRule({ place, select }) {
  return (
    <div className="v-rule">
      <strong>
        <ClipboardCheck size={16} />
        완료 기준
      </strong>
      <p>{place.criterion}</p>
      {place.deps.length > 0 && (
        <p>
          선행 작업{' '}
          {place.deps.map((p) => (
            <button key={p.id} onClick={() => select(p)}>
              {jobTitle(p)}
            </button>
          ))}
        </p>
      )}
    </div>
  )
}
export function DraftActions() {
  const nav = useK()
  return (
    <button className="text" onClick={() => nav.compose('draft', 'attach')}>
      절차에서 사용
    </button>
  )
}
export function LocationRule({ place }) {
  const nav = useK()
  return (
    <div className="v-ruleLine">
      <span>
        게시 {place.proc.version}판 · API {place.apiVersion}판
      </span>
      <button onClick={() => nav.openMap(place)}>
        <Network size={15} />
        관계 지도
      </button>
      <Connections place={place} />
    </div>
  )
}

function Signal({ children, tone = 'blue', icon: Mark = ScanSearch }) {
  return (
    <span className={'v-signal ' + tone}>
      <Mark size={15} />
      {children}
    </span>
  )
}
function DisplayPort({ place, port, direction }) {
  const api = k.apis[place.job.api]
  const f = api[direction + 's'][port]
  const add = portAddress(place.job.api, direction, port)
  const name = direction === 'output' ? add.resultPath + '.' + add.path : add.location + ' · ' + add.wire
  return (
    <span className="v-port">
      <strong>{f.name}</strong>
      <code>{name}</code>
    </span>
  )
}
function EvidenceLink({ place, field, side = 'output' }) {
  const nav = useK()
  return (
    <button className="v-portBox" onClick={() => nav.toGuide(place.proc.id, place.job.id)}>
      <span>{jobTitle(place)}</span>
      <DisplayPort {...{ place, port: field, direction: side }} />
    </button>
  )
}

export function Explanation({ place, close }) {
  const nav = useK()
  const calls = traceCalls(place)
  const [tab, setTab] = useState('plan')
  const { job, proc, inputs, consumers, tid } = place
  const subject = topicAt(place)
  const mode = actionNames[actionFor(place)]
  const api = k.apis[job.api]
  return (
    <Modal title="연결 근거" className="v-modal v-explain" close={close}>
      <header>
        <small>
          {planVersion(place)}
          <ChevronRight size={14} />
          {job.stageName}
        </small>
        <h2>{jobTitle(place)}</h2>
      </header>
      <nav className="v-subtabs" aria-label="관계 근거">
        {[
          ['plan', '게시 설정'],
          ['run', '실행 기록'],
          ['meaning', '업무 의미'],
        ].map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="v-sections">
        {tab === 'plan' && (
          <>
            {api ? (
              <div className="v-split">
                <span>
                  <Braces size={17} />
                  {api.name} · {api.version}판
                </span>
                <button onClick={() => nav.tool(job.api, 'impact', proc.id, job.id)}>
                  필드별 영향 분석
                  <ChevronRight size={14} />
                </button>
              </div>
            ) : (
              <Signal icon={UserRound}>담당자가 직접 확인하는 작업</Signal>
            )}
            {place.requirements.length > 0 && (
              <section>
                <h3>시작하려면</h3>
                {place.requirements.map(({ from, evidence }) => (
                  <button
                    className="v-linkRow"
                    key={from.id}
                    onClick={() => nav.toGuide(proc.id, from.job.id)}
                  >
                    <b>{jobTitle(from)}</b>
                    <span>
                      {evidence
                        .map(
                          (e) =>
                            ({
                              definition: '별도 지정',
                              inherited: '단계에서 상속',
                              binding: '결과 확정 필요',
                            })[e.source],
                        )
                        .filter((n, i, l) => l.indexOf(n) === i)
                        .join(' · ')}
                    </span>
                    <ChevronRight size={14} />
                  </button>
                ))}
              </section>
            )}
            {api && (
              <section>
                <h3>이 작업에 들어오는 값</h3>
                {inputs.map((i) => (
                  <div className="v-pair" key={i.key}>
                    {i.from ? (
                      <EvidenceLink place={i.from} field={i.ref.key} />
                    ) : (
                      <span className="v-none">
                        {bindings[i.ref.kind]} <code>{String(i.ref.value ?? '')}</code>
                      </span>
                    )}
                    <ArrowRight size={18} />
                    <DisplayPort place={place} port={i.key} direction="input" />
                  </div>
                ))}
              </section>
            )}
            {api && (
              <section>
                <h3>결과가 쓰이는 곳</h3>
                {consumers.length ? (
                  consumers.map((t) => (
                    <div className="v-pair" key={t.to.id + t.input}>
                      <DisplayPort place={place} port={t.key} direction="output" />
                      <ArrowRight size={18} />
                      <EvidenceLink
                        place={k.byProc[proc.id].find((p) => p.job.id === t.to.id)}
                        field={t.input}
                        side="input"
                      />
                    </div>
                  ))
                ) : (
                  <p>다른 작업에 자동으로 전달하도록 설정한 항목이 없습니다.</p>
                )}
              </section>
            )}
            <section>
              <h3>완료 기준</h3>
              <p>{place.criterion}</p>
            </section>
            <details>
              <summary>원본 위치와 식별자</summary>
              <code>
                {place.id} · {place.hash}
              </code>
              {api && (
                <code>
                  {address.api(job.api, api)} · {api.method} {api.path}
                </code>
              )}
            </details>
          </>
        )}
        {tab === 'run' &&
          (calls.length ? (
            <>
              <p>수신 작업이 실행될 때 기록한 입력을 기준으로 표시합니다.</p>
              {calls.map(({ run, call }) => (
                <section key={call.key}>
                  <div className="v-split">
                    <b>
                      {run.id} · {call.attempt}차 · {call.time}
                    </b>
                    <button onClick={() => nav.history(run.id, call.id, call.attempt)}>
                      시도 상세
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  {origins(run, call).map((t) => (
                    <p key={t.input.key}>
                      {t.input.field.name} <code>{t.value}</code> ·{' '}
                      {t.origin ? jobTitle(t.source) + ' ' + t.origin.attempt + '차' : bindings[t.kind]}
                    </p>
                  ))}
                  {call.consumers.map((c) => (
                    <button
                      className="v-linkRow"
                      key={c.target + c.name}
                      onClick={() => nav.history(run.id, ...c.target.split('/'))}
                    >
                      <code>{call.outputs[c.source]}</code>
                      <span>{run.byKey.get(c.target).job.name}에 사용</span>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </section>
              ))}
            </>
          ) : (
            <section>
              <h3>확인할 시도가 없습니다</h3>
              <p>
                이 작업의 입력을 확인할 수 있는 예시 기록이 없습니다. 모의 수행은 실행 기록에서 따로 볼 수
                있습니다.
              </p>
            </section>
          ))}
        {tab === 'meaning' && (
          <>
            <div className="v-triad">
              <div>
                <small>목적</small>
                <b>{categories[proc.category].name}</b>
              </div>
              <div>
                <small>행위</small>
                <b>{mode}</b>
              </div>
              <div>
                <small>관리 시스템</small>
                <b>{proc.system}</b>
              </div>
            </div>
            {subject && (
              <section>
                <h3>대상과 역할</h3>
                <button className="v-linkRow" onClick={() => nav.subject(subject.id, proc.id)}>
                  <b>
                    {subject.name} · {subject.role}
                  </b>
                  <span>{subject.status === 'candidate' ? '검토 후보' : '지정됨'}</span>
                  <ChevronRight size={15} />
                </button>
                <p>{subject.basis}</p>
              </section>
            )}
            {tid && (
              <section>
                <h3>
                  {api.service} · {api.name}
                </h3>
                <p>
                  {k.tasks[tid].base
                    ? '같은 API를 쓰는 작업도 절차마다 입력과 완료 기준이 다를 수 있습니다.'
                    : '별도 판정 기준을 사용하는 작업입니다.'}
                </p>
                <p>{place.criterion}</p>
              </section>
            )}
            {api && (
              <section>
                <h3>필드의 의미와 적용 범위</h3>
                {['input', 'output'].flatMap((side) =>
                  Object.keys(api[side + 's']).map((key) => {
                    const info = meaning(job.api, side, key)
                    return (
                      <div className="v-pair" key={side + key}>
                        <code>{key}</code>
                        <ArrowRight size={14} />
                        <span>{info ? info.name + ' · ' + info.scope : '의미 미지정'}</span>
                      </div>
                    )
                  }),
                )}
              </section>
            )}
          </>
        )}
      </div>
      <footer>
        <button className="btn outline" onClick={() => nav.model(proc.id, job.id)}>
          <Layers3 size={16} />
          지식 모델
        </button>
        <button className="btn primary" onClick={close}>
          닫기
        </button>
      </footer>
    </Modal>
  )
}

function Bound({ row: link, actual }) {
  const nav = useK()
  const { from, to, output, input } = link
  const matches = actual.filter((t) => t.source === from && t.target === to && t.input.key === input)
  return (
    <div className="v-impactRow">
      <button onClick={() => nav.openMap(from)} className="v-source">
        <span>
          {from.proc.name} <small>게시 {from.proc.version}판</small>
        </span>
        <small className="v-stageHint">{from.job.stageName}</small>
        <b>{jobTitle(from)}</b>
        <code>{output}</code>
      </button>
      <div className="v-track">
        <ArrowRight size={18} />
      </div>
      <button onClick={() => nav.toGuide(to.proc.id, to.job.id)} className="v-receiver">
        <span>{k.apis[to.job.api].name}</span>
        <small className="v-stageHint">{to.job.stageName}</small>
        <b>{jobTitle(to)}</b>
        <code>{input}</code>
      </button>
      <div className="v-receipts">
        {matches.length ? (
          matches.map((t) => (
            <button
              key={t.receiver.key}
              onClick={() => nav.history(t.run.id, t.receiver.id, t.receiver.attempt)}
            >
              <span>
                {t.run.id} · 원천 {t.origin.attempt}차
              </span>
              <b>
                {String(t.value)}
                <ChevronRight size={14} />
              </b>
            </button>
          ))
        ) : (
          <span>실행 근거 없음</span>
        )}
      </div>
    </div>
  )
}

export function ImpactTab({ entry, place, openTab }) {
  const nav = useK()
  const fields = Object.keys(entry.outputs)
  const pickFirst = fields.includes('alarmCode')
    ? 'alarmCode'
    : fields.find((f) => entry.uses.some((x) => x.consumers.some((t) => t.key === f))) || fields[0]
  const [key, choose] = useState(nav.memory.fields?.[entry.id] || pickFirst)
  const [limit, more] = useState(6)
  const data = useMemo(() => fieldImpact(entry.id, key), [entry.id, key])
  function pick(k) {
    nav.memory.fields ??= {}
    nav.memory.fields[entry.id] = k
    choose(k)
    more(6)
  }
  if (!data) return <p>응답 항목이 없는 API입니다.</p>
  const { op, field, info, direct, actual, follow, read, uses, unbound } = data
  return (
    <section className="v-impact">
      <div className="v-fieldPicker">
        <span>결과 항목</span>
        {fields.length < 5 ? (
          fields.map((f) => (
            <button key={f} aria-pressed={key === f} onClick={() => pick(f)}>
              {op.outputs[f].name}
            </button>
          ))
        ) : (
          <select aria-label="결과 항목" value={key} onChange={(e) => pick(e.target.value)}>
            {fields.map((f) => (
              <option key={f} value={f}>
                {op.outputs[f].name} · {f}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="v-fieldTitle">
        <span>
          <Database size={20} />
        </span>
        <div>
          <h3>
            {field.name} <code>{key}</code>
          </h3>
          <p>
            {info ? info.subject + ' · ' + info.scope : '의미와 적용 범위 미지정'}
            <i /> {field.type}
          </p>
        </div>
        <button onClick={() => openTab('fields')}>
          명세 보기
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="v-impactHead">
        <h4>
          입력으로 연결한 작업 <b>{direct.length}</b>
        </h4>
        <span>
          API 사용 {uses.length}곳 · 수신 기록 {actual.length}건
        </span>
      </div>
      {direct.length ? (
        <div className="v-bound">
          {direct.slice(0, limit).map((t) => (
            <Bound key={t.from.id + t.to.id + t.input} row={t} actual={actual} />
          ))}
          {limit < direct.length && (
            <button className="v-more" onClick={() => more(limit + 12)}>
              연결 더 보기 · {limit} / {direct.length}
            </button>
          )}
        </div>
      ) : (
        <p className="v-empty">
          <Unlink2 size={16} />이 항목을 다른 작업의 입력으로 설정한 곳이 없습니다.
        </p>
      )}
      {!!read.length && (
        <section className="v-review">
          <div>
            <Signal tone="amber" icon={Eye}>
              사람이 검토할 후보 {read.length}곳
            </Signal>
            <span>자동 입력에서 제외</span>
          </div>
          {read.map((r) => (
            <button key={r.place.id} onClick={() => nav.toGuide(r.pid, r.jid)}>
              <div>
                <b>
                  {r.place.proc.name} · {jobTitle(r.place)}
                </b>
                <p>{r.basis}</p>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
      {follow.length > 0 && (
        <details>
          <summary>이어지는 작업 {follow.length}곳 · 간접 영향 검토</summary>
          <p>수신 작업의 다른 결과가 사용됩니다. 선택한 값이 그대로 전달됐다고 볼 수 없습니다.</p>
          {follow.slice(0, limit).map((t) => (
            <button
              className="v-linkRow"
              key={t.place.id}
              onClick={() => nav.toGuide(t.place.proc.id, t.place.job.id)}
            >
              <b>
                {t.place.proc.name} · {jobTitle(t.place)}
              </b>
              <code>{t.key}</code>
              <ChevronRight size={14} />
            </button>
          ))}
          {limit < follow.length && (
            <button className="v-more" onClick={() => more(limit + 12)}>
              다음 작업 더 보기
            </button>
          )}
        </details>
      )}
      <Coverage api={entry.id} output={key} />
      {unbound.length > 0 && (
        <details>
          <summary>API를 사용하지만 이 결과를 자동 전달하지 않는 곳 {unbound.length}곳</summary>
          {unbound.slice(0, limit).map((p) => (
            <button
              className="v-linkRow"
              key={p.id}
              onClick={() => nav.tool(entry.id, 'uses', p.proc.id, p.job.id)}
            >
              <b>{p.proc.name}</b>
              <span>{jobTitle(p)}</span>
              <ChevronRight size={14} />
            </button>
          ))}
          {limit < unbound.length && (
            <button className="v-more" onClick={() => more(limit + 12)}>
              사용처 더 보기
            </button>
          )}
        </details>
      )}
    </section>
  )
}

function Coverage({ api, output }) {
  const nav = useK()
  const { saved, trial, booked, history } = otherVersions(api, output, nav.savedPlans, nav.trialState)
  const label = (links) => (links.length ? '입력 연결 ' + links.length + '개' : '자동 연결 없음')
  return (
    <details className="v-coverage">
      <summary>
        초안 {saved.length} · 예약 예시 {booked.length} · 이전 게시본 {history.length} · 모의 수행{' '}
        {trial.length}
      </summary>
      <p>같은 API 판을 참조한 항목입니다. 현재 게시본의 입력 연결 수와 구분합니다.</p>
      {saved.map(({ plan, links }) => (
        <button
          key={plan.proc.id}
          className="v-linkRow"
          onClick={() => nav.compose(plan.proc.id, links[0]?.to.job.id)}
        >
          <b>초안 · {plan.proc.name}</b>
          <span>{label(links)}</span>
          <ChevronRight size={14} />
        </button>
      ))}
      {booked.map(({ id, plan, links, when }) => (
        <div key={id} className="v-examplePlan">
          <b>
            예약 예시 {id} · {when}
          </b>
          <span>
            {plan.proc.name} {plan.proc.version}판 · {label(links)}
          </span>
        </div>
      ))}
      {history.map(({ run, plan, links }) => (
        <button key={run.id} className="v-linkRow" onClick={() => nav.history(run.id, 'action', 1)}>
          <b>
            {run.id} · {plan.proc.name} {plan.proc.version}판
          </b>
          <span>{label(links)} · 당시 기록</span>
          <ChevronRight size={14} />
        </button>
      ))}
      {trial.map(({ run, links, received }) => (
        <button
          key={run.id}
          className="v-linkRow"
          onClick={() => nav.reopen(run.plan.proc.id, run.archived ? run.id : run.type)}
        >
          <b>
            {run.id} · {run.plan.proc.name}
          </b>
          <span>
            {label(links)} · 모의 입력 {received.length}건
          </span>
          <ChevronRight size={14} />
        </button>
      ))}
    </details>
  )
}
