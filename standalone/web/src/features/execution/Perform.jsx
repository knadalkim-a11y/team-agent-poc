import '../connections/connections.css'
import '../builder/author.css'
import { InlineStatus } from '../../shared/InlineStatus.jsx'
import { OutcomeStatus, Outcome } from '../../shared/dataflow/Outcome.jsx'
import { useConfirmation } from '../../shared/Confirmation'
import { approveFiles, cancelledSend, forwardedFiles } from '../../domain/execution/fileSend.js'
import { planForRun, countHint } from '../../domain/graph/impact.js'
import React, { useEffect, useState, useMemo, useRef } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  CircleMinus,
  History,
  LockKeyhole,
  Play,
  RefreshCw,
  ChevronRight,
} from 'lucide-react'
import { useWork, State, Icon } from '../../shared/WorkspaceUI.jsx'
import { categories, closed, date } from '../../domain/graph/model.js'
import { Banner, Road, Field, Wait, useLoad, useAction, Message } from '../../shared/ActionUI.jsx'
import {
  startingFactory,
  outline,
  assertVersion,
  newId,
  canStartAt,
  canFinishRun,
  availableJob,
  readSequence,
  progressText,
} from '../../domain/graph/actions.js'
import Task from './Task.jsx'
import { canRoute, outcomeTitle } from '../../domain/graph/routing.js'
import { RunMap } from './RunMap.jsx'

const titleOf = (action) =>
  action.kind === 'trial'
    ? '초안 실행'
    : action.kind === 'record'
      ? '수행 결과'
      : action.runId
        ? '업무 수행'
        : '전체 실행'
const paramsOf = (action) => ({
  workflow_id: action.workflowId,
  system_id: action.systemId,
  ...(action.factoryId ? { factory_id: action.factoryId } : {}),
})
export default function Perform(props) {
  const { action, bridge } = props
  const state = useLoad(async (signal) => {
    const target = paramsOf(action)
    const ws = await bridge.inspect(
      'state',
      { ...target, ...(action.runId ? { run_id: action.runId } : {}) },
      signal,
    )
    if (action.runId) {
      if (ws.run?.id !== action.runId || ws.run.workflow_id !== action.workflowId)
        throw Error('해당 회차를 열 수 없습니다.')
    } else {
      assertVersion(ws.workflow, action)
      if (action.kind === 'trial' && (!ws.workflow.draft || action.draftHash !== ws.workflow.draft_hash))
        throw Error('저장된 초안이 변경되었습니다. 다시 열어 주세요.')
    }
    return ws
  }, [])
  return state.value ? (
    <Session key={state.value.run?.id || action.key} ws={state.value} {...props} />
  ) : (
    <Wait state={state} title={titleOf(action)} />
  )
}
function Session({ action, bridge, ws, locks, finish, replaceAction, back }) {
  const ask = useConfirmation()
  const { Header, initial, refresh } = useWork()
  const trial = action.kind === 'trial'
  const [run, setRun] = useState(action.runId ? ws.run : null)
  const [opened, setOpened] = useState(ws.workflow_active_runs || [])
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [operations, setOperations] = useState(null)
  const request = useAction(locks)
  const def = run?.definition || (trial ? ws.workflow.draft : ws.workflow.published)
  const flow = useMemo(() => outline(def), [def])
  const factories = ws.factories.filter((f) => f.system_id === action.systemId)
  const [factory, choose] = useState(() =>
    startingFactory(def.execution_scope, action.factoryId || initial.factory, factories),
  )
  const needFactory = def.execution_scope === 'factory'
  const allowFactory = def.execution_scope !== 'system'
  const target = { ...paramsOf(action), factory_id: allowFactory ? factory : '' }
  const allowed = (id) => trial || canStartAt(ws.capabilities.start_access, action.systemId, id)
  const readOnly = !allowed(target.factory_id) && (!needFactory || !!factory)
  // Only this signed-in window holds the key, and a trial never becomes a real run.
  const [windowKey] = useState(() => {
    if (!trial) return ''
    bridge.memory.tryWindow ??= newId('try')
    return bridge.memory.tryWindow
  })
  const trialKey = trial ? { try_window: windowKey, trial_scope: action.trialScope } : {}
  const previewStages =
    !trial || !action.trialScope
      ? flow.stages
      : flow.stages
          .map((stage) => ({
            ...stage,
            items: stage.items.filter(
              (j) =>
                action.trialScope.id === (action.trialScope.kind === 'stage' ? stage.node.id : j.node.id),
            ),
          }))
          .filter((stage) => stage.items.length)
  const previous = useLoad(
    async (signal) => {
      if (!trial || (needFactory && !factory)) return null
      return (await bridge.inspect('trial', { ...target, ...trialKey }, signal)).try || false
    },
    [factory],
  )
  const active = useRef(true)
  const serial = useRef(0)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      serial.current++
    }
  }, [])
  async function read(id, op = false) {
    const current = ++serial.current
    try {
      const scope = { ...paramsOf(action), run_id: id }
      const state = trial
        ? await bridge.inspect('trial', { ...target, ...trialKey })
        : await bridge.inspect('state', scope)
      if (!active.current || serial.current !== current) return
      const next = trial ? state.try : state.run
      if (!next || next.id !== id || next.workflow_id !== action.workflowId)
        throw Error('회차에 접근할 수 없습니다.')
      setRun((prev) => (prev && next.revision < prev.revision ? prev : next))
      setError('')
      setOffline(false)
      if (trial) setOperations(state.operations)
      else if (op) {
        const ops = await bridge
          .inspect('operations', { system_id: next.system_id, run_id: id })
          .catch(() => null)
        if (active.current && current === serial.current) setOperations(ops)
      }
      if (active.current && serial.current === current) return next
    } catch (e) {
      if (!active.current || current !== serial.current) return
      // An unavailable server must not discard a pending judgment. Permission
      // errors and missing runs still hide the entire snapshot immediately.
      if (e instanceof TypeError || e.status >= 500 || e.status === 429) setOffline(true)
      else setError(e.message || '회차를 다시 확인하세요.')
    }
  }
  async function start(restart = false) {
    const prior = previous.value
    const command = trial
      ? {
          action: restart ? 'try_restart' : 'try_open',
          ...trialKey,
          ...(restart ? { run_id: prior.id } : {}),
        }
      : { action: 'start_run', version: action.version, graph_run: true, inputs: {} }
    const current = await bridge.inspect('state', target)
    assertVersion(current.workflow, action)
    if (!trial && !canStartAt(current.capabilities.start_access, action.systemId, target.factory_id))
      throw Error('이 위치의 수행 권한이 변경되었습니다. 절차를 다시 열어 주세요.')
    if (trial && action.draftHash !== current.workflow.draft_hash)
      throw Error('초안이 변경되었습니다. 편집기를 다시 열어 주세요.')
    if (
      restart &&
      !(await ask(
        '초안을 다시 실행할까요?',
        '이 창의 이전 실행을 끝내고 저장한 초안으로 시작합니다. 진행 중인 수행에는 영향이 없습니다.',
        '초안 다시 실행',
        true,
      ))
    )
      return
    // A colleague may have started since the list or the preparation
    // screen loaded. Offer that authorized run, never repeat the start.
    if (!trial && current.workflow_active_runs?.length) {
      setOpened(current.workflow_active_runs)
      return
    }
    let res
    try {
      res = await bridge.submit({
        ...target,
        ...command,
        expected_revision: restart ? prior.revision : current.workflow.revision,
      })
    } catch (error) {
      if (!trial && ['factory_run_active', 'system_run_active'].includes(error.code)) {
        const fresh = await bridge.inspect('state', target)
        if (fresh.workflow_active_runs?.length) {
          setOpened(fresh.workflow_active_runs)
          return
        }
      }
      throw error
    }
    if (!res.run) throw Error('진행 중인 업무를 확인해 주세요.')
    setRun(res.run)
  }
  // Refresh the procedure count once at the transition, not on every job.
  const realRunOpen = action.kind === 'work' && !!run && !closed(run)
  useEffect(() => {
    if (realRunOpen) void refresh(true)
  }, [realRunOpen, refresh])
  const running = run && Object.values(run.jobs).some((j) => j.status === 'running')
  useEffect(() => {
    if (!run?.id) return
    void read(run.id, true)
    const sync = () => {
      if (!locks.pending && !document.hidden) void read(run.id, true)
    }
    const timer = setInterval(sync, running ? 2000 : 30000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      serial.current++
    }
  }, [run?.id, running])
  async function send(command, base = run) {
    serial.current++
    let result
    try {
      result = await bridge.submit({
        ...command,
        run_id: run.id,
        expected_revision: base.revision,
        ...trialKey,
      })
    } catch (err) {
      // A failed read can leave a saved attempt even when the command returned HTTP 400.
      if (command.action === 'execute_job' && err.status === 400) {
        const current = await read(run.id, true)
        const saved = current?.jobs[command.job_id]
        const next = current?.definition.nodes[current.path?.current]
        // Only replace the generic notice when the server recorded a new,
        // handled failure. An uncertain call or an older attempt cannot advance.
        if (
          err.code === 'api_http_error' &&
          saved?.failure_handled &&
          saved.current_attempt &&
          saved.current_attempt !== base.jobs[command.job_id]?.current_attempt &&
          next
        )
          throw Error('API 호출에 실패했습니다. ‘' + next.name + '’에서 계속하세요.')
      }
      throw err
    }
    locks.dirty = false
    if (result.run?.id === run.id) setRun(result.run)
    const current = await read(run.id, true)
    return { ...result, current }
  }
  const edit = () =>
    replaceAction({ kind: 'edit', systemId: action.systemId, workflowId: action.workflowId })
  if (error) return <Wait title="업무 수행" state={{ error, reload: () => read(run.id, true) }} />
  if (run)
    return (
      <Run
        {...{
          action,
          locks,
          run,
          flow,
          operations,
          ws,
          request,
          send,
          edit,
          finish,
          read,
          trial,
          bridge,
          loadOptions: (query, signal) => bridge.inspect('options', { ...query, ...trialKey }, signal),
          offline,
        }}
      />
    )
  const existing = trial && previous.value
  const resumeOnly = !trial && opened.length > 0
  return (
    <>
      <Header title={titleOf(action)}>
        {trial && (
          <button className="btn" disabled={request.pending} onClick={edit}>
            편집으로
          </button>
        )}
      </Header>
      <div className="aPrep">
        <div className="aStack">
          <div className="aKicker">
            <span>{def.system_id}</span>
            <span>{categories[def.category]}</span>
            <span>{trial ? '저장한 초안' : '게시 ' + action.version + '판'}</span>
          </div>
          <h2>{def.name}</h2>
          <p>{def.description || '업무 범위와 순서를 확인하세요.'}</p>
          {!resumeOnly && allowFactory && (needFactory || factories.length > 0) && (
            <Field
              label="공장"
              disabled={request.pending}
              options={[
                ['', needFactory ? '공장 선택' : '공장 지정 안 함' + (allowed('') ? '' : ' · 조회 전용')],
                ...factories.map((f) => [f.id, allowed(f.id) ? f.name : f.name + ' · 조회 전용']),
              ]}
              value={factory}
              change={choose}
            />
          )}
          {resumeOnly && (
            <div className="aList">
              <h3>진행 중인 업무</h3>
              {opened.map((r) => (
                <button
                  className="jump"
                  key={r.id}
                  disabled={request.pending}
                  onClick={() =>
                    replaceAction({
                      kind: 'work',
                      systemId: r.system_id,
                      factoryId: r.factory_id,
                      workflowId: r.workflow_id,
                      runId: r.id,
                    })
                  }
                >
                  <History size={16} />
                  <span>
                    <b>
                      {r.version}판 · {date(r.created_at)}
                    </b>
                    <small>{factories.find((f) => f.id === r.factory_id)?.name || r.system_id}</small>
                  </span>
                  {canStartAt(ws.capabilities.start_access, r.system_id, r.factory_id || '')
                    ? '이어서 수행'
                    : '진행 보기'}
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          )}
          <div className="aList">
            <div className="row">
              <h3>
                {action.trialScope
                  ? '실행 범위 · ' +
                    { api: '이 API만 조회', job: '이 작업만', stage: '이 단계만' }[action.trialScope.kind]
                  : '작업 순서'}
              </h3>
              <span className="grow" />
              <small>
                {previewStages.length}단계 · 작업{' '}
                {previewStages.reduce((sum, s) => sum + s.items.length, 0)}개
              </small>
            </div>
            {previewStages.map((s) => (
              <details key={s.node.id} className="aDetails">
                <summary>
                  {s.no}단계　{s.node.name} · {s.items.length}개
                </summary>
                {s.items.map((j) => (
                  <p key={j.node.id}>
                    {j.no} {j.node.name}　
                    <small>
                      {action.trialScope?.kind === 'api'
                        ? 'API 1개 · ' +
                          (j.node.api_connections?.findIndex(
                            (x) => x.id === action.trialScope.connection_id,
                          ) +
                            1) +
                          '번 연결'
                        : j.node.api_connections?.length
                          ? 'API ' + j.node.api_connections.length + '개'
                          : j.node.api_binding
                            ? 'API'
                            : j.node.mode === 'ai'
                              ? 'AI'
                              : '담당자'}
                    </small>
                  </p>
                ))}
              </details>
            ))}
          </div>
        </div>
        <div className="aPrepTail">
          <p className="aHint">
            {resumeOnly
              ? '이미 진행 중인 절차입니다. 위에서 해당 회차를 열어 주세요.'
              : readOnly
                ? '이 위치에서는 조회만 가능합니다. 새 회차를 시작하려면 수행 권한이 필요합니다.'
                : needFactory && !factory
                  ? '공장을 선택하면 수행 권한을 확인할 수 있습니다.'
                  : trial
                    ? ws.workflow.draft_local
                      ? '제품의 고정 데이터를 조회합니다. 본인만 볼 수 있으며 팀의 실행 기록에 남지 않습니다.'
                      : '연결된 조회 API를 호출합니다. 초안 실행 결과는 팀 기록에 남지 않습니다.'
                    : ws.workflow.local
                      ? '내장 데이터를 조회합니다. 결과와 판정은 팀의 실행 기록에 남습니다.'
                      : '시작하면 새 회차가 기록됩니다. API 호출과 판정은 작업에서 진행합니다.'}
          </p>
          {existing && (
            <p className="aHint">
              {existing.try.draft_hash === action.draftHash
                ? '이 창에서 실행 중인 초안이 있습니다.'
                : '저장한 초안과 이전 실행의 판이 다릅니다.'}{' '}
              {progressText(existing.progress)}
            </p>
          )}
          {trial && previous.error && <Wait state={previous} inline />}
          <Message state={request} />
          <div className="row wrap">
            <button className="btn" onClick={back} disabled={request.pending}>
              돌아가기
            </button>
            <div className="grow" />
            {existing && (
              <button
                className="btn"
                disabled={request.pending}
                onClick={() => request.run(() => start(true))}
              >
                처음부터 실행
              </button>
            )}
            {!resumeOnly && (
              <button
                className="btn primary"
                disabled={
                  request.pending ||
                  readOnly ||
                  (needFactory && !factory) ||
                  (trial && previous.value == null)
                }
                onClick={() => request.run(() => start())}
              >
                <Play size={16} />
                {readOnly
                  ? '조회 전용'
                  : trial
                    ? existing
                      ? '이전 실행 계속'
                      : '초안 실행'
                    : '업무 시작'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function Run(props) {
  const ask = useConfirmation()
  const { action, locks, run, flow, request, send, edit, finish, read, trial, offline } = props
  const { Header, data } = useWork()
  const { stages, jobs } = flow
  const progress = run.progress
  const initial =
    jobs.find((j) => j.node.id === action.jobId) ||
    jobs.find((j) => j.node.id === run.path?.current) ||
    jobs.find((j) => !['completed', 'excluded'].includes(run.jobs[j.node.id]?.status)) ||
    jobs[0]
  const [jid, setId] = useState(initial?.node.id)
  const [focus, focusAttempt] = useState(action.attemptId || '')
  const [reader, show] = useState(false)
  const [ending, end] = useState('')
  const [reason, setReason] = useState('')
  const pathBar = useRef()
  useEffect(() => {
    const el = pathBar.current
    if (!el) return
    // The current task is last, including after a long chain of API results.
    const reveal = () => {
      el.scrollLeft = el.scrollWidth
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(el)
    return () => observer.disconnect()
  }, [run.path?.current, run.path?.receipts?.length])
  const road = useRef()
  const selected = jobs.find((j) => j.node.id === jid) || initial
  const proc = data.byId.get(run.workflow_id)
  const map = canRoute(run.definition, jobs) && jobs.length > 0
  const [target, setTarget] = useState({ mode: 'job', api: '' })
  const stageOnly = map && target.mode === 'stage'
  const scope = stageOnly ? jobs.filter((j) => j.stage.id === selected.stage.id) : jobs
  const plan = readSequence(run, scope, jid, map)
  const [sequence, setSequence] = useState(null)
  const halt = useRef(false)
  useEffect(
    () => () => {
      halt.current = true
    },
    [],
  )
  async function continueReads() {
    if (locks.dirty || locks.pending || offline || plan.length < 2) return
    const last = plan.at(-1)
    if (
      !(await ask(
        stageOnly ? '이 단계의 남은 API를 조회할까요?' : '연결된 API를 순서대로 조회할까요?',
        plan[0].no +
          ' ' +
          plan[0].name +
          '부터 ' +
          last.no +
          ' ' +
          last.name +
          (run.path ? '까지 선택되는 경로에서 최대 ' : '까지 ') +
          plan.length +
          '개 작업을 순서대로 수행합니다. ' +
          (last.wait ? '마지막 결과는 담당자가 확인해야 합니다. ' : '') +
          '조회 실패나 권한 변경이 있으면 멈춥니다.',
        '연속 조회 시작',
      ))
    )
      return
    if (locks.dirty || locks.pending) return
    await request.run(async () => {
      halt.current = false
      let live = run
      try {
        for (const [i, item] of plan.entries()) {
          if (halt.current) {
            request.setNotice('연속 조회를 중단했습니다. 실행된 결과는 기록에 남습니다.')
            return
          }
          if (live.path && !live.path.current) break
          if (live.path && live.jobs[item.id]?.status === 'excluded') continue
          if (live.path && item.id !== live.path.current) break
          if (readSequence(live, scope, item.id, map)[0]?.id !== item.id)
            throw Error('현재 상태를 확인한 후 다시 실행하세요.')
          setId(item.id)
          focusAttempt('')
          if (i > 0) {
            const batch = planForRun(live, live.definition.nodes[item.id], [
              ...data.contracts.values(),
            ]).filter((v) => (v.matching != null && v.selected > 1) || v.sent > 1 || v.requests > 1)
            if (
              batch.length &&
              !(await ask(
                '다음 조회 범위를 확인하세요',
                batch.map((v) => v.title + ' · ' + countHint(v)).join(' / '),
                '확인 후 조회',
              ))
            ) {
              request.setNotice(
                '이 작업에서 연속 조회를 멈췄습니다. 전달값을 확인하고 이어서 수행하세요.',
              )
              return
            }
          }
          const transfers = forwardedFiles(live, live.definition.nodes[item.id], [
            ...data.contracts.values(),
          ])
          if (transfers.length && !(await approveFiles(ask, transfers, live.trial))) {
            request.setNotice(cancelledSend)
            return
          }
          setSequence({ index: i + 1, total: plan.length })
          const { attempt, current } = await send(
            {
              action: 'execute_job',
              job_id: item.id,
              ...(transfers.length ? { confirm_file_send: true } : {}),
            },
            live,
          )
          const saved = current?.jobs?.[item.id]
          if (
            !attempt?.id ||
            attempt.id !== saved?.current_attempt ||
            !current?.can_write ||
            saved?.result_stale ||
            current.attempts.find((a) => a.id === attempt.id)?.status !== 'succeeded'
          ) {
            throw Error('연속 조회를 멈췄습니다. 현재 작업의 결과와 권한을 확인하세요.')
          }
          if (item.wait || saved.status !== 'completed') {
            request.setNotice('여기까지 조회했습니다. 담당자가 결과를 확인해 주세요.')
            return
          }
          live = current
        }
        request.setNotice('연결된 API 조회를 마쳤습니다. 다음 작업을 확인하세요.')
      } finally {
        setSequence(null)
      }
    })
  }
  const finished = closed(run)
  const complete = canFinishRun(run, jobs)
  const allExcluded = complete && progress.total === 0
  const unlocked = (id) => availableJob(run, id)
  const pick = async (key, attemptId = '', next = { mode: 'job', api: '' }) => {
    if (locks.pending || !key) return
    if (key === jid) {
      setTarget(next)
      return
    }
    if (
      locks.dirty &&
      !(await ask(
        '다른 작업으로 이동할까요?',
        '저장하지 않은 입력은 사라집니다.',
        '입력 버리고 이동',
        true,
      ))
    )
      return
    locks.dirty = false
    request.setError('')
    request.setNotice('')
    focusAttempt(attemptId)
    setTarget(next)
    setId(key)
  }
  const done = async () => {
    if (
      !locks.pending &&
      (!locks.dirty ||
        (await ask(
          '이 화면에서 나갈까요?',
          '저장하지 않은 입력은 사라집니다.',
          '저장하지 않고 이동',
          true,
        )))
    ) {
      if (trial) edit()
      else if (finished) finish({ space: 'records', run: run.id, job: jid, attempt: focus })
      else finish({ space: 'guide', id: run.workflow_id })
    }
  }
  async function close() {
    await send({ action: ending, reason })
    end('')
    if (!trial)
      finish(
        { space: 'records', run: run.id, job: jid },
        ending === 'close_run'
          ? '회차 종료 · ' + (run.outcome?.label || '완료')
          : '업무 취소를 기록했습니다.',
      )
    else edit()
  }
  useEffect(() => {
    road.current?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest' })
  }, [jid])
  const readingView = reader ? (
    <InlineStatus title={'GSOP · ' + run.definition.name} large close={() => show(false)}>
      <div className="aStack">
        {stages.map((s) => (
          <section key={s.node.id} className="aList">
            <h3>
              {s.no}단계 · {s.node.name}
            </h3>
            <p>{s.node.instructions || s.node.description}</p>
            {s.items.map((j) => (
              <button
                className="jump"
                key={j.node.id}
                onClick={() => {
                  show(false)
                  pick(j.node.id)
                }}
              >
                <span>
                  <b>
                    {j.no} {j.node.name}
                  </b>
                  <small>{j.node.instructions || j.node.description}</small>
                  {j.node.manual_outputs?.length > 0 && (
                    <small>직접 확인 · {j.node.manual_outputs.join(' · ')}</small>
                  )}
                  {j.node.completion?.rule && <small>완료 기준 · {j.node.completion.rule}</small>}
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </section>
        ))}
      </div>
    </InlineStatus>
  ) : ending ? (
    <InlineStatus
      title={ending === 'close_run' ? '수행 마치기' : '수행 취소'}
      close={() => {
        if (!locks.pending) end('')
      }}
    >
      <div className="aStack">
        <b>{run.definition.name}</b>
        {ending === 'close_run' && <Outcome run={run} />}
        {ending === 'close_run' ? (
          <p>
            {allExcluded
              ? '모든 작업이 수행 조건에서 제외되었습니다. 제외 내역을 남기고 이번 회차를 마칠까요?'
              : run.outcome?.state === 'incomplete'
                ? '남은 작업과 확인하지 못한 사유를 기록할까요?'
                : '확인한 결과를 실행 기록에 남길까요?'}
          </p>
        ) : (
          <Field label="취소 사유" rows={3} value={reason} change={setReason} />
        )}
        <Message state={request} />
        <div className="row">
          <button className="btn" disabled={request.pending} onClick={() => end('')}>
            돌아가기
          </button>
          <button
            className="btn primary"
            disabled={offline || request.pending || (ending === 'cancel_run' && !reason.trim())}
            onClick={() => request.run(close)}
          >
            {ending === 'close_run'
              ? run.outcome?.state === 'incomplete'
                ? run.outcome.label + '으로 마치기'
                : '마치기'
              : '취소 기록'}
          </button>
        </div>
      </div>
    </InlineStatus>
  ) : null
  const task = selected && (
    <Task
      key={jid}
      {...props}
      target={map ? target : null}
      continuous={plan.length > 1 ? continueReads : null}
      sequence={sequence}
      stopSequence={() => {
        halt.current = true
        setSequence((s) => s && { ...s, stopping: true })
      }}
      {...{ selected, pick, finished, complete, unlocked, focus, focusAttempt }}
    />
  )
  return (
    <>
      <Header
        surface
        title={trial ? '초안 실행' : finished ? '수행 결과' : !run.can_write ? '회차 조회' : '업무 수행'}
      >
        <button
          className="btn"
          disabled={request.pending}
          onClick={() => {
            end('')
            show(!reader)
          }}
        >
          <BookOpen size={15} />
          GSOP<span className="aWide"> 읽기</span>
        </button>
        <button className="btn" disabled={request.pending} onClick={done}>
          {finished ? <History size={15} /> : <ArrowLeft size={15} />}
          {trial ? '편집으로' : finished ? '실행 기록' : '업무 절차'}
        </button>
        {!finished && !trial && run.can_write && complete && (
          <button
            className="btn primary"
            disabled={offline || request.pending || locks.dirty}
            onClick={() => {
              show(false)
              end('close_run')
            }}
          >
            수행 마치기
          </button>
        )}
      </Header>
      <div className={map ? 'aSurface graphRun81' : 'aSurface'} data-perform63="">
        <Banner
          labels={[
            run.system_id,
            run.factory?.name,
            trial
              ? run.trial_scope?.kind === 'api'
                ? '이 API만 조회'
                : run.trial_scope?.kind === 'job'
                  ? '이 작업만 실행'
                  : run.trial_scope?.kind === 'stage'
                    ? '이 단계만 실행'
                    : '초안 실행'
              : '게시 ' + run.version + '판',
            categories[run.definition.category],
            date(run.created_at),
          ]}
          title={run.definition.name}
        >
          <div className="row">
            {trial && complete && !run.outcome ? (
              <span className="status83 completed">
                <CheckCircle2 size={14} />
                초안 실행 완료
              </span>
            ) : complete || finished ? (
              <OutcomeStatus run={run} />
            ) : (
              <State value={run.status} />
            )}
            <Icon
              label="회차 새로고침"
              disabled={request.pending}
              onClick={() => request.run(() => read(run.id, true))}
            >
              <RefreshCw size={16} />
            </Icon>
            {!finished && !trial && run.can_write && (
              <button
                className="link aCancel"
                disabled={offline || locks.dirty || request.pending}
                onClick={() => {
                  show(false)
                  end('cancel_run')
                }}
              >
                수행 취소
              </button>
            )}
          </div>
        </Banner>
        {trial && run.try.draft_hash !== action.draftHash && (
          <div className="aMessage err" role="alert">
            저장한 초안과 다른 판의 실행입니다. 편집으로 돌아가 처음부터 실행할 수 있습니다.
          </div>
        )}
        {run.path && (
          <div className="livePath78" ref={pathBar} aria-label="선택된 실행 경로">
            {run.path.receipts.map((r) => {
              const job = jobs.find((j) => j.node.id === r.job_id)
              return (
                <button className="link" key={r.job_id} onClick={() => pick(r.job_id)}>
                  {job?.no} <span className="pathSourceName">{job?.node.name}</span>
                  {r.via !== 'end' && (
                    <small>
                      {(r.via === 'match' && !job?.node?.route?.judge
                        ? outcomeTitle(
                            { ...r, caption: null },
                            proc?.version === run.version ? proc : null,
                            proc?.byId.get(r.job_id),
                            true,
                          )
                        : r.caption) ||
                        (r.via === 'match'
                          ? '조건 ' + r.rule + ' 일치'
                          : {
                              fail: '호출 실패',
                              empty: '결과 없음',
                              otherwise: '그 외 결과',
                              end: '종료',
                              next: '완료',
                              private: '처리됨',
                            }[r.via])}
                    </small>
                  )}{' '}
                  →
                </button>
              )
            })}
            {run.path.current ? (
              <button className="link" aria-current="step" onClick={() => pick(run.path.current)}>
                현재 · {run.definition.nodes[run.path.current].name}
              </button>
            ) : run.path.boundary ? (
              <span>실행 범위 밖 · {run.definition.nodes[run.path.boundary].name} 실행 안 함</span>
            ) : run.path.unavailable ? (
              <strong>선택한 작업의 공장 조건을 확인하세요.</strong>
            ) : (
              <strong>
                {progress.remaining
                  ? '확인 필요'
                  : trial
                    ? '초안 실행 완료'
                    : run.outcome?.state === 'incomplete'
                      ? run.outcome.label + ' · 사유 확인'
                      : '수행 마치기 대기'}
              </strong>
            )}
          </div>
        )}
        {offline && (
          <div className="aMessage err" role="alert">
            회차를 갱신하지 못했습니다. 입력은 유지됩니다. 연결을 확인하고 회차를 새로고침하세요.
          </div>
        )}
        {map ? (
          <RunMap
            {...{ run, flow, request, pick, offline }}
            pending={request.pending}
            focus={target}
            alternateContent={readingView}
            selected={jid}
          >
            {task}
          </RunMap>
        ) : (
          <div className="aLayout" ref={road} inert={offline}>
            <Road title="작업 순서" count={progressText(progress)}>
              {!allExcluded && (
                <progress
                  aria-label="업무 진행률"
                  value={progress.completed + progress.confirmed_partial + (progress.handled || 0)}
                  max={Math.max(1, progress.total)}
                />
              )}
              {stages.map((s) => (
                <section key={s.node.id}>
                  <div className="aGroup">
                    <b>
                      {String(s.no).padStart(2, '0')}　{s.node.name}
                    </b>
                    <small>
                      {s.items.length > 0 &&
                      s.items.every((j) => run.jobs[j.node.id]?.status === 'excluded')
                        ? '대상 없음'
                        : s.items.filter((j) => run.jobs[j.node.id]?.status === 'completed').length +
                          '/' +
                          s.items.filter((j) => run.jobs[j.node.id]?.status !== 'excluded').length}
                    </small>
                  </div>
                  {s.items.map(({ node, no }) => {
                    const done = run.jobs[node.id]?.status === 'completed'
                    const excluded = run.jobs[node.id]?.status === 'excluded'
                    const Glyph = done
                      ? CheckCircle2
                      : excluded
                        ? CircleMinus
                        : unlocked(node.id)
                          ? Circle
                          : LockKeyhole
                    return (
                      <button
                        className={'aLink ' + (done ? 'done' : '')}
                        disabled={request.pending}
                        key={node.id}
                        aria-current={node.id === jid ? 'step' : undefined}
                        onClick={() => pick(node.id)}
                      >
                        <Glyph size={14} />
                        <span>
                          {no} {node.name}
                        </span>
                      </button>
                    )
                  })}
                </section>
              ))}
            </Road>
            <div className="aBody">
              <select
                aria-label="수행할 작업 선택"
                disabled={request.pending}
                className="aMobile"
                value={jid}
                onChange={(e) => pick(e.target.value)}
              >
                {jobs.map((j) => (
                  <option key={j.node.id} value={j.node.id}>
                    {j.no} {j.node.name}
                  </option>
                ))}
              </select>
              {readingView || task}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
