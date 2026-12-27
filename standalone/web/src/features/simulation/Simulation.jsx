import { useLayoutEffect, useMemo, useState, useRef } from 'react'
import {
  CircleCheck,
  CircleAlert,
  CircleHelp,
  GitBranch,
  Cable,
  Plus,
  ArrowRight,
  MousePointer2,
  RefreshCw,
  Undo2,
  ShieldCheck,
  Archive,
  ChevronDown,
} from 'lucide-react'
import { CriteriaEditor, criterionCondition, ScopeHint, checkInputsOnly } from './CriteriaEditor.jsx'
import {
  comparisonCache,
  coverageText,
  criterionSections,
  decisionLabel,
} from '../../domain/simulation/criteria.js'
import { useFlow } from '../../shared/FlowContext.jsx'
import { InlineStatus } from '../../shared/InlineStatus.jsx'
import { ScenarioEvidence } from './Inspect.jsx'
import {
  projectScenario,
  stepName,
  verdictNames,
  scenarioBoard,
  matchesToWait,
} from '../../domain/simulation/scenario.js'

function Status({ value, full = true, desc }) {
  if (value === 'off') return <span className="off96">{desc || '검증 제외'}</span>
  const Icon = value === 'match' ? CircleCheck : value === 'miss' ? CircleAlert : CircleHelp
  return (
    <span className="verdict95" data-tone={value}>
      <Icon size={15} aria-hidden />
      {full && (desc || verdictNames[value])}
    </span>
  )
}
function routeFix(p) {
  const j = p.byId.get('lookup'),
    route = j?.node.route
  if (!route || route.mode !== 'branch' || route.connection_id !== 'state') return null
  const rule = route.rules?.find((r) => r.field === 'state' && r.op === 'eq' && r.to === 'collect')
  if (!rule || !['이상', '비정상'].includes(rule.value)) return null
  return rule.value
}
function inputFix(p) {
  const input = p.byId.get('collect')?.calls.find((c) => c.l.id === 'alarm')?.l.inputs.eq_id?.result
  return input &&
    input.job_id === 'lookup' &&
    input.connection_id === 'state' &&
    input.mode === 'one' &&
    p.byId
      .get('lookup')
      ?.calls.find((c) => c.l.id === 'state')
      ?.fields.some((f) => f.key === 'eqId') &&
    ['eqId', 'state'].includes(input.field)
    ? input.field
    : null
}
function TryChanges({ p, change, rerun, edit, caseId }) {
  const rule = routeFix(p),
    input = inputFix(p)
  const set = (key, value) => {
    change((next) => {
      if (key === 'rule') {
        const r = next.nodes.lookup.route.rules.find(
          (r) => r.field === 'state' && r.op === 'eq' && r.to === 'collect',
        )
        r.value = value
        r.caption = '가동 상태 = ' + value
      } else {
        next.nodes.collect.api_connections.find((c) => c.id === 'alarm').inputs.eq_id.result.field = value
      }
    })
    rerun(caseId, true)
  }
  return (
    <section className="try95" aria-label="초안 수정">
      <div className="row95">
        <h4>초안 수정</h4>
        <span>수정 즉시 재검증</span>
      </div>
      {rule && (
        <label>
          <GitBranch size={15} />
          알람 조회 조건
          <select value={rule} onChange={(e) => set('rule', e.target.value)} aria-label="알람 조회 조건">
            <option value="이상">상태 = 이상</option>
            <option value="비정상">상태 = 비정상</option>
          </select>
        </label>
      )}
      {input && (
        <label>
          <Cable size={15} />
          전달할 설비 ID
          <select
            value={input}
            onChange={(e) => set('input', e.target.value)}
            aria-label="알람 조회에 전달할 값"
          >
            <option value="eqId">1.1 설비 ID</option>
            <option value="state">1.1 가동 상태</option>
          </select>
        </label>
      )}
      {!rule && !input && (
        <button className="link95" onClick={() => edit(p.steps[0]?.key)}>
          편집기에서 조건 확인
        </button>
      )}
      <p className="help95">
        {rule === '이상' && input === 'eqId'
          ? '조건을 바꾸면 초안에 반영됩니다. 게시본은 유지됩니다.'
          : '초안에만 반영됩니다. 게시한 절차는 그대로입니다.'}
      </p>
    </section>
  )
}

function Matrix({ result }) {
  return (
    <div className="matrix96" aria-label="항목별 검증">
      {Object.entries(criterionSections).map(([key, name]) => {
        const rec = result.details[key]
        return (
          <div key={key}>
            <span>{key === 'data' && checkInputsOnly(result.spec) ? 'API 입력값' : name}</span>
            <Status value={rec.verdict} desc={rec.verdict === 'off' ? rec.reason : undefined} />
          </div>
        )
      })}
    </div>
  )
}
function shortStatus(result) {
  if (result.verdict !== 'match') return undefined
  if (matchesToWait(result)) return '대기까지 일치'
  const details = result.details
  if (
    details.path.verdict === 'match' &&
    details.data.verdict === 'off' &&
    details.human.verdict === 'off'
  )
    return '경로 일치'
  return Object.values(details).some((d) => d.verdict === 'off' && d.reason === '선택 안 함')
    ? '선택 항목 일치'
    : undefined
}
function criterionLabel(spec) {
  return spec.builtin ? spec.promise : spec.pick.kind !== 'all' ? spec.scope : spec.promise
}
function CriteriaSummary({ spec, p, now }) {
  if (spec.builtin)
    return (
      <p>
        {
          {
            alert: 'EQ-0007의 알람 E104로 ‘센서 연결 확인’을 찾습니다.',
            normal: '정상이면 알람 조회를 건너뜁니다.',
            empty: '조회 결과가 없으면 현장에서 직접 확인합니다.',
            fail: '조회에 실패하면 현장에서 직접 확인합니다.',
          }[spec.id]
        }
      </p>
    )
  return (
    <>
      <p>{criterionCondition(spec)}</p>
      <ScopeHint spec={spec} />
      {spec.groups.data && spec.data.some((d) => d.each) && (
        <p>{spec.data.find((d) => d.each)?.label}별로 한 번씩 전달합니다.</p>
      )}
      {spec.human.some((h) => h.decision) && (
        <p className="assumption96">
          {spec.human
            .filter((h) => h.decision)
            .map(
              (h) => stepName(p, h.job) + ' · ' + decisionLabel(p.byId.get(h.job), h.decision) + ' 가정',
            )
            .join(' / ')}
        </p>
      )}
      {!!spec.require.length && <p>필수 · {spec.names?.[spec.require[0]]}</p>}
      {!!spec.forbid.length && <p>생략 · {spec.names?.[spec.forbid[0]]}</p>}
    </>
  )
}

export default function Simulation({
  p,
  saved,
  checks,
  change,
  selected,
  inspect,
  close,
  onTrace,
  advanced,
  edit,
  undo,
  past,
  dirty,
  initial,
}) {
  const { phone, openPanel } = useFlow()
  const { cases, built, persist, loading, error, reload } = checks
  const [which, pick] = useState(initial.id || '')
  const [expanded, expand] = useState(false)
  const [writing, lock] = useState(false)
  const compare = useMemo(() => comparisonCache(), [])
  const [assume, setAssume] = useState({})
  const [revision, bump] = useState(0)
  const [editing, compose] = useState(false)
  const [receipt, confirm] = useState(null)
  const [practice, changedHere] = useState(false)
  const [prior, note] = useState(initial.notice || '')
  const [failure, fail] = useState('')
  const published = useMemo(() => projectScenario(saved?.published, p.ops), [saved?.published, p.ops])
  const compared = useMemo(
    () =>
      cases.map((spec) => ({
        spec,
        now: compare(p, spec, assume[spec.id]),
        then: published ? compare(published, spec, assume[spec.id]) : null,
      })),
    [cases, p, published, assume, compare],
  )
  const firstIssue =
    compared.find((c) => c.now.verdict === 'miss') || compared.find((c) => c.now.verdict === 'unknown')
  const current = compared.find((c) => c.spec.id === which) || firstIssue || compared[0]
  const now = current?.now,
    spec = current?.spec,
    then = current?.then
  const decision = assume[spec?.id] || ''
  const stage = p.stages.find((s) => s.key === selected?.key)
  const inspectKey =
    stage?.steps.find((s) => now?.trace.steps.some((t) => t.key === s.key))?.key ||
    stage?.steps[0]?.key ||
    selected?.key
  const focused = p.byId.has(inspectKey) ? inspectKey : null
  const active =
    focused || (p.byId.has(now?.at) ? now.at : null) || now?.trace.steps[0]?.key || p.steps[0]?.key
  const board = useMemo(
    () =>
      now
        ? { ...scenarioBoard(p, now, active, revision), inspectingScenario: !!focused || editing }
        : { status: 'ready', jobs: {}, answers: {}, summary: '검증할 상황 선택' },
    [p, now, active, revision, focused, editing],
  )
  useLayoutEffect(() => {
    onTrace(board)
  }, [board, onTrace])
  const rerun = (id, changed = false) => {
    pick(id)
    expand(false)
    inspect(null)
    confirm(null)
    compose(false)
    bump((n) => n + 1)
    if (changed) changedHere(true)
    note(changed ? '초안을 변경하고 다시 비교했습니다.' : '')
    fail('')
  }
  const drop = async () => {
    if (writing) return
    lock(true)
    try {
      await persist(spec, { archive: true })
      rerun(cases.find((c) => c.id !== spec.id)?.id || '')
      note('이 기준을 보관 처리했습니다.')
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  const open = (key) => inspect({ key, linkId: now.at === key ? now.api : '' })
  const missing = now?.verdict !== 'match'
  const exampleInputs =
    built &&
    (spec?.id === 'alert' ||
      (spec?.pick?.kind === 'all' &&
        spec.path?.some((s) => s.job === 'collect') &&
        spec.path?.some((s) => s.job === 'lookup')))
  const canUndo = practice && exampleInputs && past.length > 0
  const last = p.byId.get(now?.trace.waiting)
  const graph = useRef(null)
  const scroll = useRef(null)
  useLayoutEffect(() => {
    const el = graph.current?.closest('.inlineBody83')
    if (el) el.scrollTop = 0
    const target = scroll.current?.querySelector('[aria-pressed=true]')
    if (target) scroll.current.scrollTop = Math.max(0, target.offsetTop - 40)
  }, [spec?.id, revision, focused, editing])
  const retest = (options) => {
    try {
      advanced(options ? { ...spec, decisions: options } : spec, decision)
    } catch {
      fail('저장한 시험 범위를 찾지 못했습니다. 기준 추가로 새 상황을 시험하세요.')
    }
  }
  const partialCount = compared.filter((c) => matchesToWait(c.now)).length
  const verdictCounts = Object.entries(verdictNames)
    .map(([k, label]) => [k, label, compared.filter((c) => c.now.verdict === k).length])
    .filter((x) => x[2] > 0)
  if (editing && spec && !spec.builtin)
    return (
      <CriteriaEditor
        p={p}
        editing
        initial={spec}
        cancel={() => {
          compose(false)
          inspect(null)
        }}
        save={async (next, reason) => {
          await persist(next, { reason })
          rerun(next.id)
          note('검증 기준을 수정했습니다.')
        }}
      />
    )
  if (focused && now)
    return (
      <ScenarioEvidence
        p={p}
        result={now}
        focus={{ ...selected, key: focused }}
        back={() => inspect(null)}
        choose={inspect}
        edit={edit}
      />
    )
  return (
    <InlineStatus
      title="시뮬레이션"
      tag="외부 호출 없음"
      close={close}
      footer={
        <div className="checksFooter95 check96">
          {failure && (
            <p role="alert" className="error96">
              {failure}
            </p>
          )}
          {now ? (
            <>
              <button type="button" onClick={() => retest()}>
                이 조건으로 시험
              </button>
              <button
                className="primary95"
                type="button"
                onClick={() => {
                  rerun(spec.id)
                  reload()
                  note('초안과 최신 기준을 다시 비교합니다.')
                }}
              >
                <RefreshCw size={15} />
                다시 비교
              </button>
            </>
          ) : (
            <>
              <button onClick={close}>편집으로</button>
              <button type="button" className="primary95" onClick={() => advanced()}>
                시험 실행
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="sim95 sim96" ref={graph}>
        {error ? (
          <div className="empty96">
            <p role="alert">{error}</p>
            <button type="button" onClick={() => reload()}>
              다시 불러오기
            </button>
          </div>
        ) : loading && !now ? (
          <p role="status">저장한 기준을 확인하고 있습니다.</p>
        ) : !now ? (
          <div className="empty96">
            <ShieldCheck size={23} />
            <h3>처음에는 한 번 시험해 보세요</h3>
            <p>시험 결과에서 다음에도 지킬 작업과 전달값을 고르면 이 절차의 검증 기준이 됩니다.</p>
            <p>절차를 고친 뒤 시뮬레이션을 열면 같은 상황으로 다시 확인합니다.</p>
          </div>
        ) : (
          <>
            <div className="row95">
              <h3>
                검증 기준 <strong>{cases.length}개</strong>
              </h3>
              <button type="button" className="link95" onClick={() => advanced()}>
                <Plus size={15} />
                기준 추가
              </button>
            </div>
            {prior && (
              <div className="noticeOk96" role="status">
                <CircleCheck size={15} />
                {prior}
              </div>
            )}
            {
              <div className="sum96" aria-label="현재 초안 전체 판정">
                {verdictCounts.map(([k, v, n]) => (
                  <span key={k} data-tone={k}>
                    {v} {n}
                    {k === 'match' && partialCount > 0 && ' (대기까지 ' + partialCount + ')'}
                  </span>
                ))}
                <span>초안 판정</span>
              </div>
            }
            {cases.length > 1 && (
              <button
                type="button"
                className="choice96"
                aria-expanded={expanded}
                aria-controls="cases96"
                onClick={() => expand((v) => !v)}
              >
                <span>{spec.name}</span>
                <span>
                  {expanded ? '접기' : '다른 기준 보기'}
                  <ChevronDown size={14} />
                </span>
              </button>
            )}
            <div
              id="cases96"
              className="caseList95"
              hidden={!expanded}
              ref={scroll}
              role="group"
              aria-label="상황별 비교"
            >
              {compared.map((c) => (
                <button
                  type="button"
                  key={c.spec.id}
                  title={c.spec.name + ' · ' + criterionLabel(c.spec)}
                  aria-pressed={c === current}
                  onClick={() => rerun(c.spec.id)}
                >
                  <span>{c.spec.name}</span>
                  <span>{criterionLabel(c.spec)}</span>
                  <Status value={c.now.verdict} desc={shortStatus(c.now)} />
                </button>
              ))}
            </div>
            <div className="comparison95" role="status" aria-atomic="true">
              <div className="row95">
                <b>{cases.length > 1 ? '같은 기준으로 비교' : spec.name}</b>
                <span className="versions95">
                  {then ? '게시 ' + saved.published_version + '판' : '저장 당시'}{' '}
                  <Status
                    value={then?.verdict || spec.atSave || 'unknown'}
                    desc={
                      then
                        ? shortStatus(then)
                        : spec.atSave === 'match' && spec.waiting
                          ? '대기까지 일치'
                          : undefined
                    }
                  />
                  <ArrowRight size={13} />
                  초안 <Status value={now.verdict} desc={shortStatus(now)} />
                </span>
              </div>
              <p
                className="coverage96"
                data-partial={!!now.trace.waiting || !!now.coverage.remaining.length}
              >
                {coverageText(p, now)}
              </p>
              {missing && (
                <div className="diff95" data-tone={now.verdict}>
                  <b>
                    {now.verdict === 'miss' ? '첫 차이' : '미확인'} · {p.byId.get(now.at)?.no}{' '}
                    {p.byId.get(now.at)?.title}
                  </b>
                  <p>{now.reason}</p>
                  {now.expected && (
                    <dl>
                      <dt>기준</dt>
                      <dd>{now.expected}</dd>
                      <dt>초안</dt>
                      <dd>{now.actual}</dd>
                    </dl>
                  )}
                  <div className="row95">
                    {p.byId.has(now.at) && (
                      <button className="link95" onClick={() => open(now.at)}>
                        근거 보기
                      </button>
                    )}
                    {canUndo ? (
                      <button
                        className="link95"
                        onClick={() => {
                          undo()
                          changedHere(false)
                          rerun(spec.id)
                          note('변경을 취소하고 다시 비교했습니다.')
                        }}
                      >
                        <Undo2 size={14} />
                        변경 취소 후 비교
                      </button>
                    ) : (
                      <button className="link95" onClick={() => edit(active, now.api)}>
                        직접 수정
                      </button>
                    )}
                  </div>
                </div>
              )}
              <Matrix result={now} />
              {!!now.coverage.remaining.length && !missing && last && (
                <button
                  className="link95 nextTest96"
                  onClick={() => retest({ ...now.spec.decisions, [last.key]: 'completed' })}
                >
                  확인 완료를 가정하고 나머지 시험 <ArrowRight size={14} />
                </button>
              )}
              {!missing && (
                <div className="match95">
                  <CriteriaSummary spec={spec} p={p} now={now} />
                  {now.unchecked && (
                    <div className="waiting95">
                      <CircleAlert size={15} />
                      확인 불가 · 미점검으로 종료
                    </div>
                  )}
                  {last && (
                    <div className="waiting95">
                      <ShieldCheck size={15} />
                      {last.no} {last.title} · 확인 대기
                    </div>
                  )}
                </div>
              )}
              <div className="trail95" aria-label="예상 경로">
                {now.trace.steps.map((t, i) => (
                  <span key={t.key + i}>
                    {i > 0 && <ArrowRight size={13} />}
                    <button
                      aria-label={stepName(p, t.key) + ' 근거 보기'}
                      title={stepName(p, t.key)}
                      onClick={() => open(t.key)}
                      data-first={t.key === now.at || undefined}
                      data-verdict={now.verdict}
                    >
                      {p.byId.get(t.key)?.no}
                    </button>
                  </span>
                ))}
                {now.trace.steps.length > 0 && (
                  <span>
                    <MousePointer2 size={13} />
                    작업별 근거
                  </span>
                )}
              </div>
            </div>
            {exampleInputs && (
              <TryChanges p={p} change={change} rerun={rerun} edit={edit} caseId={spec.id} />
            )}
            {spec.builtin && spec.id !== 'alert' && (
              <div className="try95">
                <label className="assume95">
                  담당자 확인 가정
                  <select
                    aria-label="담당자 확인 가정"
                    value={decision}
                    onChange={(e) => {
                      setAssume((prev) => ({ ...prev, [spec.id]: e.target.value }))
                      rerun(spec.id)
                    }}
                  >
                    <option value="">확인 전</option>
                    <option value="completed">확인 완료</option>
                    <option value="unchecked">확인 불가</option>
                  </select>
                </label>
                <p className="help95">
                  {decision === 'unchecked'
                    ? '확인할 수 없으면 미점검으로 남는지 봅니다.'
                    : decision
                      ? '사람의 판단을 가정하고 다음 경로를 봅니다.'
                      : '확인을 가정하면 이후 경로를 볼 수 있습니다.'}
                </p>
              </div>
            )}
            {!spec.builtin && (
              <>
                {spec.revision && (
                  <p className="purpose96">
                    기준 {spec.revision}판 · {spec.from}에서 최초 저장 · {verdictNames[spec.atSave]}
                    {spec.reason && ' · ' + spec.reason}
                  </p>
                )}
                <div className="row95 maintenance96">
                  {receipt === spec.id ? (
                    <>
                      <span>목록에서 제외하고 이전 판을 보관할까요?</span>
                      <button className="link95" onClick={() => confirm(null)}>
                        취소
                      </button>
                      <button className="link95" onClick={drop} disabled={writing}>
                        기준 보관
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="link95" onClick={() => compose(true)}>
                        기준 수정
                      </button>
                      <button className="link95" onClick={() => confirm(spec.id)}>
                        <Archive size={14} />
                        목록에서 제외
                      </button>
                    </>
                  )}
                </div>
                {!missing && (
                  <p className="purpose96">
                    절차를 바꾸려면 편집으로 돌아가세요. 다시 시뮬레이션을 열면 저장한 기준으로
                    확인합니다.
                  </p>
                )}
              </>
            )}
            {firstIssue && now.verdict === 'match' && (
              <button type="button" onClick={() => rerun(firstIssue.spec.id)} className="link95">
                확인이 필요한 기준 보기
              </button>
            )}
            {phone && (
              <button className="link95" onClick={() => openPanel(false)}>
                그래프 보기
              </button>
            )}
          </>
        )}
      </div>
    </InlineStatus>
  )
}
