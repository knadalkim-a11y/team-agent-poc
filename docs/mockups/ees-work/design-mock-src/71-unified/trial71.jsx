import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Play,
  Pause,
  Check,
  Hand,
  Info,
  ArrowLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  LoaderCircle,
  CircleDot,
  FlaskConical,
} from 'lucide-react'
import { Select, Field, Segment, Table, Warning, name, unit, summaryText } from './common.jsx'
import { Evidence } from '@app/connections/Panel.jsx'
import { promptFields, operations } from './linked.mjs'
import { ResultTable } from './results.jsx'
import { Typed } from './inspector.jsx'
import { scenarios, scenarioNames, workSentence, alignedName } from './work.mjs'
import { simulate, stopAt, snapshot, recall } from './progress.mjs'
import { Totals, RecipeBreakdown } from './guided.jsx'

const messages = {
  problem: '설정을 확인하세요',
  failure: '조회 실패',
  manual: '직접 수행할 차례입니다',
  issue: '확인이 필요한 결과가 있습니다',
  check: '담당자 확인이 필요합니다',
}
const statusOf = (s) =>
  s.skipped
    ? '조건에 맞지 않아 건너뜁니다.'
    : s.job.kind === 'manual'
      ? s.job.instructions || '직접 수행하고 완료 여부를 확인합니다.'
      : s.job.kind === 'work'
        ? workSentence(s)
        : summaryText(s)
const labelOf = (s) =>
  s.job.kind === 'manual'
    ? '직접 수행'
    : s.job.kind === 'linked'
      ? 'API ' +
        s.job.api_connections.length +
        '개' +
        (s.job.human_confirmation !== false ? ' · 확인' : '')
      : s.job.settings?.check
        ? '조회 · 확인'
        : '결과 처리'
const labelScenario = (key) => (key === 'fail' ? '조회 1건 실패' : scenarioNames[key])

function StepList({ steps, edit, pos = -1, decisions = {}, held }) {
  const active = useRef()
  useEffect(() => {
    const row = active.current
    if (!row) return
    const scroll = row.parentElement
    scroll.scrollTop = Math.max(0, row.offsetTop - scroll.clientHeight / 2 + row.offsetHeight / 2)
  }, [pos])
  return (
    <div className="w-runsteps" role="region" aria-label="실행 순서" tabIndex={0}>
      {steps.map((s, i) => {
        const on = pos === i
        const decision = decisions[s.job.id]
        const status = s.skipped
          ? '건너뜀'
          : held && i === steps.length - 1
            ? '보류'
            : decision?.verdict === 'follow'
              ? '후속 조치'
              : pos < 0
                ? labelOf(s)
                : on
                  ? '진행 중'
                  : i > pos
                    ? '대기'
                    : s.issues
                      ? '확인 기록'
                      : s.job.kind === 'manual'
                        ? '직접 완료'
                        : unit(s)
        const Tag = edit ? 'button' : 'div'
        return (
          <Tag
            key={s.job.id}
            className={'w-step' + (on ? ' active' : '')}
            ref={on ? active : null}
            {...(edit ? { onClick: () => edit(s), type: 'button' } : {})}
          >
            <span className="w-stepno">{s.number}</span>
            <span>
              <strong>{s.job.name || '이름 없는 작업'}</strong>
              {!on && (pos < 0 || i < pos) && (
                <small>
                  {s.problem || s.requests.some((q) => q.failed) ? s.problem || '조회 실패' : statusOf(s)}
                </small>
              )}
              {decision?.note && <small className="w-note">담당자 메모 · {decision.note}</small>}
            </span>
            <span className="w-aside">
              {status}
              {edit && <ChevronRight size={14} />}
            </span>
          </Tag>
        )
      })}
    </div>
  )
}
function Summary({ step: s }) {
  if (
    !s ||
    s.job.kind !== 'work' ||
    s.skipped ||
    s.problem ||
    (s.requests.some((r) => r.failed) && !s.rows.length)
  )
    return null
  return (
    <>
      <Totals item={s} />
      <RecipeBreakdown item={s} />
    </>
  )
}
function Issues({ item: s }) {
  const bad = s.rows.filter((r) => r.issue)
  if (!bad.length) return null
  return (
    <div className="w-issues">
      <AlertTriangle size={16} />
      <div>
        <strong>확인 필요 {bad.length}건</strong>
        <p>
          {bad
            .slice(0, 6)
            .map((r) => (r.vals[s.fields[0].key] ?? '대상 미상') + ' · ' + r.issue)
            .join(' / ')}
          {bad.length > 6 ? ' 외 ' + (bad.length - 6) + '건' : ''}
        </p>
        {s.job.skill === 'follow' && (
          <small>같은 LOT의 결과가 여러 건이거나 없으면 조치를 임의로 정하지 않습니다.</small>
        )}
        {s.job.skill === 'guidance' && (
          <small>지침과 담당 팀이 확인되기 전에는 현장 조치를 보류하세요.</small>
        )}
        {s.job.skill === 'care' && (
          <small>조회 실패나 범위 미확인은 이력 0건으로 계산하지 않습니다.</small>
        )}
      </div>
    </div>
  )
}
export function BusinessReport({ g, report, again }) {
  const steps = useMemo(() => recall(report), [report])
  const results = steps.filter((s) => s.job.kind !== 'manual' && !s.skipped && !s.problem)
  const [which, select] = useState('')
  const item = results.find((s) => s.job.id === which) || results.at(-1)
  const manual = steps.filter((s) => report.decisions[s.job.id])
  const ok = report.status === '완료'
  const failed = steps.some((s) => s.requests.some((q) => q.failed))
  return (
    <>
      <div className="g-runheader w-runtitle">
        {ok ? (
          <CheckCircle2 className="g-success" size={23} />
        ) : (
          <AlertTriangle className="w-amber" size={22} />
        )}
        <div>
          <h3>{ok ? '시험 실행 완료' : report.status}</h3>
          <small>
            {report.doc.name} · {labelScenario(report.scenario)} · 작업 {steps.length}개
            {report.retries ? ' · 실패 1건 재시도 성공' : ''}
          </small>
        </div>
        {results.length > 1 && (
          <Select
            label="작업별 실행 결과"
            value={item.job.id}
            options={results.map((s) => [s.job.id, name(s)])}
            onChange={select}
          />
        )}
      </div>
      {report.held && (
        <Warning>{steps.at(-1).number} 작업에서 멈췄습니다. 이후 작업은 수행하지 않았습니다.</Warning>
      )}
      {failed && <Warning>조회에 실패한 대상은 결과를 확인할 수 없습니다.</Warning>}
      {item && (
        <>
          <Summary step={item} />
          <Issues item={item} />
          {(!!item.rows.length || item.connections) && (
            <ResultTable key={item.job.id} item={item} compact />
          )}
        </>
      )}
      {manual.length > 0 && (
        <div className="w-decisions">
          {manual.map((s) => {
            const d = report.decisions[s.job.id]
            return (
              <div key={s.job.id}>
                <Hand size={15} />
                <div>
                  <b>
                    {name(s)} ·{' '}
                    {d.verdict === 'hold'
                      ? '보류'
                      : d.verdict === 'follow'
                        ? '후속 조치 필요'
                        : s.job.kind === 'manual'
                          ? '직접 수행 완료'
                          : '결과 확인'}
                  </b>
                  {d.note && <p>{d.note}</p>}
                </div>
              </div>
            )
          })}
        </div>
      )}
      <details className="g-runlog w-reportlog" open={!item}>
        <summary>작업별 실행 내역 · {steps.length}개</summary>
        <StepList steps={steps} pos={steps.length} decisions={report.decisions} held={report.held} />
        <small>
          모의 데이터 · 조회 {report.calls + report.retries}회{report.retries ? ' (재시도 포함)' : ''} ·
          이 탭에서만 기록됩니다.
        </small>
      </details>
      <div className="g-dialogfoot">
        {again ? (
          <button className="btn" onClick={again}>
            <RefreshCw size={14} />
            다시 설정
          </button>
        ) : (
          <button className="btn" onClick={() => g.show('runs')}>
            <ArrowLeft size={14} />
            시험 기록
          </button>
        )}
        <span className="grow" />
        <button className="btn primary" onClick={g.close}>
          {again ? '편집으로 돌아가기' : '확인'}
        </button>
      </div>
    </>
  )
}
export function BusinessTrial({ g }) {
  const { doc, catalog } = g
  const [inputs, setInputs] = useState({}),
    [scenario, choose] = useState('normal'),
    [retryKey, retried] = useState('')
  const [pos, progress] = useState(-1),
    [paused, pause] = useState(false),
    [decisions, record] = useState({})
  const [report, result] = useState(null),
    [verdict, decide] = useState('done'),
    [note, write] = useState('')
  const idle = pos < 0
  const bindings = useMemo(
    () => ({ ...inputs, __scenario: scenario === 'fail' ? 'normal' : scenario }),
    [inputs, scenario],
  )
  const prepared = useMemo(() => simulate(doc, catalog, bindings), [doc, catalog, bindings])
  const testRequest = prepared.steps.findLast((s) => s.calls)?.requests.at(-1)
  const fail = !idle && scenario === 'fail' && !retryKey ? testRequest?.key || '' : ''
  const plan = useMemo(
    () => (fail ? simulate(doc, catalog, bindings, fail) : prepared),
    [doc, catalog, bindings, prepared, fail],
  )
  const steps = plan.steps
  const s = steps[pos]
  const reason = stopAt(s)
  const manual = reason === 'manual'
  const failed = reason === 'failure'
  const problem = reason === 'problem'
  const target = manual ? s.input : s
  const header = useRef()
  const ops = operations(catalog, doc.system)
  const prompts = g.plan.steps.flatMap((x) =>
    x.job.kind === 'linked'
      ? promptFields(x.job, ops).map((p) => ({ ...p, x }))
      : (x.api?.inputs || [])
          .filter((p) => x.job.args[p.key]?.from === 'prompt')
          .map((p) => ({ x, p, id: x.job.id + '|' + p.key })),
  )
  const scenariosList = scenarios(g.plan)
  if (testRequest) scenariosList.push(['fail', labelScenario('fail')])
  function finish(list, held) {
    const saved = snapshot({
      doc,
      catalog,
      bindings,
      fail,
      scenario,
      plan,
      position: pos,
      decisions: list,
      retryKey,
      held,
    })
    g.addRun(saved)
    result(saved)
  }
  function advance(held = false) {
    const next = reason
      ? { ...decisions, [s.job.id]: { note: note.trim(), verdict: held ? 'hold' : verdict } }
      : decisions
    if (held || pos === steps.length - 1) {
      finish(next, held)
      return
    }
    record(next)
    progress(pos + 1)
    decide('done')
    write('')
  }
  useEffect(() => {
    if (report || paused || idle || reason) return
    const timer = setTimeout(() => advance(), s.skipped ? 80 : Math.min(760, 290 + s.calls * 70))
    return () => clearTimeout(timer)
  }, [report, paused, pos, reason, plan])
  useEffect(() => {
    if (!header.current) return
    const box = header.current.closest('.sheetContent')
    if (box) box.scrollTop = 0
  }, [pos, report])
  function edit(item) {
    g.close()
    g.pick(item.job.id)
  }
  function again() {
    result(null)
    record({})
    progress(-1)
    retried('')
    pause(false)
    decide('done')
    write('')
  }
  if (report) return <BusinessReport report={report} g={g} again={again} />
  const manualCount = steps.filter((x) => x.job.kind === 'manual').length
  return (
    <>
      <div className="g-runheader w-runtitle" ref={header}>
        <FlaskConical size={21} className="w-blue" />
        <div>
          <h3>{doc.name || '이름 없는 절차'}</h3>
          <small>
            {doc.system} · {doc.category} · API·결과 처리 {steps.length - manualCount}개 · 직접 수행{' '}
            {manualCount}개
          </small>
        </div>
        {idle && scenariosList.length > 1 && (
          <div className="w-scenario">
            <small>시험 상황</small>
            <Select label="시험 상황" options={scenariosList} value={scenario} onChange={choose} />
          </div>
        )}
        {!idle && (
          <span className="w-runpos">
            {Math.min(pos + 1, steps.length)} / {steps.length}
          </span>
        )}
      </div>
      {idle && prompts.length > 0 && (
        <div className="n-prompts">
          {prompts.map(({ x, p, id }) => (
            <Field key={id} title={x.number + ' · ' + p.label}>
              <Typed
                type={p.type}
                value={inputs[id] ?? x.job.args?.[p.key]?.value ?? ''}
                label={'실행 입력 ' + p.label}
                set={(v) => {
                  setInputs({ ...inputs, [id]: v })
                  choose('normal')
                }}
              />
            </Field>
          ))}
        </div>
      )}
      {idle ? (
        <>
          <div className="w-preamble">
            <b>실행 순서</b>
            <small>작업을 누르면 설정을 수정할 수 있습니다.</small>
          </div>
          <StepList steps={steps} edit={edit} />
          {steps.some((x) => alignedName(x.job)) && (
            <Warning>
              작업 이름과 다른 조건이 있습니다. 다음 설정값으로 실행합니다.{' '}
              {steps
                .filter((x) => alignedName(x.job))
                .map((x) => x.number + ' ' + alignedName(x.job))
                .join(' / ')}
            </Warning>
          )}
          {plan.problem ? (
            <Warning>{plan.problem}</Warning>
          ) : scenario !== 'normal' ? (
            <p className="g-help">
              <Info size={15} />‘{labelScenario(scenario)}’ 상황으로 시험합니다. 설정 원본은 유지됩니다.
            </p>
          ) : manualCount === steps.length ? (
            <p className="g-help">
              <Info size={15} />
              지금은 모든 작업을 직접 수행합니다. 작업을 선택해 API를 연결할 수 있습니다.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <progress className="g-progress" aria-label="시험 실행 진행률" max={steps.length} value={pos} />
          {!reason && <StepList steps={steps} pos={pos} decisions={decisions} />}
          <div className={'w-stage' + (reason ? ' review' : '')}>
            <div className="w-actiontitle" role="status">
              {failed || reason === 'issue' || problem ? (
                <AlertTriangle size={18} className="w-amber" />
              ) : manual ? (
                <Hand size={19} />
              ) : reason || paused ? (
                <CircleDot size={18} />
              ) : (
                <LoaderCircle className="g-rot" size={18} />
              )}
              <b>{paused ? '일시 정지' : messages[reason] || '진행 중'}</b>
              {!reason && <span>{name(s)}</span>}
            </div>
            {reason && (
              <>
                <h3>{name(s)}</h3>
                {manual && (
                  <>
                    <p>{s.job.instructions || '직접 작업을 마친 뒤 완료 여부를 기록해 주세요.'}</p>
                    {s.job.criteria && <small>완료 기준 · {s.job.criteria}</small>}
                  </>
                )}
                {reason === 'check' && s.job.confirmation_notes && <p>{s.job.confirmation_notes}</p>}
                {reason === 'check' && s.job.criteria && <p>완료 기준 · {s.job.criteria}</p>}
                {failed && (
                  <p>
                    조회 1건이 실패했습니다. 성공한 결과는 유지하고 실패한 조회만 다시 시도할 수 있습니다.
                  </p>
                )}
                {problem && <p>{s.problem}</p>}
                {target && !target.problem && (
                  <>
                    {manual && <b className="w-subhead">참고할 결과 · {name(target)}</b>}
                    <Issues item={target} />
                    <Summary step={target} />
                    {target.connections ? (
                      <Evidence results={target.connections} />
                    ) : (
                      !!target.rows.length && (
                        <Table fields={target.fields} rows={target.rows} label="확인할 결과" />
                      )
                    )}
                  </>
                )}
                {manual && (
                  <Field title="처리 결과">
                    <Segment
                      label="처리 결과"
                      value={verdict}
                      set={decide}
                      options={{ done: '검토 완료', follow: '후속 조치 필요' }}
                    />
                  </Field>
                )}
                {!failed && !problem && (
                  <Field
                    title="담당자 메모"
                    extra={
                      <small>
                        {reason === 'issue' || verdict === 'follow' || s.job.confirmation_note_required
                          ? '계속할 때 필요'
                          : '선택'}
                      </small>
                    }
                  >
                    <input
                      className="g-input"
                      aria-label="담당자 메모"
                      value={note}
                      onChange={(e) => write(e.target.value)}
                      placeholder={
                        reason === 'issue'
                          ? '확인한 내용과 후속 조치를 기록하세요.'
                          : '확인한 내용을 적어 주세요.'
                      }
                    />
                  </Field>
                )}
                {reason === 'issue' && (
                  <small>
                    계속해도 미확인 값은 그대로 남습니다. 지금 판단하기 어렵다면 보류로 기록하세요.
                  </small>
                )}
              </>
            )}
          </div>
        </>
      )}
      <p className="g-help w-no-live">
        <Info size={15} />
        예시 데이터로만 시험합니다. 실제 조회, 설비 변경, 알림 발송은 없습니다.
      </p>
      <div className="g-dialogfoot w-runfoot">
        <button className="btn" onClick={g.close}>
          {idle ? '취소' : '실행 중단'}
        </button>
        <span className="grow" />
        {idle ? (
          plan.problem ? (
            <button className="btn primary" onClick={g.fix}>
              설정 확인
            </button>
          ) : (
            <button
              className="btn primary"
              disabled={steps.some((step) => step.pending)}
              onClick={() => progress(0)}
            >
              <Play fill="currentColor" size={14} />
              모의 실행 시작
            </button>
          )
        ) : reason ? (
          <>
            <button className="btn" onClick={() => advance(true)}>
              보류로 기록
            </button>
            {failed ? (
              <button className="btn primary" onClick={() => retried(fail)}>
                <RefreshCw size={14} />
                실패 1건 재시도
              </button>
            ) : problem ? (
              <button className="btn primary" onClick={() => edit(s)}>
                설정 확인
              </button>
            ) : (
              <button
                className="btn primary"
                disabled={
                  (reason === 'issue' || verdict === 'follow' || s.job.confirmation_note_required) &&
                  !note.trim()
                }
                onClick={() => advance()}
              >
                <Check size={15} />
                {manual ? '작업 완료' : '확인 후 계속'}
              </button>
            )}
          </>
        ) : (
          <button className="btn" onClick={() => pause(!paused)}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? '계속 실행' : '일시 정지'}
          </button>
        )}
      </div>
    </>
  )
}
