import { reviewBrief } from '../review103/brief.js'
import { BriefResults, CompletedHandover } from '../review103/Brief.jsx'
import { fromRun } from '../review103/result.js'
import { Transfer99 } from '../../shared/Inputs99.jsx'
import { useCriteriaCapture } from '../simulation/Capture.jsx'
import { useMemo, useRef, useState, useLayoutEffect, useEffect } from 'react'
import {
  CheckCircle2,
  CircleAlert,
  Play,
  FlaskConical,
  ChevronDown,
  History,
  RotateCcw,
  GitBranch,
  LoaderCircle,
  CircleDot,
  ClipboardCheck,
} from 'lucide-react'
import { ReviewButton } from '../../shared/dataflow/Inspector.jsx'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { PanelHeading } from '../../shared/PanelSections.jsx'
import { RunTarget } from '../../shared/RunTarget.jsx'
import { RunRequests, RunDecision, RunParameters, ScopeInputs } from './RunControls.jsx'
import { wholePlan, stepPlan, wholePick } from '../../domain/execution/procedureRun.js'
import {
  callsForRun,
  emptyLabel,
  preparedValues,
  validateScope,
  openPlan,
} from '../../domain/execution/scope.js'

import { readableValue, issueLabel } from '../../domain/dataflow/wires.js'
import { RunProgress } from '../../shared/dataflow/Progress.jsx'

function callInput(call) {
  const first = call?.requests?.[0]
  if (!first) return ''
  const refs = Object.keys(first.source_rows || {})
  const key = refs[0]
  if (!key) return ''
  const field = call.input_labels?.[key] || key
  const inputs = call.requests.flatMap((q) => [q.values[key]].flat())
  const value = inputs.length === 1 ? readableValue(key + ' ' + field, inputs[0]) : inputs.length + '건'
  return value ? field + ' ' + value + (refs.length > 1 ? ' 외 ' + (refs.length - 1) + '개' : '') : ''
}

function RunOrigin({ job, first }) {
  return (
    <div className="origin89">
      <span>
        <CircleDot size={16} aria-hidden />
        {first ? '시작 작업' : '현재 작업'}
      </span>
      <strong>
        {job.no} {job.title}
      </strong>
    </div>
  )
}

function RunDetails({ packet, plan, unit, helper, handover }) {
  const r = packet.run
  const calls = callsForRun(r)
  const history = r.path.receipts
  const hidden =
    packet.waiting &&
    r.definition.nodes?.[r.path.current]?.review_hidden &&
    calls.at(-1)?.key !== r.path.current
  const last = helper || hidden ? null : calls.at(-1)
  const incoming = callInput(last)
  const waiting = r.status === 'open'
  // A read may already have returned while its first receipt awaits a person.
  const reviewing = waiting && packet.waiting && plan.list.find((j) => j.key === r.path.current)
  const count = calls.reduce((v, c) => v + c.requests.length, 0)
  const route = history
    .filter((e) => e.via !== 'next' && e.via !== 'end' && e.caption && e.caption !== '성공')
    .at(-1)
  const row = last?.items?.[0]?.row
  const shown =
    row &&
    Object.entries(row)
      .filter(([k, v]) => readableValue(k + ' ' + (last.field_labels[k] || ''), v))
      .slice(0, 2)
  const cancelled = r.status === 'cancelled'
  const caution = r.outcome.state === 'incomplete' || cancelled
  const status = cancelled
    ? '수행 취소'
    : waiting
      ? packet.waiting
        ? '담당자 확인 대기'
        : packet.ready
          ? '수행 대기'
          : packet.inputKey || packet.files?.length
            ? '입력 대기'
            : '마무리 대기'
      : r.outcome.state === 'incomplete'
        ? r.outcome.label
        : packet.trial
          ? '시험 완료'
          : '수행 완료'
  const RunSymbol = waiting ? ClipboardCheck : caution ? CircleAlert : CheckCircle2
  return (
    <>
      {!helper && (
        <div
          role="status"
          className={'summary89 ' + (caution ? 'warning89' : waiting ? 'running89' : 'finished89')}
        >
          <div>
            <RunSymbol size={17} aria-hidden />
            <strong>{status}</strong>
            <small>
              {packet.trial ? '시험 · 기록 안 함' : waiting ? '실제 수행 중' : '실행 기록에 저장'}
            </small>
          </div>
          {route && (
            <span className="route89">
              <GitBranch size={14} aria-hidden />
              {route.caption}
              {route.to
                ? ' · ' +
                  (plan.list.find((j) => j.key === route.to)?.no || '') +
                  ' ' +
                  r.definition.nodes[route.to].name
                : ''}
            </span>
          )}
          {r.outcome.reason && (
            <span>
              {r.outcome.reason}
              {r.outcome.recovered ? ' · ' + r.outcome.recovered : ''}
            </span>
          )}
        </div>
      )}
      {r.status === 'completed' && <CompletedHandover r={r} trial={packet.trial} />}
      {handover && (
        <BriefResults
          brief={handover}
          inspectAll={(e) => unit.inspectData(e)}
          inspect={(e, v) => unit.inspectData(e, { job: v.job, id: v.id })}
        />
      )}
      {!helper && !hidden && <Transfer99 calls={calls} />}
      {last && !last.requests?.some((q) => q.transfer99) && (
        <div className="latest89">
          <div className="line84">
            <b>
              {incoming && <span className="incoming89">{incoming} → </span>}
              {last.name}
            </b>
            <small>
              {issueLabel(last.status)
                ? issueLabel(last.status)
                : last.status === 'skipped'
                  ? '호출 생략'
                  : last.received > last.count
                    ? last.received + '건 중 ' + last.count + '건 선별'
                    : last.count + '건'}
            </small>
          </div>
          {last.count === 1 &&
            shown?.map(([key, v]) => (
              <div className="pair89" key={key}>
                <span>{last.field_labels[key] || key}</span>
                <strong>{emptyLabel(v)}</strong>
              </div>
            ))}
          {last.count > 1 && (
            <p>
              {last.requests.length > 1 ? last.requests.length + '회 조회 · ' : ''}
              {Object.values(last.field_labels).slice(0, 3).join(' · ')}
            </p>
          )}
          {!last.count && (
            <p>
              {issueLabel(last.status)
                ? '온전한 응답을 확인할 수 없습니다.'
                : last.status === 'skipped'
                  ? '전달할 값이 없어 생략했습니다.'
                  : last.received > 0
                    ? '선별 조건에 맞는 결과가 없습니다.'
                    : '조건에 맞는 결과가 없습니다.'}
            </p>
          )}
        </div>
      )}
      {!helper && (history.length > 0 || last) && (
        <div className="review90">
          {last && <ReviewButton unit={unit} count={count} />}
          <details className="details89" key={r.revision}>
            <summary>
              <span>실행 경로</span>
              <small>작업 {history.length + (reviewing ? 1 : 0)}개</small>
              <ChevronDown size={16} aria-hidden />
            </summary>
            <ol>
              {history.map((e, i) => {
                const j = plan.list.find((j) => j.key === e.job_id)
                const d = r.jobs[e.job_id]?.timeline?.at(-1)
                return (
                  <li key={e.job_id + '-' + i}>
                    <b>
                      {j?.no} {r.definition.nodes[e.job_id]?.name}
                    </b>
                    <span>{d?.label || e.caption}</span>
                    {d?.note && <p>{d.note}</p>}
                  </li>
                )
              })}
              {reviewing && (
                <li>
                  <b>
                    {reviewing.no} {r.definition.nodes[reviewing.key].name}
                  </b>
                  <span>담당자 확인 대기</span>
                </li>
              )}
            </ol>
            {last && (
              <div className="results85">
                <RunRequests rows={calls} def={r.definition} />
              </div>
            )}
          </details>
        </div>
      )}
    </>
  )
}

export function ProcedureRunPanel({ proc, unit }) {
  const { record } = useWork()
  const { p, packet, busy, motion, live } = unit
  const r = packet?.run
  const trial = !!packet?.trial
  const ongoing = r?.status === 'open'
  const closed = r && !ongoing
  const base = useMemo(
    () => (r && r.version !== proc.version ? openPlan(r.definition, unit.ops) : p),
    [p, r?.version, proc.version],
  )
  const plan = useMemo(() => wholePlan(base), [base])
  const key = packet?.inputKey || (!packet ? plan.unit.entry : '')
  const part = useMemo(() => stepPlan(plan, key), [key, plan])
  const [values, set] = useState(() => preparedValues(plan, unit.draft99, r?.inputs))
  const [issue, report] = useState('')
  const [slot, setSlot] = useState(null)
  const [cancel, ask] = useState(false)
  const scroll = useRef(null),
    head = useRef(null),
    current = useRef(null)
  const waiting = packet?.waiting
  const files = !!packet?.files?.length
  const [factory, setFactory] = useState(r?.factory_id || live?.factory_id || '')
  const forPlant = unit.base.definition.execution_scope === 'factory'
  const external = plan.calls.some((c) => !c.op.local)
  const invalid =
    !r && !unit.base.canStart && !forPlant
      ? '이 시스템의 수행 권한이 필요합니다.'
      : !r && forPlant && !factory
        ? '수행할 공장을 선택하세요.'
        : key
          ? validateScope(part, values)
          : ''
  const first = stepPlan(plan, plan.unit.entry)
  const locked = (!packet && !!live) || (ongoing && !r.can_write)
  const pending = useRef(false)
  const update = (k, v) => {
    report('')
    unit.prepare99(k, v)
    set((old) => ({ ...old, [k]: v }))
  }
  function reset() {
    ask(false)
    report('')
    set({
      ...first.values,
      ...Object.fromEntries(
        first.fields.filter((f) => Object.hasOwn(values, f.id)).map((f) => [f.id, values[f.id]]),
      ),
    })
    unit.leaveTrial()
  }
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
    const handle = requestAnimationFrame(() => {
      if (!scroll.current || !scroll.current.getClientRects().length) return
      if (!waiting) head.current?.focus({ preventScroll: true })
      if (ongoing && current.current) {
        if (waiting && scroll.current.querySelector('.evidence103')) {
          scroll.current.scrollTop = 0
          return
        }
        const body = scroll.current.getBoundingClientRect()
        const panel = current.current.getBoundingClientRect()
        if (body.height < 375 && waiting) {
          const fields = scroll.current.querySelector('.decide84 .field84')
          if (fields) scroll.current.scrollTop += fields.getBoundingClientRect().top - body.top - 42
        } else if (panel.bottom > body.bottom)
          scroll.current.scrollTop = Math.max(
            0,
            Math.min(panel.top - body.top - 10, panel.bottom - body.bottom + 10),
          )
      }
    })
    return () => cancelAnimationFrame(handle)
  }, [r?.revision, r?.id, key, unit.runPosition])
  async function send(test, extra = {}) {
    if (busy || pending.current) return
    const follow = ongoing
    const step = follow ? part : first
    const error = !extra.decision && !extra.cancel && step.job ? validateScope(step, values) : ''
    if (error) {
      report(error)
      return
    }
    report('')
    pending.current = true
    try {
      const result = await unit.send({
        trial: test,
        factory_id: factory,
        pick: wholePick(base),
        version: follow ? r.version : proc.version,
        prepared99: unit.draft99,
        inputs: Object.fromEntries(step.fields.map((f) => [f.id, values[f.id]])),
        ...(follow ? { run_id: r.id, revision: r.revision } : {}),
        ...extra,
      })
      if (result) set(preparedValues(plan, unit.draft99, result.run.inputs))
      ask(false)
    } catch (e) {
      report(e.message || '입력을 다시 확인하세요.')
    } finally {
      pending.current = false
    }
  }
  const brief =
    !motion && waiting && r?.status === 'open' && reviewBrief(unit.p, r.path.current, { run: r })
  const helper = brief?.info
  const handover = brief || null
  const view = { pick: unit.target, plan: part, values, update, blocked: busy, readOnly: false }
  const leave = trial ? reset : unit.close
  const startBtns = (
    <div className="buttons84">
      <button type="button" className="submit84" disabled={busy || !!invalid} onClick={() => send(true)}>
        <FlaskConical size={16} />
        시험 실행
      </button>
      <button
        type="button"
        className="submit84 blue84"
        disabled={busy || locked || !!invalid}
        onClick={() => send(false)}
      >
        <Play size={16} />
        실제 수행
      </button>
    </div>
  )
  const captureCriteria = useCriteriaCapture(proc, unit, base, wholePick(base))
  if (captureCriteria.panel) return captureCriteria.panel
  return (
    <aside
      className="wb76 wb77 unitPanel84 inspector85 execution85 whole89"
      onClickCapture={unit.guardRunClick}
      data-scope84="all"
      data-handover103={handover ? 'yes' : undefined}
      data-phase={motion ? 'running' : waiting ? 'confirm' : r ? 'receipt' : 'prepare'}
      aria-label="실행 패널"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          if (cancel) ask(false)
          else unit.close()
        }
      }}
    >
      <PanelHeading
        type={helper ? 'review' : 'stage'}
        tag={helper ? '담당자 확인 대기' : '전체 실행'}
        meta={
          helper
            ? trial
              ? external
                ? '시험 · 실제 API 호출'
                : '시험 · 기록 안 함'
              : '전체 실행 · 수행 중'
            : '게시 ' +
              (r?.version || proc.version) +
              '판 · ' +
              (base.stages.some((t) => t.loose100)
                ? '작업 ' + base.steps.length + '개'
                : base.stages.length + '단계')
        }
        title={
          helper
            ? unit.p.byId.get(r.path.current)?.no + ' ' + r.definition.nodes[r.path.current].name
            : r?.definition.name || proc.name
        }
        headRef={head}
        disabled={busy}
        close={unit.close}
        closeLabel="실행 패널 닫기"
      />
      {!motion && !packet && forPlant && (
        <label className="plant86">
          수행 공장
          <select value={factory} disabled={busy || !!live} onChange={(e) => setFactory(e.target.value)}>
            <option value="">공장 선택</option>
            {unit.base.factories.map((f) => (
              <option value={f.id} key={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {motion && (
        <RunTarget
          run={motion.run}
          fields={plan.fields}
          values={motion.run.inputs}
          trial={motion.trial}
        />
      )}
      {!motion && r && <RunTarget run={r} fields={plan.fields} values={r.inputs} trial={trial} />}
      <div ref={scroll} className="unitScroll84" aria-busy={busy && !motion}>
        {motion && <RunProgress unit={unit} />}
        {!motion && r && (
          <RunDetails packet={packet} plan={plan} unit={unit} helper={helper} handover={handover} />
        )}
        {!motion && !waiting && captureCriteria.button}
        {!motion && key && part.job && (
          <div ref={current} className="inputPart89">
            <RunOrigin job={part.job} first={!packet} />
            {(part.fields.length > 0 || part.constants.length > 0) && (
              <fieldset className="form84" disabled={busy}>
                <RunParameters {...view} />
              </fieldset>
            )}
            {!part.fields.length && !part.constants.length && (
              <p className="plain89">
                {!part.calls.length ? '담당자가 직접 확인하는 작업입니다.' : '별도 입력 없이 조회합니다.'}
              </p>
            )}
            {r && (
              <p className="plain89">앞서 받은 결과를 사용합니다. 완료한 API는 다시 호출하지 않습니다.</p>
            )}
          </div>
        )}
        {!motion && !r && (
          <div className="summaryStart89">
            <GitBranch size={17} aria-hidden />
            <div>
              <b>
                {plan.calls.length
                  ? '연결된 API를 순서대로 조회합니다.'
                  : '담당자의 확인에 따라 진행합니다.'}
              </b>
              <span>
                {plan.calls.length
                  ? '조건에 맞는 경로로 진행하고, 입력이나 담당자 확인이 필요하면 멈춥니다.'
                  : '각 작업에서 판정과 메모를 남길 수 있습니다.'}
              </span>
            </div>
          </div>
        )}
        {!motion && files && (
          <div ref={current}>
            <ScopeInputs
              people={unit.base.people}
              key={r.id + r.path.current}
              {...{ packet, plan, busy, slot }}
              submit={(obj) => send(trial, obj)}
            />
          </div>
        )}
        {!motion && waiting && (
          <div ref={current}>
            <RunDecision
              handover={handover}
              hasEvidence={!!helper}
              headingAbove={!!helper}
              packet={packet}
              submit={(obj) => send(trial, obj)}
              busy={busy}
              slot={busy || cancel ? null : slot}
              drafts={unit.decisionDrafts}
            />
          </div>
        )}
        {!motion && waiting && !cancel && captureCriteria.button}
        {helper && !cancel && (
          <div className="extra103">
            <details>
              <summary>실행 경로 · 완료한 작업 {r.path.receipts.length}개</summary>
              {r.path.receipts.map((e, i) => (
                <p key={e.job_id + '-' + i}>
                  {i + 1}. {r.definition.nodes[e.job_id]?.name} · {e.caption || '완료'}
                </p>
              ))}
            </details>
          </div>
        )}
        {!motion && ongoing && !trial && !cancel && r.can_write && (
          <button type="button" className="stop86" disabled={busy} onClick={() => ask(true)}>
            수행 취소
          </button>
        )}
      </div>
      <footer className="unitFoot84">
        {(issue || packet?.issue) && (
          <p className="footError84" role="alert">
            <CircleAlert size={15} />
            {issue || packet?.issue}
          </p>
        )}
        {busy ? (
          <div key="processing93" className="spin89 during93">
            <span>
              {motion
                ? motion.trial
                  ? '시험 결과는 실행 기록에 남지 않습니다.'
                  : '실제 수행 상태는 실행 기록과 별개로 즉시 반영됩니다.'
                : '상태를 확인하고 있습니다.'}
            </span>
          </div>
        ) : cancel ? (
          <>
            <p>진행 중인 수행을 취소하고 기록을 남길까요?</p>
            <div className="buttons84">
              <button
                type="button"
                className="submit84 danger84"
                onClick={() => send(false, { cancel: true })}
              >
                취소 기록
              </button>
              <button type="button" className="submit84" onClick={() => ask(false)}>
                계속 수행
              </button>
            </div>
          </>
        ) : !r ? (
          <>
            <p>
              {invalid ||
                (external
                  ? '시험도 연결된 사내 API를 호출합니다. 실제 수행만 실행 기록에 남습니다.'
                  : plan.calls.length
                    ? '내장 API를 사용합니다. 실제 수행만 실행 기록에 남습니다.'
                    : '실제 수행만 실행 기록에 남습니다.')}
            </p>
            {startBtns}
          </>
        ) : closed ? (
          <>
            <p>
              {trial
                ? '시험은 기록에 남지 않습니다. 실제 수행은 처음부터 시작합니다.'
                : r.status === 'cancelled'
                  ? '취소된 수행을 실행 기록에 남겼습니다.'
                  : '실행 기록에서 결과를 다시 볼 수 있습니다.'}
            </p>
            <div className="buttons84">
              <button type="button" className="submit84" onClick={reset}>
                <RotateCcw size={15} />
                입력으로
              </button>
              {trial ? (
                <button
                  type="button"
                  className="submit84 blue84"
                  disabled={!!live || (!unit.base.canStart && !forPlant)}
                  onClick={() => send(false)}
                >
                  <Play size={16} />
                  실제 수행
                </button>
              ) : (
                <button type="button" className="submit84 blue84" onClick={() => record(r.id)}>
                  <History size={16} />
                  실행 기록
                </button>
              )}
            </div>
          </>
        ) : waiting || files ? (
          <div key="confirm93" className="decideFoot86" ref={setSlot}>
            <button type="button" className="submit84" onClick={leave}>
              {trial ? '시험 종료' : '나중에 이어서'}
            </button>
          </div>
        ) : (
          <>
            {invalid && <p>{invalid}</p>}
            <div className="buttons84">
              <button type="button" className="submit84" onClick={leave}>
                {trial ? '시험 종료' : '나중에 이어서'}
              </button>
              <button
                type="button"
                disabled={!!invalid || locked}
                className="submit84 blue84"
                onClick={() => send(trial)}
              >
                {key ? (trial ? '시험 계속' : '계속 수행') : '수행 마치기'}
              </button>
            </div>
          </>
        )}
      </footer>
    </aside>
  )
}
