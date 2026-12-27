import './criteria.css'
import { useMemo, useRef, useState } from 'react'
import { ChevronDown, CircleAlert, CornerDownRight, Save, ShieldCheck, ListChecks } from 'lucide-react'
import { InlineStatus } from '../../shared/InlineStatus.jsx'
import { formatFieldValue } from '../../domain/dataflow/describe.js'
import { stepName } from '../../domain/simulation/scenario.js'
import {
  decisionLabel,
  prepareCriterion,
  validateCriterion,
  evaluateCriteria,
} from '../../domain/simulation/criteria.js'

export function criterionCondition(spec) {
  const intro = spec.hints
    ?.slice(0, 2)
    .map((h) => h.label + ' ' + h.value)
    .join(' · ')
  if (spec.builtin) return '설비 ID ' + spec.inputs.lookup.device + ' · ' + spec.name
  const rows = spec.answers[0]?.batches96?.flatMap((b) => b.rows) || []
  const resp = spec.answers.find((a) => a.state === 'fail' || a.state === 'empty')
  const status = resp
    ? resp.title + ' ' + (resp.state === 'fail' ? '실패' : '결과 없음')
    : rows.length
      ? rows[0]?.state
        ? '상태 ' + rows[0].state
        : rows.length + '건 조회'
      : ''
  return (
    [intro, status].filter(Boolean).join(' · ') || (spec.incomplete ? '확인 불가' : '담당자 직접 수행')
  )
}

export function checkInputsOnly(spec) {
  return (
    !spec.builtin && spec.data?.length > 0 && !spec.data.some((a) => a.type === 'result' && !a.substitute)
  )
}
export function ScopeHint({ spec }) {
  if (spec.builtin || !spec.data?.some((a) => a.substitute)) return null
  return (
    <p className="scopeHint96">
      시험 범위 밖의 작업은 값을 대신 넣었습니다. 그 작업에서 값이 넘어오는 과정은 검사하지 않습니다.
    </p>
  )
}
function expectedResult(spec, key) {
  if (key === 'path') {
    if (spec.path.length === 1)
      return spec.pick.kind === 'api'
        ? spec.path[0].title + ' · 응답 상태 확인'
        : spec.path[0].name + ' 진행'
    return '이 순서로 ' + spec.path.length + '개 작업 진행'
  }
  if (key === 'data') {
    const distinct = spec.data.filter((a) => a.each)
    const first = distinct[0] || spec.data.find((a) => a.type === 'result') || spec.data[0]
    if (!first) return ''
    if (first.each) return first.label + '별로 ' + first.title
    return !checkInputsOnly(spec) ? '전달값과 출처 유지' : 'API 입력값 유지'
  }
  return spec.human.length === 1
    ? spec.human[0].name + '에서 담당자 확인'
    : '담당자 확인 ' + spec.human.length + '곳 유지'
}

function Rule({ p, spec, kind, toggle }) {
  const title = expectedResult(spec, kind)
  const rows =
    kind === 'path'
      ? spec.path.map((s) => [s.no, s.name])
      : kind === 'data'
        ? spec.data.map((a) => [a.label, a.origin + ' → ' + a.title + (a.each ? ' · 항목별' : '')])
        : spec.human.map((h) => [
            h.name,
            decisionLabel(p.byId.get(h.job), h.decision) + (h.required ? ' · 메모 필수' : ''),
          ])
  const value = spec.groups[kind]
  const transmitted = spec.data.filter((a) => a.type === 'result')
  const short =
    kind === 'path'
      ? spec.path.map((s) => s.name).join(' → ')
      : kind === 'data'
        ? (transmitted.length ? transmitted : spec.data)
            .map(
              (a) =>
                a.label +
                ' ' +
                (a.values.length === 1 ? formatFieldValue(a.label, a.values[0]) : a.values.length + '건'),
            )
            .join(' · ')
        : spec.human
            .map((h) => decisionLabel(p.byId.get(h.job), h.decision) + (h.required ? ' · 메모 필수' : ''))
            .join(' → ')
  const text = {
    path: '실행 경로',
    data: checkInputsOnly(spec) ? 'API 입력값' : '데이터 전달',
    human: '담당자 확인',
  }[kind]
  return (
    <div className="rule96">
      <label>
        <input type="checkbox" aria-label={text + ' 검증'} checked={value} onChange={toggle} />
        <span>
          <strong>{title}</strong>
          <small>{short}</small>
        </span>
      </label>
      {(rows.length > 2 || kind === 'data' || short.length > 38) && (
        <details className="expanded96">
          <summary>
            {text} 상세 <ChevronDown size={14} />
          </summary>
          {rows.map(([k, v], index) => (
            <div key={index}>
              <span>{k}</span>
              <span>{v}</span>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}
export function ExpectedDecisions({ job, value, change }) {
  return (
    <label className="decision96">
      <span>
        {job.no} {job.title}
      </span>
      <select
        value={value === true ? 'completed' : value || ''}
        aria-label={job.title + ' 담당자 확인 가정'}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">확인 전</option>
        <option value="completed">{decisionLabel(job, 'completed')}</option>
        {job.node.route?.judge && (
          <option value="action_required">{decisionLabel(job, 'action_required')}</option>
        )}
        <option value="unchecked">확인 불가</option>
      </select>
    </label>
  )
}

export function CriteriaEditor({
  p,
  initial,
  cancel,
  save,
  dirty = false,
  editing = false,
  from,
  fromGraph = false,
}) {
  const [spec, set] = useState(initial)
  const [busy, lock] = useState(false)
  const submitLock = useRef(false)
  // Retain the same key across a lost response. The server accepts an exact
  // retry once and rejects a stale write against a different revision.
  const pendingId = useRef()
  const [failure, tell] = useState('')
  const change = (patch) => {
    tell('')
    set((prev) => ({ ...prev, ...patch }))
  }
  const toggle = (key) => change({ groups: { ...spec.groups, [key]: !spec.groups[key] } })
  const [reason, explain] = useState('')
  const policyChanged =
    editing &&
    ['require', 'forbid', 'groups'].some((k) => JSON.stringify(spec[k]) !== JSON.stringify(initial[k]))
  const err =
    validateCriterion(spec) ||
    (policyChanged && !reason.trim() ? '검증 기준을 바꾸는 이유를 남겨 주세요.' : '')
  const proof = useMemo(
    () => (err ? null : evaluateCriteria(p, spec)),
    [p, spec.groups, spec.require, spec.forbid, err],
  )
  const options = p.steps.filter(
    (s) =>
      spec.pick.kind === 'all' ||
      (spec.pick.kind === 'stage' ? p.stages[s.stage - 1]?.key === spec.stageKey : s.key === spec.start),
  )
  const changeRule = (key, k) => {
    const other = key === 'require' ? 'forbid' : 'require'
    change({
      [key]: k ? [k] : [],
      [other]: spec[other].filter((id) => id !== k),
      names: k ? { ...spec.names, [k]: stepName(p, k) } : spec.names || {},
    })
  }
  async function submit(e) {
    e.preventDefault()
    if (submitLock.current || err) return
    submitLock.current = true
    lock(true)
    try {
      const next = prepareCriterion(spec, from || spec.from, p, pendingId.current)
      pendingId.current = next.id
      await save(next, policyChanged ? reason.trim() : '')
    } catch (e) {
      tell(e.message || '저장하지 못했습니다.')
      submitLock.current = false
      lock(false)
    }
  }
  const leave = () => {
    if (!busy) cancel()
  }
  return (
    <InlineStatus
      fromGraph={fromGraph}
      title={editing ? '검증 기준 수정' : '검증 기준 만들기'}
      tag={spec.scope}
      close={leave}
      footer={
        <div className="checksFooter95 composeFooter96">
          {proof && proof.verdict !== 'match' && !err && !failure && (
            <div className="notice96" role="status">
              <CircleAlert size={15} />{' '}
              {proof.verdict === 'miss' ? '현재 초안과 불일치' : '현재 초안에서 미확인'} · {proof.reason}{' '}
              저장한 뒤 절차를 고칠 수 있어요.
            </div>
          )}
          {(err || failure) && (
            <div className="error96" role="alert">
              {failure || err}
            </div>
          )}
          <button type="button" disabled={busy} onClick={leave}>
            {editing ? '취소' : '시험 결과로'}
          </button>
          <button form="promise96" type="submit" className="primary95" disabled={!!err || busy}>
            <Save size={16} />
            {busy
              ? '저장 중'
              : editing
                ? '변경 저장'
                : dirty
                  ? '초안과 검증 기준 저장'
                  : '검증 기준 저장'}
          </button>
        </div>
      }
    >
      <form className="sim95 make96" id="promise96" onSubmit={submit}>
        <label className="name96">
          <strong>어떤 상황인가요?</strong>
          <input
            value={spec.name}
            maxLength={72}
            onChange={(e) => change({ name: e.target.value })}
            aria-label="상황 이름"
            placeholder="다음에도 알아볼 상황 이름"
            required
          />
        </label>
        <div className="summary96">
          <span>
            <CornerDownRight size={15} />
            {criterionCondition(spec)}
          </span>
          <small>
            {spec.answers.length
              ? '시험 입력과 모의 응답을 고정해 비교합니다.'
              : '담당자 확인 조건을 고정해 비교합니다.'}
          </small>
        </div>
        <ScopeHint spec={spec} />
        <h3>다음에도 지킬 항목</h3>
        <p className="secondary96">선택한 항목만 검사합니다.</p>
        <div className="ruleList96">
          {['path', 'data', 'human'].map(
            (kind) =>
              (kind === 'path' || spec[kind].length > 0) && (
                <Rule p={p} kind={kind} key={kind} spec={spec} toggle={() => toggle(kind)} />
              ),
          )}
        </div>
        {spec.waiting && (
          <p className="notice96">
            현재 확인 대기까지 비교합니다. 이후도 보려면 시험에서 담당자 확인을 진행하세요.
          </p>
        )}
        {options.length > 1 && (
          <details
            className="optional96"
            open={!!(spec.require.length + spec.forbid.length) || undefined}
          >
            <summary>
              <ListChecks size={16} />
              필수 작업과 건너뛸 작업 지정 <ChevronDown size={15} />
            </summary>
            {['require', 'forbid'].map((k) => {
              const text = k === 'require' ? '반드시 거칠 작업' : '건너뛸 작업'
              return (
                <label key={k}>
                  {text}
                  <select
                    aria-label={text}
                    value={spec[k][0] || ''}
                    onChange={(e) => changeRule(k, e.target.value)}
                  >
                    <option value="">지정 안 함</option>
                    {options.map((s) => (
                      <option key={s.key} value={s.key}>
                        {stepName(p, s.key)}
                      </option>
                    ))}
                  </select>
                </label>
              )
            })}
          </details>
        )}
        {policyChanged && (
          <label className="name96">
            <strong>기준을 바꾸는 이유</strong>
            <input
              value={reason}
              maxLength={180}
              onChange={(e) => explain(e.target.value)}
              required
              placeholder="예 · 새 인계 절차 반영"
            />
          </label>
        )}
        <p className="privacy96">
          <ShieldCheck size={15} />
          {dirty ? '초안을 먼저 저장한 뒤 ' : ''}이 절차의 편집자와 기준을 공유합니다. 가상 값만
          사용하세요. 파일·확인 메모는 저장하지 않습니다.
        </p>
      </form>
    </InlineStatus>
  )
}
