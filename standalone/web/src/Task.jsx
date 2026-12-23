import { Assigned86 } from './Focus86.jsx'
import { needsFallback86 } from './workflow86.js'
import { Proof83 } from './Outcome83.jsx'
import { emptyMode, unverified } from './facts83.js'
import { ExecutionScope, DecisionHint, VerdictBadge, Timeline } from './Clarity.jsx'
import { verdictName } from './impact.js'
import { useConfirmation } from './Confirmation'
import { useState, useEffect, useRef } from 'react'
import {
  Play,
  CheckCircle2,
  ArrowRight,
  LockKeyhole,
  ChevronRight,
  Check,
  Save,
  Braces,
} from 'lucide-react'
import { useWork, Modal, State } from './shared.jsx'
import { linksOf, pin, connName, connectionSummary, sourcesFor } from './connections/plan.js'
import { Results } from './Results.jsx'
import { Field, Message } from './ActionUI.jsx'
import { JobInput, JobSettings } from './RunInputs.jsx'
import { FileField } from './workbench/Files.jsx'
import { downloadResults } from './workbench/sheet.js'
import { download } from './workbench/files.js'
import {
  asText,
  entries,
  requires,
  currentDecisions,
  verifiedChange,
  canRelease,
  editInput,
  requiredChecks,
  executionModel,
  currentRequest,
  nextReadId,
} from './actions.js'
import { statusName, keyOf, date } from './model.js'

const choices = [
  ['completed', '완료'],
  ['action_required', '조치 필요'],
  ['unknown', '미확인'],
  ['failed', '실패'],
]
const fallback = choices.map(([status, label]) => ({ status, label }))
const permissionReasons = {
  assignee_required: '배정된 담당자나 그룹이 수행할 수 있습니다.',
  task_claimed: '다른 담당자가 맡은 작업입니다.',
  tool_connection_required:
    '초안에서 API를 연결한 후 다시 게시해 주세요. 새로 시작한 업무부터 사용할 수 있습니다.',
  run_closed: '종료된 회차입니다.',
  run_readonly: '이 회차는 읽기 전용입니다.',
}
function Evidence({ attempt, run, pick, all, item, choose, actor, recheck, activeApi }) {
  if (!item) return null
  const result = item.result
  const snapshot = item.snapshot || {}
  const sources = Object.entries(snapshot.argument_sources || {})
  const decisions = run.jobs[item.job_id]?.decisions?.filter((d) => d.attempt_id === item.id) || []
  return (
    <div className="aList">
      <div className="row wrap">
        <b>
          {item.verdicts?.length ? '담당자 판정' : result?.connections ? 'API 조회 결과' : '수행 결과'}
        </b>
        {!item.verdicts?.length &&
          (result?.source === 'human' || result?.human_input ? (
            <span>확인 목록 작성 중</span>
          ) : (
            <State value={item.status} />
          ))}
        <span className="grow" />
        {all.length > 1 ? (
          <select aria-label="작업 시도" value={item.id} onChange={(e) => choose(e.target.value)}>
            {all.map((a) => (
              <option value={a.id} key={a.id}>
                {a.number}차 · {date(a.created_at)}
              </option>
            ))}
          </select>
        ) : (
          <small>
            {item.number}차 · {date(item.created_at)}
          </small>
        )}
      </div>
      {item.id !== attempt?.id && (
        <p className="aHint">
          지난 시도는 읽기 전용입니다.{' '}
          {attempt && (
            <button className="link" onClick={() => choose('')}>
              현재 {attempt.number}차로 돌아가기
            </button>
          )}
        </p>
      )}
      {sources.length > 0 && (
        <div>
          {sources.map(([name, source]) => {
            const from = run.attempts.find(
              (a) => a.id === source.attempt_id && a.job_id === source.job_id,
            )
            const sourceData = from?.result?.connections?.find((c) => c.id === source.connection_id)
            const field = sourceData
              ? sourceData.name + ' · ' + (sourceData.field_labels[source.field] || source.field)
              : snapshot.job?.api_binding?.inputs[name]?.result?.field
            const destination = result?.connections?.find((c) => c.id === source.target_id)
            const actual = snapshot.arguments?.[name]
            return from ? (
              <button key={name} className="link aSource" onClick={() => pick(from.job_id, from.id)}>
                {run.definition.nodes[from.job_id]?.name} · {from.number}차 {field}
                <ArrowRight size={14} />
                {destination?.input_labels?.[source.name] || source.name || name}
                {actual !== undefined && <code>{asText(actual)}</code>}
              </button>
            ) : null
          })}
        </div>
      )}
      {snapshot.arguments && Object.keys(snapshot.arguments).length > 0 && (
        <details className="aDetails">
          <summary>요청에 사용한 값</summary>
          <pre tabIndex={0}>{JSON.stringify(snapshot.arguments, null, 2)}</pre>
        </details>
      )}
      {result?.error?.code === 'api_result_missing' && (
        <p className="aMessage err">{result.error.message}</p>
      )}
      {result && result.source !== 'human' && !result.human_input && (
        <Results key={item.id + (activeApi || '')} result={result} initial={activeApi} />
      )}
      {item.evidence_access ? (
        <div className="row wrap">
          {actor === item.actor_id ? (
            <>
              <span>저장한 결과를 보려면 원본 접근 권한을 다시 확인하세요.</span>
              <button className="btn" onClick={recheck} disabled={!recheck}>
                권한 다시 확인
              </button>
            </>
          ) : (
            <span>다른 담당자가 실행한 원본은 해당 계정에서만 볼 수 있습니다.</span>
          )}
        </div>
      ) : (
        !result && item.status !== 'running' && <p className="aHint">확인할 수 있는 결과가 없습니다.</p>
      )}
      {item.verdicts?.length > 0 && <Timeline compact items={item.verdicts} />}
      {!item.verdicts?.length &&
        decisions.map((d) => (
          <p key={d.id} className="aDecision">
            <CheckCircle2 size={15} />
            {choices.find(([k]) => k === d.verdict)?.[1] || d.verdict} {d.note && ' · ' + d.note}
          </p>
        ))}
    </div>
  )
}
function ReviewSource({ run, source, item, pick }) {
  if (source.field) return <Assigned86 {...{ run, source, item }} />

  const saved = item?.snapshot?.prerequisite_sources?.[source.job_id]
  const prior = run.jobs[source.job_id]
  const attemptId = saved?.attempt_id || (!item && prior?.current_attempt)
  const attempt = attemptId && run.attempts.find((a) => a.id === attemptId && a.job_id === source.job_id)
  // A reference is only a pointer. Ordinary run evidence visibility still
  // applies, including earlier attempts and an actor who has lost access.
  const result =
    (saved?.status || prior?.status) === 'completed' &&
    !attempt?.evidence_access &&
    attempt?.result?.connections?.find((c) => c.id === source.connection_id)
  return (
    <section className="aList reviewSource81">
      <b>함께 볼 이전 결과</b>
      <button className="link" onClick={() => pick(source.job_id, attemptId || '')}>
        {run.definition.nodes[source.job_id]?.name}
      </button>
      {result ? (
        <Results key={attemptId} result={{ connections: [result] }} />
      ) : (
        <p className="aHint">
          {attempt?.evidence_access
            ? '이 계정에서 볼 수 없는 원본입니다.'
            : '앞 작업의 확정된 결과가 없습니다.'}
        </p>
      )}
    </section>
  )
}

function Operation({ node, run, flow, pick, op, job }) {
  const b = node.api_binding
  return (
    <div className="aStack">
      <div className="aOp">
        <Braces size={16} />
        <b>
          {op ? op.name : '연결된 API'} · {b.version}판
        </b>
        {op && (
          <code>
            {op.method} {op.path}
          </code>
        )}
      </div>
      {op &&
        Object.entries(b.inputs).map(([name, src]) => {
          const f = op.inputs.find((i) => i.name === name)
          const prev = src.result && flow.jobs.find((j) => j.node.id === src.result.job_id)
          const v = src.input
            ? job.effective_inputs[src.input]
            : src.context
              ? run[src.context]
              : src.constant
          return (
            <div className="aWire" key={name}>
              {prev ? (
                <button className="link" onClick={() => pick(prev.node.id)}>
                  {prev.no} {prev.node.name} · {src.result.field}
                </button>
              ) : (
                <div>
                  <b>{src.input ? '수행 입력' : src.context ? '업무 범위' : '고정값'}</b>
                  <code>{asText(v) || '미입력'}</code>
                </div>
              )}
              <ArrowRight size={15} />
              <div>
                <b>{f?.label || name}</b>
                <code>{name}</code>
              </div>
            </div>
          )
        })}
      {op && b.outputs.length > 0 && (
        <p className="aHint">
          결과 항목 · {b.outputs.map((k) => op.fields.find((f) => f.path === k)?.label || k).join(', ')}
        </p>
      )}
    </div>
  )
}

export default function Task({
  selected,
  target,
  continuous,
  sequence,
  stopSequence,
  run,
  locks,
  flow,
  request,
  send,
  pick,
  finished,
  complete,
  unlocked,
  operations,
  ws,
  trial,
  bridge,
  loadOptions,
  offline,
  focus,
  focusAttempt,
  read,
}) {
  const { data } = useWork()
  const ask = useConfirmation()
  const { node, no, stage } = selected
  const job = run.jobs[node.id]
  const [values, write] = useState({})
  const sheets = useRef({})
  const [baseRevision, setRevision] = useState(null)
  const [selection, choose] = useState('')
  const [note, setNote] = useState('')
  const [ticks, check] = useState({})
  const [reviewText, editReview] = useState(null)
  const [model, setModel] = useState('')
  const paper = useRef()
  useEffect(() => {
    paper.current?.scrollTo(0, 0)
  }, [node.id, target?.mode, target?.api, job?.current_attempt])
  const [intent, setIntent] = useState(null)
  const [attemptBase, setBase] = useState(job?.current_attempt)
  const fields = (node.inputs || []).filter((f) => (f.scope || 'run') === 'run')
  const saved = Object.keys(values).length === 0
  const stale = baseRevision != null && baseRevision !== run.revision
  const changedAttempt = attemptBase !== job?.current_attempt
  const linked = linksOf(node)
  const available = [...data.contracts.values()]
  const caseKey = linked.find(
    (l) =>
      l.inputs?.device?.input && pin(available, l)?.local && pin(available, l)?.url?.endsWith('/state'),
  )?.inputs?.device?.input
  const binding = node.api_binding
  const op = binding && data.contracts.get(keyOf({ id: binding.operation_id, version: binding.version }))
  const attempts = run.attempts.filter((a) => a.job_id === node.id)
  const attempt = attempts.find((a) => a.id === job?.current_attempt)
  const item = attempts.find((a) => a.id === focus) || attempt || attempts.at(-1)
  const past = item?.id !== attempt?.id
  const single = linked.find((l) => l.id === target?.api)
  const paused = job?.status === 'api_pending'
  const nextId = nextReadId(job, linked, attempt)
  const nextLink = linked.find((l) => l.id === nextId)
  const canStep = !single || single.id === nextId
  const stageOnly = target?.mode === 'stage'
  const human = (node.mode || 'human') === 'human'
  const change = node.result_block === 'change_request'
  const custom = node.judgments ?? run.definition.judgments
  const graphReview =
    !!run.path &&
    (human || !!linked.length) &&
    ['human_confirm', 'checklist'].includes(node.result_block || 'human_confirm') &&
    !change &&
    !custom?.length &&
    node.completion?.kind !== 'delivery' &&
    (!job?.current_attempt ||
      !job.decisions?.some((d) => d.attempt_id === job.current_attempt) ||
      !!job.timeline?.some((d) => d.attempt === job.current_attempt))
  const baseJudgments = node.route?.judge
    ? [
        { status: 'completed', label: verdictName(node, 'completed') },
        { status: 'action_required', label: verdictName(node, 'action_required') },
        { status: 'unknown', label: '판정 보류' },
      ]
    : custom?.length
      ? custom
      : fallback
  const judgments = !graphReview
    ? baseJudgments
    : [
        ...baseJudgments
          .filter((j) => j.status !== 'failed')
          .map((j) => (j.status === 'unknown' ? { ...j, label: '판정 보류' } : j)),
        { status: 'unchecked', label: '확인 불가' },
      ]
  const lastDecision = job?.timeline?.filter((d) => d.attempt === job.current_attempt).at(-1)
  const decision = selection === '' ? null : judgments[Number(selection)]
  const holds =
    !!decision &&
    ['unknown', 'failed', ...(node.route?.judge ? [] : ['action_required'])].includes(decision.status)
  const livePlan = !finished && node.id === run.path?.current && job?.status !== 'waiting_confirmation'
  const priorHold = lastDecision?.held && job.status === 'waiting_confirmation'
  const checks = requiredChecks(node, attempt, graphReview)
  const incomplete = decision?.status === 'unchecked'
  const dataSource =
    attempt?.result?.connections?.find((c) => c.id === node.route?.connection_id) ||
    attempt?.result?.connections?.at(-1)
  const noEvidence = dataSource?.items?.length === 0 && emptyMode(node) !== 'valid'
  const requireProof =
    needsFallback86(run, node) ||
    incomplete ||
    node.confirmation_note_required ||
    (!holds && (noEvidence || (run.outcome?.pending && !checks.length)))
  const checked83 =
    job?.status === 'completed' || lastDecision?.verdict === 'unchecked'
      ? lastDecision?.check_ids || []
      : checks
          .filter((c) => ticks[c.id] ?? (priorHold && lastDecision?.check_ids?.includes(c.id)))
          .map((c) => c.id)
  const remainingChecks = checks.length - checked83.length
  const items = attempt?.result?.items || []
  const list = node.result_block === 'list_confirm'
  const each = node.result_block === 'item_verdict' && items.length > 0
  const ai = node.result_block === 'ai_review'
  const reviewed = job?.review_draft
  const original = attempt?.result?.text ?? attempt?.result?.draft ?? attempt?.result?.summary ?? ''
  const proposed = reviewed?.text ?? original
  const changedText = reviewText != null && reviewText !== proposed
  const included = (item) => ticks[item.id] ?? item.selected ?? !item.candidate
  const modelOptions = operations?.error ? [] : operations?.models || []
  const selectedModel = executionModel(modelOptions, model)
  const needsModel = node.mode === 'ai' && !selectedModel
  const next = flow.jobs.find(
    (j) =>
      (!run.path || run.path.current === j.node.id) &&
      j.node.id !== node.id &&
      !['completed', 'excluded'].includes(run.jobs[j.node.id]?.status) &&
      unlocked(j.node.id),
  )
  const editable =
    !past && !finished && run.can_write && job?.status !== 'excluded' && job?.status !== 'running'
  const canDo = editable && unlocked(node.id)
  const done = job?.status === 'completed'
  // Dynamic choices are checked against a fresh list on the server at
  // execution, not against the last attempt's option snapshot.
  const missingInput =
    canDo &&
    job.can_execute &&
    linked.length &&
    saved &&
    fields.find(
      (f) =>
        f.required &&
        (job.effective_inputs[f.id] == null ||
          job.effective_inputs[f.id] === '' ||
          (Array.isArray(job.effective_inputs[f.id]) && !job.effective_inputs[f.id].length)),
    )
  const review =
    !!attempt &&
    ['succeeded', 'partial', 'waiting_confirmation'].includes(attempt.status) &&
    !job.result_stale
  const dirty = () => {
    locks.dirty = true
    setRevision((prev) => prev ?? run.revision)
    request.setNotice('')
    request.setError('')
  }
  const update = (id, value) => {
    dirty()
    write((old) => editInput(fields, old, id, value))
  }
  function clear() {
    locks.dirty = false
    setRevision(null)
    choose('')
    setNote('')
    check({})
    write({})
    setIntent(null)
    editReview(null)
  }
  useEffect(() => {
    if (!locks.dirty) setBase(job?.current_attempt)
  }, [job?.current_attempt])
  const execute = (action, extra = {}) =>
    request.run(async () => {
      if (stale || (changedAttempt && locks.dirty))
        throw Error('회차가 변경되었습니다. 현재 결과를 다시 확인하세요.')
      const ref = { action, job_id: node.id, ...extra }
      const { attempt: receipt } = await send(ref)
      clear()
      focusAttempt('')
      request.setNotice(
        {
          save_inputs: '입력을 저장했습니다.',
          execute_job:
            receipt?.status === 'api_pending'
              ? '조회 결과를 저장했습니다. 다음 API를 이어서 수행할 수 있습니다.'
              : '실행 결과를 확인하세요.',
          release_task: '맡기를 해제했습니다. 저장된 판정은 유지됩니다.',
          review_job: holds ? '담당자 확인을 보류했습니다.' : '판정을 기록했습니다.',
          human_confirm: holds
            ? '이 작업에서 멈췄습니다. 다시 판정하거나 다음 담당자에게 인계하세요.'
            : '판정을 기록했습니다.',
          decide: holds ? '이 작업에서 멈췄습니다. 확인 후 다시 판정하세요.' : '판정을 기록했습니다.',
        }[action] || '처리 결과를 확인하세요.',
      )
    })
  const save = () =>
    request.run(async () => {
      if (stale) throw Error('다른 곳에서 회차를 변경했습니다. 새 값을 확인하세요.')
      const inputs = { ...run.inputs }
      const parsed = entries({ ...job.effective_inputs, ...values }, fields, 'id')
      for (const field of fields) {
        if (!Object.hasOwn(values, field.id)) continue
        if (Object.hasOwn(parsed, field.id)) inputs[field.id] = parsed[field.id]
        else delete inputs[field.id]
      }
      await send({ action: 'save_inputs', inputs })
      clear()
      request.setNotice('입력을 저장했습니다.')
    })
  const decide = () => {
    const verdict = judgments[Number(selection)]
    const proof = {
      attempt_id: attempt?.id,
      result_revision: job.result_revision,
      ...(ai ? { review_revision: reviewed?.revision || 0 } : {}),
    }
    if (!human && list)
      return execute('confirm_list', {
        ...proof,
        reason: note,
        items: items
          .filter((item) => !item.candidate || included(item))
          .map((item) => ({ ...item, selected: included(item), required: included(item) })),
      })
    if (!human && each)
      return execute('confirm_verdicts', {
        ...proof,
        verdicts: items.map((i) => ({
          item_id: i.id,
          verdict:
            ticks[i.id] ||
            job.decisions.find((d) => d.attempt_id === attempt.id && d.item_id === i.id)?.verdict,
          note,
        })),
      })
    execute(graphReview ? 'review_job' : human ? 'human_confirm' : 'decide', {
      ...(human ? {} : proof),
      verdict: verdict.status,
      check_ids: checked83,
      note,
      ...(verdict.id ? { judgment_id: verdict.id } : {}),
    })
  }
  if (!job) return <div className="aWait">이 작업의 회차 정보를 확인할 수 없습니다.</div>
  const approved = currentDecisions(job)
  const shouldDecide =
    canDo &&
    !done &&
    (human || review) &&
    (!change || (!trial && verifiedChange(job, attempt))) &&
    job.can_decide &&
    (graphReview || !checks.length) &&
    (trial || human || !approved.length || each || priorHold) &&
    !job.failure_handled
  const hasVerdict =
    (!human && list) ||
    (!human && each
      ? items.every((i) => ticks[i.id] || approved.find((d) => d.item_id === i.id))
      : selection !== '')
  const act86 = !!target && !past && !finished && canDo && shouldDecide && saved && !changedText
  const slim86 = act86 && human && !linked.length
  const todo86 =
    act86 &&
    !stale &&
    !changedAttempt &&
    (!holds && !incomplete && remainingChecks
      ? '남은 확인 항목 ' + remainingChecks + '개'
      : !hasVerdict
        ? '판정을 선택하세요.'
        : requireProof && !note.trim()
          ? incomplete
            ? '사유를 남기세요.'
            : '메모를 남기세요.'
          : '')
  const ongoing = currentRequest(operations?.requests, node.id, job, run.revision)
  const myClaim = editable && job.claim_actor && job.claim_actor === data.actor_id
  const releaseReady =
    myClaim &&
    canRelease(job, data.actor_id, operations?.requests) &&
    (!change || Array.isArray(operations?.requests))
  const canDispatch = !!(
    intent &&
    canDo &&
    job.can_request &&
    !offline &&
    !stale &&
    saved &&
    ongoing?.state === 'ready' &&
    ongoing.id === intent.request.id &&
    ongoing.revision === intent.request.revision &&
    intent.request.run_revision === run.revision
  )
  const updateRequest = (action) =>
    request.run(async () => {
      if (
        action === 'request_approve' &&
        !(await ask(
          '변경 요청을 승인할까요?',
          '“' +
            node.name +
            '” 변경 요청에 내 승인을 기록합니다. 필요한 승인이 모이면 전송할 수 있습니다.',
          '승인하기',
        ))
      )
        return
      if (
        action === 'request_cancel' &&
        !(await ask(
          '변경 요청을 취소할까요?',
          '“' + node.name + '”의 전송 대기 요청만 취소합니다.',
          '요청 취소',
          true,
        ))
      )
        return
      await bridge.submit({
        action,
        external_request_id: ongoing.id,
        expected_revision: ongoing.revision,
      })
      await read(run.id, true)
      request.setNotice('요청 상태를 갱신했습니다.')
    })
  const prepare = () =>
    request.run(async () => {
      const req =
        ongoing ||
        (
          await send({
            action: 'request_prepare',
            job_id: node.id,
            tool_contract_id: node.tool_contract_id || node.tool_reference?.contract_id,
            request_reason: note,
          })
        ).request
      // The server now owns the prepared reason. Do not carry this edit's
      // base revision into a different job or a replacement request.
      if (!ongoing) clear()
      if (req.state === 'approval_pending') {
        request.setNotice('승인 대기 중입니다.')
        return
      }
      const value = await bridge.submit({
        action: 'request_intent',
        external_request_id: req.id,
        expected_revision: req.revision,
      })
      setIntent({ ...value, request: value.request || req })
    })
  function dispatch() {
    if (!canDispatch) return
    request.run(async () => {
      const { request: info, intent_token } = intent
      setIntent(null)
      await bridge.submit({
        action: 'request_dispatch',
        external_request_id: info.id,
        expected_revision: info.revision,
        intent_token,
      })
      clear()
      await read(run.id, true)
      request.setNotice('요청을 보냈습니다. 처리 상태를 확인하세요.')
    })
  }

  const early86 = livePlan && !item && linked.length > 0 && !paused
  const editFields86 = canDo && job.can_execute && fields.length > 0 && (
    <section className={'aStack inputs86' + (saved ? '' : ' pending86')}>
      <div className="row">
        <h3>작업 입력</h3>
        <span className="grow" />
        <button className="btn" onClick={save} disabled={saved || stale}>
          <Save size={15} />
          입력 저장
        </button>
      </div>
      {fields.map((f) => (
        <JobInput
          key={f.id}
          {...{ run, node, values, loadOptions, bridge }}
          tablePreview={(rows) => {
            sheets.current[f.id] = rows
          }}
          field={f}
          people={ws.people || []}
          change={(v) => update(f.id, v)}
        />
      ))}
      {caseKey && fields.some((x) => x.id === caseKey && x.type === 'text') && (
        <div className="examples84">
          <small>내장 조회 예시</small>
          <div>
            {[
              ['EQ-0007', '이상'],
              ['EQ-0001', '정상'],
              ['EQ-EMPTY', '결과 없음'],
              ['EQ-FAIL', '호출 실패'],
            ].map(([value, label]) => (
              <button
                key={value}
                className="btn"
                aria-pressed={(values[caseKey] ?? job.effective_inputs[caseKey]) === value}
                type="button"
                onClick={() => update(caseKey, value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
  function note86(focus = false) {
    const box = paper.current?.querySelector('.decide86 textarea')
    if (!box) return
    if (focus) box.focus({ preventScroll: true })
    box.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  return (
    <>
      <div className="aScroll" ref={paper}>
        <fieldset
          className={'aPaper' + (slim86 ? ' human86' : '') + (livePlan ? ' active86' : '')}
          disabled={request.pending}
        >
          <div>
            {!target && (
              <small>
                {flow.stages.find((s) => s.node.id === stage.id)?.no}단계　{stage.name}
              </small>
            )}
            <div className="row wrap">
              {!target && (
                <h2>
                  {no} {node.name}
                </h2>
              )}
              {job.status === 'pending' ? (
                <span className={livePlan && canDo && !job.permission_reason ? 'aMode ready86' : 'aMode'}>
                  {!run.can_write
                    ? '조회 전용'
                    : !unlocked(node.id)
                      ? '선행 작업 대기'
                      : job.permission_reason
                        ? '권한 확인'
                        : '수행 가능'}
                </span>
              ) : priorHold || (lastDecision && node.route?.judge) ? (
                <VerdictBadge event={lastDecision} />
              ) : (
                <State value={job.status} />
              )}
            </div>
            {myClaim && (
              <div className="row wrap">
                <small>내가 맡은 작업</small>
                {releaseReady ? (
                  <button
                    className="link"
                    disabled={stale || locks.dirty || offline}
                    onClick={async () => {
                      if (
                        await ask(
                          '작업 맡기를 해제할까요?',
                          '저장한 판정은 유지되고 다른 담당자가 이 작업을 이어서 수행할 수 있습니다.',
                          '맡기 해제',
                        )
                      )
                        execute('release_task')
                    }}
                  >
                    맡기 해제
                  </button>
                ) : (
                  <small>진행 중인 요청과 처리 결과를 먼저 확인하세요.</small>
                )}
              </div>
            )}
            {node.manual_outputs?.length > 0 && (
              <p className="aText">
                <b>직접 확인할 항목</b> · {node.manual_outputs.join(' · ')}
              </p>
            )}
            {[...new Set([node.instructions, node.description].filter(Boolean))].map((t, i) => (
              <p className="aText" key={i}>
                {t}
              </p>
            ))}
          </div>
          <Proof83 {...{ run, node, flow, past }} attempt={item} />
          {early86 && editFields86}
          {!slim86 && node.completion?.rule && (
            <div className="ruleInfo82">
              <CheckCircle2 size={15} />
              <p>
                <b>완료 기준</b> {node.completion.rule}
              </p>
            </div>
          )}
          {priorHold && (
            <div className="handover82">
              <strong>인계 메모 · 이 작업에서 대기 중</strong>
              <p>{lastDecision.note || '남은 내용을 확인하고 다시 판정하세요.'}</p>
              <small>
                {lastDecision.actor} · {date(lastDecision.at)} ·{' '}
                {job.claim_actor ? '내가 담당 중' : '다음 담당자가 이어서 확인할 수 있습니다.'}
              </small>
            </div>
          )}
          {livePlan && linked.length > 0 && (
            <ExecutionScope run={run} node={node} ops={available} only={single?.id} />
          )}
          {!slim86 && !!requires(run.definition, node, run.jobs).length && (
            <div className="aList">
              <b>선행 작업</b>
              {requires(run.definition, node, run.jobs).map((id) => {
                const j = flow.jobs.find((row) => row.node.id === id)
                if (!j) return null
                return (
                  <button key={id} className="aLink" onClick={() => pick(id)}>
                    {unlocked(id) ? <CheckCircle2 size={14} /> : <LockKeyhole size={14} />}
                    <span>
                      {j.no} {j.node.name}
                    </span>
                    {j.node.route?.judge && run.jobs[id].timeline?.length ? (
                      <VerdictBadge event={run.jobs[id].timeline.at(-1)} />
                    ) : (
                      <State value={run.jobs[id].status} />
                    )}
                    <ChevronRight size={14} />
                  </button>
                )
              })}
            </div>
          )}
          {node.review_source && job.status !== 'excluded' && (
            <ReviewSource run={run} source={node.review_source} item={item} pick={pick} />
          )}
          {linked.length > 0 && (
            <details
              className="u71-runinfo chain83"
              open={(!item && (!target || linked.length > 1 || !!single)) || paused || undefined}
            >
              <summary>
                연결된 API ·{' '}
                {linked.length === 1
                  ? connName(linked[0], pin(available, linked[0]))
                  : linked.length + '개'}
              </summary>

              {paused && nextLink && (
                <p>
                  앞선 조회 결과를 사용합니다. 다음 순서는{' '}
                  <b>{connName(nextLink, pin(available, nextLink))}</b>입니다.
                </p>
              )}
              {single && !canStep && !paused && nextLink && (
                <p>먼저 {connName(linked[0], pin(available, linked[0]))}을 수행하세요.</p>
              )}
              {single && (
                <button className="link" onClick={() => pick(node.id)}>
                  작업 전체 보기
                </button>
              )}
              <ol className="c71-chain-list">
                {linked.map((link, index) => {
                  const operation = pin(available, link)
                  const previous = flow.jobs.slice(
                    0,
                    flow.jobs.findIndex((j) => j.node.id === node.id),
                  )
                  return (
                    <li key={link.id} aria-current={single?.id === link.id ? 'step' : undefined}>
                      <span>{index + 1}</span>
                      <div>
                        <b>{connName(link, operation)}</b>
                        <small>
                          {connectionSummary(
                            link,
                            operation,
                            sourcesFor(previous, node, index, available),
                          )}
                        </small>
                      </div>
                    </li>
                  )
                })}
              </ol>
              {node.human_confirmation !== false && (
                <p>{node.confirmation_notes || '조회 결과를 확인한 후 다음 작업을 진행하세요.'}</p>
              )}
            </details>
          )}
          {binding && <Operation {...{ flow, run, node, op, job, pick }} />}
          {job.status === 'excluded' && (
            <p className="aHint">이번 회차의 수행 조건에 해당하지 않아 제외된 작업입니다.</p>
          )}
          {job.reason && <p className="aHint">{job.reason}</p>}
          {job.failure_handled && lastDecision?.verdict !== 'unchecked' && (
            <p className="aHint">
              {next
                ? '조회 결과 없이 지정한 경로로 이어갑니다.'
                : '조회에 실패했습니다. 다시 시도하거나 ' +
                  unverified(run.definition.name) +
                  '으로 회차를 마칠 수 있습니다.'}
            </p>
          )}
          {(!canDo || !job.can_execute) &&
            fields
              .filter((f) => f.type === 'files' && job.effective_inputs[f.id]?.length)
              .map((field) => (
                <FileField
                  key={field.id}
                  {...{ field, run, bridge, readonly: true, value: job.effective_inputs[field.id] }}
                />
              ))}
          {item?.result?.connections?.length > 0 && (
            <div className="row wrap">
              <button
                className="btn"
                onClick={() =>
                  downloadResults(item.result.connections, node, item.inputs, past ? {} : sheets.current)
                }
              >
                조회 결과 엑셀로 받기
              </button>
              {fields.some((f) => f.purpose === 'analysis') && (
                <button
                  className="btn"
                  onClick={() =>
                    download(
                      '분석 보고서.txt',
                      item.result.connections
                        .flatMap((c) =>
                          c.items.map((row) =>
                            Object.entries(row.row)
                              .map(([k, v]) => (c.field_labels[k] || k) + ' · ' + asText(v))
                              .join('\n'),
                          ),
                        )
                        .join('\n\n'),
                    )
                  }
                >
                  분석 보고서 받기
                </button>
              )}
            </div>
          )}
          {(job.permission_reason || (!run.can_write && !finished)) && (
            <p className="aHint">
              {permissionReasons[job.permission_reason || run.permission_reason] ||
                '이 회차는 읽기 전용입니다.'}
            </p>
          )}
          {!past && (
            <JobSettings
              {...{
                run,
                node,
                job,
                ws,
                editable,
                bridge,
                loadOptions,
                locks,
                request,
                read,
                trial,
                offline,
              }}
            />
          )}
          {!early86 && editFields86}
          {canDo && job.can_execute && node.mode === 'ai' && (
            <div>
              <Field
                label="실행 모델"
                value={selectedModel}
                change={setModel}
                disabled={!modelOptions.length}
                options={[
                  ['', modelOptions.length ? '모델 선택' : '사용 가능한 모델 없음', true],
                  ...modelOptions.map((m) => [m.id, m.name || m.id]),
                ]}
              />
              {needsModel && (
                <small>
                  {modelOptions.length
                    ? '실행할 모델을 선택하세요.'
                    : '모델 연결과 사용 권한을 확인하세요.'}
                </small>
              )}
            </div>
          )}
          {item && !(human && priorHold && !past) && (
            <details
              className="full83"
              open={past || attempts.length > 1 || !!item.verdicts?.length || undefined}
            >
              <summary>
                {item.result?.connections ? '전체 결과와 입력 출처' : '기록한 판정'} · {item.number}차
              </summary>
              <Evidence
                {...{ attempt, run, pick, item }}
                activeApi={single?.id}
                actor={data.actor_id}
                recheck={locks.dirty ? undefined : () => request.run(() => read(run.id, true))}
                choose={(id) => {
                  if (!locks.dirty) focusAttempt(id === attempt?.id ? '' : id)
                  else
                    request.setError(
                      '입력한 내용이 있습니다. 판정을 기록하거나 입력을 취소한 뒤 시도를 바꾸세요.',
                    )
                }}
                all={attempts}
              />
            </details>
          )}
          {!past && (job.result_stale || job.status === 'review_required') && (
            <p className="aMessage err">
              입력 또는 원천 결과가 변경되었습니다.{' '}
              {change
                ? '이전 요청은 기록에 남습니다. 변경된 값을 확인하고 새 요청을 준비하세요.'
                : '다시 수행한 뒤 결과를 확인하세요.'}
            </p>
          )}
          {!past && !graphReview && checks.length > 0 && (
            <section className="aList">
              <b>확인 항목</b>
              {checks.map((item) => {
                const prior = approved.find((a) => a.item_id === item.id)
                const checked = prior?.verdict === 'completed'
                return (
                  <label key={item.id} className="aTick">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        !!prior ||
                        !canDo ||
                        !job.can_decide ||
                        !job.can_execute ||
                        !saved ||
                        stale ||
                        done ||
                        (!human && (!review || changedAttempt || job.status === 'review_required'))
                      }
                      onChange={() =>
                        execute(human ? 'human_confirm' : 'decide', {
                          item_id: item.id,
                          verdict: 'completed',
                          ...(human
                            ? {}
                            : { attempt_id: attempt.id, result_revision: job.result_revision }),
                        })
                      }
                    />
                    <span>
                      {asText(item.name || item.title || item.label || item.id)}
                      {(item.criterion || item.pass_criteria) && (
                        <small> · {asText(item.criterion || item.pass_criteria)}</small>
                      )}
                      {prior && !checked && <small> · {statusName(prior.verdict)}</small>}
                    </span>
                  </label>
                )
              })}
              <small>항목마다 확인하는 즉시 기록됩니다.</small>
            </section>
          )}
          {!past &&
            graphReview &&
            checks.length > 0 &&
            (shouldDecide || done || lastDecision?.verdict === 'unchecked') && (
              <section className="aList tick83">
                <b>
                  확인 항목 · {checked83.length} / {checks.length}
                </b>
                {checks.map((c) => (
                  <label key={c.id} className="aTick">
                    <input
                      type="checkbox"
                      checked={checked83.includes(c.id)}
                      disabled={!shouldDecide || !saved || stale || changedAttempt || !job.can_execute}
                      onChange={(e) => {
                        dirty()
                        check({ ...ticks, [c.id]: e.target.checked })
                      }}
                    />
                    <span>{c.name || c.title || c.label}</span>
                  </label>
                ))}
                {shouldDecide && !slim86 && (
                  <small>
                    {remainingChecks
                      ? '확인한 항목을 선택하세요. 점검할 수 없다면 확인 불가를 선택하세요.'
                      : '담당자 판정과 함께 기록됩니다.'}
                  </small>
                )}
              </section>
            )}
          {!past && change && (
            <div className="aStack">
              {trial ? (
                <p>시험 회차에서는 변경 요청을 보내지 않습니다.</p>
              ) : ongoing ? (
                <>
                  <p>
                    요청 상태 · {statusName(ongoing.state)} {ongoing.request_reason}
                  </p>
                  {ongoing.state === 'approval_pending' &&
                    job.can_review_request &&
                    ongoing.actor !== data.actor_id &&
                    !ongoing.approvals?.some((a) => a.actor === data.actor_id) && (
                      <button className="btn" onClick={() => updateRequest('request_approve')}>
                        요청 승인
                      </button>
                    )}
                  {['approval_pending', 'prepared', 'ready'].includes(ongoing.state) &&
                    ongoing.actor === data.actor_id &&
                    job.can_request && (
                      <button className="btn" onClick={() => updateRequest('request_cancel')}>
                        요청 취소
                      </button>
                    )}
                  {job.can_reconcile &&
                    ['requested', 'accepted', 'running', 'reported_complete', 'unknown'].includes(
                      ongoing.state,
                    ) && (
                      <button className="btn" onClick={() => updateRequest('request_reconcile')}>
                        상태 다시 확인
                      </button>
                    )}
                </>
              ) : (
                canDo &&
                !done && (
                  <Field
                    label="요청 사유"
                    value={note}
                    rows={2}
                    change={(v) => {
                      dirty()
                      setNote(v)
                    }}
                  />
                )
              )}
            </div>
          )}
          {ai && review && !past && (
            <section className="aStack">
              {shouldDecide ? (
                <>
                  <Field
                    label="검토 본문"
                    rows={7}
                    value={reviewText ?? proposed}
                    maxLength={20000}
                    change={(v) => {
                      dirty()
                      editReview(v)
                    }}
                  />
                  <div className="row wrap">
                    <small>원본을 유지하고 검토 본문을 별도로 저장합니다.</small>
                    <span className="grow" />
                    <button
                      className="btn"
                      disabled={!changedText || !saved || stale || changedAttempt}
                      onClick={() =>
                        execute('save_review_draft', {
                          text: reviewText,
                          attempt_id: attempt.id,
                          result_revision: job.result_revision,
                          review_revision: reviewed?.revision || 0,
                        })
                      }
                    >
                      검토 본문 저장
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <b>검토 본문</b>
                  <p className="aText">{proposed}</p>
                </>
              )}
            </section>
          )}
          {shouldDecide && saved && !changedText && (
            <section className="aStack decide86">
              {!human && (list || each) ? (
                <>
                  <h3>{list ? '결과에 포함할 항목' : '항목별 판정'}</h3>
                  {items.map((item) => {
                    const label = item.title || item.name || item.id
                    const prior = approved.find((d) => d.item_id === item.id)
                    if (list)
                      return (
                        <label key={item.id} className="aTick">
                          <input
                            type="checkbox"
                            checked={included(item)}
                            onChange={(e) => {
                              dirty()
                              check({ ...ticks, [item.id]: e.target.checked })
                            }}
                          />
                          {label}
                        </label>
                      )
                    return (
                      <Field
                        key={item.id}
                        label={label}
                        disabled={!!prior}
                        value={prior?.verdict || ticks[item.id]}
                        change={(v) => {
                          dirty()
                          check({ ...ticks, [item.id]: v })
                        }}
                        options={[['', '판정 선택'], ...choices]}
                      />
                    )
                  })}
                </>
              ) : (
                <div>
                  <span className="aLabel">
                    {node.route?.judge ? '담당자 판정 · 다음 작업 선택' : '담당자 판정'}
                  </span>
                  <div className="aChoices">
                    {judgments.map((j, i) => (
                      <button
                        key={i}
                        aria-pressed={selection === String(i)}
                        onClick={() => {
                          dirty()
                          choose(String(i))
                          if (slim86 && (requireProof || judgments[i].status === 'unchecked'))
                            requestAnimationFrame(() => note86())
                        }}
                      >
                        {j.label}
                      </button>
                    ))}
                  </div>
                  {incomplete ? (
                    <p className="notice83" role="status">
                      확인하지 못한 사유를 기록하고 이 회차를 {unverified(run.definition.name)}으로
                      종료합니다. 다음 작업은 진행하지 않습니다.
                    </p>
                  ) : (
                    <DecisionHint node={node} flow={flow} verdict={decision?.status} />
                  )}
                </div>
              )}
              <Field
                label={
                  list
                    ? '선택 변경 사유'
                    : incomplete
                      ? '확인하지 못한 사유 (필수)'
                      : requireProof && !holds
                        ? human
                          ? '확인 메모 (필수)'
                          : '확인 근거 (필수)'
                        : holds
                          ? '인계 메모' + (requireProof ? ' (필수)' : '')
                          : node.confirmation_note_required
                            ? '확인 내용 (필수)'
                            : '확인 내용'
                }
                rows={slim86 ? 2 : 3}
                value={note}
                placeholder="확인한 내용이나 인계할 사항을 적어 주세요."
                maxLength={4000}
                change={(v) => {
                  dirty()
                  setNote(v)
                }}
              />
            </section>
          )}
          {!linked.length && node.confirmation_notes && (
            <p className="aText">{node.confirmation_notes}</p>
          )}
          {slim86 && (node.completion?.rule || requires(run.definition, node, run.jobs).length > 0) && (
            <details className="moreRun86">
              <summary>
                {[
                  node.completion?.rule && '완료 기준',
                  requires(run.definition, node, run.jobs).length > 0 && '선행 작업',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </summary>
              {node.completion?.rule && <p className="aText">{node.completion.rule}</p>}
              {!!requires(run.definition, node, run.jobs).length && (
                <div className="aList">
                  {requires(run.definition, node, run.jobs).map((id) => {
                    const j = flow.jobs.find((row) => row.node.id === id)
                    if (!j) return null
                    return (
                      <button key={id} className="aLink" onClick={() => pick(id)}>
                        {unlocked(id) ? <CheckCircle2 size={14} /> : <LockKeyhole size={14} />}
                        <span>
                          {j.no} {j.node.name}
                        </span>
                        {j.node.route?.judge && run.jobs[id].timeline?.length ? (
                          <VerdictBadge event={run.jobs[id].timeline.at(-1)} />
                        ) : (
                          <State value={run.jobs[id].status} />
                        )}
                        <ChevronRight size={14} />
                      </button>
                    )
                  })}
                </div>
              )}
            </details>
          )}
          {(stale || (changedAttempt && locks.dirty)) && (
            <div className="aStack">
              <p className="aMessage err">
                다른 곳에서 회차가 변경되었습니다. 새 값을 확인하고 다시 입력하세요.
              </p>
              <button
                className="btn"
                onClick={() => {
                  clear()
                  setBase(job.current_attempt)
                }}
              >
                내 입력을 지우고 현재 값 보기
              </button>
            </div>
          )}
        </fieldset>
      </div>
      <div className={'aFoot' + (act86 ? ' acting86' : '')}>
        <Message state={request} />
        {!!todo86 && !request.error && (
          <span role="status" className="toDo86">
            {/메모|사유/.test(todo86) ? (
              <button type="button" className="link" onClick={() => note86(true)}>
                {incomplete ? '사유 작성' : '메모 작성'}
                <ChevronRight size={13} />
              </button>
            ) : (
              todo86
            )}
          </span>
        )}
        {locks.dirty && (
          <button
            className="link"
            disabled={request.pending}
            onClick={() => {
              clear()
              setBase(job.current_attempt)
              request.setError('')
            }}
          >
            입력 취소
          </button>
        )}
        <div className="row wrap">
          {sequence ? (
            <button className="btn" disabled={sequence.stopping} onClick={stopSequence}>
              {sequence.stopping
                ? '작업이 끝나면 중단'
                : sequence.index + ' / ' + sequence.total + ' · 연속 조회 중단'}
            </button>
          ) : (
            continuous &&
            !single &&
            canDo &&
            (!attempt || paused) && (
              <button
                className="btn"
                disabled={request.pending || offline || locks.dirty || stale}
                onClick={continuous}
              >
                {stageOnly ? '이 단계만 수행' : '연속 조회'}
              </button>
            )
          )}
          {!sequence && nextLink && !canStep && canDo && job.can_execute && (
            <button
              className="btn primary"
              disabled={request.pending || offline || locks.dirty}
              onClick={() => pick(node.id, '', { mode: 'api', api: nextId })}
            >
              {paused ? '다음 API 열기' : '첫 API 열기'} <ArrowRight size={15} />
            </button>
          )}
          {!sequence &&
            !human &&
            !change &&
            canDo &&
            job.can_execute &&
            canStep &&
            !(stageOnly && continuous) && (
              <button
                className={'btn ' + (!attempt || paused || job.result_stale ? 'primary' : '')}
                disabled={
                  needsModel ||
                  !!missingInput ||
                  !saved ||
                  request.pending ||
                  stale ||
                  locks.dirty ||
                  job.tool_connection_required
                }
                onClick={async () => {
                  if (
                    attempt &&
                    !paused &&
                    !(await ask(
                      single ? '이 API만 다시 조회할까요?' : '작업을 다시 실행할까요?',
                      single
                        ? '“' +
                            connName(single, pin(available, single)) +
                            '”만 새로 조회합니다. 다음 API는 실행하지 않습니다.'
                        : '“' + node.name + '”을 새로 실행합니다. 이전 시도와 판정은 기록에 남습니다.',
                      '다시 실행',
                    ))
                  )
                    return
                  const sending = single
                    ? [single]
                    : paused
                      ? linked.slice(linked.findIndex((l) => l.id === nextId))
                      : linked
                  const uploads = fields.filter(
                    (f) =>
                      f.type === 'files' &&
                      f.purpose === 'analysis' &&
                      (!linked.length ||
                        sending.some((l) => Object.values(l.inputs).some((s) => s.input === f.id))),
                  )
                  if (
                    uploads.length &&
                    !(await ask(
                      '원본 파일을 분석 API로 보낼까요?',
                      uploads
                        .map((f) => {
                          const op = pin(
                            available,
                            linked.find((l) => l.id === f.source?.api_connection_id) || linked[0],
                          )
                          return (
                            (op?.name || node.name) +
                            ' · ' +
                            (op?.url || '') +
                            ' · ' +
                            (job.effective_inputs[f.id] || []).map((x) => x.name).join(', ')
                          )
                        })
                        .join(' / ') + ' · 실제 API로 변경 요청이 전송됩니다.',
                      '파일 전송 및 분석',
                    ))
                  )
                    return
                  execute('execute_job', {
                    ...(single ? { connection_id: single.id } : {}),
                    ...(uploads.length ? { confirm_file_send: true } : {}),
                    ...(node.mode === 'ai' ? { model_id: selectedModel } : {}),
                  })
                }}
              >
                <Play size={15} />
                {single
                  ? '이 API만 조회'
                  : paused
                    ? '남은 API 이어서 수행'
                    : attempt
                      ? '다시 실행'
                      : stageOnly
                        ? '이 단계만 수행'
                        : linked.length
                          ? '연결된 API 실행'
                          : binding
                            ? 'API 실행'
                            : '작업 실행'}
              </button>
            )}
          {canDo &&
            !done &&
            change &&
            !trial &&
            job.can_request &&
            operations &&
            (!ongoing || (ongoing.state === 'ready' && ongoing.actor === data.actor_id)) && (
              <button
                className="btn primary"
                disabled={request.pending || stale || !saved}
                onClick={prepare}
              >
                요청 확인
              </button>
            )}
          {shouldDecide && (
            <button
              className="btn primary"
              disabled={
                request.pending ||
                !hasVerdict ||
                !saved ||
                changedText ||
                stale ||
                changedAttempt ||
                (requireProof && !note.trim()) ||
                (!incomplete && !holds && remainingChecks > 0)
              }
              onClick={decide}
            >
              <Check size={16} />
              {incomplete
                ? unverified(run.definition.name) + '으로 기록'
                : holds
                  ? note.trim()
                    ? '보류하고 메모 남기기'
                    : '보류 기록'
                  : human
                    ? '판정 기록'
                    : '결과 확정'}
            </button>
          )}
          {(!canDo || done || job.failure_handled) && !past && !finished && next && (
            <button
              className="btn primary go82"
              title={'다음 작업 · ' + next.no + ' ' + next.node.name}
              disabled={request.pending}
              onClick={() => pick(next.node.id)}
            >
              <span>
                다음 작업 · {next.no} {next.node.name}
              </span>
              <ArrowRight size={15} />
            </button>
          )}
          {complete && !finished && <small>필수 작업을 모두 마쳤습니다.</small>}
          {!saved ? (
            <small>입력을 먼저 저장하세요.</small>
          ) : (
            !!missingInput && (
              <small>입력 필요 · {missingInput.name || missingInput.label || missingInput.id}</small>
            )
          )}
          {changedText && <small>검토 본문을 먼저 저장하세요.</small>}
        </div>
      </div>
      {intent && (
        <Modal
          title={node.request_contract?.confirmation_title || '변경 요청 확인'}
          close={() => setIntent(null)}
        >
          <div className="aStack">
            <h3>{node.name}</h3>
            <p>{intent.request.impact || '대상 시스템의 상태를 변경하는 요청입니다.'}</p>
            <div className="aResult">
              <pre tabIndex={0}>
                {JSON.stringify(intent.request.inputs || job.effective_inputs, null, 2)}
              </pre>
            </div>
            <p>요청 사유 · {intent.request.request_reason || '미기재'}</p>
            {canDispatch ? (
              <p>요청자·시각·사유가 기록됩니다. 완료 보고 후 효과를 별도로 확인하세요.</p>
            ) : (
              <p role="alert" className="aMessage err">
                현재 요청을 전송할 수 없습니다. 창을 닫고 회차와 요청 상태를 다시 확인하세요.
              </p>
            )}
            <div className="row">
              <button className="btn" onClick={() => setIntent(null)}>
                취소
              </button>
              <button
                className="btn primary"
                disabled={request.pending || !canDispatch}
                onClick={dispatch}
              >
                요청 보내기
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
