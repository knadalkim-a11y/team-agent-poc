import { useEffect, useRef, useState, useLayoutEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  GitCompareArrows,
  Braces,
  Check,
  ChevronRight,
  ChevronDown,
  Circle,
  Clock3,
  History,
  FlaskConical,
  List,
  ListChecks,
  LockKeyhole,
  Play,
  RotateCcw,
  TriangleAlert,
  CircleCheckBig,
  RefreshCw,
} from 'lucide-react'
import { RunPurpose, EvidenceList, TrialHandoffs } from './trial63Panel'
import { CompareEquipment, ChangeNotice } from './reviewPanel'
import { TitleBar, useK } from './model/Kits'
import { bindings } from './model/model'
import { knowledge as k } from './knowledge.js'
import { jobTitle } from './evidence'
import {
  begin,
  decisionFor,
  prerequisiteFor,
  needsReason,
  handoffsFor,
  availableHandoffs,
  status,
  inputsFor,
  fill,
  formFor,
  rehearse,
  confirm,
  complete,
  statusName,
  amend,
  selectResult,
} from './simulation'

const labels = { outcome: '판정', note: '확인 내용', handoff: '인계 조건', reason: '인계 사유' }
const stateText = (state) => statusName[state.status]
const badge = (state) =>
  state.status === 'confirmed'
    ? 'ok'
    : state.status === 'failure' || state.stale
      ? 'warn'
      : state.hold.length
        ? 'quiet'
        : ''
const marks = {
  ready: Circle,
  confirmed: Check,
  failure: TriangleAlert,
  review: RefreshCw,
  pending: Clock3,
  blocked: LockKeyhole,
}

function Order({ run, summary, select }) {
  const list = useRef(null)
  useLayoutEffect(() => {
    const item = list.current?.querySelector('[aria-current]')
    if (item) {
      const bounds = list.current.getBoundingClientRect()
      const active = item.getBoundingClientRect()
      if (active.top < bounds.top + 20 || active.bottom > bounds.bottom - 32)
        list.current.scrollTop += active.top - bounds.top - bounds.height * 0.34
    }
  }, [run.current])
  return (
    <>
      <aside className="v-road">
        <header>
          <b>작업 순서</b>
          <span>
            {summary.completed} / {summary.all.length} 확정
          </span>
        </header>
        <progress value={summary.completed} max={summary.all.length} aria-label="확정한 작업 비율" />
        <div className="v-roadList" ref={list}>
          {run.plan.proc.stages.map((stage, s) => {
            const done = stage.jobs.filter((j) => summary.states.get(j.id).status === 'confirmed').length
            return (
              <section key={stage.id}>
                <h3>
                  <span>{String(s + 1).padStart(2, '0')}</span>
                  {stage.name}
                  <small>
                    {done}/{stage.jobs.length}
                  </small>
                </h3>
                {stage.jobs.map((j) => {
                  const step = summary.states.get(j.id)
                  const Mark = marks[step.status]
                  return (
                    <button
                      key={j.id}
                      aria-current={run.current === j.id ? 'step' : undefined}
                      className={'v-stepLink ' + step.status}
                      onClick={() => select(j.id)}
                    >
                      <Mark size={15} />
                      <span>{jobTitle(step.place)}</span>
                      {step.status === 'review' ||
                      step.status === 'failure' ||
                      step.status === 'pending' ? (
                        <small>{stateText(step)}</small>
                      ) : (
                        <span className="v-access">{stateText(step)}</span>
                      )}
                    </button>
                  )
                })}
              </section>
            )
          })}
        </div>
      </aside>
      <label className="v-compactPicker">
        <ListChecks size={18} />
        <select aria-label="수행할 작업 선택" value={run.current} onChange={(e) => select(e.target.value)}>
          {run.plan.proc.stages.map((s, i) => (
            <optgroup key={s.id} label={i + 1 + '단계 · ' + s.name}>
              {s.jobs.map((j) => {
                const step = summary.states.get(j.id)
                return (
                  <option key={j.id} value={j.id}>
                    {jobTitle(step.place)} · {stateText(step)}
                  </option>
                )
              })}
            </optgroup>
          ))}
        </select>
        <ChevronDown size={15} />
        <span>
          {summary.completed}/{summary.all.length}
        </span>
      </label>
    </>
  )
}
function Outcome({ row, api, plan }) {
  return (
    <div className="v-values">
      {Object.entries(row.outputs).map(([key, value]) => {
        const name = api?.outputs[key]?.name || labels[key] || key
        const edges = plan.bindings.filter((b) => b.from.job.id === row.jid && b.output === key)
        return (
          <div key={key}>
            <div>
              {name}
              {api && <code>{key}</code>}
            </div>
            <b>
              {String(value)} {api?.outputs[key]?.unit}
            </b>
            {!!edges.length && (
              <small>
                <ArrowRight size={13} /> {edges.map((b) => jobTitle(b.to)).join(', ')}
              </small>
            )}
          </div>
        )
      })}
    </div>
  )
}
function selectionSummary(row, rows) {
  if (!row.correctedFrom) return ''
  const before = rows.find((r) => r.attempt === row.correctedFrom)
  const label =
    row.selected == null ? '선택 중' : row.selected === before?.selected ? '같은 행 선택' : '선택 변경'
  return ' · ' + row.listAttempt + '차 목록 ' + label
}
function Earlier({ api, plan, rows, linked }) {
  if (!rows.length) return null
  return (
    <details className="v-earlier">
      <summary>
        <History size={15} />
        이전 시도 {rows.length}건 <ChevronDown size={15} />
      </summary>
      {[...rows].reverse().map((row) => (
        <div key={row.attempt} data-linked={row.attempt === linked} tabIndex={-1}>
          <h4>
            {row.attempt}차{selectionSummary(row, rows)} ·{' '}
            {row.error ? '조회 실패' : row.confirmed ? '확정' : '미확정'}
          </h4>
          {Object.entries(row.inputs).map(([key, value]) => {
            const src = row.sources[key]
            return (
              <div className="v-oldInput" key={key}>
                {api.inputs[key].name}
                <b>
                  {String(value)} {api?.outputs[key]?.unit}
                </b>
                {src && (
                  <span>
                    {jobTitle(plan.local.get(src.job))} · {src.attempt}차
                    {src.selected != null && ' · ' + (src.selected + 1) + '행'}
                  </span>
                )}
              </div>
            )
          })}
          {row.error ? <p>{row.error}</p> : <Outcome {...{ row, api, plan }} />}
        </div>
      ))}
    </details>
  )
}
function PlayTask({ run, summary, update, restart }) {
  const nav = useK()
  const { plan, current: jid } = run
  const step = summary.states.get(jid)
  const { place: p, row, hold, stale, status: state } = step
  const api = run.apis[p.job.api]
  const form = formFor(run, jid, summary)
  const gate = decisionFor(run, jid)
  const required = prerequisiteFor(summary, jid)
  const handoffs = [...availableHandoffs(run, summary), ...handoffsFor(run, summary)]
  const args = inputsFor(run, p, summary)
  const [error, report] = useState('')
  const [editing, edit] = useState(false)
  const [comparing, compare] = useState(false)
  const [receipt, link] = useState(null)
  const body = useRef(null)
  const response = useRef(null)
  const locked = run.done || run.archived
  const canEdit = !locked && !hold.length && (editing || !row || state === 'failure' || stale)
  const pending = state === 'pending'
  const accepted = state === 'confirmed'
  const first = summary.next?.place.job.id
  const prior = run.rows.filter((x) => x.jid === jid && x !== row)

  const warning = summary.review.find((s) => !s.hold.length)?.place || summary.review[0]?.place
  const equipment = summary.states.get('eq')
  const canCompare =
    !locked &&
    run.type !== 'preview' &&
    plan.proc.id === 'shift' &&
    plan.proc.version === 3 &&
    equipment?.status === 'confirmed' &&
    equipment.row.options &&
    summary.states.get('base')?.row?.confirmed
  const change = (fn) => {
    report('')
    try {
      update(fn())
      link(null)
      edit(false)
    } catch (e) {
      report(e.message)
    }
  }
  const select = (id, attempt) => {
    link(attempt && summary.latest.get(id)?.attempt !== attempt ? { id, attempt } : null)
    report('')
    edit(false)
    update({ ...run, current: id })
  }
  function set(patch) {
    report('')
    update(fill(run, jid, patch))
  }
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [jid])
  useLayoutEffect(() => {
    if (!receipt || receipt.id !== jid) return
    const historical = body.current?.querySelector('.v-earlier [data-linked=true]')
    if (!historical) return
    historical.closest('details').open = true
    historical.focus({ preventScroll: true })
    historical.scrollIntoView({ block: 'center' })
  }, [receipt, jid])
  useLayoutEffect(() => {
    if (!response.current || !body.current || editing || stale || !row || accepted) return
    const box = body.current.getBoundingClientRect()
    const rect = response.current.getBoundingClientRect()
    if (rect.bottom > box.bottom - 18)
      body.current.scrollTop += Math.min(rect.top - box.top - 70, rect.bottom - box.bottom + 22)
  }, [row, editing, stale, accepted])
  const read = (fail) => change(() => rehearse(run, jid, fail))
  const resultName = api ? '조회 결과' : '확인 기록'
  const actionLabel = api
    ? stale && step.moved.some((x) => x.reason === 'value')
      ? '바뀐 값으로 재조회'
      : row
        ? '다시 조회'
        : '모의 조회'
    : '판정 기록'
  const shortStep = (x) => (
    <button key={x.job.id} className="v-inline" onClick={() => select(x.job.id)}>
      {jobTitle(x)}
      <ChevronRight size={14} />
    </button>
  )
  return (
    <>
      <div className="v-playHead">
        <div>
          <div className="v-kicker">
            <FlaskConical size={16} />
            {run.id} · {run.type === 'preview' ? '초안' : '게시 ' + plan.proc.version + '판'}
            <i />
            {run.done ? '완료' : run.archived ? '기록 보관' : '모의 수행'}
            <RunPurpose {...{ run, update }} />
          </div>
          <h2>{plan.proc.name}</h2>
        </div>
        <div className="rv-headActions">
          <TrialHandoffs items={handoffs} {...{ run, update, select }} />
          {canCompare && (
            <button className="btn outline rv-compare" onClick={() => compare(true)}>
              <GitCompareArrows size={16} />
              설비 선택 비교
            </button>
          )}
          {warning && warning !== p && !locked ? (
            <button className="v-cautionBtn" onClick={() => select(warning.job.id)}>
              <RefreshCw size={15} />
              재검토 {summary.review.length}건 <ChevronRight size={15} />
            </button>
          ) : (
            !canCompare &&
            !handoffs.length && (
              <span className="v-memo">
                {locked
                  ? '이전 시도와 입력을 확인할 수 있습니다.'
                  : '합성 데이터로 연습합니다. 새로고침하면 초기화됩니다.'}
              </span>
            )
          )}
        </div>
      </div>
      {comparing && canCompare && (
        <CompareEquipment
          run={run}
          source={equipment}
          close={() => compare(false)}
          apply={(next) => {
            compare(false)
            change(() => next)
          }}
        />
      )}
      <div className="v-playLayout">
        <Order {...{ run, summary, select }} />
        <section className="v-live">
          <div className="v-liveBody" ref={body}>
            <div className="v-paper">
              {run.done && (
                <div className="v-notice good" role="status">
                  <CircleCheckBig size={18} />
                  <div>
                    <strong>모의 수행을 마쳤습니다.</strong> 작업 {summary.completed}개를 확정했습니다. 각
                    작업에서 사용한 값과 시도를 확인하세요.
                  </div>
                </div>
              )}
              {run.archived && !run.done && (
                <div className="v-notice">
                  <History size={17} />
                  이전 회차입니다. 변경 전 입력과 결과가 남아 있습니다.
                </div>
              )}
              <header className="v-taskHead">
                <div className="v-kicker">
                  {p.job.stageNo}단계
                  <i />
                  {p.job.stageName}
                </div>
                <h2>
                  {jobTitle(p)} <span className={'v-state ' + badge(step)}>{stateText(step)}</span>
                </h2>
                {p.job.description && p.job.description !== p.criterion && <p>{p.job.description}</p>}
                {api && (
                  <div className="v-opLine">
                    <Braces size={15} />
                    {api.name}{' '}
                    <code>
                      {api.method} {api.path}
                    </code>
                  </div>
                )}
              </header>
              {hold.length > 0 ? (
                <div className="v-notice warn">
                  <LockKeyhole size={18} />
                  <div>
                    <strong>선행 작업의 확정이 필요합니다.</strong>
                    {api && <div>{hold.map((x) => shortStep(x.from))}</div>}
                    {required && <div>먼저 {shortStep(required.place)} 결과를 확정하세요.</div>}
                  </div>
                </div>
              ) : (
                !editing && <ChangeNotice {...{ step, select }} />
              )}
              <EvidenceList {...{ run, summary, p, select }} />
              {api ? (
                <section className="v-playGroup">
                  <h3>
                    {hold.length && row ? '직전 요청 입력' : '요청 입력'} <span>{args.length}개</span>
                  </h3>
                  <div className="v-arguments">
                    {args.map((i) => {
                      // A retained result still points to the exact receipt it used.
                      const receipt = row && !editing && (!stale || hold.length) ? row.sources[i.key] : null
                      const origin = receipt || i.source
                      return (
                        <div key={i.key}>
                          <div>
                            {i.field.name}
                            <code>{i.key}</code>
                          </div>
                          <div>
                            {i.from ? (
                              <button
                                className="v-sourceLink"
                                onClick={() => select(i.from.job.id, origin?.attempt)}
                              >
                                {jobTitle(i.from)}
                                <ArrowUpRight size={14} />
                                <small>
                                  {origin
                                    ? origin.attempt +
                                      '차 · ' +
                                      i.output.name +
                                      (origin.selected != null ? ' · ' + (origin.selected + 1) + '행' : '')
                                    : '확정 대기'}
                                </small>
                              </button>
                            ) : (
                              <span>{bindings[i.ref.kind]}</span>
                            )}
                          </div>
                          <div>
                            {i.ref.kind === 'user' && canEdit ? (
                              <input
                                className="v-input"
                                aria-label={i.field.name}
                                maxLength="100"
                                value={i.value ?? ''}
                                onChange={(e) =>
                                  set({ inputs: { ...form.inputs, [i.key]: e.target.value } })
                                }
                              />
                            ) : (
                              <>
                                {stale &&
                                  !hold.length &&
                                  i.source &&
                                  String(row.inputs[i.key]) !== String(i.value) && (
                                    <del>{String(row.inputs[i.key])}</del>
                                  )}
                                <b>
                                  {String(
                                    (!canEdit && (!stale || hold.length)
                                      ? row?.inputs[i.key]
                                      : undefined) ??
                                      i.value ??
                                      '대기 중',
                                  )}
                                </b>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ) : canEdit ? (
                <section className="v-playGroup">
                  <h3>담당자 판정</h3>
                  <div role="group" aria-label="판정 결과" className="v-decide">
                    {['이상 없음', '조치 필요', '해당 없음'].map((t) => (
                      <button key={t} aria-pressed={form.outcome === t} onClick={() => set({ outcome: t })}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <label className="v-field">
                    확인 내용
                    <textarea
                      rows={3}
                      maxLength="350"
                      className="v-input"
                      value={form.note || ''}
                      onChange={(e) => set({ note: e.target.value })}
                      placeholder="확인한 내용이나 인계할 사항을 적어 주세요."
                    />
                  </label>
                  {gate && (
                    <div className="v-gate">
                      <h3>
                        업무 인계 조건 <span>선택 사항</span>
                      </h3>
                      <div>
                        <b>{gate.condition}</b>
                        <ArrowRight size={15} />
                        {k.procs[gate.to].name}
                      </div>
                      <p>{gate.meaning} 조건 충족을 확정하면 별도로 인계를 요청할 수 있습니다.</p>
                      <div className="v-decide" role="group" aria-label="인계 조건 확인">
                        {['해당', '해당 없음'].map((v) => (
                          <button
                            key={v}
                            aria-pressed={form.decision === v}
                            onClick={() => set({ decision: v === form.decision ? null : v })}
                          >
                            {v === '해당' ? '조건 충족' : '조건 미충족'}
                          </button>
                        ))}
                      </div>
                      {needsReason(form) && (
                        <label className="v-field">
                          인계 사유
                          <span id="t63-why">
                            ‘{form.outcome}’ 판정과 별도로 ‘{gate.condition}’ 조건을 충족한 이유가
                            필요합니다.
                          </span>
                          <textarea
                            aria-label="인계 사유"
                            aria-describedby="t63-why"
                            required
                            rows={2}
                            maxLength={350}
                            className="v-input"
                            value={form.reason || ''}
                            onChange={(e) => set({ reason: e.target.value })}
                            placeholder="인계가 필요한 근거를 적어 주세요."
                          />
                        </label>
                      )}
                    </div>
                  )}
                </section>
              ) : null}
              {row && (
                <section ref={response} className="v-playGroup v-response">
                  <h3>
                    {stale || editing ? '직전 ' + resultName : resultName}{' '}
                    <span>
                      {row.attempt}차{row.confirmed ? ' · 확정' : ''}
                      {selectionSummary(row, prior)}
                    </span>
                  </h3>
                  {row.options && pending && !locked && !editing && (
                    <fieldset className="v-selectResult">
                      <legend>다음 작업에 전달할 설비를 한 대 선택하세요.</legend>
                      {row.options.map((item, index) => (
                        <label key={index} className={row.selected === index ? 'picked' : ''}>
                          <input
                            type="radio"
                            name="v-equipment"
                            value={index}
                            checked={row.selected === index}
                            onChange={() => change(() => selectResult(run, jid, index))}
                          />
                          <b>{item.equipmentId}</b>
                          <span>{item.model}</span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {row.options && accepted && !locked && (
                    <button className="v-inline" onClick={() => change(() => amend(run, jid))}>
                      이 목록에서 선택 변경
                      <ChevronRight size={15} />
                    </button>
                  )}
                  {row.error ? (
                    <div className="v-notice warn" role="alert">
                      <TriangleAlert size={17} />
                      {row.error}
                    </div>
                  ) : row.options && row.selected == null ? null : (
                    <Outcome {...{ row, api, plan }} />
                  )}
                </section>
              )}
              <div className="v-checkText">
                <CircleCheckBig size={17} />
                <p>
                  <b>완료 기준</b>
                  {p.criterion}
                </p>
              </div>
              {api && !hold.length && !!p.deps.length && (
                <div className="v-deps">선행 작업 {p.deps.map(shortStep)}</div>
              )}
              {gate && row?.confirmed && !stale && !editing && (
                <div className="v-deps">
                  {gate.condition} <ArrowRight size={14} />
                  {k.procs[gate.to].name}
                  <button className="v-inline" onClick={() => nav.go(['home', plan.proc.id])}>
                    지도에서 인계 조건 보기
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
              <Earlier
                key={jid}
                rows={prior}
                linked={receipt?.id === jid ? receipt.attempt : null}
                {...{ api, plan }}
              />
            </div>
          </div>
          <footer className="v-act">
            {error && (
              <p role="alert" className="v-error">
                <TriangleAlert size={16} />
                {error}
              </p>
            )}
            {locked ? (
              <>
                <button className="btn outline" onClick={() => nav.ledger()}>
                  기록 목록
                </button>
                {run.done && !run.archived && (
                  <button className="btn primary" onClick={restart}>
                    <Play size={15} />새 회차 시작
                  </button>
                )}
              </>
            ) : hold.length ? (
              <button className="btn primary" onClick={() => select(required?.place.job.id || first)}>
                먼저 할 작업 <ArrowRight size={16} />
              </button>
            ) : canEdit ? (
              <>
                {editing && (
                  <button
                    className="btn outline"
                    onClick={() => {
                      edit(false)
                      report('')
                    }}
                  >
                    취소
                  </button>
                )}
                {api && (
                  <button className="btn outline" onClick={() => read(true)}>
                    실패 예시
                  </button>
                )}
                <button className="btn primary" onClick={() => read(false)}>
                  <Play size={15} />
                  {actionLabel}
                </button>
              </>
            ) : (
              <>
                {(accepted || pending) && (
                  <button
                    className="btn outline"
                    onClick={() => {
                      edit(true)
                      report('')
                      body.current.scrollTop = 0
                    }}
                  >
                    <RotateCcw size={15} />
                    {api ? '재조회' : '판정 수정'}
                  </button>
                )}
                {pending ? (
                  <button className="btn primary" onClick={() => change(() => confirm(run, jid))}>
                    <Check size={16} />
                    결과 확정
                  </button>
                ) : summary.canComplete ? (
                  <button
                    className="btn primary"
                    onClick={() => {
                      change(() => complete(run))
                      body.current.scrollTop = 0
                    }}
                  >
                    <Check size={16} />
                    수행 마치기
                  </button>
                ) : (
                  <button className="btn primary" onClick={() => select(first)}>
                    다음 작업
                    <ArrowRight size={16} />
                  </button>
                )}
              </>
            )}
          </footer>
        </section>
      </div>
    </>
  )
}

export default function Trial({ menu, id, type, saved, state, update, back }) {
  const nav = useK()
  const preview = type === 'preview'
  const plan = preview ? saved?.plan : k.history.published[id]
  const apis = preview ? saved?.apis : k.apis
  const previous = type.startsWith('T')
  const create = () =>
    plan && !previous
      ? begin(plan, apis, type, 1 + Math.max(0, ...Object.values(nav.trialState).map((x) => x.serial)))
      : null
  const [seed] = useState(() => state || create())
  const run = state || seed
  const outdated =
    preview && run && plan && (run.plan.signature || run.plan.hash) !== (plan.signature || plan.hash)
  const [keep, chooseKeep] = useState(false)
  useEffect(() => {
    if (!state && seed) update(seed)
  }, [seed, state])
  const restart = () => {
    if (plan) {
      chooseKeep(false)
      update(create(), true)
    } else nav.compose(id)
  }
  return (
    <div className="view v-page v-play">
      <TitleBar {...{ menu, back }} title="모의 수행">
        {run && !preview && !run.archived && (
          <button
            className="btn outline rv-openGuide"
            onClick={() => {
              nav.memory['guide-trial-' + run.plan.proc.id] = run.type
              nav.toGuide(run.plan.proc.id, run.current, true)
            }}
            aria-label="현재 작업 GSOP 읽기"
          >
            <BookOpenText size={15} />
            GSOP<span> 읽기</span>
          </button>
        )}
        <button className="btn outline rv-ledger" onClick={() => nav.ledger()} aria-label="기록 목록">
          <List size={15} />
          기록 목록
        </button>
      </TitleBar>
      {!run ? (
        <section className="v-empty">
          <h2>{previous ? '이 탭에 해당 회차가 없습니다.' : '모의 수행할 초안이 없습니다.'}</h2>
          <p>초안과 모의 수행 기록은 새로고침 전까지만 유지됩니다.</p>
          {previous ? (
            <button onClick={() => nav.ledger()}>기록 목록</button>
          ) : (
            <button onClick={() => nav.compose(id)}>절차 편집</button>
          )}
        </section>
      ) : outdated && !keep ? (
        <section className="v-empty">
          <h2>초안이 변경됐습니다.</h2>
          <p>
            {run.id} 회차는 변경 전 초안으로 시작했습니다. 새 회차를 시작해도 이전 회차는 목록에 남습니다.
          </p>
          <button onClick={() => chooseKeep(true)}>기존 회차 열기</button>
          <button onClick={restart}>수정한 초안으로 시작</button>
        </section>
      ) : (
        <PlayTask key={run.id} {...{ run, update, restart }} summary={status(run)} />
      )}
    </div>
  )
}
